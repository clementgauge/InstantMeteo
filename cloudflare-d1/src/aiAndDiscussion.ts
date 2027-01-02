/**
 * Module IA (diagnostic, questions prévisionniste), Salon de discussion citoyen,
 * Modération des signalements et Messages de contact/anomalie pour Cloudflare Workers D1.
 * 100% Web Standard API — requêtes SQL paramétrées, zéro confiance envers le client pour isAdmin.
 */

import {
  answerWeatherQuestionLocally,
  buildStructuredDiagnosticLocally,
} from '../../src/services/localWeatherQa';

type CorsHeadersBuilder = (request: Request) => Record<string, string>;

export interface AiAndDiscussionDeps {
  db: D1Database;
  isAdmin: (request: Request) => Promise<boolean>;
  getPlayerToken: (request: Request) => Promise<{ pseudo?: string; sub?: string } | null>;
}

const ALLOWED_REACTIONS = new Set(['thumbsUp', 'storm', 'fire', 'rain', 'snow']);

let tablesInitialized = false;

async function ensureTables(db: D1Database): Promise<void> {
  if (tablesInitialized) return;
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS discussion_messages (
        id TEXT PRIMARY KEY,
        channel_id TEXT NOT NULL DEFAULT 'general',
        author TEXT NOT NULL,
        author_badge TEXT NOT NULL DEFAULT 'Observateur Citoyen',
        is_admin INTEGER NOT NULL DEFAULT 0,
        timestamp_label TEXT NOT NULL,
        content TEXT NOT NULL,
        location_tag TEXT DEFAULT '',
        weather_tag TEXT DEFAULT '',
        reactions_json TEXT NOT NULL DEFAULT '{"thumbsUp":0,"storm":0,"fire":0,"rain":0,"snow":0}',
        created_at INTEGER NOT NULL
      )`
    )
    .run();

  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS contact_messages (
        id TEXT PRIMARY KEY,
        name TEXT DEFAULT '',
        email TEXT NOT NULL,
        subject TEXT NOT NULL,
        message TEXT NOT NULL,
        station_name TEXT DEFAULT '',
        created_at INTEGER NOT NULL
      )`
    )
    .run();

  tablesInitialized = true;
}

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

function parseReactions(raw: unknown): Record<string, number> {
  const defaults = { thumbsUp: 0, storm: 0, fire: 0, rain: 0, snow: 0 };
  if (typeof raw !== 'string') return defaults;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return defaults;
    return {
      thumbsUp: Math.max(0, Math.floor(Number((parsed as any).thumbsUp) || 0)),
      storm: Math.max(0, Math.floor(Number((parsed as any).storm) || 0)),
      fire: Math.max(0, Math.floor(Number((parsed as any).fire) || 0)),
      rain: Math.max(0, Math.floor(Number((parsed as any).rain) || 0)),
      snow: Math.max(0, Math.floor(Number((parsed as any).snow) || 0)),
    };
  } catch {
    return defaults;
  }
}

export async function handleAiAndDiscussionRoutes(
  request: Request,
  url: URL,
  deps: AiAndDiscussionDeps,
  buildCorsHeaders: CorsHeadersBuilder
): Promise<Response | null> {
  const path = url.pathname;

  // 1. POST /api/diagnose
  if (path === '/api/diagnose' && request.method === 'POST') {
    const parsed = await readBody(request);
    if (!parsed.ok) return jsonRes(request, buildCorsHeaders, { error: 'Corps JSON invalide' }, 400);
    const { station, weather, anomaly } = parsed.data || {};
    if (!station || !weather) {
      return jsonRes(request, buildCorsHeaders, { error: 'Données station et météo requises' }, 400);
    }
    const diagnostic = buildStructuredDiagnosticLocally(station, weather, anomaly);
    return jsonRes(request, buildCorsHeaders, { success: true, diagnostic });
  }

  // 2. POST /api/ask-climatologist
  if (path === '/api/ask-climatologist' && request.method === 'POST') {
    const parsed = await readBody(request);
    if (!parsed.ok) return jsonRes(request, buildCorsHeaders, { error: 'Corps JSON invalide' }, 400);
    const { station, weather, question } = parsed.data || {};
    const cleanQ = typeof question === 'string' ? question.trim().slice(0, 400) : '';
    if (!cleanQ || !station || !weather) {
      return jsonRes(request, buildCorsHeaders, { error: 'Question, station et météo requises' }, 400);
    }
    const answer = answerWeatherQuestionLocally(station, weather, cleanQ);
    return jsonRes(request, buildCorsHeaders, { success: true, answer });
  }

  // 3. GET /api/discussion/messages
  if (path === '/api/discussion/messages' && request.method === 'GET') {
    await ensureTables(deps.db);
    const channel = (url.searchParams.get('channel') || '').trim().slice(0, 40);
    const stmt = channel
      ? deps.db
          .prepare(
            `SELECT id, channel_id, author, author_badge, is_admin, timestamp_label, content, location_tag, weather_tag, reactions_json
             FROM discussion_messages
             WHERE channel_id = ?1
             ORDER BY created_at DESC
             LIMIT 150`
          )
          .bind(channel)
      : deps.db.prepare(
          `SELECT id, channel_id, author, author_badge, is_admin, timestamp_label, content, location_tag, weather_tag, reactions_json
           FROM discussion_messages
           ORDER BY created_at DESC
           LIMIT 200`
        );
    const { results } = await stmt.all();
    const messages = (results || []).map((row: any) => ({
      id: String(row.id),
      channelId: String(row.channel_id || 'general'),
      author: String(row.author || ''),
      authorBadge: String(row.author_badge || 'Observateur Citoyen'),
      isAdmin: Boolean(row.is_admin),
      timestamp: String(row.timestamp_label || ''),
      content: String(row.content || ''),
      locationTag: String(row.location_tag || ''),
      weatherTag: String(row.weather_tag || ''),
      reactions: parseReactions(row.reactions_json),
    }));
    return jsonRes(request, buildCorsHeaders, { success: true, messages });
  }

  // 4. POST /api/discussion/messages
  if (path === '/api/discussion/messages' && request.method === 'POST') {
    const parsed = await readBody(request);
    if (!parsed.ok) return jsonRes(request, buildCorsHeaders, { error: 'Corps JSON invalide' }, 400);
    const msg = parsed.data || {};
    const cleanContent = typeof msg.content === 'string' ? msg.content.trim().slice(0, 800) : '';
    const cleanAuthor = typeof msg.author === 'string' ? msg.author.trim().slice(0, 32) : '';
    if (!cleanContent || !cleanAuthor) {
      return jsonRes(request, buildCorsHeaders, { error: 'Contenu ou auteur manquant' }, 400);
    }

    await ensureTables(deps.db);
    const callerIsAdmin = await deps.isAdmin(request);
    const id = `msg-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const channelId =
      (typeof msg.channelId === 'string' ? msg.channelId.trim() : 'general').slice(0, 40) || 'general';
    const authorBadge = callerIsAdmin
      ? 'Admin'
      : typeof msg.authorBadge === 'string' && msg.authorBadge.trim()
      ? msg.authorBadge.trim().slice(0, 64)
      : 'Observateur Citoyen';
    const locationTag = typeof msg.locationTag === 'string' ? msg.locationTag.trim().slice(0, 64) : '';
    const weatherTag = typeof msg.weatherTag === 'string' ? msg.weatherTag.trim().slice(0, 64) : '';
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const timestampLabel = `Aujourd'hui à ${hh}:${mm}`;
    const reactions = { thumbsUp: 0, storm: 0, fire: 0, rain: 0, snow: 0 };

    await deps.db
      .prepare(
        `INSERT INTO discussion_messages (
          id, channel_id, author, author_badge, is_admin, timestamp_label,
          content, location_tag, weather_tag, reactions_json, created_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)`
      )
      .bind(
        id,
        channelId,
        cleanAuthor,
        authorBadge,
        callerIsAdmin ? 1 : 0,
        timestampLabel,
        cleanContent,
        locationTag,
        weatherTag,
        JSON.stringify(reactions),
        Date.now()
      )
      .run();

    return jsonRes(request, buildCorsHeaders, {
      success: true,
      message: {
        id,
        channelId,
        author: cleanAuthor,
        authorBadge,
        isAdmin: callerIsAdmin,
        timestamp: timestampLabel,
        content: cleanContent,
        locationTag,
        weatherTag,
        reactions,
      },
    });
  }

  // 5. POST /api/discussion/messages/:id/reaction
  const reactionMatch = path.match(/^\/api\/discussion\/messages\/([^/]+)\/reaction$/);
  if (reactionMatch && request.method === 'POST') {
    const parsed = await readBody(request);
    if (!parsed.ok) return jsonRes(request, buildCorsHeaders, { error: 'Corps JSON invalide' }, 400);
    const id = decodeURIComponent(reactionMatch[1]).slice(0, 80);
    const reaction = typeof parsed.data?.reaction === 'string' ? parsed.data.reaction.trim() : '';
    if (!ALLOWED_REACTIONS.has(reaction)) {
      return jsonRes(request, buildCorsHeaders, { error: 'Réaction invalide' }, 400);
    }

    await ensureTables(deps.db);
    const row = (await deps.db
      .prepare('SELECT reactions_json FROM discussion_messages WHERE id = ?1')
      .bind(id)
      .first()) as { reactions_json?: string } | null;
    if (!row) {
      return jsonRes(request, buildCorsHeaders, { error: 'Message non trouvé' }, 404);
    }
    const reactions = parseReactions(row.reactions_json);
    reactions[reaction] = (reactions[reaction] || 0) + 1;
    await deps.db
      .prepare('UPDATE discussion_messages SET reactions_json = ?1 WHERE id = ?2')
      .bind(JSON.stringify(reactions), id)
      .run();
    return jsonRes(request, buildCorsHeaders, { success: true, reactions });
  }

  // 6. POST /api/discussion/messages/:id/delete (or /remove)
  const deleteMatch = path.match(/^\/api\/discussion\/messages\/([^/]+)\/(delete|remove)$/);
  if (deleteMatch && request.method === 'POST') {
    const id = decodeURIComponent(deleteMatch[1]).slice(0, 80);
    const callerIsAdmin = await deps.isAdmin(request);
    const playerToken = callerIsAdmin ? null : await deps.getPlayerToken(request);

    if (!callerIsAdmin && !playerToken) {
      return jsonRes(
        request,
        buildCorsHeaders,
        { error: 'Authentification requise pour supprimer un message' },
        401
      );
    }

    await ensureTables(deps.db);
    const target = (await deps.db
      .prepare('SELECT author FROM discussion_messages WHERE id = ?1')
      .bind(id)
      .first()) as { author?: string } | null;

    if (!callerIsAdmin && target) {
      const callerPseudo = String(playerToken?.pseudo || '').trim().toLowerCase();
      const targetAuthor = String(target.author || '').trim().toLowerCase();
      if (!callerPseudo || callerPseudo !== targetAuthor) {
        return jsonRes(
          request,
          buildCorsHeaders,
          { error: 'Vous ne pouvez supprimer que vos propres messages' },
          403
        );
      }
    }

    await deps.db.prepare('DELETE FROM discussion_messages WHERE id = ?1').bind(id).run();
    return jsonRes(request, buildCorsHeaders, { success: true, deleted: Boolean(target) });
  }

  // 7. POST /api/reports/:id/moderate (admin only)
  const moderateMatch = path.match(/^\/api\/reports\/([^/]+)\/moderate$/);
  if (moderateMatch && request.method === 'POST') {
    const callerIsAdmin = await deps.isAdmin(request);
    if (!callerIsAdmin) {
      return jsonRes(request, buildCorsHeaders, { error: 'Accès administrateur requis' }, 403);
    }
    const parsed = await readBody(request);
    if (!parsed.ok) return jsonRes(request, buildCorsHeaders, { error: 'Corps JSON invalide' }, 400);
    const id = decodeURIComponent(moderateMatch[1]).slice(0, 80);
    const action = typeof parsed.data?.action === 'string' ? parsed.data.action.trim() : '';
    if (action === 'delete' || action === 'reject') {
      await deps.db.prepare('DELETE FROM community_reports WHERE id = ?1').bind(id).run();
      return jsonRes(request, buildCorsHeaders, { success: true, action });
    }
    if (action === 'approve') {
      return jsonRes(request, buildCorsHeaders, { success: true, action: 'approve' });
    }
    return jsonRes(request, buildCorsHeaders, { error: 'Action de modération invalide' }, 400);
  }

  // 8. POST /api/contact (signalement d'anomalie, bug météo ou question)
  if (path === '/api/contact' && request.method === 'POST') {
    const parsed = await readBody(request);
    if (!parsed.ok) return jsonRes(request, buildCorsHeaders, { error: 'Corps JSON invalide' }, 400);
    const body = parsed.data || {};
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
    const email = typeof body.email === 'string' ? body.email.trim().slice(0, 160) : '';
    const subject =
      typeof body.subject === 'string' && body.subject.trim()
        ? body.subject.trim().slice(0, 120)
        : 'Question générale';
    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 2000) : '';
    const stationName =
      typeof body.stationName === 'string' ? body.stationName.trim().slice(0, 100) : '';

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonRes(request, buildCorsHeaders, { error: 'Adresse e-mail invalide' }, 400);
    }
    if (!message || message.length < 3) {
      return jsonRes(request, buildCorsHeaders, { error: 'Message trop court' }, 400);
    }

    await ensureTables(deps.db);
    const id = `cnt-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    await deps.db
      .prepare(
        `INSERT INTO contact_messages (id, name, email, subject, message, station_name, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`
      )
      .bind(id, name, email, subject, message, stationName, Date.now())
      .run();

    return jsonRes(request, buildCorsHeaders, {
      success: true,
      id,
      message: 'Votre message a bien été enregistré.',
    });
  }

  return null;
}
