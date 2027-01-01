import { Express } from 'express';

export interface ZoneWeeklySnapshot {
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

export interface FourWeekZoneBulletinPayload {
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

interface ZoneSpec {
  code: string;
  name: string;
  hubCity: string;
  group: 'FRANCE_REGION' | 'COUNTRY';
  continentOrArea: string;
  flag?: string;
  lat: number;
  lon: number;
  /** 12 monthly normal daily mean temps (°C), Jan..Dec */
  monthlyTempC: number[];
  /** 12 monthly normal rain (mm), Jan..Dec */
  monthlyRainMm: number[];
}

const FRENCH_REGIONS: ZoneSpec[] = [
  { code: 'HDF', name: 'Hauts-de-France', hubCity: 'Lille', group: 'FRANCE_REGION', continentOrArea: 'Nord', lat: 50.63, lon: 3.06, monthlyTempC: [3.6, 4.1, 7.1, 10.0, 13.7, 16.5, 18.8, 18.7, 15.6, 11.7, 7.3, 4.3], monthlyRainMm: [60, 48, 52, 48, 61, 64, 68, 66, 59, 69, 68, 72] },
  { code: 'IDF', name: 'Île-de-France', hubCity: 'Paris', group: 'FRANCE_REGION', continentOrArea: 'Nord', lat: 48.85, lon: 2.35, monthlyTempC: [4.9, 5.6, 8.8, 11.9, 15.7, 18.8, 21.0, 20.8, 17.4, 13.1, 8.4, 5.5], monthlyRainMm: [50, 41, 47, 50, 62, 53, 60, 56, 46, 55, 52, 58] },
  { code: 'GES', name: 'Grand Est', hubCity: 'Strasbourg', group: 'FRANCE_REGION', continentOrArea: 'Est', lat: 48.57, lon: 7.75, monthlyTempC: [2.2, 3.2, 7.0, 10.9, 15.1, 18.5, 20.4, 19.9, 16.0, 11.2, 6.1, 3.1], monthlyRainMm: [36, 33, 39, 44, 71, 72, 73, 66, 57, 54, 48, 49] },
  { code: 'NOR', name: 'Normandie', hubCity: 'Rouen', group: 'FRANCE_REGION', continentOrArea: 'Ouest', lat: 49.44, lon: 1.09, monthlyTempC: [4.5, 4.9, 7.5, 10.1, 13.4, 16.2, 18.4, 18.4, 15.7, 12.1, 7.9, 5.1], monthlyRainMm: [76, 61, 61, 56, 64, 58, 63, 64, 65, 81, 83, 89] },
  { code: 'BRE', name: 'Bretagne', hubCity: 'Rennes', group: 'FRANCE_REGION', continentOrArea: 'Ouest', lat: 48.11, lon: -1.68, monthlyTempC: [5.8, 6.1, 8.4, 10.5, 13.7, 16.8, 18.8, 18.9, 16.3, 12.8, 8.8, 6.3], monthlyRainMm: [68, 52, 49, 50, 56, 46, 46, 47, 52, 70, 69, 76] },
  { code: 'PDL', name: 'Pays de la Loire', hubCity: 'Nantes', group: 'FRANCE_REGION', continentOrArea: 'Ouest', lat: 47.22, lon: -1.55, monthlyTempC: [6.0, 6.5, 9.2, 11.7, 15.1, 18.2, 20.1, 20.0, 17.2, 13.4, 9.2, 6.5], monthlyRainMm: [87, 67, 62, 58, 62, 47, 46, 45, 62, 86, 87, 94] },
  { code: 'CVL', name: 'Centre-Val de Loire', hubCity: 'Orléans', group: 'FRANCE_REGION', continentOrArea: 'Centre', lat: 47.90, lon: 1.90, monthlyTempC: [4.2, 4.9, 8.1, 11.0, 14.7, 18.0, 20.2, 20.0, 16.5, 12.4, 7.6, 4.7], monthlyRainMm: [55, 45, 46, 51, 61, 47, 52, 48, 49, 60, 59, 62] },
  { code: 'BFC', name: 'Bourgogne-Franche-Comté', hubCity: 'Dijon', group: 'FRANCE_REGION', continentOrArea: 'Est', lat: 47.32, lon: 5.04, monthlyTempC: [2.3, 3.6, 7.6, 11.1, 15.0, 18.6, 20.7, 20.2, 16.3, 11.5, 6.2, 3.1], monthlyRainMm: [57, 48, 50, 57, 74, 67, 64, 62, 61, 69, 69, 67] },
  { code: 'ARA', name: 'Auvergne-Rhône-Alpes', hubCity: 'Lyon', group: 'FRANCE_REGION', continentOrArea: 'Sud-Est / Massifs', lat: 45.76, lon: 4.83, monthlyTempC: [3.8, 5.1, 9.0, 12.3, 16.3, 20.1, 22.3, 21.9, 17.8, 13.1, 7.7, 4.4], monthlyRainMm: [47, 41, 46, 61, 83, 73, 62, 65, 76, 86, 76, 54] },
  { code: 'NAQ', name: 'Nouvelle-Aquitaine', hubCity: 'Bordeaux', group: 'FRANCE_REGION', continentOrArea: 'Sud-Ouest', lat: 44.84, lon: -0.58, monthlyTempC: [6.6, 7.4, 10.3, 12.9, 16.5, 19.8, 21.7, 21.8, 18.7, 14.8, 9.9, 7.1], monthlyRainMm: [87, 69, 64, 73, 74, 64, 51, 58, 72, 92, 107, 102] },
  { code: 'OCC', name: 'Occitanie', hubCity: 'Toulouse', group: 'FRANCE_REGION', continentOrArea: 'Sud', lat: 43.60, lon: 1.44, monthlyTempC: [6.1, 6.9, 10.0, 12.6, 16.4, 20.2, 22.5, 22.5, 19.1, 14.8, 9.5, 6.6], monthlyRainMm: [52, 41, 46, 65, 73, 60, 39, 46, 48, 54, 53, 53] },
  { code: 'PAC', name: "Provence-Alpes-Côte d'Azur", hubCity: 'Marseille', group: 'FRANCE_REGION', continentOrArea: 'Méditerranée', lat: 43.30, lon: 5.37, monthlyTempC: [7.6, 8.3, 11.4, 14.2, 18.3, 22.4, 25.0, 24.7, 20.7, 16.4, 11.4, 8.3], monthlyRainMm: [49, 32, 33, 51, 40, 25, 11, 25, 62, 82, 74, 52] },
  { code: 'COR', name: 'Corse', hubCity: 'Ajaccio', group: 'FRANCE_REGION', continentOrArea: 'Méditerranée', lat: 41.92, lon: 8.74, monthlyTempC: [9.0, 9.2, 11.2, 13.7, 17.5, 21.3, 24.1, 24.4, 21.2, 17.4, 13.1, 10.0], monthlyRainMm: [57, 54, 49, 51, 41, 22, 11, 18, 49, 85, 96, 73] },
];

const INTERNATIONAL_COUNTRIES: ZoneSpec[] = [
  // Europe (18)
  { code: 'ES', name: 'Espagne', hubCity: 'Madrid', group: 'COUNTRY', continentOrArea: 'Europe du Sud', flag: '🇪🇸', lat: 40.42, lon: -3.70, monthlyTempC: [6.3, 7.9, 11.2, 13.5, 17.6, 22.8, 26.2, 25.6, 21.1, 15.6, 10.1, 6.8], monthlyRainMm: [33, 35, 25, 45, 51, 21, 12, 10, 22, 60, 58, 51] },
  { code: 'PT', name: 'Portugal', hubCity: 'Lisbonne', group: 'COUNTRY', continentOrArea: 'Europe du Sud', flag: '🇵🇹', lat: 38.72, lon: -9.14, monthlyTempC: [11.6, 12.4, 14.3, 15.8, 18.1, 21.0, 23.0, 23.3, 21.7, 18.6, 14.9, 12.3], monthlyRainMm: [99, 84, 53, 68, 53, 16, 4, 6, 33, 101, 127, 126] },
  { code: 'IT', name: 'Italie', hubCity: 'Rome', group: 'COUNTRY', continentOrArea: 'Europe du Sud', flag: '🇮🇹', lat: 41.90, lon: 12.50, monthlyTempC: [7.8, 8.5, 11.3, 14.3, 18.6, 22.8, 25.6, 25.5, 21.5, 17.1, 12.3, 8.7], monthlyRainMm: [67, 73, 58, 66, 48, 28, 17, 22, 70, 109, 116, 94] },
  { code: 'GR', name: 'Grèce', hubCity: 'Athènes', group: 'COUNTRY', continentOrArea: 'Europe du Sud', flag: '🇬🇷', lat: 37.98, lon: 23.73, monthlyTempC: [9.8, 10.3, 12.5, 16.0, 20.8, 25.6, 28.5, 28.4, 24.4, 19.3, 14.9, 11.3], monthlyRainMm: [57, 47, 41, 31, 23, 11, 6, 6, 18, 48, 58, 71] },
  { code: 'HR', name: 'Croatie', hubCity: 'Zagreb', group: 'COUNTRY', continentOrArea: 'Europe du Sud', flag: '🇭🇷', lat: 45.81, lon: 15.98, monthlyTempC: [1.0, 2.7, 7.1, 11.8, 16.5, 20.2, 22.0, 21.4, 16.5, 11.5, 6.2, 2.0], monthlyRainMm: [43, 42, 53, 62, 75, 86, 80, 78, 89, 80, 82, 59] },
  { code: 'DE', name: 'Allemagne', hubCity: 'Berlin', group: 'COUNTRY', continentOrArea: 'Europe Centrale', flag: '🇩🇪', lat: 52.52, lon: 13.40, monthlyTempC: [0.8, 1.8, 5.1, 10.0, 14.7, 18.0, 20.1, 19.6, 15.2, 10.1, 5.2, 2.0], monthlyRainMm: [44, 34, 39, 36, 51, 61, 69, 58, 45, 41, 44, 52] },
  { code: 'CH', name: 'Suisse', hubCity: 'Genève', group: 'COUNTRY', continentOrArea: 'Europe Centrale', flag: '🇨🇭', lat: 46.20, lon: 6.14, monthlyTempC: [1.8, 2.8, 6.6, 10.4, 14.6, 18.4, 20.6, 20.0, 15.8, 11.1, 5.9, 2.6], monthlyRainMm: [73, 66, 65, 67, 86, 86, 79, 81, 91, 97, 89, 89] },
  { code: 'AT', name: 'Autriche', hubCity: 'Vienne', group: 'COUNTRY', continentOrArea: 'Europe Centrale', flag: '🇦🇹', lat: 48.21, lon: 16.37, monthlyTempC: [0.5, 2.0, 5.9, 11.2, 15.8, 19.4, 21.4, 21.0, 16.2, 10.7, 5.5, 1.5], monthlyRainMm: [39, 39, 46, 45, 68, 70, 72, 68, 61, 41, 49, 46] },
  { code: 'CZ', name: 'Tchéquie', hubCity: 'Prague', group: 'COUNTRY', continentOrArea: 'Europe Centrale', flag: '🇨🇿', lat: 50.08, lon: 14.44, monthlyTempC: [-0.8, 0.4, 4.1, 9.2, 13.8, 17.3, 19.3, 18.9, 14.3, 9.0, 3.8, 0.3], monthlyRainMm: [24, 23, 28, 34, 62, 68, 73, 67, 44, 31, 31, 28] },
  { code: 'PL', name: 'Pologne', hubCity: 'Varsovie', group: 'COUNTRY', continentOrArea: 'Europe Centrale', flag: '🇵🇱', lat: 52.23, lon: 21.01, monthlyTempC: [-1.5, -0.4, 3.4, 9.1, 14.5, 17.9, 20.0, 19.3, 14.2, 8.8, 3.7, -0.1], monthlyRainMm: [27, 26, 31, 34, 54, 66, 75, 63, 47, 36, 35, 34] },
  { code: 'RO', name: 'Roumanie', hubCity: 'Bucarest', group: 'COUNTRY', continentOrArea: 'Europe de l’Est', flag: '🇷🇴', lat: 44.43, lon: 26.10, monthlyTempC: [-1.1, 1.3, 6.2, 12.1, 17.6, 21.6, 23.8, 23.4, 18.2, 11.7, 5.8, 0.8], monthlyRainMm: [39, 32, 41, 50, 66, 76, 65, 52, 47, 42, 45, 44] },
  { code: 'BE', name: 'Belgique', hubCity: 'Bruxelles', group: 'COUNTRY', continentOrArea: 'Europe de l’Ouest', flag: '🇧🇪', lat: 50.85, lon: 4.35, monthlyTempC: [3.7, 4.2, 7.1, 10.3, 13.9, 16.7, 18.7, 18.4, 15.3, 11.4, 7.2, 4.3], monthlyRainMm: [76, 63, 67, 51, 66, 72, 73, 79, 69, 75, 76, 81] },
  { code: 'NL', name: 'Pays-Bas', hubCity: 'Amsterdam', group: 'COUNTRY', continentOrArea: 'Europe de l’Ouest', flag: '🇳🇱', lat: 52.37, lon: 4.90, monthlyTempC: [3.6, 3.9, 6.4, 9.6, 13.1, 15.9, 18.0, 17.9, 15.1, 11.2, 7.3, 4.4], monthlyRainMm: [70, 56, 54, 42, 58, 66, 79, 86, 79, 85, 86, 81] },
  { code: 'GB', name: 'Royaume-Uni', hubCity: 'Londres', group: 'COUNTRY', continentOrArea: 'Europe du Nord', flag: '🇬🇧', lat: 51.51, lon: -0.13, monthlyTempC: [5.4, 5.7, 7.9, 10.5, 13.8, 16.9, 19.0, 18.7, 16.0, 12.3, 8.4, 5.9], monthlyRainMm: [55, 41, 40, 42, 49, 46, 45, 50, 49, 68, 59, 55] },
  { code: 'IE', name: 'Irlande', hubCity: 'Dublin', group: 'COUNTRY', continentOrArea: 'Europe du Nord', flag: '🇮🇪', lat: 53.35, lon: -6.26, monthlyTempC: [5.3, 5.5, 6.8, 8.7, 11.2, 13.9, 15.8, 15.5, 13.4, 10.5, 7.5, 5.8], monthlyRainMm: [69, 54, 54, 54, 59, 66, 59, 73, 62, 79, 73, 76] },
  { code: 'NO', name: 'Norvège', hubCity: 'Oslo', group: 'COUNTRY', continentOrArea: 'Europe du Nord', flag: '🇳🇴', lat: 59.91, lon: 10.75, monthlyTempC: [-2.8, -2.2, 1.3, 6.2, 11.8, 15.6, 17.8, 16.6, 12.2, 6.8, 1.9, -1.6], monthlyRainMm: [59, 44, 49, 46, 61, 83, 89, 103, 83, 93, 85, 64] },
  { code: 'SE', name: 'Suède', hubCity: 'Stockholm', group: 'COUNTRY', continentOrArea: 'Europe du Nord', flag: '🇸🇪', lat: 59.33, lon: 18.07, monthlyTempC: [-1.8, -1.8, 0.9, 5.7, 11.1, 15.5, 18.1, 17.1, 12.5, 7.3, 3.0, -0.3], monthlyRainMm: [39, 27, 26, 29, 34, 49, 62, 65, 52, 50, 51, 46] },
  { code: 'FI', name: 'Finlande', hubCity: 'Helsinki', group: 'COUNTRY', continentOrArea: 'Europe du Nord', flag: '🇫🇮', lat: 60.17, lon: 24.94, monthlyTempC: [-3.9, -4.5, -1.3, 4.1, 10.2, 14.8, 17.8, 16.4, 11.5, 6.3, 1.7, -1.7], monthlyRainMm: [52, 36, 38, 32, 37, 57, 63, 80, 56, 76, 70, 58] },
  { code: 'IS', name: 'Islande', hubCity: 'Reykjavik', group: 'COUNTRY', continentOrArea: 'Europe du Nord', flag: '🇮🇸', lat: 64.15, lon: -21.94, monthlyTempC: [0.3, 0.4, 1.1, 3.5, 6.8, 9.8, 11.4, 10.9, 8.2, 4.7, 1.9, 0.6], monthlyRainMm: [82, 86, 82, 58, 49, 44, 51, 64, 71, 86, 83, 94] },
  { code: 'DK', name: 'Danemark', hubCity: 'Copenhague', group: 'COUNTRY', continentOrArea: 'Europe du Nord', flag: '🇩🇰', lat: 55.68, lon: 12.57, monthlyTempC: [1.4, 1.5, 3.6, 7.8, 12.4, 15.8, 18.0, 17.7, 14.0, 9.6, 5.6, 2.7], monthlyRainMm: [52, 35, 39, 34, 46, 61, 64, 74, 59, 62, 55, 55] },

  // Amériques (10)
  { code: 'US', name: 'États-Unis (Est)', hubCity: 'New York', group: 'COUNTRY', continentOrArea: 'Amérique du Nord', flag: '🇺🇸', lat: 40.71, lon: -74.01, monthlyTempC: [0.6, 1.9, 5.9, 11.9, 17.4, 22.4, 25.3, 24.5, 20.7, 14.3, 8.7, 3.6], monthlyRainMm: [92, 81, 109, 104, 101, 115, 117, 115, 109, 111, 91, 111] },
  { code: 'USW', name: 'États-Unis (Ouest)', hubCity: 'Los Angeles', group: 'COUNTRY', continentOrArea: 'Amérique du Nord', flag: '🇺🇸', lat: 34.05, lon: -118.24, monthlyTempC: [14.4, 14.7, 15.7, 16.9, 18.5, 20.5, 22.7, 23.2, 22.3, 20.0, 16.9, 14.3], monthlyRainMm: [82, 92, 59, 18, 8, 2, 1, 1, 4, 16, 23, 56] },
  { code: 'CA', name: 'Canada', hubCity: 'Montréal', group: 'COUNTRY', continentOrArea: 'Amérique du Nord', flag: '🇨🇦', lat: 45.50, lon: -73.57, monthlyTempC: [-9.7, -7.7, -2.0, 6.4, 13.9, 18.9, 21.2, 20.1, 15.5, 8.5, 2.1, -5.4], monthlyRainMm: [77, 62, 69, 82, 81, 91, 96, 94, 83, 91, 96, 86] },
  { code: 'MX', name: 'Mexique', hubCity: 'Mexico', group: 'COUNTRY', continentOrArea: 'Amérique du Nord', flag: '🇲🇽', lat: 19.43, lon: -99.13, monthlyTempC: [13.5, 15.2, 17.5, 19.2, 19.5, 18.7, 17.7, 17.7, 17.3, 16.1, 14.7, 13.5], monthlyRainMm: [11, 7, 12, 27, 68, 152, 186, 174, 146, 61, 14, 7] },
  { code: 'CU', name: 'Cuba', hubCity: 'La Havane', group: 'COUNTRY', continentOrArea: 'Caraïbes', flag: '🇨🇺', lat: 23.11, lon: -82.37, monthlyTempC: [22.2, 22.7, 23.9, 25.4, 26.7, 27.6, 28.1, 28.1, 27.6, 26.4, 24.4, 22.9], monthlyRainMm: [65, 59, 46, 54, 98, 182, 106, 100, 144, 181, 88, 61] },
  { code: 'CO', name: 'Colombie', hubCity: 'Bogota', group: 'COUNTRY', continentOrArea: 'Amérique du Sud', flag: '🇨🇴', lat: 4.71, lon: -74.07, monthlyTempC: [13.9, 14.3, 14.6, 14.8, 14.7, 14.3, 13.9, 14.0, 14.1, 14.2, 14.2, 14.0], monthlyRainMm: [39, 51, 72, 107, 104, 65, 49, 49, 64, 114, 98, 52] },
  { code: 'BR', name: 'Brésil', hubCity: 'São Paulo', group: 'COUNTRY', continentOrArea: 'Amérique du Sud', flag: '🇧🇷', lat: -23.55, lon: -46.63, monthlyTempC: [23.1, 23.3, 22.6, 20.6, 17.9, 16.8, 16.4, 17.8, 19.0, 20.4, 21.4, 22.5], monthlyRainMm: [292, 257, 229, 87, 66, 59, 48, 32, 83, 127, 143, 231] },
  { code: 'AR', name: 'Argentine', hubCity: 'Buenos Aires', group: 'COUNTRY', continentOrArea: 'Amérique du Sud', flag: '🇦🇷', lat: -34.60, lon: -58.38, monthlyTempC: [24.6, 23.5, 21.5, 17.8, 14.2, 11.4, 10.6, 12.6, 14.8, 17.8, 20.8, 23.3], monthlyRainMm: [138, 127, 140, 119, 92, 59, 60, 64, 72, 127, 117, 119] },
  { code: 'CL', name: 'Chili', hubCity: 'Santiago', group: 'COUNTRY', continentOrArea: 'Amérique du Sud', flag: '🇨🇱', lat: -33.45, lon: -70.67, monthlyTempC: [21.3, 20.4, 18.2, 14.3, 10.8, 8.3, 7.8, 9.5, 11.8, 14.7, 17.8, 20.1], monthlyRainMm: [0, 1, 5, 14, 49, 80, 66, 48, 20, 13, 6, 2] },
  { code: 'PE', name: 'Pérou', hubCity: 'Lima', group: 'COUNTRY', continentOrArea: 'Amérique du Sud', flag: '🇵🇪', lat: -12.05, lon: -77.04, monthlyTempC: [22.8, 23.6, 23.2, 21.3, 19.3, 17.8, 16.9, 16.6, 16.9, 17.9, 19.4, 21.2], monthlyRainMm: [1, 0, 1, 0, 0, 1, 2, 2, 1, 0, 0, 0] },

  // Asie & Moyen-Orient (10)
  { code: 'TR', name: 'Turquie', hubCity: 'Istanbul', group: 'COUNTRY', continentOrArea: 'Moyen-Orient', flag: '🇹🇷', lat: 41.01, lon: 28.98, monthlyTempC: [6.4, 6.7, 8.7, 13.0, 17.8, 22.3, 24.7, 24.9, 21.0, 16.4, 12.2, 8.4], monthlyRainMm: [94, 72, 65, 45, 32, 34, 28, 30, 48, 79, 92, 111] },
  { code: 'AE', name: 'Émirats arabes unis', hubCity: 'Dubaï', group: 'COUNTRY', continentOrArea: 'Moyen-Orient', flag: '🇦🇪', lat: 25.20, lon: 55.27, monthlyTempC: [19.4, 20.8, 23.4, 27.5, 31.6, 33.7, 35.6, 35.9, 33.2, 29.8, 25.5, 21.3], monthlyRainMm: [16, 24, 22, 6, 1, 0, 0, 0, 0, 1, 4, 14] },
  { code: 'SA', name: 'Arabie saoudite', hubCity: 'Riyad', group: 'COUNTRY', continentOrArea: 'Moyen-Orient', flag: '🇸🇦', lat: 24.71, lon: 46.68, monthlyTempC: [14.7, 17.2, 21.5, 26.8, 32.3, 35.4, 36.8, 36.5, 33.2, 27.9, 21.4, 16.2], monthlyRainMm: [14, 10, 24, 24, 5, 0, 0, 0, 0, 1, 8, 12] },
  { code: 'IN', name: 'Inde', hubCity: 'New Delhi', group: 'COUNTRY', continentOrArea: 'Asie du Sud', flag: '🇮🇳', lat: 28.61, lon: 77.21, monthlyTempC: [14.1, 17.2, 22.8, 29.1, 33.2, 33.8, 31.3, 30.1, 29.4, 26.0, 20.4, 15.6], monthlyRainMm: [21, 18, 16, 12, 27, 74, 213, 233, 125, 16, 5, 8] },
  { code: 'TH', name: 'Thaïlande', hubCity: 'Bangkok', group: 'COUNTRY', continentOrArea: 'Asie du Sud-Est', flag: '🇹🇭', lat: 13.76, lon: 100.50, monthlyTempC: [27.0, 28.3, 29.5, 30.5, 29.9, 29.4, 29.0, 28.8, 28.3, 28.1, 27.8, 26.5], monthlyRainMm: [13, 20, 42, 91, 220, 177, 171, 219, 344, 275, 49, 10] },
  { code: 'VN', name: 'Vietnam', hubCity: 'Hanoï', group: 'COUNTRY', continentOrArea: 'Asie du Sud-Est', flag: '🇻🇳', lat: 21.03, lon: 105.85, monthlyTempC: [16.9, 18.0, 20.4, 24.3, 27.8, 29.6, 29.5, 28.8, 27.6, 25.1, 21.7, 18.3], monthlyRainMm: [22, 26, 46, 89, 188, 240, 288, 318, 265, 130, 48, 22] },
  { code: 'ID', name: 'Indonésie', hubCity: 'Jakarta', group: 'COUNTRY', continentOrArea: 'Asie du Sud-Est', flag: '🇮🇩', lat: -6.21, lon: 106.85, monthlyTempC: [26.6, 26.7, 27.3, 27.9, 28.1, 27.8, 27.6, 27.9, 28.1, 28.2, 27.7, 27.1], monthlyRainMm: [356, 302, 205, 148, 118, 92, 68, 43, 66, 110, 152, 202] },
  { code: 'CN', name: 'Chine', hubCity: 'Pékin', group: 'COUNTRY', continentOrArea: 'Asie de l’Est', flag: '🇨🇳', lat: 39.90, lon: 116.41, monthlyTempC: [-2.8, 0.5, 6.7, 14.4, 20.5, 24.8, 26.7, 25.6, 20.6, 13.2, 5.0, -0.9], monthlyRainMm: [3, 5, 8, 21, 35, 78, 185, 148, 48, 22, 8, 2] },
  { code: 'KR', name: 'Corée du Sud', hubCity: 'Séoul', group: 'COUNTRY', continentOrArea: 'Asie de l’Est', flag: '🇰🇷', lat: 37.57, lon: 126.98, monthlyTempC: [-2.0, 0.7, 6.1, 12.6, 18.2, 22.7, 25.3, 26.1, 21.6, 14.8, 7.6, 0.4], monthlyRainMm: [18, 27, 41, 74, 102, 133, 414, 348, 141, 52, 52, 23] },
  { code: 'JP', name: 'Japon', hubCity: 'Tokyo', group: 'COUNTRY', continentOrArea: 'Asie de l’Est', flag: '🇯🇵', lat: 35.68, lon: 139.69, monthlyTempC: [5.4, 6.1, 9.4, 14.3, 18.8, 21.9, 25.7, 26.9, 23.3, 18.0, 12.5, 7.7], monthlyRainMm: [60, 56, 116, 134, 140, 168, 156, 155, 225, 234, 96, 58] },

  // Afrique (7)
  { code: 'MA', name: 'Maroc', hubCity: 'Casablanca', group: 'COUNTRY', continentOrArea: 'Afrique du Nord', flag: '🇲🇦', lat: 33.57, lon: -7.59, monthlyTempC: [12.9, 13.6, 15.2, 16.7, 18.9, 21.5, 23.5, 24.0, 22.8, 20.2, 16.6, 14.0], monthlyRainMm: [66, 55, 42, 34, 14, 4, 1, 1, 8, 37, 74, 71] },
  { code: 'DZ', name: 'Algérie', hubCity: 'Alger', group: 'COUNTRY', continentOrArea: 'Afrique du Nord', flag: '🇩🇿', lat: 36.75, lon: 3.06, monthlyTempC: [11.2, 11.7, 13.6, 15.8, 19.0, 22.7, 25.5, 26.1, 23.6, 19.9, 15.3, 12.4], monthlyRainMm: [81, 69, 55, 58, 41, 14, 4, 7, 32, 74, 93, 95] },
  { code: 'TN', name: 'Tunisie', hubCity: 'Tunis', group: 'COUNTRY', continentOrArea: 'Afrique du Nord', flag: '🇹🇳', lat: 36.81, lon: 10.18, monthlyTempC: [11.7, 12.1, 14.0, 16.5, 20.3, 24.5, 27.6, 28.0, 25.0, 20.9, 16.3, 13.0], monthlyRainMm: [63, 57, 45, 39, 24, 11, 4, 11, 35, 59, 57, 68] },
  { code: 'EG', name: 'Égypte', hubCity: 'Le Caire', group: 'COUNTRY', continentOrArea: 'Afrique du Nord', flag: '🇪🇬', lat: 30.04, lon: 31.24, monthlyTempC: [14.0, 15.4, 18.0, 21.8, 25.5, 28.2, 29.1, 29.0, 27.2, 24.1, 19.5, 15.4], monthlyRainMm: [5, 4, 3, 1, 0, 0, 0, 0, 0, 1, 3, 5] },
  { code: 'SN', name: 'Sénégal', hubCity: 'Dakar', group: 'COUNTRY', continentOrArea: 'Afrique de l’Ouest', flag: '🇸🇳', lat: 14.72, lon: -17.47, monthlyTempC: [21.0, 20.8, 21.1, 21.8, 23.4, 26.2, 27.7, 28.0, 28.1, 27.9, 25.7, 22.9], monthlyRainMm: [2, 1, 0, 0, 0, 10, 82, 184, 141, 39, 2, 1] },
  { code: 'KE', name: 'Kenya', hubCity: 'Nairobi', group: 'COUNTRY', continentOrArea: 'Afrique de l’Est', flag: '🇰🇪', lat: -1.29, lon: 36.82, monthlyTempC: [19.4, 20.2, 20.4, 19.7, 18.7, 17.5, 16.8, 17.3, 18.6, 19.6, 19.1, 18.9], monthlyRainMm: [51, 56, 98, 210, 176, 38, 17, 22, 28, 60, 140, 85] },
  { code: 'ZA', name: 'Afrique du Sud', hubCity: 'Le Cap', group: 'COUNTRY', continentOrArea: 'Afrique Australe', flag: '🇿🇦', lat: -33.92, lon: 18.42, monthlyTempC: [21.1, 21.2, 19.8, 17.3, 15.0, 13.0, 12.2, 12.7, 14.1, 16.3, 18.4, 20.2], monthlyRainMm: [15, 17, 20, 41, 69, 93, 82, 77, 40, 30, 14, 17] },

  // Océanie (3)
  { code: 'AU', name: 'Australie', hubCity: 'Sydney', group: 'COUNTRY', continentOrArea: 'Océanie', flag: '🇦🇺', lat: -33.87, lon: 151.21, monthlyTempC: [23.0, 22.8, 21.5, 18.9, 15.9, 13.6, 12.8, 13.9, 16.4, 18.6, 20.2, 21.9], monthlyRainMm: [99, 118, 129, 126, 118, 132, 97, 81, 68, 76, 84, 78] },
  { code: 'NZ', name: 'Nouvelle-Zélande', hubCity: 'Auckland', group: 'COUNTRY', continentOrArea: 'Océanie', flag: '🇳🇿', lat: -36.85, lon: 174.76, monthlyTempC: [19.8, 20.3, 18.9, 16.6, 14.2, 12.0, 11.1, 11.6, 13.1, 14.7, 16.4, 18.5], monthlyRainMm: [73, 66, 87, 99, 113, 126, 145, 118, 96, 88, 77, 82] },
  { code: 'PF', name: 'Polynésie française', hubCity: 'Papeete', group: 'COUNTRY', continentOrArea: 'Océanie', flag: '🇵🇫', lat: -17.53, lon: -149.57, monthlyTempC: [27.6, 27.9, 28.0, 27.5, 26.6, 25.5, 24.9, 24.8, 25.4, 26.2, 26.8, 27.3], monthlyRainMm: [315, 232, 195, 141, 92, 60, 61, 48, 46, 91, 162, 317] },
];

function getBroadContinent(area: string): string {
  if (area.startsWith('Europe')) return 'Europe';
  if (area.includes('Amérique') || area.includes('Caraïbes')) return 'Amériques';
  if (area.includes('Asie') || area.includes('Moyen-Orient')) return 'Asie & M.-O.';
  if (area.includes('Afrique')) return 'Afrique';
  if (area.includes('Océanie')) return 'Océanie';
  return 'Monde';
}

const CACHE_TTL_MS = 60 * 60 * 1000; // 60 minutes (prevents Open-Meteo 429s)
let bulletinCache: { timestamp: number; payload: FourWeekZoneBulletinPayload } | null = null;
let bulletinInFlight: Promise<FourWeekZoneBulletinPayload> | null = null;

function avg(arr: number[]): number {
  if (!arr.length) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function classifyCondition(
  rainTotalMm: number,
  snowTotalCm: number,
  sunHoursPerDay: number,
  tMaxMean: number,
  gustMaxKmh: number
): string {
  if (snowTotalCm >= 5) return 'Neige fréquente';
  if (snowTotalCm >= 1) return 'Passages neigeux';
  if (rainTotalMm >= 45 && gustMaxKmh >= 65) return 'Perturbé et venteux';
  if (rainTotalMm >= 35) return 'Très humide / arrosé';
  if (rainTotalMm >= 16) return 'Variable à averses';
  if (rainTotalMm >= 5) return 'Éclaircies et quelques ondées';
  if (tMaxMean >= 28 && sunHoursPerDay >= 7) return 'Sec et chaud';
  if (sunHoursPerDay >= 6) return 'Ensoleillé et sec';
  return 'Calme et sec';
}

function buildRisks(
  tempAnomalyC: number,
  tMinMean: number,
  tMaxMean: number,
  rainTotalMm: number,
  snowTotalCm: number,
  gustMaxKmh: number
): string[] {
  const risks: string[] = [];
  if (snowTotalCm >= 2) risks.push(`Neige notable (~${snowTotalCm.toFixed(1).replace('.', ',')} cm sur la semaine)`);
  if (tMinMean <= 0) risks.push(`Gelées fréquentes (minimales moy. ${tMinMean.toFixed(1).replace('.', ',')}°C)`);
  if (tMaxMean >= 32) risks.push(`Forte chaleur (maximales moy. ${tMaxMean.toFixed(1).replace('.', ',')}°C)`);
  if (rainTotalMm >= 40) risks.push(`Cumuls d'eau marqués (~${Math.round(rainTotalMm)} mm)`);
  if (gustMaxKmh >= 70) risks.push(`Coups de vent possibles (rafales jusqu'à ${Math.round(gustMaxKmh)} km/h)`);
  if (tempAnomalyC >= 3.0) risks.push(`Anomalie très douce (+${tempAnomalyC.toFixed(1).replace('.', ',')}°C)`);
  if (tempAnomalyC <= -3.0) risks.push(`Anomalie froide marquée (${tempAnomalyC.toFixed(1).replace('.', ',')}°C)`);
  if (rainTotalMm < 2) risks.push('Semaine sèche (déficit pluvieux local)');
  if (risks.length === 0) risks.push('Conditions globales sans phénomène extrême marqué');
  return risks.slice(0, 3);
}

function buildSummaryText(
  spec: ZoneSpec,
  tMinMean: number,
  tMaxMean: number,
  tempAnomalyC: number,
  rainTotalMm: number,
  snowTotalCm: number,
  sunHoursPerDay: number,
  dataSource: ZoneWeeklySnapshot['dataSource']
): string {
  const anomTxt =
    tempAnomalyC >= 0.8
      ? `plus doux que la normale (+${tempAnomalyC.toFixed(1).replace('.', ',')}°C)`
      : tempAnomalyC <= -0.8
      ? `plus frais que la normale (${tempAnomalyC.toFixed(1).replace('.', ',')}°C)`
      : 'proche des normales de saison';

  const waterTxt =
    snowTotalCm >= 1
      ? `environ ${snowTotalCm.toFixed(1).replace('.', ',')} cm de neige et ${Math.round(rainTotalMm)} mm éq. eau`
      : rainTotalMm < 2
      ? 'un temps très sec (moins de 2 mm)'
      : `environ ${Math.round(rainTotalMm)} mm de pluie`;

  const basis =
    dataSource === 'forecast_16d'
      ? 'Prévision 16 jours en direct'
      : dataSource === 'seasonal_model'
      ? 'Modèle saisonnier + climatologie locale'
      : 'Tendance climatologique ajustée';

  return `${spec.hubCity} : moyennes de ${tMinMean.toFixed(1).replace('.', ',')}°C à ${tMaxMean.toFixed(1).replace('.', ',')}°C, ${anomTxt}. Cumuls attendus : ${waterTxt}, ~${sunHoursPerDay.toFixed(1).replace('.', ',')} h de soleil/j (${basis}).`;
}

function chunkSpecs<T>(arr: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}

async function fetchBatchForecast16d(specs: ZoneSpec[]): Promise<Array<any | null>> {
  const chunks = chunkSpecs(specs, 20);
  const results = await Promise.all(
    chunks.map(async (chunk) => {
      const lats = chunk.map((s) => s.lat.toFixed(3)).join(',');
      const lons = chunk.map((s) => s.lon.toFixed(3)).join(',');
      const url =
        `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}` +
        `&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,snowfall_sum,wind_gusts_10m_max,sunshine_duration,weather_code` +
        `&forecast_days=16&timezone=auto`;
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(9000) });
        if (!res.ok) return chunk.map(() => null);
        const json = await res.json();
        return Array.isArray(json) ? json : [json];
      } catch {
        return chunk.map(() => null);
      }
    })
  );
  return results.flat();
}

async function fetchBatchSeasonal(specs: ZoneSpec[]): Promise<Array<any | null>> {
  const chunks = chunkSpecs(specs, 20);
  const results = await Promise.all(
    chunks.map(async (chunk) => {
      const lats = chunk.map((s) => s.lat.toFixed(3)).join(',');
      const lons = chunk.map((s) => s.lon.toFixed(3)).join(',');
      const url =
        `https://seasonal-api.open-meteo.com/v1/seasonal?latitude=${lats}&longitude=${lons}` +
        `&daily=temperature_2m_mean,precipitation_sum&forecast_days=31`;
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(9000) });
        if (!res.ok) return chunk.map(() => null);
        const json = await res.json();
        return Array.isArray(json) ? json : [json];
      } catch {
        return chunk.map(() => null);
      }
    })
  );
  return results.flat();
}

function getTargetMonthForWeek(now: Date, startOffsetDays: number, endOffsetDays: number): number {
  const mid = new Date(now.getTime() + ((startOffsetDays + endOffsetDays) / 2) * 86400000);
  return mid.getMonth();
}

function computeZoneSnapshot(
  spec: ZoneSpec,
  weekIdx: 1 | 2 | 3 | 4,
  now: Date,
  forecastEntry: any | null,
  seasonalEntry: any | null
): ZoneWeeklySnapshot {
  const startDay = (weekIdx - 1) * 7 + 1; // 1, 8, 15, 22
  const endDay = weekIdx * 7; // 7, 14, 21, 28
  const mIdx = getTargetMonthForWeek(now, startDay, endDay);
  const normalTemp = spec.monthlyTempC[mIdx] ?? 12;
  const normalRainWeek = Number(((spec.monthlyRainMm[mIdx] ?? 60) * (7 / 30.4)).toFixed(1));

  let tMinMean = normalTemp - 3.5;
  let tMaxMean = normalTemp + 3.5;
  let rainTotalMm = normalRainWeek;
  let snowTotalCm = 0;
  let gustMaxKmh = 35;
  let sunHoursPerDay = 4.5;
  let dataSource: ZoneWeeklySnapshot['dataSource'] = 'climatology_blend';

  const d = forecastEntry?.daily;
  if (weekIdx <= 2 && d && Array.isArray(d.time) && d.time.length >= 14) {
    const sliceStart = weekIdx === 1 ? 0 : 7;
    const sliceEnd = weekIdx === 1 ? 7 : Math.min(14, d.time.length);
    const tMins = (d.temperature_2m_min || []).slice(sliceStart, sliceEnd).filter((v: any) => typeof v === 'number');
    const tMaxs = (d.temperature_2m_max || []).slice(sliceStart, sliceEnd).filter((v: any) => typeof v === 'number');
    const rains = (d.precipitation_sum || []).slice(sliceStart, sliceEnd).filter((v: any) => typeof v === 'number');
    const snows = (d.snowfall_sum || []).slice(sliceStart, sliceEnd).filter((v: any) => typeof v === 'number');
    const gusts = (d.wind_gusts_10m_max || []).slice(sliceStart, sliceEnd).filter((v: any) => typeof v === 'number');
    const suns = (d.sunshine_duration || []).slice(sliceStart, sliceEnd).filter((v: any) => typeof v === 'number');

    if (tMins.length >= 3 && tMaxs.length >= 3) {
      tMinMean = avg(tMins);
      tMaxMean = avg(tMaxs);
      rainTotalMm = rains.reduce((a: number, b: number) => a + b, 0);
      snowTotalCm = snows.reduce((a: number, b: number) => a + b, 0);
      gustMaxKmh = gusts.length ? Math.max(...gusts) : 35;
      sunHoursPerDay = suns.length ? avg(suns) / 3600 : 4.5;
      dataSource = 'forecast_16d';
    }
  } else {
    // S+3 / S+4 : use Open-Meteo Seasonal API if available, otherwise blend W2 anomaly decay with climatology
    const sd = seasonalEntry?.daily;
    const sMeans: number[] = sd && Array.isArray(sd.temperature_2m_mean)
      ? sd.temperature_2m_mean.slice(startDay, Math.min(sd.temperature_2m_mean.length, endDay + 1)).filter((v: any) => typeof v === 'number')
      : [];
    const sRains: number[] = sd && Array.isArray(sd.precipitation_sum)
      ? sd.precipitation_sum.slice(startDay, Math.min(sd.precipitation_sum.length, endDay + 1)).filter((v: any) => typeof v === 'number')
      : [];

    if (sMeans.length >= 3) {
      const meanT = avg(sMeans);
      const diurnalHalf = 3.6 + (Math.abs(spec.lat) < 35 ? 1.1 : 0);
      tMinMean = meanT - diurnalHalf;
      tMaxMean = meanT + diurnalHalf;
      rainTotalMm = sRains.length >= 3 ? sRains.reduce((a, b) => a + b, 0) : normalRainWeek;
      snowTotalCm = meanT <= 1.2 && rainTotalMm >= 2 ? Number((rainTotalMm * 0.7).toFixed(1)) : 0;
      sunHoursPerDay = Math.max(1.5, Math.min(9.5, 6.2 - (rainTotalMm / Math.max(5, normalRainWeek)) * 1.8));
      gustMaxKmh = Math.round(28 + Math.min(48, rainTotalMm * 0.9));
      dataSource = 'seasonal_model';
    } else if (d && Array.isArray(d.temperature_2m_max) && d.temperature_2m_max.length >= 14) {
      // Carry forward dampened late-week anomaly from day 11-16
      const tailMax = avg(d.temperature_2m_max.slice(10, 16).filter((v: any) => typeof v === 'number'));
      const tailMin = avg(d.temperature_2m_min.slice(10, 16).filter((v: any) => typeof v === 'number'));
      const tailMean = (tailMax + tailMin) / 2;
      const damp = weekIdx === 3 ? 0.45 : 0.25;
      const carriedAnom = (tailMean - normalTemp) * damp;
      const meanT = normalTemp + carriedAnom;
      tMinMean = meanT - 3.6;
      tMaxMean = meanT + 3.6;
      const tailRain = d.precipitation_sum.slice(10, 16).filter((v: any) => typeof v === 'number').reduce((a: number, b: number) => a + b, 0) * (7 / 6);
      rainTotalMm = normalRainWeek * (1 - damp) + tailRain * damp;
      snowTotalCm = meanT <= 1.0 && rainTotalMm >= 2 ? Number((rainTotalMm * 0.6).toFixed(1)) : 0;
      sunHoursPerDay = Math.max(2.0, Math.min(9.0, 5.5 - (rainTotalMm / Math.max(8, normalRainWeek)) * 1.3));
      gustMaxKmh = Math.round(30 + Math.min(40, rainTotalMm * 0.7));
      dataSource = 'climatology_blend';
    }
  }

  tMinMean = Number(tMinMean.toFixed(1));
  tMaxMean = Number(tMaxMean.toFixed(1));
  const tempMean = Number(((tMinMean + tMaxMean) / 2).toFixed(1));
  const tempAnomalyC = Number((tempMean - normalTemp).toFixed(1));
  rainTotalMm = Number(Math.max(0, rainTotalMm).toFixed(1));
  snowTotalCm = Number(Math.max(0, snowTotalCm).toFixed(1));
  sunHoursPerDay = Number(Math.max(0.5, Math.min(13, sunHoursPerDay)).toFixed(1));
  gustMaxKmh = Math.round(Math.max(10, gustMaxKmh));
  const precipAnomalyPct = Math.round(((rainTotalMm - normalRainWeek) / Math.max(3, normalRainWeek)) * 100);

  return {
    code: spec.code,
    name: spec.name,
    hubCity: spec.hubCity,
    group: spec.group,
    continentOrArea: spec.continentOrArea,
    continent: spec.group === 'COUNTRY' ? getBroadContinent(spec.continentOrArea) : 'France',
    flag: spec.flag,
    lat: spec.lat,
    lon: spec.lon,
    dataSource,
    tMinMean,
    tMaxMean,
    tempMean,
    tempAnomalyC,
    rainTotalMm,
    normalRainWeekMm: normalRainWeek,
    precipAnomalyPct,
    snowTotalCm,
    gustMaxKmh,
    sunHoursPerDay,
    dominantCondition: classifyCondition(rainTotalMm, snowTotalCm, sunHoursPerDay, tMaxMean, gustMaxKmh),
    riskHighlights: buildRisks(tempAnomalyC, tMinMean, tMaxMean, rainTotalMm, snowTotalCm, gustMaxKmh),
    summaryText: buildSummaryText(spec, tMinMean, tMaxMean, tempAnomalyC, rainTotalMm, snowTotalCm, sunHoursPerDay, dataSource),
  };
}

function formatRange(now: Date, startOffset: number, endOffset: number): { short: string; full: string } {
  const dStart = new Date(now.getTime() + startOffset * 86400000);
  const dEnd = new Date(now.getTime() + endOffset * 86400000);
  const mStart = dStart.toLocaleDateString('fr-FR', { month: 'long' });
  const mEnd = dEnd.toLocaleDateString('fr-FR', { month: 'long' });
  const short = `${dStart.getDate()}-${dEnd.getDate()} ${dEnd.toLocaleDateString('fr-FR', { month: 'short' })}`;
  const full =
    mStart === mEnd
      ? `Du ${dStart.getDate()} au ${dEnd.getDate()} ${mStart} ${dStart.getFullYear()}`
      : `Du ${dStart.getDate()} ${mStart} au ${dEnd.getDate()} ${mEnd} ${dStart.getFullYear()}`;
  return { short, full };
}

export function registerFourWeekBulletinRoute(app: Express) {
  app.get('/api/four-week-bulletin', async (req, res) => {
    const forceRefresh = req.query.refresh === '1';
    const cacheAgeMs = bulletinCache ? Date.now() - bulletinCache.timestamp : Infinity;
    if (bulletinCache && ((!forceRefresh && cacheAgeMs < CACHE_TTL_MS) || cacheAgeMs < 120_000)) {
      res.json(bulletinCache.payload);
      return;
    }

    if (bulletinInFlight) {
      const payload = await bulletinInFlight;
      res.json(payload);
      return;
    }

    bulletinInFlight = (async () => {
    const now = new Date();
    const [frForecast, worldForecast, frSeasonal, worldSeasonal] = await Promise.all([
      fetchBatchForecast16d(FRENCH_REGIONS),
      fetchBatchForecast16d(INTERNATIONAL_COUNTRIES),
      fetchBatchSeasonal(FRENCH_REGIONS),
      fetchBatchSeasonal(INTERNATIONAL_COUNTRIES),
    ]);

    const isLive = frForecast.some(Boolean) || worldForecast.some(Boolean);
    const hasSeasonal = frSeasonal.some(Boolean) || worldSeasonal.some(Boolean);

    const weeks: FourWeekZoneBulletinPayload['weeks'] = ([1, 2, 3, 4] as const).map((wIdx) => {
      const frSnaps = FRENCH_REGIONS.map((spec, idx) =>
        computeZoneSnapshot(spec, wIdx, now, frForecast?.[idx] ?? null, frSeasonal?.[idx] ?? null)
      );
      const worldSnaps = INTERNATIONAL_COUNTRIES.map((spec, idx) =>
        computeZoneSnapshot(spec, wIdx, now, worldForecast?.[idx] ?? null, worldSeasonal?.[idx] ?? null)
      );

      const { short, full } = formatRange(now, (wIdx - 1) * 7 + 1, wIdx * 7);
      const avgFrAnom = Number(avg(frSnaps.map((s) => s.tempAnomalyC)).toFixed(1));
      const avgFrRain = Number(avg(frSnaps.map((s) => s.rainTotalMm)).toFixed(1));
      const wettest = [...frSnaps].sort((a, b) => b.rainTotalMm - a.rainTotalMm)[0];
      const driest = [...frSnaps].sort((a, b) => a.rainTotalMm - b.rainTotalMm)[0];
      const warmest = [...frSnaps].sort((a, b) => b.tMaxMean - a.tMaxMean)[0];
      const coldest = [...frSnaps].sort((a, b) => a.tMinMean - b.tMinMean)[0];

      const avgWorldAnom = Number(avg(worldSnaps.map((s) => s.tempAnomalyC)).toFixed(1));
      const warmestC = [...worldSnaps].sort((a, b) => b.tMaxMean - a.tMaxMean)[0];
      const coldestC = [...worldSnaps].sort((a, b) => a.tMinMean - b.tMinMean)[0];
      const wettestC = [...worldSnaps].sort((a, b) => b.rainTotalMm - a.rainTotalMm)[0];

      const confidencePct = wIdx === 1 ? 86 : wIdx === 2 ? 70 : wIdx === 3 ? (hasSeasonal ? 54 : 46) : hasSeasonal ? 42 : 36;
      const dataBasis =
        wIdx <= 2
          ? isLive
            ? 'Prévisions réelles Open-Meteo (ECMWF/GFS/ICON)'
            : 'Climatologie locale (API momentanément indisponible)'
          : hasSeasonal
          ? 'Tendance saisonnière Open-Meteo + normales mensuelles'
          : 'Anomalie prolongée + normales climatologiques';

      return {
        weekIndex: wIdx,
        shortDateRange: short,
        weekLabel: `Semaine ${wIdx} (S+${wIdx}) : ${full}`,
        confidencePct,
        dataBasis,
        franceRegions: frSnaps,
        countries: worldSnaps,
        franceSummary: {
          avgTempAnomalyC: avgFrAnom,
          avgRainMm: avgFrRain,
          wettestRegion: `${wettest.name} (${Math.round(wettest.rainTotalMm)} mm)`,
          driestRegion: `${driest.name} (${Math.round(driest.rainTotalMm)} mm)`,
          warmestRegion: `${warmest.name} (${warmest.tMaxMean.toFixed(1).replace('.', ',')}°C)`,
          coldestRegion: `${coldest.name} (${coldest.tMinMean.toFixed(1).replace('.', ',')}°C)`,
          headline: `France : écart moyen de ${avgFrAnom >= 0 ? `+${avgFrAnom}` : avgFrAnom}°C par rapport à la saison, ~${avgFrRain} mm en moyenne. Plus arrosé : ${wettest.name}.`,
        },
        worldSummary: {
          avgTempAnomalyC: avgWorldAnom,
          warmestCountry: `${warmestC.flag || ''} ${warmestC.name} (${warmestC.tMaxMean.toFixed(1).replace('.', ',')}°C)`.trim(),
          coldestCountry: `${coldestC.flag || ''} ${coldestC.name} (${coldestC.tMinMean.toFixed(1).replace('.', ',')}°C)`.trim(),
          wettestCountry: `${wettestC.flag || ''} ${wettestC.name} (${Math.round(wettestC.rainTotalMm)} mm)`.trim(),
          headline: `International : contraste fort entre ${warmestC.name} (${warmestC.tMaxMean.toFixed(0)}°C) et ${coldestC.name} (${coldestC.tMinMean.toFixed(0)}°C). Plus humide : ${wettestC.name}.`,
        },
      };
    });

    const payload: FourWeekZoneBulletinPayload = {
      generatedAtIso: now.toISOString(),
      generatedAtLabel: `Actualisé à ${now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`,
      sourceSummary: isLive
        ? hasSeasonal
          ? `Données réelles 16 j (ECMWF/GFS/ICON) + modèle saisonnier S+3/S+4 · ${FRENCH_REGIONS.length} régions françaises & ${INTERNATIONAL_COUNTRIES.length} pays`
          : `Données réelles 16 j (ECMWF/GFS/ICON) + prolongation climatologique S+3/S+4 · ${FRENCH_REGIONS.length} régions françaises & ${INTERNATIONAL_COUNTRIES.length} pays`
        : 'Base climatologique locale (mode hors ligne)',
      isLive,
      weeks,
    };

    if (!isLive && bulletinCache) {
      return bulletinCache.payload;
    }

    if (isLive) {
      bulletinCache = { timestamp: Date.now(), payload };
    }

    return payload;
    })();

    try {
      const finalPayload = await bulletinInFlight;
      res.json(finalPayload);
    } finally {
      bulletinInFlight = null;
    }
  });
}
