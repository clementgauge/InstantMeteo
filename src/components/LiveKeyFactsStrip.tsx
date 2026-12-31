import React, { useMemo } from 'react';
import {
  Clock,
  Radar,
  Snowflake,
  CloudRain,
  Wind,
  Zap,
  Sparkles,
  ArrowUpRight,
} from 'lucide-react';
import { LocationPoint, CurrentWeather, HourlyForecast } from '../types/weather';
import { classifyPrecipitationPhase } from '../utils/precipitationPhase';

interface LiveKeyFactsStripProps {
  station: LocationPoint;
  weather: CurrentWeather;
  hourly: HourlyForecast[];
  onOpenRadar?: () => void;
  onAskAi?: (prompt: string) => void;
}

function formatDuration(minutes: number): string {
  if (minutes <= 0) return 'Sec';
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h${String(m).padStart(2, '0')}` : `${h}h00`;
}

export const LiveKeyFactsStrip: React.FC<LiveKeyFactsStripProps> = ({
  station,
  weather,
  hourly,
  onOpenRadar,
  onAskAi,
}) => {
  const facts = useMemo(() => {
    const nc = weather.nowcasting3h;
    const next24 = hourly.slice(0, 24);
    const rainHours24 = next24.filter(
      (h) => (h.precipitationMm ?? h.rainMm ?? 0) >= 0.1 || (h.snowfallCm ?? 0) >= 0.05
    );
    const totalSnow24 = Number(
      next24.reduce((s, h) => s + (h.snowfallCm ?? 0), 0).toFixed(1)
    );
    const totalRain24 = Number(
      next24.reduce((s, h) => s + (h.precipitationMm ?? h.rainMm ?? 0), 0).toFixed(1)
    );

    // 1. Duration of precipitation
    let durationMain = 'Sec sur 24h';
    let durationSub = 'Aucune précipitation prévue';
    if (nc?.isRainingNow) {
      const dur = nc.totalRainDurationMinutes || rainHours24.length * 60;
      durationMain = `En cours · ~${formatDuration(dur)}`;
      durationSub = nc.endTimeFormatted
        ? `Fin estimée vers ${nc.endTimeFormatted}`
        : `${rainHours24.length}h humide(s) sur 24h`;
    } else if (nc?.hasPrecipitationIn3h && nc.totalRainDurationMinutes > 0) {
      durationMain = `~${formatDuration(nc.totalRainDurationMinutes)} (3h)`;
      durationSub = nc.startTimeFormatted
        ? `Début vers ${nc.startTimeFormatted} (dans ${nc.startMinuteOffset ?? 0} min)`
        : `${rainHours24.length}h humide(s) sur 24h`;
    } else if (rainHours24.length > 0) {
      durationMain = `~${rainHours24.length}h sur 24h`;
      const first = rainHours24[0];
      durationSub = `Prochaine salve vers ${first.hourLabel || 'plus tard'}`;
    }

    // 2. Distance & ETA of next disturbance (using real radarProximity first, else hourly forecast)
    const rp = weather.radarProximity;
    const nearestRain =
      rp?.topRainEchoes300km?.[0] ?? rp?.topRainEchoes100km?.[0] ?? null;
    const nearestStorm = rp?.nearestThunderstorm ?? null;

    let distMain = 'Aucune cell. proche';
    let distSub = 'Ciel calme sur les prochains créneaux';
    let distAlert = false;

    if (nearestStorm && nearestStorm.distanceKm <= 250) {
      distAlert = nearestStorm.distanceKm <= 80;
      distMain = `Orage à ${Math.round(nearestStorm.distanceKm)} km (${nearestStorm.bearingCompass || ''})`;
      distSub = nearestStorm.estimatedArrivalMinutes
        ? `Arrivée est. ~${formatDuration(nearestStorm.estimatedArrivalMinutes)} · ${nearestStorm.stormSeverity}`
        : nearestStorm.distanceKm <= 30
        ? 'Très proche — vigilance rando'
        : 'Surveillance du déplacement';
    } else if (nearestRain && nearestRain.distanceKm <= 250) {
      distAlert = nearestRain.distanceKm <= 45;
      distMain = `Écho à ${Math.round(nearestRain.distanceKm)} km (${nearestRain.bearingCompass || ''})`;
      distSub = nearestRain.estimatedArrivalMinutes
        ? `Arrivée est. ~${formatDuration(nearestRain.estimatedArrivalMinutes)}`
        : `${nearestRain.intensityLabel || 'Précipitations'} détectées`;
    } else if (
      nc?.hasPrecipitationIn3h &&
      nc.startMinuteOffset !== null &&
      nc.startMinuteOffset !== undefined &&
      !nc.isRainingNow
    ) {
      distAlert = nc.startMinuteOffset <= 60;
      distMain = `Arrivée dans ${nc.startMinuteOffset} min`;
      distSub = `Vers ${nc.startTimeFormatted || 'bientôt'} · ${nc.totalAccumulation3hMm} mm/3h`;
    } else if (rainHours24.length > 0 && !nc?.isRainingNow) {
      const firstWet = rainHours24[0];
      distMain = `Dégradation vers ${firstWet.hourLabel}`;
      distSub = `${totalSnow24 >= 0.2 ? `~${totalSnow24} cm neige` : `${totalRain24} mm`} prévus sur 24h`;
    } else if (nc?.isRainingNow) {
      distMain = 'Sur zone actuellement';
      distSub = nc.endTimeFormatted ? `Éloignement vers ${nc.endTimeFormatted}` : 'Passage humide actif';
    }

    // 3. Precipitation phase & freezing level / LPN
    const phase = classifyPrecipitationPhase({
      rainMm: weather.precipitation ?? 0,
      snowfallCm: hourly[0]?.snowfallCm ?? 0,
      temperature: weather.temperature,
      dewPoint: weather.dewPoint,
      humidity: weather.humidity,
      weatherCode: weather.weatherCode,
      stationAltitude: station.altitude,
      isotherm0Meters: weather.isotherm0Meters ?? hourly[0]?.isotherm0Meters,
      snowRainLimitMeters: hourly[0]?.snowRainLimitMeters,
      isDark: true,
    });
    const iso0 = weather.isotherm0Meters ?? hourly[0]?.isotherm0Meters ?? null;
    const lpn = hourly[0]?.snowRainLimitMeters ?? (iso0 !== null ? Math.max(0, iso0 - 300) : null);

    // 4. Wind & convective risk
    const maxGust24 = Math.round(
      Math.max(weather.windGust || weather.windSpeed || 0, ...next24.map((h) => h.windGust || 0))
    );
    const maxCape24 = Math.round(
      Math.max(...next24.map((h) => h.convectiveCape ?? h.capeJkg ?? 0), 0)
    );

    return {
      durationMain,
      durationSub,
      distMain,
      distSub,
      distAlert,
      phase,
      totalSnow24,
      totalRain24,
      iso0,
      lpn,
      maxGust24,
      maxCape24,
    };
  }, [weather, hourly, station.altitude]);

  return (
    <section
      id="realtime-key-facts-strip"
      className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5"
    >
      {/* 1. Durée des précipitations */}
      <button
        type="button"
        onClick={() =>
          onAskAi?.(
            `Quelle est la durée exacte des précipitations à ${station.name} sur les prochaines heures et quand est-ce que ça s'arrête ?`
          )
        }
        className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1424] hover:border-sky-500/50 p-3.5 transition cursor-pointer shadow-sm group"
      >
        <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-sky-600 dark:text-sky-400">
          <span className="inline-flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5" />
            Durée des précipitations
          </span>
          <Sparkles className="h-3 w-3 opacity-60 group-hover:opacity-100" />
        </div>
        <div className="mt-1 text-base font-black text-slate-900 dark:text-white tabular-nums">
          {facts.durationMain}
        </div>
        <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
          {facts.durationSub}
        </div>
      </button>

      {/* 2. Distance & ETA de la prochaine perturbation */}
      <button
        type="button"
        onClick={onOpenRadar}
        className={`text-left rounded-2xl border p-3.5 transition cursor-pointer shadow-sm group ${
          facts.distAlert
            ? 'border-amber-400/60 bg-amber-50/70 dark:bg-amber-950/25 hover:border-amber-400'
            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1424] hover:border-cyan-500/50'
        }`}
      >
        <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-cyan-700 dark:text-cyan-400">
          <span className="inline-flex items-center gap-1.5">
            <Radar className="h-3.5 w-3.5" />
            Prochaine perturbation
          </span>
          <ArrowUpRight className="h-3.5 w-3.5 opacity-60 group-hover:opacity-100" />
        </div>
        <div className="mt-1 text-base font-black text-slate-900 dark:text-white tabular-nums truncate">
          {facts.distMain}
        </div>
        <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
          {facts.distSub}
        </div>
      </button>

      {/* 3. Phase précipitations & Iso 0°C / LPN */}
      <button
        type="button"
        onClick={() =>
          onAskAi?.(
            `Vérifie le type de précipitation réel (pluie, pluie-neige, neige, grésil ou verglas) et la limite pluie-neige à ${station.name} (${station.altitude} m).`
          )
        }
        className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1424] hover:border-indigo-500/50 p-3.5 transition cursor-pointer shadow-sm group"
      >
        <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
          <span className="inline-flex items-center gap-1.5">
            {facts.totalSnow24 >= 0.2 ? (
              <Snowflake className="h-3.5 w-3.5" />
            ) : (
              <CloudRain className="h-3.5 w-3.5" />
            )}
            Phase &amp; Iso 0 °C / LPN
          </span>
          <Sparkles className="h-3 w-3 opacity-60 group-hover:opacity-100" />
        </div>
        <div className="mt-1 text-base font-black text-slate-900 dark:text-white tabular-nums truncate">
          {facts.totalSnow24 >= 0.2
            ? `Neige ~${facts.totalSnow24.toFixed(1).replace('.', ',')} cm`
            : facts.phase.id !== 'SEC'
            ? facts.phase.shortLabel
            : facts.totalRain24 >= 0.2
            ? `Pluie (${facts.totalRain24} mm/24h)`
            : 'Temps sec'}
        </div>
        <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
          {facts.iso0 !== null ? `Iso 0 °C : ${Math.round(facts.iso0)} m` : `Alt. ${station.altitude} m`}
          {facts.lpn !== null ? ` · LPN ~${Math.round(facts.lpn)} m` : ''}
        </div>
      </button>

      {/* 4. Rafales max & instabilité convective */}
      <button
        type="button"
        onClick={() =>
          onAskAi?.(
            `Est-ce que le vent ou les nuages convectifs présentent un risque en sortie plein air ou randonnée autour de ${station.name} dans les prochaines heures ?`
          )
        }
        className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1424] hover:border-teal-500/50 p-3.5 transition cursor-pointer shadow-sm group"
      >
        <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-teal-700 dark:text-teal-400">
          <span className="inline-flex items-center gap-1.5">
            {facts.maxCape24 >= 500 ? <Zap className="h-3.5 w-3.5 text-amber-500" /> : <Wind className="h-3.5 w-3.5" />}
            Rafales &amp; Orage (24h)
          </span>
          <Sparkles className="h-3 w-3 opacity-60 group-hover:opacity-100" />
        </div>
        <div className="mt-1 text-base font-black text-slate-900 dark:text-white tabular-nums">
          Max {facts.maxGust24} km/h
        </div>
        <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
          {facts.maxCape24 >= 800
            ? `Forte instabilité (CAPE ${facts.maxCape24} J/kg)`
            : facts.maxCape24 >= 350
            ? `Instabilité modérée (CAPE ${facts.maxCape24})`
            : 'Atmosphère stable · faible risque orage'}
        </div>
      </button>
    </section>
  );
};
