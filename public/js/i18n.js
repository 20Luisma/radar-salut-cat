const STRINGS = {
  ca: {
    pageTitle: 'Radar Salut CAT — Radiografia territorial de salut pública a Catalunya',
    skipToContent: 'Salta al contingut principal',
    subtitle: 'Indicadors públics de CAP/ABS, centres sanitaris i desfibril·ladors (DEA) a Catalunya',
    langGroupLabel: "Selector d'idioma",
    themeDark: 'Fosc',
    themeLight: 'Clar',
    healthChecking: 'Verificant servei...',
    healthOk: 'Servei actiu ({mode})',
    healthError: 'Servei no disponible temporalment',
    searchHeading: 'Cerca territorial',
    regionLabel: 'Regió sanitària',
    allRegions: 'Totes les regions',
    locationLabel: 'Municipi o ABS de Catalunya',
    selectLocationPlaceholder: 'Selecciona un municipi o ABS...',
    loadingLocations: 'Carregant municipis...',
    locationsLoadError: 'No s’ha pogut carregar el llistat de municipis.',
    radiusLabel: 'Radi',
    geolocateButton: 'La meva ubicació',
    geolocateDenied: 'No s’ha pogut obtenir la ubicació del navegador.',
    geolocateUnsupported: 'El navegador no admet geolocalització.',
    presetsLabel: 'Zones ràpides',
    mapHeading: 'Mapa sanitari interactiu',
    mapHint: 'Fes clic en qualsevol punt de Catalunya per generar la radiografia territorial.',
    mapAriaLabel: 'Mapa sanitari de Catalunya',
    layersLabel: 'Capes del mapa',
    layerCap: 'CAP',
    layerCuap: 'CUAP / Continuada',
    layerHospital: 'Hospitals',
    layerDea: 'DEA',
    reportHeading: 'Radiografia territorial',
    loadingReport: 'Carregant dades oficials...',
    reportSummary: 'Punt consultat: {lat}, {lng} · radi {radius}',
    reportError: 'No s’han pogut carregar les dades d’aquest punt.',
    outOfCatalunya: 'Les coordenades seleccionades són fora de Catalunya.',
    absHeading: 'Àrea Bàsica de Salut (ABS)',
    absNotFound: 'No s’ha trobat una ABS assignada per a aquest punt.',
    absCodeLabel: 'Codi ABS',
    absRegionLabel: 'Regió sanitària',
    absSectorLabel: 'Sector sanitari',
    populationLabel: 'Població oficial ({year})',
    population65Label: 'Població de 65+ anys',
    primaryCareHeading: 'Central de Resultats — Atenció Primària',
    primaryCareEmpty: 'Sense indicadors d’atenció primària disponibles per a aquesta ABS.',
    spendingPerCapitaLabel: 'Despesa contractació / hab. ({year})',
    facilitiesHeading: 'Centres sanitaris propers ({count})',
    facilitiesEmpty: 'No hi ha centres sanitaris dins del radi seleccionat.',
    deaHeading: 'Desfibril·ladors (DEA) propers ({count})',
    deaNearestLabel: 'Més proper',
    deaEmpty: 'No hi ha DEA registrats dins del radi seleccionat.',
    deaSpaceFallback: 'Espai públic / equipament',
    waitingListsHeading: "Llistes d'espera oficials",
    waitingListsLink: 'Obre el portal oficial del CatSalut',
    sourcesHeading: 'Fonts oficials i estat (CC BY 4.0)',
    sourceOkLive: 'En línia',
    sourceOkCache: 'Caché',
    sourceStale: 'Caché antiga',
    sourceError: 'No disponible',
    footerDisclaimer:
      'Avís legal: Radar Salut CAT és un visor independent i open-source (CREAWEBES · llicència MIT). No ofereix consell mèdic ni diagnòstics. Fonts oficials Generalitat de Catalunya / CatSalut (CC BY 4.0).',
    cat_cap: 'CAP',
    cat_cuap: 'CUAP / Continuada',
    cat_hospital: 'Hospital',
    cat_sociosanitari: 'Sociosanitari',
    cat_salut_mental: 'Salut mental',
    cat_cas: 'CAS',
    cat_altre: 'Altre centre',
    ind_APDG00101: 'Població assignada',
    ind_APDG00401: 'Despesa contractació EAP',
    ind_APDG00601: 'Visites presencials',
    ind_APDG00701: 'Població assignada i atesa',
    ind_APEE00101: 'Cobertura vacunal infantil',
    ind_APEE00103: 'Cobertura vacunal grip 60+',
    ind_APEE00202: 'Bon control diabetis tipus 2',
    ind_APAD00201: 'Pacients polimedicats (>10)'
  },
  es: {
    pageTitle: 'Radar Salut CAT — Radiografía territorial de salud pública en Catalunya',
    skipToContent: 'Saltar al contenido principal',
    subtitle: 'Indicadores públicos de CAP/ABS, centros sanitarios y desfibriladores (DEA) en Catalunya',
    langGroupLabel: 'Selector de idioma',
    themeDark: 'Oscuro',
    themeLight: 'Claro',
    healthChecking: 'Verificando servicio...',
    healthOk: 'Servicio activo ({mode})',
    healthError: 'Servicio no disponible temporalmente',
    searchHeading: 'Búsqueda territorial',
    regionLabel: 'Región sanitaria',
    allRegions: 'Todas las regiones',
    locationLabel: 'Municipio o ABS de Catalunya',
    selectLocationPlaceholder: 'Selecciona un municipio o ABS...',
    loadingLocations: 'Cargando municipios...',
    locationsLoadError: 'No se pudo cargar el listado de municipios.',
    radiusLabel: 'Radio',
    geolocateButton: 'Mi ubicación',
    geolocateDenied: 'No se pudo obtener la ubicación del navegador.',
    geolocateUnsupported: 'El navegador no admite geolocalización.',
    presetsLabel: 'Zonas rápidas',
    mapHeading: 'Mapa sanitario interactivo',
    mapHint: 'Haz clic en cualquier punto de Catalunya para generar la radiografía territorial.',
    mapAriaLabel: 'Mapa sanitario de Catalunya',
    layersLabel: 'Capas del mapa',
    layerCap: 'CAP',
    layerCuap: 'CUAP / Continuada',
    layerHospital: 'Hospitales',
    layerDea: 'DEA',
    reportHeading: 'Radiografía territorial',
    loadingReport: 'Cargando datos oficiales...',
    reportSummary: 'Punto consultado: {lat}, {lng} · radio {radius}',
    reportError: 'No se pudieron cargar los datos de este punto.',
    outOfCatalunya: 'Las coordenadas seleccionadas están fuera de Catalunya.',
    absHeading: 'Área Básica de Salud (ABS)',
    absNotFound: 'No se encontró una ABS asignada para este punto.',
    absCodeLabel: 'Código ABS',
    absRegionLabel: 'Región sanitaria',
    absSectorLabel: 'Sector sanitario',
    populationLabel: 'Población oficial ({year})',
    population65Label: 'Población de 65+ años',
    primaryCareHeading: 'Central de Resultats — Atención Primaria',
    primaryCareEmpty: 'Sin indicadores de atención primaria disponibles para esta ABS.',
    spendingPerCapitaLabel: 'Gasto contratación / hab. ({year})',
    facilitiesHeading: 'Centros sanitarios cercanos ({count})',
    facilitiesEmpty: 'No hay centros sanitarios dentro del radio seleccionado.',
    deaHeading: 'Desfibriladores (DEA) cercanos ({count})',
    deaNearestLabel: 'Más cercano',
    deaEmpty: 'No hay DEA registrados dentro del radio seleccionado.',
    deaSpaceFallback: 'Espacio público / equipamiento',
    waitingListsHeading: 'Listas de espera oficiales',
    waitingListsLink: 'Abrir el portal oficial del CatSalut',
    sourcesHeading: 'Fuentes oficiales y estado (CC BY 4.0)',
    sourceOkLive: 'En línea',
    sourceOkCache: 'Caché',
    sourceStale: 'Caché antigua',
    sourceError: 'No disponible',
    footerDisclaimer:
      'Aviso legal: Radar Salut CAT es un visor independiente y open-source (CREAWEBES · licencia MIT). No ofrece asesoramiento médico ni diagnósticos. Fuentes oficiales Generalitat de Catalunya / CatSalut (CC BY 4.0).',
    cat_cap: 'CAP',
    cat_cuap: 'CUAP / Continuada',
    cat_hospital: 'Hospital',
    cat_sociosanitari: 'Sociosanitario',
    cat_salut_mental: 'Salud mental',
    cat_cas: 'CAS',
    cat_altre: 'Otro centro',
    ind_APDG00101: 'Población asignada',
    ind_APDG00401: 'Gasto contratación EAP',
    ind_APDG00601: 'Visitas presenciales',
    ind_APDG00701: 'Población asignada y atendida',
    ind_APEE00101: 'Cobertura vacunal infantil',
    ind_APEE00103: 'Cobertura vacunal gripe 60+',
    ind_APEE00202: 'Buen control diabetes tipo 2',
    ind_APAD00201: 'Pacientes polimedicados (>10)'
  }
};

/** Translates a key for the given locale (`ca` or `es`) with simple `{param}` substitution. */
export function t(lang, key, params) {
  const dict = STRINGS[lang] || STRINGS.ca;
  let text = dict[key] || STRINGS.ca[key] || key;
  if (!params) return text;
  for (const [k, v] of Object.entries(params)) {
    text = text.replaceAll(`{${k}}`, String(v));
  }
  return text;
}

/** Applies translations to static DOM elements annotated with `data-i18n*`. */
export function applyStaticTranslations(lang) {
  document.documentElement.lang = lang;
  document.title = t(lang, 'pageTitle');
  for (const node of document.querySelectorAll('[data-i18n]')) {
    const key = node.getAttribute('data-i18n');
    if (key) node.textContent = t(lang, key);
  }
  for (const node of document.querySelectorAll('[data-i18n-placeholder]')) {
    const key = node.getAttribute('data-i18n-placeholder');
    if (key) node.setAttribute('placeholder', t(lang, key));
  }
  for (const node of document.querySelectorAll('[data-i18n-aria-label]')) {
    const key = node.getAttribute('data-i18n-aria-label');
    if (key) node.setAttribute('aria-label', t(lang, key));
  }
}
