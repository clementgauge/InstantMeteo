import {
  SEO_PAGES_MAP_EN,
  getSiteBrandForLocale,
  normalizeSupportedLocale,
  SupportedLocaleCode,
} from '../i18n/siteTranslations';
import {
  MAJOR_FRENCH_CITY_SEO_LIST,
  MajorCitySeoConfig,
  CanonicalFrenchCity,
  FRENCH_CITY_CATALOG_LIST,
  FRENCH_CITY_BY_SLUG,
  FRENCH_CITY_BY_STATION_ID,
  FRENCH_CITIES_BY_DEPT,
  ALL_CITY_URL_ALIASES,
  RESERVED_ROUTE_SLUGS,
  getAvailableSitemapDepartmentCodes,
  findCatalogCityBySlug,
  slugifyCityName,
  cleanLocalityTitleName,
} from './cityCatalog';

export {
  MAJOR_FRENCH_CITY_SEO_LIST,
  FRENCH_CITY_CATALOG_LIST,
  FRENCH_CITY_BY_SLUG,
  FRENCH_CITY_BY_STATION_ID,
  FRENCH_CITIES_BY_DEPT,
  ALL_CITY_URL_ALIASES,
  RESERVED_ROUTE_SLUGS,
  getAvailableSitemapDepartmentCodes,
  findCatalogCityBySlug,
  slugifyCityName,
  cleanLocalityTitleName,
};
export type { MajorCitySeoConfig, CanonicalFrenchCity };

export const BASE_SITE_URL = 'https://instantmeteo.instantmeteofr.workers.dev';

/**
 * Directive robots uniforme sur toutes les pages indexables du site
 */
export const UNIFIED_ROBOTS_DIRECTIVE =
  'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';

/**
 * Langues réellement traduites de bout en bout (français et anglais)
 * Signalées à Google via <link rel="alternate" hreflang="..."> et les Sitemaps XML.
 */
export const SUPPORTED_HREFLANG_LOCALES = [
  { hreflang: 'fr', locale: 'fr' as SupportedLocaleCode, label: 'Français' },
  { hreflang: 'en', locale: 'en' as SupportedLocaleCode, label: 'English' },
] as const;

export const SITEMAP_HREFLANG_LOCALES = SUPPORTED_HREFLANG_LOCALES;

export interface PageSeoSection {
  heading: string;
  body: string;
}

export interface PageSeoFaq {
  question: string;
  answer: string;
}

export interface PageSeoMetadata {
  slug: string;
  path: string;
  canonicalUrl: string;
  ogImage?: string;
  title: string;
  description: string;
  h1: string;
  sectionTitle: string;
  breadcrumbName: string;
  tabId: string;
  introParagraph: string;
  sections: PageSeoSection[];
  faq: PageSeoFaq[];
}

export type PageSeoItem = PageSeoMetadata;

export const SEO_PAGES_MAP: Record<string, PageSeoMetadata> = {
  '/': {
    slug: 'home',
    path: '/',
    canonicalUrl: `${BASE_SITE_URL}/`,
    ogImage: 'og-image.png',
    title: 'Instant Météo — Météo France & Radar Pluie en Direct',
    description:
      'Météo en direct, radar de pluie haute résolution et prévisions fiables pour toutes les communes de France. Service météorologique 100 % gratuit.',
    h1: 'Instant Météo — Prévisions météorologiques et radar de pluie en direct',
    sectionTitle: 'Fonctionnement du portail et sources météorologiques en données ouvertes',
    breadcrumbName: 'Accueil Instant Météo',
    tabId: 'realtime',
    introParagraph:
      'Instant Météo est un portail météorologique indépendant fournissant des prévisions détaillées, un radar de pluie haute résolution et les alertes de vigilance pour les communes françaises et le monde. Les observations sont 100 % gratuites et accessibles sans création de compte.',
    sections: [
      {
        heading: 'Un portail météo en données ouvertes et 100 % gratuit',
        body: 'Instant Météo s’appuie sur les données ouvertes officielles (Open Data) : modèles numériques AROME (1,3 km) et ARPEGE de Météo-France, modèle européen IFS du centre ECMWF, réseau hydrologique Vigicrues, prédictions marégraphiques du SHOM et réanalyses climatiques Copernicus ERA5.',
      },
      {
        heading: 'Précision locale adaptée au relief de chaque commune',
        body: 'Chaque commune bénéficie d’un calcul tenant compte de son altitude réelle et de sa topographie. Le gradient thermique vertical et l’exposition aux vents dominants sont intégrés pour restituer des conditions fidèles à la réalité du terrain.',
      },
      {
        heading: 'Outils spécialisés en libre accès',
        body: 'Accédez en un clic au consensus 24h/7j multi-modèles avec indice de confiance, aux tendances probabilistes 14 jours en accordéons experts, au radar Doppler HD, à la montagne 3D avec temps d’attente des remontées, aux webcams plage sans limite et à plus de 3 400 webcams légales dans le monde.',
      },
    ],
    faq: [
      {
        question: 'Quelles sont les sources des données météorologiques ?',
        answer:
          'Les prévisions reposent sur les modèles numériques ouverts officiels (AROME et ARPEGE de Météo-France, IFS du Centre européen ECMWF) combinés aux observations des stations météorologiques au sol et aux radars Doppler.',
      },
      {
        question: 'Comment rechercher les prévisions météo de ma commune ?',
        answer:
          'Utilisez la barre de recherche en saisissant le nom de votre commune ou son code postal. Les communes de France métropolitaine et d’outre-mer sont accessibles instantanément.',
      },
      {
        question: 'À quelle fréquence les observations sont-elles actualisées ?',
        answer:
          'Le radar de pluie est réactualisé toutes les 5 minutes. Les relevés de température, vent, humidité et pression atmosphérique sont actualisés toutes les 10 à 15 minutes.',
      },
      {
        question: 'Le service est-il entièrement gratuit et sans inscription ?',
        answer:
          'Oui, l’ensemble des cartes, radars et bulletins prévisionnels est 100 % gratuit, sans inscription ni abonnement.',
      },
    ],
  },

  '/direct': {
    slug: 'direct',
    path: '/direct',
    canonicalUrl: `${BASE_SITE_URL}/direct`,
    ogImage: 'og-image.png',
    title: 'Météo en Direct 24h/7j Multi-Modèles | Instant Météo',
    description:
      'Météo en direct et consensus 24h/7j multi-modèles par commune : température, vent, rafales, pluie, dispersion et indice de confiance heure par heure.',
    h1: 'Observations météo en direct & consensus 24h/7j par commune',
    sectionTitle: 'Lecture des relevés actuels et du consensus multi-modèles fiable',
    breadcrumbName: 'Météo en Direct',
    tabId: 'realtime',
    introParagraph:
      'La page Météo en Direct présente l’état immédiat de l’atmosphère au-dessus de votre commune ainsi qu’un consensus 24h et 7 jours fiabilisé croisant plusieurs modèles numériques (AROME, ARPEGE, ECMWF, ICON, GFS, UKMO, GEM) avec filtrage des valeurs aberrantes, écart ±°C et indice de confiance.',
    sections: [
      {
        heading: 'Consensus 24h et 7 jours multi-modèles avec indice de confiance',
        body: 'Chaque créneau horaire et chaque journée agrège les modèles actifs par moyenne pondérée robuste : températures, pluies, vent et rafales sont consolidés, accompagnés d’un score de confiance en pourcentage et de la dispersion entre modèles.',
      },
      {
        heading: 'Suivi de la pluie dans l’heure et évolution sur 48 heures',
        body: 'Le chronogramme horaire détaille l’arrivée des averses, le pourcentage de modèles pluvieux, la baisse du plafond nuageux, la rotation du vent et la variation de la pression atmosphérique (hPa).',
      },
      {
        heading: 'Indices pratiques : ressenti, point de rosée, UV et visibilité',
        body: 'En complément du thermomètre, consultez le ressenti (vent/humidité), le point de rosée pour anticiper le brouillard ou la gelée blanche, la visibilité horizontale et l’indice UV maximal.',
      },
    ],
    faq: [
      {
        question: 'Que signifie une baisse rapide de la pression atmosphérique en direct ?',
        answer:
          'Une chute de pression supérieure à 3 hPa en trois heures signale généralement l’approche d’un front perturbé, accompagnée d’un renforcement du vent et d’un risque accru de précipitations.',
      },
      {
        question: 'Comment savoir s’il va pleuvoir dans l’heure sur ma position ?',
        answer:
          'Le bandeau de prévision immédiate analyse le déplacement des cellules pluvieuses en amont de votre commune et indique l’heure estimée du début et de la fin des gouttes.',
      },
      {
        question: 'Pourquoi la température varie-t-elle entre le centre-ville et la périphérie ?',
        answer:
          'L’effet d’îlot de chaleur urbain retient la chaleur dans les zones densément bâties la nuit, tandis que les vallées rurales ou les secteurs boisés se refroidissent beaucoup plus rapidement par rayonnement nocturne.',
      },
    ],
  },

  '/radar': {
    slug: 'radar',
    path: '/radar',
    canonicalUrl: `${BASE_SITE_URL}/radar`,
    ogImage: 'og-radar.png',
    title: 'Radar Pluie HD en Direct — Précipitations | Instant Météo',
    description:
      'Radar de pluie haute résolution en direct : suivi des précipitations minute par minute, orages et chutes de neige en France et en Europe.',
    h1: 'Radar des précipitations en direct HD — Pluie, orages et chutes de neige',
    sectionTitle: 'Fonctionnement du radar et lecture des échos de pluie',
    breadcrumbName: 'Radar Pluie en Direct',
    tabId: 'radar',
    introParagraph:
      'Le radar interactif permet de visualiser sur une carte plein écran la position exacte des averses, des fronts pluvieux, des chutes de neige et des foyers orageux. Grâce au curseur temporel, vous pouvez observer la trajectoire passée des précipitations et leur déplacement prévu à court terme.',
    sections: [
      {
        heading: 'Code couleur de la réflectivité et intensité des pluies',
        body: 'L’échelle chromatique traduit la densité des gouttes d’eau ou des cristaux de glace dans l’atmosphère (exprimée en dBZ). Les teintes bleues et vertes indiquent des bruines ou des pluies faibles (1 à 3 mm/h), le jaune et l’orange correspondent à des averses soutenues (5 à 20 mm/h), tandis que le rouge et le violet signalent de fortes averses orageuses parfois mêlées de grêle.',
      },
      {
        heading: 'Sélection des calques : Pluie, Nuages, Températures et Orages',
        body: 'Le bandeau supérieur du radar vous permet d’afficher séparément les échos de pluie, la couverture nuageuse sans aucune zone noire, les températures des stations ou l’activité électrique des cellules orageuses.',
      },
      {
        heading: 'Mode grand écran verrouillé pour le suivi continu',
        body: 'Le bouton Grand Écran verrouille l’affichage exclusivement sur la carte radar afin d’offrir une navigation fluide au doigt ou à la souris, du niveau européen jusqu’à l’échelle de votre quartier.',
      },
    ],
    faq: [
      {
        question: 'Comment utiliser l’animation du radar pour anticiper une averse ?',
        answer:
          'Appuyez sur le bouton Lecture en bas de la carte : la barre de défilement fait avancer les images par pas de 5 à 10 minutes et révèle la vitesse ainsi que l’axe de déplacement du front pluvieux vers votre commune.',
      },
      {
        question: 'Quelle est la différence entre l’onglet Pluie et l’onglet Nuages sur le radar ?',
        answer:
          'L’onglet Pluie affiche uniquement les nuages qui produisent effectivement des précipitations détectées par écho radar, tandis que l’onglet Nuages montre l’ensemble du voile nuageux même lorsqu’il ne donne aucune goutte au sol.',
      },
      {
        question: 'Comment quitter le mode grand écran du radar ?',
        answer:
          'Cliquez sur le bouton Réduire en haut à droite de la carte ou appuyez simplement sur la touche Échap (Escape) de votre clavier.',
      },
    ],
  },

  '/vigilances': {
    slug: 'vigilances',
    path: '/vigilances',
    canonicalUrl: `${BASE_SITE_URL}/vigilances`,
    ogImage: 'og-vigilances.png',
    title: 'Vigilance météo par département en France | Instant Météo',
    description:
      'Carte des vigilances météo par département en France : suivi des niveaux vert, jaune, orange et rouge pour le vent, les orages, la pluie, la neige et la canicule.',
    h1: 'Carte de vigilance météo par département',
    sectionTitle: 'Comprendre les quatre niveaux de vigilance et les conseils de prudence',
    breadcrumbName: 'Vigilances Météo',
    tabId: 'vigilance',
    introParagraph:
      'La page Vigilances Météo dresse l’état complet des risques météorologiques sur les 96 départements de France métropolitaine et en Outre-mer. Elle permet d’identifier d’un coup d’œil les départements placés sous surveillance particulière aujourd’hui et au cours des prochains jours.',
    sections: [
      {
        heading: 'Signification des couleurs Vert, Jaune, Orange et Rouge',
        body: 'Le niveau Vert indique l’absence de danger particulier. Le niveau Jaune invite à rester attentif lors d’activités exposées (randonnée, navigation, travaux extérieurs). Le niveau Orange signale des phénomènes dangereux nécessitant une grande prudence et la limitation des déplacements non essentiels. Le niveau Rouge correspond à un événement d’intensité exceptionnelle exigeant le respect absolu des consignes de sécurité.',
      },
      {
        heading: 'Les neuf aléas météorologiques surveillés',
        body: 'Chaque fiche départementale détaille séparément le risque lié au vent violent, aux orages, aux fortes pluies et inondations, aux crues des rivières, à la neige ou au verglas, aux vagues-submersion sur le littoral, aux avalanches en montagne, ainsi qu’aux épisodes de canicule ou de grand froid.',
      },
      {
        heading: 'Matrice prévisionnelle des risques sur plusieurs jours',
        body: 'En plus de la carte du jour, un tableau chronologique permet de repérer à l’avance les dégradations attendues sur votre département afin d’adapter vos trajets ou vos événements en extérieur.',
      },
    ],
    faq: [
      {
        question: 'Quels comportements adopter lorsque mon département passe en niveau orange ?',
        answer:
          'Mettez à l’abri les objets sensibles au vent, évitez les promenades en forêt ou près des cours d’eau, débranchez les appareils électriques sensibles en cas d’orage violent et reportez les déplacements routiers non indispensables.',
      },
      {
        question: 'Pourquoi un département voisin est-il en alerte et pas le mien ?',
        answer:
          'Les seuils de déclenchement tiennent compte de la topographie locale, de la saturation préalable des sols et de l’exposition aux vents dominants propres à chaque territoire départemental.',
      },
      {
        question: 'À quelle fréquence la carte de vigilance est-elle réévaluée ?',
        answer:
          'La carte est actualisée au minimum deux fois par jour (à 6 h et à 16 h), et à tout moment de la journée ou de la nuit dès qu’un phénomène évolue rapidement.',
      },
    ],
  },

  '/nuages': {
    slug: 'nuages',
    path: '/nuages',
    canonicalUrl: `${BASE_SITE_URL}/nuages`,
    ogImage: 'og-nuages.png',
    title: 'Nuages & Sondage de l’Atmosphère | Instant Météo',
    description:
      'Couverture nuageuse en France : sondage vertical de l’atmosphère, classification des nuages (bas, moyens, hauts), plafond et nébulosité.',
    h1: 'Couverture nuageuse, sondage vertical, classification des nuages et nébulosité',
    sectionTitle: 'Sondage vertical troposphérique, classification des nuages, givrage et nébulosité',
    breadcrumbName: 'Carte des Nuages',
    tabId: 'cloudNephology',
    introParagraph:
      'L’observatoire des nuages et de la néphologie détaille la structure verticale de l’atmosphère au-dessus de votre commune. Grâce au sondage vertical troposphérique, à la classification internationale des nuages, à la détection du risque de givrage et au suivi de la nébulosité par étage (bas, moyen et élevé), anticipez avec précision la hauteur du plafond nuageux, l’épaisseur optique du voile et les fenêtres d’éclaircies sur 48 heures.',
    sections: [
      {
        heading: 'Sondage vertical de l’atmosphère et profil d’humidité (1000 hPa à 200 hPa)',
        body: 'Le sondage vertical analyse l’évolution de la température, du point de rosée et de l’humidité relative du sol jusqu’à 12 000 mètres d’altitude à travers les niveaux de pression standard. Il calcule automatiquement le niveau de condensation par ascendance (NCA / LCL), l’altitude de la base des nuages (plafond nuageux en mètres et en pieds), le sommet des couches nuageuses et les inversions thermiques.',
      },
      {
        heading: 'Classification des nuages (OMM) et nébulosité par étage d’altitude',
        body: 'La nébulosité exprime la fraction du ciel couverte par les nuages en pourcentage (0 à 100 %) et en octas (de 0/8 ciel dégagé à 8/8 ciel couvert). La classification des nuages distingue les 10 genres de l’Atlas international de l’OMM répartis sur trois étages : les nuages bas sous 2 000 mètres (stratus, stratocumulus, cumulus), les nuages de l’étage moyen entre 2 000 et 6 000 mètres (altocumulus, altostratus, nimbostratus), les nuages élevés de cristaux de glace au-dessus de 6 000 mètres (cirrus, cirrocumulus, cirrostratus) et les nuages convectifs à grand développement vertical (cumulonimbus).',
      },
      {
        heading: 'Risque de givrage en altitude, isotherme 0 °C et visibilité aéronautique',
        body: 'En croisant l’humidité saturée des couches nuageuses avec les températures négatives comprises entre 0 °C et -20 °C, l’observatoire repère les tranches d’altitude contenant de l’eau liquide surfondue responsable du givrage sur les aéronefs et les reliefs. Ce diagnostic de givrage, associé à la hauteur du plafond nuageux et à l’épaisseur optique, sécurise la préparation des vols à vue (VFR), du parapente et des courses en haute montagne.',
      },
    ],
    faq: [
      {
        question: 'Pourquoi fait-il beau malgré une nébulosité affichée à 70 % ?',
        answer:
          'Lorsqu’il s’agit uniquement de nuages élevés de type cirrus ou cirrostratus (au-dessus de 6 000 mètres), leur faible épaisseur optique laisse passer l’essentiel de l’ensoleillement, contrairement à une couche épaisse de stratus bas.',
      },
      {
        question: 'Comment le sondage vertical détecte-t-il le risque de givrage dans les nuages ?',
        answer:
          'Le givrage apparaît lorsque l’humidité relative dépasse 85 % dans une couche atmosphérique où la température est comprise entre 0 °C et -20 °C, signalant la présence de gouttelettes d’eau en surfusion prêtes à geler au moindre contact.',
      },
      {
        question: 'Quelle nébulosité faut-il pour observer les étoiles ou profiter d’éclaircies ?',
        answer:
          'Pour une observation astronomique optimale, privilégiez les créneaux nocturnes où la nébulosité des trois étages nuageux (bas, moyen et haut) est simultanément inférieure à 15 % (0 à 1 octa).',
      },
    ],
  },

  '/14-jours': {
    slug: '14-jours',
    path: '/14-jours',
    canonicalUrl: `${BASE_SITE_URL}/14-jours`,
    ogImage: 'og-14-jours.png',
    title: 'Prévisions 14 Jours Multi-Modèles & Ensembles | Instant Météo',
    description:
      'Tendances météo à 14 jours multi-modèles : P10/P50/P90, dispersion σ, dérive run-à-run, pivots synoptiques et indice de confiance en accordéons clairs.',
    h1: 'Tendances météo à 14 jours — Diagnostic multi-modèles & ensembles',
    sectionTitle: 'Lecture claire et diagnostic expert en accordéons dépliables',
    breadcrumbName: 'Prévisions 14 Jours',
    tabId: 'scenarios14d',
    introParagraph:
      'Suivez l’évolution sur deux semaines avec une lecture immédiate pour tous et des accordéons experts dépliables à la demande : quantiles P10/P50/P90, écart-type σ, stabilité d’un run à l’autre, pivots synoptiques et accord inter-familles (CEPMMT, GFS, ICON, ARPEGE).',
    sections: [
      {
        heading: 'Quantiles P10 / P50 / P90 et dispersion probabiliste (σ)',
        body: 'Chaque journée affiche le scénario médian (P50) entouré des bornes P10 et P90 pour les températures et les cumuls de pluie, ainsi que l’écart-type σ pour mesurer d’un coup d’œil l’incertitude atmosphérique.',
      },
      {
        heading: 'Stabilité run-à-run, pivots synoptiques et accord des modèles',
        body: 'Les accordéons experts identifient les changements de régime (blocage anticyclonique, flux zonal, talweg), comparent la dérive entre deux runs successifs et détaillent le vote des grandes familles de modèles météo.',
      },
      {
        heading: 'Icônes nuancées, glossaire intégré et indice de confiance',
        body: 'Les pictogrammes représentent fidèlement l’ensemble de la journée, complétés par un glossaire pédagogique intégré (P10/P50/P90, σ, dérive run-à-run, ISO 0°C / LPN) et un score de confiance quotidien.',
      },
    ],
    faq: [
      {
        question: 'Jusqu’à quelle échéance une prévision météo reste-t-elle très précise ?',
        answer:
          'Les prévisions sont généralement très précises jusqu’à 5 jours pour les horaires de pluie et les températures, puis donnent une tendance fiable sur le régime de temps (doux, frais, sec ou humide) entre 6 et 14 jours.',
      },
      {
        question: 'Que signifie une probabilité de pluie de 60 % à 10 jours ?',
        answer:
          'Cela signifie que 6 simulations numériques sur 10 envisagent le passage d’une perturbation pluvieuse sur votre commune au cours de cette journée.',
      },
      {
        question: 'À quelle fréquence la tendance à 14 jours est-elle recalculée ?',
        answer:
          'Les scénarios sont mis à jour quatre fois par jour afin d’intégrer les dernières observations mondiales et d’affiner progressivement le cône d’incertitude.',
      },
    ],
  },

  '/montagne-plages-nature': {
    slug: 'montagne-plages-nature',
    path: '/montagne-plages-nature',
    canonicalUrl: `${BASE_SITE_URL}/montagne-plages-nature`,
    ogImage: 'og-nature.png',
    title: 'Montagne, Ski 3D, Plages, Feux & Cours d’eau | Instant Météo',
    description:
      'Observatoire environnemental et ski : météo des stations du monde, plan des pistes 3D, hauteurs de neige par orientation, webcams, plages SHOM, VigiEau et Vigicrues.',
    h1: "Montagne, Stations de Ski, Plage, Mer, Sécheresse & Feux, Cours d'eau",
    sectionTitle: 'Météo des stations de ski, pistes 3D, webcams, littoral, sécheresse et rivières',
    breadcrumbName: 'Montagne, Ski, Plages & Nature',
    tabId: 'natureTerritories',
    introParagraph:
      "Préparez votre séjour au ski ou en plein air : météo de toutes les stations de ski du monde (Alpes, Pralognan-la-Vanoise, Pyrénées, Dolomites, Suisse, Amérique du Nord), carte 3D des pistes et remontées, neige par orientation et palier de 100 m, webcams panoramiques en direct, plages SHOM, sécheresse VigiEau et crues Vigicrues.",
    sections: [
      {
        heading: 'Plan des pistes 3D, remontées, temps d’attente et activités hivernales',
        body: "Explorez en relief 3D les pistes alpines (vertes, bleues, rouges, noires), pistes de fond, freeride, snowpark, ski de randonnée et luge, avec tracé des remontées mécaniques, temps d’attente en direct et webcams montagne.",
      },
      {
        heading: 'Enneigement multi-modèles, orientations et limite pluie-neige heure par heure',
        body: "Suivez l'épaisseur de neige tous les 100 mètres d'altitude selon les 8 orientations (N à NO), l'isotherme 0 °C, la limite pluie-neige sur 24 h et les bulletins BERA / SLF.",
      },
      {
        heading: "Plages & webcams mobiles sans limite, VigiEau et Vigicrues",
        body: "Consultez en direct toutes les webcams plage compatibles mobile (actualisation continue), les marées SHOM, la température de la mer, l'Indice Forêt Météo (IFM), les arrêtés sécheresse et les crues Vigicrues.",
      },
    ],
    faq: [
      {
        question: 'Quelles stations de ski peut-on consulter sur cette page ?',
        answer:
          "Toutes les stations de ski françaises et internationales sont accessibles via la recherche mondiale, y compris Pralognan-la-Vanoise, Chamonix, Valloire, Les 3 Vallées, les Pyrénées, la Suisse, l'Autriche, l'Italie, l'Amérique du Nord et le Japon.",
      },
      {
        question: 'La carte 3D affiche-t-elle les vraies pistes de ski et les remontées ?',
        answer:
          "Oui, les tracés réels OpenStreetMap des pistes de ski alpin, ski nordique, itinéraires de randonnée et remontées mécaniques sont projetés en direct sur le relief 3D avec leur difficulté et leur état d'ouverture.",
      },
      {
        question: 'Où voir les webcams et les conditions neige pour réserver ses vacances ?',
        answer:
          "Chaque fiche station regroupe les hauteurs de neige pied/sommet, le taux d'ouverture des pistes et remontées, la limite pluie-neige horaire et les webcams en direct du domaine.",
      },
    ],
  },

  '/stations-ski': {
    slug: 'stations-ski',
    path: '/stations-ski',
    canonicalUrl: `${BASE_SITE_URL}/stations-ski`,
    ogImage: 'og-nature.png',
    title: 'Stations de Ski Monde — Plan des Pistes 3D, Neige, Ouvertures & Webcams | Instant Météo',
    description:
      'Météo et enneigement des stations de ski dans le monde entier (Alpes, Pralognan-la-Vanoise, Pyrénées, Dolomites, Suisse) : plan des pistes 3D, ouvertures pistes/remontées, neige par orientation, limite pluie-neige et webcams en direct.',
    h1: 'Stations de Ski & Enneigement en Direct — Plan des Pistes 3D et Webcams',
    sectionTitle: 'Guide neige vacanciers : pistes 3D, ouvertures, activités d’hiver et webcams',
    breadcrumbName: 'Stations de Ski & Pistes 3D',
    tabId: 'natureTerritories',
    introParagraph:
      "Comparez l'enneigement et préparez vos vacances au ski sur tous les domaines skiables du monde, de Pralognan-la-Vanoise aux grands massifs alpins, pyrénéens, nord-américains et japonais. Visualisez les vraies pistes en 3D, l'ouverture des remontées, les activités d'hiver (alpin, fond, freeride, snowpark, rando, raquettes/luge), la limite pluie-neige horaire et les webcams panoramiques.",
    sections: [
      {
        heading: 'Plan des pistes interactif en 3D et analyse complète par activité hivernale',
        body: "Visualisez les pistes vertes, bleues, rouges, noires, nordiques et itinéraires hors-piste directement sur le relief 3D, accompagnés d'une analyse complète par discipline (ski alpin, ski de fond, freeride, snowboard/snowpark, ski de randonnée, luge et raquettes).",
      },
      {
        heading: 'Neige par palier de 100 m, 8 orientations et modèles parallèles',
        body: "Consultez la hauteur de neige pied de piste, mi-domaine et sommet calculée en parallèle selon l'exposition (N, NE, E, SE, S, SO, O, NO), le vent sur les crêtes, le regel nocturne et l'évolution heure par heure de la limite pluie-neige.",
      },
      {
        heading: 'Webcams panoramiques en direct et bulletin montagne synthétique',
        body: "Vérifiez visuellement la visibilité sur le front de neige et les sommets grâce aux webcams des stations et au bulletin montagne concis incluant le niveau de risque d'avalanche officiel.",
      },
    ],
    faq: [
      {
        question: 'Comment trouver ma station habituelle comme Pralognan-la-Vanoise ou un domaine étranger ?',
        answer:
          "Utilisez la barre de recherche mondiale en haut du module Montagne & Ski : elle interroge l'index global des domaines skiables (France, Suisse, Italie, Autriche, Espagne, Amérique du Nord, Japon) et charge automatiquement le relief 3D, les pistes et la météo locale.",
      },
      {
        question: 'Quelles activités d’hiver sont analysées sur la fiche station ?',
        answer:
          "La page détaille les conditions pour le ski alpin, le ski de fond nordique, le freeride et hors-piste, le snowboard/snowpark, le ski de randonnée ainsi que les espaces luge et raquettes.",
      },
      {
        question: 'Les webcams et ouvertures de pistes proviennent-elles de sources réelles ?',
        answer:
          "Oui, les ouvertures de pistes et remontées, les tracés géographiques et les flux webcams sont récupérés en direct auprès des réseaux de stations et sources ouvertes officielles, sans média fictif.",
      },
    ],
  },

  '/skymap': {
    slug: 'skymap',
    path: '/skymap',
    canonicalUrl: `${BASE_SITE_URL}/skymap`,
    ogImage: 'og-skymap.png',
    title: 'SkyMap 3D — Carte Météo 3D & Ciel en Direct | Instant Météo',
    description:
      'Explorez la carte 3D interactive SkyMap avec météo en direct, relief montagneux, nébulosité, radar de pluie et géolocalisation GPS en temps réel.',
    h1: 'SkyMap 3D — Carte météorologique 3D, relief et ciel en direct',
    sectionTitle: 'Cartographie tridimensionnelle, météo locale et géolocalisation GPS',
    breadcrumbName: 'SkyMap 3D',
    tabId: 'skymap',
    introParagraph:
      'SkyMap 3D offre une expérience immersive de cartographie météorologique en trois dimensions avec géolocalisation GPS en direct, intégration du relief, couches atmosphériques et radar de pluie haute définition.',
    sections: [
      {
        heading: 'Cartographie 3D vectorielle et données météorologiques en temps réel',
        body: 'SkyMap 3D combine le rendu vectoriel MapLibre GL avec les données météorologiques ouvertes Open-Meteo et le radar de pluie haute définition RainViewer. Visualisez le relief, les bâtiments 3D et les couches météo avec une fluidité exceptionnelle.',
      },
      {
        heading: 'Géolocalisation GPS et suivi de trajectoire en direct',
        body: "Activez la géolocalisation pour centrer instantanément la carte 3D sur votre position réelle, suivre vos déplacements avec boussole d'orientation et obtenir les conditions du ciel au-dessus de vous.",
      },
    ],
    faq: [
      {
        question: 'Comment activer la géolocalisation dans SkyMap 3D ?',
        answer:
          'Cliquez sur le bouton "Ma position GPS" en haut de la page ou sur l\'icône de cible sur la carte. Autorisez le navigateur à accéder à votre localisation pour lancer le suivi en temps réel.',
      },
      {
        question: 'Le mode 3D fonctionne-t-il sur mobile et tablette ?',
        answer:
          'Oui, SkyMap 3D est compatible avec tous les smartphones, tablettes et ordinateurs supportant WebGL.',
      },
    ],
  },

  '/transports-3d': {
    slug: 'transports-3d',
    path: '/transports-3d',
    canonicalUrl: `${BASE_SITE_URL}/transports-3d`,
    ogImage: 'og-skymap.png',
    title: 'Bus & Trains 3D — Transports en Direct (Bus, Train, Métro, RER) | Instant Météo',
    description:
      'Carte 3D en temps réel des bus, trains, RER, Transilien, métros et tramways en France avec arrêts 3D, horaires en direct et suivi GPS.',
    h1: 'Bus & Trains 3D — Circulation en direct sur carte 3D (Métro, RER, Tram)',
    sectionTitle: 'Suivi 3D des bus et trains, arrêts modélisés et prochains passages en temps réel',
    breadcrumbName: 'Bus & Trains 3D',
    tabId: 'skymap',
    introParagraph:
      'Suivez en direct sur une carte 3D interactive la circulation des bus, trains SNCF, RER, Transilien, métros et tramways en France, avec arrêts et gares 3D modélisés, fiches horaires en temps réel et géolocalisation GPS.',
    sections: [
      {
        heading: 'Véhicules et arrêts modélisés en 3D sur la carte',
        body: 'Visualisez bus, rames de métro, RER, tramways et trains positionnés sur leurs axes et voies réels, accompagnés d’abribus, de quais et d’arrêts 3D orientés le long de la voirie.',
      },
      {
        heading: 'Horaires en direct, perturbations et suivi d’itinéraire',
        body: 'Consultez les prochains passages en gare ou à l’arrêt (PRIM Île-de-France Mobilités et PAN France), les alertes trafic et les temps d’attente actualisés en continu.',
      },
    ],
    faq: [
      {
        question: 'Quels réseaux de transport sont couverts sur Transports 3D ?',
        answer:
          'La carte affiche en direct les bus, métros, tramways, RER et trains Transilien en Île-de-France (PRIM / IDFM) ainsi que les gares et transports ferroviaires et urbains en France (PAN / GTFS-RT).',
      },
      {
        question: 'Comment voir les prochains passages d’un arrêt ou d’une gare ?',
        answer:
          'Cliquez sur un arrêt 3D ou recherchez le nom d’une station ou d’une ligne pour afficher les prochains départs en temps réel et les perturbations éventuelles.',
      },
    ],
  },

  '/cartes-thematiques': {
    slug: 'cartes-thematiques',
    path: '/cartes-thematiques',
    canonicalUrl: `${BASE_SITE_URL}/cartes-thematiques`,
    ogImage: 'og-radar.png',
    title: 'Cartes météo thématiques de la France | Instant Météo',
    description:
      'Explorez les cartes météo thématiques de France : températures par région, anomalies thermiques, rafales de vent, cumuls de pluie et relief.',
    h1: 'Cartes météo thématiques par région',
    sectionTitle: 'Analyse cartographique des paramètres atmosphériques en France',
    breadcrumbName: 'Cartes Thématiques',
    tabId: 'radar',
    introParagraph:
      'Les cartes thématiques offrent une vue d’ensemble des contrastes météorologiques entre le nord et le sud, les façades océaniques et les massifs montagneux. Vous pouvez filtrer l’affichage par grandeur physique (température, vent, pluie, anomalie climatique) et par tranche d’altitude.',
    sections: [
      {
        heading: 'Carte thermique nationale et contrastes régionaux',
        body: 'Visualisez simultanément les températures relevées dans les grandes villes, les stations côtières et les sommets d’altitude. Le filtre par étage topographique permet d’isoler les plaines (< 400 m), la moyenne montagne ou les sommets alpins et pyrénéens.',
      },
      {
        heading: 'Champs de vent et couloirs d’accélération',
        body: 'La carte des vents met en évidence les grands flux atmosphériques ainsi que les couloirs régionaux bien connus : Mistral dans la vallée du Rhône, Tramontane dans l’Aude et le Roussillon, vent d’Autan dans le Lauragais ou coups de vent atlantiques sur la pointe bretonne.',
      },
      {
        heading: 'Répartition spatiale des pluies et des anomalies',
        body: 'Comparez la pluviométrie et l’écart thermique de chaque région par rapport aux moyennes saisonnières pour repérer les zones soumises à un temps anormalement doux, frais ou humide.',
      },
    ],
    faq: [
      {
        question: 'Comment zoomer directement sur ma région ou sur un massif ?',
        answer:
          'Utilisez le bandeau de sélection rapide des 13 régions françaises ou la barre d’accès rapide aux sommets pour cadrer instantanément la carte sur la zone souhaitée.',
      },
      {
        question: 'À quoi sert le filtre par tranche d’altitude sur la carte ?',
        answer:
          'Il permet de comparer des stations situées à des altitudes équivalentes afin de ne pas confondre un refroidissement lié au relief avec l’arrivée d’une masse d’air froid en plaine.',
      },
      {
        question: 'Peut-on changer le fond de carte entre vue satellite et carte du relief ?',
        answer:
          'Oui, les boutons situés en haut à gauche de la carte permettent de basculer à tout moment entre le fond standard, la carte topographique du relief, le mode sombre et l’imagerie satellite.',
      },
    ],
  },

  '/bulletins': {
    slug: 'bulletins',
    path: '/bulletins',
    canonicalUrl: `${BASE_SITE_URL}/bulletins`,
    ogImage: 'og-image.png',
    title: 'Bulletins Météo & Tendances 4 Semaines | Instant Météo',
    description:
      'Bulletins météo rédigés pour la France et chaque département : synthèse du jour, évolution de la semaine et perspectives sur 4 semaines.',
    h1: 'Bulletins météo détaillés par département',
    sectionTitle: 'Organisation des bulletins quotidiens et des tendances à quatre semaines',
    breadcrumbName: 'Bulletins & 4 Semaines',
    tabId: 'bulletin',
    introParagraph:
      'Pour ceux qui préfèrent une analyse rédigée et structurée aux simples icônes, la page Bulletins propose un point complet sur la situation atmosphérique en France, accompagné d’un bulletin propre à votre département et d’une perspective semaine par semaine sur un mois.',
    sections: [
      {
        heading: 'Synthèse nationale et situation générale en Europe',
        body: 'Le bulletin quotidien explique en termes accessibles le placement des anticyclones et des dépressions sur l’Atlantique Nord et l’Europe, afin de faire comprendre l’origine des masses d’air qui traversent la France.',
      },
      {
        heading: 'Bulletin départemental et communal détaillé',
        body: 'Chaque territoire dispose d’un récapitulatif précis pour la matinée, l’après-midi et la soirée : état du ciel, températures minimales et maximales, orientation du vent et probabilités de précipitations.',
      },
      {
        heading: 'Perspectives météo sur 4 semaines',
        body: 'Le module à quatre semaines dégage les grandes lignes des prochains régimes de temps (flux océanique humide, blocage anticyclonique doux et sec, ou descente fraîche continentale) semaine après semaine.',
      },
    ],
    faq: [
      {
        question: 'Quelle est la différence entre un bulletin météo à 7 jours et une tendance à 4 semaines ?',
        answer:
          'Le bulletin à 7 jours détaille le temps jour par jour avec les horaires de pluie et les températures précises, tandis que la tendance à 4 semaines décrit l’ambiance générale de chaque semaine (plus chaude, plus fraîche, plus sèche ou plus humide que la normale).',
      },
      {
        question: 'Puis-je consulter le bulletin spécifique à mon département ?',
        answer:
          'Oui, dès que vous sélectionnez une commune ou un département dans la barre de recherche, le bulletin départemental et communal s’adapte automatiquement à votre secteur géographique.',
      },
      {
        question: 'Peut-on exporter ou imprimer un dossier météo complet ?',
        answer:
          'Un bouton d’export permet de générer un récapitulatif clair regroupant les relevés actuels, les prévisions de la semaine et les normales locales.',
      },
    ],
  },

  '/archives': {
    slug: 'archives',
    path: '/archives',
    canonicalUrl: `${BASE_SITE_URL}/archives`,
    ogImage: 'og-image.png',
    title: 'Archives météo en France depuis 1950 | Instant Météo',
    description:
      'Consultez l’historique météo jour par jour en France depuis 1950 : températures passées, cumuls de pluie, records et normales climatiques 1991-2020.',
    h1: 'Historique météo et normales de saison',
    sectionTitle: 'Recherche dans les archives climatiques et comparaison aux normales',
    breadcrumbName: 'Évolution & Archives',
    tabId: 'historicalTrends',
    introParagraph:
      'Quel temps faisait-il dans votre commune à une date précise il y a dix, trente ou soixante-dix ans ? La page Archives Météo vous permet de remonter le temps depuis 1950 et de comparer la météo actuelle aux moyennes de référence.',
    sections: [
      {
        heading: 'Consultation de la météo passée jour par jour depuis 1950',
        body: 'Sélectionnez n’importe quelle date du calendrier pour afficher les conditions reconstituées sur votre commune : température minimale à l’aube, maximale de l’après-midi, hauteur de pluie ou de neige tombée sur 24 heures et vitesse maximale du vent.',
      },
      {
        heading: 'Que représentent les normales climatiques 1991-2020 ?',
        body: 'Pour savoir si une journée est anormalement chaude ou froide, les météorologues utilisent la moyenne calculée sur trente années consécutives (la période officielle 1991-2020). Chaque fiche compare les températures du jour à ce repère historique.',
      },
      {
        heading: 'Chronologie des grands événements météo en France',
        body: 'Retrouvez les dates marquantes de l’histoire météorologique française : vagues de froid mémorables (février 1956, janvier 1985), grandes tempêtes (décembre 1999, Xynthia) et étés caniculaires (2003, 2019, 2022).',
      },
    ],
    faq: [
      {
        question: 'Comment retrouver la météo d’une date précise pour un événement passé ?',
        answer:
          'Choisissez votre commune puis sélectionnez l’année, le mois et le jour dans le sélecteur d’archives : la fiche complète de cette journée passée s’affiche immédiatement.',
      },
      {
        question: 'Pourquoi la période de référence climatique change-t-elle tous les dix ans ?',
        answer:
          'L’Organisation Météorologique Mondiale actualise la période de référence trentenaire à chaque décennie (1981-2010 puis 1991-2020) afin que les normales reflètent le climat récent tout en permettant de mesurer le réchauffement sur le long terme.',
      },
      {
        question: 'Peut-on utiliser ces archives pour vérifier une intempérie passée ?',
        answer:
          'Les relevés historiques permettent de visualiser les pics de rafales de vent et les cumuls de précipitations quotidiens enregistrés lors d’un épisode d’intempéries sur votre secteur.',
      },
    ],
  },

  '/monde-catastrophes': {
    slug: 'monde-catastrophes',
    path: '/monde-catastrophes',
    canonicalUrl: `${BASE_SITE_URL}/monde-catastrophes`,
    ogImage: 'og-monde.png',
    title: 'Phénomènes naturels majeurs dans le monde | Instant Météo',
    description:
      'Suivi mondial des événements météo et géophysiques : cyclones tropicaux, tempêtes, inondations majeures, incendies, séismes et éruptions volcaniques.',
    h1: 'Suivi mondial des événements naturels majeurs',
    sectionTitle: 'Surveillance internationale des cyclones, séismes et phénomènes extrêmes',
    breadcrumbName: 'Monde & Catastrophes',
    tabId: 'worldDisasters',
    introParagraph:
      'Au-delà des frontières françaises, cette page suit en temps réel les phénomènes naturels majeurs qui touchent la planète : cyclones tropicaux dans les bassins océaniques (notamment près des territoires français d’Outre-mer), séismes significatifs, éruptions volcaniques et grands feux de végétation.',
    sections: [
      {
        heading: 'Trajectoire et intensité des cyclones, ouragans et typhons',
        body: 'Suivez l’évolution des systèmes dépressionnaires tropicaux dans l’Atlantique (Antilles, Guyane), l’océan Indien (La Réunion, Mayotte) et le Pacifique Sud (Nouvelle-Calédonie, Polynésie française), avec leur catégorie sur l’échelle de Saffir-Simpson et leurs vents soutenus.',
      },
      {
        heading: 'Activité sismique et volcanique mondiale',
        body: 'Les secousses sismiques significatives sont répertoriées avec leur magnitude, la profondeur de l’hypocentre et la distance aux zones habitées, complétées par le suivi des volcans en activité.',
      },
      {
        heading: 'Grands incendies et inondations à l’échelle des continents',
        body: 'Visualisez les foyers thermiques majeurs et les épisodes d’inondations sévères recensés sur les cinq continents afin de suivre l’actualité environnementale internationale.',
      },
    ],
    faq: [
      {
        question: 'Quelle est la différence entre un ouragan, un typhon et un cyclone ?',
        answer:
          'Il s’agit exactement du même phénomène météorologique : on l’appelle ouragan dans l’Atlantique Nord et le Pacifique Nord-Est, typhon dans le Pacifique Nord-Ouest (Asie), et cyclone tropical dans l’océan Indien et le Pacifique Sud.',
      },
      {
        question: 'À partir de quelle vitesse de vent parle-t-on d’ouragan de catégorie 1 ?',
        answer:
          'Un système tropical atteint la catégorie 1 sur l’échelle de Saffir-Simpson lorsque ses vents moyens soutenus sur une minute dépassent 119 km/h (et la catégorie 5 au-delà de 252 km/h).',
      },
      {
        question: 'Les territoires français d’Outre-mer sont-ils couverts par ce suivi ?',
        answer:
          'Oui, une attention particulière est portée aux bassins cycloniques et sismiques entourant la Guadeloupe, la Martinique, Saint-Martin, La Réunion, Mayotte, la Nouvelle-Calédonie et la Polynésie.',
      },
    ],
  },

  '/climat': {
    slug: 'climat',
    path: '/climat',
    canonicalUrl: `${BASE_SITE_URL}/climat`,
    ogImage: 'og-image.png',
    title: 'Climat & Tendances Saisonnières 8 Mois | Instant Météo',
    description:
      'Projections climatiques saisonnières sur 8 mois en France, suivi du cycle El Niño / La Niña (ENSO) et évolution des températures annuelles.',
    h1: 'Tendances saisonnières et bilans climatiques',
    sectionTitle: 'Analyse des tendances à long terme et des cycles océaniques',
    breadcrumbName: 'Climat & 8 Mois',
    tabId: 'eightMonths',
    introParagraph:
      'L’espace Climat explore l’évolution de l’atmosphère sur le temps long : tendances saisonnières pour les prochains mois en France, influence des grands cycles océaniques mondiaux et suivi de l’écart thermique annuel par rapport aux décennies passées.',
    sections: [
      {
        heading: 'Tendances saisonnières mois par mois sur 8 mois',
        body: 'Les projections saisonnières n’ont pas vocation à prévoir la météo d’un jour précis, mais à estimer si les prochains mois s’annoncent globalement plus chauds, plus frais, plus secs ou plus arrosés que la moyenne habituelle en France.',
      },
      {
        heading: 'Influence des cycles El Niño, La Niña et de l’Atlantique Nord',
        body: 'Les variations de température de surface des océans (cycle ENSO dans le Pacifique) et l’Oscillation Nord-Atlantique (NAO) modifient la circulation des courants-jets et orientent la fréquence des hivers doux et humides ou des étés chauds en Europe.',
      },
      {
        heading: 'Évolution des températures moyennes en France depuis le XXe siècle',
        body: 'Les graphiques d’évolution annuelle illustrent la progression des températures moyennes, la diminution du nombre de jours de gel en plaine et la fréquence accrue des vagues de chaleur estivales.',
      },
    ],
    faq: [
      {
        question: 'Comment une tendance saisonnière peut-elle voir à plusieurs mois d’échéance ?',
        answer:
          'Contrairement à l’air qui change rapidement, les océans, la banquise et l’humidité des sols possèdent une forte inertie thermique qui influence durablement la circulation atmosphérique sur plusieurs mois.',
      },
      {
        question: 'Qu’est-ce que l’Oscillation Nord-Atlantique (NAO) pour la météo en France ?',
        answer:
          'C’est la différence de pression entre l’anticyclone des Açores et la dépression d’Islande : lorsqu’elle est positive en hiver, elle dirige un flux océanique doux et pluvieux sur la France ; lorsqu’elle est négative, elle favorise les descentes d’air froid.',
      },
      {
        question: 'Que mesure l’anomalie thermique affichée en degrés (°C) ?',
        answer:
          'Elle mesure l’écart entre la température moyenne observée sur un mois ou une année et la température normale de référence calculée sur la période 1991-2020.',
      },
    ],
  },

  '/communaute': {
    slug: 'communaute',
    path: '/communaute',
    canonicalUrl: `${BASE_SITE_URL}/communaute`,
    ogImage: 'og-image.png',
    title: 'Signalements météo participatifs en France | Instant Météo',
    description:
      'Partagez et consultez les observations météo des habitants en direct : chutes de neige, grêle, orages, rafales de vent, brouillard et discussions locales.',
    h1: 'Observations météo partagées par les habitants',
    sectionTitle: 'Fonctionnement des signalements citoyens et de l’entraide locale',
    breadcrumbName: 'Communauté & Signalements',
    tabId: 'discussionGroup',
    introParagraph:
      'Même les réseaux de mesure les plus denses ne peuvent pas voir chaque flocon de neige, chaque averse de grêle localisée ou chaque nappe de brouillard au fond d’une vallée. L’espace Communauté permet aux habitants et aux passionnés de partager en direct ce qu’ils observent depuis chez eux.',
    sections: [
      {
        heading: 'Carte participative des phénomènes observés au sol',
        body: 'En quelques secondes, signalez l’apparition de neige, de verglas, de grêle, d’un orage ou de fortes rafales dans votre commune. Votre observation apparaît sur la carte pour informer les habitants et automobilistes des environs.',
      },
      {
        heading: 'Validation croisée avec les paramètres météo locaux',
        body: 'Pour garantir la qualité des informations affichées, chaque signalement est accompagné du contexte météorologique local (température et humidité du secteur) afin d’éviter les erreurs manifestes.',
      },
      {
        heading: 'Fil d’échange et suivi collectif lors des épisodes météo marquants',
        body: 'Échangez vos observations avec la communauté météo pour suivre en direct la progression d’une ligne orageuse ou la tenue de la neige au sol.',
      },
    ],
    faq: [
      {
        question: 'Comment publier une observation météo sur ma commune ?',
        answer:
          'Cliquez sur le bouton de signalement, choisissez le phénomène observé (pluie, neige, orage, vent, ciel dégagé) et précisez éventuellement un court commentaire : votre observation est immédiatement visible.',
      },
      {
        question: 'Pourquoi les observations des habitants sont-elles utiles en hiver ?',
        answer:
          'Lors d’un épisode neigeux en plaine, un écart d’un demi-degré suffit à transformer la pluie en neige : seul un observateur au sol peut confirmer instantanément si les flocons tiennent sur la chaussée.',
      },
      {
        question: 'La participation au fil communautaire est-elle gratuite ?',
        answer:
          'Oui, le partage d’observations et la participation aux échanges météo sont entièrement gratuits et ouverts à tous.',
      },
    ],
  },

  '/competition': {
    slug: 'competition',
    path: '/competition',
    canonicalUrl: `${BASE_SITE_URL}/competition`,
    ogImage: 'og-image.png',
    title: 'Quiz météo et défis de prévision | Instant Météo',
    description:
      'Testez vos connaissances avec le quiz météo et les défis de prévision : estimez les températures et les pluies en France pour progresser au classement.',
    h1: 'Quiz météo et classement des pronostiqueurs',
    sectionTitle: 'Règles du jeu de prévision et des quiz pédagogiques',
    breadcrumbName: 'Quiz & Défis Météo',
    tabId: 'competitive',
    introParagraph:
      'Apprenez à décrypter l’atmosphère tout en vous mesurant aux autres passionnés : l’espace Quiz & Défis propose des questions pédagogiques sur les phénomènes météo ainsi que des pronostics de prévision où la précision de vos estimations est récompensée.',
    sections: [
      {
        heading: 'Défis de prévision : mettez-vous dans la peau d’un prévisionniste',
        body: 'Analysez les indices disponibles pour estimer la température maximale, le cumul de pluie ou la vitesse du vent sur une station donnée. Plus votre pronostic est proche de la réalité, plus vous marquez de points.',
      },
      {
        heading: 'Quiz thématiques sur les nuages, le climat et les records',
        body: 'Des séries de questions variées vous permettent de réviser la classification des nuages, les mécanismes des orages, les vents régionaux français et les grands records climatiques.',
      },
      {
        heading: 'Classement général et progression des joueurs',
        body: 'Cumulez de l’expérience au fil de vos bonnes réponses pour faire évoluer votre grade de prévisionniste et figurer au tableau d’honneur des meilleurs joueurs.',
      },
    ],
    faq: [
      {
        question: 'Comment sont attribués les points lors des défis météo ?',
        answer:
          'Le score dépend de la justesse de votre réponse et de votre régularité : une série de bonnes réponses consécutives déclenche un multiplicateur de points.',
      },
      {
        question: 'Faut-il être spécialiste en météorologie pour participer au quiz ?',
        answer:
          'Pas du tout : les questions comportent plusieurs niveaux de difficulté et chaque réponse est accompagnée d’une explication claire pour apprendre pas à pas.',
      },
      {
        question: 'Comment enregistrer mon score dans le classement des joueurs ?',
        answer:
          'Choisissez simplement un pseudonyme avant de lancer votre partie : vos points sont automatiquement sauvegardés et synchronisés avec le classement général.',
      },
    ],
  },

  '/catastrophes-direct': {
    slug: 'catastrophes-direct',
    path: '/catastrophes-direct',
    canonicalUrl: `${BASE_SITE_URL}/catastrophes-direct`,
    ogImage: 'og-monde.png',
    title: 'Catastrophes naturelles en direct (USGS, NASA, GDACS, NHC) | Instant Météo',
    description:
      'Suivi en direct des catastrophes naturelles : séismes USGS, feux actifs NASA FIRMS/EONET, alertes GDACS, cyclones NHC/JTWC avec cône d’incertitude et crues Vigicrues.',
    h1: 'Catastrophes naturelles en direct — Séismes, Feux, Cyclones et Crues',
    sectionTitle: 'Flux ouverts certifiés et surveillance des risques autour de votre position',
    breadcrumbName: 'Catastrophes en Direct',
    tabId: 'worldDisasters',
    introParagraph:
      'Consultez en temps réel la carte mondiale et française des événements majeurs issus exclusivement de flux ouverts officiels (USGS, NASA EONET/FIRMS, GDACS, NOAA NHC/JTWC et Vigicrues), avec horodatage de fraîcheur, alertes de proximité, trajectoires cycloniques et signalements citoyens modérés.',
    sections: [
      {
        heading: 'Sources officielles en direct et transparence des données',
        body: 'Chaque événement affiche explicitement sa source et son ancienneté réelle (Officiel pour USGS, NASA, GDACS, NHC, Vigicrues ; Estimé pour les historiques convectifs). Aucune fausse alerte n’est générée en l’absence de flux actif.',
      },
      {
        heading: 'Alertes autour de votre position et fiches détaillées',
        body: 'Le moteur de proximité calcule automatiquement la distance jusqu’aux séismes M5+ (< 300 km), feux actifs (< 20 km) et crues en amont, avec accès à la chronologie, population exposée et consignes de sécurité.',
      },
      {
        heading: 'Statistiques pluriannuelles et bascule Mode Urgence',
        body: 'Comparez le bilan annuel en cours à la moyenne historique, explorez la carte de densité spatiale et accédez en un clic au Mode Urgence hors ligne (112, 18, 15, 115).',
      },
    ],
    faq: [
      {
        question: 'D’où proviennent les données affichées sur la carte des catastrophes ?',
        answer:
          'Elles proviennent en direct de l’USGS (séismes), de la NASA FIRMS/GIBS et EONET (incendies, volcans, tempêtes), de GDACS, du NOAA NHC et JTWC (cyclones) et de Vigicrues/Hub’Eau (crues en France).',
      },
      {
        question: 'Comment fonctionne la détection d’alerte autour de ma commune ?',
        answer:
          'Votre station active est comparée en continu aux coordonnées des événements récents pour signaler un séisme M5+ à moins de 300 km, un foyer thermique à moins de 20 km ou une crue dans votre département.',
      },
      {
        question: 'Les signalements citoyens sont-ils vérifiés ?',
        answer:
          'Oui, les signalements d’événements naturels font l’objet d’une file de modération administrateur avant publication définitive.',
      },
    ],
  },

  '/risque-avalanche-alpes': {
    slug: 'risque-avalanche-alpes',
    path: '/risque-avalanche-alpes',
    canonicalUrl: `${BASE_SITE_URL}/risque-avalanche-alpes`,
    ogImage: 'og-nature.png',
    title: 'Risque Avalanche Alpes, Pistes 3D, Neige & Webcams | Instant Météo',
    description:
      'Conditions ski et risque d’avalanche dans les Alpes (Savoie, Vanoise, Mont-Blanc, Isère, Hautes-Alpes) : BERA 1 à 5, carte 3D des pistes, neige par palier de 100 m, LPN et webcams.',
    h1: 'Risque Avalanche Alpes — Plan des Pistes 3D, Neige, BERA et Webcams',
    sectionTitle: 'Nivologie alpine, manteau neigeux par orientation, pistes 3D et webcams',
    breadcrumbName: 'Risque Avalanche & Ski Alpes',
    tabId: 'natureTerritories',
    introParagraph:
      'Préparez vos journées ski et vos sorties dans les Alpes du Nord et du Sud (Pralognan-la-Vanoise, Chamonix, Val Thorens, Valloire, Serre Chevalier) avec le plan des pistes 3D, l’indice BERA (1 à 5), l’enneigement par palier de 100 m et 8 orientations, la limite pluie-neige horaire et les webcams.',
    sections: [
      {
        heading: 'Plan des pistes 3D, ouvertures et analyse des disciplines hivernales',
        body: 'Repérez les pistes alpines, nordiques, itinéraires freeride et remontées mécaniques directement sur le relief 3D et consultez l’ouverture par difficulté.',
      },
      {
        heading: 'Profil nivologique par palier de 100 m, 8 orientations et LPN 24 h',
        body: 'Analysez la hauteur de neige, la tenue au sol selon les 8 orientations (N à NO), le vent sur les crêtes et la limite pluie-neige heure par heure.',
      },
      {
        heading: 'Sécurité avalanche, bulletin montagne et webcams en direct',
        body: 'Vérifiez l’indice BERA, la visibilité sur les webcams des domaines alpins et les recommandations avant toute sortie hors-piste.',
      },
    ],
    faq: [
      {
        question: 'Cet outil remplace-t-il le BERA officiel de Météo-France ?',
        answer:
          'Non : en montagne, consultez systématiquement le Bulletin d’Estimation du Risque d’Avalanche (BERA) officiel et la carte de vigilance sur vigilance.meteofrance.fr avant toute sortie hors-piste.',
      },
      {
        question: 'Comment lire les 8 orientations d’enneigement et de danger ?',
        answer:
          'Chaque orientation (N, NE, E, SE, S, SO, O, NO) indique l’exposition au soleil, l’accumulation liée au vent et la différence d’épaisseur et d’instabilité du manteau neigeux.',
      },
      {
        question: 'À quoi correspond la limite pluie-neige (LPN) affichée ?',
        answer:
          'Elle indique l’altitude estimée à laquelle les flocons se transforment en pluie heure par heure, calculée à partir de l’isotherme 0 °C et de l’intensité des précipitations.',
      },
    ],
  },

  '/enneigement-pyrenees': {
    slug: 'enneigement-pyrenees',
    path: '/enneigement-pyrenees',
    canonicalUrl: `${BASE_SITE_URL}/enneigement-pyrenees`,
    ogImage: 'og-nature.png',
    title: 'Enneigement Pyrénées — Pistes 3D, Neige, Ouvertures & Webcams | Instant Météo',
    description:
      'Enneigement en direct dans les Pyrénées : hauteur de neige pied/sommet, carte 3D des pistes, ouvertures ski alpin/fond/rando, LPN horaire, alertes poudreuse et webcams.',
    h1: 'Enneigement Pyrénées — Stations de Ski, Pistes 3D, Neige et Webcams',
    sectionTitle: 'Relevés neigeux pyrénéens, plan des pistes 3D, activités d’hiver et webcams',
    breadcrumbName: 'Enneigement & Ski Pyrénées',
    tabId: 'natureTerritories',
    introParagraph:
      'Suivez l’enneigement et la météo ski dans les Pyrénées : hauteurs mesurées au pied et au sommet, carte 3D des pistes et remontées, cumuls de neige fraîche 24/48/72 h, profil par palier de 100 m, limite pluie-neige sur la journée et webcams panoramiques.',
    sections: [
      {
        heading: 'Plan des pistes 3D et météo par tranche de 100 m',
        body: 'Chaque station affiche les pistes par niveau de difficulté, les conditions pied de piste, mi-pente et sommet ainsi que la neige selon l’orientation des versants.',
      },
      {
        heading: 'Tendance enneigement sur 7 jours et limite pluie-neige horaire',
        body: 'Suivez heure par heure la limite pluie-neige, les chutes attendues sur 7 jours et les fenêtres de soleil idéales pour le ski.',
      },
      {
        heading: 'Webcams en direct et bulletin montagne synthétique',
        body: 'Vérifiez l’état du manteau neigeux sur les webcams des stations pyrénéennes et préparez vos sorties ski alpin, fond, raquettes ou luge.',
      },
    ],
    faq: [
      {
        question: 'Comment sont calculées les alertes poudreuse dans les Pyrénées ?',
        answer:
          'Elles se déclenchent automatiquement dès que la prévision cumulée de neige fraîche atteint des seuils significatifs sur les 48 prochaines heures sur le massif sélectionné.',
      },
      {
        question: 'Les hauteurs de neige et ouvertures proviennent-elles de mesures réelles ?',
        answer:
          'Les relevés neigeux, ouvertures de pistes/remontées et profils horaires sont issus de sources météorologiques et stations en direct avec indication claire de leur provenance.',
      },
      {
        question: 'Puis-je consulter les webcams et pistes des stations des Pyrénées ?',
        answer:
          'Oui, chaque domaine pyrénéen dispose d’une carte 3D avec les pistes tracées, de l’analyse par activité d’hiver et des webcams panoramiques disponibles.',
      },
    ],
  },

  '/risque-incendie-secheresse': {
    slug: 'risque-incendie-secheresse',
    path: '/risque-incendie-secheresse',
    canonicalUrl: `${BASE_SITE_URL}/risque-incendie-secheresse`,
    ogImage: 'og-nature.png',
    title: 'Risque Incendie, Sécheresse VigiEau, Nappes BRGM & Fumées | Instant Météo',
    description:
      'Surveillance officielle sécheresse et feux de forêt en France : arrêtés VigiEau/Propluvia, nappes phréatiques Hub’Eau BRGM, Indice Forêt Météo (IFM) et qualité de l’air CAMS.',
    h1: 'Risque Incendie & Sécheresse — Arrêtés VigiEau, Nappes BRGM et Fumées',
    sectionTitle: 'Restrictions d’eau officielles, piézométrie des nappes et dispersion des fumées',
    breadcrumbName: 'Risque Incendie & Sécheresse',
    tabId: 'natureTerritories',
    introParagraph:
      'Consultez pour votre commune les arrêtés de restriction d’eau officiels VigiEau, le niveau en direct de la nappe phréatique la plus proche via Hub’Eau BRGM, l’Indice Forêt Météo (IFM) et la qualité de l’air CAMS avec axe de dispersion des fumées.',
    sections: [
      {
        heading: 'Arrêtés préfectoraux VigiEau en direct',
        body: 'Identifiez immédiatement si votre commune se situe en niveau Vigilance, Alerte, Alerte Renforcée ou Crise sécheresse pour les eaux superficielles et souterraines.',
      },
      {
        heading: 'Piézométrie des nappes phréatiques Hub’Eau / BRGM',
        body: 'Suivez la profondeur et la tendance de la nappe d’eau souterraine de référence sur les 12 derniers mois.',
      },
      {
        heading: 'Indice Forêt Météo (IFM), particules PM2.5 et fumées',
        body: 'Évaluez l’inflammabilité de la végétation ainsi que les concentrations en particules fines PM2.5/PM10 et l’axe sous le vent de propagation des fumées.',
      },
    ],
    faq: [
      {
        question: 'Les niveaux de restriction d’eau VigiEau sont-ils officiels ?',
        answer:
          'Oui, ils sont interrogés directement sur l’API publique officielle api.vigieau.gouv.fr pour les coordonnées de votre commune.',
      },
      {
        question: 'D’où proviennent les relevés des nappes phréatiques ?',
        answer:
          'Ils proviennent en direct de l’API nationale Hub’Eau (BRGM / Eaufrance) pour la station piézométrique la plus proche.',
      },
      {
        question: 'Comment suivre les panaches de fumée en cas d’incendie ?',
        answer:
          'La section Qualité de l’air affiche les particules PM2.5 et PM10 mesurées par CAMS ainsi que la direction du panache calculée selon le vent à 10 m.',
      },
    ],
  },

  '/webcams': {
    slug: 'webcams',
    path: '/webcams',
    canonicalUrl: `${BASE_SITE_URL}/webcams`,
    ogImage: 'og-monde.png',
    title: 'Webcams Monde en Direct (1 par commune) | Instant Météo',
    description:
      'Parcourez plus de 3 400 webcams légales en direct dans 75 pays, actualisées en continu : côtes, montagne, villes et ports. Limite stricte : 1 par commune.',
    h1: 'Webcams du Monde en Direct — 1 caméra par commune',
    sectionTitle: 'Plus de 3 400 webcams publiques en direct actualisées en continu',
    breadcrumbName: 'Webcams Monde',
    tabId: 'webcams',
    introParagraph:
      'Explorez en direct plus de 3 400 webcams légales et publiques réparties dans 75 pays (côtes, montagnes, villes, ports, nature et axes routiers). Chaque flux s’actualise en continu avec une limite stricte de 1 webcam maximum par commune.',
    sections: [
      {
        heading: 'Sources publiques légales et rafraîchissement continu',
        body: 'Les flux proviennent exclusivement de réseaux publics, open data et plateformes autorisées (Roundshot, Panomax, Foto-Webcam, Vision-Environnement, Digitraffic, WebCamera, HDOnTap, etc.) et s’actualisent automatiquement toutes les 45 secondes.',
      },
      {
        heading: 'Une seule webcam maximum par commune',
        body: 'La déduplication stricte par couple pays/commune conserve automatiquement le flux le plus fiable afin d’offrir une couverture géographique mondiale claire, sans doublons.',
      },
      {
        heading: 'Recherche rapide, filtres et visionneuse plein écran mobile',
        body: 'Filtrez instantanément par commune, pays, continent ou catégorie et ouvrez chaque caméra en mode plein écran optimisé pour téléphone et ordinateur avec relais sécurisé en cas de blocage direct.',
      },
    ],
    faq: [
      {
        question: 'Les webcams affichées sont-elles toutes légales ?',
        answer:
          'Oui, seules les webcams publiques issues de réseaux officiels, d’open data et de plateformes publiques autorisées sont indexées, sans aucun flux privé.',
      },
      {
        question: 'Pourquoi une seule webcam par commune ?',
        answer:
          'La page Webcams Monde applique une déduplication stricte pour couvrir le maximum de communes différentes dans le monde, tandis que les pages Montagne et Plage conservent toutes leurs caméras locales.',
      },
      {
        question: 'Les webcams fonctionnent-elles sur téléphone en continu ?',
        answer:
          'Oui, les images s’actualisent automatiquement tant que l’onglet est visible et basculent si besoin via un relais HTTPS sécurisé pour rester lisibles sur iOS et Android.',
      },
    ],
  },
};

export const CITY_URL_ALIASES: Record<string, string> = ALL_CITY_URL_ALIASES;

export const THEMATIC_URL_ALIASES: Record<string, string> = {
  '/accueil': '/',
  '/home': '/',
  '/methodologie': '/',
  '/fr': '/',
  '/paratonnerre': '/',
  '/paratonnerre.html': '/',
  '/webcam': '/webcams',
  '/meteo-en-direct': '/direct',
  '/temps-reel': '/direct',
  '/skymap.html': '/skymap',
  '/skymap3d': '/skymap',
  '/carte-3d': '/skymap',
  '/ciel-3d': '/skymap',
  '/sports': '/skymap',
  '/sport': '/skymap',
  '/route': '/skymap',
  '/trajets': '/skymap',
  '/radar-pluie': '/radar',
  '/radar-meteo': '/radar',
  '/vigilance': '/vigilances',
  '/alertes': '/vigilances',
  '/nuage': '/nuages',
  '/satellite': '/nuages',
  '/nephologie': '/nuages',
  '/modeles': '/nuages',
  '/modele': '/nuages',
  '/modeles-meteo': '/nuages',
  '/previsions': '/14-jours',
  '/previsions-14-jours': '/14-jours',
  '/previsions-15-jours': '/14-jours',
  '/previsions-meteo': '/14-jours',
  '/tendances': '/14-jours',
  '/tendance-14-jours': '/14-jours',
  '/14jours': '/14-jours',
  '/14-jours.html': '/14-jours',
  '/tendances-14jours': '/14-jours',
  '/montagne': '/montagne-plages-nature',
  '/neige': '/stations-ski',
  '/ski': '/stations-ski',
  '/stations-de-ski': '/stations-ski',
  '/plan-des-pistes': '/stations-ski',
  '/meteo-ski': '/stations-ski',
  '/meteo-montagne': '/montagne-plages-nature',
  '/plages': '/montagne-plages-nature',
  '/plage': '/montagne-plages-nature',
  '/littoral': '/montagne-plages-nature',
  '/mer': '/montagne-plages-nature',
  '/marees': '/montagne-plages-nature',
  '/meteo-des-plages': '/montagne-plages-nature',
  '/secheresse-incendie': '/montagne-plages-nature',
  '/vigi-secheresse-incendie': '/montagne-plages-nature',
  '/secheresse': '/montagne-plages-nature',
  '/incendie': '/montagne-plages-nature',
  '/feux': '/montagne-plages-nature',
  '/qualite-air': '/montagne-plages-nature',
  '/cours-d-eau': '/montagne-plages-nature',
  '/vigicrues': '/montagne-plages-nature',
  '/crues': '/montagne-plages-nature',
  '/rivieres': '/montagne-plages-nature',
  '/cartes': '/cartes-thematiques',
  '/carte-france': '/cartes-thematiques',
  '/comparateur': '/cartes-thematiques',
  '/bulletin': '/bulletins',
  '/4-semaines': '/bulletins',
  '/archive': '/archives',
  '/historique': '/archives',
  '/histoire': '/archives',
  '/records': '/archives',
  '/normales': '/archives',
  '/monde': '/monde-catastrophes',
  '/catastrophes': '/monde-catastrophes',
  '/saisonnier': '/climat',
  '/8-mois': '/climat',
  '/evolution-climatique': '/climat',
  '/observations': '/communaute',
  '/forum': '/communaute',
  '/quiz': '/competition',
  '/jeu': '/competition',
  '/jeu-meteo': '/competition',
};

const CITY_SEO_CACHE_FR: Record<string, PageSeoMetadata> = {};
const CITY_SEO_CACHE_EN: Record<string, PageSeoMetadata> = {};

export function stripLocalePrefix(rawPathname: string): {
  locale: SupportedLocaleCode;
  path: string;
} {
  let clean = (rawPathname || '/').split('?')[0].split('#')[0].trim().toLowerCase();
  clean = clean.replace(/\/+/g, '/');
  if (!clean.startsWith('/')) clean = '/' + clean;
  if (clean.length > 1 && clean.endsWith('/')) {
    clean = clean.slice(0, -1);
  }
  if (clean === '/en') {
    return { locale: 'en', path: '/' };
  }
  if (clean.startsWith('/en/')) {
    const rest = clean.slice(3);
    return { locale: 'en', path: rest || '/' };
  }
  return { locale: 'fr', path: clean || '/' };
}

export function buildLocalizedPath(
  basePath: string,
  locale: SupportedLocaleCode = 'fr'
): string {
  const { path } = stripLocalePrefix(basePath);
  const normalizedBase = path === '/' ? '/' : path;
  if (locale === 'en') {
    return normalizedBase === '/' ? '/en' : `/en${normalizedBase}`;
  }
  return normalizedBase;
}

export function buildLocalizedUrl(
  basePath: string,
  locale: SupportedLocaleCode = 'fr'
): string {
  return `${BASE_SITE_URL}${buildLocalizedPath(basePath, locale)}`;
}

export function getPageOgImageUrl(seoData: PageSeoMetadata): string {
  const img = (seoData.ogImage || 'og-image.png').replace(/^\/+/, '');
  return `${BASE_SITE_URL}/${img}`;
}

export function buildCitySeoConfigFr(
  city: MajorCitySeoConfig | CanonicalFrenchCity
): PageSeoMetadata {
  const cached = CITY_SEO_CACHE_FR[city.path];
  if (cached) return cached;

  const postal = city.postalCode || '';
  const cityWithPostal = postal ? `${city.cityName} ${postal}` : city.cityName;
  const microclimaticClause = city.microclimaticTrait
    ? ` ${city.microclimaticTrait}.`
    : '';
  const windClause = city.localWind
    ? ` Exposition aux vents locaux : ${city.localWind}.`
    : '';
  const stageOrMassif = city.massif
    ? `massif ${city.massif}`
    : city.elevationStage || `altitude ${city.altitude} m`;

  const result: PageSeoMetadata = {
    slug: city.slug,
    path: city.path,
    canonicalUrl: `${BASE_SITE_URL}${city.path}`,
    ogImage: city.massif ? 'og-nature.png' : 'og-image.png',
    title: `Météo ${cityWithPostal} — Prévisions & Radar | Instant Météo`,
    description: `Météo ${cityWithPostal} en direct (${city.department}) : température, pluie dans l'heure par radar HD, prévisions 48h et 14 jours, alertes météo officielles.`,
    h1: `Météo ${cityWithPostal} — Observations en direct et prévisions à 14 jours`,
    sectionTitle: `Climatologie locale, prévisions heure par heure et radar pluie à ${city.cityName}`,
    breadcrumbName: `Météo ${city.cityName}`,
    tabId: 'realtime',
    introParagraph: `Suivez en temps réel la météo à ${cityWithPostal} (${city.department}, région ${city.region}, ${stageOrMassif}, altitude ${city.altitude} m). Retrouvez la température sous abri, le ressenti thermique, le risque de pluie dans l'heure par radar Doppler, le chronogramme 48 heures et la tendance complète à 7 et 14 jours.`,
    sections: [
      {
        heading: `Spécificités climatiques de ${city.cityName} (${city.region})`,
        body: `Située à ${city.altitude} mètres d'altitude dans le département ${city.department}, la commune de ${city.cityName} (${stageOrMassif}) se caractérise par un climat ${city.climateZone.toLowerCase()}.${microclimaticClause}${windClause} Les modèles haute résolution AROME (1,3 km) et ECMWF ajustent les prévisions locales au relief exact.`,
      },
      {
        heading: `Suivi des précipitations et radar de pluie sur ${city.cityName}`,
        body: `Le suivi immédiat et le radar des pluies permettent d'anticiper minute par minute le passage des averses, des fronts pluvieux et des cellules orageuses au-dessus de ${city.cityName} et de ses environs (${city.department}).`,
      },
      {
        heading: `Records météorologiques de référence à ${city.cityName}`,
        body: `Les archives climatiques de la station de référence pour ${city.cityName} font état d'un record de chaleur de +${city.recordMax}°C, d'un record de froid de ${city.recordMin}°C et d'un cumul maximal de pluie en 24 heures de ${city.recordRain24h} mm.`,
      },
    ],
    faq: [
      {
        question: `Quel temps fait-il aujourd'hui à ${cityWithPostal} ?`,
        answer: `Consultez en haut de cette page le relevé en direct pour ${city.cityName} (${city.altitude} m) : température actuelle, ressenti, humidité, rafales de vent, pression atmosphérique et évolution heure par heure.`,
      },
      {
        question: `Va-t-il pleuvoir dans l'heure à ${city.cityName} ?`,
        answer: `Le radar Doppler analyse les précipitations en direct par pas de 5 minutes pour indiquer l'imminence d'une averse à ${city.cityName}.`,
      },
      {
        question: `Quelles sont les prévisions météo à 7 et 14 jours pour ${cityWithPostal} ?`,
        answer: `Le tableau quotidien détaille pour chaque journée à ${city.cityName} les températures minimales et maximales, le cumul de pluie attendu, la vitesse du vent et l'indice UV.`,
      },
    ],
  };

  CITY_SEO_CACHE_FR[city.path] = result;
  return result;
}

export function buildCitySeoConfigEn(
  city: MajorCitySeoConfig | CanonicalFrenchCity
): PageSeoMetadata {
  const cached = CITY_SEO_CACHE_EN[city.path];
  if (cached) return cached;

  const postal = city.postalCode || '';
  const cityWithPostal = postal ? `${city.cityName} ${postal}` : city.cityName;
  const microclimaticClause = city.microclimaticTrait
    ? ` Local setting: ${city.microclimaticTrait}.`
    : '';
  const windClause = city.localWind
    ? ` Prevailing local winds: ${city.localWind}.`
    : '';
  const stageOrMassif = city.massif
    ? `${city.massif} massif`
    : city.elevationStage || `${city.altitude} m elevation`;

  const result: PageSeoMetadata = {
    slug: city.slug,
    path: city.path,
    canonicalUrl: `${BASE_SITE_URL}/en${city.path}`,
    ogImage: city.massif ? 'og-nature.png' : 'og-image.png',
    title: `${city.cityName} Weather (${city.deptCode}) — Forecast & Radar | Instant Weather`,
    description: `Live weather in ${cityWithPostal} (${city.region}): real-time temperature, 1-hour rain radar, 48-hour and 14-day forecasts calibrated to ${city.altitude} m.`,
    h1: `${city.cityName} Weather (${city.deptCode}) — Live Observations and 14-Day Forecast`,
    sectionTitle: `Local Climate, Hourly Forecasts and Rain Radar in ${city.cityName}`,
    breadcrumbName: `${city.cityName} Weather`,
    tabId: 'realtime',
    introParagraph: `Track real-time weather in ${cityWithPostal} (${city.department}, ${city.region}, ${stageOrMassif}, elevation ${city.altitude} m). View current temperature, wind chill / heat index, next-hour Doppler rain radar nowcasting, 48-hour hourly trends and 14-day forecasts.`,
    sections: [
      {
        heading: `Local climate characteristics of ${city.cityName} (${city.region})`,
        body: `Located at ${city.altitude} meters elevation in ${city.department}, ${city.cityName} features a ${city.climateZone} climate regime.${microclimaticClause}${windClause} High-resolution AROME (1.3 km) and ECMWF IFS models calibrate local forecasts for terrain and urban effects.`,
      },
      {
        heading: `Rain radar and precipitation nowcasting in ${city.cityName}`,
        body: `Short-range 5-minute precipitation nowcasting and live Doppler radar track approaching rain bands, showers and thunderstorm cells across ${city.cityName} (${city.department}).`,
      },
      {
        heading: `Reference climate records in ${city.cityName}`,
        body: `Reference climate archives for ${city.cityName} record an all-time high temperature of +${city.recordMax}°C, an all-time low of ${city.recordMin}°C and a 24-hour rainfall record of ${city.recordRain24h} mm.`,
      },
    ],
    faq: [
      {
        question: `What is the current weather in ${city.cityName} today?`,
        answer: `Check the live telemetry card at the top of this page for ${city.cityName} (${city.altitude} m): current temperature, feels-like index, humidity, wind gusts, barometric pressure and hourly trend.`,
      },
      {
        question: `Will it rain in the next hour in ${city.cityName}?`,
        answer: `The Precipitation Nowcasting module analyzes live Doppler radar echoes in 5-minute steps to indicate exact rain start and end times in ${city.cityName}.`,
      },
      {
        question: `What is the 7-day and 14-day weather forecast for ${city.cityName}?`,
        answer: `The daily forecast table provides minimum and maximum temperatures, precipitation probabilities, wind gusts and UV index day by day for ${city.cityName}.`,
      },
    ],
  };

  CITY_SEO_CACHE_EN[city.path] = result;
  return result;
}

export function extractPostalCodeFromStation(station: {
  name?: string;
  department?: string;
  postalCode?: string;
  id?: string;
}): string {
  if (station.postalCode && /^\d{5}$/.test(station.postalCode.trim())) {
    if (
      station.name &&
      station.name.toLowerCase().includes('paris') &&
      station.postalCode.startsWith('75')
    ) {
      return '75000';
    }
    return station.postalCode.trim();
  }
  if (station.id && FRENCH_CITY_BY_STATION_ID[station.id]?.postalCode) {
    return FRENCH_CITY_BY_STATION_ID[station.id].postalCode;
  }
  if (station.department) {
    const deptMatch = station.department.match(/^(\d{2,3}|2[AB])/i);
    if (deptMatch) {
      const code = deptMatch[1].toUpperCase();
      if (code === '75') return '75000';
      if (code === '2A') return '20000';
      if (code === '2B') return '20200';
      if (code.length === 2) return `${code}000`;
      if (code.length === 3) return `${code}00`;
    }
  }
  return '';
}

export function getLocalityCleanName(stationName: string): string {
  if (!stationName) return 'France';
  return cleanLocalityTitleName(stationName) || 'France';
}

export function getLocalitySeoData(
  station: {
    id?: string;
    name: string;
    department?: string;
    region?: string;
    postalCode?: string;
    altitude?: number;
    climateZone?: string;
    allTimeRecordMax?: number;
    allTimeRecordMin?: number;
    allTimeRecordRain24h?: number;
  },
  lang: string = 'fr'
): PageSeoMetadata {
  const locale = normalizeSupportedLocale(lang);
  if (station.id && FRENCH_CITY_BY_STATION_ID[station.id]) {
    const catalogCity = FRENCH_CITY_BY_STATION_ID[station.id];
    return locale === 'en'
      ? buildCitySeoConfigEn(catalogCity)
      : buildCitySeoConfigFr(catalogCity);
  }
  const cleanName = getLocalityCleanName(station.name);
  const slug = slugifyCityName(cleanName);
  if (slug && FRENCH_CITY_BY_SLUG[slug]) {
    const catalogCity = FRENCH_CITY_BY_SLUG[slug];
    return locale === 'en'
      ? buildCitySeoConfigEn(catalogCity)
      : buildCitySeoConfigFr(catalogCity);
  }

  const zip = extractPostalCodeFromStation(station);
  const displayLocality = zip ? `${cleanName} ${zip}` : cleanName;
  const fallbackCanonicalFr = `${BASE_SITE_URL}/`;
  const fallbackCanonicalEn = `${BASE_SITE_URL}/en`;

  if (locale === 'en') {
    return {
      slug: slug || 'home',
      path: '/',
      canonicalUrl: fallbackCanonicalEn,
      ogImage: 'og-image.png',
      title: `${displayLocality} Weather — Live Forecast & Radar | Instant Weather`,
      description: `Live weather in ${displayLocality}${station.department ? ` (${station.department})` : ''}: current temperature, 1-hour rain radar, 48-hour and 14-day forecasts.`,
      h1: `${displayLocality} Weather — Live Observations and 14-Day Forecast`,
      sectionTitle: `Local climate, hourly forecasts and rain radar in ${cleanName}`,
      breadcrumbName: `${cleanName} Weather`,
      tabId: 'realtime',
      introParagraph: `Track real-time weather in ${displayLocality}${station.department ? ` (${station.department})` : ''}. View current temperature, feels-like index, Doppler rain radar and 14-day forecasts.`,
      sections: [
        {
          heading: `Local weather and climate in ${cleanName}`,
          body: `View continuous local forecasts for ${cleanName} updated from high-resolution Météo-France AROME and ECMWF IFS models.`,
        },
        {
          heading: `Live rain radar in ${cleanName}`,
          body: `Anticipate approaching rain showers, frontal systems and storms over ${cleanName} with 5-minute Doppler radar imagery.`,
        },
        {
          heading: `7-day and 14-day outlook for ${cleanName}`,
          body: `Explore daily minimum and maximum temperatures, expected rainfall, wind gusts and UV indices for ${cleanName}.`,
        },
      ],
      faq: [
        {
          question: `What is the current weather in ${displayLocality}?`,
          answer: `Check live temperature, feels-like index, wind speed, relative humidity and atmospheric pressure for ${cleanName}.`,
        },
        {
          question: `Will it rain in the next hour in ${cleanName}?`,
          answer: `The live precipitation radar tracks rain echoes across ${cleanName} every 5 minutes.`,
        },
      ],
    };
  }

  return {
    slug: slug || 'home',
    path: '/',
    canonicalUrl: fallbackCanonicalFr,
    ogImage: 'og-image.png',
    title: `Météo ${displayLocality} — Prévisions & Radar | Instant Météo`,
    description: `Météo ${displayLocality} en direct : température, pluie dans l'heure par radar HD, prévisions 48h et 14 jours, alertes officielles.`,
    h1: `Météo ${displayLocality} — Observations en direct et prévisions à 14 jours`,
    sectionTitle: `Climatologie locale, prévisions heure par heure et radar pluie à ${cleanName}`,
    breadcrumbName: `Météo ${cleanName}`,
    tabId: 'realtime',
    introParagraph: `Suivez en temps réel la météo à ${displayLocality}${station.department ? ` (${station.department})` : ''}. Retrouvez la température sous abri, le ressenti thermique, le risque de pluie dans l'heure par radar Doppler, le chronogramme 48 heures et la tendance complète à 7 et 14 jours.`,
    sections: [
      {
        heading: `Spécificités météo et climat à ${cleanName}`,
        body: `Retrouvez les prévisions météorologiques locales pour ${cleanName} actualisées en continu à partir des modèles haute résolution AROME de Météo-France et IFS du centre européen ECMWF.`,
      },
      {
        heading: `Radar des pluies et suivi des averses en direct à ${cleanName}`,
        body: `Anticipez le passage des averses, perturbations et cellules orageuses au-dessus de ${cleanName} grâce à la couverture radar Doppler réactualisée toutes les 5 minutes.`,
      },
      {
        heading: `Prévisions à 7 et 14 jours pour ${cleanName}`,
        body: `Consultez l'évolution des températures minimales et maximales, les cumuls de pluie attendus, la direction du vent et les indices UV pour préparer vos journées à ${cleanName}.`,
      },
    ],
    faq: [
      {
        question: `Quel temps fait-il actuellement à ${displayLocality} ?`,
        answer: `Consultez le thermomètre en direct pour ${cleanName} : température sous abri, ressenti au vent, vitesse des rafales, humidité relative et pression atmosphérique.`,
      },
      {
        question: `Va-t-il pleuvoir dans l'heure à ${cleanName} ?`,
        answer: `Le radar haute résolution surveille en temps réel les précipitations à ${cleanName} et indique l'imminence d'une averse dans les 60 prochaines minutes.`,
      },
    ],
  };
}

/**
 * Résout UNIQUEMENT une ville réelle présente dans le catalogue officiel (frenchPrefecturesCatalog, FRENCH_STATIONS, RAW_MOUNTAIN_VILLAGES).
 * Retourne null pour tout slug inconnu (plus jamais de fausse page ville inventée).
 */
export function getMajorCityConfigFromPath(rawPathname: string): CanonicalFrenchCity | null {
  const { path } = stripLocalePrefix(rawPathname);
  if (path === '/' || SEO_PAGES_MAP[path]) return null;

  const rawSlug = path.slice(1);
  if (!rawSlug || rawSlug.includes('/') || rawSlug.includes('.') || RESERVED_ROUTE_SLUGS.has(rawSlug)) {
    return null;
  }

  if (FRENCH_CITY_BY_SLUG[rawSlug]) {
    return FRENCH_CITY_BY_SLUG[rawSlug];
  }
  if (ALL_CITY_URL_ALIASES[path]) {
    const canonicalSlug = ALL_CITY_URL_ALIASES[path].slice(1);
    return FRENCH_CITY_BY_SLUG[canonicalSlug] || null;
  }
  if (rawSlug.startsWith('meteo-')) {
    const sub = rawSlug.slice('meteo-'.length).replace(/-\d{5}$/, '');
    if (FRENCH_CITY_BY_SLUG[sub]) return FRENCH_CITY_BY_SLUG[sub];
  }
  const zipStripped = rawSlug.replace(/-\d{5}$/, '');
  if (zipStripped !== rawSlug && FRENCH_CITY_BY_SLUG[zipStripped]) {
    return FRENCH_CITY_BY_SLUG[zipStripped];
  }

  return null;
}

export function getMajorCityPathForStationId(
  stationId?: string,
  stationName?: string
): string | null {
  if (!stationId && !stationName) return null;
  if (stationId && FRENCH_CITY_BY_STATION_ID[stationId]) {
    return FRENCH_CITY_BY_STATION_ID[stationId].path;
  }
  if (stationName) {
    const cleanSlug = slugifyCityName(cleanLocalityTitleName(stationName));
    if (cleanSlug && FRENCH_CITY_BY_SLUG[cleanSlug]) {
      return FRENCH_CITY_BY_SLUG[cleanSlug].path;
    }
    const cleanName = stationName.toLowerCase().trim();
    const byName = MAJOR_FRENCH_CITY_SEO_LIST.find(
      (c) =>
        cleanName === c.cityName.toLowerCase() ||
        cleanName.startsWith(c.cityName.toLowerCase() + '-') ||
        cleanName.startsWith(c.cityName.toLowerCase() + ' ')
    );
    if (byName) return byName.path;
  }
  return null;
}

/**
 * Retourne l'URL cible d'une redirection 301 pour :
 * - Slashes finaux (hors '/')
 * - Paramètres ?hl=en / ?lang=en -> préfixe /en/...
 * - Paramètres ?hl=<autre> / ?lang=<autre> -> nettoyage du paramètre
 * - Tous les alias thématiques (THEMATIC_URL_ALIASES) et alias de villes (ALL_CITY_URL_ALIASES)
 * Retourne null si l'URL est déjà sous forme canonique (ou si c'est un asset/API ou un 404 sans slash final).
 */
export function getAliasRedirectTarget(
  rawPathname: string,
  rawSearch: string = ''
): string | null {
  const pathname = (rawPathname || '/').split('?')[0].split('#')[0];
  const lower = pathname.toLowerCase();

  // Ne jamais rediriger les endpoints techniques, fichiers statiques (sauf .html historiques ciblés) ou sitemaps
  if (
    lower.startsWith('/api/') ||
    lower === '/health' ||
    lower.startsWith('/assets/') ||
    lower === '/robots.txt' ||
    lower === '/ads.txt' ||
    lower === '/version.json' ||
    lower === '/service-worker.js' ||
    lower === '/manifest.webmanifest' ||
    lower === '/manifest.json' ||
    lower === '/skymap-embed.html' ||
    lower === '/transports-3d.html' ||
    lower === '/transports-3d' ||
    lower === '/transports' ||
    lower === '/tendances-14-jours.html' ||
    lower === '/tendances-14-jours' ||
    /^\/google[a-z0-9_-]+\.html$/i.test(lower) ||
    /^\/sitemap.*\.xml$/i.test(lower) ||
    (/\.[a-z0-9]{2,6}$/i.test(lower) && lower !== '/skymap.html' && lower !== '/paratonnerre.html')
  ) {
    return null;
  }

  const normalizedSearchStr = rawSearch.startsWith('?')
    ? rawSearch.slice(1)
    : rawSearch;
  const searchParams = new URLSearchParams(normalizedSearchStr);
  const rawLangParam = searchParams.get('hl') || searchParams.get('lang');
  const hasLangQueryParam = searchParams.has('hl') || searchParams.has('lang');
  const langParamRequestsEn = Boolean(
    rawLangParam && /^en\b/i.test(rawLangParam.trim())
  );
  searchParams.delete('hl');
  searchParams.delete('lang');
  const remainingQuery = searchParams.toString();
  const querySuffix = remainingQuery ? `?${remainingQuery}` : '';

  const { locale: prefixLocale, path: basePath } = stripLocalePrefix(pathname);
  const targetLocale: SupportedLocaleCode = langParamRequestsEn
    ? 'en'
    : prefixLocale;

  let resolvedBasePath = basePath;
  let isAliasMatched = false;

  if (THEMATIC_URL_ALIASES[basePath]) {
    resolvedBasePath = THEMATIC_URL_ALIASES[basePath];
    isAliasMatched = true;
  } else if (ALL_CITY_URL_ALIASES[basePath]) {
    resolvedBasePath = ALL_CITY_URL_ALIASES[basePath];
    isAliasMatched = true;
  } else if (basePath.startsWith('/meteo-')) {
    const candidate = basePath.slice('/meteo-'.length).replace(/-\d{5}$/, '');
    if (FRENCH_CITY_BY_SLUG[candidate]) {
      resolvedBasePath = FRENCH_CITY_BY_SLUG[candidate].path;
      isAliasMatched = true;
    }
  } else {
    const zipMatch = basePath.match(/^\/([a-z0-9-]+)-(\d{5})$/);
    if (zipMatch && FRENCH_CITY_BY_SLUG[zipMatch[1]]) {
      resolvedBasePath = FRENCH_CITY_BY_SLUG[zipMatch[1]].path;
      isAliasMatched = true;
    }
  }

  const targetPathname = buildLocalizedPath(resolvedBasePath, targetLocale);
  const hadTrailingSlash = pathname !== '/' && pathname.endsWith('/');
  const hadUppercase = pathname !== lower;

  if (isAliasMatched || hasLangQueryParam || hadTrailingSlash || hadUppercase) {
    const targetFull = `${targetPathname}${querySuffix}`;
    const originalFull = `${pathname}${normalizedSearchStr ? `?${normalizedSearchStr}` : ''}`;
    if (targetFull !== originalFull) {
      return targetFull;
    }
  }

  return null;
}

/**
 * Vérifie strictement si une URL de page HTML correspond à une route canonique existante
 * (une des 15 pages thématiques OU une commune réelle du catalogue).
 * Toute URL inventée (ex: /blabla, /en/blabla, /foo/bar) renvoie false -> 404.
 */
export function isValidSeoPath(rawPathname: string): boolean {
  const { path } = stripLocalePrefix(rawPathname);
  if (SEO_PAGES_MAP[path]) {
    return true;
  }
  const slug = path.slice(1);
  if (!slug || slug.includes('/')) {
    return false;
  }
  return Boolean(FRENCH_CITY_BY_SLUG[slug]);
}

/**
 * Retourne les métadonnées SEO correspondantes pour une URL valide (FR ou EN).
 */
export function getSeoDataForPath(
  rawPathname: string,
  lang?: string
): PageSeoMetadata {
  const { locale: pathLocale, path: cleanBasePath } = stripLocalePrefix(rawPathname);
  const locale = lang ? normalizeSupportedLocale(lang) : pathLocale;

  let resolvedBase = cleanBasePath;
  if (!SEO_PAGES_MAP[resolvedBase]) {
    if (THEMATIC_URL_ALIASES[resolvedBase]) {
      resolvedBase = THEMATIC_URL_ALIASES[resolvedBase];
    } else if (ALL_CITY_URL_ALIASES[resolvedBase]) {
      resolvedBase = ALL_CITY_URL_ALIASES[resolvedBase];
    }
  }

  if (SEO_PAGES_MAP[resolvedBase]) {
    const staticSeo =
      locale === 'en' && SEO_PAGES_MAP_EN[resolvedBase]
        ? SEO_PAGES_MAP_EN[resolvedBase]
        : SEO_PAGES_MAP[resolvedBase];
    return staticSeo;
  }

  const cityCfg = getMajorCityConfigFromPath(resolvedBase);
  if (cityCfg) {
    return locale === 'en'
      ? buildCitySeoConfigEn(cityCfg)
      : buildCitySeoConfigFr(cityCfg);
  }

  return locale === 'en' ? SEO_PAGES_MAP_EN['/'] : SEO_PAGES_MAP['/'];
}

/**
 * Retourne le chemin URL canonique associé à un onglet de navigation interne,
 * en conservant le préfixe /en si la page courante est en anglais.
 */
export function getPathForTabId(tabId: string, currentPath?: string): string {
  const rawCurrent =
    currentPath !== undefined
      ? currentPath
      : typeof window !== 'undefined'
        ? window.location.pathname
        : '/';
  const { locale, path: baseCurrent } = stripLocalePrefix(rawCurrent);

  let baseTarget = '/';
  if (tabId === 'realtime') {
    const cityCfg = getMajorCityConfigFromPath(baseCurrent);
    if (cityCfg) {
      baseTarget = cityCfg.path;
    } else {
      baseTarget = baseCurrent === '/direct' ? '/direct' : '/';
    }
  } else if (tabId === 'skymap') {
    baseTarget = '/skymap';
  } else if (tabId === 'radar') {
    baseTarget =
      baseCurrent === '/cartes-thematiques' ? '/cartes-thematiques' : '/radar';
  } else if (tabId === 'worldDisasters') {
    baseTarget =
      baseCurrent === '/catastrophes-direct' ? '/catastrophes-direct' : '/monde-catastrophes';
  } else if (tabId === 'natureTerritories') {
    baseTarget = ['/stations-ski', '/risque-avalanche-alpes', '/enneigement-pyrenees', '/risque-incendie-secheresse'].includes(baseCurrent)
      ? baseCurrent
      : '/montagne-plages-nature';
  } else {
    const tabToPath: Record<string, string> = {
      skymap: '/skymap',
      vigilance: '/vigilances',
      cloudNephology: '/nuages',
      scenarios14d: '/14-jours',
      natureTerritories: '/montagne-plages-nature',
      mountain: '/montagne-plages-nature',
      beaches: '/montagne-plages-nature',
      droughtFire: '/montagne-plages-nature',
      watercourses: '/montagne-plages-nature',
      franceMap: '/cartes-thematiques',
      bulletin: '/bulletins',
      fourWeeks: '/bulletins',
      nationalDigest: '/bulletins',
      historicalTrends: '/archives',
      weatherArchive: '/archives',
      historicalArchive: '/archives',
      historical: '/archives',
      anomalies: '/climat',
      worldDisasters: '/monde-catastrophes',
      eightMonths: '/climat',
      projections: '/climat',
      discussionGroup: '/communaute',
      competitive: '/competition',
      altitude: '/montagne-plages-nature',
      webcams: '/webcams',
    };
    baseTarget = tabToPath[tabId] || '/';
  }

  return buildLocalizedPath(baseTarget, locale);
}

/**
 * Retourne l'identifiant d'onglet React correspondant à l'URL visitée.
 */
export function getTabIdForPath(pathname: string): string {
  const { path } = stripLocalePrefix(pathname);
  if (
    path === '/skymap' ||
    path === '/skymap3d' ||
    path === '/carte-3d' ||
    path === '/ciel-3d'
  ) {
    return 'skymap';
  }
  if (path === '/webcams' || path === '/webcam') {
    return 'webcams';
  }
  const seo = getSeoDataForPath(path);
  return seo.tabId;
}

/**
 * Génère les balises HTML <link rel="alternate" hreflang="..."> cohérentes à 100% avec les sitemaps :
 * uniquement fr, en et x-default (vers l'URL française par défaut).
 */
export function generateHreflangLinksHtml(basePathOrUrl: string): string {
  const cleanedInput = basePathOrUrl.startsWith(BASE_SITE_URL)
    ? basePathOrUrl.slice(BASE_SITE_URL.length) || '/'
    : basePathOrUrl;
  const { path: basePath } = stripLocalePrefix(cleanedInput);

  const frUrl = buildLocalizedUrl(basePath, 'fr');
  const enUrl = buildLocalizedUrl(basePath, 'en');

  return [
    `    <link rel="alternate" hreflang="fr" href="${frUrl}" />`,
    `    <link rel="alternate" hreflang="en" href="${enUrl}" />`,
    `    <link rel="alternate" hreflang="x-default" href="${frUrl}" />`,
  ].join('\n');
}

/**
 * Génère le fichier robots.txt unique (utilisé par public/robots.txt, Express et Cloudflare Worker).
 */
export function generateRobotsTxt(): string {
  return [
    '# ROBOTS.TXT OFFICIEL - INSTANT MÉTÉO FRANCE',
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /assets/aistudio/',
    'Disallow: /skymap-embed.html',
    'Disallow: /version.json',
    '',
    `Sitemap: ${BASE_SITE_URL}/sitemap.xml`,
    '',
  ].join('\n');
}

function buildSitemapUrlBlock(basePath: string): string {
  const frUrl = buildLocalizedUrl(basePath, 'fr');
  const enUrl = buildLocalizedUrl(basePath, 'en');
  const xhtmlLinks = [
    `    <xhtml:link rel="alternate" hreflang="fr" href="${frUrl}" />`,
    `    <xhtml:link rel="alternate" hreflang="en" href="${enUrl}" />`,
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${frUrl}" />`,
  ].join('\n');

  return (
    `  <url>\n` +
    `    <loc>${frUrl}</loc>\n` +
    `${xhtmlLinks}\n` +
    `  </url>\n` +
    `  <url>\n` +
    `    <loc>${enUrl}</loc>\n` +
    `${xhtmlLinks}\n` +
    `  </url>`
  );
}

/**
 * Génère le Sitemap Index principal (/sitemap.xml) pointant vers :
 * - /sitemap-pages.xml (les 15 pages thématiques FR + EN)
 * - /sitemap-dept-XX.xml (les communes réelles par département FR + EN)
 * Sans <lastmod>, <changefreq> ni <priority>.
 */
export function generateSitemapIndexXml(): string {
  const deptCodes = getAvailableSitemapDepartmentCodes();
  const entries = [
    `  <sitemap>\n    <loc>${BASE_SITE_URL}/sitemap-pages.xml</loc>\n  </sitemap>`,
    ...deptCodes.map(
      (code) =>
        `  <sitemap>\n    <loc>${BASE_SITE_URL}/sitemap-dept-${code}.xml</loc>\n  </sitemap>`
    ),
  ];

  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</sitemapindex>\n`;
}

/**
 * Compatibilité descendante pour les imports existants
 */
export const generateSitemapXml = generateSitemapIndexXml;

/**
 * Génère le sitemap des pages thématiques (/sitemap-pages.xml) en versions FR et /en/...
 */
export function generatePagesSitemapXml(): string {
  const seenPaths = new Set<string>();
  const urlEntries: string[] = [];

  for (const page of Object.values(SEO_PAGES_MAP)) {
    if (!page || !page.path || seenPaths.has(page.path)) continue;
    seenPaths.add(page.path);
    urlEntries.push(buildSitemapUrlBlock(page.path));
  }

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urlEntries.join('\n')}\n</urlset>\n`;
}

/**
 * Génère le sitemap d'un département donné (/sitemap-dept-XX.xml) pour ses communes réelles (FR + EN).
 * Retourne null si le code département n'existe pas dans le catalogue.
 */
export function generateDepartmentSitemapXml(deptCode: string): string | null {
  const cleanCode = (deptCode || '').trim().toUpperCase();
  const cities = FRENCH_CITIES_BY_DEPT[cleanCode];
  if (!cities || cities.length === 0) {
    return null;
  }

  const urlEntries = cities.map((city) => buildSitemapUrlBlock(city.path));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urlEntries.join('\n')}\n</urlset>\n`;
}

/**
 * Génère le graphe JSON-LD Schema.org propre à la page et à la langue active :
 * - @id unifiés (#website, #organization, #webapp, ${localizedPageUrl}#webpage, ${localizedPageUrl}#breadcrumb)
 * - Organization.sameAs vers Discord officiel uniquement (pas d'auto-référence)
 * - BreadcrumbList à 1 élément sur l'accueil, 2 sur les sous-pages/villes
 * - Aucun SearchAction ni FAQPage
 */
export function generatePageJsonLd(
  seoData: PageSeoMetadata,
  lang: string = 'fr',
  extraEntities: Array<Record<string, unknown>> = []
): string {
  const locale = normalizeSupportedLocale(lang);
  const brand = getSiteBrandForLocale(locale);
  const localizedHomeUrl = buildLocalizedUrl('/', locale);
  const localizedPageUrl = buildLocalizedUrl(seoData.path, locale);
  const ogImageUrl = getPageOgImageUrl(seoData);

  const breadcrumbItems: Array<{
    '@type': 'ListItem';
    position: number;
    name: string;
    item: string;
  }> = [
    {
      '@type': 'ListItem',
      position: 1,
      name: brand.brandName,
      item: localizedHomeUrl,
    },
  ];

  if (seoData.path !== '/') {
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: 2,
      name: seoData.breadcrumbName,
      item: localizedPageUrl,
    });
  }

  const isSkiRoute =
    seoData.path === '/stations-ski' ||
    seoData.path === '/risque-avalanche-alpes' ||
    seoData.path === '/enneigement-pyrenees';

  const hasCustomSkiResort = extraEntities.some(
    (ent) => ent && (ent['@type'] === 'SkiResort' || ent['@type'] === 'SportsActivityLocation')
  );

  const defaultSkiEntity: Array<Record<string, unknown>> =
    isSkiRoute && !hasCustomSkiResort
      ? [
          {
            '@type': 'SkiResort',
            '@id': `${localizedPageUrl}#skiresort`,
            name:
              locale === 'en'
                ? 'Worldwide Ski Resorts & 3D Piste Maps — Instant Weather'
                : 'Stations de Ski Monde & Plans des Pistes 3D — Instant Météo',
            description: seoData.description,
            url: localizedPageUrl,
            image: ogImageUrl,
            isAccessibleForFree: true,
            amenityFeature:
              locale === 'en'
                ? [
                    { '@type': 'LocationFeatureSpecification', name: 'Interactive 3D Ski Piste & Lift Map', value: true },
                    { '@type': 'LocationFeatureSpecification', name: '100m Elevation Snow & Weather Sounding', value: true },
                    { '@type': 'LocationFeatureSpecification', name: 'Live Mountain Webcams & Avalanche Bulletins', value: true },
                  ]
                : [
                    { '@type': 'LocationFeatureSpecification', name: 'Plan des pistes et remontées mécaniques en 3D', value: true },
                    { '@type': 'LocationFeatureSpecification', name: 'Enneigement par palier de 100 m et 8 orientations', value: true },
                    { '@type': 'LocationFeatureSpecification', name: 'Webcams en direct et bulletin BERA / avalanche', value: true },
                  ],
          },
        ]
      : [];

  const extraSchemaEntities: Array<Record<string, unknown>> = [];
  if (seoData.path === '/webcams') {
    extraSchemaEntities.push({
      '@type': 'CollectionPage',
      '@id': `${localizedPageUrl}#collection`,
      name:
        locale === 'en'
          ? 'Live World Webcams Directory (1 per Municipality)'
          : 'Annuaire Mondial des Webcams en Direct (1 par commune)',
      description: seoData.description,
      url: localizedPageUrl,
      isAccessibleForFree: true,
      inLanguage: brand.inLanguage,
    });
  } else if (seoData.path === '/14-jours') {
    extraSchemaEntities.push({
      '@type': 'Dataset',
      '@id': `${localizedPageUrl}#dataset`,
      name:
        locale === 'en'
          ? '14-Day Multi-Model Probabilistic Weather Forecast Ensemble'
          : 'Ensemble Probabiliste Multi-Modèles à 14 Jours',
      description: seoData.description,
      url: localizedPageUrl,
      isAccessibleForFree: true,
      inLanguage: brand.inLanguage,
      creator: { '@id': `${BASE_SITE_URL}/#organization` },
      variableMeasured: [
        'Temperature (P10, P50, P90)',
        'Standard deviation (sigma)',
        'Precipitation probability & quantiles',
        'Run-to-run stability',
        'Freezing level (ISO 0°C)',
      ],
    });
  }

  const graph = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${BASE_SITE_URL}/#website`,
        url: localizedHomeUrl,
        name: brand.brandFull,
        alternateName: ['Instant Météo', 'Instant Weather'],
        description: brand.homeDescription,
        isAccessibleForFree: true,
        inLanguage: brand.inLanguage,
      },
      {
        '@type': 'Organization',
        '@id': `${BASE_SITE_URL}/#organization`,
        name: brand.brandFull,
        alternateName: brand.brandName,
        url: `${BASE_SITE_URL}/`,
        logo: {
          '@type': 'ImageObject',
          url: `${BASE_SITE_URL}/icon-512.png`,
          width: 512,
          height: 512,
        },
        sameAs: ['https://discord.gg/MjFDekSbnt'],
      },
      {
        '@type': 'WebApplication',
        '@id': `${BASE_SITE_URL}/#webapp`,
        name: brand.brandFull,
        url: localizedHomeUrl,
        applicationCategory: 'WeatherApplication',
        operatingSystem: 'All',
        isAccessibleForFree: true,
        description: brand.homeDescription,
        featureList:
          locale === 'en'
            ? [
                'Multi-model 24h & 7-day weather consensus with confidence index',
                '14-day probabilistic ensemble diagnostics (P10/P50/P90, sigma, synoptic pivots)',
                'High-resolution precipitation radar and severe weather tracking',
                'Worldwide ski resorts, 3D pistes, live lift wait times and mountain webcams',
                '3,400+ legal live-refreshing world webcams (1 per municipality) & unlimited beach webcams',
                'Open data sources (Météo-France, ECMWF, Vigicrues, SHOM, Copernicus)',
              ]
            : [
                'Consensus météo 24h & 7j multi-modèles avec dispersion et indice de confiance',
                'Tendances 14 jours probabilistes en accordéons (P10/P50/P90, σ, pivots synoptiques)',
                'Radar de pluie haute résolution et suivi des vigilances en temps réel',
                'Stations de ski monde, pistes 3D, temps d’attente des remontées et webcams montagne',
                'Plus de 3 400 webcams monde légales en direct (1 par commune) & webcams plage mobiles sans limite',
                'Données ouvertes publiques (Météo-France, ECMWF, Vigicrues, SHOM, Copernicus)',
              ],
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'EUR',
        },
      },
      {
        '@type': 'WebPage',
        '@id': `${localizedPageUrl}#webpage`,
        url: localizedPageUrl,
        name: seoData.title,
        headline: seoData.h1,
        description: seoData.description,
        primaryImageOfPage: {
          '@type': 'ImageObject',
          url: ogImageUrl,
          width: 1200,
          height: 630,
        },
        isAccessibleForFree: true,
        isPartOf: { '@id': `${BASE_SITE_URL}/#website` },
        about: { '@id': `${BASE_SITE_URL}/#organization` },
        breadcrumb: { '@id': `${localizedPageUrl}#breadcrumb` },
        inLanguage: brand.inLanguage,
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${localizedPageUrl}#breadcrumb`,
        itemListElement: breadcrumbItems,
      },
      ...defaultSkiEntity,
      ...extraSchemaEntities,
      ...extraEntities,
    ],
  };

  return JSON.stringify(graph, null, 2);
}

/**
 * Génère le bloc HTML sémantique complet propre à chaque URL (servi dès la réponse HTTP initiale)
 * avec des liens basés sur les chemins (/... en français, /en/... en anglais).
 */
export function generateStaticHtmlContent(
  seoData: PageSeoMetadata,
  lang: string = 'fr'
): string {
  const locale = normalizeSupportedLocale(lang);
  const brand = getSiteBrandForLocale(locale);
  const isFr = locale === 'fr';
  const localizedHomePath = buildLocalizedPath('/', locale);
  const localizedCanonical = buildLocalizedUrl(seoData.path, locale);
  const pagesMap = isFr ? SEO_PAGES_MAP : SEO_PAGES_MAP_EN;
  const seenPaths = new Set<string>();
  const navLinks = Object.values(pagesMap)
    .filter((page) => {
      if (!page || !page.path || seenPaths.has(page.path)) return false;
      seenPaths.add(page.path);
      return true;
    })
    .map((page) => {
      const targetHref = buildLocalizedPath(page.path, locale);
      return `<li style="display:inline-block;margin:3px 8px 3px 0;"><a href="${targetHref}" style="color:#38bdf8;text-decoration:underline;font-weight:500;">${page.breadcrumbName}</a></li>`;
    })
    .join('\n              ');

  const sectionsHtml = seoData.sections
    .map(
      (s) => `
        <article style="margin-bottom: 20px; padding: 16px; background: #0f172a; border: 1px solid #1e293b; border-radius: 10px;">
          <h3 style="font-size: 1.15rem; font-weight: 700; color: #38bdf8; margin-top: 0; margin-bottom: 8px;">${s.heading}</h3>
          <p style="line-height: 1.65; color: #cbd5e1; margin: 0;">${s.body}</p>
        </article>`
    )
    .join('\n');

  const faqHtml = seoData.faq
    .map(
      (f) => `
        <div style="margin-bottom: 16px; padding: 14px; background: #0f172a; border-left: 3px solid #0284c7; border-radius: 6px;">
          <h3 style="font-size: 1.05rem; font-weight: 700; color: #f8fafc; margin-top: 0; margin-bottom: 6px;">${f.question}</h3>
          <p style="line-height: 1.6; color: #cbd5e1; margin: 0;">${f.answer}</p>
        </div>`
    )
    .join('\n');

  const frUrl = buildLocalizedUrl(seoData.path, 'fr');
  const enUrl = buildLocalizedUrl(seoData.path, 'en');
  const languageFooterLinks = [
    `<a href="${frUrl}" hreflang="fr" style="color: #38bdf8;">Français (Instant Météo)</a>`,
    `<a href="${enUrl}" hreflang="en" style="color: #38bdf8;">English (Instant Weather)</a>`,
  ].join(' | ');

  const faqHeading = isFr
    ? `Questions fréquentes — ${seoData.breadcrumbName}`
    : `Frequently Asked Questions — ${seoData.breadcrumbName}`;
  const canonicalLabel = isFr ? 'URL canonique :' : 'Canonical URL:';
  const langLabel = isFr ? 'Langues disponibles :' : 'Available languages:';
  const dirLabel = isFr ? 'Rubriques météo :' : 'Weather sections:';

  return `
      <div class="seo-prerendered-content" style="max-width: 1140px; margin: 0 auto; padding: 28px 20px; font-family: system-ui, -apple-system, sans-serif; color: #f8fafc; background-color: #020617;">
        <header style="border-bottom: 1px solid #1e293b; padding-bottom: 20px; margin-bottom: 24px;">
          <p style="font-size: 0.85rem; color: #94a3b8; margin: 0 0 10px 0;">
            <a href="${localizedHomePath}" style="color: #38bdf8; text-decoration: none; font-weight: 700;">${brand.brandFull}</a>
            ${seoData.path !== '/' ? ` &rsaquo; <strong style="color: #f8fafc;">${seoData.breadcrumbName}</strong>` : ''}
          </p>
          <h1 style="font-size: 2rem; font-weight: 800; color: #ffffff; margin: 12px 0; line-height: 1.25;">${seoData.h1}</h1>
          <p style="font-size: 1.08rem; line-height: 1.7; color: #cbd5e1; margin: 0;">${seoData.introParagraph}</p>
        </header>

        <section aria-labelledby="sections-explicatives" style="margin-bottom: 28px;">
          <h2 id="sections-explicatives" style="font-size: 1.4rem; font-weight: 700; color: #e2e8f0; margin-bottom: 16px; border-bottom: 2px solid #334155; padding-bottom: 8px;">${seoData.sectionTitle}</h2>
          ${sectionsHtml}
        </section>

        <section aria-labelledby="questions-frequentes" style="margin-bottom: 28px;">
          <h2 id="questions-frequentes" style="font-size: 1.4rem; font-weight: 700; color: #e2e8f0; margin-bottom: 16px; border-bottom: 2px solid #334155; padding-bottom: 8px;">${faqHeading}</h2>
          ${faqHtml}
        </section>

        <footer style="border-top: 1px solid #1e293b; padding-top: 16px; font-size: 0.85rem; color: #94a3b8;">
          <nav aria-label="${dirLabel}" style="margin-bottom: 12px;">
            <strong style="color: #cbd5e1; display: block; margin-bottom: 4px;">${dirLabel}</strong>
            <ul style="list-style: none; padding: 0; margin: 0;">
              ${navLinks}
            </ul>
          </nav>
          <p style="margin: 0 0 6px 0;">${canonicalLabel} <a href="${localizedCanonical}" style="color: #38bdf8;">${localizedCanonical}</a></p>
          <p style="margin: 0;">${langLabel} ${languageFooterLinks}</p>
        </footer>
      </div>`;
}

/**
 * Génère le contenu HTML statique d'une vraie page 404 (noindex, nofollow).
 */
export function generateNotFoundHtmlContent(
  rawPathname: string,
  lang: string = 'fr'
): string {
  const locale = normalizeSupportedLocale(lang);
  const isFr = locale === 'fr';
  const brand = getSiteBrandForLocale(locale);
  const homePath = buildLocalizedPath('/', locale);

  return `
      <div class="seo-prerendered-content" style="max-width: 760px; margin: 0 auto; padding: 64px 20px; font-family: system-ui, -apple-system, sans-serif; color: #f8fafc; background-color: #020617; text-align: center;">
        <p style="font-size: 0.9rem; color: #38bdf8; font-weight: 700; margin-bottom: 8px;">${brand.brandFull} — 404</p>
        <h1 style="font-size: 2rem; font-weight: 800; color: #ffffff; margin: 0 0 14px 0;">${isFr ? 'Page introuvable (404)' : 'Page Not Found (404)'}</h1>
        <p style="font-size: 1rem; line-height: 1.6; color: #cbd5e1; margin: 0 0 24px 0;">
          ${
            isFr
              ? `L’adresse demandée (${rawPathname}) ne correspond à aucune rubrique ou commune répertoriée sur Instant Météo.`
              : `The requested URL (${rawPathname}) does not match any page or municipality listed on Instant Weather.`
          }
        </p>
        <a href="${homePath}" style="display:inline-block;padding:12px 24px;border-radius:12px;background:#0284c7;color:#ffffff;font-weight:700;text-decoration:none;">
          ${isFr ? 'Retour à l’accueil Instant Météo' : 'Back to Instant Weather Home'}
        </a>
      </div>`;
}

/**
 * Localise le document autonome SkyMap (public/skymap.html) en français (/skymap)
 * ou en anglais (/en/skymap) sans jamais altérer la carte MapLibre ni le JS embarqué.
 */
export function localizeSkyMapHtml(
  rawHtml: string,
  lang: string = 'fr'
): string {
  const locale = normalizeSupportedLocale(lang);
  if (locale === 'fr') {
    return rawHtml;
  }

  const brand = getSiteBrandForLocale('en');
  const title = 'SkyMap 3D — Live 3D Weather Map & Sky | Instant Weather';
  const description =
    'Explore the interactive 3D SkyMap with live weather telemetry, mountain terrain relief, cloud cover, precipitation radar and real-time GPS tracking.';
  const canonicalUrl = `${BASE_SITE_URL}/en/skymap`;
  const ogImage = `${BASE_SITE_URL}/og-skymap.png`;

  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${BASE_SITE_URL}/#website`,
        url: `${BASE_SITE_URL}/en`,
        name: brand.brandName,
        inLanguage: 'en-US',
      },
      {
        '@type': 'Organization',
        '@id': `${BASE_SITE_URL}/#organization`,
        name: brand.brandName,
        url: `${BASE_SITE_URL}/`,
        logo: `${BASE_SITE_URL}/icon-512.png`,
        sameAs: ['https://discord.gg/MjFDekSbnt'],
      },
      {
        '@type': 'WebPage',
        '@id': `${canonicalUrl}#webpage`,
        url: canonicalUrl,
        name: title,
        description,
        primaryImageOfPage: ogImage,
        isPartOf: { '@id': `${BASE_SITE_URL}/#website` },
        about: { '@id': `${BASE_SITE_URL}/#organization` },
        inLanguage: 'en-US',
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${canonicalUrl}#breadcrumb`,
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: brand.brandName,
            item: `${BASE_SITE_URL}/en`,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'SkyMap 3D',
            item: canonicalUrl,
          },
        ],
      },
    ],
  });

  const seoBlock = `<!--SKYMAP_SEO_START--><meta name="robots" content="${UNIFIED_ROBOTS_DIRECTIVE}"><link rel="canonical" href="${canonicalUrl}"><link rel="alternate" hreflang="fr" href="${BASE_SITE_URL}/skymap"><link rel="alternate" hreflang="en" href="${canonicalUrl}"><link rel="alternate" hreflang="x-default" href="${BASE_SITE_URL}/skymap"><meta property="og:type" content="website"><meta property="og:site_name" content="${brand.brandName}"><meta property="og:locale" content="en_US"><meta property="og:locale:alternate" content="fr_FR"><meta property="og:url" content="${canonicalUrl}"><meta property="og:title" content="${title}"><meta property="og:description" content="${description}"><meta property="og:image" content="${ogImage}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${title}"><meta name="twitter:description" content="${description}"><meta name="twitter:image" content="${ogImage}"><script type="application/ld+json" id="seo-page-jsonld">${jsonLd}</script><!--SKYMAP_SEO_END-->`;

  let html = rawHtml;
  html = html.replace(/<html\s+lang="fr"/i, '<html lang="en"');
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${title}</title>`);
  html = html.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${description}">`
  );
  if (html.includes('<!--SKYMAP_SEO_START-->') && html.includes('<!--SKYMAP_SEO_END-->')) {
    html = html.replace(
      /<!--SKYMAP_SEO_START-->[\s\S]*?<!--SKYMAP_SEO_END-->/,
      seoBlock
    );
  }
  html = html.replace(
    /(<a\s+href=")(?:\/direct|\/)("[^>]*id="backToInstantMeteo"[^>]*title=")Retourner à Instant Météo("[^>]*>[\s\S]*?<\/svg>\s*)Instant Météo(<\/a>)/i,
    '$1/en$2Back to Instant Weather$3Instant Weather$4'
  );
  html = html.replace(
    /(<a\s+href="\/transports-3d\.html"[^>]*id="chipTransit"[^>]*title=")Carte 3D Bus, Train, Métro &amp; RER en temps réel("[^>]*>[\s\S]*?<\/svg>\s*<span>)Bus, Train, Métro(<\/span><\/a>)/i,
    '$1Live 3D Bus, Train, Metro &amp; RER Map$2Bus, Train, Metro$3'
  );
  html = html.replace(
    /(<a\s+href="\/transports-3d\.html"[^>]*id="routeTransitLink"[^>]*title=")Carte 3D Bus, Train, Métro &amp; RER en temps réel("[^>]*>[\s\S]*?<\/svg>\s*<span>)Bus, Train, Métro &amp; RER en temps réel(<\/span>)/i,
    '$1Live 3D Bus, Train, Metro &amp; RER Map$2Live Bus, Train, Metro &amp; RER$3'
  );
  return html;
}

/**
 * Localise le document autonome Transports 3D (public/transports-3d.html) en français (/transports-3d)
 * ou en anglais (/en/transports-3d) sans altérer le rendu 3D ni le JS embarqué.
 */
export function localizeTransportsHtml(
  rawHtml: string,
  lang: string = 'fr'
): string {
  const locale = normalizeSupportedLocale(lang);
  const isEn = locale === 'en';
  const brand = getSiteBrandForLocale(locale);
  const title = isEn
    ? '3D Buses &amp; Trains — Live Transit Map (Metro, RER, Tram) | Instant Weather'
    : 'Bus &amp; Trains 3D — Transports en Direct (Bus, Train, Métro, RER) | Instant Météo';
  const rawTitle = isEn
    ? '3D Buses & Trains — Live Transit Map (Metro, RER, Tram) | Instant Weather'
    : 'Bus & Trains 3D — Transports en Direct (Bus, Train, Métro, RER) | Instant Météo';
  const description = isEn
    ? 'Real-time 3D map of buses, trains, RER, metro and tram lines across France with 3D stops, live departures and GPS tracking.'
    : 'Carte 3D en temps réel des bus, trains, RER, Transilien, métros et tramways en France avec arrêts 3D, horaires en direct et suivi GPS.';
  const canonicalUrl = `${BASE_SITE_URL}${isEn ? '/en/transports-3d' : '/transports-3d'}`;
  const ogImage = `${BASE_SITE_URL}/og-skymap.png`;

  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${BASE_SITE_URL}/#website`,
        url: isEn ? `${BASE_SITE_URL}/en` : `${BASE_SITE_URL}/`,
        name: brand.brandName,
        inLanguage: isEn ? 'en-US' : 'fr-FR',
      },
      {
        '@type': 'Organization',
        '@id': `${BASE_SITE_URL}/#organization`,
        name: brand.brandName,
        url: `${BASE_SITE_URL}/`,
        logo: `${BASE_SITE_URL}/icon-512.png`,
        sameAs: ['https://discord.gg/MjFDekSbnt'],
      },
      {
        '@type': 'WebPage',
        '@id': `${canonicalUrl}#webpage`,
        url: canonicalUrl,
        name: rawTitle,
        description,
        primaryImageOfPage: ogImage,
        isPartOf: { '@id': `${BASE_SITE_URL}/#website` },
        about: { '@id': `${BASE_SITE_URL}/#organization` },
        inLanguage: isEn ? 'en-US' : 'fr-FR',
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${canonicalUrl}#breadcrumb`,
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: brand.brandName,
            item: isEn ? `${BASE_SITE_URL}/en` : `${BASE_SITE_URL}/`,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: isEn ? '3D Buses & Trains' : 'Bus & Trains 3D',
            item: canonicalUrl,
          },
        ],
      },
    ],
  });

  const seoBlock = `<!--TRANSPORTS_SEO_START--><meta name="robots" content="${UNIFIED_ROBOTS_DIRECTIVE}"><link rel="canonical" href="${canonicalUrl}"><link rel="alternate" hreflang="fr" href="${BASE_SITE_URL}/transports-3d"><link rel="alternate" hreflang="en" href="${BASE_SITE_URL}/en/transports-3d"><link rel="alternate" hreflang="x-default" href="${BASE_SITE_URL}/transports-3d"><meta property="og:type" content="website"><meta property="og:site_name" content="${brand.brandName}"><meta property="og:locale" content="${isEn ? 'en_US' : 'fr_FR'}"><meta property="og:locale:alternate" content="${isEn ? 'fr_FR' : 'en_US'}"><meta property="og:url" content="${canonicalUrl}"><meta property="og:title" content="${title}"><meta property="og:description" content="${description}"><meta property="og:image" content="${ogImage}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${title}"><meta name="twitter:description" content="${description}"><meta name="twitter:image" content="${ogImage}"><script type="application/ld+json" id="seo-page-jsonld">${jsonLd}</script><!--TRANSPORTS_SEO_END-->`;

  let html = rawHtml;
  if (isEn) {
    html = html.replace(/<html\s+lang="fr"/i, '<html lang="en"');
    html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${title}</title>`);
    html = html.replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="description" content="${description}">`
    );
    html = html.replace(
      /id="m-btn-back-skymap" href="\/skymap" class="m-icon-btn" title="Retourner sur SkyMap" aria-label="Retour SkyMap"/i,
      'id="m-btn-back-skymap" href="/en/skymap" class="m-icon-btn" title="Back to SkyMap" aria-label="Back to SkyMap"'
    );
    html = html.replace(
      /id="btn-back-skymap" href="\/skymap" title="Retourner sur SkyMap" aria-label="Retourner sur SkyMap"/i,
      'id="btn-back-skymap" href="/en/skymap" title="Back to SkyMap" aria-label="Back to SkyMap"'
    );
  }
  if (html.includes('<!--TRANSPORTS_SEO_START-->') && html.includes('<!--TRANSPORTS_SEO_END-->')) {
    html = html.replace(
      /<!--TRANSPORTS_SEO_START-->[\s\S]*?<!--TRANSPORTS_SEO_END-->/,
      seoBlock
    );
  }
  return html;
}

function escapeSeoHtmlText(str: string): string {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeSeoHtmlAttr(str: string): string {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export interface ApplyPageSeoOptions {
  queryParams?: URLSearchParams | Record<string, unknown>;
  verificationTags?: string;
  hideStaticSeoContent?: boolean;
}

/**
 * Transformation HTML canonique partagée (Prerender build, serveur Express & Worker Cloudflare)
 * afin d'injecter titre, méta, canonique, hreflang (fr/en/x-default), OpenGraph, JSON-LD et contenu SSR.
 */
export function applyPageSeoToHtml(
  rawHtml: string,
  reqPath: string,
  lang: string = 'fr',
  options: ApplyPageSeoOptions = {}
): string {
  const { locale: pathLocale, path: cleanBase } = stripLocalePrefix(reqPath);
  const locale = normalizeSupportedLocale(lang || pathLocale);
  const brand = getSiteBrandForLocale(locale);

  const qp = options.queryParams;
  const readQuery = (key: string): string | undefined => {
    if (!qp) return undefined;
    if (typeof (qp as URLSearchParams).get === 'function') {
      return (qp as URLSearchParams).get(key) ?? undefined;
    }
    const val = (qp as Record<string, unknown>)[key];
    return typeof val === 'string' ? val : undefined;
  };

  let effectivePath = reqPath;
  const requestedLocality =
    readQuery('ville') || readQuery('city') || readQuery('q') || readQuery('station');
  if (requestedLocality && (cleanBase === '/' || cleanBase === '/direct')) {
    const slug = requestedLocality.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-');
    effectivePath = locale === 'en' ? `/en/${slug}` : `/${slug}`;
  }

  const pageSeo = getSeoDataForPath(effectivePath, locale);
  const canonicalUrl = buildLocalizedUrl(pageSeo.path, locale);
  const ogImageUrl = getPageOgImageUrl(pageSeo);
  const alternateOgLocale = locale === 'en' ? 'fr_FR' : 'en_US';
  const safeTitle = escapeSeoHtmlAttr(pageSeo.title);
  const safeDesc = escapeSeoHtmlAttr(pageSeo.description);
  let html = rawHtml;

  const htmlClassAttr = options.hideStaticSeoContent ? ' class="apk-native"' : '';
  html = html.replace(/<html[^>]*>/i, `<html lang="${locale}" dir="${brand.dir}"${htmlClassAttr}>`);

  if (options.verificationTags && !html.includes('kKYkFcAxU-qUC4HSBv5J4JvoIIReHutW5d0quZ10-hY')) {
    html = html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n${options.verificationTags}`);
  }

  if (/<title>[\s\S]*?<\/title>/i.test(html)) {
    html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeSeoHtmlText(pageSeo.title)}</title>`);
  } else {
    html = html.replace('</head>', `    <title>${escapeSeoHtmlText(pageSeo.title)}</title>\n  </head>`);
  }

  if (/<link[^>]*rel=["']canonical["'][^>]*>/i.test(html)) {
    html = html.replace(
      /<link[^>]*rel=["']canonical["'][^>]*\/?>/gi,
      `<link rel="canonical" id="dynamic-canonical-link" href="${canonicalUrl}" />`
    );
  } else {
    html = html.replace(
      '</head>',
      `    <link rel="canonical" id="dynamic-canonical-link" href="${canonicalUrl}" />\n  </head>`
    );
  }

  html = html.replace(/<link[^>]*rel=["']alternate["'][^>]*hreflang=["'][^"']+["'][^>]*\/?>\s*/gi, '');
  const hreflangBlock = `<!--SEO_HREFLANG_START-->\n${generateHreflangLinksHtml(pageSeo.path)}\n    <!--SEO_HREFLANG_END-->`;
  if (html.includes('<!--SEO_HREFLANG_START-->') && html.includes('<!--SEO_HREFLANG_END-->')) {
    html = html.replace(/<!--SEO_HREFLANG_START-->[\s\S]*?<!--SEO_HREFLANG_END-->/, hreflangBlock);
  } else {
    html = html.replace('</head>', `    ${hreflangBlock}\n  </head>`);
  }

  html = html.replace(
    /<meta[^>]*name=["']title["'][^>]*\/?>/gi,
    `<meta name="title" content="${safeTitle}" />`
  );
  html = html.replace(
    /<meta[^>]*name=["']application-name["'][^>]*\/?>/gi,
    `<meta name="application-name" content="${escapeSeoHtmlAttr(brand.brandName)}" />`
  );
  html = html.replace(
    /<meta[^>]*name=["']apple-mobile-web-app-title["'][^>]*\/?>/gi,
    `<meta name="apple-mobile-web-app-title" content="${escapeSeoHtmlAttr(brand.brandName)}" />`
  );
  if (/<meta[^>]*name=["']description["'][^>]*>/i.test(html)) {
    html = html.replace(
      /<meta[^>]*name=["']description["'][^>]*\/?>/gi,
      `<meta name="description" content="${safeDesc}" />`
    );
  } else {
    html = html.replace(
      '</head>',
      `    <meta name="description" content="${safeDesc}" />\n  </head>`
    );
  }

  html = html.replace(/<meta[^>]*property=["']og:title["'][^>]*\/?>/gi, `<meta property="og:title" content="${safeTitle}" />`);
  html = html.replace(/<meta[^>]*property=["']og:description["'][^>]*\/?>/gi, `<meta property="og:description" content="${safeDesc}" />`);
  html = html.replace(/<meta[^>]*property=["']og:url["'][^>]*\/?>/gi, `<meta property="og:url" content="${canonicalUrl}" />`);
  html = html.replace(/<meta[^>]*property=["']og:site_name["'][^>]*\/?>/gi, `<meta property="og:site_name" content="${escapeSeoHtmlAttr(brand.brandName)}" />`);
  html = html.replace(/<meta[^>]*property=["']og:locale["'][^>]*\/?>/gi, `<meta property="og:locale" content="${brand.ogLocale}" />`);
  if (/<meta[^>]*property=["']og:locale:alternate["'][^>]*>/i.test(html)) {
    html = html.replace(
      /<meta[^>]*property=["']og:locale:alternate["'][^>]*\/?>/gi,
      `<meta property="og:locale:alternate" content="${alternateOgLocale}" />`
    );
  } else {
    html = html.replace('</head>', `    <meta property="og:locale:alternate" content="${alternateOgLocale}" />\n  </head>`);
  }
  html = html.replace(/<meta[^>]*property=["']og:image["'][^>]*\/?>/gi, `<meta property="og:image" content="${ogImageUrl}" />`);
  html = html.replace(/<meta[^>]*property=["']og:image:alt["'][^>]*\/?>/gi, `<meta property="og:image:alt" content="${safeTitle}" />`);

  html = html.replace(
    /<meta\b[^>]*(?:keywords|googlebot|bingbot|publisher|language|geo\.region|geo\.placename|rating|tdm-reservation|noai|noimageai|carte-meteo-key)[^>]*\/?>\s*/gi,
    ''
  );
  html = html.replace(/<link[^>]*rel=["']sitemap["'][^>]*\/?>\s*/gi, '');
  html = html.replace(/<meta[^>]*http-equiv=["']X-UA-Compatible["'][^>]*\/?>\s*/gi, '');
  html = html.replace(/<meta[^>]*content=["'][^"']*instant-meteo-map-key[^"']*["'][^>]*\/?>/gi, '');
  html = html.replace(/<meta\b[^>]*name=["']robots["'][^>]*\/?>\s*/gi, '');
  html = html.replace('</head>', `    <meta name="robots" content="${UNIFIED_ROBOTS_DIRECTIVE}" />\n  </head>`);

  html = html.replace(/<meta[^>]*name=["']twitter:title["'][^>]*\/?>/gi, `<meta name="twitter:title" content="${safeTitle}" />`);
  html = html.replace(/<meta[^>]*name=["']twitter:description["'][^>]*\/?>/gi, `<meta name="twitter:description" content="${safeDesc}" />`);
  html = html.replace(/<meta[^>]*name=["']twitter:url["'][^>]*\/?>/gi, `<meta name="twitter:url" content="${canonicalUrl}" />`);
  html = html.replace(/<meta[^>]*name=["']twitter:image["'][^>]*\/?>/gi, `<meta name="twitter:image" content="${ogImageUrl}" />`);

  const jsonLd = generatePageJsonLd(pageSeo, locale);
  const jsonLdTag = `\n    <!-- Schema.org JSON-LD Dynamique (${pageSeo.slug}) -->\n    <script type="application/ld+json" id="seo-page-jsonld">\n${jsonLd}\n    </script>`;
  if (/<script[^>]*type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/i.test(html)) {
    html = html.replace(/<script[^>]*type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi, jsonLdTag);
  } else {
    html = html.replace('</head>', `${jsonLdTag}\n  </head>`);
  }

  if (options.hideStaticSeoContent) {
    if (!html.includes('id="pwa-cold-splash"')) {
      const emptyRoot = '<!--SEO_ROOT_START--><div id="root"></div><!--SEO_ROOT_END-->';
      if (html.includes('<!--SEO_ROOT_START-->') && html.includes('<!--SEO_ROOT_END-->')) {
        html = html.replace(/<!--SEO_ROOT_START-->[\s\S]*?<!--SEO_ROOT_END-->/, emptyRoot);
      } else if (/<div id="root">[\s\S]*<\/div>(?=\s*(?:<script|<\/body>))/i.test(html)) {
        html = html.replace(/<div id="root">[\s\S]*<\/div>(?=\s*(?:<script|<\/body>))/i, emptyRoot);
      }
    }
    return html;
  }

  const staticContent = generateStaticHtmlContent(pageSeo, locale);
  const rootReplacement = `<!--SEO_ROOT_START--><div id="root">\n${staticContent}\n    </div><!--SEO_ROOT_END-->`;
  if (html.includes('<!--SEO_ROOT_START-->') && html.includes('<!--SEO_ROOT_END-->')) {
    html = html.replace(/<!--SEO_ROOT_START-->[\s\S]*?<!--SEO_ROOT_END-->/, rootReplacement);
  } else if (/<div id="root">[\s\S]*<\/div>(?=\s*(?:<script|<\/body>))/i.test(html)) {
    html = html.replace(/<div id="root">[\s\S]*<\/div>(?=\s*(?:<script|<\/body>))/i, rootReplacement);
  } else if (html.includes('<div id="root"></div>')) {
    html = html.replace('<div id="root"></div>', rootReplacement);
  }

  return html;
}

/**
 * Transformation HTML pour les vraies pages 404 (noindex, nofollow, sans canonique/JSON-LD).
 */
export function applyNotFoundSeoToHtml(
  rawHtml: string,
  reqPath: string,
  lang: string = 'fr'
): string {
  const { locale: pathLocale } = stripLocalePrefix(reqPath);
  const locale = normalizeSupportedLocale(lang || pathLocale);
  const brand = getSiteBrandForLocale(locale);
  const isEn = locale === 'en';
  const safeReqPath = escapeSeoHtmlText(reqPath);
  const title = isEn
    ? '404 — Page Not Found | Instant Weather'
    : '404 — Page introuvable | Instant Météo';
  const desc = isEn
    ? `The requested URL (${reqPath}) does not exist on Instant Weather.`
    : `L’adresse demandée (${reqPath}) n’existe pas sur Instant Météo.`;

  let html = rawHtml;
  html = html.replace(/<html[^>]*>/i, `<html lang="${locale}" dir="${brand.dir}">`);
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeSeoHtmlText(title)}</title>`);
  html = html.replace(/<link[^>]*rel=["']canonical["'][^>]*\/?>\s*/gi, '');
  html = html.replace(/<link[^>]*rel=["']alternate["'][^>]*hreflang=["'][^"']+["'][^>]*\/?>\s*/gi, '');
  html = html.replace(/<script[^>]*type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>\s*/gi, '');
  html = html.replace(/<meta\b[^>]*name=["']robots["'][^>]*\/?>\s*/gi, '');
  html = html.replace('</head>', '    <meta name="robots" content="noindex, nofollow" />\n  </head>');
  html = html.replace(
    /<meta[^>]*name=["']description["'][^>]*\/?>/gi,
    `<meta name="description" content="${escapeSeoHtmlAttr(desc)}" />`
  );

  const body404 = generateNotFoundHtmlContent(safeReqPath, locale);
  const rootReplacement = `<!--SEO_ROOT_START--><div id="root">\n${body404}\n    </div><!--SEO_ROOT_END-->`;
  if (html.includes('<!--SEO_ROOT_START-->') && html.includes('<!--SEO_ROOT_END-->')) {
    html = html.replace(/<!--SEO_ROOT_START-->[\s\S]*?<!--SEO_ROOT_END-->/, rootReplacement);
  } else if (/<div id="root">[\s\S]*<\/div>(?=\s*(?:<script|<\/body>))/i.test(html)) {
    html = html.replace(/<div id="root">[\s\S]*<\/div>(?=\s*(?:<script|<\/body>))/i, rootReplacement);
  }
  return html;
}


