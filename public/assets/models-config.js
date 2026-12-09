/* Configuration centralisée de chargement des modèles 3D (GitHub + CDN + repli local) */
(function (global) {
  var cfg = Object.assign({
    // Renseignez 'votre-pseudo/votre-depot' pour charger les .glb directement depuis GitHub
    // (ex: 'MonPseudo/instant-meteo'), même après suppression du dossier local dans AI Studio.
    githubRepo: '',
    branch: 'models',
    folder: 'public/assets/models',
    preferLocalFirst: false
  }, global.SKY_MODELS_CONFIG || {});

  function encodePath(p) {
    return String(p || '').split('/').filter(Boolean).map(encodeURIComponent).join('/');
  }

  var PROD_MODELS_BASE = 'https://instantmeteo.instantmeteofr.workers.dev/assets/models/';

  function buildCandidates(file) {
    var cleanFile = String(file || '').replace(/^\/+/, '');
    var encodedFile = encodePath(cleanFile);
    var localUrl = '/assets/models/' + encodedFile;
    var prodUrl = PROD_MODELS_BASE + encodedFile;
    var repo = String(cfg.githubRepo || '').trim()
      .replace(/^https?:\/\/github\.com\//i, '')
      .replace(/\.git$/i, '')
      .replace(/^\/+|\/+$/g, '');
    if (!repo || repo.indexOf('/') === -1) {
      return [localUrl, prodUrl];
    }
    var branch = String(cfg.branch || 'models').trim() || 'models';
    var folder = String(cfg.folder || 'public/assets/models').replace(/^\/+|\/+$/g, '');
    var repoPath = (folder ? folder + '/' : '') + encodedFile;
    var rawUrl = 'https://raw.githubusercontent.com/' + repo + '/' + encodeURIComponent(branch) + '/' + repoPath;
    var cdnUrl = 'https://cdn.jsdelivr.net/gh/' + repo + '@' + encodeURIComponent(branch) + '/' + repoPath;
    return cfg.preferLocalFirst ? [localUrl, rawUrl, cdnUrl, prodUrl] : [rawUrl, cdnUrl, localUrl, prodUrl];
  }

  global.SKY_MODELS_CONFIG = cfg;
  global.getSkyModelCandidates = buildCandidates;
  global.getSkyModelUrl = function (file) {
    return buildCandidates(file)[0];
  };
  global.loadSkyGlb = function (gltfLoader, file, onLoad, onError) {
    var urls = buildCandidates(file);
    var idx = 0;
    function tryNext(lastErr) {
      if (idx >= urls.length) {
        if (onError) onError(lastErr || new Error('GLB load failed: ' + file));
        return;
      }
      var url = urls[idx++];
      try {
        gltfLoader.load(url, onLoad, undefined, function (err) {
          tryNext(err);
        });
      } catch (err) {
        tryNext(err);
      }
    }
    tryNext(null);
  };
})(typeof window !== 'undefined' ? window : globalThis);
