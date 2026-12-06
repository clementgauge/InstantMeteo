import React, { useEffect, useMemo, useState } from 'react';
import {
  LocationPoint,
  DailyForecast,
  CurrentWeather
} from '../types/weather';
import {
  recordLocalityAltitude,
  resolveAndRecordLocalityAltitude
} from '../services/worldAltitudeService';

export interface FourteenDayDetailedTrendsCardProps {
  station: LocationPoint;
  currentTemp?: number;
  currentAnomaly?: number;
  dailyForecasts?: DailyForecast[];
  currentWeather?: CurrentWeather;
  seniorMode?: boolean;
  tempUnit?: 'C' | 'F';
  simplifiedMode?: boolean;
  embeddedHeightClassName?: string;
}

export const FourteenDayDetailedTrendsCard: React.FC<FourteenDayDetailedTrendsCardProps> = ({
  station,
  embeddedHeightClassName
}) => {
  const [isLoaded, setIsLoaded] = useState(false);
  const [loadTimedOut, setLoadTimedOut] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [isFullscreenExpanded, setIsFullscreenExpanded] = useState(false);

  useEffect(() => {
    resolveAndRecordLocalityAltitude({
      lat: station.latitude,
      lon: station.longitude,
      name: station.name,
      country: station.country,
      knownAltitude: station.altitude
    }).catch(() => {});
  }, [station.latitude, station.longitude, station.name, station.country, station.altitude]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event?.data?.type === 'IM_ALTITUDE_RECORDED' && event.data.payload) {
        const p = event.data.payload;
        if (typeof p.lat === 'number' && typeof p.lon === 'number' && typeof p.alt === 'number') {
          recordLocalityAltitude({
            lat: p.lat,
            lon: p.lon,
            alt: p.alt,
            name: String(p.name || 'Localité'),
            country: p.country ? String(p.country) : undefined,
            coastal: typeof p.coastal === 'number' ? p.coastal : undefined,
            relief: typeof p.relief === 'number' ? p.relief : undefined,
            exposure: typeof p.exposure === 'number' ? p.exposure : undefined,
            source: 'dem_90m',
            syncBackend: true
          });
        }
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  useEffect(() => {
    if (!isFullscreenExpanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFullscreenExpanded(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreenExpanded]);

  const iframeSrc = useMemo(() => {
    const params = new URLSearchParams();
    params.set('lat', String(station.latitude));
    params.set('lon', String(station.longitude));
    if (station.name) params.set('name', station.name);
    if (station.department) params.set('admin', station.department);
    if (station.country) params.set('country', station.country);
    const cc = station.countryCode || (station.isFrench ? 'FR' : '');
    if (cc) params.set('cc', cc);
    if (reloadNonce > 0) params.set('r', String(reloadNonce));
    return `/tendances-14-jours.html?${params.toString()}`;
  }, [
    station.latitude,
    station.longitude,
    station.name,
    station.department,
    station.country,
    station.countryCode,
    station.isFrench,
    reloadNonce
  ]);

  const iframeKey = `${station.latitude.toFixed(4)}-${station.longitude.toFixed(4)}-${reloadNonce}`;

  useEffect(() => {
    setIsLoaded(false);
    setLoadTimedOut(false);
    const timer = window.setTimeout(() => {
      setLoadTimedOut(true);
    }, 6500);
    return () => window.clearTimeout(timer);
  }, [iframeSrc]);

  const containerClassName = isFullscreenExpanded
    ? 'fixed inset-0 z-50 w-screen h-screen bg-[#eef3fa] m-0 p-0 overflow-hidden'
    : `relative w-full ${embeddedHeightClassName || 'h-[calc(100dvh-10.5rem)] sm:h-[calc(100dvh-6.75rem)] min-h-[680px]'} rounded-2xl border border-slate-700/70 bg-[#eef3fa] shadow-2xl overflow-hidden`;

  return (
    <div className={containerClassName}>
      {/* Compact non-intrusive action bar for Fullscreen / Reload */}
      <div className="absolute bottom-3 right-3 z-20 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setReloadNonce((n) => n + 1)}
          title="Actualiser les tendances 14 jours"
          className="px-2.5 py-1.5 rounded-lg bg-slate-900/85 hover:bg-slate-800 text-slate-100 border border-slate-700/80 shadow-md text-[11px] font-semibold backdrop-blur-md transition cursor-pointer"
        >
          Actualiser
        </button>
        <button
          type="button"
          onClick={() => setIsFullscreenExpanded((prev) => !prev)}
          title={isFullscreenExpanded ? 'Revenir dans l’application' : 'Afficher en plein écran'}
          className="px-2.5 py-1.5 rounded-lg bg-sky-600/90 hover:bg-sky-500 text-white border border-sky-400/50 shadow-md text-[11px] font-semibold backdrop-blur-md transition cursor-pointer"
        >
          {isFullscreenExpanded ? 'Quitter le plein écran' : 'Plein écran'}
        </button>
      </div>

      {!isLoaded && !loadTimedOut && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-[#eef3fa] text-slate-700 pointer-events-none">
          <div className="h-9 w-9 rounded-full border-3 border-blue-600 border-t-transparent animate-spin mb-3" />
          <span className="text-xs font-semibold tracking-wide text-slate-600">
            Chargement des tendances météo 14 jours — {station.name}…
          </span>
        </div>
      )}

      {!isLoaded && loadTimedOut && (
        <div className="absolute top-3 right-3 z-20 flex items-center gap-2 rounded-xl bg-white/95 border border-slate-300 px-3 py-2 shadow-lg text-xs text-slate-700">
          <span>Affichage lent détecté</span>
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="px-2.5 py-1 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-500 cursor-pointer"
          >
            Recharger
          </button>
          <a
            href={iframeSrc}
            target="_blank"
            rel="noopener noreferrer"
            className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-semibold border border-slate-300 hover:bg-slate-200"
          >
            Ouvrir
          </a>
        </div>
      )}

      <iframe
        key={iframeKey}
        src={iframeSrc}
        title={`Tendances météo 14 jours — ${station.name}`}
        onLoad={() => {
          setIsLoaded(true);
          setLoadTimedOut(false);
        }}
        style={{ width: '100%', height: '100%', border: 0, display: 'block', backgroundColor: '#eef3fa' }}
        className="block bg-[#eef3fa]"
        allow="geolocation; fullscreen"
      />
    </div>
  );
};

