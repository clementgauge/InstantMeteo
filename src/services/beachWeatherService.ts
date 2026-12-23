import { CurrentWeather, LocationPoint } from '../types/weather';
import { calculateMoonPhase } from './ephemerisService';

export type CoastalRegionCategory =
  | 'Manche & Mer du Nord'
  | 'Bretagne & Celtique'
  | 'Océan Atlantique'
  | 'Mer Méditerranée & Corse'
  | 'Europe — Espagne & Portugal'
  | 'Europe — Italie, Grèce & Adriatique'
  | 'Europe — Nord, UK & Baltique'
  | 'Outre-Mer & Monde';

export interface BeachSpot {
  id: string;
  name: string;
  coastline: CoastalRegionCategory;
  country?: string;
  department: string;
  latitude: number;
  longitude: number;
  waterTempC: number;
  airTempC: number;
  waveHeightM: number;
  wavePeriodSec: number;
  swellHeightM?: number;
  windWaveHeightM?: number;
  waveDirectionDeg?: number;
  oceanCurrentKnots?: number;
  windSpeedKnots: number;
  windDirectionCompass: string;
  seaStateDouglas: string;
  swimFlag: 'VERT' | 'JAUNE' | 'ROUGE';
  swimFlagReason: string;
  tideHighTime: string;
  tideLowTime: string;
  tideCoefficient: number;
  tideStatus: 'Montante (Flot)' | 'Descendante (Jusant)' | 'étale' | 'Marée négligeable (Méditerranée)';
  beachUvIndex: number;
  jellyfishRisk: 'Nul' | 'Faible' | 'Modéré' | 'Élevé';
  baineWarning: boolean;
  waterQuality: 'Excellente (Pavillon Bleu)' | 'Bonne' | 'Moyenne';
  bathingComfortScore: number; // 1 to 10
  windThermalBreeze: string;
  isLiveCustomSpot?: boolean;
}

export const BEACH_SPOTS: BeachSpot[] = [
  // ============================================================================
  // 1. FRANCE — MANCHE & MER DU NORD
  // ============================================================================
  {
    id: 'malo-dunkerque-touquet',
    name: 'Malo-les-Bains (Dunkerque), Calais, Wimereux & Le Touquet-Paris-Plage',
    coastline: 'Manche & Mer du Nord',
    country: 'France',
    department: 'Nord (59) / Pas-de-Calais (62)',
    latitude: 50.5243,
    longitude: 1.5857,
    waterTempC: 15.2,
    airTempC: 18.5,
    waveHeightM: 1.1,
    wavePeriodSec: 6,
    swellHeightM: 0.7,
    windWaveHeightM: 0.8,
    oceanCurrentKnots: 1.8,
    windSpeedKnots: 17,
    windDirectionCompass: 'WSW',
    seaStateDouglas: '3 — Peu agitée à agitée',
    swimFlag: 'JAUNE',
    swimFlagReason: 'Baignade surveillée sur la Côte d\'Opale : courants de marée longitudinaux et vent soutenu propice au char à voile et kitesurf.',
    tideHighTime: '12:15',
    tideLowTime: '06:00',
    tideCoefficient: 84,
    tideStatus: 'Montante (Flot)',
    beachUvIndex: 5,
    jellyfishRisk: 'Faible',
    baineWarning: true,
    waterQuality: 'Excellente (Pavillon Bleu)',
    bathingComfortScore: 7.0,
    windThermalBreeze: 'Flux de Sud-Ouest dynamique en entrée du détroit du Pas-de-Calais'
  },
  {
    id: 'baie-somme-dieppe-etretat',
    name: 'Baie de Somme (Le Crotoy, Saint-Valery), Dieppe, Fécamp & Étretat',
    coastline: 'Manche & Mer du Nord',
    country: 'France',
    department: 'Somme (80) / Seine-Maritime (76)',
    latitude: 49.7073,
    longitude: 0.2045,
    waterTempC: 15.6,
    airTempC: 18.8,
    waveHeightM: 0.9,
    wavePeriodSec: 7,
    swellHeightM: 0.6,
    windWaveHeightM: 0.6,
    oceanCurrentKnots: 1.6,
    windSpeedKnots: 14,
    windDirectionCompass: 'WNW',
    seaStateDouglas: '3 — Peu agitée',
    swimFlag: 'VERT',
    swimFlagReason: 'Attention impérative aux horaires de marée montante en Baie de Somme et au pied des falaises d\'Étretat.',
    tideHighTime: '10:45',
    tideLowTime: '17:10',
    tideCoefficient: 84,
    tideStatus: 'Descendante (Jusant)',
    beachUvIndex: 5,
    jellyfishRisk: 'Nul',
    baineWarning: false,
    waterQuality: 'Bonne',
    bathingComfortScore: 7.4,
    windThermalBreeze: 'Brise de mer d\'Ouest-Nord-Ouest modérée'
  },
  {
    id: 'deauville-trouville-cabourg-granville',
    name: 'Deauville, Trouville, Honfleur, Cabourg, Ouistreham & Granville',
    coastline: 'Manche & Mer du Nord',
    country: 'France',
    department: 'Calvados (14) / Manche (50)',
    latitude: 49.3600,
    longitude: 0.0714,
    waterTempC: 16.4,
    airTempC: 19.6,
    waveHeightM: 0.8,
    wavePeriodSec: 6,
    swellHeightM: 0.5,
    windWaveHeightM: 0.5,
    oceanCurrentKnots: 1.4,
    windSpeedKnots: 13,
    windDirectionCompass: 'NW',
    seaStateDouglas: '2 à 3 — Belle à peu agitée',
    swimFlag: 'VERT',
    swimFlagReason: 'Grandes plages de sable fin en pente douce sur la Côte Fleurie et la Côte de Nacre.',
    tideHighTime: '10:15',
    tideLowTime: '16:35',
    tideCoefficient: 84,
    tideStatus: 'Montante (Flot)',
    beachUvIndex: 6,
    jellyfishRisk: 'Nul',
    baineWarning: false,
    waterQuality: 'Excellente (Pavillon Bleu)',
    bathingComfortScore: 7.7,
    windThermalBreeze: 'Brise thermique de Nord-Ouest régulière l\'après-midi'
  },
  {
    id: 'saint-malo-dinard-cancale',
    name: 'Saint-Malo (Plage du Sillon), Dinard, Saint-Lunaire, Cancale & Erquy',
    coastline: 'Manche & Mer du Nord',
    country: 'France',
    department: 'Ille-et-Vilaine (35) / Côtes-d\'Armor (22)',
    latitude: 48.6542,
    longitude: -2.0114,
    waterTempC: 16.2,
    airTempC: 19.8,
    waveHeightM: 1.2,
    wavePeriodSec: 8,
    swellHeightM: 0.9,
    windWaveHeightM: 0.7,
    oceanCurrentKnots: 2.4,
    windSpeedKnots: 15,
    windDirectionCompass: 'WNW',
    seaStateDouglas: '3 — Peu agitée',
    swimFlag: 'JAUNE',
    swimFlagReason: 'Plus fort marnage d\'Europe sur la Côte d\'Émeraude. Remontée très rapide du flot sur l\'estran.',
    tideHighTime: '08:15',
    tideLowTime: '14:40',
    tideCoefficient: 88,
    tideStatus: 'Montante (Flot)',
    beachUvIndex: 6,
    jellyfishRisk: 'Nul',
    baineWarning: false,
    waterQuality: 'Excellente (Pavillon Bleu)',
    bathingComfortScore: 7.8,
    windThermalBreeze: 'Brise de mer de Nord-Ouest régulière à 15 nœuds'
  },

  // ============================================================================
  // 2. FRANCE — BRETAGNE & MER CELTIQUE
  // ============================================================================
  {
    id: 'perros-roscoff-brest-crozon',
    name: 'Perros-Guirec, Paimpol, Roscoff, Brest, Morgat & Presqu\'île de Crozon',
    coastline: 'Bretagne & Celtique',
    country: 'France',
    department: 'Côtes-d\'Armor (22) / Finistère (29)',
    latitude: 48.8147,
    longitude: -3.4428,
    waterTempC: 16.0,
    airTempC: 19.2,
    waveHeightM: 1.4,
    wavePeriodSec: 10,
    swellHeightM: 1.2,
    windWaveHeightM: 0.6,
    oceanCurrentKnots: 2.1,
    windSpeedKnots: 16,
    windDirectionCompass: 'W',
    seaStateDouglas: '3 à 4 — Peu agitée à agitée',
    swimFlag: 'VERT',
    swimFlagReason: 'Eaux cristallines sur la Côte de Granit Rose et en Baie de Douarnenez / Morgat.',
    tideHighTime: '07:20',
    tideLowTime: '13:45',
    tideCoefficient: 84,
    tideStatus: 'Descendante (Jusant)',
    beachUvIndex: 6,
    jellyfishRisk: 'Nul',
    baineWarning: false,
    waterQuality: 'Excellente (Pavillon Bleu)',
    bathingComfortScore: 7.9,
    windThermalBreeze: 'Vent d\'Ouest vivifiant et excellente visibilité marine'
  },
  {
    id: 'benodet-concarneau-quiberon-carnac',
    name: 'La Torche, Bénodet, Concarneau, Lorient, Quiberon, Carnac & Belle-Île',
    coastline: 'Bretagne & Celtique',
    country: 'France',
    department: 'Finistère Sud (29) / Morbihan (56)',
    latitude: 47.4819,
    longitude: -3.1206,
    waterTempC: 17.4,
    airTempC: 21.2,
    waveHeightM: 1.4,
    wavePeriodSec: 11,
    swellHeightM: 1.2,
    windWaveHeightM: 0.5,
    oceanCurrentKnots: 1.8,
    windSpeedKnots: 14,
    windDirectionCompass: 'WNW',
    seaStateDouglas: '3 — Peu agitée (Baies) / 4 (Côte Sauvage)',
    swimFlag: 'VERT',
    swimFlagReason: 'Baies de Carnac, La Trinité-sur-Mer et Bénodet parfaitement abritées. Houle surfable à La Torche et Côte Sauvage de Quiberon.',
    tideHighTime: '05:55',
    tideLowTime: '12:15',
    tideCoefficient: 84,
    tideStatus: 'Montante (Flot)',
    beachUvIndex: 7,
    jellyfishRisk: 'Nul',
    baineWarning: true,
    waterQuality: 'Excellente (Pavillon Bleu)',
    bathingComfortScore: 8.4,
    windThermalBreeze: 'Thermique d\'Ouest-Sud-Ouest idéal pour la voile en Baie de Quiberon et Golfe du Morbihan'
  },

  // ============================================================================
  // 3. FRANCE — OCÉAN ATLANTIQUE
  // ============================================================================
  {
    id: 'la-baule-pornic-noirmoutier-sables',
    name: 'La Baule, Pornichet, Pornic, Noirmoutier, Île d\'Yeu, Saint-Jean-de-Monts & Les Sables-d\'Olonne',
    coastline: 'Océan Atlantique',
    country: 'France',
    department: 'Loire-Atlantique (44) / Vendée (85)',
    latitude: 47.2810,
    longitude: -2.3922,
    waterTempC: 18.4,
    airTempC: 23.0,
    waveHeightM: 1.0,
    wavePeriodSec: 9,
    swellHeightM: 0.8,
    windWaveHeightM: 0.5,
    oceanCurrentKnots: 1.1,
    windSpeedKnots: 12,
    windDirectionCompass: 'W',
    seaStateDouglas: '3 — Peu agitée',
    swimFlag: 'VERT',
    swimFlagReason: 'Baignade autorisée et sécurisée sur la Côte d\'Amour et la Côte de Lumière. Pente douce et train de houle modéré.',
    tideHighTime: '06:10',
    tideLowTime: '12:35',
    tideCoefficient: 82,
    tideStatus: 'Montante (Flot)',
    beachUvIndex: 7,
    jellyfishRisk: 'Faible',
    baineWarning: false,
    waterQuality: 'Excellente (Pavillon Bleu)',
    bathingComfortScore: 8.5,
    windThermalBreeze: 'Thermique d\'Ouest s\'établissant à 14h00'
  },
  {
    id: 'la-rochelle-re-oleron-royan',
    name: 'La Rochelle, Île de Ré, Châtelaillon, Île d\'Oléron, La Palmyre & Royan',
    coastline: 'Océan Atlantique',
    country: 'France',
    department: 'Charente-Maritime (17)',
    latitude: 46.1591,
    longitude: -1.1520,
    waterTempC: 19.2,
    airTempC: 24.0,
    waveHeightM: 1.2,
    wavePeriodSec: 10,
    swellHeightM: 1.0,
    windWaveHeightM: 0.5,
    oceanCurrentKnots: 1.4,
    windSpeedKnots: 13,
    windDirectionCompass: 'WNW',
    seaStateDouglas: '3 — Peu agitée',
    swimFlag: 'VERT',
    swimFlagReason: 'Pertuis charentais abrités ; houle plus marquée sur la Côte Sauvage de la Tremblade et l\'ouest d\'Oléron.',
    tideHighTime: '06:00',
    tideLowTime: '12:20',
    tideCoefficient: 82,
    tideStatus: 'Montante (Flot)',
    beachUvIndex: 7,
    jellyfishRisk: 'Faible',
    baineWarning: true,
    waterQuality: 'Excellente (Pavillon Bleu)',
    bathingComfortScore: 8.7,
    windThermalBreeze: 'Brise thermique des Pertuis très favorable à la plaisance'
  },
  {
    id: 'soulac-lacanau-arcachon-biscarrosse',
    name: 'Soulac-sur-Mer, Hourtin, Lacanau, Cap Ferret, Bassin d\'Arcachon, Biscarrosse & Mimizan',
    coastline: 'Océan Atlantique',
    country: 'France',
    department: 'Gironde (33) / Landes (40)',
    latitude: 44.6614,
    longitude: -1.1681,
    waterTempC: 20.1,
    airTempC: 25.2,
    waveHeightM: 1.8,
    wavePeriodSec: 12,
    swellHeightM: 1.7,
    windWaveHeightM: 0.6,
    oceanCurrentKnots: 1.6,
    windSpeedKnots: 11,
    windDirectionCompass: 'NW',
    seaStateDouglas: '4 — Agitée (Océan) / 2 (Bassin d\'Arcachon)',
    swimFlag: 'JAUNE',
    swimFlagReason: 'Baignade calme dans le Bassin d\'Arcachon ; vigilance baïnes impérative sur les plages océanes entre les drapeaux.',
    tideHighTime: '06:45',
    tideLowTime: '13:05',
    tideCoefficient: 82,
    tideStatus: 'Descendante (Jusant)',
    beachUvIndex: 8,
    jellyfishRisk: 'Faible',
    baineWarning: true,
    waterQuality: 'Excellente (Pavillon Bleu)',
    bathingComfortScore: 8.4,
    windThermalBreeze: 'Vent faible le matin (offshore), brise de Nord-Ouest l\'après-midi'
  },
  {
    id: 'hossegor-capbreton-biarritz-st-jean-luz',
    name: 'Hossegor, Capbreton, Anglet, Biarritz, Bidart, Guéthary, Saint-Jean-de-Luz & Hendaye',
    coastline: 'Océan Atlantique',
    country: 'France',
    department: 'Landes (40) / Pyrénées-Atlantiques (64)',
    latitude: 43.4832,
    longitude: -1.5586,
    waterTempC: 21.0,
    airTempC: 24.8,
    waveHeightM: 2.0,
    wavePeriodSec: 13,
    swellHeightM: 1.9,
    windWaveHeightM: 0.5,
    oceanCurrentKnots: 1.5,
    windSpeedKnots: 10,
    windDirectionCompass: 'WNW',
    seaStateDouglas: '4 — Agitée (Houle longue du Golfe de Gascogne)',
    swimFlag: 'JAUNE',
    swimFlagReason: 'Spots de surf de classe mondiale à Hossegor, Anglet et Biarritz. Baie de Saint-Jean-de-Luz et Hendaye protégées de la houle.',
    tideHighTime: '06:30',
    tideLowTime: '12:50',
    tideCoefficient: 82,
    tideStatus: 'Descendante (Jusant)',
    beachUvIndex: 8,
    jellyfishRisk: 'Faible',
    baineWarning: true,
    waterQuality: 'Excellente (Pavillon Bleu)',
    bathingComfortScore: 8.3,
    windThermalBreeze: 'Glassy matinal idéal surf, léger thermique Nord-Ouest l\'après-midi'
  },

  // ============================================================================
  // 4. FRANCE — MER MÉDITERRANÉE & CORSE
  // ============================================================================
  {
    id: 'collioure-argeles-leucate-narbonne',
    name: 'Banyuls, Collioure, Argelès-sur-Mer, Canet-en-Roussillon, Leucate, Gruissan & Narbonne-Plage',
    coastline: 'Mer Méditerranée & Corse',
    country: 'France',
    department: 'Pyrénées-Orientales (66) / Aude (11)',
    latitude: 42.5263,
    longitude: 3.0826,
    waterTempC: 22.0,
    airTempC: 26.8,
    waveHeightM: 0.5,
    wavePeriodSec: 4,
    swellHeightM: 0.3,
    windWaveHeightM: 0.4,
    oceanCurrentKnots: 0.5,
    windSpeedKnots: 16,
    windDirectionCompass: 'NW',
    seaStateDouglas: '2 — Belle à peu agitée',
    swimFlag: 'VERT',
    swimFlagReason: 'Côte Vermeille et littoral audois très ensoleillés. Spots de windsurf et kitesurf de renommée mondiale à Leucate / La Franqui.',
    tideHighTime: '—',
    tideLowTime: '—',
    tideCoefficient: 0,
    tideStatus: 'Marée négligeable (Méditerranée)',
    beachUvIndex: 8,
    jellyfishRisk: 'Faible',
    baineWarning: false,
    waterQuality: 'Excellente (Pavillon Bleu)',
    bathingComfortScore: 9.0,
    windThermalBreeze: 'Tramontane matinale laissant place à la brise marine l\'après-midi'
  },
  {
    id: 'cap-dagde-sete-palavas-grande-motte-grau',
    name: 'Valras-Plage, Cap d\'Agde, Sète, Palavas-les-Flots, Carnon, La Grande-Motte, Le Grau-du-Roi & Saintes-Maries',
    coastline: 'Mer Méditerranée & Corse',
    country: 'France',
    department: 'Hérault (34) / Gard (30) / Camargue (13)',
    latitude: 43.5582,
    longitude: 4.0850,
    waterTempC: 22.2,
    airTempC: 27.0,
    waveHeightM: 0.4,
    wavePeriodSec: 4,
    swellHeightM: 0.3,
    windWaveHeightM: 0.3,
    oceanCurrentKnots: 0.4,
    windSpeedKnots: 12,
    windDirectionCompass: 'SSE',
    seaStateDouglas: '2 — Belle',
    swimFlag: 'VERT',
    swimFlagReason: 'Longs cordons dunaires de sable fin (L\'Espiguette, Sète, Cap d\'Agde) en pente très douce.',
    tideHighTime: '—',
    tideLowTime: '—',
    tideCoefficient: 0,
    tideStatus: 'Marée négligeable (Méditerranée)',
    beachUvIndex: 8,
    jellyfishRisk: 'Faible',
    baineWarning: false,
    waterQuality: 'Excellente (Pavillon Bleu)',
    bathingComfortScore: 9.1,
    windThermalBreeze: 'Brise thermique marine du Golfe du Lion (10-14 nœuds)'
  },
  {
    id: 'marseille-cassis-ciotat-bandol-hyeres',
    name: 'Carry-le-Rouet, Marseille, Calanques de Cassis, La Ciotat, Bandol, Sanary, Six-Fours, Hyères & Porquerolles',
    coastline: 'Mer Méditerranée & Corse',
    country: 'France',
    department: 'Bouches-du-Rhône (13) / Var Ouest (83)',
    latitude: 43.1844,
    longitude: 5.5367,
    waterTempC: 22.6,
    airTempC: 27.4,
    waveHeightM: 0.5,
    wavePeriodSec: 5,
    swellHeightM: 0.4,
    windWaveHeightM: 0.4,
    oceanCurrentKnots: 0.6,
    windSpeedKnots: 13,
    windDirectionCompass: 'WNW',
    seaStateDouglas: '2 — Belle (Clapot léger)',
    swimFlag: 'VERT',
    swimFlagReason: 'Eaux turquoise dans les Calanques et autour des îles d\'Or (Porquerolles, Port-Cros, Le Levant).',
    tideHighTime: '—',
    tideLowTime: '—',
    tideCoefficient: 0,
    tideStatus: 'Marée négligeable (Méditerranée)',
    beachUvIndex: 9,
    jellyfishRisk: 'Modéré',
    baineWarning: false,
    waterQuality: 'Excellente (Pavillon Bleu)',
    bathingComfortScore: 9.3,
    windThermalBreeze: 'Brise thermique d\'Ouest 12-15 nœuds idéale à l\'Almanarre'
  },
  {
    id: 'lavandou-st-tropez-frejus-cannes-nice-menton',
    name: 'Le Lavandou, Cavalaire, Saint-Tropez (Pampelonne), Sainte-Maxime, Fréjus, Saint-Raphaël, Cannes, Antibes, Nice & Menton',
    coastline: 'Mer Méditerranée & Corse',
    country: 'France',
    department: 'Var Est (83) / Alpes-Maritimes (06) / Monaco',
    latitude: 43.5528,
    longitude: 7.0174,
    waterTempC: 23.8,
    airTempC: 28.0,
    waveHeightM: 0.3,
    wavePeriodSec: 4,
    swellHeightM: 0.2,
    windWaveHeightM: 0.2,
    oceanCurrentKnots: 0.4,
    windSpeedKnots: 8,
    windDirectionCompass: 'SSE',
    seaStateDouglas: '1 à 2 — Calme à belle',
    swimFlag: 'VERT',
    swimFlagReason: 'Baignade optimale sur la Côte d\'Azur et le Golfe de Saint-Tropez. Mer chaude et abritée.',
    tideHighTime: '—',
    tideLowTime: '—',
    tideCoefficient: 0,
    tideStatus: 'Marée négligeable (Méditerranée)',
    beachUvIndex: 9,
    jellyfishRisk: 'Modéré',
    baineWarning: false,
    waterQuality: 'Excellente (Pavillon Bleu)',
    bathingComfortScore: 9.5,
    windThermalBreeze: 'Brise thermique côtière douce de Sud-Sud-Est (8 nœuds)'
  },
  {
    id: 'corse-palombaggia-bonifacio-ajaccio-calvi',
    name: 'Corse — Porto-Vecchio (Palombaggia, Santa Giulia), Bonifacio, Propriano, Ajaccio, Piana, Calvi, L\'Île-Rousse & Saint-Florent',
    coastline: 'Mer Méditerranée & Corse',
    country: 'France',
    department: 'Corse-du-Sud (2A) / Haute-Corse (2B)',
    latitude: 41.5594,
    longitude: 9.3333,
    waterTempC: 24.4,
    airTempC: 28.6,
    waveHeightM: 0.3,
    wavePeriodSec: 4,
    swellHeightM: 0.2,
    windWaveHeightM: 0.2,
    oceanCurrentKnots: 0.7,
    windSpeedKnots: 9,
    windDirectionCompass: 'E',
    seaStateDouglas: '1 à 2 — Calme à belle',
    swimFlag: 'VERT',
    swimFlagReason: 'Eaux cristallines et chaudes sur l\'ensemble du littoral corse. Vent plus soutenu dans les Bouches de Bonifacio.',
    tideHighTime: '—',
    tideLowTime: '—',
    tideCoefficient: 0,
    tideStatus: 'Marée négligeable (Méditerranée)',
    beachUvIndex: 9,
    jellyfishRisk: 'Faible',
    baineWarning: false,
    waterQuality: 'Excellente (Pavillon Bleu)',
    bathingComfortScore: 9.8,
    windThermalBreeze: 'Légère brise thermique d\'Est rafraîchissante'
  },

  // ============================================================================
  // 5. EUROPE — ESPAGNE & PORTUGAL
  // ============================================================================
  {
    id: 'espagne-costa-brava-barcelone-baleares',
    name: 'Espagne — Costa Brava (Cadaqués, Lloret, Tossa), Sitges, Barcelone, Majorque, Minorque & Ibiza',
    coastline: 'Europe — Espagne & Portugal',
    country: 'Espagne',
    department: 'Catalogne / Îles Baléares',
    latitude: 39.5696,
    longitude: 2.6502,
    waterTempC: 24.8,
    airTempC: 28.9,
    waveHeightM: 0.4,
    wavePeriodSec: 4,
    swellHeightM: 0.3,
    windWaveHeightM: 0.3,
    oceanCurrentKnots: 0.5,
    windSpeedKnots: 10,
    windDirectionCompass: 'SE',
    seaStateDouglas: '2 — Belle',
    swimFlag: 'VERT',
    swimFlagReason: 'Criques ("Calas") aux eaux limpides et chaudes aux Baléares et sur la Costa Brava.',
    tideHighTime: '—',
    tideLowTime: '—',
    tideCoefficient: 0,
    tideStatus: 'Marée négligeable (Méditerranée)',
    beachUvIndex: 9,
    jellyfishRisk: 'Faible',
    baineWarning: false,
    waterQuality: 'Excellente (Pavillon Bleu)',
    bathingComfortScore: 9.6,
    windThermalBreeze: 'Embat (brise thermique des Baléares) régulier l\'après-midi'
  },
  {
    id: 'espagne-valencia-alicante-marbella-canaries',
    name: 'Espagne — Valence, Benidorm, Alicante, Marbella, Malaga, Tarifa, Saint-Sébastien (La Concha) & Îles Canaries (Tenerife, Lanzarote)',
    coastline: 'Europe — Espagne & Portugal',
    country: 'Espagne',
    department: 'Costa Blanca / Costa del Sol / Pays Basque / Canaries',
    latitude: 36.5101,
    longitude: -4.8824,
    waterTempC: 23.2,
    airTempC: 28.4,
    waveHeightM: 0.6,
    wavePeriodSec: 6,
    swellHeightM: 0.5,
    windWaveHeightM: 0.4,
    oceanCurrentKnots: 0.9,
    windSpeedKnots: 12,
    windDirectionCompass: 'E',
    seaStateDouglas: '2 à 3 — Belle à peu agitée',
    swimFlag: 'VERT',
    swimFlagReason: 'Ensoleillement exceptionnel sur la Costa del Sol et les Canaries. Vent soutenu à Tarifa (capitale européenne du windsurf/kitesurf).',
    tideHighTime: '07:40',
    tideLowTime: '13:55',
    tideCoefficient: 65,
    tideStatus: 'Montante (Flot)',
    beachUvIndex: 10,
    jellyfishRisk: 'Faible',
    baineWarning: false,
    waterQuality: 'Excellente (Pavillon Bleu)',
    bathingComfortScore: 9.4,
    windThermalBreeze: 'Levante / Poniente dans le détroit, Alizés aux Canaries'
  },
  {
    id: 'portugal-algarve-cascais-nazare-madere',
    name: 'Portugal — Algarve (Lagos, Albufeira, Faro), Cascais, Ericeira, Peniche, Nazaré, Porto & Madère',
    coastline: 'Europe — Espagne & Portugal',
    country: 'Portugal',
    department: 'Algarve / Lisbonne / Côte Atlantique / Madère',
    latitude: 37.0891,
    longitude: -8.2479,
    waterTempC: 20.4,
    airTempC: 26.5,
    waveHeightM: 1.5,
    wavePeriodSec: 11,
    swellHeightM: 1.4,
    windWaveHeightM: 0.5,
    oceanCurrentKnots: 1.3,
    windSpeedKnots: 14,
    windDirectionCompass: 'NNW',
    seaStateDouglas: '3 — Peu agitée (Algarve Sud) / 4 (Côte Ouest)',
    swimFlag: 'VERT',
    swimFlagReason: 'Falaises dorées d\'Algarve abritées des houles de Nord-Ouest ; houle puissante de classe mondiale à Ericeira, Peniche et Nazaré.',
    tideHighTime: '06:20',
    tideLowTime: '12:40',
    tideCoefficient: 78,
    tideStatus: 'Montante (Flot)',
    beachUvIndex: 9,
    jellyfishRisk: 'Nul',
    baineWarning: true,
    waterQuality: 'Excellente (Pavillon Bleu)',
    bathingComfortScore: 8.8,
    windThermalBreeze: 'Nortada (alizé portugais de Nord-Nord-Ouest) l\'après-midi'
  },

  // ============================================================================
  // 6. EUROPE — ITALIE, GRÈCE, CROATIE & MÉDITERRANÉE
  // ============================================================================
  {
    id: 'italie-riviera-amalfi-sardaigne-sicile',
    name: 'Italie — Sanremo, Portofino, Cinque Terre, Viareggio, Rimini, Côte Amalfitaine (Positano, Capri), Sardaigne (Costa Smeralda) & Sicile (Taormine)',
    coastline: 'Europe — Italie, Grèce & Adriatique',
    country: 'Italie',
    department: 'Ligurie / Adriatique / Campanie / Sardaigne / Sicile',
    latitude: 40.6281,
    longitude: 14.4850,
    waterTempC: 25.1,
    airTempC: 29.2,
    waveHeightM: 0.3,
    wavePeriodSec: 4,
    swellHeightM: 0.2,
    windWaveHeightM: 0.2,
    oceanCurrentKnots: 0.4,
    windSpeedKnots: 8,
    windDirectionCompass: 'WSW',
    seaStateDouglas: '1 à 2 — Calme à belle',
    swimFlag: 'VERT',
    swimFlagReason: 'Mer chaude et calme de la Riviera italienne jusqu\'aux eaux émeraude de Sardaigne et de Sicile.',
    tideHighTime: '—',
    tideLowTime: '—',
    tideCoefficient: 0,
    tideStatus: 'Marée négligeable (Méditerranée)',
    beachUvIndex: 9,
    jellyfishRisk: 'Faible',
    baineWarning: false,
    waterQuality: 'Excellente (Pavillon Bleu)',
    bathingComfortScore: 9.7,
    windThermalBreeze: 'Ora / Maestrale léger rafraîchissant les côtes l\'après-midi'
  },
  {
    id: 'grece-croatie-adriatique-chypre',
    name: 'Grèce, Croatie & Adriatique — Dubrovnik, Split, Hvar, Corfou, Zakynthos, Mykonos, Santorin, Crète (Elafonisi), Rhodes & Chypre',
    coastline: 'Europe — Italie, Grèce & Adriatique',
    country: 'Grèce / Croatie / Chypre',
    department: 'Dalmatie / Îles Ioniennes / Cyclades / Crète',
    latitude: 36.3932,
    longitude: 25.4615,
    waterTempC: 25.6,
    airTempC: 29.8,
    waveHeightM: 0.6,
    wavePeriodSec: 5,
    swellHeightM: 0.4,
    windWaveHeightM: 0.5,
    oceanCurrentKnots: 0.7,
    windSpeedKnots: 15,
    windDirectionCompass: 'N',
    seaStateDouglas: '2 à 3 — Belle à peu agitée',
    swimFlag: 'VERT',
    swimFlagReason: 'Transparence exceptionnelle des eaux adriatiques et égéennes. Vent thermique Meltem dans les Cyclades propice à la voile.',
    tideHighTime: '—',
    tideLowTime: '—',
    tideCoefficient: 0,
    tideStatus: 'Marée négligeable (Méditerranée)',
    beachUvIndex: 10,
    jellyfishRisk: 'Nul',
    baineWarning: false,
    waterQuality: 'Excellente (Pavillon Bleu)',
    bathingComfortScore: 9.6,
    windThermalBreeze: 'Maestral en Adriatique / Meltem en Mer Égée'
  },

  // ============================================================================
  // 7. EUROPE DU NORD — BELGIQUE, PAYS-BAS, UK & ALLEMAGNE
  // ============================================================================
  {
    id: 'europe-nord-knokke-ostende-brighton-newquay-sylt',
    name: 'Europe du Nord & UK — Knokke-Heist, Ostende (Belgique), Scheveningen (Pays-Bas), Brighton, Bournemouth, Newquay (Cornouailles) & Île de Sylt (Allemagne)',
    coastline: 'Europe — Nord, UK & Baltique',
    country: 'Belgique / Pays-Bas / Royaume-Uni / Allemagne',
    department: 'Mer du Nord / Manche / Cornouailles / Frise',
    latitude: 50.4155,
    longitude: -5.0737,
    waterTempC: 16.0,
    airTempC: 19.0,
    waveHeightM: 1.3,
    wavePeriodSec: 9,
    swellHeightM: 1.1,
    windWaveHeightM: 0.6,
    oceanCurrentKnots: 1.7,
    windSpeedKnots: 16,
    windDirectionCompass: 'WSW',
    seaStateDouglas: '3 à 4 — Peu agitée à agitée',
    swimFlag: 'JAUNE',
    swimFlagReason: 'Grandes plages de la Mer du Nord (Knokke, Ostende, Sylt) et vagues de surf réputées en Cornouailles (Newquay / Fistral Beach).',
    tideHighTime: '09:10',
    tideLowTime: '15:30',
    tideCoefficient: 80,
    tideStatus: 'Montante (Flot)',
    beachUvIndex: 6,
    jellyfishRisk: 'Faible',
    baineWarning: true,
    waterQuality: 'Excellente (Pavillon Bleu)',
    bathingComfortScore: 7.4,
    windThermalBreeze: 'Flux d\'Ouest dynamique sur la Manche et la Mer du Nord'
  },

  // ============================================================================
  // 8. OUTRE-MER FRANÇAIS & GRANDES STATIONS BALNÉAIRES MONDIALES
  // ============================================================================
  {
    id: 'antilles-guadeloupe-martinique-st-barth',
    name: 'Antilles Françaises & Caraïbes — Sainte-Anne, Saint-François (Guadeloupe), Les Salines, Diamant (Martinique) & Saint-Barthélemy',
    coastline: 'Outre-Mer & Monde',
    country: 'France (Outre-Mer)',
    department: 'Guadeloupe (971) / Martinique (972) / Saint-Barth (977)',
    latitude: 16.2264,
    longitude: -61.3792,
    waterTempC: 28.2,
    airTempC: 29.8,
    waveHeightM: 0.8,
    wavePeriodSec: 8,
    swellHeightM: 0.6,
    windWaveHeightM: 0.5,
    oceanCurrentKnots: 0.9,
    windSpeedKnots: 15,
    windDirectionCompass: 'ENE',
    seaStateDouglas: '2 à 3 — Belle dans le lagon, peu agitée au vent',
    swimFlag: 'VERT',
    swimFlagReason: 'Lagon protégé par la barrière de corail. Alizés réguliers d\'Est-Nord-Est.',
    tideHighTime: '09:30',
    tideLowTime: '15:50',
    tideCoefficient: 55,
    tideStatus: 'Montante (Flot)',
    beachUvIndex: 11,
    jellyfishRisk: 'Faible',
    baineWarning: false,
    waterQuality: 'Excellente (Pavillon Bleu)',
    bathingComfortScore: 9.7,
    windThermalBreeze: 'Alizés tropicaux constants de secteur Est (14-18 nœuds)'
  },
  {
    id: 'ocean-indien-reunion-maurice-seychelles-maldives',
    name: 'Océan Indien & Polynésie — Saint-Gilles (La Réunion), Île Maurice, Seychelles, Maldives, Bora-Bora & Tahiti (Polynésie)',
    coastline: 'Outre-Mer & Monde',
    country: 'France Outre-Mer / Monde',
    department: 'La Réunion (974) / Polynésie (987) / Océan Indien',
    latitude: -21.0594,
    longitude: 55.2232,
    waterTempC: 27.2,
    airTempC: 28.8,
    waveHeightM: 1.4,
    wavePeriodSec: 13,
    swellHeightM: 1.3,
    windWaveHeightM: 0.5,
    oceanCurrentKnots: 1.1,
    windSpeedKnots: 13,
    windDirectionCompass: 'SE',
    seaStateDouglas: '1 (Lagons coralliens) / 4 (Passes & Récif extérieur)',
    swimFlag: 'VERT',
    swimFlagReason: 'Baignade paradisiaque à l\'intérieur des lagons coralliens (Ermitage, Bora-Bora, Maldives).',
    tideHighTime: '11:15',
    tideLowTime: '17:35',
    tideCoefficient: 68,
    tideStatus: 'Montante (Flot)',
    beachUvIndex: 11,
    jellyfishRisk: 'Faible',
    baineWarning: false,
    waterQuality: 'Excellente (Pavillon Bleu)',
    bathingComfortScore: 9.6,
    windThermalBreeze: 'Alizés de Sud-Est réguliers'
  },
  {
    id: 'est-canadien-quebec-saint-laurent',
    name: 'Québec & Est Canadien — Golfe du Saint-Laurent, Baie des Chaleurs, Gaspé, Rimouski, Tadoussac & Îles-de-la-Madeleine',
    coastline: 'Outre-Mer & Monde',
    country: 'Canada',
    department: 'Québec (Estuaire / Bas-Saint-Laurent / Gaspésie)',
    latitude: 48.8315,
    longitude: -64.4836,
    waterTempC: 5.8,
    airTempC: 6.5,
    waveHeightM: 0.9,
    wavePeriodSec: 7,
    swellHeightM: 0.6,
    windWaveHeightM: 0.5,
    oceanCurrentKnots: 1.4,
    windSpeedKnots: 15,
    windDirectionCompass: 'NW',
    seaStateDouglas: '3 — Peu agitée',
    swimFlag: 'JAUNE',
    swimFlagReason: 'Eaux froides subpolaires boréales sous influence du courant du Labrador et de l\'estuaire du Saint-Laurent. Combinaison néoprène recommandée.',
    tideHighTime: '11:45',
    tideLowTime: '18:10',
    tideCoefficient: 74,
    tideStatus: 'Descendante (Jusant)',
    beachUvIndex: 2,
    jellyfishRisk: 'Nul',
    baineWarning: false,
    waterQuality: 'Excellente (Pavillon Bleu)',
    bathingComfortScore: 5.2,
    windThermalBreeze: 'Flux de Nord-Ouest vif canalisé par la vallée fluviale'
  },
  {
    id: 'usa-cote-est-cap-cod-maine-ny',
    name: 'Côte Est USA — Cap Cod, Maine, Boston, Long Island (Hamptons) & New Jersey',
    coastline: 'Outre-Mer & Monde',
    country: 'États-Unis',
    department: 'Massachusetts / Maine / New York / New Jersey',
    latitude: 41.6688,
    longitude: -70.2962,
    waterTempC: 12.2,
    airTempC: 13.5,
    waveHeightM: 1.2,
    wavePeriodSec: 8,
    swellHeightM: 0.9,
    windWaveHeightM: 0.6,
    oceanCurrentKnots: 1.1,
    windSpeedKnots: 13,
    windDirectionCompass: 'WNW',
    seaStateDouglas: '3 — Peu agitée à agitée',
    swimFlag: 'VERT',
    swimFlagReason: 'Grandes plages océaniques atlantiques de Nouvelle-Angleterre avec vagues franches et marées modérées.',
    tideHighTime: '10:30',
    tideLowTime: '16:50',
    tideCoefficient: 72,
    tideStatus: 'Montante (Flot)',
    beachUvIndex: 3,
    jellyfishRisk: 'Faible',
    baineWarning: true,
    waterQuality: 'Excellente (Pavillon Bleu)',
    bathingComfortScore: 7.1,
    windThermalBreeze: 'Brise de terre d\'Ouest modérée'
  },
  {
    id: 'usa-floride-miami-cancun-bahamas',
    name: 'Floride, Caraïbes & Golfe — Miami Beach, Key West, Cancún & Nassau (Bahamas)',
    coastline: 'Outre-Mer & Monde',
    country: 'États-Unis / Mexique / Bahamas',
    department: 'Floride (Miami-Dade) / Quintana Roo',
    latitude: 25.7907,
    longitude: -80.1300,
    waterTempC: 26.5,
    airTempC: 28.5,
    waveHeightM: 0.9,
    wavePeriodSec: 8,
    swellHeightM: 0.7,
    windWaveHeightM: 0.4,
    oceanCurrentKnots: 1.5,
    windSpeedKnots: 11,
    windDirectionCompass: 'ESE',
    seaStateDouglas: '2 — Belle à peu agitée',
    swimFlag: 'VERT',
    swimFlagReason: 'Baignade tropicale chaude toute l\'année sous l\'influence directe du Gulf Stream chaud.',
    tideHighTime: '08:45',
    tideLowTime: '15:00',
    tideCoefficient: 66,
    tideStatus: 'Montante (Flot)',
    beachUvIndex: 8,
    jellyfishRisk: 'Faible',
    baineWarning: true,
    waterQuality: 'Excellente (Pavillon Bleu)',
    bathingComfortScore: 9.6,
    windThermalBreeze: 'Alizé marin régulier d\'Est-Sud-Est'
  },
  {
    id: 'usa-pacifique-californie-malibu-hawaii',
    name: 'Côte Pacifique & Hawaii — Malibu, Santa Monica, San Diego & Waikiki (Honolulu)',
    coastline: 'Outre-Mer & Monde',
    country: 'États-Unis',
    department: 'Californie / Hawaii',
    latitude: 34.0259,
    longitude: -118.7798,
    waterTempC: 16.8,
    airTempC: 21.0,
    waveHeightM: 1.5,
    wavePeriodSec: 12,
    swellHeightM: 1.4,
    windWaveHeightM: 0.4,
    oceanCurrentKnots: 0.9,
    windSpeedKnots: 10,
    windDirectionCompass: 'W',
    seaStateDouglas: '3 — Agitée (Houle longue)',
    swimFlag: 'VERT',
    swimFlagReason: 'Courant froid de Californie avec upwelling et houle longue du Pacifique prisée des surfeurs.',
    tideHighTime: '09:15',
    tideLowTime: '15:40',
    tideCoefficient: 64,
    tideStatus: 'Montante (Flot)',
    beachUvIndex: 6,
    jellyfishRisk: 'Faible',
    baineWarning: true,
    waterQuality: 'Excellente (Pavillon Bleu)',
    bathingComfortScore: 8.4,
    windThermalBreeze: 'Brise thermique de mer d\'Ouest en après-midi'
  },
  {
    id: 'amerique-sud-copacabana-rio',
    name: 'Amérique du Sud — Copacabana & Ipanema (Rio de Janeiro), Florianópolis',
    coastline: 'Outre-Mer & Monde',
    country: 'Brésil',
    department: 'Rio de Janeiro / Santa Catarina',
    latitude: -22.9711,
    longitude: -43.1822,
    waterTempC: 23.5,
    airTempC: 26.5,
    waveHeightM: 1.3,
    wavePeriodSec: 11,
    swellHeightM: 1.1,
    windWaveHeightM: 0.5,
    oceanCurrentKnots: 1.0,
    windSpeedKnots: 11,
    windDirectionCompass: 'SE',
    seaStateDouglas: '3 — Agitée',
    swimFlag: 'VERT',
    swimFlagReason: 'Grandes plages océaniques de l\'Atlantique Sud avec vagues de shorebreak régulières.',
    tideHighTime: '10:00',
    tideLowTime: '16:20',
    tideCoefficient: 65,
    tideStatus: 'Montante (Flot)',
    beachUvIndex: 9,
    jellyfishRisk: 'Faible',
    baineWarning: true,
    waterQuality: 'Bonne',
    bathingComfortScore: 8.9,
    windThermalBreeze: 'Brise de mer de Sud-Est'
  },
  {
    id: 'oceanie-bondi-sydney-byron',
    name: 'Océanie — Bondi Beach (Sydney), Manly, Surfers Paradise & Gold Coast',
    coastline: 'Outre-Mer & Monde',
    country: 'Australie',
    department: 'Nouvelle-Galles du Sud / Queensland',
    latitude: -33.8915,
    longitude: 151.2767,
    waterTempC: 20.8,
    airTempC: 23.0,
    waveHeightM: 1.4,
    wavePeriodSec: 10,
    swellHeightM: 1.2,
    windWaveHeightM: 0.6,
    oceanCurrentKnots: 1.3,
    windSpeedKnots: 14,
    windDirectionCompass: 'NE',
    seaStateDouglas: '3 — Agitée',
    swimFlag: 'VERT',
    swimFlagReason: 'Baignade surveillée impérativement entre les drapeaux bicolores jaune et rouge en raison des courants d\'arrachement (rip currents).',
    tideHighTime: '08:30',
    tideLowTime: '14:45',
    tideCoefficient: 70,
    tideStatus: 'Montante (Flot)',
    beachUvIndex: 9,
    jellyfishRisk: 'Faible',
    baineWarning: true,
    waterQuality: 'Excellente (Pavillon Bleu)',
    bathingComfortScore: 8.8,
    windThermalBreeze: 'Brise côtière de Nord-Est'
  },
  {
    id: 'asie-bali-phuket',
    name: 'Asie du Sud-Est — Bali (Kuta, Seminyak, Uluwatu), Phuket & Koh Samui',
    coastline: 'Outre-Mer & Monde',
    country: 'Indonésie / Thaïlande',
    department: 'Bali / Phuket / Golfe de Thaïlande',
    latitude: -8.7205,
    longitude: 115.1693,
    waterTempC: 28.5,
    airTempC: 29.8,
    waveHeightM: 1.3,
    wavePeriodSec: 12,
    swellHeightM: 1.2,
    windWaveHeightM: 0.4,
    oceanCurrentKnots: 1.1,
    windSpeedKnots: 10,
    windDirectionCompass: 'ESE',
    seaStateDouglas: '2 à 3 — Belle à peu agitée',
    swimFlag: 'VERT',
    swimFlagReason: 'Eaux équatoriales très chaudes toute l\'année, récifs coralliens et spots de surf de renommée mondiale.',
    tideHighTime: '10:50',
    tideLowTime: '17:15',
    tideCoefficient: 62,
    tideStatus: 'Montante (Flot)',
    beachUvIndex: 12,
    jellyfishRisk: 'Faible',
    baineWarning: true,
    waterQuality: 'Excellente (Pavillon Bleu)',
    bathingComfortScore: 9.7,
    windThermalBreeze: 'Régime d\'alizé de mousson doux'
  }
];

/**
 * Calcule avec rigueur la Température de Surface de la Mer (SST) réaliste
 * selon le bassin océanique exact, la latitude, la longitude, le mois de l'année et les courants marins majeurs.
 * Neutralise les aberrations où le Québec recevait les températures tropicales de Miami.
 */
export function calculateRealisticSeaSurfaceTemperature(lat: number, lon: number, date: Date = new Date()): number {
  const month = date.getMonth(); // 0 = Jan, ..., 10 = Nov, 11 = Dec
  const isNorthern = lat >= 0;
  // Déphasage marin : pic thermique vers mi-août dans l'hémisphère Nord, mi-février dans le Sud
  const seasonalPhase = isNorthern ? (month - 7.5) * (Math.PI / 6) : (month - 1.5) * (Math.PI / 6);
  const seasonalAmp = Math.cos(seasonalPhase); // +1 en fin d'été, -1 en fin d'hiver

  // 1. Golfe du Saint-Laurent, Québec, Estuaire, Terre-Neuve, Labrador (Courant subpolaire froid)
  if (lat >= 45.0 && lat <= 54.0 && lon >= -76.0 && lon <= -55.0) {
    const meanSst = 7.5;
    const amp = 6.0; // Hiver: ~1.5°C, Printemps: ~3.5°C, Été: ~13.5°C, Automne/Nov: ~5.8°C
    return Number(Math.max(0.5, Math.min(16.5, meanSst - amp * seasonalAmp)).toFixed(1));
  }

  // 2. Côte Est des USA - Nouvelle-Angleterre (Maine, Cap Cod, Boston, New York)
  if (lat >= 39.0 && lat <= 45.0 && lon >= -76.0 && lon <= -68.0) {
    const meanSst = 12.0;
    const amp = 7.5; // Hiver: ~4.5°C, Été: ~19.5°C, Nov: ~12.0°C
    return Number(Math.max(2.5, Math.min(21.5, meanSst - amp * seasonalAmp)).toFixed(1));
  }

  // 3. Côte Sud-Est des USA, Floride & Caraïbes (Gulf Stream tropical chaud)
  if (lat >= 20.0 && lat <= 32.0 && lon >= -90.0 && lon <= -75.0) {
    const meanSst = 27.2;
    const amp = 2.8; // Hiver: ~24.4°C, Été: ~30.0°C
    return Number(Math.max(23.5, Math.min(30.8, meanSst - amp * seasonalAmp)).toFixed(1));
  }

  // 4. Côte Pacifique USA (Courant froid de Californie avec remontées d'eaux profondes upwelling)
  if (lat >= 32.0 && lat <= 49.0 && lon >= -126.0 && lon <= -116.0) {
    const meanSst = 14.2;
    const amp = 2.8; // Eaux fraîches tempérées toute l'année (11.5°C à 17.0°C)
    return Number(Math.max(10.5, Math.min(18.5, meanSst - amp * seasonalAmp)).toFixed(1));
  }

  // 5. Manche & Mer du Nord
  if (lat >= 48.5 && lat <= 53.0 && lon >= -4.5 && lon <= 4.5) {
    const meanSst = 13.5;
    const amp = 5.0; // Hiver: ~8.5°C, Été: ~18.5°C, Nov: ~13.5°C
    return Number((meanSst - amp * seasonalAmp).toFixed(1));
  }

  // 6. Façade Atlantique Française & Golfe de Gascogne
  if (lat >= 43.0 && lat <= 48.5 && lon >= -6.0 && lon <= -0.5) {
    const meanSst = 15.5;
    const amp = 5.5; // Hiver: ~10.0°C, Été: ~21.0°C, Nov: ~15.5°C
    return Number((meanSst - amp * seasonalAmp).toFixed(1));
  }

  // 7. Mer Méditerranée & Corse
  if (lat >= 30.0 && lat <= 45.5 && lon >= -5.0 && lon <= 36.0) {
    const meanSst = 19.5;
    const amp = 6.0; // Hiver: ~13.5°C, Été: ~25.5°C, Nov: ~19.5°C
    return Number((meanSst - amp * seasonalAmp).toFixed(1));
  }

  // 8. Mer Baltique
  if (lat >= 53.0 && lat <= 66.0 && lon >= 9.0 && lon <= 30.0) {
    const meanSst = 10.0;
    const amp = 8.5; // Hiver: ~1.5°C, Été: ~18.5°C
    return Number(Math.max(1.0, meanSst - amp * seasonalAmp).toFixed(1));
  }

  // 9. Zone Tropicale Globale (-23.5° à +23.5°)
  if (Math.abs(lat) <= 23.5) {
    const baseTrop = 27.5;
    const ampTrop = 1.8;
    return Number((baseTrop - ampTrop * seasonalAmp).toFixed(1));
  }

  // 10. Modèle Océanographique Global pour toute autre coordonnée
  const absLat = Math.abs(lat);
  const baseGlobal = 28 - Math.pow(absLat / 70, 1.3) * 27;
  const globalAmp = Math.max(1.5, Math.min(6.5, (absLat / 50) * 5.5));
  const result = baseGlobal - globalAmp * seasonalAmp;
  return Number(Math.max(0.5, Math.min(31.0, result)).toFixed(1));
}

const COMPASS_DIRS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
function degToCompass(deg: number): string {
  const idx = Math.round((((deg % 360) + 360) % 360) / 22.5) % 16;
  return COMPASS_DIRS[idx];
}

export interface TideEvent {
  type: 'PM' | 'BM';
  time: string;
  heightM: number;
  label: string;
}

export interface CompleteShomTides {
  isMicroTide: boolean;
  tideHighTime: string;
  tideLowTime: string;
  tideCoefficient: number;
  tideStatus: BeachSpot['tideStatus'];
  tideType: string;
  rangeMeters: number;
  pm1: { time: string; heightM: number };
  bm1: { time: string; heightM: number };
  pm2: { time: string; heightM: number };
  bm2: { time: string; heightM: number };
  allEvents: TideEvent[];
  isGrandeMaree: boolean;
  isExceptionalGrandeMaree: boolean;
  fishingWindow: { start: string; end: string; bestTime: string; advice: string };
  windOrientation: {
    type: 'Off-shore (Vent de terre)' | 'On-shore (Vent de mer)' | 'Cross-shore (Vent de travers)';
    description: string;
    surfingRating: 'Idéal (Plan d\'eau lissé)' | 'Clapot formé / Vagues hachées' | 'Latéral / Dérive';
  };
  marnageVelocityKmH: number;
  risingDangerLevel: 'Normal' | 'Rapide' | 'Fulguant (Attention isolement par la marée)';
}

/**
 * Calcule en temps réel les marées astronomiques SHOM (Pleine Mer 1 & 2, Basse Mer 1 & 2, Hauteurs en m, Coefficient 20-120, Grandes Marées)
 */
export function calculateAstronomicalShomTides(spot: BeachSpot, now: Date = new Date()): CompleteShomTides {
  const isMed =
    spot.coastline === 'Mer Méditerranée & Corse' ||
    spot.coastline === 'Europe — Italie, Grèce & Adriatique' ||
    (spot.latitude >= 30 && spot.latitude <= 45.8 && spot.longitude >= 0 && spot.longitude <= 36);

  if (isMed && spot.tideCoefficient === 0) {
    return {
      isMicroTide: true,
      tideHighTime: 'Micro-marée (< 25 cm)',
      tideLowTime: 'Micro-marée (< 25 cm)',
      tideCoefficient: 0,
      tideStatus: 'Marée négligeable (Méditerranée)',
      tideType: 'Régime micro-tidal méditerranéen',
      rangeMeters: 0.2,
      pm1: { time: '—', heightM: 0.4 },
      bm1: { time: '—', heightM: 0.2 },
      pm2: { time: '—', heightM: 0.4 },
      bm2: { time: '—', heightM: 0.2 },
      allEvents: [],
      isGrandeMaree: false,
      isExceptionalGrandeMaree: false,
      fishingWindow: {
        start: 'Toute la journée',
        end: 'Toute la journée',
        bestTime: 'Matinée',
        advice: 'Bassin méditerranéen non soumis aux grandes marées d\'estran. Pêche côtière rocheuse possible en permanence.'
      },
      windOrientation: {
        type: spot.windDirectionCompass.includes('N') ? 'Off-shore (Vent de terre)' : 'On-shore (Vent de mer)',
        description: 'Flux côtier méditerranéen (brise thermique ou vent synoptique)',
        surfingRating: 'Idéal (Plan d\'eau lissé)'
      },
      marnageVelocityKmH: 0.2,
      risingDangerLevel: 'Normal'
    };
  }

  const moon = calculateMoonPhase(now);
  const synodicPeriod = 29.530588853;
  const cycleDays = moon.daysIntoCycle ?? moon.moonAgeDays ?? 15;
  const ageWithLag = (cycleDays - 1.5 + synodicPeriod) % synodicPeriod;
  const phaseAngle = (ageWithLag / (synodicPeriod / 2)) * 2 * Math.PI;
  const syzygyFactor = Math.cos(phaseAngle);

  const baseCoeff = Math.round(70 + 44 * syzygyFactor);
  const tideCoefficient = Math.max(20, Math.min(118, baseCoeff));

  const portLagMinutes = Math.round(((spot.latitude - 43.0) * 38) + ((spot.longitude + 4.5) * 24));
  const lunarTransitMinutes = Math.round((cycleDays / synodicPeriod) * 1440);
  const firstHighWaterMin = ((240 + lunarTransitMinutes + portLagMinutes) % 745 + 745) % 745;

  const currentMinutesOfDay = now.getHours() * 60 + now.getMinutes();

  // Deux marées hautes (PM) et deux marées basses (BM) par jour lunaire (~745 min d'écart entre deux PM)
  const pm1Min = firstHighWaterMin;
  const bm1Min = (firstHighWaterMin + 372) % 1440;
  const pm2Min = (firstHighWaterMin + 745) % 1440;
  const bm2Min = (firstHighWaterMin + 1117) % 1440;

  const chosenHighMin = Math.abs(currentMinutesOfDay - pm1Min) <= Math.abs(currentMinutesOfDay - pm2Min)
    ? pm1Min
    : pm2Min;
  const chosenLowMin = Math.abs(currentMinutesOfDay - bm1Min) <= Math.abs(currentMinutesOfDay - bm2Min)
    ? bm1Min
    : bm2Min;

  const formatMin = (m: number) => {
    const clean = ((Math.round(m) % 1440) + 1440) % 1440;
    const hh = String(Math.floor(clean / 60)).padStart(2, '0');
    const mm = String(clean % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  };

  const diffToHigh = ((chosenHighMin - currentMinutesOfDay + 720) % 745) - 372;
  let tideStatus: BeachSpot['tideStatus'] = 'Montante (Flot)';
  if (Math.abs(diffToHigh) <= 25) {
    tideStatus = 'étale';
  } else if (diffToHigh < 0) {
    tideStatus = 'Descendante (Jusant)';
  } else {
    tideStatus = 'Montante (Flot)';
  }

  // Calcul physique du marnage et des hauteurs d'eau selon la baie ou côte
  const isSaintMaloOrNormandy = spot.id.includes('saint-malo') || (spot.latitude >= 48.5 && spot.longitude >= -2.5 && spot.longitude <= 0.2);
  const isChannel = spot.coastline === 'Manche & Mer du Nord';
  const isBrittany = spot.coastline === 'Bretagne & Celtique';
  
  const maxSpringRange = isSaintMaloOrNormandy ? 13.2 : isChannel ? 8.5 : isBrittany ? 6.8 : 4.8;
  const rangeMeters = Number(((tideCoefficient / 100) * maxSpringRange * 0.90).toFixed(1));

  // Hauteurs d'eau au zéro des cartes marines (SHOM)
  const chartDatumLowM = Number((0.6 + (1 - tideCoefficient / 120) * 1.4).toFixed(2));
  const chartDatumHighM = Number((chartDatumLowM + rangeMeters).toFixed(2));
  const chartDatumHigh2M = Number((chartDatumHighM + (Math.sin(phaseAngle) * 0.2)).toFixed(2));
  const chartDatumLow2M = Number((chartDatumLowM + 0.15).toFixed(2));

  // Construction des 4 événements journaliers triés chronologiquement
  const rawEvents = [
    { type: 'PM' as const, min: pm1Min, heightM: chartDatumHighM, label: 'Pleine Mer 1 (Matinée)' },
    { type: 'BM' as const, min: bm1Min, heightM: chartDatumLowM, label: 'Basse Mer 1 (Matin/Midi)' },
    { type: 'PM' as const, min: pm2Min, heightM: chartDatumHigh2M, label: 'Pleine Mer 2 (Après-midi/Soir)' },
    { type: 'BM' as const, min: bm2Min, heightM: chartDatumLow2M, label: 'Basse Mer 2 (Soirée/Nuit)' }
  ].sort((a, b) => a.min - b.min);

  const allEvents: TideEvent[] = rawEvents.map((ev) => ({
    type: ev.type,
    time: formatMin(ev.min),
    heightM: ev.heightM,
    label: ev.label
  }));

  const isGrandeMaree = tideCoefficient >= 90;
  const isExceptionalGrandeMaree = tideCoefficient >= 105;

  // Fenêtre idéale de pêche à pied (de 2h avant la Basse Mer jusqu'à 45min après la Basse Mer)
  const bestBmMin = chosenLowMin;
  const fishingStartMin = (bestBmMin - 120 + 1440) % 1440;
  const fishingEndMin = (bestBmMin + 45) % 1440;
  const fishingWindow = {
    start: formatMin(fishingStartMin),
    end: formatMin(fishingEndMin),
    bestTime: formatMin(bestBmMin),
    advice: isGrandeMaree
      ? `Grande Marée (Coeff ${tideCoefficient}) : Estran découvert exceptionnel ! Idéal pour la pêche aux coques, palourdes et couteaux. Remontez dès la renverse (${formatMin(fishingEndMin)}) pour ne pas vous faire encercler par les chenaux.`
      : `Pêche à pied praticable de ${formatMin(fishingStartMin)} à ${formatMin(fishingEndMin)}. Munissez-vous d'un réglet et respectez les tailles minimales réglementaires.`
  };

  // Orientation du vent par rapport à la côte (Off-shore / On-shore / Cross-shore)
  const windDir = spot.windDirectionCompass;
  let windOrientationType: 'Off-shore (Vent de terre)' | 'On-shore (Vent de mer)' | 'Cross-shore (Vent de travers)' = 'On-shore (Vent de mer)';
  let surfRating: 'Idéal (Plan d\'eau lissé)' | 'Clapot formé / Vagues hachées' | 'Latéral / Dérive' = 'Clapot formé / Vagues hachées';

  if (spot.coastline === 'Océan Atlantique') {
    // Côte Ouest : vents d'Est (E, ENE, ESE, SE) sont Off-shore
    if (['E', 'ENE', 'ESE', 'NE', 'SE'].includes(windDir)) {
      windOrientationType = 'Off-shore (Vent de terre)';
      surfRating = 'Idéal (Plan d\'eau lissé)';
    } else if (['W', 'WNW', 'WSW', 'SW', 'NW'].includes(windDir)) {
      windOrientationType = 'On-shore (Vent de mer)';
      surfRating = 'Clapot formé / Vagues hachées';
    } else {
      windOrientationType = 'Cross-shore (Vent de travers)';
      surfRating = 'Latéral / Dérive';
    }
  } else if (spot.coastline === 'Manche & Mer du Nord') {
    // Côte Nord : vents du Sud (S, SSE, SSW, SE, SW) sont Off-shore
    if (['S', 'SSE', 'SSW', 'SE', 'SW'].includes(windDir)) {
      windOrientationType = 'Off-shore (Vent de terre)';
      surfRating = 'Idéal (Plan d\'eau lissé)';
    } else if (['N', 'NNE', 'NNW', 'NE', 'NW'].includes(windDir)) {
      windOrientationType = 'On-shore (Vent de mer)';
      surfRating = 'Clapot formé / Vagues hachées';
    } else {
      windOrientationType = 'Cross-shore (Vent de travers)';
      surfRating = 'Latéral / Dérive';
    }
  } else {
    // Méditerranée : vents du Nord (Mistral, Tramontane) sont Off-shore
    if (['N', 'NNW', 'NW', 'NNE'].includes(windDir)) {
      windOrientationType = 'Off-shore (Vent de terre)';
      surfRating = 'Idéal (Plan d\'eau lissé)';
    } else {
      windOrientationType = 'On-shore (Vent de mer)';
      surfRating = 'Clapot formé / Vagues hachées';
    }
  }

  // Vitesse de progression des eaux sur estran plat (Baie de Somme, Mont-Saint-Michel, Oléron)
  const marnageVelocityKmH = Number((rangeMeters * (isSaintMaloOrNormandy ? 0.95 : 0.65)).toFixed(1));
  const risingDangerLevel = isExceptionalGrandeMaree || (isGrandeMaree && isSaintMaloOrNormandy)
    ? 'Fulguant (Attention isolement par la marée)'
    : isGrandeMaree
      ? 'Rapide'
      : 'Normal';

  return {
    isMicroTide: false,
    tideHighTime: formatMin(chosenHighMin),
    tideLowTime: formatMin(chosenLowMin),
    tideCoefficient,
    tideStatus,
    tideType: tideCoefficient >= 100 ? 'Très Grande Vive-Eau' : tideCoefficient >= 90 ? 'Grande Vive-Eau (Grande Marée)' : tideCoefficient >= 70 ? 'Vive-Eau' : tideCoefficient >= 45 ? 'Marée Moyenne' : 'Morte-Eau',
    rangeMeters,
    pm1: { time: formatMin(pm1Min), heightM: chartDatumHighM },
    bm1: { time: formatMin(bm1Min), heightM: chartDatumLowM },
    pm2: { time: formatMin(pm2Min), heightM: chartDatumHigh2M },
    bm2: { time: formatMin(bm2Min), heightM: chartDatumLow2M },
    allEvents,
    isGrandeMaree,
    isExceptionalGrandeMaree,
    fishingWindow,
    windOrientation: {
      type: windOrientationType,
      description: `${windOrientationType} secteur ${windDir} (${spot.windSpeedKnots} nds)`,
      surfingRating: surfRating
    },
    marnageVelocityKmH,
    risingDangerLevel
  };
}

/**
 * Interroge en direct l'API Marine Open-Meteo + Météo pour n'importe quelle localité côtière ou station balnéaire de France, d'Europe ou du Monde
 */
export async function fetchLiveMarineSpotForCoordinates(
  name: string,
  departmentOrCountry: string,
  lat: number,
  lon: number,
  fallbackAirTemp?: number,
  fallbackWindKmh?: number,
  fallbackWindDir?: number,
  fallbackUv?: number
): Promise<BeachSpot> {
  let coastline: CoastalRegionCategory = 'Océan Atlantique';
  const isMed = lat >= 30 && lat <= 45.8 && lon >= 0 && lon <= 36 && !(lat >= 43.2 && lon < 0);
  if (isMed) {
    if (lon >= 7.6) coastline = 'Europe — Italie, Grèce & Adriatique';
    else if (lat < 42.3 && lon < 4.5) coastline = 'Europe — Espagne & Portugal';
    else coastline = 'Mer Méditerranée & Corse';
  } else if (lat >= 36 && lat <= 43.5 && lon >= -10 && lon <= -1.8) {
    coastline = 'Europe — Espagne & Portugal';
  } else if (lat >= 50.8 || (lat >= 49.8 && lon > 2.5)) {
    coastline = 'Europe — Nord, UK & Baltique';
  } else if (lat >= 48.5 && lon >= -2.5 && lon <= 2.5) {
    coastline = 'Manche & Mer du Nord';
  } else if (lat >= 47.2 && lat <= 49.0 && lon < -2.0 && lon >= -5.5) {
    coastline = 'Bretagne & Celtique';
  } else if (lat < 35 || lon < -12 || lon > 36) {
    coastline = 'Outre-Mer & Monde';
  }

  try {
    const ts = Date.now();
    const [marineRes, wxRes] = await Promise.all([
      fetch(
        `https://marine-api.open-meteo.com/v1/marine?latitude=${lat}&longitude=${lon}&current=wave_height,wave_direction,wave_period,wind_wave_height,swell_wave_height,swell_wave_direction,swell_wave_period,ocean_current_velocity,sea_surface_temperature&_ts=${ts}`
      ),
      fallbackAirTemp !== undefined
        ? Promise.resolve(null)
        : fetch(
            `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,wind_speed_10m,wind_direction_10m,uv_index&_ts=${ts}`
          )
    ]);

    const marineData = marineRes.ok ? await marineRes.json() : null;
    const wxData = wxRes && wxRes.ok ? await wxRes.json() : null;

    const mCur = marineData?.current || {};
    const wCur = wxData?.current || {};

    const airTempC = Number((fallbackAirTemp ?? wCur.temperature_2m ?? 22.0).toFixed(1));
    const realisticSst = calculateRealisticSeaSurfaceTemperature(lat, lon, new Date());
    const validMarineSst = typeof mCur.sea_surface_temperature === 'number' && mCur.sea_surface_temperature > -2.5 && mCur.sea_surface_temperature < 36.0;
    const waterTempC = Number((validMarineSst ? mCur.sea_surface_temperature : realisticSst).toFixed(1));

    const waveHeightM = Number((mCur.wave_height ?? (isMed ? 0.4 : 1.2)).toFixed(1));
    const wavePeriodSec = Math.round(mCur.wave_period ?? mCur.swell_wave_period ?? (isMed ? 5 : 10));
    const swellHeightM = Number((mCur.swell_wave_height ?? waveHeightM * 0.8).toFixed(1));
    const windWaveHeightM = Number((mCur.wind_wave_height ?? waveHeightM * 0.5).toFixed(1));
    const waveDirectionDeg = Math.round(mCur.wave_direction ?? 270);
    const rawCurrent = mCur.ocean_current_velocity ?? 1.2;
    const oceanCurrentKnots = Number(Math.max(0.3, Math.min(4.5, rawCurrent * 0.54)).toFixed(1));

    const windKmh = fallbackWindKmh ?? wCur.wind_speed_10m ?? 20;
    const windSpeedKnots = Math.round(windKmh / 1.852);
    const windDirDeg = fallbackWindDir ?? wCur.wind_direction_10m ?? 260;
    const windDirectionCompass = degToCompass(windDirDeg);
    const beachUvIndex = Math.max(1, Math.round((fallbackUv ?? wCur.uv_index ?? 6) * 1.15));

    let seaStateDouglas = '2 — Belle';
    if (waveHeightM >= 4.0) seaStateDouglas = '6 — Très forte';
    else if (waveHeightM >= 2.5) seaStateDouglas = '5 — Forte';
    else if (waveHeightM >= 1.25) seaStateDouglas = '4 — Agitée';
    else if (waveHeightM >= 0.5) seaStateDouglas = '3 — Peu agitée';
    else if (waveHeightM >= 0.1) seaStateDouglas = '2 — Belle';
    else seaStateDouglas = '1 — Calme / Ridée';

    let swimFlag: BeachSpot['swimFlag'] = 'VERT';
    let swimFlagReason = `Conditions maritimes favorables à ${name}. Baignade et activités nautiques dans de bonnes conditions.`;
    if (waveHeightM >= 2.5 || windSpeedKnots >= 28) {
      swimFlag = 'ROUGE';
      swimFlagReason = `Danger en mer à ${name} : forte houle (${waveHeightM} m) ou vent soutenu (${windSpeedKnots} nœuds). Baignade déconseillée.`;
    } else if (waveHeightM >= 1.4 || windSpeedKnots >= 18) {
      swimFlag = 'JAUNE';
      swimFlagReason = `Baignade avec vigilance à ${name} : plan d'eau agité (${waveHeightM} m, période ${wavePeriodSec}s) et courants côtiers actifs.`;
    }

    const comfortRaw = 8.6 - Math.max(0, (22 - waterTempC) * 0.18) - (waveHeightM > 1.8 ? 1.2 : 0) - (windSpeedKnots > 20 ? 1.0 : 0);
    const bathingComfortScore = Number(Math.max(3.5, Math.min(9.9, comfortRaw)).toFixed(1));

    const isAtlanticBaines = lat >= 43.3 && lat <= 46.3 && lon >= -2.0 && lon <= -1.0;

    return {
      id: `live-marine-${lat.toFixed(3)}-${lon.toFixed(3)}`,
      name,
      coastline,
      department: departmentOrCountry,
      latitude: lat,
      longitude: lon,
      waterTempC,
      airTempC,
      waveHeightM,
      wavePeriodSec,
      swellHeightM,
      windWaveHeightM,
      waveDirectionDeg,
      oceanCurrentKnots,
      windSpeedKnots,
      windDirectionCompass,
      seaStateDouglas,
      swimFlag,
      swimFlagReason,
      tideHighTime: isMed ? '—' : '08:30',
      tideLowTime: isMed ? '—' : '14:50',
      tideCoefficient: isMed ? 0 : 82,
      tideStatus: isMed ? 'Marée négligeable (Méditerranée)' : 'Montante (Flot)',
      beachUvIndex,
      jellyfishRisk: waterTempC >= 22 ? 'Modéré' : 'Faible',
      baineWarning: isAtlanticBaines,
      waterQuality: 'Excellente (Pavillon Bleu)',
      bathingComfortScore,
      windThermalBreeze: `Flux marin de secteur ${windDirectionCompass} (${windSpeedKnots} nœuds / ${Math.round(windKmh)} km/h)`,
      isLiveCustomSpot: true
    };
  } catch {
    const fallbackSst = calculateRealisticSeaSurfaceTemperature(lat, lon, new Date());
    return {
      id: `live-marine-${lat.toFixed(3)}-${lon.toFixed(3)}`,
      name,
      coastline,
      department: departmentOrCountry,
      latitude: lat,
      longitude: lon,
      waterTempC: fallbackSst,
      airTempC: fallbackAirTemp ?? 22.0,
      waveHeightM: 1.0,
      wavePeriodSec: 9,
      swellHeightM: 0.8,
      windWaveHeightM: 0.5,
      oceanCurrentKnots: 1.1,
      windSpeedKnots: Math.round((fallbackWindKmh ?? 20) / 1.852),
      windDirectionCompass: degToCompass(fallbackWindDir ?? 260),
      seaStateDouglas: '3 — Peu agitée',
      swimFlag: 'VERT',
      swimFlagReason: `Analyse marine côtière pour ${name}.`,
      tideHighTime: '08:30',
      tideLowTime: '14:50',
      tideCoefficient: isMed ? 0 : 80,
      tideStatus: isMed ? 'Marée négligeable (Méditerranée)' : 'Montante (Flot)',
      beachUvIndex: 6,
      jellyfishRisk: 'Faible',
      baineWarning: false,
      waterQuality: 'Excellente (Pavillon Bleu)',
      bathingComfortScore: 8.2,
      windThermalBreeze: 'Régime côtier standard',
      isLiveCustomSpot: true
    };
  }
}

/**
 * Recherche N'IMPORTE QUELLE station balnéaire, commune littorale, plage, île ou port en France, en Europe et dans le Monde
 */
export async function searchAndBuildCoastalSpots(query: string): Promise<BeachSpot[]> {
  const clean = query.trim();
  if (clean.length < 2) return [];

  const lower = clean.toLowerCase();
  const catalogMatches = BEACH_SPOTS.filter(
    (b) =>
      b.name.toLowerCase().includes(lower) ||
      b.department.toLowerCase().includes(lower) ||
      b.coastline.toLowerCase().includes(lower) ||
      (b.country || '').toLowerCase().includes(lower)
  );

  try {
    const geoRes = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(clean)}&count=6&language=fr&format=json`
    );
    if (!geoRes.ok) return catalogMatches;
    const geoData = await geoRes.json();
    if (!geoData.results || !Array.isArray(geoData.results)) return catalogMatches;

    const liveSpots = await Promise.all(
      geoData.results.slice(0, 5).map((item: any) =>
        fetchLiveMarineSpotForCoordinates(
          `${item.name} (${item.admin1 || item.country || 'Station Balnéaire'})`,
          `${item.admin2 || item.admin1 || ''} • ${item.country || ''}`,
          Number(item.latitude),
          Number(item.longitude)
        )
      )
    );
    return [...catalogMatches, ...liveSpots];
  } catch {
    return catalogMatches;
  }
}

/**
 * Trouve le spot côtier le plus proche de la localité active pour référence
 */
export function findNearestCoastalSpot(station: LocationPoint): { spot: BeachSpot; distanceKm: number } {
  let nearest = BEACH_SPOTS[0];
  let minKm = Number.MAX_VALUE;

  for (const sp of BEACH_SPOTS) {
    const dLat = (sp.latitude - station.latitude) * 111.32;
    const dLon = (sp.longitude - station.longitude) * 111.32 * Math.cos((station.latitude * Math.PI) / 180);
    const km = Math.round(Math.sqrt(dLat * dLat + dLon * dLon));
    if (km < minKm) {
      minKm = km;
      nearest = sp;
    }
  }
  return { spot: nearest, distanceKm: minKm };
}

export interface BeachHourlyPoint {
  time: string;
  hourLabel: string;
  dayLabel: string;
  isNow: boolean;
  waveHeightM: number;
  swellHeightM: number;
  windWaveHeightM: number;
  wavePeriodSec: number;
  waveDirectionDeg: number;
  swellDirectionDeg: number;
  waterTempC: number;
  oceanCurrentKnots: number;
  oceanCurrentDirectionDeg: number;
  airTempC: number;
  feelsLikeC: number;
  windSpeedKnots: number;
  windGustKnots: number;
  windDirectionDeg: number;
  windDirectionCompass: string;
  uvIndex: number;
  precipProbabilityPct: number;
  precipMm: number;
  cloudCoverPct: number;
  visibilityKm: number | null;
  pressureHpa: number | null;
  tideHeightM: number;
  waveEnergyKwM: number;
}

export interface BeachDailyPoint {
  date: string;
  dayLabel: string;
  waveHeightMaxM: number;
  swellHeightMaxM: number;
  wavePeriodMaxSec: number;
  waveDirectionCompass: string;
  airTempMinC: number;
  airTempMaxC: number;
  waterTempAvgC: number;
  windMaxKnots: number;
  windGustMaxKnots: number;
  uvMax: number;
  precipSumMm: number;
  precipProbMaxPct: number;
  sunrise: string | null;
  sunset: string | null;
  waveEnergyMaxKwM: number;
  comfortScore: number;
}

export interface BeachWebcamItem {
  id: string;
  title: string;
  provider: string;
  orientation: string | null;
  spotLabel: string | null;
  distanceKm?: number | null;
  previewUrl: string | null;
  fullUrl: string | null;
  playerUrl: string | null;
  embedUrl: string | null;
  updatedAt: string | null;
  ageMinutes: number | null;
  licenseCredit: string;
  nature: 'WEBCAM_LIVE' | 'PANORAMA_EMBED';
}

export interface BeachWebcamsPayload {
  available: boolean;
  status: string;
  radiusKm?: number;
  withinRadiusCount?: number;
  totalCatalogCount?: number;
  providerCounts?: Record<string, number>;
  reason: string;
  officialPortalUrl: string | null;
  officialPortalLabel: string | null;
  windyMapUrl: string;
  windyApiConfigured: boolean;
  nearestFallback?: {
    spotId: string;
    name: string;
    distanceKm: number;
  } | null;
  webcams: BeachWebcamItem[];
}

export async function fetchBeachWebcamsOnly(
  spot: Pick<BeachSpot, 'id' | 'name' | 'latitude' | 'longitude'>,
  radiusKm = 30,
  force = false
): Promise<BeachWebcamsPayload | null> {
  try {
    const webcamUrl =
      `/api/beach/webcams?lat=${encodeURIComponent(String(spot.latitude))}&lon=${encodeURIComponent(String(spot.longitude))}` +
      `&spotId=${encodeURIComponent(spot.id)}&name=${encodeURIComponent(spot.name)}&radiusKm=${encodeURIComponent(String(radiusKm))}${force ? '&force=1' : ''}`;
    const res = await fetch(webcamUrl, { cache: 'no-store' });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export interface BeachWetsuitAdvice {
  label: string;
  thickness: string;
  detail: string;
}

export interface BeachBestWindow {
  activity: string;
  windowLabel: string;
  reason: string;
  score: number;
}

export interface BeachFullSnapshot {
  spot: BeachSpot;
  tides: CompleteShomTides;
  hourly48h: BeachHourlyPoint[];
  daily7d: BeachDailyPoint[];
  webcams: BeachWebcamsPayload | null;
  waveEnergyKwM: number;
  wavePowerLabel: string;
  surfSizeLabel: string;
  wetsuit: BeachWetsuitAdvice;
  bestWindows: BeachBestWindow[];
  currentGustKnots: number;
  currentFeelsLikeC: number;
  currentHumidityPct: number | null;
  currentPressureHpa: number | null;
  currentVisibilityKm: number | null;
  currentCloudCoverPct: number | null;
  currentPrecipMm: number;
  sunriseToday: string | null;
  sunsetToday: string | null;
  timezone: string;
  fetchedAtIso: string;
  sources: Array<{
    name: string;
    role: string;
    resolution: string;
    status: 'OK' | 'PARTIAL' | 'FALLBACK';
    note: string;
  }>;
}

export function computeWaveEnergyKwM(waveHeightM: number, wavePeriodSec: number): number {
  const hs = Math.max(0, waveHeightM);
  const tp = Math.max(1, wavePeriodSec);
  return Number((0.49 * hs * hs * tp).toFixed(1));
}

export function classifyWavePower(kwPerM: number): string {
  if (kwPerM >= 60) return 'Puissante / Critique';
  if (kwPerM >= 25) return 'Soutenue / Énergique';
  if (kwPerM >= 10) return 'Modérée / Surfable';
  if (kwPerM >= 3) return 'Douce / Accessible';
  return 'Très faible / Calme';
}

export function classifySurfFaceHeight(waveHeightM: number, wavePeriodSec: number): string {
  const shoaling = wavePeriodSec >= 13 ? 1.25 : wavePeriodSec >= 10 ? 1.1 : 0.95;
  const est = waveHeightM * shoaling;
  if (est < 0.4) return 'Flat (< 0,4 m)';
  if (est < 0.8) return '0,4 – 0,8 m (Genou / Taille basse)';
  if (est < 1.3) return '0,8 – 1,3 m (Taille)';
  if (est < 2.0) return '1,3 – 2,0 m (Épaule / Tête)';
  if (est < 3.0) return '2,0 – 3,0 m (Overhead)';
  return `> ${est.toFixed(1)} m (Grosse houle)`;
}

export function getWetsuitRecommendation(waterTempC: number): BeachWetsuitAdvice {
  if (waterTempC >= 24) {
    return {
      label: 'Maillot / Lycra UV',
      thickness: '0 – 1 mm',
      detail: 'Eau chaude : protection solaire anti-UV prioritaire pour les longues sessions.',
    };
  }
  if (waterTempC >= 20) {
    return {
      label: 'Shorty ou top néoprène',
      thickness: '2/2 mm',
      detail: 'Eau agréable en été ; un top coupe-vent suffit si la brise thermique se lève.',
    };
  }
  if (waterTempC >= 16) {
    return {
      label: 'Intégrale légère',
      thickness: '3/2 mm',
      detail: 'Idéale pour une session de surf ou nage prolongée sans refroidissement.',
    };
  }
  if (waterTempC >= 12) {
    return {
      label: 'Intégrale mi-saison',
      thickness: '4/3 mm',
      detail: 'Chaussons fins conseillés par vent soutenu ou session matinale.',
    };
  }
  if (waterTempC >= 8) {
    return {
      label: 'Intégrale hiver + cagoule',
      thickness: '5/4 mm',
      detail: 'Chaussons 5 mm et gants recommandés pour limiter l’hypothermie.',
    };
  }
  return {
    label: 'Équipement grand froid',
    thickness: '6/5/4 mm',
    detail: 'Cagoule, gants et chaussons épais obligatoires. Sessions courtes uniquement.',
  };
}

export function estimateTideHeightAtDate(tides: CompleteShomTides, targetDate: Date): number {
  if (tides.isMicroTide) return 0.3;
  const parseHHMM = (s: string) => {
    const m = s.match(/^(\d{2}):(\d{2})$/);
    if (!m) return 0;
    return Number(m[1]) * 60 + Number(m[2]);
  };
  const nowMin = targetDate.getHours() * 60 + targetDate.getMinutes();
  const events = tides.allEvents
    .map((ev) => ({ min: parseHHMM(ev.time), heightM: ev.heightM }))
    .sort((a, b) => a.min - b.min);
  if (events.length < 2) return Number(((tides.pm1.heightM + tides.bm1.heightM) / 2).toFixed(2));

  const extended = [
    { min: events[events.length - 1].min - 1440, heightM: events[events.length - 1].heightM },
    ...events,
    { min: events[0].min + 1440, heightM: events[0].heightM },
  ];

  for (let i = 0; i < extended.length - 1; i++) {
    const a = extended[i];
    const b = extended[i + 1];
    if (nowMin >= a.min && nowMin <= b.min) {
      const span = Math.max(1, b.min - a.min);
      const frac = (nowMin - a.min) / span;
      const smooth = (1 - Math.cos(Math.PI * frac)) / 2;
      return Number((a.heightM + (b.heightM - a.heightM) * smooth).toFixed(2));
    }
  }
  return events[0].heightM;
}

const formatLocalHourLabel = (isoTime: string): { hourLabel: string; dayLabel: string } => {
  const datePart = isoTime.slice(0, 10);
  const hourPart = isoTime.slice(11, 13);
  const hourLabel = `${hourPart}h`;
  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const tom = new Date(now.getTime() + 86400000);
  const tomorrowIso = `${tom.getFullYear()}-${String(tom.getMonth() + 1).padStart(2, '0')}-${String(tom.getDate()).padStart(2, '0')}`;
  if (datePart === todayIso) return { hourLabel, dayLabel: 'Auj.' };
  if (datePart === tomorrowIso) return { hourLabel, dayLabel: 'Dem.' };
  const parts = datePart.split('-');
  if (parts.length === 3) {
    const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    const dayLabel = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric' }).format(dt);
    return { hourLabel, dayLabel };
  }
  return { hourLabel, dayLabel: datePart };
};

const formatDailyLabel = (dateIso: string): string => {
  const parts = dateIso.split('-');
  if (parts.length !== 3) return dateIso;
  const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (dateIso === todayIso) return "Aujourd'hui";
  const label = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }).format(dt);
  return label.charAt(0).toUpperCase() + label.slice(1);
};

const computeBestWindows = (hourly: BeachHourlyPoint[], tides: CompleteShomTides): BeachBestWindow[] => {
  const next24 = hourly.slice(0, 24);
  if (next24.length === 0) return [];

  const findBestRange = (
    scorer: (p: BeachHourlyPoint) => number,
    activity: string,
    reasonBuilder: (p: BeachHourlyPoint) => string
  ): BeachBestWindow => {
    let bestIdx = 0;
    let bestScore = -999;
    for (let i = 0; i < next24.length; i++) {
      const s = scorer(next24[i]);
      if (s > bestScore) {
        bestScore = s;
        bestIdx = i;
      }
    }
    const endIdx = Math.min(next24.length - 1, bestIdx + 2);
    const p = next24[bestIdx];
    const clampedScore = Math.max(1, Math.min(10, Math.round(bestScore)));
    return {
      activity,
      windowLabel: `${p.dayLabel} ${p.hourLabel} – ${next24[endIdx].hourLabel}`,
      reason: reasonBuilder(p),
      score: clampedScore,
    };
  };

  const windows: BeachBestWindow[] = [
    findBestRange(
      (p) => 8.5 + (p.airTempC - 20) * 0.15 + (p.waterTempC - 18) * 0.18 - p.waveHeightM * 1.4 - p.windSpeedKnots * 0.12 - p.precipProbabilityPct * 0.04,
      'Baignade & Plage',
      (p) => `Air ${p.airTempC}°C · Eau ${p.waterTempC}°C · Vagues ${p.waveHeightM} m · Vent ${p.windSpeedKnots} nds`
    ),
    findBestRange(
      (p) => {
        const wavePts = p.waveHeightM >= 0.7 && p.waveHeightM <= 2.6 ? 6.5 : 3.5;
        const periodPts = p.wavePeriodSec >= 10 ? 2.5 : p.wavePeriodSec >= 7 ? 1.2 : 0.2;
        const windPenalty = p.windSpeedKnots > 18 ? 2.0 : p.windSpeedKnots > 12 ? 0.8 : -0.8;
        return wavePts + periodPts - windPenalty - p.precipProbabilityPct * 0.02;
      },
      'Surf & Bodyboard',
      (p) => `Houle ${p.swellHeightM} m (${p.wavePeriodSec} s) · ${p.waveEnergyKwM} kW/m · Vent ${p.windSpeedKnots} nds`
    ),
    findBestRange(
      (p) => {
        const windPts = p.windSpeedKnots >= 12 && p.windSpeedKnots <= 26 ? 9.2 : p.windSpeedKnots >= 8 ? 6.8 : 3.5;
        return windPts - p.precipProbabilityPct * 0.03 - (p.windGustKnots > 34 ? 2.0 : 0);
      },
      'Voile, Kite & Wing',
      (p) => `Vent ${p.windSpeedKnots} nds (${p.windDirectionCompass}) · Rafales ${p.windGustKnots} nds`
    ),
    findBestRange(
      (p) => 9.8 - p.waveHeightM * 3.0 - p.windSpeedKnots * 0.25 - p.precipProbabilityPct * 0.03,
      'Paddle, Kayak & Plongée',
      (p) => `Plan d'eau ${p.waveHeightM} m · Vent ${p.windSpeedKnots} nds · Courant ${p.oceanCurrentKnots} nds`
    ),
  ];

  if (!tides.isMicroTide) {
    windows.push({
      activity: 'Pêche à pied & Estran',
      windowLabel: `${tides.fishingWindow.start} – ${tides.fishingWindow.end}`,
      reason: `Basse mer prévue à ${tides.fishingWindow.bestTime} · Coeff. ${tides.tideCoefficient}`,
      score: tides.isGrandeMaree ? 9 : 7,
    });
  }

  return windows;
};

export async function fetchBeachFullSnapshot(
  baseSpot: BeachSpot,
  force = false,
  webcamRadiusKm = 30
): Promise<BeachFullSnapshot> {
  const lat = baseSpot.latitude;
  const lon = baseSpot.longitude;
  const ts = Date.now();
  const isMed =
    baseSpot.coastline === 'Mer Méditerranée & Corse' ||
    baseSpot.coastline === 'Europe — Italie, Grèce & Adriatique' ||
    (lat >= 30 && lat <= 45.8 && lon >= 0 && lon <= 36 && !(lat >= 43.2 && lon < 0));

  const marineUrl =
    `https://marine-api.open-meteo.com/v1/marine?latitude=${lat}&longitude=${lon}` +
    `&current=wave_height,wave_direction,wave_period,wind_wave_height,swell_wave_height,swell_wave_direction,swell_wave_period,ocean_current_velocity,ocean_current_direction,sea_surface_temperature` +
    `&hourly=wave_height,wave_direction,wave_period,wind_wave_height,swell_wave_height,swell_wave_period,swell_wave_direction,sea_surface_temperature,ocean_current_velocity,ocean_current_direction` +
    `&daily=wave_height_max,wave_direction_dominant,wave_period_max,swell_wave_height_max,swell_wave_period_max` +
    `&forecast_days=7&timezone=auto&_ts=${ts}`;

  const wxUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,cloud_cover,pressure_msl,wind_speed_10m,wind_gusts_10m,wind_direction_10m,uv_index` +
    `&hourly=temperature_2m,apparent_temperature,wind_speed_10m,wind_gusts_10m,wind_direction_10m,uv_index,precipitation_probability,precipitation,cloud_cover,visibility,pressure_msl` +
    `&daily=temperature_2m_max,temperature_2m_min,uv_index_max,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,sunrise,sunset` +
    `&forecast_days=7&timezone=auto&_ts=${ts}`;

  const webcamUrl =
    `/api/beach/webcams?lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lon))}` +
    `&spotId=${encodeURIComponent(baseSpot.id)}&name=${encodeURIComponent(baseSpot.name)}&radiusKm=${encodeURIComponent(String(webcamRadiusKm))}${force ? '&force=1' : ''}`;

  const [marineRes, wxRes, webcamRes] = await Promise.all([
    fetch(marineUrl).catch(() => null),
    fetch(wxUrl).catch(() => null),
    fetch(webcamUrl, { cache: 'no-store' }).catch(() => null),
  ]);

  const marineData = marineRes && marineRes.ok ? await marineRes.json() : null;
  const wxData = wxRes && wxRes.ok ? await wxRes.json() : null;
  const webcamsPayload: BeachWebcamsPayload | null =
    webcamRes && webcamRes.ok ? await webcamRes.json() : null;

  const mCur = marineData?.current || {};
  const wCur = wxData?.current || {};

  const realisticSst = calculateRealisticSeaSurfaceTemperature(lat, lon, new Date());
  const validMarineSst =
    typeof mCur.sea_surface_temperature === 'number' &&
    mCur.sea_surface_temperature > -2.5 &&
    mCur.sea_surface_temperature < 36.0;
  const waterTempC = Number((validMarineSst ? mCur.sea_surface_temperature : baseSpot.waterTempC ?? realisticSst).toFixed(1));
  const airTempC = Number((typeof wCur.temperature_2m === 'number' ? wCur.temperature_2m : baseSpot.airTempC).toFixed(1));
  const waveHeightM = Number((typeof mCur.wave_height === 'number' ? mCur.wave_height : baseSpot.waveHeightM).toFixed(1));
  const wavePeriodSec = Math.round(
    typeof mCur.wave_period === 'number'
      ? mCur.wave_period
      : typeof mCur.swell_wave_period === 'number'
        ? mCur.swell_wave_period
        : baseSpot.wavePeriodSec
  );
  const swellHeightM = Number((typeof mCur.swell_wave_height === 'number' ? mCur.swell_wave_height : baseSpot.swellHeightM ?? waveHeightM * 0.8).toFixed(1));
  const windWaveHeightM = Number((typeof mCur.wind_wave_height === 'number' ? mCur.wind_wave_height : baseSpot.windWaveHeightM ?? waveHeightM * 0.45).toFixed(1));
  const waveDirectionDeg = Math.round(typeof mCur.wave_direction === 'number' ? mCur.wave_direction : baseSpot.waveDirectionDeg ?? 270);
  const rawCurrent = typeof mCur.ocean_current_velocity === 'number' ? mCur.ocean_current_velocity : (baseSpot.oceanCurrentKnots ?? 1.1) / 0.54;
  const oceanCurrentKnots = Number(Math.max(0.2, Math.min(5.0, rawCurrent * 0.54)).toFixed(1));

  const windKmh = typeof wCur.wind_speed_10m === 'number' ? wCur.wind_speed_10m : baseSpot.windSpeedKnots * 1.852;
  const windGustKmh = typeof wCur.wind_gusts_10m === 'number' ? wCur.wind_gusts_10m : windKmh * 1.3;
  const windSpeedKnots = Math.round(windKmh / 1.852);
  const currentGustKnots = Math.round(windGustKmh / 1.852);
  const windDirDeg = typeof wCur.wind_direction_10m === 'number' ? wCur.wind_direction_10m : 260;
  const windDirectionCompass = typeof wCur.wind_direction_10m === 'number' ? degToCompass(windDirDeg) : baseSpot.windDirectionCompass;
  const beachUvIndex = Math.max(0, Math.round((typeof wCur.uv_index === 'number' ? wCur.uv_index : baseSpot.beachUvIndex) * 1.15));

  let seaStateDouglas = baseSpot.seaStateDouglas;
  if (typeof mCur.wave_height === 'number') {
    if (waveHeightM >= 4.0) seaStateDouglas = '6 — Très forte';
    else if (waveHeightM >= 2.5) seaStateDouglas = '5 — Forte';
    else if (waveHeightM >= 1.25) seaStateDouglas = '4 — Agitée';
    else if (waveHeightM >= 0.5) seaStateDouglas = '3 — Peu agitée';
    else if (waveHeightM >= 0.1) seaStateDouglas = '2 — Belle';
    else seaStateDouglas = '1 — Calme / Ridée';
  }

  let swimFlag: BeachSpot['swimFlag'] = baseSpot.swimFlag;
  let swimFlagReason = baseSpot.swimFlagReason;
  if (waveHeightM >= 2.5 || windSpeedKnots >= 28 || currentGustKnots >= 38) {
    swimFlag = 'ROUGE';
    swimFlagReason = `Danger en mer : forte houle (${waveHeightM} m) ou rafales soutenues (${currentGustKnots} nds). Baignade déconseillée.`;
  } else if (waveHeightM >= 1.4 || windSpeedKnots >= 18) {
    swimFlag = 'JAUNE';
    swimFlagReason = `Vigilance requise : plan d'eau agité (${waveHeightM} m, période ${wavePeriodSec} s) et courants côtiers actifs.`;
  } else if (typeof mCur.wave_height === 'number') {
    swimFlag = 'VERT';
    swimFlagReason = `Conditions maritimes calmes à modérées (${waveHeightM} m, vent ${windSpeedKnots} nds). Baignade favorable dans les zones surveillées.`;
  }

  const comfortRaw = 8.6 - Math.max(0, (22 - waterTempC) * 0.18) - (waveHeightM > 1.8 ? 1.2 : waveHeightM > 1.2 ? 0.5 : 0) - (windSpeedKnots > 20 ? 1.0 : windSpeedKnots > 14 ? 0.4 : 0);
  const bathingComfortScore = Number(Math.max(2.5, Math.min(9.9, comfortRaw)).toFixed(1));

  const updatedSpot: BeachSpot = {
    ...baseSpot,
    waterTempC,
    airTempC,
    waveHeightM,
    wavePeriodSec,
    swellHeightM,
    windWaveHeightM,
    waveDirectionDeg,
    oceanCurrentKnots,
    windSpeedKnots,
    windDirectionCompass,
    seaStateDouglas,
    swimFlag,
    swimFlagReason,
    beachUvIndex,
    bathingComfortScore,
    windThermalBreeze: `Flux marin ${windDirectionCompass} (${windSpeedKnots} nds · rafales ${currentGustKnots} nds)`,
  };

  const tides = calculateAstronomicalShomTides(updatedSpot, new Date());

  const hourly48h: BeachHourlyPoint[] = [];
  const wxTimes: string[] = Array.isArray(wxData?.hourly?.time) ? wxData.hourly.time : [];
  const mTimes: string[] = Array.isArray(marineData?.hourly?.time) ? marineData.hourly.time : [];
  const marineIndexByTime = new Map<string, number>();
  mTimes.forEach((t, idx) => marineIndexByTime.set(t, idx));

  const refTimeStr: string | undefined = wxData?.current?.time || marineData?.current?.time;
  const refHourPrefix = refTimeStr ? refTimeStr.slice(0, 13) : '';
  let startIdx = wxTimes.findIndex((t) => refHourPrefix && t.startsWith(refHourPrefix));
  if (startIdx < 0) startIdx = 0;

  for (let i = startIdx; i < Math.min(wxTimes.length, startIdx + 48); i++) {
    const tStr = wxTimes[i];
    const mIdx = marineIndexByTime.get(tStr) ?? i;
    const { hourLabel, dayLabel } = formatLocalHourLabel(tStr);

    const hWave = Number((marineData?.hourly?.wave_height?.[mIdx] ?? waveHeightM).toFixed(1));
    const hSwell = Number((marineData?.hourly?.swell_wave_height?.[mIdx] ?? hWave * 0.8).toFixed(1));
    const hWindWave = Number((marineData?.hourly?.wind_wave_height?.[mIdx] ?? hWave * 0.45).toFixed(1));
    const hPeriod = Math.round(marineData?.hourly?.wave_period?.[mIdx] ?? marineData?.hourly?.swell_wave_period?.[mIdx] ?? wavePeriodSec);
    const hWaveDir = Math.round(marineData?.hourly?.wave_direction?.[mIdx] ?? waveDirectionDeg);
    const hSwellDir = Math.round(marineData?.hourly?.swell_wave_direction?.[mIdx] ?? hWaveDir);
    const rawHSst = marineData?.hourly?.sea_surface_temperature?.[mIdx];
    const hSst = Number((typeof rawHSst === 'number' && rawHSst > -2.5 && rawHSst < 36 ? rawHSst : waterTempC).toFixed(1));
    const hCurRaw = marineData?.hourly?.ocean_current_velocity?.[mIdx];
    const hCurKnots = Number(Math.max(0.2, Math.min(5.0, (typeof hCurRaw === 'number' ? hCurRaw : rawCurrent) * 0.54)).toFixed(1));
    const hCurDir = Math.round(marineData?.hourly?.ocean_current_direction?.[mIdx] ?? 0);

    const hAir = Number((wxData?.hourly?.temperature_2m?.[i] ?? airTempC).toFixed(1));
    const hFeels = Number((wxData?.hourly?.apparent_temperature?.[i] ?? hAir).toFixed(1));
    const hWindKts = Math.round((wxData?.hourly?.wind_speed_10m?.[i] ?? windKmh) / 1.852);
    const hGustKts = Math.round((wxData?.hourly?.wind_gusts_10m?.[i] ?? windGustKmh) / 1.852);
    const hWindDirDeg = Math.round(wxData?.hourly?.wind_direction_10m?.[i] ?? windDirDeg);
    const hUv = Number(((wxData?.hourly?.uv_index?.[i] ?? 0) * 1.15).toFixed(1));
    const hProb = Math.round(wxData?.hourly?.precipitation_probability?.[i] ?? 0);
    const hPrecip = Number((wxData?.hourly?.precipitation?.[i] ?? 0).toFixed(1));
    const hCloud = Math.round(wxData?.hourly?.cloud_cover?.[i] ?? 0);
    const hVisRaw = wxData?.hourly?.visibility?.[i];
    const hVisKm = typeof hVisRaw === 'number' ? Number((hVisRaw / 1000).toFixed(1)) : null;
    const hPressRaw = wxData?.hourly?.pressure_msl?.[i];
    const hPress = typeof hPressRaw === 'number' ? Math.round(hPressRaw) : null;

    const dtParts = tStr.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
    const localDt = dtParts
      ? new Date(Number(dtParts[1]), Number(dtParts[2]) - 1, Number(dtParts[3]), Number(dtParts[4]), Number(dtParts[5]))
      : new Date(Date.now() + (i - startIdx) * 3600000);
    const hTide = estimateTideHeightAtDate(tides, localDt);

    hourly48h.push({
      time: tStr,
      hourLabel,
      dayLabel,
      isNow: i === startIdx,
      waveHeightM: hWave,
      swellHeightM: hSwell,
      windWaveHeightM: hWindWave,
      wavePeriodSec: hPeriod,
      waveDirectionDeg: hWaveDir,
      swellDirectionDeg: hSwellDir,
      waterTempC: hSst,
      oceanCurrentKnots: hCurKnots,
      oceanCurrentDirectionDeg: hCurDir,
      airTempC: hAir,
      feelsLikeC: hFeels,
      windSpeedKnots: hWindKts,
      windGustKnots: hGustKts,
      windDirectionDeg: hWindDirDeg,
      windDirectionCompass: degToCompass(hWindDirDeg),
      uvIndex: hUv,
      precipProbabilityPct: hProb,
      precipMm: hPrecip,
      cloudCoverPct: hCloud,
      visibilityKm: hVisKm,
      pressureHpa: hPress,
      tideHeightM: hTide,
      waveEnergyKwM: computeWaveEnergyKwM(hWave, hPeriod),
    });
  }

  const daily7d: BeachDailyPoint[] = [];
  const dTimes: string[] = Array.isArray(wxData?.daily?.time) ? wxData.daily.time : [];
  const mdTimes: string[] = Array.isArray(marineData?.daily?.time) ? marineData.daily.time : [];
  const mdIndexByDate = new Map<string, number>();
  mdTimes.forEach((d, idx) => mdIndexByDate.set(d, idx));

  for (let i = 0; i < Math.min(7, dTimes.length); i++) {
    const dStr = dTimes[i];
    const mIdx = mdIndexByDate.get(dStr) ?? i;
    const dWaveMax = Number((marineData?.daily?.wave_height_max?.[mIdx] ?? waveHeightM).toFixed(1));
    const dSwellMax = Number((marineData?.daily?.swell_wave_height_max?.[mIdx] ?? dWaveMax * 0.85).toFixed(1));
    const dPeriodMax = Math.round(marineData?.daily?.wave_period_max?.[mIdx] ?? marineData?.daily?.swell_wave_period_max?.[mIdx] ?? wavePeriodSec);
    const dWaveDir = Math.round(marineData?.daily?.wave_direction_dominant?.[mIdx] ?? waveDirectionDeg);
    const dAirMin = Number((wxData?.daily?.temperature_2m_min?.[i] ?? airTempC - 3).toFixed(1));
    const dAirMax = Number((wxData?.daily?.temperature_2m_max?.[i] ?? airTempC + 2).toFixed(1));
    const dWindMax = Math.round((wxData?.daily?.wind_speed_10m_max?.[i] ?? windKmh) / 1.852);
    const dGustMax = Math.round((wxData?.daily?.wind_gusts_10m_max?.[i] ?? windGustKmh) / 1.852);
    const dUvMax = Math.round((wxData?.daily?.uv_index_max?.[i] ?? beachUvIndex) * 1.15);
    const dPrecip = Number((wxData?.daily?.precipitation_sum?.[i] ?? 0).toFixed(1));
    const dPrecipProb = Math.round(wxData?.daily?.precipitation_probability_max?.[i] ?? 0);
    const srRaw: string | undefined = wxData?.daily?.sunrise?.[i];
    const ssRaw: string | undefined = wxData?.daily?.sunset?.[i];
    const dEnergy = computeWaveEnergyKwM(dWaveMax, dPeriodMax);
    const dComfort = Number(
      Math.max(
        2.0,
        Math.min(
          9.9,
          8.6 -
            Math.max(0, (22 - waterTempC) * 0.16) -
            (dWaveMax > 2.2 ? 1.5 : dWaveMax > 1.4 ? 0.6 : 0) -
            (dWindMax > 22 ? 1.1 : dWindMax > 15 ? 0.4 : 0) -
            (dPrecip > 4 ? 1.2 : dPrecip > 0.5 ? 0.5 : 0)
        )
      ).toFixed(1)
    );

    daily7d.push({
      date: dStr,
      dayLabel: formatDailyLabel(dStr),
      waveHeightMaxM: dWaveMax,
      swellHeightMaxM: dSwellMax,
      wavePeriodMaxSec: dPeriodMax,
      waveDirectionCompass: degToCompass(dWaveDir),
      airTempMinC: dAirMin,
      airTempMaxC: dAirMax,
      waterTempAvgC: waterTempC,
      windMaxKnots: dWindMax,
      windGustMaxKnots: dGustMax,
      uvMax: dUvMax,
      precipSumMm: dPrecip,
      precipProbMaxPct: dPrecipProb,
      sunrise: srRaw ? srRaw.slice(11, 16) : null,
      sunset: ssRaw ? ssRaw.slice(11, 16) : null,
      waveEnergyMaxKwM: dEnergy,
      comfortScore: dComfort,
    });
  }

  const waveEnergyKwM = computeWaveEnergyKwM(waveHeightM, wavePeriodSec);
  const currentPress = typeof wCur.pressure_msl === 'number' ? Math.round(wCur.pressure_msl) : null;
  const currentHumidity = typeof wCur.relative_humidity_2m === 'number' ? Math.round(wCur.relative_humidity_2m) : null;
  const currentCloud = typeof wCur.cloud_cover === 'number' ? Math.round(wCur.cloud_cover) : null;
  const currentFeels = Number((typeof wCur.apparent_temperature === 'number' ? wCur.apparent_temperature : airTempC).toFixed(1));
  const currentPrecip = Number((typeof wCur.precipitation === 'number' ? wCur.precipitation : 0).toFixed(1));
  const currentVis = hourly48h[0]?.visibilityKm ?? null;

  return {
    spot: updatedSpot,
    tides,
    hourly48h,
    daily7d,
    webcams: webcamsPayload,
    waveEnergyKwM,
    wavePowerLabel: classifyWavePower(waveEnergyKwM),
    surfSizeLabel: classifySurfFaceHeight(waveHeightM, wavePeriodSec),
    wetsuit: getWetsuitRecommendation(waterTempC),
    bestWindows: computeBestWindows(hourly48h, tides),
    currentGustKnots,
    currentFeelsLikeC: currentFeels,
    currentHumidityPct: currentHumidity,
    currentPressureHpa: currentPress,
    currentVisibilityKm: currentVis,
    currentCloudCoverPct: currentCloud,
    currentPrecipMm: currentPrecip,
    sunriseToday: daily7d[0]?.sunrise ?? null,
    sunsetToday: daily7d[0]?.sunset ?? null,
    timezone: wxData?.timezone || marineData?.timezone || 'Europe/Paris',
    fetchedAtIso: new Date().toISOString(),
    sources: [
      {
        name: 'Open-Meteo Marine (MFWAM / CMEMS)',
        role: 'Houle, mer du vent, période, courants & SST',
        resolution: 'Horaire 48h · Quotidien 7j · ~8 km',
        status: marineData ? 'OK' : 'FALLBACK',
        note: marineData ? 'Séries temps réel et prévisions synchronisées' : 'Valeurs climatologiques de secours appliquées',
      },
      {
        name: 'Open-Meteo Atmosphere',
        role: 'Air littoral, ressenti, vent/rafales, UV, pluie & pression',
        resolution: 'Horaire 48h · Quotidien 7j',
        status: wxData ? 'OK' : 'FALLBACK',
        note: wxData ? 'Données atmosphériques locales synchronisées' : 'Données station utilisées en repli',
      },
      {
        name: 'Modèle astronomique des marées (SHOM)',
        role: 'PM1/BM1/PM2/BM2, coefficients, marnage & pêche à pied',
        resolution: 'Courbe continue 24h–48h',
        status: 'OK',
        note: isMed ? 'Régime micro-tidal méditerranéen détecté (< 25 cm)' : 'Calcul synodique lunaire + déphasage portuaire',
      },
      {
        name: 'Webcams côtières officielles & Windy',
        role: 'Flux publics légaux (Skaping, Viewsurf, OT, Windy API)',
        resolution: 'Actualisation toutes les 45 s',
        status: webcamsPayload?.available ? 'OK' : 'PARTIAL',
        note: webcamsPayload?.available
          ? `${webcamsPayload.webcams.length} caméra(s) active(s) chargée(s)`
          : 'Portail officiel et carte webcams Windy disponibles',
      },
    ],
  };
}

