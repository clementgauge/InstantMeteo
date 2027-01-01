import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Globe,
  RefreshCw,
  MapPin,
  AlertTriangle,
  Activity,
  Wind,
  Sun,
  Snowflake,
  Thermometer,
  CloudRain,
  Map as MapIcon,
  Search,
  X
} from 'lucide-react';

interface ZoneWeeklySnapshot {
  code: string;
  name: string;
  hubCity: string;
  group: 'FRANCE_REGION' | 'COUNTRY';
  continentOrArea: string;
  continent?: string;
  flag?: string;
  lat: number;
  lon: number;
  dataSource: 'forecast_16d' | 'seasonal_model' | 'climatology_blend';
  tMinMean: number;
  tMaxMean: number;
  tempMean: number;
  tempAnomalyC: number;
  rainTotalMm: number;
  normalRainWeekMm: number;
  precipAnomalyPct: number;
  snowTotalCm: number;
  gustMaxKmh: number;
  sunHoursPerDay: number;
  dominantCondition: string;
  riskHighlights: string[];
  summaryText: string;
}

interface LiveFourWeekBulletinPayload {
  generatedAtIso: string;
  generatedAtLabel: string;
  sourceSummary: string;
  isLive: boolean;
  weeks: Array<{
    weekIndex: 1 | 2 | 3 | 4;
    shortDateRange: string;
    weekLabel: string;
    confidencePct: number;
    dataBasis: string;
    franceRegions: ZoneWeeklySnapshot[];
    countries: ZoneWeeklySnapshot[];
    franceSummary: {
      avgTempAnomalyC: number;
      avgRainMm: number;
      wettestRegion: string;
      driestRegion: string;
      warmestRegion: string;
      coldestRegion: string;
      headline: string;
    };
    worldSummary: {
      avgTempAnomalyC: number;
      warmestCountry: string;
      coldestCountry: string;
      wettestCountry: string;
      headline: string;
    };
  }>;
}

interface GigaNationalFourWeekBulletinCardProps {
  seniorMode?: boolean;
  tempUnit?: 'C' | 'F';
}

const CONTINENT_FILTERS = ['Tous', 'Europe', 'Amériques', 'Asie & M.-O.', 'Afrique', 'Océanie'] as const;

function fmtTemp(c: number, unit: 'C' | 'F'): string {
  const val = unit === 'F' ? (c * 9) / 5 + 32 : c;
  return `${val.toFixed(1).replace('.', ',')}°${unit}`;
}

function fmtAnomaly(c: number, unit: 'C' | 'F'): string {
  const val = unit === 'F' ? (c * 9) / 5 : c;
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(1).replace('.', ',')}°${unit}`;
}

function sourceBadgeLabel(src: ZoneWeeklySnapshot['dataSource']): { label: string; cls: string } {
  if (src === 'forecast_16d') {
    return { label: 'Modèles 16 j en direct', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40' };
  }
  if (src === 'seasonal_model') {
    return { label: 'Modèle saisonnier', cls: 'bg-sky-500/15 text-sky-300 border-sky-500/40' };
  }
  return { label: 'Tendance climatologique', cls: 'bg-slate-800 text-slate-300 border-slate-700' };
}

function inferContinent(zone: ZoneWeeklySnapshot): string {
  if (zone.continent) return zone.continent;
  const area = zone.continentOrArea || '';
  if (area.startsWith('Europe')) return 'Europe';
  if (area.includes('Amérique') || area.includes('Caraïbes')) return 'Amériques';
  if (area.includes('Asie') || area.includes('Moyen-Orient')) return 'Asie & M.-O.';
  if (area.includes('Afrique')) return 'Afrique';
  if (area.includes('Océanie')) return 'Océanie';
  return 'Monde';
}

export const GigaNationalFourWeekBulletinCard: React.FC<GigaNationalFourWeekBulletinCardProps> = ({
  seniorMode = false,
  tempUnit = 'C'
}) => {
  const [liveBulletin, setLiveBulletin] = useState<LiveFourWeekBulletinPayload | null>(null);
  const [isLoadingLive, setIsLoadingLive] = useState<boolean>(true);
  const [liveError, setLiveError] = useState<string | null>(null);

  const [selectedWeekIndex, setSelectedWeekIndex] = useState<number>(1);
  const [selectedFrCode, setSelectedFrCode] = useState<string>('IDF');
  const [selectedCountryCode, setSelectedCountryCode] = useState<string>('ES');
  const [activeSubTab, setActiveSubTab] = useState<'regions' | 'countries'>('regions');
  const [selectedContinent, setSelectedContinent] = useState<string>('Tous');
  const [countrySearch, setCountrySearch] = useState<string>('');
  const [lastRefreshed, setLastRefreshed] = useState<string>('');

  const fetchLiveBulletin = useCallback(async (force = false) => {
    setIsLoadingLive(true);
    setLiveError(null);
    try {
      const res = await fetch(force ? '/api/four-week-bulletin?refresh=1' : '/api/four-week-bulletin');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json: LiveFourWeekBulletinPayload = await res.json();
      setLiveBulletin(json);
      setLastRefreshed(
        json.generatedAtLabel ||
          new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
      );
    } catch {
      setLiveError('Impossible de charger le bulletin à 4 semaines pour le moment. Réessayez dans un instant.');
    } finally {
      setIsLoadingLive(false);
    }
  }, []);

  useEffect(() => {
    fetchLiveBulletin(false);
  }, [fetchLiveBulletin]);

  const liveWeek =
    liveBulletin?.weeks.find((w) => w.weekIndex === selectedWeekIndex) ||
    liveBulletin?.weeks[0] ||
    null;

  const frRegions = liveWeek?.franceRegions || [];
  const countries = liveWeek?.countries || [];

  const filteredCountries = useMemo(() => {
    const q = countrySearch
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    return countries.filter((c) => {
      if (selectedContinent !== 'Tous' && inferContinent(c) !== selectedContinent) {
        return false;
      }
      if (!q) return true;
      const hay = `${c.name} ${c.hubCity} ${c.continentOrArea}`
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      return hay.includes(q);
    });
  }, [countries, selectedContinent, countrySearch]);

  const selectedFrZone = frRegions.find((r) => r.code === selectedFrCode) || frRegions[0] || null;
  const selectedCountryZone =
    filteredCountries.find((c) => c.code === selectedCountryCode) ||
    countries.find((c) => c.code === selectedCountryCode) ||
    filteredCountries[0] ||
    countries[0] ||
    null;

  const continentCounts = useMemo(() => {
    const map: Record<string, number> = { Tous: countries.length };
    for (const c of countries) {
      const k = inferContinent(c);
      map[k] = (map[k] || 0) + 1;
    }
    return map;
  }, [countries]);

  const renderZoneDetail = (zone: ZoneWeeklySnapshot, isCountry: boolean) => {
    const srcBadge = sourceBadgeLabel(zone.dataSource);
    return (
      <div className="rounded-2xl border border-blue-500/35 bg-slate-950/90 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-800">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-blue-500/20 text-blue-300 border border-blue-400/30">
                {isCountry ? `${zone.flag || '🌍'} ${zone.continentOrArea}` : `Région · ${zone.continentOrArea}`}
              </span>
              <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${srcBadge.cls}`}>
                {srcBadge.label}
              </span>
            </div>
            <h4 className="text-xl font-black text-white mt-1">
              {isCountry && zone.flag ? `${zone.flag} ` : ''}
              {zone.name}
              <span className="text-sm font-semibold text-slate-400 ml-2">({zone.hubCity})</span>
            </h4>
            <p className="text-xs text-sky-300 font-semibold">{zone.dominantCondition}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded-xl bg-slate-900 border border-slate-800 px-3 py-1.5 text-center">
              <span className="text-[10px] text-slate-400 block">Anomalie T°</span>
              <span className={`text-sm font-black ${zone.tempAnomalyC >= 0 ? 'text-rose-400' : 'text-cyan-400'}`}>
                {fmtAnomaly(zone.tempAnomalyC, tempUnit)}
              </span>
            </div>
            <div className="rounded-xl bg-slate-900 border border-slate-800 px-3 py-1.5 text-center">
              <span className="text-[10px] text-slate-400 block">Écart pluie</span>
              <span className={`text-sm font-black ${zone.precipAnomalyPct >= 0 ? 'text-blue-400' : 'text-amber-400'}`}>
                {zone.precipAnomalyPct >= 0 ? `+${zone.precipAnomalyPct}` : zone.precipAnomalyPct}%
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <div className="rounded-xl bg-slate-900 border border-slate-800 p-3">
            <span className="text-[10px] text-slate-400 flex items-center gap-1">
              <Thermometer className="h-3 w-3 text-sky-400" /> Mini moy.
            </span>
            <span className="text-sm font-black text-sky-300 mt-0.5 block">{fmtTemp(zone.tMinMean, tempUnit)}</span>
          </div>
          <div className="rounded-xl bg-slate-900 border border-slate-800 p-3">
            <span className="text-[10px] text-slate-400 flex items-center gap-1">
              <Thermometer className="h-3 w-3 text-amber-400" /> Maxi moy.
            </span>
            <span className="text-sm font-black text-amber-300 mt-0.5 block">{fmtTemp(zone.tMaxMean, tempUnit)}</span>
          </div>
          <div className="rounded-xl bg-slate-900 border border-slate-800 p-3">
            <span className="text-[10px] text-slate-400 flex items-center gap-1">
              <CloudRain className="h-3 w-3 text-blue-400" /> Pluie / éq.
            </span>
            <span className="text-sm font-black text-blue-300 mt-0.5 block">
              {zone.rainTotalMm.toFixed(1).replace('.', ',')} mm
            </span>
            <span className="text-[10px] text-slate-500">Normale ~{Math.round(zone.normalRainWeekMm)} mm</span>
          </div>
          <div className="rounded-xl bg-slate-900 border border-slate-800 p-3">
            <span className="text-[10px] text-slate-400 flex items-center gap-1">
              <Snowflake className="h-3 w-3 text-cyan-300" /> Neige
            </span>
            <span className="text-sm font-black text-cyan-200 mt-0.5 block">
              {zone.snowTotalCm > 0 ? `${zone.snowTotalCm.toFixed(1).replace('.', ',')} cm` : '0 cm'}
            </span>
          </div>
          <div className="rounded-xl bg-slate-900 border border-slate-800 p-3">
            <span className="text-[10px] text-slate-400 flex items-center gap-1">
              <Wind className="h-3 w-3 text-teal-300" /> Rafale max
            </span>
            <span className="text-sm font-black text-teal-200 mt-0.5 block">{zone.gustMaxKmh} km/h</span>
          </div>
          <div className="rounded-xl bg-slate-900 border border-slate-800 p-3">
            <span className="text-[10px] text-slate-400 flex items-center gap-1">
              <Sun className="h-3 w-3 text-yellow-400" /> Soleil / jour
            </span>
            <span className="text-sm font-black text-yellow-300 mt-0.5 block">
              {zone.sunHoursPerDay.toFixed(1).replace('.', ',')} h
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl bg-slate-900 border border-slate-800 p-4 space-y-1.5">
            <span className="text-xs font-bold text-cyan-400 uppercase tracking-wider block">
              Bilan météo détaillé ({liveWeek?.shortDateRange || `S+${selectedWeekIndex}`})
            </span>
            <p className="text-xs text-slate-200 leading-relaxed">{zone.summaryText}</p>
          </div>
          <div className="rounded-xl bg-slate-900 border border-slate-800 p-4 space-y-1.5">
            <span className="text-xs font-bold text-amber-400 uppercase tracking-wider block">
              Points à surveiller
            </span>
            <ul className="space-y-1.5">
              {zone.riskHighlights.map((r, i) => (
                <li key={i} className="text-xs text-slate-200 flex items-start gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0 mt-0.5" />
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    );
  };

  const frCount = frRegions.length || 13;
  const countriesCount = countries.length || 50;

  return (
    <div id="giga-national-four-week-bulletin" className="space-y-6">
      <div className="rounded-xl border border-slate-800 bg-gradient-to-br from-slate-900 via-blue-950/40 to-slate-900 p-5 sm:p-7 shadow-2xl backdrop-blur relative overflow-hidden">
        <div className="absolute top-0 right-0 -mt-10 -mr-10 h-64 w-64 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-emerald-400 text-xs font-black uppercase tracking-wider mb-1.5">
              <Globe className="h-4 w-4" />
              <span>
                Bilan à 4 semaines (S+1 à S+4) · {frCount} régions françaises &amp; {countriesCount} pays
              </span>
            </div>
            <h2 className={`font-black text-white ${seniorMode ? 'text-3xl' : 'text-2xl sm:text-3xl'}`}>
              Bulletin à 4 semaines : France &amp; Monde
            </h2>
            <p className="text-sm text-slate-300 mt-1 max-w-3xl leading-relaxed">
              {liveBulletin?.sourceSummary ||
                'Analyses par région française et par pays basées sur les prévisions 16 jours en direct (ECMWF, GFS, ICON) et le modèle saisonnier pour S+3 et S+4.'}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right hidden sm:block">
              <span className="text-[10px] text-slate-400 block font-semibold">
                {liveBulletin?.isLive ? 'Données en direct' : 'Actualisation continue'}
              </span>
              <span className="text-xs font-bold text-emerald-400 flex items-center gap-1 justify-end">
                <span
                  className={`h-2 w-2 rounded-full ${
                    isLoadingLive ? 'bg-amber-400 animate-ping' : 'bg-emerald-400 animate-pulse'
                  }`}
                />
                {isLoadingLive ? 'Chargement...' : lastRefreshed || '—'}
              </span>
            </div>
            <button
              onClick={() => fetchLiveBulletin(true)}
              disabled={isLoadingLive}
              className="flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-60 border border-slate-700 text-slate-200 px-3.5 py-2 text-xs font-bold transition shadow cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoadingLive ? 'animate-spin' : ''}`} />
              <span>Actualiser</span>
            </button>
          </div>
        </div>

        {(liveWeek || liveError) && (
          <div className="mt-5 pt-4 border-t border-slate-800/80 space-y-1.5 text-xs text-slate-200 leading-relaxed">
            <div className="flex items-center gap-2 text-emerald-400 font-bold uppercase tracking-wider">
              <Activity className="h-4 w-4" />
              <span>L’essentiel pour la semaine S+{selectedWeekIndex} :</span>
            </div>
            {liveWeek && (
              <p className="text-slate-100 font-medium text-xs sm:text-sm">
                {liveWeek.franceSummary.headline} {liveWeek.worldSummary.headline}
              </p>
            )}
            {liveError && <p className="text-[11px] text-amber-300 mt-1">{liveError}</p>}
          </div>
        )}
      </div>

      {/* Week selector & 2 clean live tabs ONLY (France regions & International) */}
      <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 shadow-xl backdrop-blur space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-bold text-slate-400 uppercase">Choisissez la semaine :</span>
          <span className="text-xs text-emerald-400 font-bold">
            {liveWeek?.dataBasis || 'Chargement des prévisions en direct…'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {([1, 2, 3, 4] as const).map((wIdx) => {
            const lw = liveBulletin?.weeks.find((x) => x.weekIndex === wIdx);
            const isSel = wIdx === selectedWeekIndex;
            const conf = lw?.confidencePct ?? (wIdx === 1 ? 86 : wIdx === 2 ? 70 : wIdx === 3 ? 54 : 42);
            return (
              <button
                key={wIdx}
                onClick={() => setSelectedWeekIndex(wIdx)}
                className={`rounded-2xl border p-3.5 text-left transition flex flex-col justify-between cursor-pointer ${
                  isSel
                    ? 'bg-emerald-600/20 border-emerald-500 shadow-lg shadow-emerald-500/20 ring-1 ring-emerald-400'
                    : 'bg-slate-950/80 border-slate-800 hover:bg-slate-800'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-black text-emerald-400">Semaine S+{wIdx}</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                      {conf}% fiab.
                    </span>
                  </div>
                  <h4 className="font-bold text-white text-xs">{lw?.shortDateRange || `Semaine +${wIdx}`}</h4>
                </div>
                <div className="mt-2 text-[11px] text-slate-300 line-clamp-1">
                  {lw
                    ? `France : ${fmtAnomaly(lw.franceSummary.avgTempAnomalyC, tempUnit)} · ${Math.round(lw.franceSummary.avgRainMm)} mm`
                    : 'Chargement…'}
                </div>
              </button>
            );
          })}
        </div>

        <div className="pt-3 border-t border-slate-800 flex flex-wrap gap-2">
          <button
            onClick={() => setActiveSubTab('regions')}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
              activeSubTab === 'regions'
                ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30'
                : 'bg-slate-950 border border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            <MapPin className="h-3.5 w-3.5" />
            <span>Régions de France ({frCount})</span>
          </button>

          <button
            onClick={() => setActiveSubTab('countries')}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
              activeSubTab === 'countries'
                ? 'bg-cyan-600 text-white shadow-lg shadow-cyan-600/30'
                : 'bg-slate-950 border border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            <span>International ({countriesCount} pays)</span>
          </button>
        </div>
      </div>

      {/* ================= FRANCE REGIONS TAB ================= */}
      {activeSubTab === 'regions' && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5 sm:p-6 shadow-xl space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-blue-400 flex items-center gap-1.5">
                <MapIcon className="h-3.5 w-3.5" />
                <span>Bilan par région métropolitaine</span>
              </span>
              <h3 className="text-xl font-black text-white mt-0.5">
                Les {frCount} régions de France · {liveWeek?.weekLabel || `Semaine S+${selectedWeekIndex}`}
              </h3>
            </div>
            {liveWeek && (
              <div className="flex flex-wrap gap-2 text-[11px]">
                <span className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-amber-300 font-semibold">
                  Plus chaud : {liveWeek.franceSummary.warmestRegion}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-cyan-300 font-semibold">
                  Plus froid : {liveWeek.franceSummary.coldestRegion}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-blue-300 font-semibold">
                  Plus arrosé : {liveWeek.franceSummary.wettestRegion}
                </span>
              </div>
            )}
          </div>

          {isLoadingLive && frRegions.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              Récupération des prévisions réelles sur les régions françaises…
            </div>
          ) : frRegions.length > 0 ? (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                {frRegions.map((reg) => {
                  const isSel = selectedFrZone?.code === reg.code;
                  return (
                    <button
                      key={reg.code}
                      onClick={() => setSelectedFrCode(reg.code)}
                      className={`rounded-xl border p-2.5 text-left transition cursor-pointer ${
                        isSel
                          ? 'bg-blue-600/20 border-blue-500 ring-1 ring-blue-400'
                          : 'bg-slate-950/80 border-slate-800 hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] font-bold text-slate-400">{reg.code}</span>
                        <span
                          className={`text-[10px] font-black ${
                            reg.tempAnomalyC >= 0 ? 'text-rose-400' : 'text-cyan-400'
                          }`}
                        >
                          {fmtAnomaly(reg.tempAnomalyC, tempUnit)}
                        </span>
                      </div>
                      <h4 className="font-bold text-white text-xs truncate mt-0.5">{reg.name}</h4>
                      <div className="text-[10px] text-slate-400 flex items-center justify-between mt-1">
                        <span>{reg.hubCity}</span>
                        <span className="text-blue-300 font-semibold">{Math.round(reg.rainTotalMm)} mm</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {selectedFrZone && renderZoneDetail(selectedFrZone, false)}

              <div className="rounded-xl border border-slate-800 bg-slate-950 overflow-hidden">
                <div className="px-4 py-2.5 border-b border-slate-800 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-200">Tableau comparatif des {frCount} régions</span>
                  <span className="text-[10px] text-slate-400">Cliquez une ligne pour afficher le détail</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs min-w-[680px]">
                    <thead className="bg-slate-900 text-slate-400 text-[11px]">
                      <tr>
                        <th className="py-2 px-3">Région</th>
                        <th className="py-2 px-2">T° min / max</th>
                        <th className="py-2 px-2">Écart normale</th>
                        <th className="py-2 px-2">Pluie (écart)</th>
                        <th className="py-2 px-2">Neige</th>
                        <th className="py-2 px-2">Rafale</th>
                        <th className="py-2 px-2">Soleil/j</th>
                        <th className="py-2 px-3">Tendance dominante</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80">
                      {frRegions.map((reg) => {
                        const isSel = selectedFrZone?.code === reg.code;
                        return (
                          <tr
                            key={reg.code}
                            onClick={() => setSelectedFrCode(reg.code)}
                            className={`cursor-pointer transition ${isSel ? 'bg-blue-950/50' : 'hover:bg-slate-900/70'}`}
                          >
                            <td className="py-2 px-3 font-bold text-white whitespace-nowrap">
                              {reg.name}{' '}
                              <span className="text-[10px] font-normal text-slate-400">({reg.hubCity})</span>
                            </td>
                            <td className="py-2 px-2 whitespace-nowrap">
                              <span className="text-sky-300">{fmtTemp(reg.tMinMean, tempUnit)}</span> /{' '}
                              <span className="text-amber-300">{fmtTemp(reg.tMaxMean, tempUnit)}</span>
                            </td>
                            <td
                              className={`py-2 px-2 font-bold whitespace-nowrap ${
                                reg.tempAnomalyC >= 0 ? 'text-rose-400' : 'text-cyan-400'
                              }`}
                            >
                              {fmtAnomaly(reg.tempAnomalyC, tempUnit)}
                            </td>
                            <td className="py-2 px-2 whitespace-nowrap text-blue-300">
                              {Math.round(reg.rainTotalMm)} mm{' '}
                              <span className="text-[10px] text-slate-400">
                                ({reg.precipAnomalyPct >= 0 ? `+${reg.precipAnomalyPct}` : reg.precipAnomalyPct}%)
                              </span>
                            </td>
                            <td className="py-2 px-2 whitespace-nowrap text-cyan-200">
                              {reg.snowTotalCm > 0 ? `${reg.snowTotalCm.toFixed(1).replace('.', ',')} cm` : '—'}
                            </td>
                            <td className="py-2 px-2 whitespace-nowrap text-slate-300">{reg.gustMaxKmh} km/h</td>
                            <td className="py-2 px-2 whitespace-nowrap text-yellow-300">
                              {reg.sunHoursPerDay.toFixed(1).replace('.', ',')} h
                            </td>
                            <td className="py-2 px-3 text-slate-300">{reg.dominantCondition}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : (
            <div className="p-6 text-center text-sm text-amber-300 rounded-xl bg-amber-950/30 border border-amber-500/30">
              Données régionales en cours de reconnexion. Cliquez sur « Actualiser ».
            </div>
          )}
        </div>
      )}

      {/* ================= INTERNATIONAL COUNTRIES TAB ================= */}
      {activeSubTab === 'countries' && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5 sm:p-6 shadow-xl space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
                <Globe className="h-3.5 w-3.5" />
                <span>Panorama international comparé</span>
              </span>
              <h3 className="text-xl font-black text-white mt-0.5">
                {countriesCount} pays analysés · {liveWeek?.weekLabel || `Semaine S+${selectedWeekIndex}`}
              </h3>
            </div>
            {liveWeek && (
              <div className="flex flex-wrap gap-2 text-[11px]">
                <span className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-amber-300 font-semibold">
                  Plus chaud : {liveWeek.worldSummary.warmestCountry}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-cyan-300 font-semibold">
                  Plus froid : {liveWeek.worldSummary.coldestCountry}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-blue-300 font-semibold">
                  Plus humide : {liveWeek.worldSummary.wettestCountry}
                </span>
              </div>
            )}
          </div>

          {/* Continent Filter + Search Bar */}
          {countries.length > 0 && (
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/75 p-3">
              <div className="flex flex-wrap gap-1.5">
                {CONTINENT_FILTERS.map((cont) => {
                  const active = selectedContinent === cont;
                  const count = continentCounts[cont] || 0;
                  return (
                    <button
                      key={cont}
                      onClick={() => setSelectedContinent(cont)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                        active
                          ? 'bg-cyan-600 text-white shadow'
                          : 'bg-slate-900 border border-slate-800 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {cont} <span className="opacity-75 tabular-nums">({count})</span>
                    </button>
                  );
                })}
              </div>

              <div className="relative w-full md:w-64 shrink-0">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={countrySearch}
                  onChange={(e) => setCountrySearch(e.target.value)}
                  placeholder="Rechercher un pays ou une ville…"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 pl-8 pr-7 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
                />
                {countrySearch && (
                  <button
                    type="button"
                    onClick={() => setCountrySearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                    aria-label="Effacer la recherche"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}

          {countries.length > 0 ? (
            <>
              {filteredCountries.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400 rounded-xl border border-slate-800 bg-slate-950/60">
                  Aucun pays ne correspond à votre recherche.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2">
                  {filteredCountries.map((c) => {
                    const isSel = selectedCountryZone?.code === c.code;
                    return (
                      <button
                        key={c.code}
                        onClick={() => setSelectedCountryCode(c.code)}
                        className={`rounded-xl border p-2.5 text-left transition cursor-pointer ${
                          isSel
                            ? 'bg-cyan-600/20 border-cyan-500 ring-1 ring-cyan-400'
                            : 'bg-slate-950/80 border-slate-800 hover:bg-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-sm">{c.flag || '🌍'}</span>
                          <span
                            className={`text-[10px] font-black ${
                              c.tempAnomalyC >= 0 ? 'text-rose-400' : 'text-cyan-400'
                            }`}
                          >
                            {fmtAnomaly(c.tempAnomalyC, tempUnit)}
                          </span>
                        </div>
                        <h4 className="font-bold text-white text-xs truncate mt-0.5">{c.name}</h4>
                        <div className="text-[10px] text-slate-400 flex items-center justify-between mt-1">
                          <span className="truncate">{c.hubCity}</span>
                          <span className="text-blue-300 font-semibold shrink-0 ml-1">
                            {Math.round(c.rainTotalMm)} mm
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {selectedCountryZone && renderZoneDetail(selectedCountryZone, true)}

              <div className="rounded-xl border border-slate-800 bg-slate-950 overflow-hidden">
                <div className="px-4 py-2.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-200">
                    Comparatif mondial ({filteredCountries.length} / {countriesCount} pays)
                  </span>
                  <span className="text-[10px] text-slate-400">
                    Europe, Amériques, Asie &amp; Moyen-Orient, Afrique, Océanie
                  </span>
                </div>
                <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
                  <table className="w-full text-left text-xs min-w-[700px]">
                    <thead className="bg-slate-900 text-slate-400 text-[11px] sticky top-0 z-10">
                      <tr>
                        <th className="py-2 px-3">Pays</th>
                        <th className="py-2 px-2">Zone</th>
                        <th className="py-2 px-2">T° min / max</th>
                        <th className="py-2 px-2">Écart</th>
                        <th className="py-2 px-2">Pluie</th>
                        <th className="py-2 px-2">Neige</th>
                        <th className="py-2 px-2">Rafale</th>
                        <th className="py-2 px-2">Soleil/j</th>
                        <th className="py-2 px-3">Temps dominant</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80">
                      {filteredCountries.map((c) => {
                        const isSel = selectedCountryZone?.code === c.code;
                        return (
                          <tr
                            key={c.code}
                            onClick={() => setSelectedCountryCode(c.code)}
                            className={`cursor-pointer transition ${isSel ? 'bg-cyan-950/50' : 'hover:bg-slate-900/70'}`}
                          >
                            <td className="py-2 px-3 font-bold text-white whitespace-nowrap">
                              {c.flag} {c.name}{' '}
                              <span className="text-[10px] font-normal text-slate-400">({c.hubCity})</span>
                            </td>
                            <td className="py-2 px-2 whitespace-nowrap text-[10px] text-slate-400">
                              {inferContinent(c)}
                            </td>
                            <td className="py-2 px-2 whitespace-nowrap">
                              <span className="text-sky-300">{fmtTemp(c.tMinMean, tempUnit)}</span> /{' '}
                              <span className="text-amber-300">{fmtTemp(c.tMaxMean, tempUnit)}</span>
                            </td>
                            <td
                              className={`py-2 px-2 font-bold whitespace-nowrap ${
                                c.tempAnomalyC >= 0 ? 'text-rose-400' : 'text-cyan-400'
                              }`}
                            >
                              {fmtAnomaly(c.tempAnomalyC, tempUnit)}
                            </td>
                            <td className="py-2 px-2 whitespace-nowrap text-blue-300">
                              {Math.round(c.rainTotalMm)} mm
                            </td>
                            <td className="py-2 px-2 whitespace-nowrap text-cyan-200">
                              {c.snowTotalCm > 0 ? `${c.snowTotalCm.toFixed(1).replace('.', ',')} cm` : '—'}
                            </td>
                            <td className="py-2 px-2 whitespace-nowrap text-slate-300">{c.gustMaxKmh} km/h</td>
                            <td className="py-2 px-2 whitespace-nowrap text-yellow-300">
                              {c.sunHoursPerDay.toFixed(1).replace('.', ',')} h
                            </td>
                            <td className="py-2 px-3 text-slate-300">{c.dominantCondition}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : (
            <div className="p-6 text-center text-sm text-slate-400">
              {isLoadingLive ? `Chargement des ${countriesCount} pays…` : 'Aucune donnée internationale disponible.'}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
