-- Schéma de base de données Cloudflare D1 pour Instant Météo (Compétition & Signalements Citoyens)

-- 1. Table des Joueurs & Classement
CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,
  pseudo TEXT NOT NULL UNIQUE,
  total_points INTEGER NOT NULL DEFAULT 0,
  streak_days INTEGER NOT NULL DEFAULT 1,
  multiplier INTEGER NOT NULL DEFAULT 1,
  locations_count INTEGER NOT NULL DEFAULT 0,
  badges_count INTEGER NOT NULL DEFAULT 0,
  badge_title TEXT NOT NULL DEFAULT 'Apprenti Météo',
  minutes_spent INTEGER NOT NULL DEFAULT 0,
  unlocked_badges_json TEXT DEFAULT '[]',
  last_active TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_players_points ON players(total_points DESC);
CREATE INDEX IF NOT EXISTS idx_players_pseudo ON players(pseudo);

-- 2. Table des Signalements Météo Citoyens en direct
CREATE TABLE IF NOT EXISTS community_reports (
  id TEXT PRIMARY KEY,
  city TEXT NOT NULL,
  department TEXT,
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  weather_code TEXT NOT NULL,
  weather_label TEXT NOT NULL,
  emoji TEXT NOT NULL,
  temperature REAL,
  intensity TEXT DEFAULT 'MODÉRÉE',
  comment TEXT,
  reporter_pseudo TEXT NOT NULL,
  confirmations INTEGER DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_reports_created ON community_reports(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_city ON community_reports(city);

-- 3. Tables Trafic & Bouchons SkyMap en direct
CREATE TABLE IF NOT EXISTS traffic_incidents (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  lat REAL NOT NULL,
  lon REAL NOT NULL,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  delay_sec INTEGER NOT NULL DEFAULT 420,
  radius_m INTEGER NOT NULL DEFAULT 600,
  severity TEXT NOT NULL DEFAULT 'high',
  source TEXT NOT NULL DEFAULT 'community',
  confirmations INTEGER NOT NULL DEFAULT 1,
  reported_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_traffic_inc_expires ON traffic_incidents(expires_at);

CREATE TABLE IF NOT EXISTS traffic_cells (
  cell_key TEXT PRIMARY KEY,
  lat REAL NOT NULL,
  lon REAL NOT NULL,
  speed_sum REAL NOT NULL,
  count INTEGER NOT NULL DEFAULT 1,
  avg_speed_kmh REAL NOT NULL,
  free_flow_kmh REAL NOT NULL,
  ratio REAL NOT NULL,
  road_name TEXT DEFAULT '',
  mode TEXT NOT NULL DEFAULT 'car',
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_traffic_cells_updated ON traffic_cells(updated_at);

-- 4. Tables Télémétrie & Fréquentation Temps Réel (/api/stats/*)
CREATE TABLE IF NOT EXISTS site_live_sessions (
  session_id TEXT PRIMARY KEY,
  device_type TEXT NOT NULL DEFAULT 'desktop',
  first_seen INTEGER NOT NULL,
  last_seen INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_live_sessions_last_seen ON site_live_sessions(last_seen);

CREATE TABLE IF NOT EXISTS site_visits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL,
  device_type TEXT NOT NULL DEFAULT 'desktop',
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_site_visits_created ON site_visits(created_at);

-- 5. Table Temps d'attente aux remontées mécaniques (signalements skieurs réels)
CREATE TABLE IF NOT EXISTS lift_wait_reports (
  id TEXT PRIMARY KEY,
  resort_id TEXT NOT NULL,
  lift_key TEXT NOT NULL,
  lift_name TEXT NOT NULL,
  wait_minutes INTEGER,
  crowd_state TEXT NOT NULL DEFAULT 'fluid',
  reporter_pseudo TEXT NOT NULL DEFAULT 'Skieur',
  reported_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_lift_waits_resort_time ON lift_wait_reports(resort_id, reported_at DESC);

-- 6. Table des messages du salon de discussion citoyen
CREATE TABLE IF NOT EXISTS discussion_messages (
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
);

CREATE INDEX IF NOT EXISTS idx_discussion_channel_time ON discussion_messages(channel_id, created_at DESC);

-- 7. Table des messages de contact et signalements d'anomalies/bugs
CREATE TABLE IF NOT EXISTS contact_messages (
  id TEXT PRIMARY KEY,
  name TEXT DEFAULT '',
  email TEXT NOT NULL,
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  station_name TEXT DEFAULT '',
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_contact_messages_created ON contact_messages(created_at DESC);

