import type { Express } from 'express';

const ALLOWED_HOST_SUFFIXES = [
  'skaping.com',
  'quanteec.com',
  'vision-environnement.com',
  'roundshot.com',
  'panomax.com',
  'foto-webcam.eu',
  'webcamera.pl',
  'digitraffic.fi',
  'viewsurf.com',
  'forecastweather.gr',
  'terra-hd.com',
  'hdontap.com',
  'conectabalear.com',
  'idokep.hu',
  'windy.com',
  'windycdn.com',
  'feratel.com',
  'webcam-hd.com',
  'trinum.com',
  'ndbc.noaa.gov',
  'alertcalifornia.org',
  'resortcams.com',
  'ozolio.com',
  'hazcams.com',
  'earthcam.com',
  'ipcamlive.com',
  'apsny.camera',
  'digibi.ru',
  'bergfex.at',
  'bergfex.com',
  'webtv.feratel.com',
  'skylinewebcams.com',
  'whatsupcams.com',
  'insecam.org', // excluded below by host check
].filter((h) => h !== 'insecam.org');

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const BLOCKED_IP_OR_LOCAL_RE =
  /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|169\.254\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|0\.0\.0\.0|\[::1\]|\[fc|\[fd|\[fe80)/i;

export function isAllowedWebcamImageUrl(rawUrl: string): URL | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') return null;
  if (parsed.username || parsed.password) return null;
  const host = parsed.hostname.toLowerCase();
  if (!host || BLOCKED_IP_OR_LOCAL_RE.test(host) || /^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    return null;
  }
  // Special S3 bucket path-scoped allowances for verified public open-data cams
  if (host === 's3-eu-west-1.amazonaws.com' && parsed.pathname.startsWith('/jamcams.tfl.gov.uk/')) {
    return parsed;
  }
  if (host.startsWith('skaping.s3') && host.endsWith('.amazonaws.com')) {
    return parsed;
  }
  const allowed = ALLOWED_HOST_SUFFIXES.some(
    (suffix) => host === suffix || host.endsWith(`.${suffix}`)
  );
  if (!allowed) return null;
  return parsed;
}

export function buildWebcamProxyUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  const parsed = isAllowedWebcamImageUrl(rawUrl.trim());
  if (!parsed) return null;
  return `/api/webcam-image?url=${encodeURIComponent(parsed.toString())}`;
}

export function registerWebcamImageProxyRoute(app: Express) {
  app.get('/api/webcam-image', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const parsed = isAllowedWebcamImageUrl(rawUrl);
    if (!parsed) {
      return res.status(400).json({ error: 'URL image non autorisée' });
    }

    try {
      let currentUrl = parsed;
      let upstream: Response | null = null;
      for (let hop = 0; hop < 3; hop++) {
        const r = await fetch(currentUrl.toString(), {
          redirect: 'manual',
          signal: AbortSignal.timeout(7000),
          headers: {
            'User-Agent': 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
            Accept: 'image/avif,image/webp,image/apng,image/jpeg,image/*,*/*;q=0.8',
            Referer: `${currentUrl.origin}/`,
          },
        });
        if (r.status >= 300 && r.status < 400) {
          const loc = r.headers.get('location');
          if (!loc) return res.status(502).end();
          const nextParsed = isAllowedWebcamImageUrl(new URL(loc, currentUrl).toString());
          if (!nextParsed) return res.status(403).end();
          currentUrl = nextParsed;
          continue;
        }
        upstream = r;
        break;
      }

      if (!upstream || !upstream.ok) {
        return res.status(upstream?.status === 404 ? 404 : 502).end();
      }

      const contentType = upstream.headers.get('content-type') || '';
      if (!/^image\//i.test(contentType)) {
        return res.status(415).end();
      }

      const contentLength = Number(upstream.headers.get('content-length') || 0);
      if (Number.isFinite(contentLength) && contentLength > MAX_IMAGE_BYTES) {
        return res.status(413).end();
      }

      const arrBuf = await upstream.arrayBuffer();
      if (arrBuf.byteLength === 0 || arrBuf.byteLength > MAX_IMAGE_BYTES) {
        return res.status(502).end();
      }

      res.setHeader('Content-Type', contentType.split(';')[0].trim());
      res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      const lastMod = upstream.headers.get('last-modified');
      if (lastMod) res.setHeader('Last-Modified', lastMod);
      return res.send(Buffer.from(arrBuf));
    } catch {
      return res.status(504).end();
    }
  });
}
