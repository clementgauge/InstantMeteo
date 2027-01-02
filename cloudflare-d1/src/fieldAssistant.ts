/**
 * Module Assistant météo (24h radar/multi-modèles, 5 jours ensemble, détection de ville)
 * pour Cloudflare Workers D1.
 * 100% Web Standard API — zéro dépendance Node (ni fs, ni zlib, ni express).
 *
 * Expose nativement sur le Worker D1 :
 *   - POST /api/field-resolve-location
 *   - POST /api/field-radar-verify
 *   - POST /api/field-ensemble-5d
 */

import {
  resolveFieldLocationFromQuestion,
  runLiveFieldRadarVerify,
  runLiveFieldEnsemble5d,
} from '../../src/services/fieldAssistantEngine';

export interface FieldAssistantWorkerEnv {
  OPEN_METEO_API_KEY?: string;
}

type CorsHeadersBuilder = (request: Request) => Record<string, string>;

function jsonRes(
  request: Request,
  buildCorsHeaders: CorsHeadersBuilder,
  data: unknown,
  status = 200
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...buildCorsHeaders(request),
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

async function readBody(request: Request): Promise<{ ok: true; data: any } | { ok: false }> {
  try {
    const raw = await request.text();
    if (!raw || !raw.trim()) return { ok: true, data: {} };
    const parsed = JSON.parse(raw);
    if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return { ok: true, data: parsed };
    }
    return { ok: false };
  } catch {
    return { ok: false };
  }
}

export async function handleFieldAssistantRoutes(
  request: Request,
  url: URL,
  env: FieldAssistantWorkerEnv,
  buildCorsHeaders: CorsHeadersBuilder
): Promise<Response | null> {
  const path = url.pathname;
  if (
    path !== '/api/field-resolve-location' &&
    path !== '/api/field-radar-verify' &&
    path !== '/api/field-ensemble-5d'
  ) {
    return null;
  }

  if (request.method !== 'POST') {
    return jsonRes(request, buildCorsHeaders, { success: false, error: 'Méthode non autorisée.' }, 405);
  }

  const bodyRes = await readBody(request);
  if (!bodyRes.ok) {
    return jsonRes(request, buildCorsHeaders, { success: false, error: 'Requête JSON invalide.' }, 400);
  }

  const body = bodyRes.data || {};
  const question = typeof body.question === 'string' ? body.question.trim().slice(0, 600) : '';
  const lat = Number(body.lat);
  const lon = Number(body.lon);
  const locationName =
    typeof body.locationName === 'string' && body.locationName.trim()
      ? body.locationName.trim().slice(0, 120)
      : 'Position analysée';
  const altitude =
    typeof body.altitude === 'number' && Number.isFinite(body.altitude)
      ? body.altitude
      : undefined;
  const skipAutoDetect = Boolean(body.skipAutoDetect);

  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return jsonRes(
      request,
      buildCorsHeaders,
      { success: false, error: 'Coordonnées géographiques valides requises.' },
      400
    );
  }

  try {
    if (path === '/api/field-resolve-location') {
      const resolvedLocation = await resolveFieldLocationFromQuestion({
        question,
        fallbackLat: lat,
        fallbackLon: lon,
        fallbackName: locationName,
        fallbackAltitude: altitude,
        skipAutoDetect,
      });
      return jsonRes(request, buildCorsHeaders, { success: true, resolvedLocation });
    }

    if (path === '/api/field-radar-verify') {
      if (!question) {
        return jsonRes(
          request,
          buildCorsHeaders,
          { success: false, error: 'Question et coordonnées géographiques valides requises.' },
          400
        );
      }
      const result = await runLiveFieldRadarVerify({
        question,
        lat,
        lon,
        locationName,
        altitude,
        skipAutoDetect,
        openMeteoApiKey: env.OPEN_METEO_API_KEY,
      });
      return jsonRes(request, buildCorsHeaders, result);
    }

    // /api/field-ensemble-5d
    const result = await runLiveFieldEnsemble5d({
      question:
        question ||
        'Fais-moi un résumé pratique complet sur les 5 prochains jours (pluie, bruine, neige, chaleur >30°C, soleil, UV, vent et orages).',
      lat,
      lon,
      locationName,
      altitude,
      skipAutoDetect,
      openMeteoApiKey: env.OPEN_METEO_API_KEY,
    });
    return jsonRes(request, buildCorsHeaders, result);
  } catch (err: any) {
    return jsonRes(
      request,
      buildCorsHeaders,
      {
        success: false,
        error: err?.message || 'Service météo temporairement indisponible.',
      },
      502
    );
  }
}
