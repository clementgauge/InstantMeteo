import React from 'react';

export type NuancedWeatherCondition =
  | 'sunny'
  | 'sun-haze'
  | 'frost-sun'
  | 'mostly-sunny'
  | 'partly-cloudy'
  | 'mostly-cloudy'
  | 'overcast'
  | 'fog-sun'
  | 'fog'
  | 'sun-wind'
  | 'cloudy-wind'
  | 'drizzle'
  | 'sun-shower-light'
  | 'sun-shower'
  | 'rain-light'
  | 'rain-moderate'
  | 'rain-heavy'
  | 'rain-wind'
  | 'sleet'
  | 'snow-sun'
  | 'snow-light'
  | 'snow-moderate'
  | 'snow-heavy'
  | 'thunder-sun'
  | 'thunder-rain';

export interface DayWeatherVisualInput {
  weatherCode: number;
  precipitationMm?: number;
  precipitationProbPct?: number;
  sunshineHours?: number;
  snowfallCm?: number;
  tempMin?: number;
  tempMax?: number;
  windGustKmh?: number;
  /** Optional raw description fallback for display only */
  fallbackLabel?: string;
}

export interface NuancedWeatherProfile {
  condition: NuancedWeatherCondition;
  label: string;
  shortLabel: string;
  tone: 'sun' | 'cloud' | 'mist' | 'rain' | 'snow' | 'storm' | 'wind';
}

/**
 * Computes a nuanced, full-day representative weather condition & plain-French label
 * combining WMO code, daily rain total, rain probability, sunshine duration, snowfall,
 * temperature (frost/sleet), and wind gusts — avoiding overly binary icons.
 */
export function resolveNuancedDayWeather(input: DayWeatherVisualInput): NuancedWeatherProfile {
  const code = input.weatherCode ?? 2;
  const rain = Math.max(0, input.precipitationMm ?? 0);
  const prob = input.precipitationProbPct ?? (rain >= 2 ? 65 : rain >= 0.5 ? 40 : 10);
  const sun = input.sunshineHours ?? (code <= 1 ? 7 : code === 2 ? 4.5 : code === 3 ? 1.5 : 1.0);
  const snow = Math.max(0, input.snowfallCm ?? 0);
  const tMin = input.tempMin ?? 8;
  const tMax = input.tempMax ?? 15;
  const gust = input.windGustKmh ?? 20;

  const isThunder = code >= 95 && code <= 99;
  const isSnowCode = (code >= 71 && code <= 77) || code === 85 || code === 86;
  const isSleetCode = code === 66 || code === 67 || code === 68 || code === 69;
  const isFogCode = code === 45 || code === 48;
  const isDrizzleCode = code >= 51 && code <= 57;
  const isWindy = gust >= 52;
  const isFrostyMorning = tMin <= 0.5;
  const coldEnoughForSnow = tMax <= 3.0 && tMin <= 1.2;

  // 1. Thunderstorms (split isolated w/ sun vs widespread)
  if (isThunder) {
    if (sun >= 3.2 && rain < 8) {
      return {
        condition: 'thunder-sun',
        label: 'Éclaircies et risque orageux isolé',
        shortLabel: 'Orage isolé',
        tone: 'storm'
      };
    }
    return {
      condition: 'thunder-rain',
      label: 'Averses orageuses marquées',
      shortLabel: 'Orages',
      tone: 'storm'
    };
  }

  // 2. Mixed rain & snow (sleet)
  if (isSleetCode || (rain >= 0.6 && snow >= 0.1 && tMax > 0.5 && tMax <= 3.8)) {
    return {
      condition: 'sleet',
      label: 'Pluie et neige mêlées',
      shortLabel: 'Pluie/neige',
      tone: 'snow'
    };
  }

  // 3. Snowfall (nuanced by sunshine & intensity)
  if ((snow >= 0.4 && coldEnoughForSnow) || (isSnowCode && coldEnoughForSnow)) {
    if (snow >= 12 || code === 75) {
      return {
        condition: 'snow-heavy',
        label: isWindy ? 'Fortes chutes de neige et vent' : 'Chutes de neige soutenues',
        shortLabel: 'Neige forte',
        tone: 'snow'
      };
    }
    if (snow >= 4 || code === 73) {
      return {
        condition: 'snow-moderate',
        label: 'Chutes de neige régulières',
        shortLabel: 'Neige',
        tone: 'snow'
      };
    }
    if (sun >= 2.6) {
      return {
        condition: 'snow-sun',
        label: 'Giboulées de neige et éclaircies',
        shortLabel: 'Neige/soleil',
        tone: 'snow'
      };
    }
    return {
      condition: 'snow-light',
      label: 'Quelques flocons épars',
      shortLabel: 'Flocons',
      tone: 'snow'
    };
  }

  // 4. Rainy regimes (carefully tempered by actual sunshine hours & rain mm!)
  if (rain >= 10 || code === 65 || code === 82) {
    if (isWindy) {
      return {
        condition: 'rain-wind',
        label: 'Pluie soutenue et rafales',
        shortLabel: 'Pluie/vent',
        tone: 'rain'
      };
    }
    return {
      condition: 'rain-heavy',
      label: 'Pluie soutenue sur la journée',
      shortLabel: 'Pluie forte',
      tone: 'rain'
    };
  }

  if (rain >= 3.2) {
    if (sun >= 2.8) {
      return {
        condition: 'sun-shower',
        label: 'Ciel de traîne : soleil et averses',
        shortLabel: 'Soleil/averses',
        tone: 'rain'
      };
    }
    if (isWindy) {
      return {
        condition: 'rain-wind',
        label: 'Pluie fréquente et vent soutenu',
        shortLabel: 'Pluie/vent',
        tone: 'rain'
      };
    }
    return {
      condition: 'rain-moderate',
      label: 'Pluie modérée intermittente',
      shortLabel: 'Pluie modérée',
      tone: 'rain'
    };
  }

  // Light rain (0.5 to 3.2 mm): DO NOT slap a heavy storm cloud if the day has real sun!
  if (rain >= 0.5) {
    if (sun >= 4.2) {
      return {
        condition: 'sun-shower-light',
        label: 'Belles éclaircies et brève averse',
        shortLabel: 'Éclaircies/averse',
        tone: 'cloud'
      };
    }
    if (sun >= 2.4) {
      return {
        condition: 'sun-shower',
        label: 'Alternance d’éclaircies et d’ondées',
        shortLabel: 'Ondées/soleil',
        tone: 'rain'
      };
    }
    if (isDrizzleCode || rain <= 1.2) {
      return {
        condition: 'drizzle',
        label: 'Ciel gris et bruine passagère',
        shortLabel: 'Bruine',
        tone: 'mist'
      };
    }
    return {
      condition: 'rain-light',
      label: 'Pluie faible par moments',
      shortLabel: 'Pluie faible',
      tone: 'rain'
    };
  }

  // Trace rain / elevated rain probability with < 0.5 mm consensus
  if (isDrizzleCode || (rain >= 0.15 && prob >= 45 && sun < 2.2)) {
    return {
      condition: 'drizzle',
      label: 'Grisaille humide et quelques gouttes',
      shortLabel: 'Gris/bruine',
      tone: 'mist'
    };
  }

  if (rain >= 0.15 && prob >= 35 && sun >= 3.2) {
    return {
      condition: 'sun-shower-light',
      label: 'Éclaircies et faible risque d’ondée',
      shortLabel: 'Éclaircies/gouttes',
      tone: 'cloud'
    };
  }

  // 5. Fog / mist (distinguish persistent fog vs morning fog giving way to sun)
  if (isFogCode) {
    if (sun >= 2.5) {
      return {
        condition: 'fog-sun',
        label: 'Brouillard matinal puis éclaircies',
        shortLabel: 'Brume/soleil',
        tone: 'mist'
      };
    }
    return {
      condition: 'fog',
      label: 'Brouillard ou brume tenace',
      shortLabel: 'Brouillard',
      tone: 'mist'
    };
  }

  // 6. Dry regimes — finely graduated by ACTUAL sunshine hours + wind + frost!
  if (isWindy) {
    if (sun >= 4.5) {
      return {
        condition: 'sun-wind',
        label: 'Ensoleillé mais venté',
        shortLabel: 'Soleil/vent',
        tone: 'wind'
      };
    }
    return {
      condition: 'cloudy-wind',
      label: 'Ciel variable et rafales',
      shortLabel: 'Nuages/vent',
      tone: 'wind'
    };
  }

  if (sun >= 6.8 || (code === 0 && sun >= 5.2)) {
    if (isFrostyMorning) {
      return {
        condition: 'frost-sun',
        label: 'Soleil franc après gelée matinale',
        shortLabel: 'Soleil froid',
        tone: 'sun'
      };
    }
    return {
      condition: 'sunny',
      label: 'Journée largement ensoleillée',
      shortLabel: 'Grand soleil',
      tone: 'sun'
    };
  }

  if (sun >= 5.4) {
    if (code === 1) {
      return {
        condition: 'sun-haze',
        label: 'Soleil légèrement voilé',
        shortLabel: 'Soleil voilé',
        tone: 'sun'
      };
    }
    return {
      condition: 'mostly-sunny',
      label: 'Soleil dominant, quelques nuages',
      shortLabel: 'Peu nuageux',
      tone: 'sun'
    };
  }

  if (sun >= 3.5) {
    return {
      condition: 'partly-cloudy',
      label: 'Alternance soleil et passages nuageux',
      shortLabel: 'Éclaircies',
      tone: 'cloud'
    };
  }

  if (sun >= 1.7) {
    return {
      condition: 'mostly-cloudy',
      label: 'Très nuageux, rares éclaircies',
      shortLabel: 'Nuageux',
      tone: 'cloud'
    };
  }

  return {
    condition: 'overcast',
    label: 'Ciel gris et couvert toute la journée',
    shortLabel: 'Couvert',
    tone: 'mist'
  };
}

interface RichWeatherIconProps {
  condition: NuancedWeatherCondition;
  size?: number;
  className?: string;
}

const SunDisc: React.FC<{ cx?: number; cy?: number; r?: number; haze?: boolean }> = ({
  cx = 16,
  cy = 16,
  r = 6,
  haze = false
}) => (
  <g>
    <circle cx={cx} cy={cy} r={r + 2.8} fill="#fbbf24" opacity={haze ? 0.18 : 0.24} />
    {[0, 45, 90, 135, 180, 225, 270, 315].map(deg => {
      const rad = (deg * Math.PI) / 180;
      const x1 = cx + Math.cos(rad) * (r + 1.4);
      const y1 = cy + Math.sin(rad) * (r + 1.4);
      const x2 = cx + Math.cos(rad) * (r + 3.4);
      const y2 = cy + Math.sin(rad) * (r + 3.4);
      return (
        <line
          key={deg}
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          stroke="#f59e0b"
          strokeWidth={1.6}
          strokeLinecap="round"
          opacity={haze ? 0.65 : 0.95}
        />
      );
    })}
    <circle cx={cx} cy={cy} r={r} fill="#f59e0b" />
    <circle cx={cx - r * 0.25} cy={cy - r * 0.25} r={r * 0.52} fill="#fde68a" opacity={0.65} />
  </g>
);

const CloudShape: React.FC<{
  x?: number;
  y?: number;
  scale?: number;
  fill?: string;
  stroke?: string;
}> = ({ x = 0, y = 0, scale = 1, fill = '#e2e8f0', stroke = '#94a3b8' }) => (
  <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <path
      d="M7.5 21h12.2a4.3 4.3 0 0 0 .5-8.57A5.8 5.8 0 0 0 9.1 11.2a3.9 3.9 0 0 0-1.6 9.8Z"
      fill={fill}
      stroke={stroke}
      strokeWidth={1.1}
      strokeLinejoin="round"
    />
  </g>
);

const RainDrops: React.FC<{ count: 1 | 2 | 3 | 4; heavy?: boolean }> = ({ count, heavy = false }) => {
  const xs =
    count === 1 ? [16] : count === 2 ? [12.5, 19.5] : count === 3 ? [10.5, 16, 21.5] : [9, 13.8, 18.4, 23];
  return (
    <g>
      {xs.map((x, i) => (
        <line
          key={x}
          x1={x}
          y1={heavy ? 21.5 : 22.2}
          x2={x - (heavy ? 1.8 : 1.1)}
          y2={heavy ? 28.2 : i % 2 === 0 ? 26.8 : 25.8}
          stroke={heavy ? '#2563eb' : '#3b82f6'}
          strokeWidth={heavy ? 2 : 1.7}
          strokeLinecap="round"
        />
      ))}
    </g>
  );
};

const SnowFlakes: React.FC<{ count: 1 | 2 | 3 }> = ({ count }) => {
  const pts =
    count === 1
      ? [{ x: 16, y: 24.5 }]
      : count === 2
      ? [{ x: 12, y: 24.2 }, { x: 20, y: 25.2 }]
      : [{ x: 10.5, y: 24.2 }, { x: 16, y: 26.8 }, { x: 21.5, y: 24.2 }];
  return (
    <g fill="#38bdf8">
      {pts.map((p, i) => (
        <g key={i}>
          <circle cx={p.x} cy={p.y} r={count === 3 ? 1.8 : 1.6} />
          <circle cx={p.x} cy={p.y} r={0.8} fill="#e0f2fe" />
        </g>
      ))}
    </g>
  );
};

const MistBars: React.FC<{ yStart?: number; rows?: 2 | 3 }> = ({ yStart = 21.5, rows = 3 }) => (
  <g stroke="#94a3b8" strokeWidth={1.65} strokeLinecap="round">
    <line x1={6.5} y1={yStart} x2={25.5} y2={yStart} opacity={0.85} />
    <line x1={8.5} y1={yStart + 3.2} x2={23.5} y2={yStart + 3.2} opacity={0.65} />
    {rows === 3 && <line x1={11} y1={yStart + 6.4} x2={21} y2={yStart + 6.4} opacity={0.5} />}
  </g>
);

const WindSwirls: React.FC<{ yOffset?: number }> = ({ yOffset = 0 }) => (
  <g transform={`translate(0 ${yOffset})`} fill="none" stroke="#14b8a6" strokeWidth={1.65} strokeLinecap="round">
    <path d="M5 23h15a2.3 2.3 0 1 0-2.2-3" />
    <path d="M7.5 26.5h11a1.9 1.9 0 1 1-1.8 2.4" opacity={0.85} />
  </g>
);

const Bolt: React.FC<{ x?: number; y?: number; scale?: number }> = ({ x = 14.5, y = 18.5, scale = 1 }) => (
  <path
    transform={`translate(${x} ${y}) scale(${scale})`}
    d="M3 0L-1 5.5H2L0.5 10L6 3.5H2.8L5 0Z"
    fill="#f59e0b"
    stroke="#b45309"
    strokeWidth={0.6}
    strokeLinejoin="round"
  />
);

export const RichWeatherIcon: React.FC<RichWeatherIconProps> = ({
  condition,
  size = 28,
  className = ''
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      {condition === 'sunny' && <SunDisc cx={16} cy={16} r={6.8} />}

      {condition === 'sun-haze' && (
        <>
          <SunDisc cx={16} cy={14} r={6} haze />
          <g stroke="#cbd5e1" strokeWidth={1.8} strokeLinecap="round" opacity={0.9}>
            <line x1={6} y1={19.5} x2={26} y2={19.5} />
            <line x1={8.5} y1={23} x2={23.5} y2={23} />
          </g>
        </>
      )}

      {condition === 'frost-sun' && (
        <>
          <SunDisc cx={14.5} cy={14} r={5.8} />
          <g stroke="#06b6d4" strokeWidth={1.5} strokeLinecap="round">
            <line x1={23.5} y1={17.5} x2={23.5} y2={26.5} />
            <line x1={19} y1={22} x2={28} y2={22} />
            <line x1={20.5} y1={19} x2={26.5} y2={25} />
            <line x1={26.5} y1={19} x2={20.5} y2={25} />
          </g>
        </>
      )}

      {condition === 'mostly-sunny' && (
        <>
          <SunDisc cx={13} cy={12.5} r={5.4} />
          <CloudShape x={7.5} y={8} scale={0.78} fill="#f1f5f9" stroke="#94a3b8" />
        </>
      )}

      {condition === 'partly-cloudy' && (
        <>
          <SunDisc cx={19.5} cy={11.5} r={5} />
          <CloudShape x={1.5} y={4.5} scale={0.98} fill="#e2e8f0" stroke="#64748b" />
        </>
      )}

      {condition === 'mostly-cloudy' && (
        <>
          <SunDisc cx={21.5} cy={10} r={4.1} haze />
          <CloudShape x={7} y={1} scale={0.82} fill="#cbd5e1" stroke="#64748b" />
          <CloudShape x={0.5} y={5} scale={1.0} fill="#e2e8f0" stroke="#64748b" />
        </>
      )}

      {condition === 'overcast' && (
        <>
          <CloudShape x={7.5} y={-0.5} scale={0.85} fill="#94a3b8" stroke="#64748b" />
          <CloudShape x={0.5} y={4.5} scale={1.04} fill="#cbd5e1" stroke="#64748b" />
        </>
      )}

      {condition === 'fog-sun' && (
        <>
          <SunDisc cx={16} cy={12} r={5.4} />
          <MistBars yStart={19.5} rows={3} />
        </>
      )}

      {condition === 'fog' && (
        <>
          <CloudShape x={1.5} y={-1.5} scale={0.95} fill="#cbd5e1" stroke="#94a3b8" />
          <MistBars yStart={20.5} rows={3} />
        </>
      )}

      {condition === 'sun-wind' && (
        <>
          <SunDisc cx={13} cy={11} r={5.1} />
          <CloudShape x={10} y={4} scale={0.72} fill="#f1f5f9" stroke="#94a3b8" />
          <WindSwirls yOffset={-0.5} />
        </>
      )}

      {condition === 'cloudy-wind' && (
        <>
          <CloudShape x={1.5} y={-2} scale={0.98} fill="#cbd5e1" stroke="#64748b" />
          <WindSwirls yOffset={-0.5} />
        </>
      )}

      {condition === 'drizzle' && (
        <>
          <CloudShape x={1} y={0.5} scale={1.02} fill="#cbd5e1" stroke="#64748b" />
          <g fill="#60a5fa">
            <circle cx={11} cy={23.5} r={1.2} />
            <circle cx={16} cy={25.5} r={1.2} />
            <circle cx={21} cy={23.5} r={1.2} />
            <circle cx={13.5} cy={27.5} r={1} opacity={0.7} />
            <circle cx={18.5} cy={27.5} r={1} opacity={0.7} />
          </g>
        </>
      )}

      {condition === 'sun-shower-light' && (
        <>
          <SunDisc cx={20.5} cy={10.5} r={4.8} />
          <CloudShape x={0.5} y={2} scale={0.98} fill="#e2e8f0" stroke="#64748b" />
          <RainDrops count={1} />
        </>
      )}

      {condition === 'sun-shower' && (
        <>
          <SunDisc cx={20.5} cy={10} r={4.7} />
          <CloudShape x={0.5} y={1.5} scale={1.0} fill="#cbd5e1" stroke="#475569" />
          <RainDrops count={2} />
        </>
      )}

      {condition === 'rain-light' && (
        <>
          <CloudShape x={1} y={0.5} scale={1.02} fill="#cbd5e1" stroke="#64748b" />
          <RainDrops count={2} />
        </>
      )}

      {condition === 'rain-moderate' && (
        <>
          <CloudShape x={1} y={0} scale={1.04} fill="#94a3b8" stroke="#475569" />
          <RainDrops count={3} />
        </>
      )}

      {condition === 'rain-heavy' && (
        <>
          <CloudShape x={6.5} y={-2} scale={0.82} fill="#64748b" stroke="#475569" />
          <CloudShape x={0.5} y={1} scale={1.04} fill="#94a3b8" stroke="#334155" />
          <RainDrops count={4} heavy />
        </>
      )}

      {condition === 'rain-wind' && (
        <>
          <CloudShape x={1} y={-1.5} scale={0.98} fill="#94a3b8" stroke="#475569" />
          <g stroke="#2563eb" strokeWidth={1.75} strokeLinecap="round">
            <line x1={11} y1={20.5} x2={8.5} y2={25.5} />
            <line x1={16} y1={20.5} x2={13.5} y2={25.5} />
            <line x1={21} y1={20.5} x2={18.5} y2={25.5} />
          </g>
          <path d="M5 27.5h17a2 2 0 1 0-1.9-2.5" fill="none" stroke="#14b8a6" strokeWidth={1.55} strokeLinecap="round" />
        </>
      )}

      {condition === 'sleet' && (
        <>
          <CloudShape x={1} y={0.5} scale={1.02} fill="#cbd5e1" stroke="#475569" />
          <line x1={11.5} y1={22.2} x2={10.3} y2={26.6} stroke="#3b82f6" strokeWidth={1.75} strokeLinecap="round" />
          <line x1={20.5} y1={22.2} x2={19.3} y2={26.6} stroke="#3b82f6" strokeWidth={1.75} strokeLinecap="round" />
          <circle cx={16} cy={25} r={1.85} fill="#38bdf8" />
          <circle cx={16} cy={25} r={0.85} fill="#e0f2fe" />
        </>
      )}

      {condition === 'snow-sun' && (
        <>
          <SunDisc cx={20.5} cy={10} r={4.6} />
          <CloudShape x={0.5} y={1.5} scale={0.98} fill="#e2e8f0" stroke="#64748b" />
          <SnowFlakes count={2} />
        </>
      )}

      {condition === 'snow-light' && (
        <>
          <CloudShape x={1} y={0.5} scale={1.02} fill="#cbd5e1" stroke="#64748b" />
          <SnowFlakes count={1} />
        </>
      )}

      {condition === 'snow-moderate' && (
        <>
          <CloudShape x={1} y={0} scale={1.03} fill="#cbd5e1" stroke="#475569" />
          <SnowFlakes count={2} />
        </>
      )}

      {condition === 'snow-heavy' && (
        <>
          <CloudShape x={6.5} y={-2} scale={0.8} fill="#94a3b8" stroke="#64748b" />
          <CloudShape x={0.5} y={1} scale={1.04} fill="#cbd5e1" stroke="#475569" />
          <SnowFlakes count={3} />
        </>
      )}

      {condition === 'thunder-sun' && (
        <>
          <SunDisc cx={20.5} cy={10} r={4.6} />
          <CloudShape x={0.5} y={1.5} scale={0.98} fill="#94a3b8" stroke="#475569" />
          <Bolt x={13.5} y={18.5} scale={0.95} />
        </>
      )}

      {condition === 'thunder-rain' && (
        <>
          <CloudShape x={0.8} y={0} scale={1.03} fill="#64748b" stroke="#334155" />
          <line x1={10.5} y1={22} x2={9.2} y2={26.6} stroke="#3b82f6" strokeWidth={1.7} strokeLinecap="round" />
          <line x1={22} y1={22} x2={20.7} y2={26.6} stroke="#3b82f6" strokeWidth={1.7} strokeLinecap="round" />
          <Bolt x={14.2} y={18.5} scale={1.02} />
        </>
      )}
    </svg>
  );
};
