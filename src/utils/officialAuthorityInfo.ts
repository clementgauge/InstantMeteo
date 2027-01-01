export interface FrenchDepartmentAuthority {
  code: string;
  name: string;
  region: string;
  prefectureTitle: string;
  prefectureUrl: string;
  meteoFranceSlug: string;
  vigilanceUrl: string;
  isCoastal?: boolean;
  isMountain?: boolean;
  maritimePrefecture?: string;
}

const DEPT_DATA: Array<[string, string, string, string, boolean?, boolean?, string?]> = [
  ['01', 'Ain', 'Auvergne-Rhône-Alpes', 'ain', false, true],
  ['02', 'Aisne', 'Hauts-de-France', 'aisne'],
  ['03', 'Allier', 'Auvergne-Rhône-Alpes', 'allier'],
  ['04', 'Alpes-de-Haute-Provence', 'Provence-Alpes-Côte d’Azur', 'alpes-de-haute-provence', false, true],
  ['05', 'Hautes-Alpes', 'Provence-Alpes-Côte d’Azur', 'hautes-alpes', false, true],
  ['06', 'Alpes-Maritimes', 'Provence-Alpes-Côte d’Azur', 'alpes-maritimes', true, true, 'Préfecture maritime de la Méditerranée'],
  ['07', 'Ardèche', 'Auvergne-Rhône-Alpes', 'ardeche', false, true],
  ['08', 'Ardennes', 'Grand Est', 'ardennes'],
  ['09', 'Ariège', 'Occitanie', 'ariege', false, true],
  ['10', 'Aube', 'Grand Est', 'aube'],
  ['11', 'Aude', 'Occitanie', 'aude', true, false, 'Préfecture maritime de la Méditerranée'],
  ['12', 'Aveyron', 'Occitanie', 'aveyron', false, true],
  ['13', 'Bouches-du-Rhône', 'Provence-Alpes-Côte d’Azur', 'bouches-du-rhone', true, false, 'Préfecture maritime de la Méditerranée'],
  ['14', 'Calvados', 'Normandie', 'calvados', true, false, 'Préfecture maritime de la Manche et de la mer du Nord'],
  ['15', 'Cantal', 'Auvergne-Rhône-Alpes', 'cantal', false, true],
  ['16', 'Charente', 'Nouvelle-Aquitaine', 'charente'],
  ['17', 'Charente-Maritime', 'Nouvelle-Aquitaine', 'charente-maritime', true, false, 'Préfecture maritime de l’Atlantique'],
  ['18', 'Cher', 'Centre-Val de Loire', 'cher'],
  ['19', 'Corrèze', 'Nouvelle-Aquitaine', 'correze'],
  ['2A', 'Corse-du-Sud', 'Corse', 'corse-du-sud', true, true, 'Préfecture maritime de la Méditerranée'],
  ['2B', 'Haute-Corse', 'Corse', 'haute-corse', true, true, 'Préfecture maritime de la Méditerranée'],
  ['21', 'Côte-d’Or', 'Bourgogne-Franche-Comté', 'cote-d-or'],
  ['22', 'Côtes-d’Armor', 'Bretagne', 'cotes-d-armor', true, false, 'Préfecture maritime de l’Atlantique'],
  ['23', 'Creuse', 'Nouvelle-Aquitaine', 'creuse'],
  ['24', 'Dordogne', 'Nouvelle-Aquitaine', 'dordogne'],
  ['25', 'Doubs', 'Bourgogne-Franche-Comté', 'doubs', false, true],
  ['26', 'Drôme', 'Auvergne-Rhône-Alpes', 'drome', false, true],
  ['27', 'Eure', 'Normandie', 'eure'],
  ['28', 'Eure-et-Loir', 'Centre-Val de Loire', 'eure-et-loir'],
  ['29', 'Finistère', 'Bretagne', 'finistere', true, false, 'Préfecture maritime de l’Atlantique'],
  ['30', 'Gard', 'Occitanie', 'gard', true, false, 'Préfecture maritime de la Méditerranée'],
  ['31', 'Haute-Garonne', 'Occitanie', 'haute-garonne', false, true],
  ['32', 'Gers', 'Occitanie', 'gers'],
  ['33', 'Gironde', 'Nouvelle-Aquitaine', 'gironde', true, false, 'Préfecture maritime de l’Atlantique'],
  ['34', 'Hérault', 'Occitanie', 'herault', true, false, 'Préfecture maritime de la Méditerranée'],
  ['35', 'Ille-et-Vilaine', 'Bretagne', 'ille-et-vilaine', true, false, 'Préfecture maritime de la Manche et de la mer du Nord'],
  ['36', 'Indre', 'Centre-Val de Loire', 'indre'],
  ['37', 'Indre-et-Loire', 'Centre-Val de Loire', 'indre-et-loire'],
  ['38', 'Isère', 'Auvergne-Rhône-Alpes', 'isere', false, true],
  ['39', 'Jura', 'Bourgogne-Franche-Comté', 'jura', false, true],
  ['40', 'Landes', 'Nouvelle-Aquitaine', 'landes', true, false, 'Préfecture maritime de l’Atlantique'],
  ['41', 'Loir-et-Cher', 'Centre-Val de Loire', 'loir-et-cher'],
  ['42', 'Loire', 'Auvergne-Rhône-Alpes', 'loire', false, true],
  ['43', 'Haute-Loire', 'Auvergne-Rhône-Alpes', 'haute-loire', false, true],
  ['44', 'Loire-Atlantique', 'Pays de la Loire', 'loire-atlantique', true, false, 'Préfecture maritime de l’Atlantique'],
  ['45', 'Loiret', 'Centre-Val de Loire', 'loiret'],
  ['46', 'Lot', 'Occitanie', 'lot'],
  ['47', 'Lot-et-Garonne', 'Nouvelle-Aquitaine', 'lot-et-garonne'],
  ['48', 'Lozère', 'Occitanie', 'lozere', false, true],
  ['49', 'Maine-et-Loire', 'Pays de la Loire', 'maine-et-loire'],
  ['50', 'Manche', 'Normandie', 'manche', true, false, 'Préfecture maritime de la Manche et de la mer du Nord'],
  ['51', 'Marne', 'Grand Est', 'marne'],
  ['52', 'Haute-Marne', 'Grand Est', 'haute-marne'],
  ['53', 'Mayenne', 'Pays de la Loire', 'mayenne'],
  ['54', 'Meurthe-et-Moselle', 'Grand Est', 'meurthe-et-moselle'],
  ['55', 'Meuse', 'Grand Est', 'meuse'],
  ['56', 'Morbihan', 'Bretagne', 'morbihan', true, false, 'Préfecture maritime de l’Atlantique'],
  ['57', 'Moselle', 'Grand Est', 'moselle'],
  ['58', 'Nièvre', 'Bourgogne-Franche-Comté', 'nievre'],
  ['59', 'Nord', 'Hauts-de-France', 'nord', true, false, 'Préfecture maritime de la Manche et de la mer du Nord'],
  ['60', 'Oise', 'Hauts-de-France', 'oise'],
  ['61', 'Orne', 'Normandie', 'orne'],
  ['62', 'Pas-de-Calais', 'Hauts-de-France', 'pas-de-calais', true, false, 'Préfecture maritime de la Manche et de la mer du Nord'],
  ['63', 'Puy-de-Dôme', 'Auvergne-Rhône-Alpes', 'puy-de-dome', false, true],
  ['64', 'Pyrénées-Atlantiques', 'Nouvelle-Aquitaine', 'pyrenees-atlantiques', true, true, 'Préfecture maritime de l’Atlantique'],
  ['65', 'Hautes-Pyrénées', 'Occitanie', 'hautes-pyrenees', false, true],
  ['66', 'Pyrénées-Orientales', 'Occitanie', 'pyrenees-orientales', true, true, 'Préfecture maritime de la Méditerranée'],
  ['67', 'Bas-Rhin', 'Grand Est', 'bas-rhin', false, true],
  ['68', 'Haut-Rhin', 'Grand Est', 'haut-rhin', false, true],
  ['69', 'Rhône', 'Auvergne-Rhône-Alpes', 'rhone'],
  ['70', 'Haute-Saône', 'Bourgogne-Franche-Comté', 'haute-saone'],
  ['71', 'Saône-et-Loire', 'Bourgogne-Franche-Comté', 'saone-et-loire'],
  ['72', 'Sarthe', 'Pays de la Loire', 'sarthe'],
  ['73', 'Savoie', 'Auvergne-Rhône-Alpes', 'savoie', false, true],
  ['74', 'Haute-Savoie', 'Auvergne-Rhône-Alpes', 'haute-savoie', false, true],
  ['75', 'Paris', 'Île-de-France', 'paris'],
  ['76', 'Seine-Maritime', 'Normandie', 'seine-maritime', true, false, 'Préfecture maritime de la Manche et de la mer du Nord'],
  ['77', 'Seine-et-Marne', 'Île-de-France', 'seine-et-marne'],
  ['78', 'Yvelines', 'Île-de-France', 'yvelines'],
  ['79', 'Deux-Sèvres', 'Nouvelle-Aquitaine', 'deux-sevres'],
  ['80', 'Somme', 'Hauts-de-France', 'somme', true, false, 'Préfecture maritime de la Manche et de la mer du Nord'],
  ['81', 'Tarn', 'Occitanie', 'tarn'],
  ['82', 'Tarn-et-Garonne', 'Occitanie', 'tarn-et-garonne'],
  ['83', 'Var', 'Provence-Alpes-Côte d’Azur', 'var', true, false, 'Préfecture maritime de la Méditerranée'],
  ['84', 'Vaucluse', 'Provence-Alpes-Côte d’Azur', 'vaucluse'],
  ['85', 'Vendée', 'Pays de la Loire', 'vendee', true, false, 'Préfecture maritime de l’Atlantique'],
  ['86', 'Vienne', 'Nouvelle-Aquitaine', 'vienne'],
  ['87', 'Haute-Vienne', 'Nouvelle-Aquitaine', 'haute-vienne'],
  ['88', 'Vosges', 'Grand Est', 'vosges', false, true],
  ['89', 'Yonne', 'Bourgogne-Franche-Comté', 'yonne'],
  ['90', 'Territoire de Belfort', 'Bourgogne-Franche-Comté', 'territoire-de-belfort'],
  ['91', 'Essonne', 'Île-de-France', 'essonne'],
  ['92', 'Hauts-de-Seine', 'Île-de-France', 'hauts-de-seine'],
  ['93', 'Seine-Saint-Denis', 'Île-de-France', 'seine-saint-denis'],
  ['94', 'Val-de-Marne', 'Île-de-France', 'val-de-marne'],
  ['95', 'Val-d’Oise', 'Île-de-France', 'val-d-oise'],
  ['971', 'Guadeloupe', 'Guadeloupe', 'guadeloupe', true, false],
  ['972', 'Martinique', 'Martinique', 'martinique', true, false],
  ['973', 'Guyane', 'Guyane', 'guyane', true, false],
  ['974', 'La Réunion', 'La Réunion', 'la-reunion', true, true],
  ['976', 'Mayotte', 'Mayotte', 'mayotte', true, false],
];

function normalizeKey(str: string): string {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, ' ')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const BY_CODE: Record<string, FrenchDepartmentAuthority> = {};
const BY_NAME: Record<string, FrenchDepartmentAuthority> = {};

for (const [code, name, region, slug, isCoastal, isMountain, maritimePrefecture] of DEPT_DATA) {
  const prefTitle = code === '75' ? 'Préfecture de Police de Paris' : `Préfecture de ${name} (${code})`;
  const prefUrl = code === '75' ? 'https://www.prefecturedepolice.interieur.gouv.fr' : `https://www.${slug}.gouv.fr`;
  const entry: FrenchDepartmentAuthority = {
    code,
    name,
    region,
    prefectureTitle: prefTitle,
    prefectureUrl: prefUrl,
    meteoFranceSlug: slug,
    vigilanceUrl: `https://vigilance.meteofrance.fr/fr/${slug}`,
    isCoastal: Boolean(isCoastal),
    isMountain: Boolean(isMountain),
    maritimePrefecture,
  };
  BY_CODE[code.toUpperCase()] = entry;
  BY_NAME[normalizeKey(name)] = entry;
}

export function resolveFrenchDepartmentAuthority(
  departmentText?: string,
  cityName?: string
): FrenchDepartmentAuthority | null {
  const raw = String(departmentText || '').trim();
  if (raw) {
    const codeMatch = raw.match(/\b(97[1-6]|2[AB]|0?[1-9]|[1-8]\d|9[0-5])\b/i);
    if (codeMatch) {
      let c = codeMatch[1].toUpperCase();
      if (/^\d$/.test(c)) c = `0${c}`;
      if (BY_CODE[c]) return BY_CODE[c];
    }
    const norm = normalizeKey(raw);
    for (const [nameKey, entry] of Object.entries(BY_NAME)) {
      if (norm.includes(nameKey)) return entry;
    }
  }
  if (cityName) {
    const cNorm = normalizeKey(cityName);
    if (cNorm === 'paris') return BY_CODE['75'];
    if (cNorm.includes('marseille')) return BY_CODE['13'];
    if (cNorm.includes('lyon')) return BY_CODE['69'];
    if (cNorm.includes('toulouse')) return BY_CODE['31'];
    if (cNorm.includes('nice')) return BY_CODE['06'];
    if (cNorm.includes('nantes')) return BY_CODE['44'];
    if (cNorm.includes('bordeaux')) return BY_CODE['33'];
    if (cNorm.includes('lille')) return BY_CODE['59'];
    if (cNorm.includes('strasbourg')) return BY_CODE['67'];
    if (cNorm.includes('calais') || cNorm.includes('arras') || cNorm.includes('boulogne') || cNorm.includes('lens')) {
      return BY_CODE['62'];
    }
  }
  return null;
}

export interface AuthorityResponsibility {
  primaryAuthority: string;
  secondaryAuthorities: string[];
  officialPortalLabel: string;
  officialPortalUrl: string;
  standardGuidance: string[];
}

export function getAuthorityResponsibility(
  phenomenonKey: string,
  dept: FrenchDepartmentAuthority | null
): AuthorityResponsibility {
  const pref = dept?.prefectureTitle || 'Préfecture du département';
  const prefUrl = dept?.prefectureUrl || 'https://www.prefectures-regions.gouv.fr';
  const k = String(phenomenonKey || '').toUpperCase();

  if (k.includes('CRUE') || k.includes('INOND') || k.includes('PLUIE') || k.includes('RUISSEL')) {
    return {
      primaryAuthority: `${pref} & Service de Prévision des Crues (Vigicrues)`,
      secondaryAuthorities: ['Météo-France', 'Mairie / Plan communal de sauvegarde (PCS)', 'SDIS (Pompiers 18/112)'],
      officialPortalLabel: 'Vigicrues — Cartographie officielle',
      officialPortalUrl: 'https://www.vigicrues.gouv.fr',
      standardGuidance: [
        'Ne vous engagez jamais à pied ou en voiture sur une route immergée.',
        'Éloignez-vous des cours d’eau et des points bas (parkings souterrains, caves).',
        'Suivez les éventuels arrêtés municipaux ou préfectoraux de fermeture de routes.'
      ],
    };
  }
  if (k.includes('VAGUE') || k.includes('SUBMERSION') || k.includes('LITTORAL')) {
    return {
      primaryAuthority: dept?.maritimePrefecture || 'Préfecture maritime & Préfecture du département',
      secondaryAuthorities: ['CROSS (Sauvetage en mer 196)', 'Météo-France Marine'],
      officialPortalLabel: 'Vigilance littorale Météo-France',
      officialPortalUrl: dept?.vigilanceUrl || 'https://vigilance.meteofrance.fr/fr',
      standardGuidance: [
        'Évitez les digues, jetées et promenades de bord de mer à marée haute.',
        'Ne prenez pas la mer et sécurisez les embarcations.',
        'Respectez strictement les interdictions d’accès au littoral prises par arrêté.'
      ],
    };
  }
  if (k.includes('CANICULE') || k.includes('CHALEUR') || k.includes('UV')) {
    return {
      primaryAuthority: `${pref} & Agence Régionale de Santé (ARS)`,
      secondaryAuthorities: ['Santé publique France', 'Rectorat / Éducation nationale (écoles)', 'Mairie (registre personnes vulnérables)'],
      officialPortalLabel: 'Canicule Info Service (0 800 06 66 66)',
      officialPortalUrl: 'https://www.santepubliquefrance.fr',
      standardGuidance: [
        'Buvez régulièrement de l’eau sans attendre d’avoir soif et restez au frais.',
        'Fermez volets et fenêtres en journée, aérez la nuit si l’air se rafraîchit.',
        'Prenez des nouvelles de vos proches âgés ou isolés ; appelez le 15 en cas de malaise.'
      ],
    };
  }
  if (k.includes('INCENDIE') || k.includes('FEUX') || k.includes('SECHER')) {
    return {
      primaryAuthority: `${pref} & ONF / DFCI`,
      secondaryAuthorities: ['SDIS (Pompiers 18/112)', 'Prévention feux de forêt (gouv.fr)'],
      officialPortalLabel: 'Portail prévention feux de forêt',
      officialPortalUrl: 'https://www.ecologie.gouv.fr/prevention-des-feux-de-foret',
      standardGuidance: [
        'Respectez les restrictions d’accès aux massifs forestiers décidées par le Préfet.',
        'Interdiction stricte de tout feu, barbecue ou mégot à proximité de la végétation.',
        'En cas de fumée suspecte ou de départ de feu, appelez immédiatement le 18 ou le 112.'
      ],
    };
  }
  if (k.includes('AVALANCHE') || k.includes('MONTAGNE') || k.includes('CRETE')) {
    return {
      primaryAuthority: `${pref} & PGHM / CRS Montagne`,
      secondaryAuthorities: ['Météo-France (BRA)', 'Services des pistes & Mairies de montagne'],
      officialPortalLabel: 'Bulletin Neige et Avalanches (Météo-France)',
      officialPortalUrl: 'https://meteofrance.com/meteo-montagne',
      standardGuidance: [
        'Consultez le Bulletin d’Estimation du Risque d’Avalanche (BRA) avant toute sortie.',
        'Respectez la fermeture des pistes, cols et routes d’altitude.',
        'Ne partez jamais seul hors-piste et emportez DVA, pelle et sonde.'
      ],
    };
  }
  if (k.includes('NEIGE') || k.includes('VERGLAS') || k.includes('FROID') || k.includes('GEL')) {
    return {
      primaryAuthority: `${pref} & Gestionnaires routiers (DIR / Département)`,
      secondaryAuthorities: ['Rectorat / Transports scolaires', 'Bison Futé', 'Météo-France'],
      officialPortalLabel: 'Bison Futé — Conditions routières',
      officialPortalUrl: 'https://www.bison-fute.gouv.fr',
      standardGuidance: [
        'Limitez les déplacements routiers et vérifiez les arrêtés de transports scolaires.',
        'Équipez votre véhicule (pneus hiver/chaînes selon loi Montagne) et emportez des vêtements chauds.',
        'Faites attention aux chauffages d’appoint (risque d’intoxication au monoxyde de carbone).'
      ],
    };
  }
  if (k.includes('ORAGE') || k.includes('GRELE') || k.includes('FOUDRE') || k.includes('TORNADE')) {
    return {
      primaryAuthority: `${pref} & Météo-France`,
      secondaryAuthorities: ['SDIS (Pompiers 18/112)', 'Enedis (réseau électrique)'],
      officialPortalLabel: 'Vigilance Météo-France',
      officialPortalUrl: dept?.vigilanceUrl || 'https://vigilance.meteofrance.fr/fr',
      standardGuidance: [
        'Abritez-vous dans un bâtiment en dur ; ne restez jamais sous un arbre isolé.',
        'Rangez ou mettez à l’abri les objets légers sensibles au vent et les véhicules face à la grêle.',
        'Évitez les activités extérieures exposées et ne touchez jamais à un câble tombé au sol.'
      ],
    };
  }
  if (k.includes('VENT') || k.includes('TEMPETE')) {
    return {
      primaryAuthority: `${pref} & Météo-France`,
      secondaryAuthorities: ['SNCF / Gestionnaires routiers', 'Enedis', 'SDIS (18/112)'],
      officialPortalLabel: 'Portail officiel de la Préfecture',
      officialPortalUrl: prefUrl,
      standardGuidance: [
        'Limitez vos déplacements, surtout en zones boisées (chutes d’arbres ou de branches).',
        'Arrimez tout objet exposé au vent (mobilier de balcon, tôles, bâches).',
        'N’intervenez jamais sur une toiture pendant les rafales.'
      ],
    };
  }
  return {
    primaryAuthority: `${pref} & Météo-France`,
    secondaryAuthorities: ['Bison Futé / Sécurité routière', 'Mairie'],
    officialPortalLabel: 'Vigilance Météo-France',
    officialPortalUrl: dept?.vigilanceUrl || prefUrl,
    standardGuidance: [
      'Adaptez votre vitesse et allumez vos feux de brouillard en cas de visibilité réduite.',
      'Suivez les consignes éventuelles publiées par la préfecture de votre département.'
    ],
  };
}
