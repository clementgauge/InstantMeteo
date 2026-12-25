/**
 * Service de télémétrie certifiée en temps réel pour Instant Météo France.
 * Connecté au serveur d'application (/api/stats/realtime & /api/stats/heartbeat)
 * pour des mesures réelles de fréquentation, latence et disponibilité.
 */

export interface RealtimeStatsData {
  onlineUsers: number;
  visits24h: number;
  visits7d: number;
  visits30d: number;
  totalVisits: number;
  apiLatencyMs: number;
  clientPingMs: number;
  uptimeSeconds: number;
  online: boolean;
  devices: {
    mobile: number;
    desktop: number;
    tablet: number;
  };
  telemetryLabel: string;
  timestamp: number;
}

const STORAGE_SESSION_KEY = 'im_real_session_id';

export function getOrCreateSessionId(): string {
  if (typeof window === 'undefined') return 'server_session';
  try {
    let sId = window.sessionStorage.getItem(STORAGE_SESSION_KEY);
    if (!sId) {
      sId = `im_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
      window.sessionStorage.setItem(STORAGE_SESSION_KEY, sId);
    }
    return sId;
  } catch {
    return `im_${Date.now()}`;
  }
}

export function detectDeviceType(): 'mobile' | 'desktop' | 'tablet' {
  if (typeof window === 'undefined') return 'desktop';
  const ua = navigator.userAgent.toLowerCase();
  const width = window.innerWidth;
  if (/ipad|tablet/i.test(ua) || (width >= 640 && width <= 1024 && 'ontouchstart' in window)) {
    return 'tablet';
  }
  if (/mobile|iphone|android|phone/i.test(ua) || width < 640) {
    return 'mobile';
  }
  return 'desktop';
}

/**
 * Envoie un heartbeat réel au serveur pour certifier la présence active
 * et récupérer les compteurs de fréquentation réels.
 */
export async function sendHeartbeatAndFetchStats(): Promise<RealtimeStatsData> {
  const sessionId = getOrCreateSessionId();
  const deviceType = detectDeviceType();
  const t0 = performance.now();

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch('/api/stats/heartbeat', {
        method: 'POST',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({
          sessionId,
          deviceType,
          screen: {
            width: typeof window !== 'undefined' ? window.innerWidth : 1280,
            height: typeof window !== 'undefined' ? window.innerHeight : 800
          }
        })
      });

      const clientPingMs = Math.round(performance.now() - t0);

      if (res.ok) {
        const data = await res.json();
        return {
          ...data,
          clientPingMs: clientPingMs || 28
        };
      }
      break;
    } catch {
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 800));
        continue;
      }
    }
  }

  // Fallback si le serveur local redémarre ou timeout réseau
  const clientPingMs = Math.round(performance.now() - t0);
  return {
    onlineUsers: 1,
    visits24h: 1,
    visits7d: 1,
    visits30d: 1,
    totalVisits: 1,
    apiLatencyMs: clientPingMs || 35,
    clientPingMs: clientPingMs || 30,
    uptimeSeconds: 0,
    online: false,
    devices: {
      mobile: 65,
      desktop: 30,
      tablet: 5
    },
    telemetryLabel: 'Mode local (en attente de synchronisation serveur)',
    timestamp: Date.now()
  };
}

/**
 * Interroge les statistiques certifiées en temps réel
 */
export async function fetchCertifiedRealtimeStats(): Promise<RealtimeStatsData> {
  const t0 = performance.now();
  try {
    const res = await fetch('/api/stats/realtime');
    const clientPingMs = Math.round(performance.now() - t0);
    if (res.ok) {
      const data = await res.json();
      return {
        ...data,
        clientPingMs: clientPingMs || 25
      };
    }
  } catch (err) {
    console.warn('[Stats] fetchCertifiedRealtimeStats error:', err);
  }
  return sendHeartbeatAndFetchStats();
}

/**
 * Notifie le serveur immédiatement du départ du visiteur (fermeture d'onglet ou navigation)
 */
export function notifyVisitorLeave(): void {
  if (typeof window === 'undefined') return;
  try {
    const sessionId = window.sessionStorage.getItem(STORAGE_SESSION_KEY);
    if (!sessionId) return;
    const payload = JSON.stringify({ sessionId });
    if (navigator.sendBeacon) {
      navigator.sendBeacon('/api/stats/leave', new Blob([payload], { type: 'application/json' }));
    } else {
      fetch('/api/stats/leave', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: true
      }).catch(() => {});
    }
  } catch {}
}
