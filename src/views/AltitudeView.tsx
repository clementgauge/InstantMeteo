import React, { useState, useEffect } from 'react';
import { 
  Mountain, 
  ThermometerSnowflake, 
  TrendingDown, 
  Layers, 
  Sun, 
  Wind, 
  Gauge, 
  Activity, 
  Droplets, 
  Flame, 
  ShieldAlert, 
  ArrowUpRight, 
  ArrowDownRight, 
  Sparkles,
  Info,
  Sliders,
  ChevronRight,
  Eye,
  Calculator,
  AlertTriangle,
  RefreshCw,
  Snowflake
} from 'lucide-react';
import { LocationPoint, CurrentWeather } from '../types/weather';
import { AltitudeMeteorologyCard } from '../components/AltitudeMeteorologyCard';
import { IsothermMultiAnalysisPanel } from '../components/IsothermMultiAnalysisPanel';
import {
  getIsothermComprehensiveDiagnostic,
  probeAltitudePrecipitationPhase,
  computeHumidityCalibratedLapseRate,
  computeIsothermFormulaBreakdown
} from '../utils/isothermCalculations';
import { calculateReliableFeelsLike } from '../utils/bioclimaticCalculations';

interface AltitudeViewProps {
  station: LocationPoint;
  weather: CurrentWeather;
  seniorMode: boolean;
  tempUnit: 'C' | 'F';
}

export const AltitudeView: React.FC<AltitudeViewProps> = ({
  station,
  weather,
  seniorMode,
  tempUnit
}) => {
  const stationAlt = station.altitude ?? 150;
  const currentTemp = weather.temperature;
  const windSpeed = weather.windSpeed;
  const rain = weather.precipitation;
  const humidity = weather.humidity;
  const isNight = !weather.isDay;

  // Custom user interactive altitude slider state
  const [customAltitude, setCustomAltitude] = useState<number>(Math.max(0, Math.min(4000, stationAlt)));

  // Interactive 0°C Isotherm & LPN Calculator state (pre-synced with active station)
  const [calcAltitude, setCalcAltitude] = useState<number>(Math.round(stationAlt));
  const [calcTempC, setCalcTempC] = useState<number>(Number(currentTemp.toFixed(1)));
  const [calcHumidityPct, setCalcHumidityPct] = useState<number>(Math.round(humidity));
  const [calcPrecipMm, setCalcPrecipMm] = useState<number>(Number(rain.toFixed(1)));
  const [calcCloudPct, setCalcCloudPct] = useState<number>(Math.round(weather.cloudCoverTotalPct ?? (humidity >= 80 ? 75 : 40)));
  const [calcIsStationSynced, setCalcIsStationSynced] = useState<boolean>(true);
  const [calcSimulatedInversion, setCalcSimulatedInversion] = useState<boolean>(false);

  useEffect(() => {
    setCustomAltitude(Math.max(0, Math.min(4000, stationAlt)));
    setCalcAltitude(Math.round(stationAlt));
    setCalcTempC(Number(currentTemp.toFixed(1)));
    setCalcHumidityPct(Math.round(humidity));
    setCalcPrecipMm(Number(rain.toFixed(1)));
    setCalcCloudPct(Math.round(weather.cloudCoverTotalPct ?? (humidity >= 80 ? 75 : 40)));
    setCalcIsStationSynced(true);
    setCalcSimulatedInversion(false);
  }, [station.id, stationAlt, currentTemp, humidity, rain, weather.cloudCoverTotalPct]);

  const syncCalculatorWithStation = () => {
    setCalcAltitude(Math.round(stationAlt));
    setCalcTempC(Number(currentTemp.toFixed(1)));
    setCalcHumidityPct(Math.round(humidity));
    setCalcPrecipMm(Number(rain.toFixed(1)));
    setCalcCloudPct(Math.round(weather.cloudCoverTotalPct ?? (humidity >= 80 ? 75 : 40)));
    setCalcIsStationSynced(true);
    setCalcSimulatedInversion(false);
  };

  const applyVersaillesExample = () => {
    setCalcAltitude(130);
    setCalcTempC(6.5);
    setCalcHumidityPct(65);
    setCalcPrecipMm(0);
    setCalcCloudPct(40);
    setCalcIsStationSynced(false);
    setCalcSimulatedInversion(false);
  };

  const applyInversionExample = () => {
    setCalcAltitude(350);
    setCalcTempC(-1.5);
    setCalcHumidityPct(92);
    setCalcPrecipMm(0);
    setCalcCloudPct(85);
    setCalcIsStationSynced(false);
    setCalcSimulatedInversion(true);
  };

  const fallbackIso = weather.altitudeMetrics
    ? null
    : getIsothermComprehensiveDiagnostic({
        stationAltitude: stationAlt,
        temperature: currentTemp,
        relativeHumidity: humidity,
        precipitationMm: rain,
        modelFreezingHeight: weather.isotherm0Meters ?? weather.freezingLevelHeight ?? null
      });

  const calibratedLapse = -Number(
    (computeHumidityCalibratedLapseRate(humidity, rain, currentTemp, weather.cloudCoverTotalPct) * 100).toFixed(2)
  );

  const altMetrics = weather.altitudeMetrics || {
    altitudeMeters: stationAlt,
    bioclimaticStage: 'Plaine / Littoral (< 300 m)',
    isotherm0Altitude: fallbackIso?.isotherm0Meters ?? 2000,
    snowRainLimitAltitude: fallbackIso?.snowRainLimitMeters ?? 1700,
    lapseRate: calibratedLapse,
    qfePressure: weather.pressure,
    qnhPressure: weather.pressureMsl ?? 1016,
    uvElevationFactor: 1.0,
    uvSnowReflectanceIndex: 1.0,
    frostRiskLevel: 'AUCUN',
    dewPoint: 8.5,
    evapotranspirationEt0: 3.5,
    djuHeat: 0,
    djuCool: 0
  };

  const topo = weather.topographicAnalysis;

  const formatTemp = (celsius: number) => {
    if (tempUnit === 'F') {
      const f = Math.round((celsius * 9/5 + 32) * 10) / 10;
      return `${f > 0 ? `+${f}` : f}°F`;
    }
    return `${celsius > 0 ? `+${celsius}` : celsius}°C`;
  };

  // Calculate physical metrics for any given altitude, anchored on the verified free-air 0°C isotherm
  const computeAltitudeMetrics = (targetAlt: number) => {
    const isValleyInversion = topo?.valleyInversion?.isActive && targetAlt < stationAlt;
    const probed = probeAltitudePrecipitationPhase(
      targetAlt,
      stationAlt,
      currentTemp,
      humidity,
      rain,
      altMetrics.isotherm0Altitude,
      altMetrics.snowRainLimitAltitude
    );
    let temp = probed.airTemperatureC;
    if (isValleyInversion && topo.valleyInversion.valleyBottomTemp !== undefined) {
      temp = topo.valleyInversion.valleyBottomTemp;
    }

    // Wind speed generally increases with altitude (+15% per 1000m)
    const altitudeWindFactor = 1 + (targetAlt / 1000) * 0.18;
    const simulatedWind = Math.round(windSpeed * altitudeWindFactor);

    // Ressenti / Windchill (formule d'Osczevski & Bluestein pour T <= 10°C)
    const feels = calculateReliableFeelsLike(
      temp,
      probed.relativeHumidityPct ?? humidity,
      simulatedWind,
      0
    );

    // Barometric pressure formula QFE (hPa)
    const pressureQfe = Math.round(1013.25 * Math.pow(1 - (0.0065 * targetAlt) / 288.15, 5.255));

    // Air density kg/m3 (approx)
    const airDensity = Number((1.225 * Math.pow(1 - 0.0065 * targetAlt / 288.15, 4.256)).toFixed(2));

    // UV Index elevation factor (+10% every 1000m)
    const simulatedUv = Math.round((weather.uvIndex || 3) * (1 + (targetAlt / 1000) * 0.12));

    // Precipitation state
    let precipState = 'Temps Sec';
    let precipBadge = 'bg-slate-800 text-slate-300 border-slate-700';
    if (rain > 0 || weather.weatherCode >= 50) {
      if (temp <= -1) {
        precipState = simulatedWind > 45 ? 'Blizzard / Neige soufflée' : 'Neige seule';
        precipBadge = 'bg-blue-500/20 text-blue-300 border-blue-500/40';
      } else if (temp <= 1.8) {
        precipState = 'Pluie & Neige mêlées';
        precipBadge = 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40';
      } else {
        precipState = 'Pluie liquide';
        precipBadge = 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
      }
    }

    // Bioclimatic Stage for targetAlt
    let stage = "Étage de Plaine (< 300 m)";
    if (targetAlt >= 3000) stage = "Étage Nival / Hautes Cimes (> 3000 m)";
    else if (targetAlt >= 2400) stage = "Étage Alpin (2400 - 3000 m)";
    else if (targetAlt >= 1600) stage = "Étage Subalpin (1600 - 2400 m)";
    else if (targetAlt >= 800) stage = "Étage Montagnard (800 - 1600 m)";
    else if (targetAlt >= 300) stage = "Étage Collinéen (300 - 800 m)";

    // Temp color class
    let tempColorClass = 'text-cyan-300';
    let tempBgClass = 'from-cyan-950/40 to-blue-950/30';
    if (temp <= -5) {
      tempColorClass = 'text-indigo-300';
      tempBgClass = 'from-indigo-950/60 to-purple-950/40';
    } else if (temp <= 0) {
      tempColorClass = 'text-blue-300';
      tempBgClass = 'from-blue-950/60 to-cyan-950/40';
    } else if (temp > 25) {
      tempColorClass = 'text-red-400';
      tempBgClass = 'from-red-950/50 to-amber-950/30';
    } else if (temp > 18) {
      tempColorClass = 'text-amber-300';
      tempBgClass = 'from-amber-950/40 to-yellow-950/20';
    } else if (temp > 8) {
      tempColorClass = 'text-emerald-300';
      tempBgClass = 'from-emerald-950/40 to-teal-950/20';
    }

    return {
      altitude: targetAlt,
      temperature: temp,
      feelsLike: feels,
      humidityPct: probed.relativeHumidityPct ?? humidity,
      dewPointC: probed.dewPointC ?? altMetrics.dewPoint,
      wetBulbTempC: probed.wetBulbTemperatureC,
      localLapseRateCPer100m: probed.localLapseRateCPer100m ?? altMetrics.lapseRate,
      isInversionLayer: probed.isInversionLayer ?? false,
      windSpeed: simulatedWind,
      pressureQfe,
      airDensity,
      uvIndex: simulatedUv,
      precipState,
      precipBadge,
      stage,
      tempColorClass,
      tempBgClass,
      iso0Diff: targetAlt - altMetrics.isotherm0Altitude
    };
  };

  const customMetrics = computeAltitudeMetrics(customAltitude);

  const calcObservedIso0 = calcIsStationSynced
    ? weather.altitudeMetrics?.isothermAnalysis?.finalIso0M ?? altMetrics.isotherm0Altitude
    : calcSimulatedInversion
    ? 2150
    : null;

  const isoBreakdown = computeIsothermFormulaBreakdown({
    altitudeMeters: calcAltitude,
    temperatureC: calcTempC,
    relativeHumidityPct: calcHumidityPct,
    precipitationMm: calcPrecipMm,
    cloudCoverPct: calcCloudPct,
    observedFreeAirIso0Meters: calcObservedIso0,
    isSurfaceInversionActive:
      (calcIsStationSynced && Boolean(topo?.valleyInversion?.isActive)) || calcSimulatedInversion
  });

  const getSliceMeta = (alt: number): { label: string; icon: string } => {
    if (alt === 0) return { label: 'Niveau de la Mer', icon: '🌊' };
    if (alt < 300) return { label: 'Plaine & Basses Vallées', icon: '🌾' };
    if (alt < 600) return { label: 'Collines & Piémonts', icon: '🍇' };
    if (alt < 800) return { label: 'Moyenne Montagne Basse', icon: '🌲' };
    if (alt < 1200) return { label: 'Étage Montagnard', icon: '🏡' };
    if (alt < 1600) return { label: 'Moyenne Montagne & Stations', icon: '⛷️' };
    if (alt < 2000) return { label: 'Étage Subalpin / Forêt', icon: '🏔️' };
    if (alt < 2400) return { label: 'Alpages & Limite Arbres', icon: '🌿' };
    if (alt < 3000) return { label: 'Étage Alpin & Cols', icon: '🦅' };
    if (alt < 3500) return { label: 'Haute Montagne & Glaciers', icon: '❄️' };
    return { label: 'Étage Nival / Hauts Sommets', icon: '🧊' };
  };

  // Exhaustive 100 m steps from 0 m to 4000 m (41 paliers réguliers de 100 m)
  const fullAltitudeSlices = Array.from({ length: 41 }, (_, idx) => {
    const alt = idx * 100;
    const meta = getSliceMeta(alt);
    return {
      alt,
      label: meta.label,
      icon: meta.icon,
      metrics: computeAltitudeMetrics(alt)
    };
  });

  return (
    <div className="space-y-4">
      {/* 1. Header Hero Banner: Altitude Observatory */}
      <div className="rounded-lg border border-slate-800 bg-[#0F172A] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-md border border-slate-700 bg-slate-800 text-[#0284C7]">
              <Mountain className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className={`font-bold text-white ${seniorMode ? 'text-2xl' : 'text-xl'}`}>
                  Profil Thermique & Observatoire d'Altitude
                </h2>
                <span className="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-300">
                  0 à 4 000 m
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1">
                Déclinaison de la température, du vent, du ressenti et de la pression par palier pour <strong>{station.name}</strong> (Altitude station : {stationAlt} m).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded-md border border-slate-800 bg-slate-900 px-3 py-2 text-left">
              <span className="text-[10px] font-semibold uppercase text-slate-400">Isotherme 0°C</span>
              <div className="text-base font-bold text-white">
                {altMetrics.isotherm0Altitude.toLocaleString('fr-FR')} <span className="text-xs font-normal text-slate-400">m</span>
              </div>
            </div>

            <div className="rounded-md border border-slate-800 bg-slate-900 px-3 py-2 text-left">
              <span className="text-[10px] font-semibold uppercase text-slate-400">Limite Pluie/Neige</span>
              <div className="text-base font-bold text-white">
                {altMetrics.snowRainLimitAltitude.toLocaleString('fr-FR')} <span className="text-xs font-normal text-slate-400">m</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Interactive Custom Altitude Explorer (Slider from 0 to 4000m) */}
      <div className="rounded-lg border border-slate-800 bg-[#0F172A] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-slate-800 text-[#0284C7] border border-slate-700">
              <Sliders className="h-4 w-4" />
            </div>
            <div>
              <h3 className={`font-bold text-white ${seniorMode ? 'text-lg' : 'text-base'}`}>
                Simulateur Altimétrique
              </h3>
              <p className="text-xs text-slate-400">
                Ajustez l'altitude pour observer les conditions physiques correspondantes.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setCustomAltitude(stationAlt)}
              className="rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-700 hover:text-white transition cursor-pointer"
            >
              Station ({stationAlt} m)
            </button>
            <button
              onClick={() => setCustomAltitude(altMetrics.isotherm0Altitude)}
              className="rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-sky-400 hover:bg-slate-700 transition cursor-pointer"
            >
              Isotherme 0°C ({altMetrics.isotherm0Altitude} m)
            </button>
          </div>
        </div>

        {/* Altitude Range Slider */}
        <div className="space-y-2 pt-1">
          <div className="flex justify-between items-center text-xs font-medium text-slate-300">
            <span>0 m</span>
            <span className="text-sm font-bold text-sky-400 bg-slate-900 px-3 py-1 rounded-md border border-slate-800">
              Altitude simulée : {customAltitude.toLocaleString('fr-FR')} m
            </span>
            <span>4 000 m</span>
          </div>

          <input
            type="range"
            min="0"
            max="4000"
            step="25"
            value={customAltitude}
            onChange={(e) => setCustomAltitude(Number(e.target.value))}
            className="w-full h-2 bg-slate-800 rounded appearance-none cursor-pointer accent-[#0284C7]"
          />

          {/* Quick preset altitude badges */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {[0, 300, 600, 1000, 1500, 2000, 2500, 3000, 3800].map((presetAlt) => (
              <button
                key={presetAlt}
                onClick={() => setCustomAltitude(presetAlt)}
                className={`rounded px-2 py-0.5 text-[11px] font-medium transition cursor-pointer ${
                  customAltitude === presetAlt
                    ? 'bg-[#0284C7] text-white'
                    : 'bg-slate-800 text-slate-400 hover:bg-slate-700 hover:text-slate-200'
                }`}
              >
                {presetAlt} m
              </button>
            ))}
          </div>
        </div>

        {/* Computed Live Simulation Output Cards */}
        <div className="rounded-lg border border-slate-800 bg-slate-900 p-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-center">
            {/* Température */}
            <div className="rounded-md border border-slate-800 bg-[#0F172A] p-2.5">
              <span className="text-[10px] font-semibold uppercase text-slate-400">Température</span>
              <div className={`text-xl font-bold mt-0.5 ${customMetrics.tempColorClass}`}>
                {formatTemp(customMetrics.temperature)}
              </div>
              <span className="text-[10px] text-slate-400">
                {customMetrics.localLapseRateCPer100m > 0 ? '+' : ''}
                {customMetrics.localLapseRateCPer100m.toFixed(2)}°C / 100m
              </span>
            </div>

            {/* Humidité locale & Tw */}
            <div className="rounded-md border border-slate-800 bg-[#0F172A] p-2.5">
              <span className="text-[10px] font-semibold uppercase text-slate-400">Humidité &amp; Tw</span>
              <div className="text-xl font-bold text-cyan-300 mt-0.5">
                {customMetrics.humidityPct}%
              </div>
              <span className="text-[10px] text-slate-400">
                Tw {formatTemp(customMetrics.wetBulbTempC)} • Td {formatTemp(customMetrics.dewPointC)}
              </span>
            </div>

            {/* Vent Estimé */}
            <div className="rounded-md border border-slate-800 bg-[#0F172A] p-2.5">
              <span className="text-[10px] font-semibold uppercase text-slate-400">Vent estimé</span>
              <div className="text-xl font-bold text-white mt-0.5">
                {customMetrics.windSpeed} <span className="text-xs font-normal text-slate-400">km/h</span>
              </div>
              <span className="text-[10px] text-slate-400">+18%/1000m</span>
            </div>

            {/* Pression QFE */}
            <div className="rounded-md border border-slate-800 bg-[#0F172A] p-2.5">
              <span className="text-[10px] font-semibold uppercase text-slate-400">Pression QFE</span>
              <div className="text-xl font-bold text-slate-200 mt-0.5">
                {customMetrics.pressureQfe} <span className="text-xs font-normal text-slate-400">hPa</span>
              </div>
              <span className="text-[10px] text-slate-400">{customMetrics.airDensity} kg/m³</span>
            </div>

            {/* Indice UV */}
            <div className="rounded-md border border-slate-800 bg-[#0F172A] p-2.5">
              <span className="text-[10px] font-semibold uppercase text-slate-400">Indice UV</span>
              <div className="text-xl font-bold text-amber-400 mt-0.5">
                UV {customMetrics.uvIndex}
              </div>
              <span className="text-[10px] text-slate-400">+12%/1000m</span>
            </div>

            {/* Précipitations */}
            <div className="rounded-md border border-slate-800 bg-[#0F172A] p-2.5 flex flex-col justify-center">
              <span className="text-[10px] font-semibold uppercase text-slate-400">Phase précipitations</span>
              <div className="mt-1">
                <span className={`inline-block rounded px-2 py-0.5 text-xs font-semibold border ${customMetrics.precipBadge}`}>
                  {customMetrics.precipState}
                </span>
              </div>
              <span className="text-[10px] text-slate-400 mt-0.5">
                {customAltitude >= altMetrics.isotherm0Altitude
                  ? `+${customAltitude - altMetrics.isotherm0Altitude} m au-dessus du 0°C`
                  : `${altMetrics.isotherm0Altitude - customAltitude} m sous le 0°C`}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 2A. Multi-Analyses Mondiales Isotherme 0°C (Radiosondages, Modèles NWP & Hypsométrie) */}
      {weather.altitudeMetrics?.isothermAnalysis && (
        <IsothermMultiAnalysisPanel
          report={weather.altitudeMetrics.isothermAnalysis}
          locationLabel={station.name}
          altitudeMeters={stationAlt}
          compact
        />
      )}

      {/* 2B. Calculateur Isotherme 0°C (Formule Adiabatique, Humidité, Inversion & LPN) */}
      <div className="rounded-lg border border-slate-800 bg-[#0F172A] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-slate-800 text-cyan-400 border border-slate-700">
              <Calculator className="h-4 w-4" />
            </div>
            <div>
              <h3 className={`font-bold text-white ${seniorMode ? 'text-lg' : 'text-base'}`}>
                Calculateur Isotherme 0°C &amp; Déduction Limite Pluie-Neige
              </h3>
              <p className="text-xs text-slate-400">
                Formule standard <span className="font-mono text-slate-300">Z₀ + (T₀ / 0,65 × 100)</span>, calibrage humidité (0,50 à 1,00 °C/100 m) et contrôle des inversions par radiosondage.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={syncCalculatorWithStation}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                calcIsStationSynced
                  ? 'border-cyan-500/60 bg-cyan-950/50 text-cyan-300'
                  : 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
              }`}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Station ({stationAlt} m)
            </button>
            <button
              onClick={applyVersaillesExample}
              className="rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-700 hover:text-white transition cursor-pointer"
            >
              Exemple 130 m / 6,5°C
            </button>
            <button
              onClick={applyInversionExample}
              className={`rounded-md border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                calcSimulatedInversion
                  ? 'border-amber-500/60 bg-amber-950/50 text-amber-300'
                  : 'border-slate-700 bg-slate-800 text-amber-300/90 hover:bg-slate-700'
              }`}
            >
              Cas inversion thermique
            </button>
          </div>
        </div>

        {/* Inputs Row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="rounded-md border border-slate-800 bg-slate-900 p-3 space-y-1.5 block">
            <span className="text-[11px] font-semibold uppercase text-slate-400 block">
              Altitude du point Z₀ (m)
            </span>
            <input
              type="number"
              min={0}
              max={4000}
              step={10}
              value={calcAltitude}
              onChange={(e) => {
                setCalcAltitude(Math.max(0, Math.min(4000, Number(e.target.value) || 0)));
                setCalcIsStationSynced(false);
                setCalcSimulatedInversion(false);
              }}
              className="w-full rounded border border-slate-700 bg-[#0F172A] px-2.5 py-1.5 text-sm font-bold text-white focus:border-cyan-500 focus:outline-none"
            />
            <input
              type="range"
              min={0}
              max={3000}
              step={10}
              value={Math.min(3000, calcAltitude)}
              onChange={(e) => {
                setCalcAltitude(Number(e.target.value));
                setCalcIsStationSynced(false);
                setCalcSimulatedInversion(false);
              }}
              className="w-full h-1.5 bg-slate-800 rounded appearance-none cursor-pointer accent-cyan-500"
            />
          </label>

          <label className="rounded-md border border-slate-800 bg-slate-900 p-3 space-y-1.5 block">
            <span className="text-[11px] font-semibold uppercase text-slate-400 block">
              Température mesurée T₀ (°C)
            </span>
            <input
              type="number"
              min={-25}
              max={40}
              step={0.5}
              value={calcTempC}
              onChange={(e) => {
                setCalcTempC(Math.max(-25, Math.min(40, Number(e.target.value) || 0)));
                setCalcIsStationSynced(false);
                setCalcSimulatedInversion(false);
              }}
              className="w-full rounded border border-slate-700 bg-[#0F172A] px-2.5 py-1.5 text-sm font-bold text-white focus:border-cyan-500 focus:outline-none"
            />
            <input
              type="range"
              min={-15}
              max={30}
              step={0.5}
              value={Math.max(-15, Math.min(30, calcTempC))}
              onChange={(e) => {
                setCalcTempC(Number(e.target.value));
                setCalcIsStationSynced(false);
                setCalcSimulatedInversion(false);
              }}
              className="w-full h-1.5 bg-slate-800 rounded appearance-none cursor-pointer accent-cyan-500"
            />
          </label>

          <label className="rounded-md border border-slate-800 bg-slate-900 p-3 space-y-1.5 block">
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase text-slate-400">
              <span>Humidité de l&apos;air</span>
              <span className="text-cyan-300 font-bold">{calcHumidityPct}%</span>
            </div>
            <input
              type="number"
              min={10}
              max={100}
              step={1}
              value={calcHumidityPct}
              onChange={(e) => {
                const v = Math.max(10, Math.min(100, Number(e.target.value) || 10));
                setCalcHumidityPct(v);
                setCalcCloudPct(v >= 80 ? 80 : 40);
                setCalcIsStationSynced(false);
              }}
              className="w-full rounded border border-slate-700 bg-[#0F172A] px-2.5 py-1.5 text-sm font-bold text-white focus:border-cyan-500 focus:outline-none"
            />
            <input
              type="range"
              min={10}
              max={100}
              step={1}
              value={calcHumidityPct}
              onChange={(e) => {
                const v = Number(e.target.value);
                setCalcHumidityPct(v);
                setCalcCloudPct(v >= 80 ? 80 : 40);
                setCalcIsStationSynced(false);
              }}
              className="w-full h-1.5 bg-slate-800 rounded appearance-none cursor-pointer accent-cyan-500"
            />
          </label>

          <label className="rounded-md border border-slate-800 bg-slate-900 p-3 space-y-1.5 block">
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase text-slate-400">
              <span>Précipitations (mm/h)</span>
              <span className="text-blue-300 font-bold">{calcPrecipMm.toFixed(1)} mm/h</span>
            </div>
            <input
              type="number"
              min={0}
              max={20}
              step={0.5}
              value={calcPrecipMm}
              onChange={(e) => {
                setCalcPrecipMm(Math.max(0, Math.min(20, Number(e.target.value) || 0)));
                setCalcIsStationSynced(false);
              }}
              className="w-full rounded border border-slate-700 bg-[#0F172A] px-2.5 py-1.5 text-sm font-bold text-white focus:border-cyan-500 focus:outline-none"
            />
            <input
              type="range"
              min={0}
              max={12}
              step={0.5}
              value={Math.min(12, calcPrecipMm)}
              onChange={(e) => {
                setCalcPrecipMm(Number(e.target.value));
                setCalcIsStationSynced(false);
              }}
              className="w-full h-1.5 bg-slate-800 rounded appearance-none cursor-pointer accent-blue-500"
            />
          </label>
        </div>

        {/* Formula Results Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          {/* 1. Formule Standard & Terrain */}
          <div className="rounded-lg border border-slate-800 bg-slate-900 p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase text-sky-400">
                1. Formule Standard (0,65 °C/100 m)
              </span>
            </div>
            <div className="text-2xl font-black text-white">
              {isoBreakdown.standardIso0Meters.toLocaleString('fr-FR')} <span className="text-sm font-normal text-slate-400">m</span>
            </div>
            <div className="rounded border border-slate-800 bg-[#0F172A] px-2.5 py-1.5 font-mono text-[11px] text-slate-300">
              {isoBreakdown.stationAltitudeMeters} + ({isoBreakdown.temperatureC} / 0,65 × 100) = <strong className="text-white">{isoBreakdown.standardIso0Meters.toLocaleString('fr-FR')} m</strong>
            </div>
            <div className="text-[11px] text-slate-400 flex items-center justify-between pt-0.5">
              <span>Règle de terrain (Z₀ + T₀ × 150) :</span>
              <strong className="text-slate-200 font-mono">{isoBreakdown.quickFieldIso0Meters.toLocaleString('fr-FR')} m</strong>
            </div>
          </div>

          {/* 2. Formule Calibrée Humidité */}
          <div className="rounded-lg border border-slate-800 bg-slate-900 p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase text-cyan-400">
                2. Calibré Humidité (HR {isoBreakdown.relativeHumidityPct}%)
              </span>
              <span className="font-mono text-[11px] font-bold text-cyan-300">
                -{isoBreakdown.humidityLapsePer100m.toFixed(2).replace('.', ',')} °C/100m
              </span>
            </div>
            <div className="text-2xl font-black text-cyan-200">
              {isoBreakdown.humidityCalibratedIso0Meters.toLocaleString('fr-FR')} <span className="text-sm font-normal text-slate-400">m</span>
            </div>
            <div className="rounded border border-slate-800 bg-[#0F172A] px-2.5 py-1.5 font-mono text-[11px] text-slate-300">
              {isoBreakdown.stationAltitudeMeters} + ({isoBreakdown.temperatureC} / {isoBreakdown.humidityLapsePer100m.toFixed(2).replace('.', ',')} × 100) = <strong className="text-cyan-300">{isoBreakdown.humidityCalibratedIso0Meters.toLocaleString('fr-FR')} m</strong>
            </div>
            <p className="text-[11px] text-slate-400">
              {isoBreakdown.airRegimeLabel} (enveloppe 0,50 humide à 1,00 °C/100 m sec).
            </p>
          </div>

          {/* 3. Radiosondage & Inversion Thermique */}
          <div className={`rounded-lg border p-3.5 space-y-2 ${
            isoBreakdown.isThermalInversionDetected
              ? 'border-amber-500/60 bg-amber-950/25'
              : 'border-slate-800 bg-slate-900'
          }`}>
            <div className="flex items-center justify-between">
              <span className={`text-[11px] font-bold uppercase flex items-center gap-1 ${
                isoBreakdown.isThermalInversionDetected ? 'text-amber-300' : 'text-emerald-400'
              }`}>
                {isoBreakdown.isThermalInversionDetected && <AlertTriangle className="h-3.5 w-3.5" />}
                3. Radiosondage &amp; Inversion
              </span>
              <span className="text-[11px] font-semibold text-slate-400">
                {calcIsStationSynced ? 'Station réelle' : calcSimulatedInversion ? 'Simulation' : 'Théorique'}
              </span>
            </div>
            <div className="text-2xl font-black text-white">
              {(isoBreakdown.observedFreeAirIso0Meters ?? isoBreakdown.recommendedIso0Meters).toLocaleString('fr-FR')}{' '}
              <span className="text-sm font-normal text-slate-400">m</span>
            </div>
            {isoBreakdown.isThermalInversionDetected && isoBreakdown.inversionReasonText ? (
              <p className="text-[11px] text-amber-200 leading-relaxed">
                {isoBreakdown.inversionReasonText}
              </p>
            ) : (
              <p className="text-[11px] text-slate-400 leading-relaxed">
                {isoBreakdown.observedFreeAirIso0Meters !== null
                  ? `Accord avec le radiosondage libre de ${station.name} (${isoBreakdown.observedFreeAirIso0Meters.toLocaleString('fr-FR')} m). En cas d'inversion hivernale au sol, la mesure par ballon-sonde prévaut.`
                  : "Mode calcul manuel : en situation d'inversion thermique (air froid plaqué au sol et doux en altitude), seule la mesure par ballon-sonde reste fiable."}
              </p>
            )}
          </div>

          {/* 4. Déduction Limite Pluie-Neige (LPN) & Tenue au Sol */}
          <div className="rounded-lg border border-slate-800 bg-slate-900 p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase text-indigo-300 flex items-center gap-1">
                <Snowflake className="h-3.5 w-3.5 text-blue-400" />
                4. Limite Pluie-Neige (LPN)
              </span>
              <span className="text-[11px] text-slate-400">
                Tw=0 : {isoBreakdown.wetBulbZeroMeters.toLocaleString('fr-FR')} m
              </span>
            </div>
            <div className="text-2xl font-black text-blue-200">
              {isoBreakdown.snowRainLimitActiveMeters.toLocaleString('fr-FR')} <span className="text-sm font-normal text-slate-400">m</span>
            </div>
            <div className="space-y-1 text-[11px] text-slate-300 border-t border-slate-800 pt-1.5">
              <div className="flex justify-between">
                <span className="text-slate-400">LPN nominale (fusion ~250 m sous Tw=0) :</span>
                <strong className="font-mono">{isoBreakdown.snowRainLimitNominalMeters.toLocaleString('fr-FR')} m</strong>
              </div>
              {isoBreakdown.isothermieDropMeters > 0 && (
                <div className="flex justify-between text-cyan-300">
                  <span>Effet d&apos;isothermie ({isoBreakdown.precipitationMm} mm/h) :</span>
                  <strong className="font-mono">-{isoBreakdown.isothermieDropMeters} m</strong>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-400">Tenue au sol estimée (LTN) :</span>
                <strong className="font-mono text-white">{isoBreakdown.groundSnowLimitMeters.toLocaleString('fr-FR')} m</strong>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Comprehensive Altitude Multi-Tier Table (0m to 4000m) */}
      <div className="rounded-lg border border-slate-800 bg-[#0F172A] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-slate-800 text-[#0284C7] border border-slate-700">
              <Layers className="h-4 w-4" />
            </div>
            <div>
              <h3 className={`font-bold text-white ${seniorMode ? 'text-lg' : 'text-base'}`}>
                Paliers de 100 m (0 - 4 000 m)
              </h3>
              <p className="text-xs text-slate-400">
                Profil ancré sur l'isotherme 0°C ({altMetrics.isotherm0Altitude} m) avec évolution locale par palier de 100 m et humidité relative.
              </p>
            </div>
          </div>

          <div className="text-xs text-slate-400 font-medium bg-slate-900 px-3 py-1 rounded-md border border-slate-800">
            Gradient moyen calibré (HR {humidity}%) : <strong className="text-sky-300">{altMetrics.lapseRate}°C / 100m</strong>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[540px] overflow-y-auto rounded-md border border-slate-800/80">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="sticky top-0 z-10 bg-slate-900">
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2.5 px-3 font-semibold">Étage &amp; Altitude</th>
                <th className="py-2.5 px-3 font-semibold">Température</th>
                <th className="py-2.5 px-3 font-semibold">Humidité &amp; Tw</th>
                <th className="py-2.5 px-3 font-semibold">Évolution / 100m</th>
                <th className="py-2.5 px-3 font-semibold">Ressenti / Vent</th>
                <th className="py-2.5 px-3 font-semibold">Pression</th>
                <th className="py-2.5 px-3 font-semibold">Précipitations</th>
                <th className="py-2.5 px-3 font-semibold">Position / 0°C</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {fullAltitudeSlices.map((tier) => {
                const isCurrentStationTier = Math.abs(tier.alt - stationAlt) < 50;
                const isIso0Tier = Math.abs(tier.alt - altMetrics.isotherm0Altitude) <= 50;
                const m = tier.metrics;
                return (
                  <tr 
                    key={tier.alt} 
                    className={`transition ${
                      isIso0Tier
                        ? 'bg-cyan-950/40 font-semibold text-white'
                        : isCurrentStationTier 
                        ? 'bg-slate-800/80 font-semibold text-white' 
                        : 'hover:bg-slate-900/60 text-slate-300'
                    }`}
                  >
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2">
                        <span className="text-sm">{tier.icon}</span>
                        <div>
                          <div className="font-semibold text-white flex items-center gap-1.5 flex-wrap">
                            <span>{tier.alt} m</span>
                            {isCurrentStationTier && (
                              <span className="rounded bg-[#0284C7] px-1.5 py-0.2 text-[10px] text-white">
                                Station
                              </span>
                            )}
                            {isIso0Tier && (
                              <span className="rounded bg-cyan-600 px-1.5 py-0.2 text-[10px] text-white">
                                Iso 0°C ({altMetrics.isotherm0Altitude}m)
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-slate-400">{tier.label}</span>
                        </div>
                      </div>
                    </td>

                    <td className="py-2.5 px-3">
                      <span className={`text-sm font-bold ${m.tempColorClass}`}>
                        {formatTemp(m.temperature)}
                      </span>
                    </td>

                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span className="text-cyan-300 font-semibold">{m.humidityPct}%</span>
                      <span className="text-[11px] text-slate-400 ml-1.5">
                        (Tw {formatTemp(m.wetBulbTempC)})
                      </span>
                    </td>

                    <td className="py-2.5 px-3 whitespace-nowrap font-mono text-xs">
                      <span className={m.isInversionLayer ? 'text-amber-300 font-bold' : 'text-sky-300'}>
                        {m.localLapseRateCPer100m > 0 ? `+${m.localLapseRateCPer100m.toFixed(2)}` : m.localLapseRateCPer100m.toFixed(2)}°C
                      </span>
                      {m.isInversionLayer && (
                        <span className="ml-1 text-[10px] text-amber-400 font-sans">(inv.)</span>
                      )}
                    </td>

                    <td className="py-2.5 px-3 text-slate-300 text-xs whitespace-nowrap">
                      <span>{formatTemp(m.feelsLike)}</span>
                      <span className="text-slate-500 ml-1">• {m.windSpeed} km/h</span>
                    </td>

                    <td className="py-2.5 px-3 text-slate-400 font-mono whitespace-nowrap">
                      {m.pressureQfe} hPa
                    </td>

                    <td className="py-2.5 px-3">
                      <span className={`inline-block rounded px-2 py-0.5 text-xs font-medium border ${m.precipBadge}`}>
                        {m.precipState}
                      </span>
                    </td>

                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {tier.alt >= altMetrics.isotherm0Altitude ? (
                        <span className="text-xs font-semibold text-sky-400">
                          +{tier.alt - altMetrics.isotherm0Altitude} m (Gel)
                        </span>
                      ) : (
                        <span className="text-xs font-semibold text-emerald-400">
                          {altMetrics.isotherm0Altitude - tier.alt} m sous le 0°C
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. Complete Microclimate, Inversions & Mountain Physics Card */}
      <AltitudeMeteorologyCard
        weather={weather}
        station={station}
        seniorMode={seniorMode}
      />
    </div>
  );
};
