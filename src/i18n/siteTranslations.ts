import type { PageSeoMetadata } from '../seo/pagesSeoData';

const BASE_SITE_URL = 'https://instantmeteo.instantmeteofr.workers.dev';

export type NativeSiteLang = 'fr' | 'en';
export type SupportedLocaleCode = 'fr' | 'en';

export interface LocalizedSiteBrand {
  code: SupportedLocaleCode;
  brandName: string;
  brandFull: string;
  brandUpper: string;
  word1: string;
  word2: string;
  tagline: string;
  ogLocale: string;
  inLanguage: string;
  dir: 'ltr' | 'rtl';
  homeTitle: string;
  homeH1: string;
  homeDescription: string;
  homeBreadcrumb: string;
}

export const SITE_BRAND_BY_LANG: Record<SupportedLocaleCode, LocalizedSiteBrand> = {
  fr: {
    code: 'fr',
    brandName: 'Instant Météo',
    brandFull: 'Instant Météo',
    brandUpper: 'INSTANT MÉTÉO',
    word1: 'INSTANT',
    word2: 'MÉTÉO',
    tagline: 'Prévisions & Radar Pluie en Direct',
    ogLocale: 'fr_FR',
    inLanguage: 'fr-FR',
    dir: 'ltr',
    homeTitle: 'Instant Météo — Météo France & Radar Pluie en Direct',
    homeH1: 'Instant Météo — Prévisions météo et radar de pluie en direct',
    homeDescription:
      'Météo en direct, radar de pluie haute résolution et prévisions fiables pour toutes les communes de France. Service météorologique 100 % gratuit.',
    homeBreadcrumb: 'Accueil Instant Météo',
  },
  en: {
    code: 'en',
    brandName: 'Instant Weather',
    brandFull: 'Instant Weather',
    brandUpper: 'INSTANT WEATHER',
    word1: 'INSTANT',
    word2: 'WEATHER',
    tagline: 'Live Forecasts & HD Rain Radar',
    ogLocale: 'en_US',
    inLanguage: 'en',
    dir: 'ltr',
    homeTitle: 'Instant Weather — Live France Forecasts & Rain Radar',
    homeH1: 'Instant Weather — Free Live Weather Forecasts & Doppler Radar',
    homeDescription:
      '100% free weather portal: live forecasts, high-resolution precipitation radar, and severe weather alerts across France and worldwide.',
    homeBreadcrumb: 'Instant Weather Home',
  },
};

export function normalizeSupportedLocale(raw?: string | null): SupportedLocaleCode {
  if (!raw) return 'fr';
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return 'fr';
  if (trimmed === 'en' || trimmed.startsWith('en-') || trimmed.startsWith('en_')) {
    return 'en';
  }
  return 'fr';
}

export function getSiteBrandForLocale(raw?: string | null): LocalizedSiteBrand {
  return SITE_BRAND_BY_LANG[normalizeSupportedLocale(raw)];
}

export const SEO_PAGES_MAP_EN: Record<string, PageSeoMetadata> = {
  '/': {
    slug: 'home',
    path: '/',
    canonicalUrl: `${BASE_SITE_URL}/en`,
    ogImage: 'og-image.png',
    title: 'Instant Weather — Live France Forecasts & Rain Radar',
    description:
      'Live weather, high-resolution rain radar and reliable forecasts for all municipalities in France. 100% free weather portal.',
    h1: 'Instant Weather — Live Weather Forecasts & Rain Radar in France',
    sectionTitle: 'Meteorological Data Sources and Portal Architecture',
    breadcrumbName: 'Instant Weather Home',
    tabId: 'realtime',
    introParagraph:
      'Instant Weather brings together live surface observations and high-resolution local forecasts for all 34,965 municipalities across metropolitan France and overseas territories. Search for your town or use GPS geolocation to immediately view temperature, wind chill, hourly evolution and multi-day trends.',
    sections: [
      {
        heading: 'Where does the meteorological data displayed on the site come from?',
        body: 'This central observatory combines leading public datasets: Météo-France AROME (1.3 km high-resolution mesh) and ARPEGE numerical models, the European ECMWF (IFS 9 km) model, RainViewer radar imagery, Vigicrues (SCHAPI) hydrological readings, SHOM tide predictions, BRGM groundwater tracking, NASA FIRMS / GIBS satellite data and Copernicus ERA5 climate reanalyses.',
      },
      {
        heading: 'Automatic relief and altitude calibration for every municipality',
        body: 'Unlike generic regional forecasts, each municipal sheet accounts for the true elevation of the selected town hall or mountain summit. Vertical thermal lapse rates and exposure to prevailing winds are integrated to deliver accurate ground-level conditions.',
      },
      {
        heading: 'Direct navigation across specialized weather observatories',
        body: 'From the home screen, switch seamlessly to the interactive precipitation radar, departmental severe weather warnings, vertical cloud nephology observatory, or specialized bulletins for mountains, beaches and rivers.',
      },
    ],
    faq: [
      {
        question: 'How often are the weather observations updated?',
        answer:
          'Surface observations and radar imagery are refreshed every 5 to 15 minutes, while high-resolution numerical forecast models are updated multiple times per day.',
      },
      {
        question: 'Can I look up a small rural village or mountain peak in France?',
        answer:
          'Yes, our search engine covers all 34,965 French municipalities as well as major mountain peaks, passes, ski resorts and coastal beaches.',
      },
      {
        question: 'How does the altitude adjustment work?',
        answer:
          'Temperature, snow line and wind exposure are automatically calibrated to the exact elevation in meters of your chosen locality.',
      },
    ],
  },

  '/direct': {
    slug: 'direct',
    path: '/direct',
    canonicalUrl: `${BASE_SITE_URL}/en/direct`,
    ogImage: 'og-image.png',
    title: 'Live 24h/7d Multi-Model Weather | Instant Weather',
    description:
      'Live weather and multi-model 24h/7d consensus per town: temperature, wind gusts, rain, model spread and hourly confidence index. 100% free.',
    h1: 'Real-Time Weather Observations & 24h/7d Multi-Model Consensus',
    sectionTitle: 'Understanding Live Surface Parameters and Consensus Reliability',
    breadcrumbName: 'Live Weather',
    tabId: 'realtime',
    introParagraph:
      'The Live Weather page displays current atmospheric parameters and a robust multi-model 24h and 7-day consensus combining AROME, ARPEGE, ECMWF, ICON, GFS, UKMO and GEM with outlier trimming, ±°C spread and confidence scores.',
    sections: [
      {
        heading: 'Robust 24h and 7-day multi-model consensus',
        body: 'Each hourly slot and forecast day blends active models with outlier-trimmed weighted averaging for temperature, rainfall, wind and gusts alongside spread and confidence percentages.',
      },
      {
        heading: 'Barometric pressure reduced to sea level (hPa)',
        body: 'Tracking atmospheric pressure helps anticipate weather changes: a pressure above 1020 hPa usually indicates stable anticyclonic conditions, whereas a rapid drop below 1005 hPa signals an approaching Atlantic low-pressure system.',
      },
      {
        heading: 'Dew point, relative humidity and fog formation',
        body: 'When air temperature cools down to the dew point temperature during the night, water vapor condenses into droplets, forming dew, frost or radiation fog at dawn.',
      },
    ],
    faq: [
      {
        question: 'At what height are official wind gusts measured?',
        answer:
          'Standard anemometers measure wind speed and peak gusts at 10 meters above unobstructed ground.',
      },
      {
        question: 'What is considered normal atmospheric pressure?',
        answer:
          'Standard atmospheric pressure at sea level is 1013.25 hectopascals (hPa).',
      },
      {
        question: 'Why does temperature differ between city centers and rural valleys?',
        answer:
          'The urban heat island effect traps heat in densely built areas overnight, while rural valleys and forests cool much faster through radiative heat loss.',
      },
    ],
  },

  '/skymap': {
    slug: 'skymap',
    path: '/skymap',
    canonicalUrl: `${BASE_SITE_URL}/en/skymap`,
    ogImage: 'og-skymap.png',
    title: 'SkyMap 3D — Live Weather 3D Map, Relief & GPS | Instant Weather',
    description:
      'Explore the interactive 3D SkyMap with real-time weather, mountainous relief, cloud cover, rain radar and live GPS navigation.',
    h1: 'SkyMap 3D — 3D Weather Map, Terrain & Live Sky',
    sectionTitle: 'Interactive 3D Topography, Live Weather Layers and High-Precision Geolocation',
    breadcrumbName: 'SkyMap 3D',
    tabId: 'skymap',
    introParagraph:
      'SkyMap 3D provides an immersive 3D meteorological cartography experience featuring real-time GPS positioning, topographical terrain, atmospheric layers and Doppler radar overlay.',
    sections: [
      {
        heading: '3D Vector Cartography and Real-Time Weather Integration',
        body: 'SkyMap 3D merges MapLibre GL 3D vector rendering with Open-Meteo open weather datasets and RainViewer high-definition Doppler precipitation radar. Explore terrain elevation, 3D extruded urban buildings and dynamic weather layers with ultra-smooth rendering.',
      },
      {
        heading: 'Continuous GPS Geolocation and Compass Orientation',
        body: 'Activate GPS tracking to follow your location in real time with an orientation cone and precision radius. Weather metrics and rain alerts update continuously as you move.',
      },
    ],
    faq: [
      {
        question: 'How do I tilt and rotate the 3D map?',
        answer:
          'On mobile devices, drag with two fingers to pitch the camera up to 65 degrees and rotate. On desktop, hold the right mouse button while dragging or use the 3D button in the bottom dock.',
      },
      {
        question: 'Does SkyMap 3D work with live GPS tracking?',
        answer:
          'Yes, click the "Ma position GPS" button to locate your position instantly and enable persistent tracking with real-time speed and heading calculation.',
      },
    ],
  },

  '/transports-3d': {
    slug: 'transports-3d',
    path: '/transports-3d',
    canonicalUrl: `${BASE_SITE_URL}/en/transports-3d`,
    ogImage: 'og-skymap.png',
    title: '3D Buses & Trains — Live Transit Map (Metro, RER, Tram) | Instant Weather',
    description:
      'Real-time 3D map of buses, trains, RER, metro and tram lines across France with 3D stops, live departures and GPS tracking.',
    h1: '3D Buses & Trains — Live Rail & Bus Tracking Map',
    sectionTitle: '3D Bus & Train Tracking, Aligned Stops and Real-Time Departures',
    breadcrumbName: '3D Buses & Trains',
    tabId: 'skymap',
    introParagraph:
      'Track buses, SNCF trains, RER, Transilien, metro and tram lines live on an interactive 3D map across France, complete with road- and rail-aligned 3D stops, live departure boards and GPS positioning.',
    sections: [
      {
        heading: 'Live 3D Vehicles and Aligned Stops',
        body: 'Watch buses, metros, trams and trains move along their real paths alongside 3D bus shelters and train stations.',
      },
      {
        heading: 'Live Departures and Traffic Status',
        body: 'Click any 3D stop or search a line to view real-time departures (PRIM Île-de-France Mobilités and PAN France) and traffic alerts.',
      },
    ],
    faq: [
      {
        question: 'Which transit networks are covered on 3D Transit Map?',
        answer:
          'The map covers Île-de-France buses, metros, trams, RER and Transilien trains (PRIM / IDFM) as well as French rail and urban transit stops nationwide (PAN / GTFS-RT).',
      },
      {
        question: 'How do I check upcoming departures for a station?',
        answer:
          'Click any 3D stop or search for a station or line to inspect real-time departure times and service alerts.',
      },
    ],
  },

  '/radar': {
    slug: 'radar',
    path: '/radar',
    canonicalUrl: `${BASE_SITE_URL}/en/radar`,
    ogImage: 'og-radar.png',
    title: 'Live Rain & Storm Radar in France | Instant Weather',
    description:
      'Interactive full-screen precipitation radar: track rain, snow, thunderstorms, cloud cover and wind streamlines in real time across France.',
    h1: 'Live Precipitation & Doppler Weather Radar',
    sectionTitle: 'How the Weather Radar Works and Reading Reflectivity Echoes',
    breadcrumbName: 'Live Rain Radar',
    tabId: 'radar',
    introParagraph:
      'The interactive radar visualizes the exact position of rain showers, frontal bands, snowfall and thunderstorm cells on a full-screen map. Use the timeline slider to inspect past trajectories and short-term movement.',
    sections: [
      {
        heading: 'Reflectivity color scale and precipitation intensity (dBZ)',
        body: 'The color scale reflects droplet or ice crystal density in the atmosphere (in dBZ). Blue and green tones indicate drizzle or light rain (1–3 mm/h), yellow and orange show moderate to heavy rain (5–20 mm/h), and red to purple mark intense convective storms and hail.',
      },
      {
        heading: 'Layer switcher: Rain, Clouds, Temperatures and Lightning',
        body: 'The top radar bar lets you switch seamlessly between precipitation echoes, continuous cloud cover, station temperatures, wind streamlines and thunderstorm electrical activity.',
      },
      {
        heading: 'Locked full-screen mode for continuous storm tracking',
        body: 'Full-screen mode locks the viewport onto the interactive map for smooth touch or mouse navigation from the European scale down to your neighborhood.',
      },
    ],
    faq: [
      {
        question: 'How do I animate the radar to anticipate a rain shower?',
        answer:
          'Press the Play button at the bottom of the map: the timeline advances in 5-to-10-minute steps to reveal the speed and direction of approaching rain bands.',
      },
      {
        question: 'What is the difference between the Rain layer and the Clouds layer?',
        answer:
          'The Rain layer shows only clouds actively producing precipitation detected by radar echoes, whereas the Clouds layer displays the entire cloud deck even when no rain reaches the ground.',
      },
      {
        question: 'How do I exit full-screen radar mode?',
        answer:
          'Click the Minimize button in the top-right corner of the map or press the Escape key on your keyboard.',
      },
    ],
  },

  '/vigilances': {
    slug: 'vigilances',
    path: '/vigilances',
    canonicalUrl: `${BASE_SITE_URL}/en/vigilances`,
    ogImage: 'og-vigilances.png',
    title: 'Departmental Weather Warnings in France | Instant Weather',
    description:
      'Official weather alert map by department in France: green, yellow, orange and red warning levels for wind, storms, rain-flooding, snow and heatwaves.',
    h1: 'Departmental Weather Warning Map in France',
    sectionTitle: 'Understanding the Four Warning Levels and Safety Guidelines',
    breadcrumbName: 'Weather Warnings',
    tabId: 'vigilance',
    introParagraph:
      'The Weather Warnings page provides a complete overview of meteorological hazards across all French departments, highlighting areas under special watch today and over the coming days.',
    sections: [
      {
        heading: 'Meaning of Green, Yellow, Orange and Red warning levels',
        body: 'Green indicates no particular hazard. Yellow calls for attentiveness during outdoor activities. Orange signals dangerous phenomena requiring heightened caution and limiting non-essential travel. Red denotes an event of exceptional intensity requiring strict adherence to civil safety instructions.',
      },
      {
        heading: 'Nine monitored meteorological hazards',
        body: 'Each departmental sheet details risks for violent winds, thunderstorms, heavy rain and flooding, river floods, snow-ice, coastal waves-submersion, mountain avalanches, heatwaves and extreme cold.',
      },
      {
        heading: 'Multi-day hazard forecast matrix',
        body: 'Alongside today’s map, a chronological matrix helps identify upcoming weather deteriorations across your department several days in advance.',
      },
    ],
    faq: [
      {
        question: 'What should I do when my department is placed on Orange warning?',
        answer:
          'Secure outdoor objects sensitive to wind, avoid forests and riverbanks, unplug sensitive electrical appliances during severe thunderstorms and postpone non-essential road travel.',
      },
      {
        question: 'Why is a neighboring department under warning while mine is not?',
        answer:
          'Warning thresholds account for local topography, prior soil saturation and exposure to prevailing winds specific to each department.',
      },
      {
        question: 'How often is the warning map updated?',
        answer:
          'The map is updated at least twice daily (at 6:00 AM and 4:00 PM) and at any time whenever a severe weather event evolves rapidly.',
      },
    ],
  },

  '/nuages': {
    slug: 'nuages',
    path: '/nuages',
    canonicalUrl: `${BASE_SITE_URL}/en/nuages`,
    ogImage: 'og-nuages.png',
    title: 'Cloud Cover & Atmospheric Sounding | Instant Weather',
    description:
      'Track cloud cover (nebulosity) in France: vertical atmospheric sounding, WMO cloud classification (low, mid, high decks), cloud ceiling, icing risk and 48h sky clearing.',
    h1: 'Cloud Cover, Vertical Sounding, Cloud Classification and Nebulosity',
    sectionTitle: 'Vertical Tropospheric Sounding, WMO Cloud Classification, Icing and Nebulosity',
    breadcrumbName: 'Clouds & Nephology',
    tabId: 'cloudNephology',
    introParagraph:
      'The Cloud & Nephology Observatory details the vertical structure of the atmosphere above your municipality. Through vertical sounding profiles, WMO cloud classification, icing risk detection and nebulosity tracking across low, middle and high tropospheric decks, you can accurately anticipate sunshine, fog, ceiling height and aviation conditions over 48 hours.',
    sections: [
      {
        heading: 'Vertical sounding and atmospheric humidity profile (1000 hPa to 200 hPa)',
        body: 'The vertical sounding analyzes temperature, dew point and relative humidity from the ground up to 12,000 meters across standard pressure levels. It calculates the Lifting Condensation Level (LCL), cloud base altitude (ceiling), cloud top height and thermal inversions.',
      },
      {
        heading: 'WMO cloud classification and nebulosity by altitude deck',
        body: 'Nebulosity (sky fraction covered in percent and octas from 0/8 clear sky to 8/8 overcast) is broken down into the 10 WMO cloud genera across three altitude decks: low clouds below 2,000 m (stratus, stratocumulus, cumulus), middle clouds between 2,000 m and 6,000 m (altocumulus, altostratus, nimbostratus), high ice clouds above 6,000 m (cirrus, cirrocumulus, cirrostratus) and vertical convective towers (cumulonimbus).',
      },
      {
        heading: 'Atmospheric icing risk, 0 °C isotherm and optical thickness',
        body: 'By crossing sub-freezing temperatures (between 0 °C and -20 °C) with supercooled liquid water layers, the observatory identifies altitude bands prone to airframe icing for aviation and mountain activities, while distinguishing thin high cirrus from dense low stratus.',
      },
    ],
    faq: [
      {
        question: 'Why can the weather feel sunny even when total nebulosity is 70%?',
        answer:
          'When cloud cover consists solely of high-altitude cirrus ice clouds above 6,000 meters, their low optical thickness lets most solar radiation through, unlike a thick layer of low stratus.',
      },
      {
        question: 'How does the vertical sounding detect icing risk in clouds?',
        answer:
          'Icing occurs when relative humidity exceeds 85% in an atmospheric layer where temperature lies between 0 °C and -20 °C, indicating the presence of supercooled water droplets.',
      },
      {
        question: 'What nebulosity is required for stargazing and astrophotography?',
        answer:
          'For optimal night-sky observation, look for time slots where all three cloud decks (low, middle and high nebulosity) simultaneously remain below 15% (0 to 1 octa).',
      },
    ],
  },

  '/14-jours': {
    slug: '14-jours',
    path: '/14-jours',
    canonicalUrl: `${BASE_SITE_URL}/en/14-jours`,
    ogImage: 'og-14-jours.png',
    title: '14-Day Multi-Model Ensemble Forecast | Instant Weather',
    description:
      '14-day probabilistic weather forecast: P10/P50/P90 quantiles, sigma spread, run-to-run drift, synoptic pivots and confidence in clean accordions.',
    h1: '14-Day Weather Trends — Multi-Model Ensemble Diagnostics',
    sectionTitle: 'Clear Overview with Collapsible Expert Diagnostics',
    breadcrumbName: '14-Day Forecast',
    tabId: 'scenarios14d',
    introParagraph:
      'Track two-week weather evolution with an intuitive overview plus collapsible expert accordions detailing P10/P50/P90 quantiles, standard deviation σ, run-to-run stability, synoptic pivots and ECMWF/GFS/ICON/ARPEGE cluster agreement.',
    sections: [
      {
        heading: 'P10 / P50 / P90 quantiles and probabilistic spread (σ)',
        body: 'Each day shows the median forecast (P50) framed by P10 and P90 temperature and rainfall bounds plus σ dispersion to gauge atmospheric uncertainty at a glance.',
      },
      {
        heading: 'Run-to-run stability, synoptic pivots and family votes',
        body: 'Collapsible expert sections highlight regime changes, drift between consecutive model runs and cross-family consensus across major global forecast models.',
      },
      {
        heading: 'Nuanced daily icons, built-in glossary and confidence index',
        body: 'Expressive daily icons capture mixed weather conditions alongside a plain-language glossary (P10/P50/P90, σ, run-to-run drift, freezing level) and daily confidence scores.',
      },
    ],
    faq: [
      {
        question: 'How far ahead is a weather forecast highly accurate?',
        answer:
          'Forecasts are generally very precise up to 5 days for rain timing and temperatures, and provide a reliable trend on the overall weather regime between days 6 and 14.',
      },
      {
        question: 'What does a 60% rain probability at day 10 mean?',
        answer:
          'It means that 6 out of 10 numerical ensemble members simulate a rain system passing over your municipality on that day.',
      },
      {
        question: 'How often is the 14-day trend recalculated?',
        answer:
          'Ensemble scenarios are updated four times a day to incorporate the latest global atmospheric observations.',
      },
    ],
  },

  '/montagne-plages-nature': {
    slug: 'montagne-plages-nature',
    path: '/montagne-plages-nature',
    canonicalUrl: `${BASE_SITE_URL}/en/montagne-plages-nature`,
    ogImage: 'og-nature.png',
    title: 'Mountain, 3D Ski Maps, Beaches, Fire & Rivers | Instant Weather',
    description:
      'Unified outdoor & ski observatory: worldwide ski resort snow reports, 3D piste maps, 8-aspect snowpack, live mountain webcams, SHOM beaches, drought & rivers.',
    h1: 'Mountain, Ski Resorts, Beach, Sea, Drought & Wildfires, Rivers',
    sectionTitle: 'Live Ski Resorts, 3D Pistes, Webcams, Coastal, Wildfire and River Observatory',
    breadcrumbName: 'Mountain, Ski, Beaches & Nature',
    tabId: 'natureTerritories',
    introParagraph:
      'Plan your mountain or coastal trip in one hub: worldwide ski resort weather (Alps, Pralognan-la-Vanoise, Pyrenees, Dolomites, Switzerland, North America), 3D piste & lift map, 100 m elevation snowpack, live resort webcams, SHOM tides, drought restrictions and Vigicrues river floods.',
    sections: [
      {
        heading: '3D ski piste map, lifts, live wait times and winter sports',
        body: 'Explore downhill runs, Nordic trails, freeride zones, snowparks and ski touring routes on 3D terrain with aerialway lift lines, live wait times and mountain webcams.',
      },
      {
        heading: 'Multi-model snow depth, 8 slope aspects and hourly snow line',
        body: 'Track snow depth every 100 meters across all 8 aspects (N to NW), 0 °C isotherm, 24h rain-snow limit and official BERA / SLF avalanche bulletins.',
      },
      {
        heading: 'Unlimited mobile beach webcams, drought and river levels',
        body: 'Watch mobile-ready live beach webcams with no cap, SHOM tides, sea surface temperature, Fire Weather Index (IFM), water restrictions and real-time Vigicrues river levels.',
      },
    ],
    faq: [
      {
        question: 'Which ski resorts can I check on this page?',
        answer:
          'You can search ski domains worldwide including Pralognan-la-Vanoise, Chamonix, Valloire, Les 3 Vallées, the Pyrenees, Switzerland, Austria, Italy, North America and Japan.',
      },
      {
        question: 'Does the 3D map show real ski pistes and lifts?',
        answer:
          'Yes, real OpenStreetMap ski pistes, Nordic tracks, ski touring routes and aerialway lifts are draped directly onto the 3D terrain with difficulty colors and opening status.',
      },
      {
        question: 'Can I view live webcams and opening rates before booking a ski holiday?',
        answer:
          'Yes, each resort dashboard combines base and peak snow depth, piste and lift opening rates, hourly snow line forecasts and live resort webcams.',
      },
    ],
  },

  '/stations-ski': {
    slug: 'stations-ski',
    path: '/stations-ski',
    canonicalUrl: `${BASE_SITE_URL}/en/stations-ski`,
    ogImage: 'og-nature.png',
    title: 'World Ski Resorts — 3D Piste Map, Snow Depth, Openings & Webcams | Instant Weather',
    description:
      'Live weather and snow reports for ski resorts worldwide (Alps, Pralognan-la-Vanoise, Pyrenees, Dolomites, Rockies): 3D pistes & lifts map, winter activities, snow line & live webcams.',
    h1: 'World Ski Resorts & Snow Reports — 3D Piste Map and Live Webcams',
    sectionTitle: 'Ski Holiday Guide: 3D Pistes, Lift Openings, Winter Sports & Webcams',
    breadcrumbName: 'World Ski Resorts & 3D Pistes',
    tabId: 'natureTerritories',
    introParagraph:
      'Compare snow depth and plan ski holidays across every ski domain worldwide, from Pralognan-la-Vanoise to Chamonix, the Dolomites, Switzerland, North America and Japan. Inspect real 3D pistes and lifts, opening counts, all winter activities, hourly rain-snow limits and live webcams.',
    sections: [
      {
        heading: 'Interactive 3D piste map and complete winter activity breakdown',
        body: 'Inspect downhill alpine runs, Nordic trails, freeride routes, snowparks, backcountry ski touring and sledding zones directly on 3D mountain terrain.',
      },
      {
        heading: '100m snowpack sounding, 8 aspects and parallel snow models',
        body: 'Check base, mid-mountain and summit snowpack modeled across 8 slope aspects (N through NW), ridge wind gusts, overnight freeze quality and hourly rain-snow limit changes.',
      },
      {
        heading: 'Live mountain webcams and concise ski weather bulletin',
        body: 'Verify live summit and village visibility with resort webcams alongside concise mountain weather and official avalanche risk bulletins.',
      },
    ],
    faq: [
      {
        question: 'How do I find a specific ski resort like Pralognan-la-Vanoise or abroad?',
        answer:
          'Use the global resort search bar at the top of the Ski & Mountain observatory to load any ski area worldwide with instant 3D terrain, pistes, webcams and snow models.',
      },
      {
        question: 'Which winter activities are analyzed?',
        answer:
          'Every resort view breaks down Alpine Skiing, Nordic Cross-Country, Freeride & Off-Piste, Snowboard & Snowpark, Ski Touring and Snowshoeing/Sledding.',
      },
      {
        question: 'Are piste maps, openings and webcams sourced from live feeds?',
        answer:
          'Yes, piste geometries, lift statuses and resort webcam streams come directly from live resort feeds and open geographic registries.',
      },
    ],
  },

  '/cartes-thematiques': {
    slug: 'cartes-thematiques',
    path: '/cartes-thematiques',
    canonicalUrl: `${BASE_SITE_URL}/en/cartes-thematiques`,
    ogImage: 'og-radar.png',
    title: 'Thematic Weather Maps of France | Instant Weather',
    description:
      'Explore thematic weather maps of France: regional temperatures, thermal anomalies, wind gusts, rainfall totals and elevation filters.',
    h1: 'Regional Thematic Weather Maps of France',
    sectionTitle: 'Cartographic Analysis of Atmospheric Parameters Across France',
    breadcrumbName: 'Thematic Maps',
    tabId: 'radar',
    introParagraph:
      'Thematic maps provide a nationwide overview of meteorological contrasts between northern and southern France, oceanic coastlines and mountain ranges, with filters by parameter and elevation band.',
    sections: [
      {
        heading: 'National thermal map and regional contrasts',
        body: 'Visualize temperatures across major cities, coastal stations and high-altitude peaks, with elevation filters to isolate plains (< 400 m), mid-mountains or alpine summits.',
      },
      {
        heading: 'Wind fields and regional acceleration corridors',
        body: 'The wind map highlights large-scale atmospheric flows and regional wind corridors such as the Mistral in the Rhône Valley, Tramontane in Languedoc-Roussillon and Atlantic gales in Brittany.',
      },
      {
        heading: 'Spatial distribution of rainfall and climate anomalies',
        body: 'Compare rainfall and thermal departures from seasonal norms across all 13 French regions.',
      },
    ],
    faq: [
      {
        question: 'How can I zoom directly onto my region or mountain range?',
        answer:
          'Use the quick-selection bar for the 13 French regions or the summit bar to frame the map instantaneously.',
      },
      {
        question: 'What is the purpose of the elevation filter on the map?',
        answer:
          'It allows comparing stations at similar altitudes so relief-induced cooling is not confused with a lowland cold front.',
      },
      {
        question: 'Can I switch the basemap between satellite and topographic relief?',
        answer:
          'Yes, buttons in the top-left corner of the map let you toggle between standard street view, topographic relief, dark mode and satellite imagery.',
      },
    ],
  },

  '/bulletins': {
    slug: 'bulletins',
    path: '/bulletins',
    canonicalUrl: `${BASE_SITE_URL}/en/bulletins`,
    ogImage: 'og-image.png',
    title: 'Weather Bulletins & 4-Week Outlook | Instant Weather',
    description:
      'Written weather bulletins for France and every department: daily synopsis, weekly evolution and 4-week weather outlook.',
    h1: 'Detailed Weather Bulletins by Department and 4-Week Outlook',
    sectionTitle: 'Daily Synoptic Bulletins and Four-Week Trends',
    breadcrumbName: 'Bulletins & 4 Weeks',
    tabId: 'bulletin',
    introParagraph:
      'For readers who prefer a structured written analysis alongside weather icons, the Bulletins page provides a complete synoptic overview for France, a departmental forecast and a week-by-week outlook over one month.',
    sections: [
      {
        heading: 'National synopsis and European atmospheric situation',
        body: 'The daily bulletin explains the positioning of high-pressure anticyclones and Atlantic low-pressure systems governing air masses across France.',
      },
      {
        heading: 'Detailed departmental and municipal forecast',
        body: 'Each territory features a breakdown for morning, afternoon and evening: sky state, minimum and maximum temperatures, wind direction and rain probabilities.',
      },
      {
        heading: '4-week weather outlook',
        body: 'The four-week module outlines upcoming weather regimes (moist oceanic flow, mild dry anticyclonic block or continental cold snap) week by week.',
      },
    ],
    faq: [
      {
        question: 'What is the difference between a 7-day bulletin and a 4-week trend?',
        answer:
          'The 7-day bulletin details day-by-day rain timing and exact temperatures, while the 4-week trend describes the dominant weekly anomaly (warmer, cooler, drier or wetter than normal).',
      },
      {
        question: 'Can I view the bulletin specific to my department?',
        answer:
          'Yes, selecting any municipality or department in the search bar automatically tailors the bulletin to your local area.',
      },
      {
        question: 'Can I export or print a complete weather dossier?',
        answer:
          'An export button generates a clean printable summary combining current observations, weekly forecasts and climate normals.',
      },
    ],
  },

  '/archives': {
    slug: 'archives',
    path: '/archives',
    canonicalUrl: `${BASE_SITE_URL}/en/archives`,
    ogImage: 'og-image.png',
    title: 'Weather Archives in France Since 1950 | Instant Weather',
    description:
      'Look up day-by-day historical weather in France since 1950: past temperatures, rainfall totals, records and 1991-2020 climate normals.',
    h1: 'Historical Weather Archives and Seasonal Normals',
    sectionTitle: 'Searching Historical Climate Records and Comparing with Normals',
    breadcrumbName: 'Evolution & Archives',
    tabId: 'historicalTrends',
    introParagraph:
      'What was the weather like in your municipality on a specific date ten, thirty or seventy years ago? The Weather Archives page lets you travel back to 1950 and compare current conditions against reference climate normals.',
    sections: [
      {
        heading: 'Day-by-day historical weather lookup since 1950',
        body: 'Select any calendar date to view reconstructed conditions for your town: dawn minimum temperature, afternoon maximum, 24-hour rainfall or snowfall and peak wind gusts.',
      },
      {
        heading: 'What do the 1991-2020 climate normals represent?',
        body: 'To evaluate whether a day is unusually warm or cold, meteorologists use the 30-year reference average calculated over 1991–2020.',
      },
      {
        heading: 'Chronology of major weather events in France',
        body: 'Explore landmark events in French meteorological history: memorable cold waves (February 1956, January 1985), major storms (December 1999, Xynthia) and summer heatwaves (2003, 2019, 2022).',
      },
    ],
    faq: [
      {
        question: 'How do I find the weather for a specific past date?',
        answer:
          'Choose your municipality and select the year, month and day in the archive picker to display the complete historical sheet.',
      },
      {
        question: 'Why does the climate reference period change every ten years?',
        answer:
          'The World Meteorological Organization updates the 30-year baseline each decade (1981–2010 then 1991–2020) so normals reflect recent climate conditions.',
      },
      {
        question: 'Can I use these archives to check past severe weather?',
        answer:
          'Historical records display peak wind gusts and daily precipitation totals recorded during past storm episodes in your area.',
      },
    ],
  },

  '/monde-catastrophes': {
    slug: 'monde-catastrophes',
    path: '/monde-catastrophes',
    canonicalUrl: `${BASE_SITE_URL}/en/monde-catastrophes`,
    ogImage: 'og-monde.png',
    title: 'Global Natural Disasters Monitoring | Instant Weather',
    description:
      'Global tracking of major meteorological and geophysical events: tropical cyclones, severe storms, floods, wildfires, earthquakes and volcanic eruptions.',
    h1: 'Global Monitoring of Major Natural Events',
    sectionTitle: 'International Surveillance of Cyclones, Earthquakes and Extreme Weather',
    breadcrumbName: 'World & Disasters',
    tabId: 'worldDisasters',
    introParagraph:
      'Beyond metropolitan France, this page tracks major natural phenomena worldwide in real time: tropical cyclones (including near French overseas territories), significant earthquakes, volcanic eruptions and large wildfires.',
    sections: [
      {
        heading: 'Track and intensity of cyclones, hurricanes and typhoons',
        body: 'Follow tropical systems across the Atlantic (French West Indies, Guiana), Indian Ocean (Réunion, Mayotte) and South Pacific (New Caledonia, French Polynesia) with Saffir-Simpson categories and sustained winds.',
      },
      {
        heading: 'Global seismic and volcanic activity',
        body: 'Significant earthquakes are listed with magnitude, hypocenter depth and distance to populated areas, alongside active volcano alerts.',
      },
      {
        heading: 'Major wildfires and continental flooding',
        body: 'Visualize major thermal hotspots and severe flood episodes across all five continents.',
      },
    ],
    faq: [
      {
        question: 'What is the difference between a hurricane, a typhoon and a cyclone?',
        answer:
          'They are the exact same meteorological phenomenon: called a hurricane in the North Atlantic and Northeast Pacific, a typhoon in the Northwest Pacific, and a tropical cyclone in the Indian Ocean and South Pacific.',
      },
      {
        question: 'At what wind speed does a tropical storm become a Category 1 hurricane?',
        answer:
          'A tropical system reaches Category 1 on the Saffir-Simpson scale when 1-minute sustained winds exceed 119 km/h (and Category 5 above 252 km/h).',
      },
      {
        question: 'Are French overseas territories covered by this monitoring?',
        answer:
          'Yes, special attention is given to cyclonic and seismic basins surrounding Guadeloupe, Martinique, Saint-Martin, Réunion, Mayotte, New Caledonia and French Polynesia.',
      },
    ],
  },

  '/climat': {
    slug: 'climat',
    path: '/climat',
    canonicalUrl: `${BASE_SITE_URL}/en/climat`,
    ogImage: 'og-image.png',
    title: 'Seasonal 8-Month Climate Trends | Instant Weather',
    description:
      '8-month seasonal climate projections in France, El Niño / La Niña (ENSO) cycle monitoring and multi-decade temperature evolution.',
    h1: 'Seasonal Trends and Climate Summaries',
    sectionTitle: 'Long-Range Seasonal Projections and Oceanic Cycles',
    breadcrumbName: 'Climate & 8 Months',
    tabId: 'eightMonths',
    introParagraph:
      'The Climate observatory explores long-term atmospheric evolution: 8-month seasonal projections for France, global oceanic cycles (ENSO, NAO) and annual temperature departures compared with past decades.',
    sections: [
      {
        heading: 'Month-by-month seasonal trends over 8 months',
        body: 'Seasonal projections estimate whether upcoming months are likely to be warmer, cooler, drier or wetter than average across France.',
      },
      {
        heading: 'Influence of El Niño, La Niña and the North Atlantic Oscillation',
        body: 'Sea surface temperature anomalies (ENSO in the Pacific) and the North Atlantic Oscillation (NAO) shape jet stream patterns and European winter/summer regimes.',
      },
      {
        heading: 'Temperature evolution in France since the 20th century',
        body: 'Annual trend charts illustrate rising mean temperatures, fewer lowland frost days and the increasing frequency of summer heatwaves.',
      },
    ],
    faq: [
      {
        question: 'How can a seasonal outlook project several months ahead?',
        answer:
          'Unlike air masses that change rapidly, oceans, sea ice and soil moisture possess strong thermal inertia that influences atmospheric circulation over several months.',
      },
      {
        question: 'What is the North Atlantic Oscillation (NAO)?',
        answer:
          'It measures the pressure difference between the Azores High and the Icelandic Low: a positive winter phase brings mild wet oceanic flow to France, while a negative phase favors cold outbreaks.',
      },
      {
        question: 'What does the thermal anomaly in degrees (°C) measure?',
        answer:
          'It measures the difference between the average temperature observed over a month or year and the 1991–2020 reference normal.',
      },
    ],
  },

  '/communaute': {
    slug: 'communaute',
    path: '/communaute',
    canonicalUrl: `${BASE_SITE_URL}/en/communaute`,
    ogImage: 'og-image.png',
    title: 'Community Weather Observations | Instant Weather',
    description:
      'Share and view live citizen weather observations in France: snowfall, hail, thunderstorms, wind gusts, fog and local weather discussions.',
    h1: 'Live Weather Observations Shared by Residents',
    sectionTitle: 'Citizen Weather Reporting and Local Community Updates',
    breadcrumbName: 'Community & Reports',
    tabId: 'discussionGroup',
    introParagraph:
      'Even the densest sensor networks cannot spot every localized hail shower, valley fog bank or snow flurry. The Community space lets residents and enthusiasts share live ground observations.',
    sections: [
      {
        heading: 'Participatory map of ground-level weather phenomena',
        body: 'Report snow, black ice, hail, thunderstorms or strong gusts in your municipality in seconds to inform nearby residents and drivers.',
      },
      {
        heading: 'Cross-validation with local meteorological parameters',
        body: 'Each citizen report is paired with local temperature, humidity and wind readings to ensure reliable ground truth.',
      },
      {
        heading: 'Live discussion feed during major weather episodes',
        body: 'Exchange observations with fellow weather enthusiasts across your region to follow storm lines or snowfall accumulation.',
      },
    ],
    faq: [
      {
        question: 'How do I submit a weather observation for my town?',
        answer:
          'Click the report button, select the observed phenomenon (rain, snow, storm, wind, clear sky) and add a short note.',
      },
      {
        question: 'Why are citizen observations so helpful in winter?',
        answer:
          'During lowland snow events, a half-degree difference determines whether rain turns to snow on the ground.',
      },
      {
        question: 'Is participation in the community feed free?',
        answer:
          'Yes, sharing observations and participating in the weather chat is completely free and open to everyone.',
      },
    ],
  },

  '/competition': {
    slug: 'competition',
    path: '/competition',
    canonicalUrl: `${BASE_SITE_URL}/en/competition`,
    ogImage: 'og-image.png',
    title: 'Weather Quiz & Forecast Challenges | Instant Weather',
    description:
      'Test your meteorology skills with the weather quiz and forecast challenges: predict temperatures and precipitation to climb the leaderboard.',
    h1: 'Weather Quiz & Forecaster Leaderboard',
    sectionTitle: 'Rules of the Forecast Challenge and Educational Quizzes',
    breadcrumbName: 'Quiz & Weather Challenges',
    tabId: 'competitive',
    introParagraph:
      'Learn to decode the atmosphere while competing with other enthusiasts: take educational meteorology quizzes and make forecast predictions where precision is rewarded.',
    sections: [
      {
        heading: 'Forecast challenges: step into the shoes of a meteorologist',
        body: 'Analyze atmospheric clues to estimate maximum temperature, rainfall totals or wind speed at a given station.',
      },
      {
        heading: 'Thematic quizzes on clouds, climate and records',
        body: 'Review cloud classification, thunderstorm dynamics, regional French winds and historical climate records.',
      },
      {
        heading: 'Global leaderboard and player progression',
        body: 'Earn points and streaks with accurate answers to climb the forecaster rankings.',
      },
    ],
    faq: [
      {
        question: 'How are points awarded in weather challenges?',
        answer:
          'Scores depend on accuracy and consistency: consecutive correct answers trigger a streak multiplier.',
      },
      {
        question: 'Do I need to be a meteorology expert to play?',
        answer:
          'Not at all: questions feature multiple difficulty levels with clear explanations after each answer.',
      },
      {
        question: 'How do I save my score on the leaderboard?',
        answer:
          'Simply pick a nickname before starting: your points are automatically saved and synchronized with the national ranking.',
      },
    ],
  },

  '/catastrophes-direct': {
    slug: 'catastrophes-direct',
    path: '/catastrophes-direct',
    canonicalUrl: `${BASE_SITE_URL}/en/catastrophes-direct`,
    ogImage: 'og-monde.png',
    title: 'Live Natural Disasters (USGS, NASA, GDACS, NHC) | Instant Weather',
    description:
      'Real-time natural hazard monitoring: USGS earthquakes, NASA FIRMS/EONET active wildfires, GDACS alerts, NOAA NHC/JTWC cyclones with uncertainty cones, and Vigicrues river floods.',
    h1: 'Live Natural Disasters — Earthquakes, Wildfires, Cyclones and Floods',
    sectionTitle: 'Verified Open Data Feeds and Proximity Hazard Alerts',
    breadcrumbName: 'Live Disasters',
    tabId: 'worldDisasters',
    introParagraph:
      'Monitor global and French natural hazards in real time from official open feeds (USGS, NASA EONET/FIRMS, GDACS, NOAA NHC/JTWC and Vigicrues), featuring freshness timestamps, proximity alerts, cyclone forecast cones and moderated citizen reports.',
    sections: [
      {
        heading: 'Live official sources and clear provenance badges',
        body: 'Every event displays its official source and real update age. Official feeds are clearly distinguished from computed proximity alerts and baseline estimates.',
      },
      {
        heading: 'Proximity hazard alerts and detailed event drawer',
        body: 'Automatic distance checks warn you about M5+ earthquakes within 300 km, active fires within 20 km and upstream river flooding, with official guidance and population exposure.',
      },
      {
        heading: 'Annual statistics and direct link to Offline Emergency Mode',
        body: 'Compare ongoing yearly totals against historical baselines, explore the regional hazard heatmap and switch immediately to offline emergency numbers (112, 18, 15, 115).',
      },
    ],
    faq: [
      {
        question: 'Where does the live disaster data come from?',
        answer:
          'Events are aggregated live from USGS (earthquakes), NASA EONET/FIRMS (wildfires and volcanoes), GDACS, NOAA NHC and JTWC (tropical cyclones) and Vigicrues/Hub’Eau (French river floods).',
      },
      {
        question: 'How do proximity alerts work around my city?',
        answer:
          'Your selected station coordinates are matched against live feeds to highlight M5+ earthquakes within 300 km, active wildfires within 20 km or departmental flood watches.',
      },
      {
        question: 'Are citizen disaster reports moderated?',
        answer:
          'Yes, community hazard submissions undergo administrator moderation.',
      },
    ],
  },

  '/risque-avalanche-alpes': {
    slug: 'risque-avalanche-alpes',
    path: '/risque-avalanche-alpes',
    canonicalUrl: `${BASE_SITE_URL}/en/risque-avalanche-alpes`,
    ogImage: 'og-nature.png',
    title: 'Alps Avalanche Risk, 3D Piste Maps & Webcams | Instant Weather',
    description:
      'Ski conditions and avalanche risk across the Alps (Pralognan-la-Vanoise, Chamonix, Valloire, Val Thorens): BERA danger 1–5, 3D ski pistes, 100 m snow profile, hourly snow line and live webcams.',
    h1: 'Alps Avalanche Risk & Ski — 3D Pistes, Snow Profile & Live Webcams',
    sectionTitle: 'Alpine Snow Science, 3D Piste Map, Aspect Exposure and Webcams',
    breadcrumbName: 'Alps Avalanche & Ski',
    tabId: 'natureTerritories',
    introParagraph:
      'Plan ski days and alpine tours across the Northern and Southern Alps with 3D piste & lift overlays, danger index tracking (1–5), 8-aspect snowpack analysis, 100 m elevation band profiles, hourly snow line forecasts and live resort webcams.',
    sections: [
      {
        heading: '3D ski pistes, lift status and 8-aspect snowpack analysis',
        body: 'Inspect downhill runs and lifts on 3D mountain terrain alongside slope aspects most exposed to wind slabs or solar melt.',
      },
      {
        heading: '100 m elevation profile and hourly snow line forecast',
        body: 'Monitor snow depth, air temperature and ridge gusts every 100 meters alongside hour-by-hour rain-snow limit and freezing level trends.',
      },
      {
        heading: 'Avalanche bulletins and live alpine webcams',
        body: 'Verify live summit conditions on resort webcams and consult official BERA danger levels before heading off-piste.',
      },
    ],
    faq: [
      {
        question: 'Does this replace the official Météo-France BERA bulletin?',
        answer:
          'No. Always verify the official BERA bulletin and departmental alerts at vigilance.meteofrance.fr before off-piste or backcountry travel.',
      },
      {
        question: 'How should I read the 8-aspect snowpack and danger profile?',
        answer:
          'Each compass sector (N through NW) highlights slope orientations with different snow depth stability, wind loading and solar exposure.',
      },
      {
        question: 'What is the rain-snow limit (LPN)?',
        answer:
          'It marks the estimated altitude where snowfall transitions into rain hour by hour based on the 0 °C isotherm and precipitation intensity.',
      },
    ],
  },

  '/enneigement-pyrenees': {
    slug: 'enneigement-pyrenees',
    path: '/enneigement-pyrenees',
    canonicalUrl: `${BASE_SITE_URL}/en/enneigement-pyrenees`,
    ogImage: 'og-nature.png',
    title: 'Pyrenees Snow Depth — 3D Piste Maps, Openings & Webcams | Instant Weather',
    description:
      'Live snow conditions in the Pyrenees: base and summit snow depth, 3D ski pistes, alpine/Nordic/touring analysis, hourly snow line, powder alerts and live webcams.',
    h1: 'Pyrenees Snow Depth — 3D Pistes, Ski Resorts & Live Webcams',
    sectionTitle: 'Pyrenees Snowpack, 3D Piste Maps, Resort Openings and Webcams',
    breadcrumbName: 'Pyrenees Snow & Ski',
    tabId: 'natureTerritories',
    introParagraph:
      'Track live snowpack and ski conditions across Pyrenees resorts: 3D piste and lift maps, base/mid/summit telemetry, 100 m snow profiles, hourly rain-snow limit, powder alerts and live panoramic webcams.',
    sections: [
      {
        heading: '3D ski pistes and 100 m elevation snowpack profiles',
        body: 'Inspect downhill and Nordic slopes on 3D terrain together with base, mid-mountain and summit weather and aspect snow depth.',
      },
      {
        heading: 'Hourly rain-snow line and 7-day snowfall forecast',
        body: 'Follow expected daily snow accumulation, sunshine windows and hourly rain-snow limit variations across the massif.',
      },
      {
        heading: 'Live resort webcams and winter activity breakdown',
        body: 'Check resort webcams and tailored guidance for Alpine Skiing, Nordic Trails, Ski Touring and Snowshoeing before traveling.',
      },
    ],
    faq: [
      {
        question: 'When are powder snow alerts triggered?',
        answer:
          'Powder alerts activate when cumulative 48-hour forecast snowfall reaches significant thresholds across the selected massif.',
      },
      {
        question: 'How is data provenance indicated?',
        answer:
          'Every panel explicitly displays Official, Computed or Estimated provenance tags.',
      },
      {
        question: 'Can I view Pyrenees ski pistes and webcams live?',
        answer:
          'Yes, Pyrenees resorts include interactive 3D piste layers, opening statistics and live mountain webcams when available.',
      },
    ],
  },

  '/risque-incendie-secheresse': {
    slug: 'risque-incendie-secheresse',
    path: '/risque-incendie-secheresse',
    canonicalUrl: `${BASE_SITE_URL}/en/risque-incendie-secheresse`,
    ogImage: 'og-nature.png',
    title: 'Wildfire Risk, VigiEau Drought Decrees & BRGM Groundwater | Instant Weather',
    description:
      'Official drought and wildfire monitoring in France: VigiEau water restrictions, Hub’Eau BRGM groundwater levels, Forest Fire Weather Index (IFM) and CAMS air quality smoke tracking.',
    h1: 'Wildfire & Drought Risk — VigiEau Restrictions, BRGM Aquifers & Smoke',
    sectionTitle: 'Official Water Restriction Decrees, Groundwater Piezometry and Smoke Plumes',
    breadcrumbName: 'Wildfire & Drought Risk',
    tabId: 'natureTerritories',
    introParagraph:
      'Check official VigiEau water restriction decrees for your municipality, real-time Hub’Eau BRGM aquifer levels, the Fire Weather Index (IFM) and CAMS air quality with downwind smoke dispersion.',
    sections: [
      {
        heading: 'Live official VigiEau drought decrees',
        body: 'Identify Watch, Alert, Reinforced Alert or Crisis status directly from the official French VigiEau API.',
      },
      {
        heading: 'Hub’Eau BRGM groundwater piezometry',
        body: 'Inspect the depth and multi-month trend of the nearest monitored groundwater aquifer station.',
      },
      {
        heading: 'Fire Weather Index (IFM) and CAMS smoke air quality',
        body: 'Monitor vegetation flammability alongside PM2.5/PM10 particle concentrations and downwind smoke vector.',
      },
    ],
    faq: [
      {
        question: 'Are VigiEau drought restriction levels official?',
        answer:
          'Yes, they are fetched live from the official French public API api.vigieau.gouv.fr.',
      },
      {
        question: 'Where do groundwater levels come from?',
        answer:
          'Aquifer readings come live from the Hub’Eau BRGM piezometric station network.',
      },
      {
        question: 'How is wildfire smoke tracked?',
        answer:
          'CAMS air quality data provides PM2.5 and PM10 levels paired with a computed downwind smoke dispersion axis.',
      },
    ],
  },

  '/webcams': {
    slug: 'webcams',
    path: '/webcams',
    canonicalUrl: `${BASE_SITE_URL}/en/webcams`,
    ogImage: 'og-monde.png',
    title: 'Live World Webcams (1 per Town) | Instant Weather',
    description:
      'Explore 3,400+ legal live-refreshing webcams across 75 countries: beaches, mountains, cities and ports. Strictly limited to 1 webcam per municipality.',
    h1: 'Live World Webcams — 1 Camera per Municipality',
    sectionTitle: '3,400+ Continuously Refreshing Legal Public Webcams Worldwide',
    breadcrumbName: 'World Webcams',
    tabId: 'webcams',
    introParagraph:
      'Browse over 3,400 legal, publicly accessible live webcams across 75 countries (coasts, mountains, cities, ports, nature and weather routes), refreshed continuously with strictly 1 webcam max per municipality.',
    sections: [
      {
        heading: 'Legal public networks and continuous live refresh',
        body: 'Feeds come exclusively from authorized public and open-data networks (Roundshot, Panomax, Foto-Webcam, Vision-Environnement, Digitraffic, WebCamera, HDOnTap, etc.) and auto-refresh every 45 seconds while active.',
      },
      {
        heading: 'Strictly 1 webcam per municipality',
        body: 'Global deduplication by country and municipality selects the highest-quality live stream for each town to maximize worldwide geographic diversity without clutter.',
      },
      {
        heading: 'Fast filters and mobile-friendly fullscreen viewer',
        body: 'Search by town, country, continent or category and inspect cameras in a responsive fullscreen viewer backed by a safe HTTPS image relay when direct loading is blocked.',
      },
    ],
    faq: [
      {
        question: 'Are all displayed world webcams legal and public?',
        answer:
          'Yes, only publicly licensed open-data and authorized webcam networks are indexed; no private streams are included.',
      },
      {
        question: 'Why is there at most 1 webcam per municipality?',
        answer:
          'Strict per-municipality deduplication applies only on the World Webcams page to showcase as many distinct locations as possible, while Mountain and Beach pages keep unlimited local cams.',
      },
      {
        question: 'Do the webcams auto-refresh reliably on mobile?',
        answer:
          'Yes, images refresh automatically while the tab is visible and automatically fall back through a safe HTTPS relay on mobile Safari and Chrome if needed.',
      },
    ],
  },
};

/**
 * STAGE 1: Exact UI Strings, Buttons, Navigation Labels & Headers
 */
const FR_TO_EN_EXACT: Record<string, string> = {
  // Header & Top Bar
  'INSTANT': 'INSTANT',
  'MÉTÉO': 'WEATHER',
  'Instant Météo': 'Instant Weather',
  'Instant Météo France': 'Instant Weather France',
  'Actuellement à': 'Currently in',
  'Prévisions à 3 Jours': '3-Day Forecast',
  'Prévisions à 7 jours': '7-Day Forecast',
  'Tendances & Graphiques': 'Trends & Charts',
  'Infos en Direct': 'Live Updates',
  'Infos Voyage': 'Travel Info',
  'Carte Météo': 'Weather Map',
  'Alertes Météo': 'Weather Alerts',
  'Radar Pluie': 'Rain Radar',
  'Bulletin Météo Vidéo & Audio': 'Video & Audio Weather Bulletin',
  'Voir le dernier bulletin': 'Watch latest bulletin',
  'Pollen :': 'Pollen:',
  'Pollen : ': 'Pollen: ',
  'UV Index :': 'UV Index:',
  'Ouvrir Carte & Radar →': 'Open Map & Radar →',
  '7 jours →': '7 days →',
  '📍 GPS / Terrain': '📍 GPS / Field',
  'Partiellement Nuageux': 'Partly Cloudy',
  'Nuageux': 'Cloudy',
  'Ensoleillé': 'Sunny',
  'Orages': 'Thunderstorms',
  'Tendance de la journée (24h)': 'Today’s Trend (24h)',
  'Radar Doppler HD & Prévisions Temps Réel': 'HD Doppler Radar & Live Forecasts',
  'HD & DIRECT': 'HD & LIVE',
  'EN DIRECT': 'LIVE',
  'Bulle Écran': 'Screen Bubble',
  'Rechercher une ville...': 'Search for a city...',
  'Rechercher une ville': 'Search for a city',
  'Rechercher': 'Search',
  'Chercher commune / monde': 'Search town / world',
  'Position': 'GPS',
  'Position ': 'GPS ',
  'GPS': 'GPS',
  'Ma Position GPS': 'My GPS Location',
  'Vidéos': 'Videos',
  'Appli': 'App',
  "Télécharger l'application": 'Download the App',
  "Télécharger l'Application": 'Download the Application',
  "Installer l'App": 'Install the App',
  "📱 Installer l'App": '📱 Install the App',
  'Ouvrir Appli': 'Open App',
  'Langue': 'Language',
  'Langue du site': 'Site Language',
  'Changer de langue': 'Change language',
  'Traduire le site': 'Translate site',
  'Options': 'Options',
  'Paramètres': 'Settings',
  'Simplifié': 'Simplified',
  'Expert': 'Expert',
  'Blanc': 'Light',
  'Noir': 'Dark',
  'Tuto': 'Guide',
  'Fermer': 'Close',
  'Relancer': 'Restart',
  'Plein écran': 'Full Screen',
  'Grand écran': 'Full Screen',
  'Quitter le grand écran': 'Exit Full Screen',
  'Réduire': 'Minimize',
  'Actualiser': 'Refresh',
  'Actif': 'Active',
  'Pause': 'Paused',
  'Live Continu': 'Continuous Live',
  'Live en pause': 'Live Paused',
  'Alertes & Push': 'Alerts & Push',
  'Restez informé': 'Stay informed',
  'Vigilance 5j': '5-Day Warnings',
  'Vigilance 15j': '15-Day Warnings',
  'Cartes officielles': 'Official maps',
  'Radar HD': 'HD Radar',
  'En temps réel': 'Real-time',
  'Temps Réel': 'Real-Time',

  // Sidebars & Bottom Dock
  'Sommaire': 'Contents',
  'Complet': 'Full',
  'Logos': 'Icons',
  'Accueil': 'Home',
  'Accueil France': 'France Home',
  'Accueil Météo France': 'France Weather Home',
  'Météo en Direct': 'Live Weather',
  'Radar Précipitations HD': 'HD Rain Radar',
  'Radar Pluie en Direct': 'Live Rain Radar',
  'Vigilances Météo-France': 'Weather Warnings',
  'Vigilances Météo': 'Weather Warnings',
  'Nuages & Néphologie': 'Clouds & Nephology',
  'Nuages & Néphologie 48h': 'Clouds & 48h Nephology',
  'Carte des Nuages': 'Cloud Cover Map',
  'Tendances 14 Jours': '14-Day Trends',
  'Prévisions 14 Jours': '14-Day Forecast',
  'Tendances 8 Mois & Climat': '8-Month & Climate Trends',
  'Climat & 8 Mois': 'Climate & 8 Months',
  'Cartes Météo Thématiques': 'Thematic Weather Maps',
  'Cartes Thématiques': 'Thematic Maps',
  'Cartes Thématiques (OSM)': 'Thematic Maps (OSM)',
  'Météo Montagne & BERA': 'Mountain & Snow Weather',
  'Météo Montagne': 'Mountain Weather',
  'Météo Plages & SHOM': 'Beaches & Tides Weather',
  'Météo des Plages': 'Beaches Weather',
  'Sécheresse & Feux': 'Drought & Wildfires',
  'Sécheresse & Incendies': 'Drought & Wildfires',
  "Cours d'Eau & Crues": 'Rivers & Floods',
  'Cours d’Eau & Crues': 'Rivers & Floods',
  'Météo Sport & Itinéraire': 'Sports & Route Weather',
  'Météo Route & Sports': 'Road & Sports Weather',
  'Bus & Trains 3D': '3D Buses & Trains',
  'Bulletins & 4 Semaines': 'Bulletins & 4 Weeks',
  'Bulletins Prévisions': 'Forecast Bulletins',
  'Archives Journalières': 'Daily Archives',
  'Archives & Normales': 'Archives & Normals',
  'Catastrophes Monde': 'World Disasters',
  'Monde & Catastrophes': 'World & Disasters',
  'Salon Météo': 'Weather Chat',
  'Communauté & Signalements': 'Community & Reports',
  'Quiz & Compétition': 'Quiz & Competition',
  'Quiz & Défis Météo': 'Weather Quiz & Challenges',
  'Arène Compétitive': 'Competitive Arena',
  "Retour à l'Arène Compétitive": 'Back to Competitive Arena',
  'Retour au Direct': 'Back to Live Weather',
  'Observatoire France': 'France Observatory',
  'Cartes & Modèles': 'Maps & Models',
  'Agro-Météo': 'Agro-Weather',
  'Aviation': 'Aviation',
  'Mode Sombre': 'Dark Mode',
  'Mode Clair': 'Light Mode',
  'Raccourcis Directs': 'Quick Shortcuts',
  'Alertes & Notifications': 'Alerts & Notifications',
  'Notifications Phone': 'Phone Notifications',
  'Atmosphère & Thème': 'Atmosphere & Theme',
  'Atmosphère & Saisons': 'Atmosphere & Seasons',
  'Recherche Universelle': 'Universal Search',
  '34 965 communes & Monde': '34,965 Municipalities & World',
  '⚖️ Comparateur Multi-Villes': '⚖️ Multi-City Comparator',
  '🔍 Recherche 34 965 communes': '🔍 Search 34,965 municipalities',
  'Changer de page météo': 'Switch weather page',
  'Menu rapide': 'Quick Menu',
  "Tous les raccourcis de l'application": 'All application shortcuts',
  'Alertes & signalement': 'Alerts & Reporting',
  'Centre de notifications météo': 'Weather notification center',
  'Signaler / Corriger météo': 'Report / Correct Weather',
  'Signaler une observation météo incorrecte': 'Report an inaccurate local observation',
  'Affichage': 'Display',
  'Confort Senior Activé': 'Senior Comfort Enabled',
  'Mode Confort': 'Comfort Mode',
  "Améliorer la lisibilité de l'interface": 'Enhance interface readability',
  'Mode Blanc (Design Clair)': 'Light Mode (Bright Design)',
  'Mode Noir (Design Sombre)': 'Dark Mode (Night Design)',
  'Choix des pages & blocs': 'Pages & Blocks Customizer',
  'Personnaliser': 'Customize',
  'Choisir les pages et les blocs à afficher': 'Choose which pages and blocks to display',
  "Afficher l'application en plein écran": 'Display application in full screen',
  'Outils': 'Tools',
  'Comparateur': 'Comparator',
  'Comparer plusieurs communes ou sommets': 'Compare multiple towns or summits',
  'Dossier': 'Weather Dossier',
  'Exporter ou imprimer le dossier météo': 'Export or print the weather report',
  'Application': 'Application',
  'Actualisation météo': 'Weather Refresh',

  // Numbered Navigation Tabs
  'Toutes les prévisions (16)': 'All Forecasts (16)',
  '⚡ Direct, Nuages, Alertes, Neige & Gel (6)': '⚡ Live, Clouds, Alerts, Snow & Frost (6)',
  '⏱️ 0 à 14 Jours (3)': '⏱️ 0 to 14 Days (3)',
  '📅 30 Jours, 8 Mois & Évolution 2000 (3)': '📅 30 Days, 8 Months & Climate Since 2000 (3)',
  '🗺️ Radar, Carte, Évasion & Monde (4)': '🗺️ Radar, Maps, Outdoors & World (4)',
  '1. Temps Réel & Observatoire Direct': '1. Real-Time & Live Observatory',
  '1. ⚡ Temps Réel & Observatoire Direct': '1. ⚡ Real-Time & Live Observatory',
  '2. Nuages 48h & Néphologie': '2. 48h Clouds & Nephology',
  '2. ☁️ Observatoire Néphologique & Nuages 48h': '2. ☁️ Cloud Nephology Observatory & 48h Clouds',
  '3. Vigilances & Alertes Multi-Jours': '3. Multi-Day Warnings & Alerts',
  '3. ⚠️ Vigilances & Alertes Multi-Jours': '3. ⚠️ Multi-Day Warnings & Alerts',
  '4. Tendances & Scénarios 14 Jours': '4. 14-Day Trends & Scenarios',
  '4. 📊 Tendances & Scénarios 14 Jours': '4. 📊 14-Day Trends & Scenarios',
  '5. Radar Précipitations, Feux NASA & Vents': '5. Rain Radar, NASA Fires & Winds',
  '5. 📡 Radar Précipitations, Feux NASA & Vents': '5. 📡 Rain Radar, NASA Fires & Winds',
  '6. Tendances 8 Mois (Dép/Région/Pays)': '6. 8-Month Trends (Dept/Region/Country)',
  '6. 📈 Tendances 8 Mois (Dép / Région / Pays)': '6. 📈 8-Month Trends (Dept / Region / Country)',
  '7. Évolution depuis 2000 & 1min': '7. Climate Evolution Since 2000 & 1min',
  '7. 📈 Évolution depuis 2000 & Temps Réel (1 min)': '7. 📈 Climate Evolution Since 2000 & Live (1 min)',
  '8. Météo Sport & Trajet Itinéraire': '8. Sports & Road Trip Weather',
  '8. 🏃‍♂️ Météo Sportive & Calculateur Trajet': '8. 🏃‍♂️ Sports Weather & Route Calculator',
  '9. Monde & Catastrophes Naturelles': '9. World & Natural Disasters',
  '9. 🌍 Météo Monde, Tornades & Tsunamis': '9. 🌍 World Weather, Tornadoes & Tsunamis',
  '10. Archives & Historique Journalier': '10. Daily Weather Archives & History',
  '10. 📅 Archives Journalières & Historique Météo': '10. 📅 Daily Weather Archives & History',
  '11. Bulletins Prévisions (J+7 & 4 Semaines)': '11. Forecast Bulletins (7-Day & 4-Week)',
  '11. 🇫🇷 Bulletins Prévisions (J+7 & 4 Semaines)': '11. 🇫🇷 Forecast Bulletins (7-Day & 4-Week)',
  '12. Mode Compétitif & Classement': '12. Competitive Mode & Leaderboard',
  '12. 🏆 Mode Compétitif & Classement': '12. 🏆 Competitive Mode & Leaderboard',
  '13. Groupe de Discussion & Salon Météo': '13. Community Discussion & Weather Chat',
  '13. 💬 Groupe de Discussion & Salon Météo': '13. 💬 Community Discussion & Weather Chat',
  '14. 🏔️ Météo Montagne & Nivologie (BERA)': '14. 🏔️ Mountain & Snowpack Weather (BERA)',
  '15. 🏖️ Météo des Plages & Littoral (SHOM)': '15. 🏖️ Beaches & Coastal Weather (SHOM)',
  '16. 🔥 Vigi Sécheresse & Forêts (VigiEau)': '16. 🔥 Drought & Forest Fire Watch (VigiEau)',
  "17. 💧 Vigie Cours d'Eau & Crues (Vigicrues)": '17. 💧 River Levels & Flood Watch (Vigicrues)',

  // Page Section Sidebar Items
  'Radiographie météo & Station': 'Weather Radiography & Station',
  'Prévisions jour & semaine': 'Daily & Weekly Forecasts',
  'Indicateurs & Précision Météorologique': 'Meteorological Indicators & Precision',
  'Précipitations & Radar Direct': 'Precipitation & Live Radar',
  'Observatoire de référence (Expert)': 'Reference Observatory (Expert)',
  'Conditions météorologiques approfondies': 'In-Depth Weather Conditions',
  'Accès autres prévisions': 'More Forecasts & Tools',
  'Observatoire des nuages 48h': '48h Cloud Observatory',
  'Vigilances & alertes': 'Warnings & Alerts',
  'Tendances 14 jours': '14-Day Trends',
  'Radar & précipitations': 'Radar & Precipitation',
  'Tendances 8 mois': '8-Month Trends',
  'Évolution climatique': 'Climate Evolution',
  'Météo sport & route': 'Sports & Road Weather',
  'Catastrophes mondiales': 'Global Disasters',
  'Archives journalières': 'Daily Archives',
  'Archives Journalières Météo': 'Daily Weather Archives',
  'Bulletins météo': 'Weather Bulletins',
  'Profil, Points & Flammes': 'Profile, Points & Streaks',
  'Géolocalisation Physique Lieux': 'Physical Location Check-In',
  'Trophées Météo Débloqués': 'Unlocked Weather Trophies',
  'Classement Général Chasseurs': 'Global Storm Chaser Leaderboard',
  'Observatoire Citoyen & Salon': 'Citizen Observatory & Chat',
  'Salons Thématiques': 'Thematic Channels',
  'Fil de Discussion en Direct': 'Live Discussion Feed',
  'Poster une Observation': 'Post an Observation',
  'Météo Montagne & Nivologie (BERA)': 'Mountain Weather & Snowpack (BERA)',
  'Météo des Plages & Littoral (SHOM)': 'Beaches & Coastal Weather (SHOM)',
  'Vigi Sécheresse & Incendie (VigiEau / Météo des Forêts)': 'Drought & Wildfire Watch (VigiEau / Forest Weather)',
  "Vigie Cours d'Eau & Vigicrues": 'River Levels & Flood Watch',
  'Stations & Sommets de France': 'Stations & Summits of France',

  // Common Buttons & Actions
  'OUI': 'YES',
  'NON': 'NO',
  'Oui': 'Yes',
  'Non': 'No',
  'Valider': 'Confirm',
  'Annuler': 'Cancel',
  'Supprimer': 'Delete',
  'Modifier': 'Edit',
  'Enregistrer': 'Save',
  ' Sauvegarder': 'Save',
  ' Sauvegarder ': 'Save ',
  'Appliquer': 'Apply',
  'Réinitialiser': 'Reset',
  'Réinitialiser en Temps Réel': 'Reset to Real-Time',
  'Exporter': 'Export',
  'Imprimer': 'Print',
  'Partager': 'Share',
  'Copier': 'Copy',
  'Copié !': 'Copied!',
  'Envoyer': 'Send',
  'Publier': 'Publish',
  'Signaler': 'Report',
  'Comparer': 'Compare',
  'Ajouter': 'Add',
  'Retirer': 'Remove',
  'Tout afficher': 'Show all',
  'Tout masquer': 'Hide all',
  'Voir plus': 'See more',
  'Voir moins': 'See less',
  'Détails': 'Details',
  'Masquer': 'Hide',
  'Afficher': 'Show',
  'Ouvrir': 'Open',
  'Ouvrir Radar & Pluie': 'Open Rain Radar',
  'Suivant': 'Next',
  'Précédent': 'Previous',
  'Retour': 'Back',
  'Continuer': 'Continue',
  'Terminer': 'Finish',
  ' Passer': 'Skip',
  'Jouer': 'Play',
  'Rejouer': 'Play again',
  'Lancer': 'Launch',
  'Calculer': 'Calculate',
  ' Filtrer': 'Filter',
  'Tous': 'All',
  'Toutes': 'All',
  'Aucun': 'None',
  'Aucune': 'None',
  'En attente': 'Pending',
  "Envie d'une pause cinéma ?": 'Looking for a movie break?',
  'Partenaire': 'Partner',
  'Visiter Cin-Scope': 'Visit Cin-Scope',

  // Days & Time
  "Aujourd'hui": 'Today',
  'Demain': 'Tomorrow',
  'Hier': 'Yesterday',
  'Maintenant': 'Now',
  'En ce moment': 'Right now',
  'Matin': 'Morning',
  'Midi': 'Noon',
  'Après-midi': 'Afternoon',
  'Soir': 'Evening',
  'Soirée': 'Evening',
  'Nuit': 'Night',
  'Lundi': 'Monday',
  'Mardi': 'Tuesday',
  'Mercredi': 'Wednesday',
  'Jeudi': 'Thursday',
  'Vendredi': 'Friday',
  'Samedi': 'Saturday',
  'Dimanche': 'Sunday',
  'Janvier': 'January',
  'Février': 'February',
  'Mars': 'March',
  'Avril': 'April',
  'Mai': 'May',
  'Juin': 'June',
  'Juillet': 'July',
  'Août': 'August',
  'Septembre': 'September',
  'Octobre': 'October',
  'Novembre': 'November',
  'Décembre': 'December',
  'Printemps': 'Spring',
  'Été': 'Summer',
  'Automne': 'Autumn',
  'Hiver': 'Winter',
  'Lever': 'Sunrise',
  'Midi Solaire': 'Solar Noon',
  'Coucher': 'Sunset',
  'Durée du Jour': 'Daylight Duration',
};

/**
 * STAGE 2: Multi-Word Meteorological, Technical & UI Expressions
 * (Sorted longest-first at initialization so specific multi-word phrases match before shorter sub-phrases)
 */
const RAW_PHRASE_PAIRS: Array<[string, string]> = [
  // Sentences & Banner Phrases
  ['Prévisions météo en France et suivi en temps réel', 'Live Weather Forecasts and Real-Time Tracking in France'],
  ['Couverture nuageuse, sondage vertical, classification des nuages et nébulosité', 'Cloud Cover, Vertical Sounding, Cloud Classification and Nebulosity'],
  ['Observatoires & Cartographies Instant Météo (Indexation Officielle) :', 'Instant Météo Observatories & Maps (Official Directory):'],
  ['Prévisions météorologiques de référence, temps réel, 14 jours, 8 mois par département & Vigilances Météo-France.', 'Reference weather forecasts, real-time observations, 14-day & 8-month trends and severe weather warnings in France.'],
  ['Versions linguistiques disponibles :', 'Available language versions:'],
  ['Accès direct aux rubriques :', 'Direct access to sections:'],
  ['Rubriques météo :', 'Weather sections:'],
  ['Recherche avancée (34 965 communes & Monde)', 'Advanced Search (34,965 municipalities & World)'],
  ['Recherche avancée (34 965 communes)', 'Advanced Search (34,965 municipalities)'],
  ['Stations Favorites & Repères', 'Favorite & Reference Stations'],
  ['Chargement des données météo et radar pour ', 'Loading weather and radar data for '],
  ['Dernière mise à jour :', 'Last updated:'],
  ['Prochaine actualisation dans', 'Next refresh in'],
  ['Ouvrir les vigilances 15 jours', 'Open 15-day warnings'],
  ['Aucun phénomène dangereux prévu', 'No hazardous weather expected'],
  ['Aucune alerte météo en cours', 'No active weather alerts'],
  ['Aucun signalement dans cette vue.', 'No reports in this view.'],
  ['Données Publiques de Référence', 'Public Reference Data'],
  ['Observatoire Physique de Précision', 'Precision Physical Observatory'],
  ['Normes OMM / Météo-France', 'WMO / Météo-France Standards'],
  ['Norme station Météo-France', 'Météo-France Station Standard'],
  ['Formule OMM / NOAA', 'WMO / NOAA Formula'],
  ['Rétablir données officielles', 'Restore official data'],

  // Weather Conditions & Sky Descriptions
  ['Ciel totalement dégagé', 'Completely clear sky'],
  ['Ciel parfaitement dégagé', 'Perfectly clear sky'],
  ['Ciel dégagé', 'Clear sky'],
  ['Plein soleil', 'Full sunshine'],
  ['Grand soleil', 'Bright sunshine'],
  ['Peu nuageux', 'Mostly clear'],
  ['Ciel voilé', 'High thin clouds'],
  ['Voile nuageux', 'Cloud veil'],
  ['Belles éclaircies', 'Sunny spells'],
  ['Éclaircies', 'Sunny intervals'],
  ['Partiellement nuageux', 'Partly cloudy'],
  ['Ciel partagé', 'Partly cloudy sky'],
  ['Nuageux', 'Cloudy'],
  ['Très nuageux', 'Mostly cloudy'],
  ['Ciel couvert', 'Overcast sky'],
  ['Couvert', 'Overcast'],
  ['Grisaille matinale', 'Morning overcast'],
  ['Mer de nuages', 'Sea of clouds'],
  ['Brouillard givrant', 'Freezing fog'],
  ['Brouillard dense', 'Dense fog'],
  ['Brouillard matinal', 'Morning fog'],
  ['Brouillard', 'Fog'],
  ['Brume', 'Mist'],
  ['Bruine faible', 'Light drizzle'],
  ['Bruine modérée', 'Moderate drizzle'],
  ['Bruine dense', 'Dense drizzle'],
  ['Bruine verglaçante', 'Freezing drizzle'],
  ['Bruine', 'Drizzle'],
  ['Pluie verglaçante', 'Freezing rain'],
  ['Pluie faible', 'Light rain'],
  ['Pluie modérée', 'Moderate rain'],
  ['Pluie forte', 'Heavy rain'],
  ['Pluies éparses', 'Scattered rain'],
  ['Pluie continue', 'Continuous rain'],
  ['Averses de pluie', 'Rain showers'],
  ['Averses faibles', 'Light showers'],
  ['Averses modérées', 'Moderate showers'],
  ['Averses fortes', 'Heavy showers'],
  ['Averses orageuses', 'Thundershowers'],
  ['Averses de neige', 'Snow showers'],
  ['Averses de grêle', 'Hail showers'],
  ['Averses', 'Showers'],
  ['Chutes de neige', 'Snowfall'],
  ['Neige faible', 'Light snow'],
  ['Neige modérée', 'Moderate snow'],
  ['Neige forte', 'Heavy snow'],
  ['Neige abondante', 'Heavy snowfall'],
  ['Neige fraîche', 'Fresh snow'],
  ['Neige fondue', 'Sleet'],
  ['Grésil', 'Ice pellets'],
  ['Grêle', 'Hail'],
  ['Orage faible à modéré', 'Light to moderate thunderstorm'],
  ['Orage violent', 'Severe thunderstorm'],
  ['Orage avec grêle', 'Thunderstorm with hail'],
  ['Orages violents', 'Severe thunderstorms'],
  ['Orages', 'Thunderstorms'],
  ['Orage', 'Thunderstorm'],
  ['Risque d’orage', 'Thunderstorm risk'],
  ["Risque d'orage", 'Thunderstorm risk'],
  ['Activité électrique', 'Lightning activity'],
  ['Foudre', 'Lightning'],
  ['Tempête', 'Storm'],
  ['Violentes rafales', 'Violent wind gusts'],
  ['Fortes rafales', 'Strong wind gusts'],
  ['Vent fort', 'Strong wind'],
  ['Vent violent', 'Violent wind'],
  ['Vent faible', 'Light wind'],
  ['Vent modéré', 'Moderate wind'],
  ['Gelée blanche', 'Hoarfrost'],
  ['Gelées matinales', 'Morning frost'],
  ['Grand froid', 'Extreme cold'],
  ['Vague de froid', 'Cold wave'],
  ['Forte chaleur', 'Strong heat'],
  ['Fortes chaleurs', 'Hot weather'],
  ['Très fortes chaleurs', 'Intense heat'],
  ['Vague de chaleur', 'Heatwave'],
  ['Canicule', 'Heatwave'],

  // Core Meteorological Metrics & Cards
  ['Température & Ressenti', 'Temperature & Feels Like'],
  ['Température sous abri', 'Sheltered Air Temperature'],
  ['Température réelle', 'Actual Temperature'],
  ['Température ressentie', 'Feels-Like Temperature'],
  ['Température minimale', 'Minimum Temperature'],
  ['Température maximale', 'Maximum Temperature'],
  ['Température moyenne', 'Average Temperature'],
  ['Températures minimales et maximales', 'Minimum and Maximum Temperatures'],
  ['Température de l’eau', 'Water Temperature'],
  ["Température de l'eau", 'Water Temperature'],
  ['Température de la mer', 'Sea Temperature'],
  ['Température de surface', 'Surface Temperature'],
  ['Température du Bulbe Humide', 'Wet-Bulb Temperature'],
  ['Refroidissement Éolien (Windchill)', 'Wind Chill'],
  ['Refroidissement éolien', 'Wind chill'],
  ['Indice Humidex', 'Humidex Index'],
  ['Confort Thermique', 'Thermal Comfort'],
  ['Point de Rosée (Td)', 'Dew Point (Td)'],
  ['Point de Rosée', 'Dew Point'],
  ['Point de rosée', 'Dew point'],
  ['T° Air / Point Rosée', 'Air Temp / Dew Point'],
  ['Seuil de condensation et brouillard', 'Condensation and fog threshold'],
  ['Pression de Vapeur Saturante', 'Saturation Vapor Pressure'],
  ['Humidité Relative', 'Relative Humidity'],
  ['Humidité relative', 'Relative humidity'],
  ['Humidité Absolue', 'Absolute Humidity'],
  ['Humidité', 'Humidity'],
  ['Hygrométrie', 'Hygrometry'],
  ['Pression Barométrique', 'Barometric Pressure'],
  ['Pression atmosphérique', 'Atmospheric pressure'],
  ['Pression Mer QNH', 'Sea-Level Pressure (QNH)'],
  ['Pression Station QFE', 'Station Pressure (QFE)'],
  ['Pression QFE (Locale)', 'Local Pressure (QFE)'],
  ['Pression QFE', 'Station Pressure (QFE)'],
  ['Niveau Mer', 'Sea Level'],
  ['Tendance Barométrique 3h', '3h Barometric Trend'],
  ['Pression', 'Pressure'],
  ['Vent & Rafales', 'Wind & Gusts'],
  ['Vitesse Moyenne à 10m', '10m Mean Wind Speed'],
  ['Vitesse du vent', 'Wind speed'],
  ['Direction du vent', 'Wind direction'],
  ['Orientation vent :', 'Wind direction:'],
  ['Vent moyen', 'Mean wind'],
  ['Rafales Maximales', 'Peak Wind Gusts'],
  ['Rafales de vent', 'Wind gusts'],
  ['Rafales', 'Wind gusts'],
  ['Échelle de Beaufort', 'Beaufort Scale'],
  ['Flux Solaire & UV', 'Solar Flux & UV'],
  ['Rayonnement Solaire Global', 'Global Solar Radiation'],
  ['Rayonnement solaire', 'Solar radiation'],
  ["Insolation Cumulée Aujourd'hui", 'Cumulative Sunshine Today'],
  ['Ensoleillement', 'Sunshine'],
  ['Indice UV Corrigé', 'Altitude-Corrected UV Index'],
  ['UV Corrigé Altitude', 'Altitude-Corrected UV'],
  ['Indice UV', 'UV Index'],
  ["Qualité de l'Air (AQI)", 'Air Quality (AQI)'],
  ["Qualité de l'air", 'Air quality'],
  ['Qualité de l’air', 'Air quality'],
  ['Visibilité Horizontale', 'Horizontal Visibility'],
  ['Visibilité', 'Visibility'],

  // Clouds, Vertical Sounding, Icing & Aviation
  ['Sondage vertical', 'Vertical sounding'],
  ['Classification des nuages', 'Cloud classification'],
  ['Atlas mondial des nuages OMM', 'WMO International Cloud Atlas'],
  ['Classification morphologique des genres nuageux', 'Morphological classification of cloud genera'],
  ['Couverture nuageuse', 'Cloud cover'],
  ['Couverture Totale', 'Total Cloud Cover'],
  ['Nébulosité globale', 'Total nebulosity'],
  ['Nébulosité', 'Nebulosity'],
  ['Plafond & Base LCL', 'Cloud Ceiling & LCL Base'],
  ['Plafond / Base LCL', 'Ceiling / LCL Base'],
  ['Plafond des nuages', 'Cloud ceiling'],
  ['Plafond nuageux', 'Cloud ceiling'],
  ['Base des Nuages', 'Cloud Base'],
  ['Base des nuages', 'Cloud base'],
  ['Hauteur du plafond', 'Ceiling height'],
  ['Sommet des nuages', 'Cloud top'],
  ['Épaisseur optique', 'Optical thickness'],
  ['Atténuation solaire', 'Solar attenuation'],
  ['Nuages Bas (0 - 2 000 m)', 'Low Clouds (0 - 2,000 m)'],
  ['Nuages Moyens (2 000 - 6 000 m)', 'Mid-Level Clouds (2,000 - 6,000 m)'],
  ['Nuages Hauts (> 6 000 m)', 'High Clouds (> 6,000 m)'],
  ['Nuages Bas', 'Low Clouds'],
  ['Nuages bas', 'Low clouds'],
  ['Nuages Moyens', 'Mid Clouds'],
  ['Nuages moyens', 'Mid clouds'],
  ['Nuages Hauts', 'High Clouds'],
  ['Nuages hauts', 'High clouds'],
  ['Nuages élevés', 'High clouds'],
  ['Étage bas', 'Low deck'],
  ['Étage moyen', 'Mid deck'],
  ['Étage élevé', 'High deck'],
  ['Étage supérieur', 'Upper deck'],
  ['Risque Givrage Cellule / Moteur', 'Airframe / Engine Icing Risk'],
  ['Risque de givrage', 'Icing risk'],
  ['Givrage Cellule', 'Airframe Icing'],
  ['Givrage', 'Icing'],
  ['Indice de Vol Drone / UAV', 'Drone / UAV Flight Index'],
  ['Statut Réglementaire :', 'Regulatory Status:'],
  ['METAR Temps Réel Officiel', 'Official Live METAR'],
  ['Vent Aérologique', 'Upper-Air Wind'],
  ['Altimètre QNH', 'QNH Altimeter'],
  ['Calculateur de Composantes de Piste', 'Runway Wind Component Calculator'],
  ['Axe de piste', 'Runway heading'],
  ['Altitude-Densité (DA)', 'Density Altitude (DA)'],
  ['Altitude-Densité', 'Density Altitude'],
  ['Altitude-Pression (PA) :', 'Pressure Altitude (PA):'],
  ['Élévation Terrain', 'Field Elevation'],
  ["Air ressenti par l'avion", 'Effective aircraft air density'],
  ['Écart ISA :', 'ISA Deviation:'],
  ['Niveau de Vol', 'Flight Level'],

  // Forecasts, Ensembles & Climate
  ['Prévisions heure par heure', 'Hourly Forecast'],
  ['Heure par heure', 'Hour by hour'],
  ['Prévisions 7 jours', '7-Day Forecast'],
  ['Prévisions 14 jours', '14-Day Forecast'],
  ['Prévisions 15 jours', '15-Day Forecast'],
  ['Prévisions 30 jours', '30-Day Forecast'],
  ['Tendances Saisonnières', 'Seasonal Trends'],
  ['Tendances saisonnières', 'Seasonal trends'],
  ['Anomalie thermique', 'Thermal anomaly'],
  ['Anomalie de température', 'Temperature anomaly'],
  ['Écart à la normale', 'Departure from normal'],
  ['au-dessus de la normale', 'above normal'],
  ['en-dessous de la normale', 'below normal'],
  ['Normale 1991-2020', '1991-2020 Normal'],
  ['Normales climatiques', 'Climate normals'],
  ['Normale de saison', 'Seasonal normal'],
  ['Indice de confiance', 'Confidence index'],
  ['Indice de fiabilité', 'Reliability index'],
  ['Probabilité de pluie', 'Rain probability'],
  ['Risque de pluie', 'Rain risk'],
  ['Cumul de pluie', 'Rainfall total'],
  ['Cumul 24 heures', '24-Hour Total'],
  ['Pluie mesurée', 'Measured Rainfall'],
  ['Précipitations Annuelles', 'Annual Precipitation'],
  ['Cumul moyen annuel', 'Mean annual total'],
  ['Moyenne Annuelle', 'Annual Average'],
  ['Jours de Forte Chaleur', 'Hot Days (>25°C)'],
  ['Jours de Gelée', 'Frost Days (≤0°C)'],
  ['Relevés Historiques', 'Historical Records'],
  ['Climat tempéré historique', 'Historical temperate climate'],
  ['Normale trentenaire WMO', 'WMO 30-year climate normal'],
  ['Année record', 'Record year'],
  ['Tendance actuelle', 'Current trend'],
  ['Persistance des anomalies chaudes', 'Persistence of warm anomalies'],
  ['Projections GIEC / DRIAS', 'IPCC / DRIAS Climate Projections'],
  ['Scénario Vert (SSP1-2.6)', 'Green Scenario (SSP1-2.6)'],
  ['Scénario Médian (SSP2-4.5)', 'Median Scenario (SSP2-4.5)'],
  ['Scénario Haut (SSP5-8.5)', 'High Scenario (SSP5-8.5)'],
  ['DJU Chauffage (18°C)', 'Heating Degree Days (18°C)'],
  ['Besoin énergétique de chauffage', 'Heating energy demand'],
  ['DJU Climatisation', 'Cooling Degree Days'],
  ['Besoin de rafraîchissement', 'Cooling energy demand'],

  // Mountain, Snow & Altitude
  ['Isotherme 0°C', '0°C Isotherm'],
  ['Isotherme 0 °C', '0 °C Isotherm'],
  ['Limite Pluie-Neige', 'Rain-Snow Limit'],
  ['Limite pluie-neige', 'Rain-snow limit'],
  ['Risque d’avalanche', 'Avalanche risk'],
  ["Risque d'avalanche", 'Avalanche risk'],
  ['Manteau neigeux', 'Snowpack'],
  ['Hauteur de neige', 'Snow depth'],
  ['Enneigement', 'Snow cover'],
  ['Inversion Thermique de Vallon', 'Valley Thermal Inversion'],
  ['Inversion thermique', 'Thermal inversion'],
  ['Fond de vallée / Versant :', 'Valley floor / Slope:'],
  ['Risque de gel en cuvette :', 'Frost hollow risk:'],
  ['Gradient Adiabatique Réel', 'Actual Adiabatic Lapse Rate'],
  ['Gradient sec standard :', 'Standard dry lapse rate:'],
  ['Gradient humide saturé :', 'Saturated moist lapse rate:'],
  ['Effet de Foehn / Relief', 'Foehn / Orographic Effect'],
  ['Surcroît thermique sous le vent :', 'Leeward warming:'],
  ['Étage & Altitude', 'Elevation Band & Altitude'],
  ['Phase Précipitations', 'Precipitation Phase'],
  ['Alpes du Nord', 'Northern Alps'],
  ['Alpes du Sud', 'Southern Alps'],
  ['Pyrénées', 'Pyrenees'],
  ['Massif Central', 'Massif Central'],
  ['Vosges', 'Vosges'],
  ['Jura', 'Jura'],
  ['Corse', 'Corsica'],

  // Beaches, Marine & Tides
  ['Pleine mer', 'High tide'],
  ['Basse mer', 'Low tide'],
  ['Marée haute', 'High tide'],
  ['Marée basse', 'Low tide'],
  ['Coefficient de marée', 'Tide coefficient'],
  ['Horaires des marées', 'Tide times'],
  ['Hauteur des vagues', 'Wave height'],
  ['Période de la houle', 'Swell period'],
  ['Houle', 'Swell'],
  ['Baignade', 'Swimming'],
  ['Courant de baïne', 'Rip current (baïne)'],

  // Agro-Weather, Hydrology, Drought & Wildfires
  ['Bilan Hydrique & ET0', 'Water Balance & ET0'],
  ['Bilan hydrique', 'Water balance'],
  ['Évapotranspiration (ETP)', 'Evapotranspiration (ETP)'],
  ['Évapotranspiration (ET0)', 'Evapotranspiration (ET0)'],
  ['ET0 du jour', 'Daily ET0'],
  ['Demande évaporative', 'Evaporative demand'],
  ['Demande en eau des sols et cultures', 'Soil and crop water demand'],
  ['Réserve Utile du Sol (RU) :', 'Available Soil Water Capacity:'],
  ["Recommandation d'irrigation :", 'Irrigation recommendation:'],
  ['Humidité des sols', 'Soil moisture'],
  ['Nappes phréatiques', 'Groundwater aquifers'],
  ['Feux de forêt', 'Forest fires'],
  ['Risque incendie', 'Wildfire risk'],
  ['Danger incendie', 'Fire danger'],
  ['Culture cible :', 'Target crop:'],
  ['Vent & Dérive', 'Wind & Spray Drift'],
  ['Croûte / Battance', 'Surface Crusting / Capping'],
  ['Céréales & Colza', 'Cereals & Rapeseed'],
  ['Maïs & Betteraves', 'Corn & Sugar Beet'],
  ['Inertie racinaire', 'Root zone inertia'],
  ['Indicateur de semis :', 'Sowing indicator:'],
  ['Tmin Sous Abri (1.5 m)', 'Sheltered Tmin (1.5 m)'],
  ['Tmin Sous Herbe (Sol +10 cm)', 'Grass Tmin (Ground +10 cm)'],
  ['Perte radiative nocturne', 'Nocturnal radiative heat loss'],
  ['Débourrement', 'Budburst'],
  ['Boutons floraux', 'Flower buds'],
  ['Pleine floraison', 'Full bloom'],
  ['Degrés-Jours de Croissance (GDD)', 'Growing Degree Days (GDD)'],
  ['Base 0°C (Céréales / Blé) :', 'Base 0°C (Cereals / Wheat):'],
  ['Base 6°C (Prairies / Colza) :', 'Base 6°C (Grasslands / Rapeseed):'],
  ['Base 10°C (Maïs / Vigne) :', 'Base 10°C (Corn / Vineyard):'],
  ['Humectation & Pression Maladies', 'Leaf Wetness & Disease Pressure'],
  ['Humectation foliaire :', 'Leaf wetness:'],
  ['Risque Mildiou :', 'Downy Mildew Risk:'],
  ['Risque Oïdium / Rouille :', 'Powdery Mildew / Rust Risk:'],
  ['Praticabilité engins lourds :', 'Heavy machinery trafficability:'],
  ['Risque de gelée :', 'Frost risk:'],
  ['Hauteur d’eau', 'Water height'],
  ["Hauteur d'eau", 'Water height'],
  ['Débit', 'Flow rate'],

  // Admin, Community & Competitive Quiz
  ['Valider le Code Secret', 'Verify Secret Code'],
  ['Déblocage instantané des trophées', 'Instant trophy unlock'],
  ["Publication d'alertes & flashs", 'Publish alerts & flash bulletins'],
  ['Modération & sanctions concours', 'Contest moderation & sanctions'],
  ['Mes Points', 'My Points'],
  ['Signalements', 'Reports'],
  ['Pouvoirs', 'Powers'],
  ['Compte Administrateur', 'Administrator Account'],
  ['Température forcée :', 'Forced temperature:'],
  ['Conditions :', 'Conditions:'],
  ['Validé par :', 'Validated by:'],
  ['Arbitrage des Signalements Citoyens', 'Citizen Report Moderation'],
  ['NON (Rejeter)', 'NO (Reject)'],
  ['Gestion des Comptes Joueurs', 'Player Account Management'],
  ['Joueur', 'Player'],
  ['Flammes', 'Streaks'],
  ['Lieux', 'Locations'],
  ['Action Admin', 'Admin Action'],
  ['Compte actif', 'Active account'],
  ['1 heure', '1 hour'],
  ['24 heures (1 jour)', '24 hours (1 day)'],
  ['7 jours (1 semaine)', '7 days (1 week)'],
  ['30 jours (1 mois)', '30 days (1 month)'],
  ['Bannissement Définitif', 'Permanent Ban'],
  ['Débannir', 'Unban'],
  ['Basculer le statut Administrateur', 'Toggle Administrator Status'],
  ['Supprimer ce compte joueur ?', 'Delete this player account?'],
  ['Action Administrateur irréversible', 'Irreversible administrator action'],
  ['Suppression en cours...', 'Deleting...'],
  ['Confirmer la suppression', 'Confirm deletion'],
  ['Disciplines & Créneaux', 'Sports & Time Slots'],
  ['Agrométéorologie de Précision • Terroirs & Parcelles', 'Precision Agrometeorology • Terroirs & Plots'],
  ['Conditions de Pulvérisation & Traitements', 'Spraying & Crop Treatment Conditions'],
  ['Réglementation vent < 19 km/h et hygrométrie optimale', 'Wind regulation < 19 km/h and optimal humidity'],
  ["Conditions d'implantation, germination et levée des semis", 'Planting, germination and seedling emergence conditions'],
  ['Paliers de Vulnérabilité des Bourgeons :', 'Bud Frost Vulnerability Thresholds:'],
  ['Réchauffement mesuré (1950 → 2026) :', 'Measured warming (1950 → 2026):'],
  ['Mode Libre / Découverte Personnalisée', 'Free Mode / Custom Discovery'],
  ['Plein Jour & Zénith', 'Midday & Solar Zenith'],
  ['Crépuscule & Coucher', 'Twilight & Sunset'],
  ['Nuit & Voie Lactée', 'Night & Milky Way'],
  ['Météorologie Aéronautique Certifiée • OACI / WMO', 'Certified Aviation Meteorology • ICAO / WMO'],
  ["Format d'observation internationale pour pilotes et contrôle aérien", 'International observation format for pilots and air traffic control'],
  ['Vent effectif de face, vent arrière et vent de travers', 'Effective headwind, tailwind and crosswind components'],
  ['Impact direct sur la poussée et la portance', 'Direct impact on aircraft thrust and lift'],
  ['Air peu dense : allongement de la distance de décollage et montée réduite.', 'Low air density: longer takeoff roll and reduced climb rate.'],
  ['Performances standard de roulage et de montée.', 'Standard ground roll and climb performance.'],
  ['Temps Réel', 'Real-Time'],
  ['temps réel', 'real-time'],
  ['en temps réel', 'in real time'],
  ["Cours d'eau", 'Rivers'],
  ["cours d'eau", 'rivers'],
  ['Mise à jour', 'Update'],
  ['mise à jour', 'update'],
  ['Météo-France', 'Météo-France'],
  ['Météorage', 'Météorage'],
  ['MétéoSuisse', 'MeteoSwiss'],
];

const SORTED_PHRASE_REGEXES: Array<[RegExp, string]> = [...RAW_PHRASE_PAIRS]
  .sort((a, b) => b[0].length - a[0].length)
  .map(([fr, en]) => {
    const escaped = fr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const startsWithLetter = /^[a-zA-ZÀ-ÿœŒæÆ]/.test(fr);
    const endsWithLetter = /[a-zA-ZÀ-ÿœŒæÆ]$/.test(fr);
    const prefix = startsWithLetter ? '(?<![a-zA-ZÀ-ÿœŒæÆ])' : '';
    const suffix = endsWithLetter ? '(?![a-zA-ZÀ-ÿœŒæÆ])' : '';
    return [new RegExp(`${prefix}${escaped}${suffix}`, 'gi'), en];
  });

/**
 * STAGE 3: Comprehensive French-to-English Word & Vocabulary Dictionary
 * (Used on remaining French words in dynamic sentences, labels, cards, and charts)
 */
const FR_TO_EN_WORD_MAP: Record<string, string> = {
  // Weather & Atmosphere
  météo: 'weather',
  meteo: 'weather',
  météorologique: 'meteorological',
  météorologiques: 'meteorological',
  météorologie: 'meteorology',
  agrométéorologie: 'agrometeorology',
  altimétéo: 'high-altitude weather',
  climat: 'climate',
  climatique: 'climate',
  climatiques: 'climate',
  climatologique: 'climatological',
  climatologiques: 'climatological',
  atmosphère: 'atmosphere',
  atmosphérique: 'atmospheric',
  atmosphériques: 'atmospheric',
  stratosphérique: 'stratospheric',
  troposphérique: 'tropospheric',
  aérologie: 'aerology',
  aérologique: 'upper-air',
  aéronautique: 'aeronautical',
  synoptique: 'synoptic',
  synoptiques: 'synoptic',
  prévision: 'forecast',
  prévisions: 'forecasts',
  prévisionniste: 'forecaster',
  prévisionnistes: 'forecasters',
  prévisible: 'predictable',
  prévu: 'expected',
  prévue: 'expected',
  prévus: 'expected',
  prévues: 'expected',
  observation: 'observation',
  observations: 'observations',
  observatoire: 'observatory',
  observatoires: 'observatories',
  observateur: 'observer',
  observateurs: 'observers',
  observé: 'observed',
  observée: 'observed',
  observés: 'observed',
  observées: 'observed',
  relevé: 'reading',
  relevés: 'readings',
  mesuré: 'measured',
  mesurée: 'measured',
  mesurés: 'measured',
  mesurées: 'measured',
  estimé: 'estimated',
  estimée: 'estimated',
  estimés: 'estimated',
  estimées: 'estimated',
  calculé: 'calculated',
  calculée: 'calculated',
  calculés: 'calculated',
  calculées: 'calculated',
  constaté: 'recorded',
  constatée: 'recorded',
  enregistré: 'recorded',
  enregistrée: 'recorded',
  enregistrés: 'recorded',
  enregistrées: 'recorded',
  détecté: 'detected',
  détectée: 'detected',
  détectés: 'detected',
  détectées: 'detected',
  détection: 'detection',
  détecteur: 'detector',
  télédétection: 'remote sensing',
  télémétrie: 'telemetry',
  télémesure: 'telemetry',
  bulletin: 'bulletin',
  bulletins: 'bulletins',
  tendance: 'trend',
  tendances: 'trends',
  évolution: 'evolution',
  évolutions: 'evolutions',
  évoluant: 'evolving',
  régime: 'regime',
  régimes: 'regimes',
  scénario: 'scenario',
  scénarios: 'scenarios',
  modèle: 'model',
  modèles: 'models',
  modélisation: 'modeling',
  modélisé: 'modeled',
  simulation: 'simulation',
  simulations: 'simulations',
  déterministe: 'deterministic',
  ensembliste: 'ensemble',
  anomalie: 'anomaly',
  anomalies: 'anomalies',
  écart: 'departure',
  écarts: 'departures',
  excédent: 'surplus',
  déficit: 'deficit',
  normale: 'normal',
  normales: 'normals',
  normalisé: 'normalized',
  record: 'record',
  records: 'records',
  archive: 'archive',
  archives: 'archives',
  archivée: 'archived',
  historique: 'historical',
  historiques: 'historical',
  bilan: 'summary',
  bilans: 'summaries',
  synthèse: 'summary',
  synthétique: 'synthetic',
  diagnostic: 'diagnostic',
  analyse: 'analysis',
  évaluation: 'assessment',
  indice: 'index',
  indices: 'indices',
  indicateur: 'indicator',
  indicateurs: 'indicators',
  paramètre: 'parameter',
  paramètres: 'parameters',
  métriques: 'metrics',
  vigilance: 'warning',
  vigilances: 'warnings',
  alerte: 'alert',
  alertes: 'alerts',
  risque: 'risk',
  risques: 'risks',
  danger: 'danger',
  dangers: 'dangers',
  menace: 'threat',
  phénomène: 'phenomenon',
  phénomènes: 'phenomena',
  événement: 'event',
  événements: 'events',
  épisode: 'episode',
  épisodes: 'episodes',
  aléa: 'hazard',
  aléas: 'hazards',
  sévérité: 'severity',
  vulnérabilité: 'vulnerability',
  vulnérables: 'vulnerable',

  // Temperature, Wind, Rain, Clouds, Snow
  température: 'temperature',
  températures: 'temperatures',
  thermomètre: 'thermometer',
  thermique: 'thermal',
  thermiques: 'thermal',
  thermorégulation: 'thermoregulation',
  ressenti: 'feels-like',
  ressentie: 'feels-like',
  chaleur: 'heat',
  chaud: 'warm',
  chaude: 'warm',
  chauds: 'warm',
  chaudes: 'warm',
  réchauffement: 'warming',
  réchauffé: 'warmed',
  canicule: 'heatwave',
  caniculaire: 'heatwave',
  dôme: 'dome',
  dômes: 'domes',
  froid: 'cold',
  froide: 'cold',
  froids: 'cold',
  froides: 'cold',
  fraîcheur: 'coolness',
  frais: 'cool',
  fraîche: 'cool',
  rafraîchissement: 'cooling',
  rafraîchissante: 'refreshing',
  doux: 'mild',
  douce: 'mild',
  douceur: 'mildness',
  tempéré: 'temperate',
  tempérée: 'temperate',
  gel: 'frost',
  gelé: 'frozen',
  gelée: 'frost',
  gelées: 'frosts',
  dégel: 'thaw',
  givrage: 'icing',
  givré: 'frosted',
  givrés: 'frosted',
  givrant: 'freezing',
  givrante: 'freezing',
  verglas: 'black ice',
  verglaçant: 'freezing',
  verglaçante: 'freezing',
  verglaçantes: 'freezing',
  surfusionnées: 'supercooled',
  isotherme: 'isotherm',
  inversion: 'inversion',
  inversions: 'inversions',
  pluie: 'rain',
  pluies: 'rains',
  pluvieux: 'rainy',
  pluvieuse: 'rainy',
  pluviométrie: 'rainfall',
  pluviométrique: 'rainfall',
  pluviométriques: 'rainfall',
  précipitation: 'precipitation',
  précipitations: 'precipitation',
  précipitant: 'precipitating',
  précipitable: 'precipitable',
  hydrométéores: 'hydrometeors',
  averse: 'shower',
  averses: 'showers',
  giboulées: 'wintry showers',
  bruine: 'drizzle',
  ondée: 'shower',
  ondées: 'showers',
  abat: 'downpour',
  cumul: 'total',
  cumuls: 'totals',
  cumulé: 'cumulative',
  cumulée: 'cumulative',
  neige: 'snow',
  neiges: 'snow',
  neigeux: 'snowy',
  neigeuse: 'snowy',
  enneigement: 'snowpack',
  déneigement: 'snow clearance',
  flocon: 'snowflake',
  flocons: 'snowflakes',
  poudreuse: 'powder snow',
  avalanche: 'avalanche',
  avalanches: 'avalanches',
  nivologie: 'snow science',
  métamorphique: 'metamorphic',
  grêle: 'hail',
  grêlons: 'hailstones',
  grêligène: 'hail-producing',
  grésil: 'sleet',
  orage: 'thunderstorm',
  orages: 'thunderstorms',
  orageux: 'thundery',
  orageuse: 'thundery',
  orageuses: 'thundery',
  foudre: 'lightning',
  éclair: 'lightning',
  éclairs: 'lightning',
  tonnerre: 'thunder',
  électrique: 'electrical',
  convection: 'convection',
  convectif: 'convective',
  convective: 'convective',
  supercellule: 'supercell',
  mésocyclonique: 'mesocyclonic',
  hélicité: 'helicity',
  cisaillement: 'wind shear',
  tornade: 'tornado',
  tornades: 'tornadoes',
  cyclone: 'cyclone',
  cyclones: 'cyclones',
  ouragan: 'hurricane',
  ouragans: 'hurricanes',
  typhon: 'typhoon',
  tempête: 'storm',
  tempêtes: 'storms',
  tempétueuses: 'stormy',
  intempéries: 'severe weather',
  dépression: 'low-pressure system',
  dépressions: 'low-pressure systems',
  dépressionnaire: 'low-pressure',
  dépressionnaires: 'low-pressure',
  anticyclone: 'high-pressure system',
  anticyclonique: 'anticyclonic',
  blocage: 'blocking',
  perturbation: 'weather front',
  perturbations: 'weather fronts',
  perturbé: 'unsettled',
  perturbés: 'unsettled',
   dégradation: 'deterioration',
  traîne: 'post-frontal showers',
  front: 'front',
  fronts: 'fronts',
  vent: 'wind',
  vents: 'winds',
  éolien: 'wind',
  éolienne: 'wind',
  anémomètre: 'anemometer',
  anémométrique: 'anemometric',
  rafale: 'gust',
  rafales: 'gusts',
  brise: 'breeze',
  bise: 'north wind',
  alizés: 'trade winds',
  fœhn: 'foehn',
  flux: 'flow',
  courant: 'current',
  courants: 'currents',
  nuage: 'cloud',
  nuages: 'clouds',
  nuageux: 'cloudy',
  nuageuse: 'cloudy',
  nébulosité: 'nebulosity',
  néphologie: 'nephology',
  néphologique: 'nephological',
  plafond: 'ceiling',
  sondage: 'sounding',
  sondages: 'soundings',
  émagramme: 'skew-T diagram',
  réflectivité: 'reflectivity',
  écho: 'echo',
  échos: 'echoes',
  éclaircie: 'sunny spell',
  éclaircies: 'sunny spells',
  éclairci: 'cleared',
  trouées: 'cloud breaks',
  soleil: 'sun',
  solaire: 'solar',
  zénith: 'zenith',
  crépuscule: 'twilight',
  ensoleillement: 'sunshine',
  ensoleillé: 'sunny',
  ensoleillée: 'sunny',
  lumineux: 'bright',
  lumineuse: 'bright',
  lumière: 'light',
  luminosité: 'brightness',
  éblouissement: 'glare',
  réverbération: 'glare/albedo',
  opacité: 'opacity',
  ciel: 'sky',
  céleste: 'celestial',
  étoile: 'star',
  étoiles: 'stars',
  étoilé: 'starry',
  étoilée: 'starry',
  dégagé: 'clear',
  dégagée: 'clear',
  dégagement: 'clearing',
  voilé: 'hazy',
  couvert: 'overcast',
  couverte: 'overcast',
  bouché: 'overcast',
  brouillard: 'fog',
  brouillards: 'fogs',
  brume: 'mist',
  buée: 'condensation',
  visibilité: 'visibility',
  humidité: 'humidity',
  hygrométrie: 'humidity',
  hygrométriques: 'hygrometric',
  humide: 'humid',
  humides: 'humid',
  mouillée: 'wet',
  détrempant: 'soaking',
  sec: 'dry',
  sèche: 'dry',
  secs: 'dry',
  sèches: 'dry',
  assèchement: 'drying',
  séchage: 'drying',
  desséchés: 'parched',
  sécheresse: 'drought',
  sécheresses: 'droughts',
  rosée: 'dew',
  pression: 'pressure',
  barométrique: 'barometric',
  rayonnement: 'radiation',
  pyranomètre: 'pyranometer',
  photovoltaïque: 'photovoltaic',
  évapotranspiration: 'evapotranspiration',
  évaporation: 'evaporation',
  téléconnexions: 'teleconnections',
  téléconnectifs: 'teleconnection',
  dipôle: 'dipole',
  cryosphère: 'cryosphere',

  // Geography, Nature, Water & Environment
  france: 'France',
  français: 'French',
  française: 'French',
  françaises: 'French',
  métropole: 'Mainland France',
  métropoles: 'metropolises',
  métropolitaine: 'mainland',
  monde: 'World',
  mondial: 'global',
  mondiale: 'global',
  mondiales: 'global',
  mondiaux: 'global',
  planétaire: 'planetary',
  europe: 'Europe',
  européen: 'European',
  européenne: 'European',
  européens: 'European',
  suisse: 'Switzerland',
  allemagne: 'Germany',
  espagne: 'Spain',
  italie: 'Italy',
  belgique: 'Belgium',
  grèce: 'Greece',
  suède: 'Sweden',
  norvège: 'Norway',
  écosse: 'Scotland',
  algérie: 'Algeria',
  égypte: 'Egypt',
  sénégal: 'Senegal',
  brésil: 'Brazil',
  pérou: 'Peru',
  amérique: 'America',
  américain: 'American',
  thaïlande: 'Thailand',
  indonésie: 'Indonesia',
  océanie: 'Oceania',
  sibérie: 'Siberia',
  caraïbes: 'Caribbean',
  polynésie: 'Polynesia',
  calédonie: 'Caledonia',
  réunion: 'Réunion',
  genève: 'Geneva',
  montréal: 'Montreal',
  québec: 'Quebec',
  athènes: 'Athens',
  séville: 'Seville',
  édimbourg: 'Edinburgh',
  gênes: 'Genoa',
  vérone: 'Verona',
  bâle: 'Basel',
  pékin: 'Beijing',
  séoul: 'Seoul',
  dubaï: 'Dubai',
  koweït: 'Kuwait',
  pays: 'country',
  région: 'region',
  régions: 'regions',
  régional: 'regional',
  régionale: 'regional',
  département: 'department',
  départements: 'departments',
  départemental: 'departmental',
  départementale: 'departmental',
  départementaux: 'departmental',
  départementales: 'departmental',
  dép: 'dept',
  dépt: 'dept',
  préfectures: 'prefectures',
  préfectoral: 'prefectural',
  préfectoraux: 'prefectural',
  arrêté: 'decree',
  arrêtés: 'decrees',
  commune: 'municipality',
  communes: 'municipalities',
  communal: 'municipal',
  communale: 'municipal',
  ville: 'city',
  villes: 'cities',
  capitale: 'capital',
  village: 'village',
  quartier: 'neighborhood',
  lieu: 'location',
  lieux: 'locations',
  localité: 'locality',
  localités: 'localities',
  secteur: 'area',
  zone: 'zone',
  zones: 'zones',
  territoire: 'territory',
  île: 'island',
  îles: 'islands',
  îlot: 'island',
  îlots: 'islands',
  péninsule: 'peninsula',
  détroit: 'strait',
  pôle: 'pole',
  pôles: 'poles',
  polaire: 'polar',
  boréale: 'boreal',
  équatorial: 'equatorial',
  équatorienne: 'equatorial',
  méditerranéen: 'Mediterranean',
  méditerranéenne: 'Mediterranean',
  méditerranéens: 'Mediterranean',
  ibérique: 'Iberian',
  cévenol: 'Cévennes heavy rain',
  cévenole: 'Cévennes heavy rain',
  cévenols: 'Cévennes heavy rain',
  rhénan: 'Rhine',
  désertique: 'desert',
  montagne: 'mountain',
  montagnes: 'mountains',
  alpes: 'Alps',
  pyrénéen: 'Pyrenean',
  massif: 'massif',
  massifs: 'massifs',
  sommet: 'summit',
  sommets: 'summits',
  pic: 'peak',
  crête: 'ridge',
  crêtes: 'ridges',
  col: 'pass',
  cols: 'passes',
  vallée: 'valley',
  vallées: 'valleys',
  piémont: 'foothills',
  piémonts: 'foothills',
  plaine: 'plain',
  plaines: 'plains',
  relief: 'relief',
  reliefs: 'relief',
  versant: 'slope',
  piste: 'runway/slope',
  pistes: 'slopes',
  altitude: 'altitude',
  élévation: 'elevation',
  étage: 'level',
  étages: 'levels',
  aéroport: 'airport',
  roulage: 'taxi/roll',
  décollage: 'takeoff',
  montée: 'climb',
  poussée: 'thrust',
  portance: 'lift',
  plage: 'beach',
  plages: 'beaches',
  balnéaire: 'seaside',
  littoral: 'coastline',
  côte: 'coast',
  côtes: 'coasts',
  côtier: 'coastal',
  côtière: 'coastal',
  côtiers: 'coastal',
  côtières: 'coastal',
  mer: 'sea',
  océan: 'ocean',
  océans: 'oceans',
  océanique: 'oceanic',
  atlantique: 'Atlantic',
  méditerranée: 'Mediterranean',
  manche: 'English Channel',
  pacifique: 'Pacific',
  marée: 'tide',
  marées: 'tides',
  vague: 'wave',
  vagues: 'waves',
  houle: 'swell',
  déferlant: 'breaking',
  baïnes: 'rip currents',
  bouées: 'buoys',
  méduses: 'jellyfish',
  sable: 'sand',
  baignade: 'swimming',
  eau: 'water',
  eaux: 'waters',
  hydrométrie: 'hydrometry',
  limnimétrique: 'water-level',
  fleuve: 'river',
  fleuves: 'rivers',
  rivière: 'river',
  rivières: 'rivers',
  torrent: 'stream',
  torrents: 'streams',
  crue: 'flood',
  crues: 'floods',
  débordement: 'overflow',
  débordements: 'overflows',
  inondation: 'flooding',
  inondations: 'floodings',
  étiage: 'low-water',
  débit: 'flow',
  bassin: 'basin',
  réservoir: 'reservoir',
  écrêtement: 'peak shaving',
  écrêteur: 'flood-control',
  nappe: 'aquifer',
  nappes: 'aquifers',
  phréatique: 'groundwater',
  phréatiques: 'groundwater',
  sol: 'soil',
  sols: 'soils',
  perméabilité: 'permeability',
  imperméabilisation: 'soil sealing',
  imperméables: 'impermeable',
  saturé: 'saturated',
  forêt: 'forest',
  forêts: 'forests',
  boisés: 'wooded',
  pinède: 'pine forest',
  litière: 'forest floor litter',
  inflammabilité: 'flammability',
  feu: 'fire',
  feux: 'fires',
  mégafeu: 'megafire',
  incendie: 'wildfire',
  incendies: 'wildfires',
  étincelles: 'sparks',
  mégot: 'cigarette butt',
  débroussailleuse: 'brushcutter',
  séisme: 'earthquake',
  séismes: 'earthquakes',
  sismique: 'seismic',
  sismomètres: 'seismometers',
  liquéfaction: 'liquefaction',
  volcan: 'volcano',
  volcans: 'volcanoes',
  éruption: 'eruption',
  catastrophe: 'disaster',
  catastrophes: 'disasters',
  route: 'road',
  routes: 'routes',
  routier: 'road',
  routière: 'road',
  routières: 'road',
  autoroutières: 'highway',
  périphérique: 'ring road',
  trajet: 'route',
  trajets: 'routes',
  itinéraire: 'itinerary',
  chaussée: 'roadway',
  chaussées: 'roadways',
  adhérence: 'grip',
  véhicule: 'vehicle',
  déplacement: 'travel/movement',
  déplacements: 'travel',
  sport: 'sport',
  sports: 'sports',
  sportif: 'sports',
  sportive: 'sports',
  activité: 'activity',
  activités: 'activities',
  créneau: 'time slot',
  créneaux: 'time slots',
  vélo: 'cycling',
  cyclisme: 'cycling',
  course: 'running',
  randonnée: 'hiking',
  jardin: 'garden',
  jardinage: 'gardening',
  végétation: 'vegetation',
  végétatif: 'vegetative',
  végétative: 'vegetative',
  phénologique: 'phenological',
  bourgeons: 'buds',
  céréales: 'cereals',
  maïs: 'corn',
  tournesol: 'sunflower',
  pois: 'peas',
  féveroles: 'fava beans',
  maraîchage: 'market gardening',
  culture: 'crop',
  cultures: 'crops',
  récoltes: 'harvests',
  semis: 'sowing',
  levée: 'emergence',
  pulvérisation: 'spraying',
  dérive: 'drift',
  racines: 'roots',
  racinaire: 'root',
  irrigation: 'irrigation',
  arrosé: 'watered',
  santé: 'health',
  allergènes: 'allergens',
  poussière: 'dust',

  // Time, Units, Directions & Adjectives
  temps: 'weather/time',
  direct: 'live',
  instantané: 'instant',
  instantanée: 'instant',
  instantanés: 'instant',
  instantanées: 'instant',
  immédiatement: 'immediately',
  immédiat: 'immediate',
  immédiate: 'immediate',
  immédiates: 'immediate',
  réel: 'real',
  réelle: 'real',
  réels: 'real',
  réelles: 'real',
  actuel: 'current',
  actuelle: 'current',
  actuels: 'current',
  actuelles: 'current',
  présent: 'present',
  passé: 'past',
  passée: 'past',
  début: 'start',
  départ: 'departure/start',
  arrivée: 'arrival',
  fin: 'end',
  durée: 'duration',
  durées: 'durations',
  délai: 'delay/lead time',
  échéance: 'lead time',
  échéances: 'lead times',
  période: 'period',
  étape: 'step/stage',
  fréquence: 'frequency',
  fréquent: 'frequent',
  fréquente: 'frequent',
  fréquents: 'frequent',
  fréquentes: 'frequent',
  régulier: 'regular',
  régulière: 'regular',
  réguliers: 'regular',
  consécutifs: 'consecutive',
  précoce: 'early',
  précoces: 'early',
  quotidien: 'daily',
  quotidienne: 'daily',
  journalier: 'daily',
  journalière: 'daily',
  diurne: 'diurnal',
  horaire: 'hourly',
  horaires: 'schedule',
  hebdomadaire: 'weekly',
  décade: '10-day period',
  décades: '10-day periods',
  mensuel: 'monthly',
  mensuelle: 'monthly',
  saisonnier: 'seasonal',
  saisonnière: 'seasonal',
  saisonnières: 'seasonal',
  printanière: 'spring',
  printanières: 'spring',
  estival: 'summer',
  hivernal: 'winter',
  hivernale: 'winter',
  été: 'summer',
  hiver: 'winter',
  annuel: 'annual',
  annuelle: 'annual',
  heure: 'hour',
  heures: 'hours',
  minute: 'minute',
  minutes: 'minutes',
  seconde: 'second',
  secondes: 'seconds',
  jour: 'day',
  jours: 'days',
  journée: 'day',
  journées: 'days',
  semaine: 'week',
  semaines: 'weeks',
  mois: 'months',
  an: 'year',
  ans: 'years',
  année: 'year',
  années: 'years',
  décennie: 'decade',
  siècle: 'century',
  millénaire: 'millennium',
  ère: 'era',
  préindustriel: 'pre-industrial',
  matin: 'morning',
  matinée: 'morning',
  midi: 'noon',
  soir: 'evening',
  soirée: 'evening',
  nuit: 'night',
  nuits: 'nights',
  nocturne: 'nighttime',
  nocturnes: 'nighttime',
  aube: 'dawn',
  saison: 'season',
  saisons: 'seasons',
  noël: 'Christmas',
  février: 'February',
  décembre: 'December',
  nord: 'North',
  sud: 'South',
  est: 'East',
  ouest: 'West',
  centre: 'Center',
  intérieur: 'inland',
  intérieures: 'inland',
  extérieur: 'outdoor',
  extérieure: 'outdoor',
  extérieures: 'outdoor',
  arrière: 'rear/tailwind',
  latéral: 'lateral',
  latérale: 'lateral',
  proche: 'near',
  proximité: 'proximity',
  éloignée: 'distant',
  haut: 'high',
  haute: 'high',
  hauts: 'high',
  hautes: 'high',
  supérieur: 'upper/higher',
  supérieure: 'upper/higher',
  supérieures: 'upper/higher',
  bas: 'low',
  basse: 'low',
  basses: 'low',
  inférieur: 'lower',
  inférieure: 'lower',
  moyen: 'average',
  moyenne: 'average',
  moyens: 'average',
  moyennes: 'average',
  médian: 'median',
  médiane: 'median',
  élevé: 'high',
  élevée: 'high',
  élevés: 'high',
  élevées: 'high',
  faible: 'low',
  faibles: 'low',
  léger: 'light',
  légère: 'light',
  légers: 'light',
  légères: 'light',
  légèrement: 'slightly',
  modéré: 'moderate',
  modérée: 'moderate',
  modérés: 'moderate',
  modérées: 'moderate',
  modérément: 'moderately',
  fort: 'strong',
  forte: 'strong',
  forts: 'strong',
  fortes: 'strong',
  marqué: 'marked',
  marquée: 'marked',
  marqués: 'marked',
  marquées: 'marked',
  intense: 'intense',
  intenses: 'intense',
  violent: 'violent',
  violente: 'violent',
  violents: 'violent',
  violentes: 'violent',
  extrême: 'extreme',
  extrêmes: 'extreme',
  sévère: 'severe',
  sévères: 'severe',
  critique: 'critical',
  exceptionnel: 'exceptional',
  exceptionnelle: 'exceptional',
  grand: 'large/high',
  grande: 'large/high',
  grands: 'major',
  petit: 'small',
  petite: 'small',
  plein: 'full',
  entière: 'entire',
  entièrement: 'entirely',
  intégrale: 'full',
  épais: 'thick',
  épaisse: 'thick',
  épars: 'scattered',
  éparses: 'scattered',
  isolées: 'isolated',
  général: 'general',
  générale: 'general',
  générales: 'general',
  généralisé: 'widespread',
  généralisée: 'widespread',
  spécial: 'special',
  spéciale: 'special',
  spécialisé: 'specialized',
  spécialisés: 'specialized',
  spécialisées: 'specialized',
  spécialité: 'specialty',
  idéal: 'ideal',
  agréable: 'pleasant',
  généreux: 'generous',
  positif: 'positive',
  négatif: 'negative',
  négative: 'negative',
  négatives: 'negative',
  stable: 'stable',
  stabilité: 'stability',
  équilibre: 'balance',
  équilibré: 'balanced',
  équilibrés: 'balanced',
  instable: 'unstable',
  instabilité: 'instability',
  actif: 'active',
  active: 'active',
  officiel: 'official',
  officielle: 'official',
  officielles: 'official',
  officiels: 'official',
  certifié: 'certified',
  certifiée: 'certified',
  certifiés: 'certified',
  homologué: 'certified',
  homologués: 'certified',
  homologuées: 'certified',
  vérifié: 'verified',
  vérifiés: 'verified',
  vérification: 'verification',
  vérifier: 'verify',
  vérifiez: 'check',
  confirmé: 'confirmed',
  national: 'national',
  nationale: 'national',
  local: 'local',
  locale: 'local',
  locaux: 'local',
  locales: 'local',
  localisés: 'localized',
  géolocalisation: 'geolocation',
  géolocaliser: 'geolocate',
  géolocalisées: 'geolocated',
  coordonnées: 'coordinates',
  complet: 'complete',
  complète: 'complete',
  détaillé: 'detailed',
  détaillée: 'detailed',
  détaillés: 'detailed',
  détaillées: 'detailed',
  détail: 'detail',
  détails: 'details',
  détailler: 'detail',
  précis: 'precise',
  précise: 'precise',
  précises: 'precise',
  précision: 'precision',
  précisions: 'details',
  résolution: 'resolution',
  fiabilité: 'reliability',
  confiance: 'confidence',
  cohérence: 'consistency',
  probabilité: 'probability',
  probabilités: 'probabilities',
  intensité: 'intensity',
  intensités: 'intensities',
  énergie: 'energy',
  énergétique: 'energy',
  densité: 'density',
  capacité: 'capacity',
  quantité: 'amount',
  quantités: 'amounts',
  vitesse: 'speed',
  hauteur: 'height',
  épaisseur: 'depth',
  profondeur: 'depth',
  portée: 'range',
  diamètre: 'diameter',
  niveau: 'level',
  niveaux: 'levels',
  seuil: 'threshold',
  seuils: 'thresholds',
  échelle: 'scale',
  état: 'state',
  états: 'states',
  statut: 'status',
  qualité: 'quality',
  pureté: 'purity',
  sécurité: 'safety',
  sécurisé: 'secure',
  prévention: 'prevention',
  évacuation: 'evacuation',
  vigie: 'watch',
  surveillance: 'monitoring',
  surveillée: 'monitored',
  suivi: 'tracking',
  référence: 'reference',
  références: 'references',
  référentiel: 'reference system',
  référencées: 'referenced',
  réf: 'ref',
  absolu: 'absolute',
  zéro: 'zero',
  première: 'first',
  premières: 'first',
  dernière: 'latest',
  dernières: 'latest',
  précédent: 'previous',
  précédente: 'previous',
  même: 'same',

  // UI, Colors, Actions & Common Connectors
  écran: 'screen',
  fenêtre: 'window',
  fenêtres: 'windows',
  bulle: 'bubble',
  icône: 'icon',
  icônes: 'icons',
  cône: 'cone',
  flèche: 'arrow',
  carré: 'square',
  dégradé: 'gradient',
  légende: 'legend',
  repère: 'marker',
  repères: 'benchmarks',
  clé: 'key',
  clés: 'keys',
  accès: 'access',
  accéder: 'access',
  découvrir: 'discover',
  découverte: 'discovery',
  défiler: 'scroll',
  défilement: 'scrolling',
  dézoomer: 'zoom out',
  sélectionnez: 'select',
  sélectionnée: 'selected',
  sélecteur: 'selector',
  personnalisées: 'customized',
  préférences: 'preferences',
  système: 'system',
  systèmes: 'systems',
  mécanisme: 'mechanism',
  mécanique: 'mechanical',
  numériques: 'numerical/digital',
  réseau: 'network',
  réseaux: 'networks',
  chaîne: 'channel/chain',
  caméra: 'camera',
  téléphone: 'phone',
  téléphones: 'phones',
  télévision: 'television',
  équipement: 'equipment',
  équipements: 'equipment',
  matériel: 'hardware',
  vêtements: 'clothing',
  vert: 'Green',
  verte: 'Green',
  jaune: 'Yellow',
  orange: 'Orange',
  rouge: 'Red',
  bleu: 'Blue',
  noir: 'Dark',
  blanc: 'Light',
  carte: 'map',
  cartes: 'maps',
  graphique: 'chart',
  graphiques: 'charts',
  schéma: 'diagram',
  tableau: 'table',
  liste: 'list',
  page: 'page',
  pages: 'pages',
  vue: 'view',
  bloc: 'block',
  blocs: 'blocks',
  rubrique: 'section',
  rubriques: 'sections',
  thème: 'theme',
  thématiques: 'thematic',
  accueil: 'home',
  recherche: 'search',
  rechercher: 'search',
  chercher: 'search',
  trouver: 'find',
  choisir: 'choose',
  changer: 'change',
  sélectionner: 'select',
  sélection: 'selection',
  afficher: 'show',
  affiché: 'displayed',
  affichée: 'displayed',
  masquer: 'hide',
  masquée: 'hidden',
  ouvrir: 'open',
  fermer: 'close',
  fermée: 'closed',
  fermés: 'closed',
  fermées: 'closed',
  actualiser: 'refresh',
  actualisé: 'updated',
  actualisée: 'updated',
  actualisés: 'updated',
  réactualisation: 'refresh',
  redémarrer: 'restart',
  démarrer: 'start',
  charger: 'load',
  chargement: 'loading',
  téléchargement: 'download',
  téléchargé: 'downloaded',
  téléchargez: 'download',
  exporter: 'export',
  imprimer: 'print',
  télécharger: 'download',
  installer: 'install',
  épingler: 'pin',
  partager: 'share',
  copié: 'copied',
  envoyer: 'send',
  envoyé: 'sent',
  expédié: 'sent',
  expédiée: 'sent',
  répondre: 'reply',
  publier: 'publish',
  signaler: 'report',
  signalé: 'reported',
  signalée: 'reported',
  signalement: 'report',
  signalements: 'reports',
  comparer: 'compare',
  comparés: 'compared',
  comparateur: 'comparator',
  calculer: 'calculate',
  calculateur: 'calculator',
  filtrer: 'filter',
  filtrées: 'filtered',
  filtre: 'filter',
  filtres: 'filters',
  valider: 'confirm',
  annuler: 'cancel',
  supprimer: 'delete',
  écraser: 'override',
  définitivement: 'permanently',
  modifier: 'edit',
  rétablir: 'restore',
  réinitialiser: 'reset',
  réinitialisez: 'reset',
  retour: 'back',
  cliquez: 'click',
  cliquer: 'click',
  recommandé: 'recommended',
  recommandée: 'recommended',
  conseillé: 'advised',
  déconseillé: 'not recommended',
  réglementation: 'regulation',
  règlement: 'rules',
  règles: 'rules',
  confidentialité: 'privacy',
  légal: 'legal',
  légale: 'legal',
  légales: 'legal',
  éditeur: 'publisher',
  succès: 'success',
  échec: 'failure',
  communauté: 'community',
  citoyen: 'citizen',
  citoyens: 'citizen',
  habitant: 'resident',
  habitants: 'residents',
  résidents: 'residents',
  passionnés: 'enthusiasts',
  discussion: 'discussion',
  échanges: 'discussions',
  salon: 'chat room',
  salons: 'channels',
  message: 'message',
  messages: 'messages',
  dépêche: 'dispatch',
  dépêches: 'dispatches',
  classement: 'leaderboard',
  palmarès: 'rankings',
  compétition: 'competition',
  compétitif: 'competitive',
  compétitive: 'competitive',
  concours: 'contest',
  défi: 'challenge',
  défis: 'challenges',
  joueur: 'player',
  joueurs: 'players',
  maître: 'master',
  élite: 'elite',
  vétéran: 'veteran',
  trophée: 'trophy',
  trophées: 'trophies',
  débloqué: 'unlocked',
  flamme: 'streak',
  flammes: 'streaks',
  privilèges: 'privileges',
  modération: 'moderation',
  données: 'data',
  source: 'source',
  sources: 'sources',
  capteur: 'sensor',
  capteurs: 'sensors',
  mètre: 'meter',
  mètres: 'meters',
  millimètres: 'millimeters',
  degré: 'degree',
  degrés: 'degrees',
  cœur: 'core/heart',

  // Connectors & Prepositions (for remaining composite labels)
  et: 'and',
  ou: 'or',
  avec: 'with',
  sans: 'without',
  pour: 'for',
  sur: 'on',
  sous: 'under',
  dans: 'in',
  entre: 'between',
  depuis: 'since',
  dès: 'from',
  vers: 'toward',
  par: 'by',
  selon: 'by',
  hors: 'outside',
  déjà: 'already',
  désormais: 'now',
  plutôt: 'rather',
  tous: 'all',
  toutes: 'all',
  tout: 'all',
  toute: 'all',
  aucun: 'no',
  aucune: 'no',
  plus: 'more',
  moins: 'less',
  très: 'very',
  peu: 'low/little',
  avant: 'before',
  après: 'after',
  pendant: 'during',
  contre: 'vs',
  votre: 'your',
  vos: 'your',
  notre: 'our',
  nos: 'our',
  cette: 'this',
  ces: 'these',
};

const WORD_REGEX = /([ldqunsjcLDQUNSJC]['’])?([a-zA-ZÀ-ÿœŒæÆ]{2,})/g;

function preserveCase(sourceWord: string, translatedWord: string): string {
  if (!sourceWord || !translatedWord) return translatedWord;
  if (sourceWord === sourceWord.toUpperCase() && sourceWord !== sourceWord.toLowerCase()) {
    return translatedWord.toUpperCase();
  }
  const firstChar = sourceWord[0];
  if (firstChar === firstChar.toUpperCase() && firstChar !== firstChar.toLowerCase()) {
    return translatedWord.charAt(0).toUpperCase() + translatedWord.slice(1);
  }
  return translatedWord;
}

export function translateStringToEn(input: string): string {
  if (!input) return input;
  const trimmed = input.trim();
  if (!trimmed) return input;

  // Stage 1: Exact UI string match
  if (FR_TO_EN_EXACT[trimmed]) {
    return input.replace(trimmed, FR_TO_EN_EXACT[trimmed]);
  }

  let out = input;

  // Stage 2: Longest-first multi-word meteorological & UI phrases
  for (const [regex, replacement] of SORTED_PHRASE_REGEXES) {
    out = out.replace(regex, replacement);
  }

  // Clean common French prepositional connectors before Stage 3 word lookup
  out = out
    .replace(/\bdu\b/gi, 'of the')
    .replace(/\bdes\b/gi, 'of')
    .replace(/\bau\b/gi, 'at')
    .replace(/\baux\b/gi, 'to')
    .replace(/\bde la\b/gi, 'of the')
    .replace(/\bde l['’]/gi, 'of ')
    .replace(/\bd['’]/gi, 'of ')
    .replace(/\bl['’]/gi, 'the ')
    .replace(/\bde\b/gi, 'of')
    .replace(/(?<![a-zA-ZÀ-ÿœŒæÆ])à(?![a-zA-ZÀ-ÿœŒæÆ])/gi, 'to');

  // Stage 3: Word-by-word dictionary translation with capitalization preservation
  out = out.replace(WORD_REGEX, (fullMatch, prefix: string | undefined, word: string) => {
    const lower = word.toLowerCase();
    // Skip common articles if already in English or short French articles before translated words
    if (lower === 'le' || lower === 'la' || lower === 'les') {
      return preserveCase(word, 'the');
    }
    if (lower === 'un' || lower === 'une') {
      return preserveCase(word, 'a');
    }
    const mapped = FR_TO_EN_WORD_MAP[lower];
    if (!mapped) return fullMatch;
    const cased = preserveCase(word, mapped);
    if (prefix) {
      const pLower = prefix[0].toLowerCase();
      if (pLower === 'l') return `the ${cased}`;
      if (pLower === 'd') return `of ${cased}`;
    }
    return cased;
  });

  // Polish minor duplicate articles ("of the the " -> "of the ")
  out = out
    .replace(/\b(the|of)\s+\1\b/gi, '$1')
    .replace(/\bof the\s+the\b/gi, 'of the');

  return out;
}

interface TrackedTextState {
  fr: string;
  en: string;
}

const trackedTextNodes = new WeakMap<Text, TrackedTextState>();
const trackedAttributes = new WeakMap<Element, Record<string, TrackedTextState>>();
let currentNativeLang: NativeSiteLang = 'fr';
let domObserver: MutationObserver | null = null;
let isApplyingTranslation = false;
let pendingFrame: number | null = null;

function processNodeForLanguage(root: Node, lang: NativeSiteLang) {
  if (typeof document === 'undefined' || !root) return;
  isApplyingTranslation = true;
  try {
    // Handle direct Text node if passed directly
    if (root.nodeType === Node.TEXT_NODE) {
      const tNode = root as Text;
      const parent = tNode.parentElement;
      if (
        parent &&
        parent.tagName !== 'SCRIPT' &&
        parent.tagName !== 'STYLE' &&
        parent.tagName !== 'NOSCRIPT' &&
        parent.tagName !== 'TEXTAREA' &&
        !parent.closest('#google-translate-custom-control')
      ) {
        applyTextNodeTranslation(tNode, lang);
      }
      return;
    }

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        const tag = parent.tagName;
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'TEXTAREA') {
          return NodeFilter.FILTER_REJECT;
        }
        if (parent.closest('#google-translate-custom-control')) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      },
    });

    const textNodes: Text[] = [];
    let current = walker.nextNode();
    while (current) {
      textNodes.push(current as Text);
      current = walker.nextNode();
    }

    for (const tNode of textNodes) {
      applyTextNodeTranslation(tNode, lang);
    }

    if (root instanceof Element || root instanceof Document) {
      const elements =
        (root as ParentNode).querySelectorAll?.('[placeholder], [title], [aria-label], [alt]') || [];
      elements.forEach((el) => {
        if (el.closest('#google-translate-custom-control')) return;
        applyElementAttributeTranslation(el, lang);
      });
      if (root instanceof Element && !root.closest('#google-translate-custom-control')) {
        applyElementAttributeTranslation(root, lang);
      }
    }
  } finally {
    isApplyingTranslation = false;
  }
}

function applyTextNodeTranslation(tNode: Text, lang: NativeSiteLang) {
  const val = tNode.nodeValue || '';
  if (!val.trim()) return;

  const saved = trackedTextNodes.get(tNode);

  if (lang === 'en') {
    // If never translated OR React updated the text node with new French content
    if (!saved || (val !== saved.en && val !== saved.fr)) {
      const enVal = translateStringToEn(val);
      trackedTextNodes.set(tNode, { fr: val, en: enVal });
      if (tNode.nodeValue !== enVal) {
        tNode.nodeValue = enVal;
      }
    } else if (val === saved.fr && val !== saved.en) {
      tNode.nodeValue = saved.en;
    }
  } else {
    if (saved && tNode.nodeValue === saved.en && saved.fr !== saved.en) {
      tNode.nodeValue = saved.fr;
    }
  }
}

function applyElementAttributeTranslation(el: Element, lang: NativeSiteLang) {
  const attrs = ['placeholder', 'title', 'aria-label', 'alt'];
  let savedMap = trackedAttributes.get(el);
  if (!savedMap) {
    savedMap = {};
    trackedAttributes.set(el, savedMap);
  }

  for (const attr of attrs) {
    const curVal = el.getAttribute(attr);
    if (!curVal || !curVal.trim()) continue;
    const saved = savedMap[attr];

    if (lang === 'en') {
      if (!saved || (curVal !== saved.en && curVal !== saved.fr)) {
        const enVal = translateStringToEn(curVal);
        savedMap[attr] = { fr: curVal, en: enVal };
        if (curVal !== enVal) {
          el.setAttribute(attr, enVal);
        }
      } else if (curVal === saved.fr && curVal !== saved.en) {
        el.setAttribute(attr, saved.en);
      }
    } else {
      if (saved && curVal === saved.en && saved.fr !== saved.en) {
        el.setAttribute(attr, saved.fr);
      }
    }
  }
}

let currentSiteLocale: SupportedLocaleCode = 'fr';

export function getActiveSiteLocale(): SupportedLocaleCode {
  if (typeof window !== 'undefined') {
    const pathname = (window.location.pathname || '/').toLowerCase();
    if (pathname === '/en' || pathname.startsWith('/en/')) {
      return 'en';
    }
    const params = new URLSearchParams(window.location.search);
    const hl = params.get('hl') || params.get('lang');
    if (hl) {
      return normalizeSupportedLocale(hl);
    }
  }
  return currentSiteLocale;
}

export function setActiveSiteLocale(rawLocale: string): SupportedLocaleCode {
  const normalized = normalizeSupportedLocale(rawLocale);
  currentSiteLocale = normalized;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('instant_meteo_native_lang_change', {
        detail: { lang: normalized, locale: normalized },
      })
    );
  }
  return normalized;
}

export function getNativeSiteLanguage(): NativeSiteLang {
  if (typeof window !== 'undefined') {
    const pathname = (window.location.pathname || '/').toLowerCase();
    if (pathname === '/en' || pathname.startsWith('/en/')) return 'en';
    const params = new URLSearchParams(window.location.search);
    const hl = params.get('hl') || params.get('lang');
    if (hl && /^en\b/i.test(hl.trim())) return 'en';
  }
  return currentNativeLang;
}

export function applyNativeSiteLanguage(lang: NativeSiteLang, fullLocale?: string): void {
  currentNativeLang = lang;
  currentSiteLocale = normalizeSupportedLocale(fullLocale || lang);
  if (typeof document === 'undefined' || !document.body) return;

  document.documentElement.lang = currentSiteLocale;
  document.documentElement.dir = getSiteBrandForLocale(currentSiteLocale).dir;
  processNodeForLanguage(document.body, lang);

  if (lang === 'en') {
    if (!domObserver) {
      domObserver = new MutationObserver((mutations) => {
        if (isApplyingTranslation || currentNativeLang !== 'en') return;

        const nodesToProcess = new Set<Node>();
        for (const m of mutations) {
          if (m.type === 'characterData' && m.target) {
            nodesToProcess.add(m.target);
          } else if (m.type === 'attributes' && m.target) {
            nodesToProcess.add(m.target);
          } else if (m.type === 'childList') {
            m.addedNodes.forEach((n) => {
              if (n.nodeType === Node.ELEMENT_NODE || n.nodeType === Node.TEXT_NODE) {
                nodesToProcess.add(n);
              }
            });
          }
        }

        if (nodesToProcess.size > 0) {
          if (pendingFrame !== null) {
            cancelAnimationFrame(pendingFrame);
          }
          pendingFrame = requestAnimationFrame(() => {
            pendingFrame = null;
            if (currentNativeLang !== 'en') return;
            nodesToProcess.forEach((n) => processNodeForLanguage(n, 'en'));
          });
        }
      });

      domObserver.observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['placeholder', 'title', 'aria-label', 'alt'],
      });
    }
  } else {
    if (pendingFrame !== null) {
      cancelAnimationFrame(pendingFrame);
      pendingFrame = null;
    }
    if (domObserver) {
      domObserver.disconnect();
      domObserver = null;
    }
  }

  window.dispatchEvent(
    new CustomEvent('instant_meteo_native_lang_change', {
      detail: { lang, locale: currentSiteLocale },
    })
  );
}
