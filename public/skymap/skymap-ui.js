/* SkyMap UI, Timeline Scrubber, Categorized Layers, Favorites/Alerts, Settings, Search, Modals & Boot */
'use strict';

let toastT;
function toast(m) {
  const t = $('#toast');
  if (!t) return;
  t.textContent = m;
  t.style.display = 'block';
  clearTimeout(toastT);
  toastT = setTimeout(() => { t.style.display = 'none'; }, 2800);
}

function syncUrlHash() {
  try {
    const z = map ? map.getZoom() : 7.5;
    history.replaceState(null, '', SkyCore.formatHash(S.lat, S.lon, z, S.name, {
      layer: cfg.layer,
      timeOffsetH: cfg.forecastOffsetH || 0
    }));
  } catch {}
}

function setMinimalUi(on) {
  cfg.minimalUi = !!on;
  save();
  $('#app')?.classList.toggle('minimal-ui', cfg.minimalUi);
  const res = $('#minimalRestoreBtn');
  if (res) res.hidden = !cfg.minimalUi;
  renderGrid();
  if (typeof renderObsMarkers === 'function') renderObsMarkers();
  if (typeof renderIncidentMarkers === 'function') renderIncidentMarkers();
}

function populateLayerPanel() {
  const catContainer = $('#layerOptions');
  if (catContainer) {
    const groups = [
      { id: 'precip', title: 'Précipitations & Orages' },
      { id: 'atmos', title: 'Atmosphère & Vent' },
      { id: 'air', title: 'Air & Pollens' },
      { id: 'alert', title: 'Vigilance, Foudre & Mer' }
    ];
    catContainer.innerHTML = groups.map((g) => {
      const items = Object.entries(LAYERS).filter(([, v]) => v.cat === g.id);
      return `<div class="layer-cat-title">${g.title}</div>
        <div class="layer-options">
          ${items.map(([id, L]) => `<button type="button" class="layer-option${cfg.layer === id ? ' on' : ''}" data-layer="${id}" aria-pressed="${cfg.layer === id ? 'true' : 'false'}">${icon(L.icon)}<span>${esc(L.title)}</span></button>`).join('')}
        </div>`;
    }).join('');
    $$('.layer-option', catContainer).forEach((b) => {
      b.addEventListener('click', () => {
        showLayer(b.dataset.layer);
        $('#layerPanel')?.classList.remove('on');
      });
    });
  }

  const basesBox = $('#bases');
  if (basesBox) {
    basesBox.innerHTML = Object.entries(BASES).map(([id, b]) =>
      `<button type="button" class="base${cfg.base === id ? ' on' : ''}" data-base="${id}"><span>${icon(b.icon)}</span>${esc(b.name)}</button>`
    ).join('');
    $$('.base', basesBox).forEach((b) => {
      b.addEventListener('click', () => {
        setBase(b.dataset.base);
        $('#layerPanel')?.classList.remove('on');
      });
    });
  }

  const cmpSel = $('#compareLayerB');
  if (cmpSel) {
    cmpSel.innerHTML = Object.entries(LAYERS).filter(([id]) => id !== 'radar' && id !== 'vigilance').map(([id, L]) =>
      `<option value="${id}"${cfg.compareLayer === id ? ' selected' : ''}>${esc(L.title)}</option>`
    ).join('');
  }
  const cmpTime = $('#compareTimeB');
  if (cmpTime) cmpTime.value = String(cfg.compareOffsetH ?? 6);
}

/* Timeline +0h..+48h Scrubbing Across All Grid Layers */
function updateTimelineDisplay(h) {
  cfg.forecastOffsetH = SkyCore.clamp(parseInt(h, 10) || 0, 0, 48);
  save();
  const sl = $('#timelineSlider');
  if (sl) sl.value = String(cfg.forecastOffsetH);
  const lbl = $('#timelineVal');
  if (lbl) {
    if (cfg.forecastOffsetH === 0) lbl.textContent = 'En direct';
    else {
      const target = new Date(Date.now() + cfg.forecastOffsetH * 3600000);
      lbl.textContent = `+${cfg.forecastOffsetH}h (${target.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })})`;
    }
  }
  if (map && MAP.ready) {
    applyFieldPaint(map, cfg.layer, cfg.forecastOffsetH);
    applyGridIsolines(map, cfg.layer, cfg.forecastOffsetH);
    applyLightningLayer();
    renderGrid();
  }
  syncUrlHash();
}

function toggleTimelinePlay() {
  const btn = $('#timelinePlay');
  if (_timelineTimer) {
    clearInterval(_timelineTimer);
    _timelineTimer = null;
    if (btn) btn.innerHTML = icon('play');
    return;
  }
  if (btn) btn.innerHTML = icon('pause');
  _timelineTimer = setInterval(() => {
    if (document.hidden) return;
    const next = ((cfg.forecastOffsetH || 0) + 3) % 49;
    updateTimelineDisplay(next);
  }, 900);
}

/* Top Search & Suggestions (Zero Emojis) */
let sgTimer;
function showSuggestions(list, isRecents = false) {
  const box = $('#suggestions');
  if (!box) return;
  if (!list.length) { box.style.display = 'none'; return; }
  box.style.display = 'block';
  box.innerHTML = (isRecents ? `<div class="sgh">Recherches récentes</div>` : '') +
    list.map((p, i) => `<button type="button" class="sg" data-i="${i}">
      <i>${icon(isRecents ? 'clock' : 'pin')}</i>
      <div style="min-width:0;flex:1">
        <b>${esc(p.name)}</b> ${flag(p.cc)}
        <small>${esc(p.sub || fmtCoord(p.lat, p.lon))}</small>
      </div>
    </button>`).join('');
  $$('.sg', box).forEach((btn) => {
    btn.addEventListener('click', () => {
      const pick = list[parseInt(btn.dataset.i, 10)];
      if (!pick) return;
      box.style.display = 'none';
      $('#q').value = '';
      $('#qClear').style.display = 'none';
      cfg.recents = SkyCore.dedupePlaces([pick, ...(cfg.recents || [])]).slice(0, 6);
      save();
      map?.flyTo({ center: [pick.lon, pick.lat], zoom: 10.5, duration: 900 });
      loadWeather(pick.lat, pick.lon, pick.name, pick.sub, pick.cc);
    });
  });
}

/* Sheet Drag & Tabs */
function setState(st) {
  S.state = st;
  $('#app')?.setAttribute('data-state', st);
  const sh = $('#sheet');
  if (sh) {
    sh.style.height = st === 'full' ? '88dvh' : st === 'half' ? '58dvh' : '';
  }
}

function switchTab(tab) {
  S.curTab = tab;
  $$('.tab').forEach((b) => {
    const on = b.dataset.tab === tab;
    b.classList.toggle('on', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  $$('.panel').forEach((p) => p.classList.toggle('on', p.id === `p-${tab}`));
  if (S.state === 'peek') setState('half');
}

/* Favorites + Threshold Alerts Modal */
function openPlaces() {
  $('#mTitle').textContent = 'Mes lieux & alertes';
  const list = cfg.places || [];
  const items = list.length ? list.map((p, i) => {
    const key = `${p.lat.toFixed(2)},${p.lon.toFixed(2)}`;
    const rule = cfg.favAlerts?.[key] || {};
    return `<div class="place-item" data-idx="${i}">
      <div class="pi">${icon('star')}</div>
      <div class="pn">
        <div>${esc(p.name)} ${flag(p.cc)}</div>
        <div style="display:flex;gap:10px;margin-top:4px;font-size:11px;color:var(--muted)" onclick="event.stopPropagation()">
          <label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer">
            <input type="checkbox" class="fav-rule-chk" data-key="${key}" data-field="freezeAlert" ${rule.freezeAlert ? 'checked' : ''}> Gel &le; 0°
          </label>
          <label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer">
            <input type="checkbox" class="fav-rule-chk" data-key="${key}" data-field="stormAlert" ${rule.stormAlert ? 'checked' : ''}> Orages
          </label>
        </div>
      </div>
      <button type="button" class="mini fav-del" data-idx="${i}" aria-label="Supprimer">${icon('close')}</button>
    </div>`;
  }).join('') : `<p class="note">Aucun lieu enregistré. Touchez l’étoile dans la fiche météo pour ajouter un lieu.</p>`;

  $('#mBody').innerHTML = `
    <div style="display:flex;gap:8px;margin-bottom:10px">
      <button type="button" class="btn" id="comparePlacesBtn" style="flex:1">Comparer (2–4 lieux)</button>
      <button type="button" class="btn ghost" id="openObsBtn">Signaler météo</button>
    </div>
    ${items}`;
  $('#modal')?.classList.add('on');

  $('#comparePlacesBtn')?.addEventListener('click', openComparePlaces);
  $('#openObsBtn')?.addEventListener('click', openReportWeatherModal);
  $$('.fav-rule-chk', $('#mBody')).forEach((chk) => {
    chk.addEventListener('change', () => {
      const k = chk.dataset.key, f = chk.dataset.field;
      cfg.favAlerts[k] = { ...(cfg.favAlerts[k] || {}), [f]: chk.checked };
      save();
      toast('Alerte personnalisée mise à jour.');
    });
  });
  $$('.place-item', $('#mBody')).forEach((el) => {
    el.addEventListener('click', () => {
      const p = cfg.places[parseInt(el.dataset.idx, 10)];
      if (!p) return;
      $('#modal')?.classList.remove('on');
      map?.flyTo({ center: [p.lon, p.lat], zoom: 10.5, duration: 850 });
      loadWeather(p.lat, p.lon, p.name, p.country || '', p.cc || '');
    });
  });
  $$('.fav-del', $('#mBody')).forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      cfg.places.splice(parseInt(btn.dataset.idx, 10), 1);
      save();
      openPlaces();
    });
  });
}

/* Settings Modal (Units, Theme, Okabe-Ito Colorblind, Battery Saver, Minimal UI, Zero Emojis) */
function openSettings() {
  $('#mTitle').textContent = 'Réglages & Accessibilité';
  const seg = (k, opts) => `<div class="seg">${opts.map(([v, l]) => `<button type="button" data-k="${k}" data-v="${v}" class="${cfg[k] === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  const sw = (k) => `<button type="button" class="switch${cfg[k] ? ' on' : ''}" data-sw="${k}" role="switch" aria-checked="${cfg[k] ? 'true' : 'false'}"></button>`;

  $('#mBody').innerHTML = `
    <div class="row"><label>Température</label>${seg('tu', [['c', '°C'], ['f', '°F']])}</div>
    <div class="row"><label>Vent</label>${seg('wu', [['kmh', 'km/h'], ['mph', 'mph'], ['kt', 'kt'], ['ms', 'm/s']])}</div>
    <div class="row"><label>Pression</label>${seg('pu', [['hpa', 'hPa'], ['inhg', 'inHg']])}</div>
    <div class="row"><label>Thème interface</label>${seg('theme', [['dark', 'Sombre'], ['light', 'Clair']])}</div>
    <div class="row"><label>Palette daltoniens<small>Dégradés accessibles Okabe-Ito</small></label>${sw('daltonien')}</div>
    <div class="row"><label>Économie batterie & data<small>Réduit les particules et animations 3D</small></label>${sw('batterySaver')}</div>
    <div class="row"><label>Mode minimal<small>Masque les panneaux pour plein écran carte</small></label>${sw('minimalUi')}</div>
    <div class="row"><label>Repères sur carte<small>Températures et vents aux stations</small></label>${sw('grid')}</div>
    <div class="row"><button type="button" class="btn ghost" id="resetBtn" style="width:100%">Réinitialiser les réglages</button></div>`;
  $('#modal')?.classList.add('on');

  $$('.seg button', $('#mBody')).forEach((b) => {
    b.addEventListener('click', () => {
      cfg[b.dataset.k] = b.dataset.v;
      save();
      if (cfg.theme === 'light') document.documentElement.dataset.theme = 'light';
      else delete document.documentElement.dataset.theme;
      openSettings();
      if (S.w) renderWeather(S.w);
      renderGrid();
    });
  });

  $$('.switch', $('#mBody')).forEach((b) => {
    b.addEventListener('click', () => {
      const k = b.dataset.sw;
      cfg[k] = !cfg[k];
      save();
      b.classList.toggle('on', cfg[k]);
      b.setAttribute('aria-checked', cfg[k] ? 'true' : 'false');
      if (k === 'daltonien') showLayer(cfg.layer);
      if (k === 'batterySaver') WXFX.onLayerChange?.(cfg.layer);
      if (k === 'minimalUi') setMinimalUi(cfg.minimalUi);
      if (k === 'grid') renderGrid();
    });
  });

  $('#resetBtn')?.addEventListener('click', () => {
    localStorage.removeItem('skymap_v1');
    location.reload();
  });
}

function wireUIEvents() {
  populateLayerPanel();
  setupProbeAndLegendControls();
  setupTravel();

  $('#layersBtn')?.addEventListener('click', () => $('#layerPanel')?.classList.toggle('on'));
  $('#layerPanelClose')?.addEventListener('click', () => $('#layerPanel')?.classList.remove('on'));
  $('#placesBtn')?.addEventListener('click', openPlaces);
  $('#chipPlaces')?.addEventListener('click', openPlaces);
  $('#settingsBtn')?.addEventListener('click', openSettings);
  $('#mClose')?.addEventListener('click', () => $('#modal')?.classList.remove('on'));
  $('#modal')?.addEventListener('click', (e) => { if (e.target === $('#modal')) $('#modal').classList.remove('on'); });

  $('#snapshotBtn')?.addEventListener('click', exportMapSnapshot);
  $('#reportWeatherBtn')?.addEventListener('click', () => { $('#layerPanel')?.classList.remove('on'); openReportWeatherModal(); });
  $('#compareToggleBtn')?.addEventListener('click', () => { $('#layerPanel')?.classList.remove('on'); setCompareMode(!cfg.compareMode); });
  $('#compareCloseBtn')?.addEventListener('click', () => setCompareMode(false));
  $('#compareLayerB')?.addEventListener('change', refreshCompareOverlay);
  $('#compareTimeB')?.addEventListener('change', refreshCompareOverlay);

  $('#minimalToggleBtn')?.addEventListener('click', () => { $('#layerPanel')?.classList.remove('on'); setMinimalUi(true); });
  $('#minimalRestoreBtn')?.addEventListener('click', () => setMinimalUi(false));
  $('#fullscreenBtn')?.addEventListener('click', () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.().catch(() => {});
  });

  $('#timelineSlider')?.addEventListener('input', (e) => updateTimelineDisplay(e.target.value));
  $('#timelinePlay')?.addEventListener('click', toggleTimelinePlay);
  $('#timelineReset')?.addEventListener('click', () => {
    if (_timelineTimer) toggleTimelinePlay();
    updateTimelineDisplay(0);
  });

  $('#play')?.addEventListener('click', () => playRadar(!S.timer));
  $('#slider')?.addEventListener('input', (e) => { playRadar(false); S.frame = +e.target.value; updateRadarUI(); });
  $('#speed')?.addEventListener('click', () => {
    S.speed = S.speed === 550 ? 280 : S.speed === 280 ? 900 : 550;
    $('#speed').textContent = S.speed === 280 ? '2×' : S.speed === 900 ? '0.5×' : '1×';
    if (S.timer) playRadar(true);
  });
  $('#opRange')?.addEventListener('input', (e) => {
    cfg.op = +e.target.value;
    if ($('#opVal')) $('#opVal').textContent = `${cfg.op}%`;
    save();
    showLayer(cfg.layer);
  });

  $$('.chip.weather-chip').forEach((b) => b.addEventListener('click', () => showLayer(b.dataset.layer)));
  $('#zIn')?.addEventListener('click', () => map?.zoomIn({ duration: 250 }));
  $('#zOut')?.addEventListener('click', () => map?.zoomOut({ duration: 250 }));
  $('#mode3d')?.addEventListener('click', () => apply3D(!MAP.threeD));
  $('#locBtn')?.addEventListener('click', () => startGPS(true));
  $('#gpsRetryBtn')?.addEventListener('click', () => startGPS(true));
  $('#gpsStatusClose')?.addEventListener('click', () => setGpsStatus(''));
  $('#compassReset')?.addEventListener('click', () => map?.easeTo({ bearing: 0, pitch: MAP.threeD ? 52 : 0, duration: 500 }));
  $('#viewTilt')?.addEventListener('input', (e) => {
    const v = +e.target.value;
    $('#viewTiltValue').textContent = `${v}°`;
    map?.easeTo({ pitch: v, duration: 180 });
  });
  $('#rotateLeft')?.addEventListener('click', () => map?.easeTo({ bearing: map.getBearing() - 35, duration: 350 }));
  $('#rotateRight')?.addEventListener('click', () => map?.easeTo({ bearing: map.getBearing() + 35, duration: 350 }));
  $('#resetNorth')?.addEventListener('click', () => map?.easeTo({ bearing: 0, pitch: 0, duration: 400 }));

  $('#detailsBtn')?.addEventListener('click', () => setState(S.state === 'peek' ? 'half' : 'peek'));
  $('#advisoryBtn')?.addEventListener('click', () => { setState('half'); switchTab('today'); });
  $('#rainCountdownChip')?.addEventListener('click', () => showLayer('radar'));
  $$('.tab').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab)));

  $('#favBtn')?.addEventListener('click', () => {
    const idx = cfg.places.findIndex((p) => dist(p.lat, p.lon, S.lat, S.lon) < 5);
    if (idx >= 0) {
      cfg.places.splice(idx, 1);
      $('#favBtn').setAttribute('aria-pressed', 'false');
      toast(`${S.name} retiré de vos lieux.`);
    } else {
      cfg.places.unshift({ name: S.name, country: S.sub || '', cc: S.cc || '', lat: S.lat, lon: S.lon });
      $('#favBtn').setAttribute('aria-pressed', 'true');
      toast(`${S.name} ajouté à vos lieux.`);
    }
    save();
  });

  $('#shareBtn')?.addEventListener('click', () => {
    const url = location.href;
    if (navigator.share) navigator.share({ title: `SkyMap — ${S.name}`, url }).catch(() => {});
    else {
      navigator.clipboard?.writeText(url).catch(() => {});
      toast('Lien météo copié dans le presse-papiers.');
    }
  });

  /* Search Input */
  const qInp = $('#q');
  if (qInp) {
    qInp.addEventListener('focus', () => {
      if (!qInp.value.trim() && cfg.recents?.length) showSuggestions(cfg.recents, true);
    });
    qInp.addEventListener('input', () => {
      const val = qInp.value.trim();
      $('#qClear').style.display = val ? 'block' : 'none';
      clearTimeout(sgTimer);
      if (val.length < 2) { $('#suggestions').style.display = 'none'; return; }
      sgTimer = setTimeout(async () => showSuggestions(await geocodePlaces(val, 6), false), 260);
    });
    $('#qClear')?.addEventListener('click', () => {
      qInp.value = '';
      $('#qClear').style.display = 'none';
      $('#suggestions').style.display = 'none';
    });
  }

  /* Sheet Handle Swipe / Click */
  $('#sheetHandle')?.addEventListener('click', () => setState(S.state === 'peek' ? 'half' : S.state === 'half' ? 'full' : 'peek'));

  /* Keyboard Escape Support */
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      $('#modal')?.classList.remove('on');
      $('#layerPanel')?.classList.remove('on');
      $('#suggestions').style.display = 'none';
      if (cfg.minimalUi) setMinimalUi(false);
    }
  });

  /* Map Move -> Throttled Grid Refresh */
  if (map) {
    map.on('movestart', () => { MAP.userInteracting = true; });
    map.on('moveend', () => {
      MAP.userInteracting = false;
      clearTimeout(GRID.timer);
      GRID.timer = setTimeout(() => { if (!document.hidden) refreshGrid(); }, 320);
    });
  }

  /* Visibility & Battery Throttling */
  document.addEventListener('visibilitychange', () => {
    WXFX.onVisibility?.(document.hidden);
    if (document.hidden && S.timer) playRadar(false);
    if (document.hidden && _timelineTimer) toggleTimelinePlay();
  });

  window.addEventListener('message', (e) => {
    if (!e?.data || typeof e.data !== 'object') return;
    if (e.data.type === 'SKYMAP_SET_BASE' && e.data.base) setBase(e.data.base);
    if (e.data.type === 'SKYMAP_SET_LAYER' && e.data.layer) showLayer(e.data.layer);
  });

  /* Boot defaults */
  updateTimelineDisplay(cfg.forecastOffsetH || 0);
  if (cfg.minimalUi) setMinimalUi(true);
  if (cfg.compareMode) setCompareMode(true);
  WXFX.start();
  refreshGrid();
  startTrafficLiveSync();

  if (init?.route) {
    TR.open = true;
    $('#routePanel').hidden = false;
    $('#routeFromInput').value = init.route.from;
    $('#routeToInput').value = init.route.to;
    TR.mode = init.route.mode || 'auto';
    if (init.route.departAt && $('#routeDepartAt')) $('#routeDepartAt').value = init.route.departAt;
    Promise.all([geocodePlaces(init.route.from, 1), geocodePlaces(init.route.to, 1)]).then(([f, t]) => {
      if (f[0] && t[0]) { TR.from = f[0]; TR.to = t[0]; calculateRoute(); }
    });
  }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wireUIEvents);
else wireUIEvents();
