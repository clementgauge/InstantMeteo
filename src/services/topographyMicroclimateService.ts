import { LocationPoint, CurrentWeather, TopographicMicroclimateAnalysis, AltitudeVerticalSlice } from '../types/weather';
import {
  calculatePhysicalIsotherm0,
  computeHumidityCalibratedLapseRate,
  generate100mAltitudeProfile
} from '../utils/isothermCalculations';

/**
 * Advanced Topographic & Microclimates Modeling Service
 * Analyzes mountain vs plain differences, valleys (vallons/combes), thermal inversions,
 * adiabatic lapse rates, and orographic effects (Foehn / Blocage orographique),
 * strictly anchored on the verified free-air 0°C isotherm and local humidity evolution per 100m step.
 */
export function calculateTopographicMicroclimate(
  station: LocationPoint,
  weather: CurrentWeather
): TopographicMicroclimateAnalysis {
  const stationAlt = station.altitude ?? 150;
  const currentTemp = weather.temperature;
  const humidity = weather.humidity;
  const windSpeed = weather.windSpeed;
  const isNight = !weather.isDay;
  const rain = weather.precipitation;
  const dewPoint = weather.altitudeMetrics?.dewPoint ?? (currentTemp - ((100 - humidity) / 5));

  const verifiedIso0 =
    weather.altitudeMetrics?.isotherm0Altitude ??
    weather.isotherm0Meters ??
    weather.freezingLevelHeight ??
    calculatePhysicalIsotherm0({
      stationAltitude: stationAlt,
      temperature: currentTemp,
      relativeHumidity: humidity,
      precipitationMm: rain,
      isNight
    });

  // Determine bioclimatic stage
  let bioclimaticStage = "Étage de Plaine & Basse Vallée (< 300 m)";
  if (stationAlt >= 2500) {
    bioclimaticStage = "Étage Alpin / Haute Cime (> 2500 m)";
  } else if (stationAlt >= 1800) {
    bioclimaticStage = "Étage Subalpin (1800 - 2500 m)";
  } else if (stationAlt >= 1100) {
    bioclimaticStage = "Étage Montagnard (1100 - 1800 m)";
  } else if (stationAlt >= 500) {
    bioclimaticStage = "Étage Collinéen / Moyenne Montagne (500 - 1100 m)";
  } else if (stationAlt >= 300) {
    bioclimaticStage = "Piedmont & Versants Collines (300 - 500 m)";
  }

  // 1. Valley Thermal Inversion Modeling
  const isRadiativeInversionFavorable = isNight && windSpeed < 12 && humidity > 60 && rain === 0;
  const isWinterSeason = [11, 0, 1, 2].includes(new Date().getMonth());
  const isValleyInversionActive = isRadiativeInversionFavorable || (isWinterSeason && windSpeed < 8 && weather.weatherCode <= 3);

  let inversionStrength: 'Nulle' | 'Modérée (+2°C à +4°C en pente)' | 'Forte (+5°C à +8°C sur les versants)' | 'Extrême (Lac d\'air froid / Combe)' = 'Nulle';
  let valleyBottomTemp = currentTemp;
  let slopeTemp = currentTemp;

  if (isValleyInversionActive) {
    const deltaInversion = stationAlt > 600 ? 5.5 : stationAlt > 200 ? 3.8 : 2.2;
    if (deltaInversion >= 5.0) {
      inversionStrength = "Forte (+5°C à +8°C sur les versants)";
    } else {
      inversionStrength = "Modérée (+2°C à +4°C en pente)";
    }
    valleyBottomTemp = Number((currentTemp - (deltaInversion * 0.6)).toFixed(1));
    slopeTemp = Number((currentTemp + (deltaInversion * 0.4)).toFixed(1));
  } else {
    valleyBottomTemp = Number((currentTemp + (stationAlt > 500 ? 1.8 : 0.4)).toFixed(1));
    slopeTemp = currentTemp;
  }

  // 2. Adiabatic Lapse Rates modulated continuously by humidity & precipitation
  const freeLapsePerM = computeHumidityCalibratedLapseRate(humidity, rain, currentTemp, weather.cloudCoverTotalPct);
  const freeLapsePer100m = -Number((freeLapsePerM * 100).toFixed(2));
  const isSaturated = humidity > 85 || rain > 0.15;
  const actualLapseRate = isValleyInversionActive ? 0.35 : freeLapsePer100m;

  const lapseRateType = isValleyInversionActive
    ? 'Inversion de température'
    : isSaturated
      ? 'Gradient humide saturé sous précipitations'
      : 'Gradient standard sec';

  // 3. Orographic Foehn Effect
  let foehnStatus: 'Actif (Effet de Foehn marqué sous le vent)' | 'Blocage orographique au vent' | 'Neutre / Absence d\'écoulement orographique' = 'Neutre / Absence d\'écoulement orographique';
  let windwardEnhance = 15;
  let leewardWarming = 1.0;
  let foehnDetails = "Écoulement atmosphérique homogène sans contraste orographique majeur.";

  if (stationAlt >= 400 && windSpeed >= 22) {
    if (weather.windDirection >= 160 && weather.windDirection <= 240) {
      foehnStatus = 'Actif (Effet de Foehn marqué sous le vent)';
      windwardEnhance = 65;
      leewardWarming = 4.2;
      foehnDetails = "Vent de Sud dynamique : effet de foehn actif sur les versants sous le vent (réchauffement adiabatique + assèchement brutal de la masse d'air).";
    } else if (weather.windDirection >= 290 || weather.windDirection <= 40) {
      foehnStatus = 'Blocage orographique au vent';
      windwardEnhance = 50;
      leewardWarming = 0.5;
      foehnDetails = "Flux de Nord/Nord-Ouest humide bloqué contre les reliefs : précipitations orographiques amplifiées et plafond nuageux bas.";
    }
  }

  // 4. Multi-Altitude Vertical Slices Profile — exact 100 m steps anchored at (iso0, 0.0°C)
  const minProfileAlt = 0;
  const maxProfileAlt = Math.max(3000, Math.min(4000, Math.ceil(Math.max(stationAlt + 1200, verifiedIso0 + 800) / 100) * 100));
  const stepStates = generate100mAltitudeProfile({
    minAltitudeMeters: minProfileAlt,
    maxAltitudeMeters: maxProfileAlt,
    stepMeters: 100,
    stationAltitudeMeters: stationAlt,
    stationTempC: currentTemp,
    stationHumidityPct: humidity,
    precipitationMm: rain,
    isotherm0Meters: verifiedIso0,
    cloudCoverPct: weather.cloudCoverTotalPct,
    isValleyInversionActive,
    valleyBottomTempC: valleyBottomTemp
  });

  const stageLabelForAlt = (alt: number): string => {
    if (alt === 0) return 'Niveau de la mer (0 m)';
    if (alt < 300) return `Plaine / Bas-fond (${alt} m)`;
    if (alt < 800) return `Collines & Coteaux (${alt} m)`;
    if (alt < 1500) return `Étage Montagnard (${alt} m)`;
    if (alt < 2200) return `Étage Subalpin (${alt} m)`;
    if (alt < 3000) return `Étage Alpin / Cols (${alt} m)`;
    return `Haute Montagne / Cimes (${alt} m)`;
  };

  const verticalProfile: AltitudeVerticalSlice[] = stepStates.map((st) => {
    const t = st.airTemperatureC;
    const altWind = Math.round(windSpeed * (1 + (st.altitudeMeters / 1000) * 0.16));
    const feels =
      t <= 10 && altWind >= 5
        ? Number((13.12 + 0.6215 * t - 11.37 * Math.pow(altWind, 0.16) + 0.3965 * t * Math.pow(altWind, 0.16)).toFixed(1))
        : Number((t - (st.altitudeMeters / 1000) * 0.5).toFixed(1));

    const pressureQfe = Math.round(1013.25 * Math.pow(1 - (0.0065 * st.altitudeMeters) / 288.15, 5.255));

    let precipState: 'Pluie liquide' | 'Pluie et neige mêlées' | 'Neige seule' | 'Neige soufflée / Blizzard' | 'Temps sec' = 'Temps sec';
    if (rain > 0.05 || weather.weatherCode >= 50) {
      if (st.wetBulbTemperatureC <= -0.5 || t <= -1.0) {
        precipState = altWind > 40 ? 'Neige soufflée / Blizzard' : 'Neige seule';
      } else if (st.wetBulbTemperatureC <= 1.2 || t <= 2.2) {
        precipState = 'Pluie et neige mêlées';
      } else {
        precipState = 'Pluie liquide';
      }
    }

    const iso0Diff = Math.round(st.altitudeMeters - verifiedIso0);
    const isoComparison =
      Math.abs(iso0Diff) <= 50
        ? `Au niveau de l'Isotherme 0°C (~${verifiedIso0} m)`
        : iso0Diff > 0
          ? `Au-dessus de l'Isotherme 0°C (+${iso0Diff} m)`
          : `Sous l'Isotherme 0°C (${iso0Diff} m)`;

    return {
      altitudeMeters: st.altitudeMeters,
      label: stageLabelForAlt(st.altitudeMeters),
      temperature: t,
      feelsLike: feels,
      humidityPct: st.humidityPct,
      dewPointC: st.dewPointC,
      wetBulbTempC: st.wetBulbTemperatureC,
      pressureQfe,
      precipitationState: precipState,
      lapseRateCPer100m: st.localLapseRateCPer100m,
      localEvolutionLabel: st.localEvolutionNote,
      isAtIsotherm0: st.isAtIsotherm0,
      isothermComparison: isoComparison
    };
  });

  return {
    stationAltitude: stationAlt,
    bioclimaticStage,
    valleyInversion: {
      isActive: isValleyInversionActive,
      strength: inversionStrength,
      valleyBottomTemp,
      slopeTemp,
      phenomenonDescription: isValleyInversionActive
        ? `Inversion thermique établie : l'air froid et dense stagne en fond de vallée (${valleyBottomTemp}°C), tandis que les versants et plateaux bénéficient d'un air plus doux (${slopeTemp}°C).`
        : "Gradient altimétrique normal : la température décroît régulièrement avec l'altitude sans accumulation d'air froid en cuvette.",
      riskFrostInDepressions: valleyBottomTemp <= 2.5
    },
    adiabaticLapseRates: {
      dryLapseRate: -0.98,
      saturatedLapseRate: -0.65,
      actualLocalLapseRate: actualLapseRate,
      lapseRateType,
      dewPointDepression: Number((currentTemp - dewPoint).toFixed(1))
    },
    orographicFoehnEffect: {
      windwardSidePrecipEnhancementPct: windwardEnhance,
      leewardSideFoehnWarmingC: leewardWarming,
      status: foehnStatus,
      details: foehnDetails
    },
    verticalProfile
  };
}
