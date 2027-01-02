export interface LocalQaStation {
  name?: string;
  department?: string;
  region?: string;
  altitude?: number;
  climateZone?: string;
}

export interface LocalQaWeather {
  temperature?: number;
  feelsLike?: number;
  tempMin?: number;
  tempMax?: number;
  humidity?: number;
  windSpeed?: number;
  windGusts?: number;
  windDirection?: number;
  uvIndex?: number;
  precipitation?: number;
  precipitationProbability?: number;
  cloudCover?: number;
  visibility?: number;
  weatherCode?: number;
  weatherDescription?: string;
  airQualityAqi?: number;
  airQualityLabel?: string;
  snowRainLimitMeters?: number;
  convectiveCape?: number;
  radarDetectedPrecipRateMmH?: number;
  isRadarReconciled?: boolean;
  radarReconciliationNotice?: string;
  nowcasting3h?: {
    statusHeadline?: string;
    statusSubtext?: string;
    totalAccumulation3hMm?: number;
    headline?: string;
  };
}

export interface LocalQaAnomaly {
  normalTemp?: number;
  tempAnomaly?: number;
  precipAnomalyPercentage?: number;
  severity?: string;
}

export interface LocalQaDiagnostic {
  summary: string;
  healthAdvice: string[];
  agricultureImpact: string;
  energyImpact: string;
  extremeRiskLevel: 'FAIBLE' | 'MODÉRÉ' | 'ÉLEVÉ' | 'EXTRÊME';
  vigilanceMessage: string;
  generatedAt: string;
}

function num(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function fmtTemp(n: number): string {
  return `${Math.round(n * 10) / 10}°C`;
}

function normalizeQuery(text: string): string {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function getEffectivePrecipMmH(weather: LocalQaWeather): number {
  const direct = num(weather.precipitation, 0);
  const radar = num(weather.radarDetectedPrecipRateMmH, 0);
  return Math.max(direct, radar);
}

function hasStormSignal(weather: LocalQaWeather): boolean {
  const code = num(weather.weatherCode, 0);
  const desc = normalizeQuery(weather.weatherDescription || '');
  const cape = num(weather.convectiveCape, 0);
  return code >= 95 || desc.includes('orage') || desc.includes('tonnerre') || cape >= 400;
}

function hasSnowSignal(weather: LocalQaWeather): boolean {
  const code = num(weather.weatherCode, 0);
  const desc = normalizeQuery(weather.weatherDescription || '');
  return (code >= 71 && code <= 77) || code === 85 || code === 86 || desc.includes('neige');
}

export function buildStructuredDiagnosticLocally(
  station: LocalQaStation,
  weather: LocalQaWeather,
  anomaly?: LocalQaAnomaly
): LocalQaDiagnostic {
  const city = String(station?.name || 'votre commune').trim().slice(0, 80);
  const temp = num(weather?.temperature, 15);
  const feels = num(weather?.feelsLike, temp);
  const humidity = num(weather?.humidity, 60);
  const wind = num(weather?.windSpeed, 0);
  const gusts = num(weather?.windGusts, wind);
  const uv = num(weather?.uvIndex, 0);
  const precip = getEffectivePrecipMmH(weather || {});
  const prob = num(weather?.precipitationProbability, precip > 0.1 ? 80 : 0);
  const code = num(weather?.weatherCode, 0);
  const normalTemp = num(anomaly?.normalTemp, temp);
  const tempDelta = num(anomaly?.tempAnomaly, Math.round((temp - normalTemp) * 10) / 10);
  const deltaText = `${tempDelta > 0 ? '+' : ''}${tempDelta}°C`;

  const isHeavyRain = precip >= 4 || (code >= 63 && code <= 65) || code === 82;
  const isWet = precip >= 0.1 || (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || Boolean(weather?.isRadarReconciled && precip > 0);
  const isStorm = hasStormSignal(weather || {});
  const isSnow = hasSnowSignal(weather || {});
  const isFrost = temp <= 2 || feels <= 0;
  const isStrongWind = gusts >= 55 || wind >= 35;
  const isHot = temp >= 28 || tempDelta >= 4;
  const isCold = temp <= 5 || tempDelta <= -3;

  const desc = String(weather?.weatherDescription || '').trim();
  const rainSourceNote =
    weather?.isRadarReconciled && num(weather?.radarDetectedPrecipRateMmH, 0) > 0.1
      ? ` Le radar en direct confirme des précipitations (~${num(weather.radarDetectedPrecipRateMmH, 0).toFixed(1)} mm/h).`
      : '';

  let summary = `À ${city}, il fait actuellement ${fmtTemp(temp)} (ressenti ${fmtTemp(feels)}), soit ${deltaText} par rapport à la normale de saison (${fmtTemp(normalTemp)}).`;
  if (desc) {
    summary += ` Conditions observées : ${desc.toLowerCase()}.`;
  }
  if (isStorm) {
    summary += ` Une activité orageuse est en cours ou proche avec des rafales jusqu'à ${Math.round(gusts)} km/h.${rainSourceNote}`;
  } else if (isHeavyRain) {
    summary += ` De fortes pluies touchent le secteur (environ ${precip.toFixed(1)} mm/h, humidité ${Math.round(humidity)}%).${rainSourceNote}`;
  } else if (isSnow) {
    summary += ` Des précipitations hivernales (neige ou pluie-neige) concernent le secteur.${rainSourceNote}`;
  } else if (isWet) {
    summary += ` Des précipitations faibles à modérées sont signalées (${precip.toFixed(1)} mm/h, risque ${Math.round(prob)}%).${rainSourceNote}`;
  } else if (isHot) {
    summary += ' La masse d’air est particulièrement chaude pour la région.';
  } else if (isCold) {
    summary += ' Le temps est frais à froid pour la période.';
  } else {
    summary += ' Les conditions restent globalement calmes et équilibrées.';
  }

  const healthAdvice: string[] = [];
  if (isStorm) {
    healthAdvice.push('Évitez de rester sous des arbres isolés ou près de zones dégagées pendant les éclairs.');
    healthAdvice.push('Limitez vos déplacements et mettez à l’abri les objets sensibles au vent.');
    healthAdvice.push(`Prudence sur la route : chaussées glissantes et visibilité réduite sous averses (rafales ~${Math.round(gusts)} km/h).`);
  } else if (isHeavyRain) {
    healthAdvice.push('Portez un vêtement imperméable et des chaussures antidérapantes pour sortir.');
    healthAdvice.push('Prudence au volant : risque d’aquaplaning et visibilité réduite sur la chaussée.');
    healthAdvice.push('Évitez les zones basses ou les routes exposées au ruissellement.');
  } else if (isSnow || isFrost) {
    healthAdvice.push('Protégez les extrémités (bonnet, gants, couches chaudes) face au froid.');
    healthAdvice.push('Attention aux plaques de verglas possibles sur les routes, trottoirs et ponts.');
    healthAdvice.push('Privilégiez des boissons chaudes et maintenez votre logement correctement chauffé.');
  } else if (isHot) {
    healthAdvice.push("Buvez régulièrement de l'eau sans attendre la soif (au moins 1,5 L par jour).");
    healthAdvice.push('Fermez volets et fenêtres entre 12h et 18h, puis aérez tôt le matin ou tard le soir.');
    healthAdvice.push(`Indice UV à ${Math.round(uv)} : privilégiez l’ombre et une protection solaire adaptée.`);
  } else if (isWet) {
    healthAdvice.push('Emportez un parapluie ou un imperméable pour vos déplacements extérieurs.');
    healthAdvice.push('Adaptez votre vitesse sur chaussée humide, notamment aux intersections.');
    healthAdvice.push(`Avec ${Math.round(humidity)}% d'humidité et ${fmtTemp(feels)} ressentis, couvrez-vous légèrement.`);
  } else {
    healthAdvice.push('Conditions favorables pour une sortie ou une activité en plein air.');
    healthAdvice.push('Aérez votre logement 10 à 15 minutes pour renouveler l’air intérieur.');
    healthAdvice.push(`Indice UV à ${Math.round(uv)} : ${uv >= 3 ? 'prévoyez lunettes de soleil ou crème solaire.' : 'exposition solaire modérée.'}`);
  }

  let agricultureImpact = "Les sols présentent un équilibre hydrique correct pour les jardins et cultures locales.";
  if (isHeavyRain || isWet) {
    agricultureImpact = 'Apport d’eau utile pour les sols ; inutile d’arroser et surveillez le drainage sur les parcelles argileuses.';
  } else if (isFrost) {
    agricultureImpact = 'Risque de gel sur les jeunes pousses et cultures sensibles : protégez les plantations fragiles.';
  } else if (isHot && num(anomaly?.precipAnomalyPercentage, 0) < 0) {
    agricultureImpact = 'Évaporation rapide de l’eau du sol : arrosez de préférence en soirée ou au petit matin.';
  }

  let energyImpact = 'Demande énergétique modérée sans tension particulière prévue sur le réseau.';
  if (isCold || isFrost) {
    energyImpact = 'Sollicitation accrue du chauffage pour conserver un bon confort thermique.';
  } else if (isHot) {
    energyImpact = 'Consommation plus élevée liée à la ventilation et à la climatisation en journée.';
  }

  let extremeRiskLevel: LocalQaDiagnostic['extremeRiskLevel'] = 'FAIBLE';
  if (anomaly?.severity === 'CRITICAL' || (isStorm && gusts >= 80) || precip >= 15) {
    extremeRiskLevel = 'ÉLEVÉ';
  } else if (anomaly?.severity === 'SEVERE' || isStorm || isHeavyRain || isSnow || isStrongWind || isHot) {
    extremeRiskLevel = 'MODÉRÉ';
  }

  let vigilanceMessage = 'Aucune vigilance particulière signalée sur les 24 prochaines heures.';
  if (isStorm) {
    vigilanceMessage = 'Vigilance orages : restez attentif à l’évolution radar et aux rafales.';
  } else if (isHeavyRain) {
    vigilanceMessage = 'Vigilance pluie : chaussées détrempées et cumuls rapides possibles sous les averses les plus actives.';
  } else if (isSnow || isFrost) {
    vigilanceMessage = 'Vigilance froid et verglas : prudence lors des déplacements matinaux et nocturnes.';
  } else if (isStrongWind) {
    vigilanceMessage = `Vigilance vent : rafales atteignant ${Math.round(gusts)} km/h, sécurisez les équipements extérieurs.`;
  } else if (isHot) {
    vigilanceMessage = 'Vigilance chaleur : limitez les efforts aux heures les plus chaudes et hydratez-vous.';
  }

  const now = new Date();
  const generatedAt = now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

  return {
    summary,
    healthAdvice,
    agricultureImpact,
    energyImpact,
    extremeRiskLevel,
    vigilanceMessage,
    generatedAt,
  };
}

export function answerWeatherQuestionLocally(
  station: LocalQaStation,
  weather: LocalQaWeather,
  question: string
): string {
  const city = String(station?.name || 'votre commune').trim().slice(0, 80);
  const q = normalizeQuery(question);
  const temp = num(weather?.temperature, 15);
  const feels = num(weather?.feelsLike, temp);
  const tMin = num(weather?.tempMin, temp);
  const tMax = num(weather?.tempMax, temp);
  const humidity = Math.round(num(weather?.humidity, 60));
  const wind = Math.round(num(weather?.windSpeed, 0));
  const gusts = Math.round(num(weather?.windGusts, wind));
  const uv = Math.round(num(weather?.uvIndex, 0));
  const cloud = Math.round(num(weather?.cloudCover, 0));
  const precip = getEffectivePrecipMmH(weather || {});
  const prob = Math.round(num(weather?.precipitationProbability, precip > 0.1 ? 80 : 0));
  const desc = String(weather?.weatherDescription || 'conditions variables').trim();
  const radarMm = num(weather?.radarDetectedPrecipRateMmH, 0);
  const isStorm = hasStormSignal(weather || {});
  const isSnow = hasSnowSignal(weather || {});
  const snowLimit = num(weather?.snowRainLimitMeters, 0);
  const nowHeadlineRaw =
    weather?.nowcasting3h?.statusHeadline || weather?.nowcasting3h?.headline || '';
  const nowHeadline = nowHeadlineRaw ? ` ${nowHeadlineRaw}` : '';

  if (/(plui|pleuv|bruin|avers|paraplu|radar|precipit|mouill|tremp)/.test(q)) {
    if (radarMm >= 4 || precip >= 4) {
      return `Oui, il pleut fortement à ${city} en ce moment (environ ${precip.toFixed(1)} mm/h${radarMm > 0.1 ? ', confirmé par le radar en direct' : ''}). Avec ${fmtTemp(temp)} et ${wind} km/h de vent, prévoyez un imperméable et soyez prudent sur la route.${nowHeadline}`;
    }
    if (precip >= 0.1 || prob >= 45) {
      return `Oui, un risque humide est présent sur ${city} (${precip > 0 ? `${precip.toFixed(1)} mm/h actuels` : `probabilité d'environ ${prob}%`}).${radarMm > 0.1 ? ' Des échos de pluie apparaissent sur le radar.' : ''} Prenez un parapluie par précaution.${nowHeadline}`;
    }
    return `Actuellement, le temps est sec à ${city} (${desc.toLowerCase()}, ${fmtTemp(temp)}, risque de pluie estimé à ${prob}%).${nowHeadline}`;
  }

  if (/(neig|flocon|ski|verglas|gel|glac|givr|blanc)/.test(q)) {
    const limitTxt = snowLimit > 0 ? ` La limite pluie-neige se situe vers ${Math.round(snowLimit)} m.` : '';
    if (isSnow) {
      return `Oui, des chutes de neige ou pluie-neige sont signalées vers ${city} avec ${fmtTemp(temp)}.${limitTxt} Attention à la chaussée qui peut devenir rapidement glissante.`;
    }
    if (temp <= 2 || tMin <= 0) {
      return `Un risque de gel ou de verglas est présent à ${city} (température actuelle ${fmtTemp(temp)}, minimale ${fmtTemp(tMin)}).${limitTxt} Prudence tôt le matin et en soirée, surtout si la route est humide.`;
    }
    return `Pas de neige attendue sur ${city} pour le moment : il fait ${fmtTemp(temp)} (minimale ${fmtTemp(tMin)}).${limitTxt}`;
  }

  if (/(orag|foudr|tonner|grel|eclair)/.test(q)) {
    if (isStorm) {
      return `Oui, un contexte orageux est en cours ou proche de ${city} avec des rafales possibles autour de ${gusts} km/h. Évitez les zones exposées et limitez les déplacements pendant les grains.`;
    }
    return `Aucun orage actif signalé actuellement sur ${city} (${desc.toLowerCase()}, ${fmtTemp(temp)}, rafales ${gusts} km/h).`;
  }

  if (/(vent|rafal|tempet|souffl|velo|paraplu)/.test(q)) {
    if (gusts >= 55 || wind >= 35) {
      return `Le vent souffle assez fort à ${city} : ${wind} km/h de moyenne avec des rafales jusqu'à ${gusts} km/h. Soyez prudent à vélo ou en deux-roues et sécurisez ce qui peut s'envoler.`;
    }
    if (gusts >= 30 || wind >= 20) {
      return `Le vent est modéré à ${city} (${wind} km/h, rafales vers ${gusts} km/h). Ça reste praticable, mais on sent bien le brassage d'air avec ${fmtTemp(feels)} ressentis.`;
    }
    return `Le vent est calme à faible sur ${city} (${wind} km/h, rafales max ${gusts} km/h).`;
  }

  if (/(ling|etend|sech)/.test(q)) {
    if (precip >= 0.1 || prob >= 40) {
      return `Mieux vaut garder le linge à l'intérieur à ${city} : il pleut ou le risque d'averse atteint ${prob}% avec ${humidity}% d'humidité.`;
    }
    if (humidity >= 80) {
      return `Le linge risque de sécher lentement dehors à ${city} à cause de l'humidité élevée (${humidity}%), malgré l'absence de pluie franche.`;
    }
    return `Oui, vous pouvez étendre le linge à ${city} : temps sec, ${humidity}% d'humidité et un petit vent de ${wind} km/h pour aider au séchage.`;
  }

  if (/(soleil|uv|bronz|crem|nuag|ciel|eclairc)/.test(q)) {
    if (cloud >= 80 || precip >= 0.2) {
      return `Le ciel est très chargé à ${city} (${cloud}% de couverture nuageuse, indice UV ${uv}). Les éclaircies restent rares pour le moment.`;
    }
    return `À ${city}, le ciel est à ${cloud}% couvert avec un indice UV de ${uv}. ${uv >= 3 ? 'Pensez à la protection solaire en milieu de journée.' : 'Le rayonnement UV reste faible.'}`;
  }

  if (/(brouillard|brum|visibil)/.test(q)) {
    const visKm = weather?.visibility ? Math.round(num(weather.visibility, 10000) / 1000) : null;
    const visText = visKm !== null ? ` Visibilité estimée autour de ${visKm} km.` : '';
    return `À ${city}, l'humidité est de ${humidity}% (${desc.toLowerCase()}).${visText} Adaptez votre vitesse si la brume se renforce localement.`;
  }

  if (/(air|pollut|allerg|sport|courir|sort|promen|marche|balad)/.test(q)) {
    const aqiText = weather?.airQualityLabel ? ` Qualité de l'air : ${weather.airQualityLabel}.` : '';
    if (isStorm || precip >= 4) {
      return `Ce n'est pas le meilleur moment pour une sortie longue à ${city} à cause des fortes précipitations (${precip.toFixed(1)} mm/h) et du vent (${wind} km/h).${aqiText}`;
    }
    if (precip >= 0.1) {
      return `Une sortie rapide est possible à ${city}, mais prévoyez un vêtement imperméable (${precip.toFixed(1)} mm/h, ${fmtTemp(temp)}).${aqiText}`;
    }
    return `Conditions correctes pour sortir à ${city} : ${fmtTemp(temp)} (ressenti ${fmtTemp(feels)}), vent ${wind} km/h et UV ${uv}.${aqiText}`;
  }

  if (/(habit|vetement|manteau|veste|pull|chaud|froid|ressenti|degre|temperat)/.test(q)) {
    if (feels <= 5) {
      return `À ${city}, il fait ${fmtTemp(temp)} mais le ressenti descend à ${fmtTemp(feels)} (vent ${wind} km/h). Mieux vaut un manteau chaud et bien se couvrir.`;
    }
    if (feels <= 14) {
      return `À ${city}, il fait ${fmtTemp(temp)} (ressenti ${fmtTemp(feels)}, mini ${fmtTemp(tMin)} / maxi ${fmtTemp(tMax)}). Une veste${precip >= 0.1 ? ' imperméable' : ' légère ou un pull'} est adaptée.`;
    }
    if (feels >= 26) {
      return `Il fait chaud à ${city} (${fmtTemp(temp)}, ressenti ${fmtTemp(feels)}, maxi ${fmtTemp(tMax)}). Privilégiez des vêtements légers et pensez à bien vous hydrater.`;
    }
    return `Températures douces à ${city} : ${fmtTemp(temp)} actuels (ressenti ${fmtTemp(feels)}, entre ${fmtTemp(tMin)} et ${fmtTemp(tMax)} sur la journée).`;
  }

  const rainPart =
    precip >= 0.1
      ? ` Pluie active (~${precip.toFixed(1)} mm/h${radarMm > 0.1 ? ', vue au radar' : ''}).`
      : prob >= 40
      ? ` Risque de pluie d'environ ${prob}%.`
      : ' Temps sec actuellement.';
  return `À ${city}, on relève ${fmtTemp(temp)} (ressenti ${fmtTemp(feels)}), ${desc.toLowerCase()}, humidité ${humidity}% et vent à ${wind} km/h (rafales ${gusts} km/h).${rainPart}${nowHeadline}`;
}
