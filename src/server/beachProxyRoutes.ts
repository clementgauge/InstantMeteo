import type { Express } from 'express';

export interface BeachWebcamServerItem {
  id: string;
  title: string;
  provider: string;
  orientation: string | null;
  spotLabel: string | null;
  distanceKm: number | null;
  previewUrl: string | null;
  fullUrl: string | null;
  playerUrl: string | null;
  embedUrl: string | null;
  updatedAt: string | null;
  ageMinutes: number | null;
  licenseCredit: string;
  nature: 'WEBCAM_LIVE' | 'PANORAMA_EMBED';
}

interface CoastalWebcamEntry {
  url: string;
  title: string;
  provider: string;
  city: string;
  lat: number;
  lon: number;
  orientation?: string;
  licenseCredit: string;
}

interface DynamicVeWebcamEntry {
  id: string;
  name: string;
  city: string;
  lat: number;
  lon: number;
  pageUrl: string;
  liveUrl: string | null;
  imageUrl: string;
  region: string;
  isRoundshot: boolean;
  isCoastalPriority: boolean;
}

const MAX_STALE_MINUTES = 14 * 24 * 60; // 14 jours max pour écarter les caméras figées/hors-service
const MAX_CANDIDATES_PER_REQUEST = 24;
const RESOLVE_CONCURRENCY = 5;
const REQUEST_CACHE_TTL_MS = 60 * 1000;
const CAM_OK_CACHE_TTL_MS = 2 * 60 * 1000;
const CAM_BAD_CACHE_TTL_MS = 15 * 60 * 1000;
const VE_CATALOG_TTL_MS = 6 * 60 * 60 * 1000;

/**
 * Catalogue vérifié en direct de webcams côtières publiques & légales (Skaping, OT).
 * Chaque entrée a été vérifiée en direct avec coordonnées exactes pour le filtrage Haversine.
 */
const ALL_VERIFIED_BEACH_WEBCAMS: CoastalWebcamEntry[] = [
  // Côte d'Opale / Nord / Baie d'Authie
  {
    url: 'https://www.skaping.com/le-touquet/poste-central/vue-sud',
    title: 'Le Touquet · Grande Plage (Poste central)',
    provider: 'Skaping',
    city: 'Le Touquet-Paris-Plage',
    lat: 50.5243,
    lon: 1.5857,
    orientation: 'Sud-Ouest · Front de mer & Manche',
    licenseCredit: 'Skaping · Ville du Touquet-Paris-Plage (flux officiel)',
  },
  {
    url: 'https://www.skaping.com/le-touquet/base-nord',
    title: 'Le Touquet · Base Nord & Baie de Canche',
    provider: 'Skaping',
    city: 'Le Touquet-Paris-Plage',
    lat: 50.5335,
    lon: 1.588,
    orientation: 'Nord-Ouest · Plage & Estuaire',
    licenseCredit: 'Skaping · Ville du Touquet-Paris-Plage (flux officiel)',
  },
  {
    url: 'https://www.skaping.com/berck-sur-mer/baie-d-authie',
    title: 'Berck-sur-Mer · Baie d’Authie & Phoques',
    provider: 'Skaping',
    city: 'Berck-sur-Mer',
    lat: 50.3821,
    lon: 1.5637,
    orientation: 'Sud-Ouest · Baie d’Authie & Manche',
    licenseCredit: 'Skaping · Ville de Berck-sur-Mer (flux officiel)',
  },
  {
    url: 'https://www.skaping.com/berck-sur-mer/poste-de-secours',
    title: 'Berck-sur-Mer · Grande Plage (Poste de secours)',
    provider: 'Skaping',
    city: 'Berck-sur-Mer',
    lat: 50.4058,
    lon: 1.5579,
    orientation: 'Ouest · Front de mer & Plage',
    licenseCredit: 'Skaping · Ville de Berck-sur-Mer (flux officiel)',
  },
  // Normandie / Côte d'Albâtre / Cotentin
  {
    url: 'https://www.skaping.com/etretat/falaises',
    title: 'Étretat · Plage & Falaises d’Aval',
    provider: 'Skaping',
    city: 'Étretat',
    lat: 49.7075,
    lon: 0.2044,
    orientation: 'Ouest · Manche & Falaises',
    licenseCredit: 'Skaping · Étretat Tourisme (flux officiel)',
  },
  {
    url: 'https://www.skaping.com/le-havre/port-de-plaisance',
    title: 'Le Havre · Port de Plaisance & Plage',
    provider: 'Skaping',
    city: 'Le Havre',
    lat: 49.4902,
    lon: 0.0956,
    orientation: 'Ouest · Estuaire de la Seine & Manche',
    licenseCredit: 'Skaping · Port de Plaisance du Havre (flux officiel)',
  },
  {
    url: 'https://www.skaping.com/8-milles-nautic/granville',
    title: 'Granville · Port & Baie du Mont-Saint-Michel',
    provider: 'Skaping',
    city: 'Granville',
    lat: 48.8364,
    lon: -1.6022,
    orientation: 'Ouest · Manche & Chausey',
    licenseCredit: 'Skaping · 8 Milles Nautic Granville (flux officiel)',
  },
  // Bretagne Nord / Côte d'Émeraude
  {
    url: 'https://www.skaping.com/saint-malo/port-des-sablons',
    title: 'Saint-Malo · Port des Sablons & Baie',
    provider: 'Skaping',
    city: 'Saint-Malo',
    lat: 48.6366,
    lon: -2.0252,
    orientation: 'Ouest · Rance & Large',
    licenseCredit: 'Skaping · Ville de Saint-Malo (flux officiel)',
  },
  {
    url: 'https://www.skaping.com/saint-malo/port-des-sablons/mole',
    title: 'Saint-Malo · Môle des Sablons (panoramique)',
    provider: 'Skaping',
    city: 'Saint-Malo',
    lat: 48.6388,
    lon: -2.0315,
    orientation: 'Nord-Ouest · Intra-Muros & Rade',
    licenseCredit: 'Skaping · Port de Saint-Malo (flux officiel)',
  },
  {
    url: 'https://www.skaping.com/saint-malo/port-vauban',
    title: 'Saint-Malo · Port Vauban & Remparts',
    provider: 'Skaping',
    city: 'Saint-Malo',
    lat: 48.6476,
    lon: -2.0209,
    orientation: 'Sud-Ouest · Bassin & Mer',
    licenseCredit: 'Skaping · Port de Saint-Malo (flux officiel)',
  },
  // Bretagne Sud / Finistère & Morbihan
  {
    url: 'https://www.skaping.com/concarneau',
    title: 'Concarneau · Baie & Ville Close',
    provider: 'Skaping',
    city: 'Concarneau',
    lat: 47.8756,
    lon: -3.9189,
    orientation: 'Sud-Ouest · Baie de Concarneau',
    licenseCredit: 'Skaping · Ville de Concarneau (flux officiel)',
  },
  {
    url: 'https://www.skaping.com/concarneau/tregunc/pointe-de-trevignon',
    title: 'Pointe de Trévignon · Plages & Large',
    provider: 'Skaping',
    city: 'Trégunc',
    lat: 47.7912,
    lon: -3.8548,
    orientation: 'Sud · Atlantique',
    licenseCredit: 'Skaping · Concarneau Cornouaille (flux officiel)',
  },
  {
    url: 'https://www.skaping.com/lorient/guidel-fort-du-loch',
    title: 'Guidel · Plage & Fort du Loch',
    provider: 'Skaping',
    city: 'Guidel',
    lat: 47.7521,
    lon: -3.5051,
    orientation: 'Sud-Ouest · Océan Atlantique',
    licenseCredit: 'Skaping · Lorient Agglomération (flux officiel)',
  },
  {
    url: 'https://www.skaping.com/lorient/port-de-la-base',
    title: 'Lorient · Port La Base & Rade',
    provider: 'Skaping',
    city: 'Lorient',
    lat: 47.7313,
    lon: -3.3716,
    orientation: 'Sud · Rade de Lorient',
    licenseCredit: 'Skaping · Lorient La Base (flux officiel)',
  },
  {
    url: 'https://www.skaping.com/quiberon/panoramique',
    title: 'Quiberon · Grande Plage (panoramique)',
    provider: 'Skaping',
    city: 'Quiberon',
    lat: 47.4792,
    lon: -3.1205,
    orientation: 'Sud-Ouest · Baie de Quiberon',
    licenseCredit: 'Skaping · Ville de Quiberon (flux officiel)',
  },
  {
    url: 'https://www.skaping.com/quiberon/port-haliguen/live',
    title: 'Quiberon · Port-Haliguen (direct)',
    provider: 'Skaping Live',
    city: 'Quiberon',
    lat: 47.4917,
    lon: -3.1039,
    orientation: 'Est · Baie de Quiberon',
    licenseCredit: 'Skaping · Compagnie des Ports du Morbihan',
  },
  {
    url: 'https://www.skaping.com/arzon/port-du-crouesty/video',
    title: 'Arzon · Port du Crouesty & Entrée du Golfe',
    provider: 'Skaping',
    city: 'Arzon',
    lat: 47.5432,
    lon: -2.8935,
    orientation: 'Ouest · Baie de Quiberon',
    licenseCredit: 'Skaping · Compagnie des Ports du Morbihan',
  },
  // Loire-Atlantique & Vendée
  {
    url: 'https://www.skaping.com/LaBaule/plage',
    title: 'La Baule · Plage & Baie (panoramique 180°)',
    provider: 'Skaping',
    city: 'La Baule',
    lat: 47.2857,
    lon: -2.3921,
    orientation: 'Sud-Ouest · Baie de La Baule',
    licenseCredit: 'Skaping · Ville de La Baule-Escoublac (flux officiel)',
  },
  {
    url: 'https://www.skaping.com/pornichet/plage',
    title: 'Pornichet · Plage & Baie (panoramique)',
    provider: 'Skaping',
    city: 'Pornichet',
    lat: 47.2662,
    lon: -2.3401,
    orientation: 'Sud-Ouest · Baie de La Baule',
    licenseCredit: 'Skaping · Ville de Pornichet (flux officiel)',
  },
  {
    url: 'https://www.skaping.com/destination-pornic/prefailles/pointe-saint-gildas/video',
    title: 'Préfailles · Pointe Saint-Gildas (direct)',
    provider: 'Skaping',
    city: 'Préfailles',
    lat: 47.1336,
    lon: -2.2485,
    orientation: 'Ouest · Estuaire Loire & Baie de Bourgneuf',
    licenseCredit: 'Skaping · Destination Pornic (flux officiel)',
  },
  {
    url: 'https://www.skaping.com/port-du-bec',
    title: 'Port du Bec · Baie de Bourgneuf',
    provider: 'Skaping',
    city: 'Bouin',
    lat: 46.9432,
    lon: -2.0114,
    orientation: 'Ouest · Face à Noirmoutier',
    licenseCredit: 'Skaping · Vendée / Port du Bec (flux officiel)',
  },
  {
    url: 'https://www.skaping.com/noirmoutier/passage-du-gois',
    title: 'Noirmoutier · Passage du Gois (panoramique)',
    provider: 'Skaping',
    city: 'Noirmoutier',
    lat: 46.9316,
    lon: -2.1268,
    orientation: 'Nord-Ouest · Baie de Bourgneuf',
    licenseCredit: 'Skaping · Île de Noirmoutier (flux officiel)',
  },
  {
    url: 'https://www.skaping.com/sables-d-olonne/port-olona/panoramique',
    title: 'Les Sables-d’Olonne · Port Olona (panoramique)',
    provider: 'Skaping',
    city: 'Les Sables-d’Olonne',
    lat: 46.5015,
    lon: -1.7974,
    orientation: 'Sud-Ouest · Chenal & Océan',
    licenseCredit: 'Skaping · Les Sables-d’Olonne (flux officiel)',
  },
  {
    url: 'https://www.skaping.com/sables-d-olonne/port-olona/video',
    title: 'Les Sables-d’Olonne · Port Olona (direct)',
    provider: 'Skaping',
    city: 'Les Sables-d’Olonne',
    lat: 46.5021,
    lon: -1.7959,
    orientation: 'Sud · Bassin & Sortie port',
    licenseCredit: 'Skaping · Les Sables-d’Olonne (flux officiel)',
  },
  // Charente-Maritime / La Rochelle & Île de Ré
  {
    url: 'https://www.skaping.com/rivedoux-plage-sud/video',
    title: 'Île de Ré · Rivedoux Plage Sud',
    provider: 'Skaping',
    city: 'Rivedoux-Plage',
    lat: 46.1566,
    lon: -1.2747,
    orientation: 'Sud · Pertuis d’Antioche',
    licenseCredit: 'Skaping · Commune de Rivedoux-Plage (flux officiel)',
  },
  {
    url: 'https://www.skaping.com/rivedoux-plage-nord/video',
    title: 'Île de Ré · Rivedoux Plage Nord',
    provider: 'Skaping',
    city: 'Rivedoux-Plage',
    lat: 46.1617,
    lon: -1.274,
    orientation: 'Nord · Pertuis Breton',
    licenseCredit: 'Skaping · Commune de Rivedoux-Plage (flux officiel)',
  },
  {
    url: 'https://www.skaping.com/larochelle',
    title: 'La Rochelle · Vieux-Port, Tours & Rade',
    provider: 'Skaping',
    city: 'La Rochelle',
    lat: 46.1591,
    lon: -1.152,
    orientation: 'Ouest · Pertuis d’Antioche',
    licenseCredit: 'Skaping · Ville de La Rochelle (flux officiel)',
  },
  {
    url: 'https://www.skaping.com/port-de-plaisance-la-rochelle/live',
    title: 'La Rochelle · Port des Minimes (direct)',
    provider: 'Skaping Live',
    city: 'La Rochelle',
    lat: 46.1431,
    lon: -1.1695,
    orientation: 'Ouest · Baie de La Rochelle',
    licenseCredit: 'Skaping · Port de Plaisance de La Rochelle',
  },
  // Gironde / Médoc / Landes Nord
  {
    url: 'https://www.skaping.com/medoc-plein-sud/le-porge-ocean',
    title: 'Le Porge Océan · Plage & Dunes (panoramique)',
    provider: 'Skaping',
    city: 'Le Porge',
    lat: 44.8926,
    lon: -1.2131,
    orientation: 'Ouest · Océan Atlantique',
    licenseCredit: 'Skaping · Médoc Plein Sud (flux officiel)',
  },
  {
    url: 'https://www.skaping.com/medoc-plein-sud/le-porge-ocean/video',
    title: 'Le Porge Océan · Vagues & Spot (direct)',
    provider: 'Skaping',
    city: 'Le Porge',
    lat: 44.8922,
    lon: -1.2135,
    orientation: 'Ouest · Houle Atlantique',
    licenseCredit: 'Skaping · Médoc Plein Sud (flux officiel)',
  },
  {
    url: 'https://www.skaping.com/parentis-en-born/port',
    title: 'Parentis-en-Born · Lac de Biscarrosse & Port',
    provider: 'Skaping',
    city: 'Parentis-en-Born',
    lat: 44.3496,
    lon: -1.0942,
    orientation: 'Ouest · Grand Lac de Biscarrosse',
    licenseCredit: 'Skaping · Grands Lacs / Parentis-en-Born (flux officiel)',
  },
  // Pays Basque
  {
    url: 'https://www.skaping.com/hendaye/abbadia',
    title: 'Hendaye · Grande Plage, Abbadia & Cap Figuier',
    provider: 'Skaping',
    city: 'Hendaye',
    lat: 43.3742,
    lon: -1.7511,
    orientation: 'Nord-Ouest · Golfe de Gascogne',
    licenseCredit: 'Skaping · Ville d’Hendaye (flux officiel)',
  },
  // Occitanie / Méditerranée Ouest
  {
    url: 'https://www.tourisme-collioure.com/pratique/webcam/',
    title: 'Collioure · Baie & Château Royal',
    provider: 'Viewsurf / OT Collioure',
    city: 'Collioure',
    lat: 42.5256,
    lon: 3.0847,
    orientation: 'Est · Méditerranée',
    licenseCredit: 'Office de Tourisme de Collioure · Viewsurf',
  },
  {
    url: 'https://www.skaping.com/le-barcares/dosses',
    title: 'Le Barcarès · Les Dosses & Étang de Leucate',
    provider: 'Skaping',
    city: 'Le Barcarès',
    lat: 42.8235,
    lon: 3.0355,
    orientation: 'Nord-Ouest · Spot glisse & Méditerranée',
    licenseCredit: 'Skaping · Ville du Barcarès (flux officiel)',
  },
  {
    url: 'https://www.skaping.com/narbonne/plage',
    title: 'Narbonne-Plage · Front de mer & Port',
    provider: 'Skaping',
    city: 'Narbonne-Plage',
    lat: 43.1643,
    lon: 3.1665,
    orientation: 'Sud-Est · Golfe du Lion',
    licenseCredit: 'Skaping · Ville de Narbonne (flux officiel)',
  },
  {
    url: 'https://www.skaping.com/gruissan/plagedeschalets',
    title: 'Gruissan · Plage des Chalets (panoramique)',
    provider: 'Skaping',
    city: 'Gruissan',
    lat: 43.0955,
    lon: 3.1066,
    orientation: 'Sud-Est · Golfe du Lion',
    licenseCredit: 'Skaping · Ville de Gruissan (flux officiel)',
  },
  {
    url: 'https://www.skaping.com/gruissan/capitainerie',
    title: 'Gruissan · Port & Capitainerie',
    provider: 'Skaping',
    city: 'Gruissan',
    lat: 43.1067,
    lon: 3.0972,
    orientation: 'Sud · Bassin & Mer',
    licenseCredit: 'Skaping · Port de Gruissan (flux officiel)',
  },
  {
    url: 'https://www.skaping.com/beziers/valras/plage',
    title: 'Valras-Plage · Grande Plage (panoramique 360°)',
    provider: 'Skaping',
    city: 'Valras-Plage',
    lat: 43.2463,
    lon: 3.2932,
    orientation: 'Sud-Est · Méditerranée',
    licenseCredit: 'Skaping · Béziers Méditerranée (flux officiel)',
  },
  {
    url: 'https://www.skaping.com/beziers/valras/plage/video',
    title: 'Valras-Plage · Front de mer (direct)',
    provider: 'Skaping',
    city: 'Valras-Plage',
    lat: 43.2459,
    lon: 3.2921,
    orientation: 'Sud · Plage de Valras',
    licenseCredit: 'Skaping · Béziers Méditerranée (flux officiel)',
  },
  // Provence & Côte d'Azur
  {
    url: 'https://www.skaping.com/marseille/world-trade-center',
    title: 'Marseille · Vieux-Port, Rade & Îles du Frioul',
    provider: 'Skaping',
    city: 'Marseille',
    lat: 43.2965,
    lon: 5.3698,
    orientation: 'Ouest · Rade de Marseille',
    licenseCredit: 'Skaping · Ville de Marseille (flux officiel)',
  },
  {
    url: 'https://www.skaping.com/saint-cyr-sur-mer',
    title: 'Saint-Cyr-sur-Mer · Plage des Lecques (360°)',
    provider: 'Skaping',
    city: 'Saint-Cyr-sur-Mer',
    lat: 43.1753,
    lon: 5.6991,
    orientation: 'Sud-Ouest · Baie des Lecques',
    licenseCredit: 'Skaping · Ville de Saint-Cyr-sur-Mer (flux officiel)',
  },
  {
    url: 'https://www.skaping.com/ile-des-embiez',
    title: 'Six-Fours · Île des Embiez & Bandol (360°)',
    provider: 'Skaping',
    city: 'Île des Embiez',
    lat: 43.0764,
    lon: 5.7852,
    orientation: '360° · Le Brusc, Bandol & Large',
    licenseCredit: 'Skaping · Îles Paul Ricard / Embiez (flux officiel)',
  },
  {
    url: 'https://www.skaping.com/toulon/port',
    title: 'Toulon · Rade & Port',
    provider: 'Skaping',
    city: 'Toulon',
    lat: 43.1185,
    lon: 5.9323,
    orientation: 'Sud · Rade de Toulon',
    licenseCredit: 'Skaping · Ville de Toulon (flux officiel)',
  },
  {
    url: 'https://www.skaping.com/port-grimaud/capitainerie',
    title: 'Port Grimaud · Golfe de Saint-Tropez',
    provider: 'Skaping',
    city: 'Grimaud',
    lat: 43.2724,
    lon: 6.583,
    orientation: 'Est · Golfe de Saint-Tropez',
    licenseCredit: 'Skaping · Port Grimaud (flux officiel)',
  },
  {
    url: 'https://www.skaping.com/menton/plagedessablettes/video',
    title: 'Menton · Plage des Sablettes & Baie',
    provider: 'Skaping',
    city: 'Menton',
    lat: 43.7764,
    lon: 7.5044,
    orientation: 'Sud-Est · Côte d’Azur',
    licenseCredit: 'Skaping · Ville de Menton (flux officiel)',
  },
  // Plage lacustre (Léman)
  {
    url: 'https://www.skaping.com/excenevex/plage',
    title: 'Excenevex · Grande Plage du Lac Léman',
    provider: 'Skaping',
    city: 'Excenevex',
    lat: 46.3574,
    lon: 6.3572,
    orientation: 'Nord · Lac Léman',
    licenseCredit: 'Skaping · Commune d’Excenevex (flux officiel)',
  },
];

const OFFICIAL_PORTALS_BY_SPOT: Record<string, { url: string; label: string }> = {
  'malo-dunkerque-touquet': {
    url: 'https://www.letouquet.com/webcams/',
    label: 'Webcams officielles · Le Touquet & Côte d’Opale',
  },
  'baie-somme-dieppe-etretat': {
    url: 'https://www.skaping.com/etretat/falaises',
    label: 'Webcam officielle · Étretat & Côte d’Albâtre',
  },
  'deauville-trouville-cabourg-granville': {
    url: 'https://www.indeauville.fr/',
    label: 'Webcams officielles · Deauville & Côte Fleurie',
  },
  'saint-malo-dinard-cancale': {
    url: 'https://www.saint-malo-tourisme.com/',
    label: 'Webcams officielles · Saint-Malo & Côte d’Émeraude',
  },
  'perros-roscoff-brest-crozon': {
    url: 'https://www.bretagne-cotedegranitrose.com/',
    label: 'Webcams officielles · Côte de Granit Rose & Finistère Nord',
  },
  'benodet-concarneau-quiberon-carnac': {
    url: 'https://www.skaping.com/quiberon/panoramique',
    label: 'Webcams officielles · Quiberon & Bretagne Sud',
  },
  'la-baule-pornic-noirmoutier-sables': {
    url: 'https://www.skaping.com/LaBaule/plage',
    label: 'Webcams officielles · Baie de La Baule & Pornichet',
  },
  'la-rochelle-re-oleron-royan': {
    url: 'https://www.skaping.com/larochelle',
    label: 'Webcams officielles · La Rochelle & Île de Ré',
  },
  'soulac-lacanau-arcachon-biscarrosse': {
    url: 'https://www.arcachon.com/',
    label: 'Webcams officielles · Bassin d’Arcachon & Landes Nord',
  },
  'hossegor-capbreton-biarritz-st-jean-luz': {
    url: 'https://www.skaping.com/hendaye/abbadia',
    label: 'Webcams officielles · Côte Basque & Hendaye',
  },
  'collioure-argeles-leucate-narbonne': {
    url: 'https://www.tourisme-collioure.com/pratique/webcam/',
    label: 'Webcams officielles · Collioure & Narbonne-Plage',
  },
  'cap-dagde-sete-palavas-grande-motte-grau': {
    url: 'https://www.capdagde.com/',
    label: 'Webcams officielles · Cap d’Agde & Golfe du Lion',
  },
  'marseille-cassis-ciotat-bandol-hyeres': {
    url: 'https://www.skaping.com/marseille/world-trade-center',
    label: 'Webcams officielles · Marseille, Saint-Cyr & Toulon',
  },
  'lavandou-st-tropez-frejus-cannes-nice-menton': {
    url: 'https://www.skaping.com/menton/plagedessablettes/video',
    label: 'Webcams officielles · Port Grimaud, Côte d’Azur & Menton',
  },
  'corse-palombaggia-bonifacio-ajaccio-calvi': {
    url: 'https://www.balagne-corsica.com/',
    label: 'Webcams officielles · Corse & Balagne',
  },
};

const haversineKm = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const r = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const beachWebcamCache = new Map<string, { fetchedAt: number; payload: any }>();
const individualCamCache = new Map<string, { checkedAt: number; item: Omit<BeachWebcamServerItem, 'distanceKm'> | null }>();
const MAX_CACHE_ENTRIES = 160;
const MAX_CAM_CACHE_ENTRIES = 600;

let veCatalogState: { fetchedAt: number; items: DynamicVeWebcamEntry[]; pending: Promise<DynamicVeWebcamEntry[]> | null } = {
  fetchedAt: 0,
  items: [],
  pending: null,
};

const setBoundedCache = <T>(map: Map<string, T>, max: number, key: string, value: T) => {
  if (map.size >= max) {
    const oldestKey = map.keys().next().value;
    if (oldestKey) map.delete(oldestKey);
  }
  map.set(key, value);
};

const fetchJsonSafe = async (url: string, timeoutMs = 5500, headers?: Record<string, string>) => {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Mozilla/5.0 (compatible; InstantMeteo/2.6)',
        ...(headers || {}),
      },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
};

const extractAgeMinutes = (isoOrNull: string | null): number | null => {
  if (!isoOrNull) return null;
  const ts = Date.parse(isoOrNull);
  if (!Number.isFinite(ts)) return null;
  return Math.max(0, Math.round((Date.now() - ts) / 60000));
};

const extractTimestampFromUrl = (imgUrl: string | null): { updatedAt: string | null; ageMinutes: number | null } => {
  if (!imgUrl) return { updatedAt: null, ageMinutes: null };
  const skMatch = imgUrl.match(/\/(\d{4})\/(\d{2})\/(\d{2})\/(?:(?:large|medium|original|full)\/)?(\d{2})-(\d{2})\.(?:jpg|jpeg|png)/i);
  if (skMatch) {
    const iso = `${skMatch[1]}-${skMatch[2]}-${skMatch[3]}T${skMatch[4]}:${skMatch[5]}:00Z`;
    return { updatedAt: iso, ageMinutes: extractAgeMinutes(iso) };
  }
  return { updatedAt: null, ageMinutes: null };
};

const decodeHtmlEntities = (s: string) =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');

async function runWithConcurrency<T, R>(items: T[], concurrency: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let nextIdx = 0;
  const worker = async () => {
    while (nextIdx < items.length) {
      const idx = nextIdx++;
      results[idx] = await fn(items[idx], idx);
    }
  };
  const workers = Array.from({ length: Math.min(concurrency, Math.max(1, items.length)) }, () => worker());
  await Promise.all(workers);
  return results;
}

const VE_EXCLUDED_RE =
  /bison-fute|autoroute|rocade|peripherique|bretelle|echangeur|peage|taxiway|aero-|aerodrome|aeroport|tunnel|viaduc|dirno|dirif|dirce|dirso|dirmed|diro|dir-|([/-][an]\d{1,3}(?:[/-]|$))|(\b[an]\d{1,3}\b)|rn\d|rd\d|trafic|traffic|circulation|parking|chantier|piste|ski|station-de-ski|neige|golf|piscine|zoo|nid|cigogne|faucon|interieur|aquarium|skylinewebcams|\/skyline-|lily-of-the-valley|youtube\.com|youtu\.be|dailymotion|trinum\.com|earthcam\.com/i;

const VE_COASTAL_PRIORITY_RE =
  /plage|beach|port|baie|bay|mer|ocean|océan|cote|côte|cap|ile|île|pointe|jetee|jetée|phare|digue|rade|golfe|calanque|corniche|estuaire|kite|surf|nautic|voile|lagune|promenade|front-de-mer|littoral|quai|marina|dunes?|crique|anse/i;

const extractVeItemsArray = (html: string): any[] => {
  const anchor = html.indexOf('"pays":"France"');
  if (anchor < 0) return [];
  const arrStart = html.lastIndexOf('[{', anchor);
  if (arrStart < 0) return [];
  let depth = 0;
  let end = -1;
  let inStr = false;
  let esc = false;
  for (let i = arrStart; i < html.length; i++) {
    const ch = html[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
    } else {
      if (ch === '"') inStr = true;
      else if (ch === '[') depth++;
      else if (ch === ']') {
        depth--;
        if (depth === 0) {
          end = i + 1;
          break;
        }
      }
    }
  }
  if (end <= arrStart) return [];
  try {
    const parsed = JSON.parse(html.slice(arrStart, end));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const loadVisionEnvCatalog = async (): Promise<DynamicVeWebcamEntry[]> => {
  const now = Date.now();
  if (veCatalogState.items.length > 0 && now - veCatalogState.fetchedAt < VE_CATALOG_TTL_MS) {
    return veCatalogState.items;
  }
  if (veCatalogState.pending) {
    return veCatalogState.pending;
  }

  veCatalogState.pending = (async () => {
    try {
      const res = await fetch('https://www.vision-environnement.com/livecams/mapindex.php?lang=fr', {
        signal: AbortSignal.timeout(12000),
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; InstantMeteo/2.6)',
          Accept: 'text/html',
        },
      });
      if (!res.ok) return veCatalogState.items;
      const html = await res.text();
      const rawItems = extractVeItemsArray(html);
      const cleaned: DynamicVeWebcamEntry[] = [];
      const seenUrls = new Set<string>();

      for (const raw of rawItems) {
        const lat = Number(raw?.lat);
        const lon = Number(raw?.lon);
        const pays = String(raw?.pays || '');
        const imageUrl = typeof raw?.image === 'string' ? raw.image.trim() : '';
        const pageUrl = typeof raw?.url === 'string' ? raw.url.trim() : '';
        const liveUrl = typeof raw?.live === 'string' ? raw.live.trim() : null;
        const name = String(raw?.name || '').trim();
        const id = String(raw?.id || '').trim();
        const region = String(raw?.region || '').trim();

        if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
        // France métropolitaine + Corse + Monaco / frontières littorales proches
        const isFranceOrBorder =
          pays === 'France' ||
          pays === 'Monaco' ||
          (lat >= 41.2 && lat <= 51.2 && lon >= -5.3 && lon <= 9.7 && /espagne|italie|belgique|monaco|spain|italy|belgium/i.test(pays));
        if (!isFranceOrBorder) continue;
        if (!imageUrl || !/^https:\/\//i.test(imageUrl)) continue;
        if (!pageUrl || !/^https:\/\//i.test(pageUrl)) continue;

        const hay = `${name} ${id} ${pageUrl} ${liveUrl || ''} ${imageUrl}`;
        if (VE_EXCLUDED_RE.test(hay)) continue;

        const allowedImgHost = /vision-environnement\.com|backend\.roundshot\.com|ipcamlive\.com/i.test(imageUrl);
        if (!allowedImgHost) continue;

        const dedupKey = imageUrl.toLowerCase();
        if (seenUrls.has(dedupKey)) continue;
        seenUrls.add(dedupKey);

        const isRoundshot = /roundshot\.com/i.test(imageUrl) || /roundshot\.com/i.test(liveUrl || '');
        const isCoastalPriority = VE_COASTAL_PRIORITY_RE.test(`${name} ${id} ${pageUrl}`);

        // Nettoyer le libellé lisible depuis id si le nom est trop générique
        let prettyTitle = name;
        const idClean = id.replace(/[-_]+/g, ' ').trim();
        if (idClean && !name.toLowerCase().includes(idClean.toLowerCase()) && idClean.length > name.length + 2) {
          const formattedId = idClean.replace(/\b\w/g, (c) => c.toUpperCase());
          prettyTitle = `${name} · ${formattedId.replace(new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*`, 'i'), '').trim()}`.replace(/\s*·\s*$/, '');
        }

        cleaned.push({
          id,
          name: prettyTitle || name || id,
          city: name || region || 'Littoral',
          lat,
          lon,
          pageUrl,
          liveUrl: liveUrl && /^https:\/\//i.test(liveUrl) ? liveUrl : null,
          imageUrl,
          region,
          isRoundshot,
          isCoastalPriority,
        });
      }

      veCatalogState.items = cleaned;
      veCatalogState.fetchedAt = Date.now();
      return cleaned;
    } catch {
      return veCatalogState.items;
    } finally {
      veCatalogState.pending = null;
    }
  })();

  return veCatalogState.pending;
};

const resolveDirectWebcamPage = async (
  entry: CoastalWebcamEntry,
  distanceKm: number,
  idx: number
): Promise<BeachWebcamServerItem | null> => {
  const cacheKey = `direct:${entry.url}`;
  const now = Date.now();
  const cached = individualCamCache.get(cacheKey);
  if (cached) {
    const ttl = cached.item ? CAM_OK_CACHE_TTL_MS : CAM_BAD_CACHE_TTL_MS;
    if (now - cached.checkedAt < ttl) {
      return cached.item ? { ...cached.item, distanceKm: Number(distanceKm.toFixed(1)) } : null;
    }
  }

  try {
    const res = await fetch(entry.url, {
      signal: AbortSignal.timeout(5000),
      cache: 'no-store',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; InstantMeteo/2.6)',
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    if (!res.ok) {
      setBoundedCache(individualCamCache, MAX_CAM_CACHE_ENTRIES, cacheKey, { checkedAt: now, item: null });
      return null;
    }
    const finalUrl = res.url || entry.url;
    const html = (await res.text()).slice(0, 320000);

    const ogImgMatch =
      html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ||
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i) ||
      html.match(/<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i);
    let previewUrl: string | null = ogImgMatch ? decodeHtmlEntities(ogImgMatch[1].trim()) : null;

    if (previewUrl && !/^https?:\/\//i.test(previewUrl)) {
      try {
        previewUrl = new URL(previewUrl, finalUrl).toString();
      } catch {
        previewUrl = null;
      }
    }

    if (
      previewUrl &&
      /about\.skaping\.com|MOCKUP_CAROUSSEL|skaping\.com\/images\/|logo|favicon|placeholder|default/i.test(previewUrl)
    ) {
      previewUrl = null;
    }

    let embedUrl: string | null = null;
    if (/skaping\.com\/[^/]+/i.test(finalUrl)) {
      if (previewUrl || !/fournisseur et diffuseur/i.test(html)) {
        embedUrl = finalUrl;
      }
    }
    const iframeMatch = html.match(
      /<iframe[^>]+src=["'](https:\/\/[^"']*(?:skaping|viewsurf|roundshot|webcam-hd|vision-environnement|panomax)[^"']*)["']/i
    );
    if (iframeMatch && !embedUrl) {
      embedUrl = decodeHtmlEntities(iframeMatch[1].trim());
    }

    if (!previewUrl) {
      const directImgMatch = html.match(/https:\/\/(?:skaping\.s3[^"' <>]+|skaping2\.quanteec\.com[^"' <>]+|pv\.viewsurf\.com[^"' <>]+)\.(?:jpg|jpeg|png)/i);
      if (directImgMatch) {
        previewUrl = decodeHtmlEntities(directImgMatch[0]);
      }
    }

    if (!previewUrl && !embedUrl) {
      setBoundedCache(individualCamCache, MAX_CAM_CACHE_ENTRIES, cacheKey, { checkedAt: now, item: null });
      return null;
    }

    const timing = extractTimestampFromUrl(previewUrl);
    if (timing.ageMinutes !== null && timing.ageMinutes > MAX_STALE_MINUTES) {
      setBoundedCache(individualCamCache, MAX_CAM_CACHE_ENTRIES, cacheKey, { checkedAt: now, item: null });
      return null;
    }

    const ogTitleMatch =
      html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
      html.match(/<title>([^<]+)<\/title>/i);
    const parsedTitle = ogTitleMatch
      ? decodeHtmlEntities(ogTitleMatch[1])
          .replace(/^Webcam\s*[-–|]\s*/i, '')
          .replace(/\s*[-–|]\s*(Skaping|Roundshot|Viewsurf).*$/i, '')
          .trim()
      : '';

    const baseItem: Omit<BeachWebcamServerItem, 'distanceKm'> = {
      id: `beach-official-${idx}-${Buffer.from(finalUrl).toString('base64url').slice(0, 14)}`,
      title: entry.title || parsedTitle || 'Webcam côtière',
      provider: entry.provider,
      orientation: entry.orientation || null,
      spotLabel: entry.city || parsedTitle || null,
      previewUrl,
      fullUrl: previewUrl,
      playerUrl: finalUrl,
      embedUrl: embedUrl && /^https:\/\//i.test(embedUrl) ? embedUrl : null,
      updatedAt: timing.updatedAt,
      ageMinutes: timing.ageMinutes,
      licenseCredit: entry.licenseCredit,
      nature: embedUrl ? 'PANORAMA_EMBED' : 'WEBCAM_LIVE',
    };

    setBoundedCache(individualCamCache, MAX_CAM_CACHE_ENTRIES, cacheKey, { checkedAt: now, item: baseItem });
    return { ...baseItem, distanceKm: Number(distanceKm.toFixed(1)) };
  } catch {
    return null;
  }
};

const verifyDynamicVeWebcam = async (
  entry: DynamicVeWebcamEntry,
  distanceKm: number
): Promise<BeachWebcamServerItem | null> => {
  const cacheKey = `ve:${entry.imageUrl}`;
  const now = Date.now();
  const cached = individualCamCache.get(cacheKey);
  if (cached) {
    const ttl = cached.item ? CAM_OK_CACHE_TTL_MS : CAM_BAD_CACHE_TTL_MS;
    if (now - cached.checkedAt < ttl) {
      return cached.item ? { ...cached.item, distanceKm: Number(distanceKm.toFixed(1)) } : null;
    }
  }

  try {
    const head = await fetch(entry.imageUrl, {
      method: 'HEAD',
      signal: AbortSignal.timeout(4000),
      cache: 'no-store',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; InstantMeteo/2.6)',
      },
    });
    if (!head.ok) {
      if (head.status === 404 || head.status === 410 || head.status === 403) {
        setBoundedCache(individualCamCache, MAX_CAM_CACHE_ENTRIES, cacheKey, { checkedAt: now, item: null });
      }
      return null;
    }
    const contentType = head.headers.get('content-type') || '';
    if (contentType && !/^image\//i.test(contentType)) {
      setBoundedCache(individualCamCache, MAX_CAM_CACHE_ENTRIES, cacheKey, { checkedAt: now, item: null });
      return null;
    }

    const lastModified = head.headers.get('last-modified');
    let updatedAt: string | null = null;
    let ageMinutes: number | null = null;
    if (lastModified) {
      const ts = Date.parse(lastModified);
      if (Number.isFinite(ts)) {
        updatedAt = new Date(ts).toISOString();
        ageMinutes = Math.max(0, Math.round((now - ts) / 60000));
        if (ageMinutes > MAX_STALE_MINUTES) {
          setBoundedCache(individualCamCache, MAX_CAM_CACHE_ENTRIES, cacheKey, { checkedAt: now, item: null });
          return null;
        }
      }
    }

    const embedAllowed =
      entry.liveUrl &&
      /^https:\/\/(?:www\.vision-environnement\.com\/live\/player\/|[a-z0-9-]+\.roundshot\.com)/i.test(entry.liveUrl)
        ? entry.liveUrl
        : null;

    const baseItem: Omit<BeachWebcamServerItem, 'distanceKm'> = {
      id: `beach-ve-${Buffer.from(entry.id || entry.imageUrl).toString('base64url').slice(0, 14)}`,
      title: entry.name,
      provider: entry.isRoundshot ? 'Roundshot 360°' : 'Vision-Environnement',
      orientation: entry.region || null,
      spotLabel: entry.city || null,
      previewUrl: entry.imageUrl,
      fullUrl: entry.imageUrl,
      playerUrl: entry.pageUrl,
      embedUrl: embedAllowed,
      updatedAt,
      ageMinutes,
      licenseCredit: entry.isRoundshot
        ? `Roundshot 360° · via Vision-Environnement (${entry.city})`
        : `Vision-Environnement · Flux public (${entry.city})`,
      nature: embedAllowed ? 'PANORAMA_EMBED' : 'WEBCAM_LIVE',
    };

    setBoundedCache(individualCamCache, MAX_CAM_CACHE_ENTRIES, cacheKey, { checkedAt: now, item: baseItem });
    return { ...baseItem, distanceKm: Number(distanceKm.toFixed(1)) };
  } catch {
    return null;
  }
};

export function registerBeachProxyRoutes(app: Express) {
  app.get('/api/beach/webcams', async (req, res) => {
    try {
      res.setHeader('Cache-Control', 'no-store, max-age=0');
      const force = req.query.force === '1' || req.query.force === 'true';
      const lat = Number(req.query.lat);
      const lon = Number(req.query.lon);
      const rawRadius = Number(req.query.radiusKm);
      const radiusKm = Number.isFinite(rawRadius) && rawRadius >= 5 && rawRadius <= 120 ? rawRadius : 30;
      const spotId = String(req.query.spotId || '').trim();
      const spotName = String(req.query.name || 'Plage').trim();

      if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
        return res.status(400).json({ error: 'Coordonnées invalides' });
      }

      const cacheKey = `${spotId || 'custom'}:${lat.toFixed(2)}:${lon.toFixed(2)}:r${radiusKm}`;
      const now = Date.now();
      const cached = beachWebcamCache.get(cacheKey);
      if (!force && cached && now - cached.fetchedAt < REQUEST_CACHE_TTL_MS) {
        return res.json(cached.payload);
      }

      const portal = OFFICIAL_PORTALS_BY_SPOT[spotId] || null;
      const windyMapUrl = `https://www.windy.com/-Webcams/webcams?webcams,${lat.toFixed(3)},${lon.toFixed(3)},11`;
      const windyKey = process.env.WINDY_API_KEY?.trim();

      const veCatalog = await loadVisionEnvCatalog();

      const scoredStatic = ALL_VERIFIED_BEACH_WEBCAMS.map((entry) => ({
        kind: 'static' as const,
        entry,
        distanceKm: haversineKm(lat, lon, entry.lat, entry.lon),
        coastalPriority: true,
      })).sort((a, b) => a.distanceKm - b.distanceKm);

      const scoredDynamic = veCatalog
        .map((entry) => ({
          kind: 've' as const,
          entry,
          distanceKm: haversineKm(lat, lon, entry.lat, entry.lon),
          coastalPriority: entry.isCoastalPriority,
        }))
        .sort((a, b) => a.distanceKm - b.distanceKm);

      const staticInRadius = scoredStatic.filter((x) => x.distanceKm <= radiusKm);
      // Prioriser les webcams réellement côtières/plage/port si très nombreuses dans le rayon
      const dynamicInRadius = scoredDynamic
        .filter((x) => x.distanceKm <= radiusKm)
        .sort((a, b) => {
          const distDiff = a.distanceKm - b.distanceKm;
          if (Math.abs(distDiff) <= 8 && a.coastalPriority !== b.coastalPriority) {
            return a.coastalPriority ? -1 : 1;
          }
          return distDiff;
        });

      const mergedCandidates = [
        ...staticInRadius,
        ...dynamicInRadius,
      ]
        .sort((a, b) => {
          const distDiff = a.distanceKm - b.distanceKm;
          if (Math.abs(distDiff) <= 5 && a.kind !== b.kind) {
            return a.kind === 'static' ? -1 : 1;
          }
          return distDiff;
        })
        .slice(0, MAX_CANDIDATES_PER_REQUEST);

      const [windyRes, resolvedList] = await Promise.all([
        windyKey
          ? fetchJsonSafe(
              `https://api.windy.com/webcams/api/v3/webcams?nearby=${lat},${lon},${Math.round(radiusKm)}&limit=30&include=images,location,player,urls`,
              6500,
              { 'x-windy-api-key': windyKey }
            )
          : Promise.resolve(null),
        mergedCandidates.length > 0
          ? runWithConcurrency(mergedCandidates, RESOLVE_CONCURRENCY, (item, idx) =>
              item.kind === 'static'
                ? resolveDirectWebcamPage(item.entry, item.distanceKm, idx)
                : verifyDynamicVeWebcam(item.entry, item.distanceKm)
            )
          : Promise.resolve([]),
      ]);

      const webcams: BeachWebcamServerItem[] = [];
      const seenKeys = new Set<string>();
      const seenImgKeys = new Set<string>();

      const pushUnique = (cam: BeachWebcamServerItem) => {
        const key = (cam.playerUrl || cam.title).toLowerCase().trim();
        const imgKey = (cam.previewUrl || '').split('?')[0].toLowerCase().trim();
        if (seenKeys.has(key)) return;
        if (imgKey && seenImgKeys.has(imgKey)) return;
        seenKeys.add(key);
        if (imgKey) seenImgKeys.add(imgKey);
        webcams.push(cam);
      };

      for (const item of resolvedList) {
        if (item) pushUnique(item);
      }

      const windyList = Array.isArray(windyRes?.webcams) ? windyRes.webcams : [];
      for (const cam of windyList) {
        const cLat = Number(cam?.location?.latitude);
        const cLon = Number(cam?.location?.longitude);
        const distKm =
          Number.isFinite(cLat) && Number.isFinite(cLon)
            ? Number(haversineKm(lat, lon, cLat, cLon).toFixed(1))
            : null;
        if (distKm !== null && distKm > radiusKm) continue;
        const preview = cam?.images?.current?.preview || cam?.images?.daylight?.preview || null;
        const full = cam?.images?.current?.thumbnail || preview;
        const playerUrl = cam?.player?.live || cam?.player?.day || cam?.urls?.detail || null;
        const updatedIso = cam?.lastUpdatedOn || null;
        pushUnique({
          id: `windy-beach-${cam.webcamId}`,
          title: cam.title || `Webcam ${spotName}`,
          provider: 'Windy Webcams',
          orientation: cam?.location?.city || null,
          spotLabel: cam?.location?.region || null,
          distanceKm: distKm,
          previewUrl: preview,
          fullUrl: full,
          playerUrl,
          embedUrl: playerUrl && /^https:\/\//i.test(playerUrl) ? playerUrl : null,
          updatedAt: updatedIso,
          ageMinutes: extractAgeMinutes(updatedIso),
          licenseCredit: 'Webcams by Windy.com · API officielle',
          nature: 'WEBCAM_LIVE',
        });
      }

      webcams.sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
      const withinRadiusCount = webcams.length;

      let nearestFallback: { spotId: string; name: string; distanceKm: number } | null = null;
      if (webcams.length === 0) {
        const fallbackCandidates = [...scoredStatic.slice(0, 4), ...scoredDynamic.slice(0, 6)]
          .sort((a, b) => a.distanceKm - b.distanceKm)
          .slice(0, 6);
        const fallbackResolved = await runWithConcurrency(fallbackCandidates, 3, (cand, idx) =>
          cand.kind === 'static'
            ? resolveDirectWebcamPage(cand.entry, cand.distanceKm, idx)
            : verifyDynamicVeWebcam(cand.entry, cand.distanceKm)
        );
        for (const r of fallbackResolved) {
          if (r) {
            pushUnique(r);
            if (webcams.length >= 4) break;
          }
        }
        if (webcams.length > 0) {
          const first = webcams[0];
          nearestFallback = {
            spotId: (first.spotLabel || 'littoral').toLowerCase().replace(/[^a-z0-9]+/g, '-'),
            name: first.spotLabel || first.title.split('·')[0].trim(),
            distanceKm: Math.round(first.distanceKm ?? 0),
          };
        }
      }

      const providerCounts: Record<string, number> = {};
      for (const cam of webcams) {
        providerCounts[cam.provider] = (providerCounts[cam.provider] || 0) + 1;
      }

      const payload = {
        available: webcams.length > 0,
        status:
          withinRadiusCount > 0
            ? 'OK'
            : nearestFallback
              ? 'NEAREST_FALLBACK'
              : portal?.url
                ? 'OFFICIAL_LINK_ONLY'
                : 'MAP_ONLY',
        radiusKm,
        withinRadiusCount,
        totalCatalogCount: ALL_VERIFIED_BEACH_WEBCAMS.length + veCatalog.length,
        providerCounts,
        reason:
          withinRadiusCount > 0
            ? `${withinRadiusCount} webcam(s) publique(s) légale(s) vérifiée(s) dans un rayon de ${radiusKm} km.`
            : nearestFallback
              ? `Aucune webcam publique intégrée dans un rayon de ${radiusKm} km : affichage des plages équipées les plus proches (${nearestFallback.name}, dès ~${nearestFallback.distanceKm} km).`
              : `Aucune webcam directe intégrée dans un rayon de ${radiusKm} km : consultez le portail officiel ou la carte Windy Webcams.`,
        officialPortalUrl: portal?.url || null,
        officialPortalLabel: portal?.label || null,
        windyMapUrl,
        windyApiConfigured: Boolean(windyKey),
        nearestFallback,
        webcams,
      };

      setBoundedCache(beachWebcamCache, MAX_CACHE_ENTRIES, cacheKey, { fetchedAt: now, payload });
      return res.json(payload);
    } catch (err) {
      console.error('[BeachProxy] Erreur /api/beach/webcams:', err);
      const lat = Number(req.query.lat) || 46.5;
      const lon = Number(req.query.lon) || -1.5;
      return res.json({
        available: false,
        status: 'UNAVAILABLE',
        radiusKm: 30,
        withinRadiusCount: 0,
        totalCatalogCount: ALL_VERIFIED_BEACH_WEBCAMS.length,
        providerCounts: {},
        reason: 'Flux webcams momentanément indisponibles.',
        officialPortalUrl: null,
        officialPortalLabel: null,
        windyMapUrl: `https://www.windy.com/-Webcams/webcams?webcams,${lat.toFixed(3)},${lon.toFixed(3)},11`,
        windyApiConfigured: false,
        nearestFallback: null,
        webcams: [],
      });
    }
  });
}
