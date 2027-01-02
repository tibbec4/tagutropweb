export type Language = 'sv' | 'en';

export const LANGUAGE_STORAGE_KEY = 'tv_language';

export function getTimeLocale(language: Language): string {
  return language === 'en' ? 'en-GB' : 'sv-SE';
}

const PRIOR_VISIT_STORAGE_KEYS = [
  'tv_theme',
  'tv_selected_station',
  'tv_selected_station_sig',
  'tv_recent_stations',
  'tv_filter_stations',
  'tv_filter_enabled',
  'tv_speech_settings',
];

function isBrowserSetToEnglish(): boolean {
  if (typeof navigator === 'undefined') {
    return false;
  }
  const primary =
    (Array.isArray(navigator.languages) ? navigator.languages[0] : undefined) ||
    navigator.language ||
    '';
  return /^en(?:[-_]|$)/i.test(primary.trim());
}

export function getInitialLanguage(): Language {
  try {
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (saved === 'en' || saved === 'sv') {
      return saved;
    }
    const hasVisitedBefore = PRIOR_VISIT_STORAGE_KEYS.some(
      (key) => localStorage.getItem(key) !== null
    );
    if (hasVisitedBefore) {
      return 'sv';
    }
  } catch {
    // Ignore localStorage access errors
  }
  return isBrowserSetToEnglish() ? 'en' : 'sv';
}

export interface TranslationStrings {
  appTitle: string;
  skipToTimetable: string;
  openMenuAria: string;
  menuOpenAria: string;
  menuTitle: string;
  closeMenuAria: string;

  // Section headings in menu
  sectionStation: string;
  sectionDisplay: string;
  sectionSpeech: string;
  sectionStatus: string;
  sectionAbout: string;

  // Station controls
  noStationSelected: string;
  changeStation: string;
  chooseStation: string;
  changeStationFromAria: (name: string) => string;
  findNearestGps: string;
  locatingGps: string;
  findNearestGpsAria: string;
  locatingGpsAria: string;
  filterLabel: string;
  filterSelectedCount: (count: number) => string;
  filterNoneSelected: string;
  filterButtonAria: (count: number) => string;

  // Display controls (Language, Theme, Fullscreen)
  languageLabel: string;
  languageDesc: string;
  languageSv: string;
  languageEn: string;
  darkModeLabel: string;
  darkModeActiveDesc: string;
  lightModeActiveDesc: string;
  darkModeAnnounce: string;
  lightModeAnnounce: string;
  languageChangedAnnounce: (lang: Language) => string;
  fullscreenLabel: string;
  fullscreenActiveDesc: string;
  fullscreenInactiveDesc: string;
  fullscreenUnsupported: string;
  fullscreenError: string;
  fullscreenEnteredAnnounce: string;
  fullscreenExitedAnnounce: string;

  // Speech settings
  speechSectionTitle: string;
  autoSpeakLabel: string;
  autoSpeakDesc: string;
  speechRateLabel: string;
  speechRateValueText: (rate: string) => string;
  testVoiceButton: string;
  testVoiceAria: string;
  testVoiceMessage: (stationName?: string) => string;

  // Realtime status & refresh
  autoRefreshLabel: string;
  autoRefreshInSeconds: (seconds: number) => string;
  autoRefreshProgressAria: string;
  refreshNowButton: string;
  refreshingDataButton: string;
  refreshNowAria: string;
  refreshingDataAria: string;

  // About
  aboutVersion: (version: string) => string;
  aboutDataSource: string;

  // Station header
  trafficStatusSrPrefix: string;
  loadingTrafficStatus: string;
  signatureSr: (sig: string) => string;

  // Active filter bar
  stationFilterRegionAria: string;
  filterLegend: string;
  filterActiveLabel: string;
  filterAppliesToDepartures: string;
  filterDescriptionSr: (count: number, names: string) => string;
  filterEnabledAnnounce: (count: number) => string;
  filterEnabledEmptyAnnounce: string;
  filterDisabledAnnounce: string;
  filterDisabledAllAnnounce: string;

  // Mode tabs
  modeSectionAria: string;
  modeTablistAria: string;
  departures: string;
  arrivals: string;
  departuresLower: string;
  arrivalsLower: string;
  showingNowAnnounce: (typeLabel: string, stationName: string) => string;

  // Connection status banner
  connectionBannerAria: string;
  connectionSimulatedMsg: string;
  connectionLostMsg: string;
  lastUpdatedAt: (time: string) => string;
  retryConnectionAria: string;
  retryingLabel: string;
  retryLabel: string;
  connectionSimulatedAnnounce: string;
  connectionLostAnnounce: string;
  connectionRestoredAnnounce: string;

  // Welcome view
  welcomeAnnounce: string;
  welcomeTitle: string;
  welcomeBody: string;
  findMyStation: string;
  findMyStationAria: string;
  locatingStationAria: string;
  usesDeviceLocationHint: string;
  chooseStationManually: string;
  quickHubsIntro: string;
  quickHubsAria: string;
  geolocationUnsupported: string;
  geolocationDenied: string;
  geolocationFailed: string;

  // Station dialog
  searchStationLabel: string;
  searchStationPlaceholder: string;
  clearSearchAria: string;
  stationAutocompleteStatus: (count: number) => string;
  recentStationsHeading: string;
  clearRecentAria: string;
  clearButton: string;
  currentStationSuffix: string;
  selectRecentStationAria: (name: string, sig: string, isCurrent: boolean) => string;
  searchResultsLabel: (count: number) => string;
  hubsAndStationsLabel: string;
  suggestedStationsAria: string;
  noStationFoundFor: (query: string) => string;
  stationOptionAria: (name: string, sig: string, isSelected: boolean) => string;
  cancelButton: string;
  okButton: string;
  closeButton: string;

  // Filter dialog
  filterDialogDesc: (count: number) => string;
  closeFilterDialogAria: string;
  searchAllStationsSr: string;
  searchInListPlaceholder: string;
  filterCountLive: (actionStatus: string, visibleCount: number, selectedCount: number) => string;
  clearedAllStationsStatus: string;
  noStationMatches: (query: string) => string;
  allStationsAria: string;

  // Train board
  noTrainsFoundTitle: (isDeparture: boolean) => string;
  noTrainsFilteredBody: (stationName: string) => string;
  noTrainsBody: (stationName: string) => string;
  loadingBoardSr: (isDeparture: boolean, stationName: string) => string;
  refreshingBoardSr: (isDeparture: boolean, stationName: string) => string;
  boardListAria: (isDeparture: boolean, stationName: string) => string;
  unknownLabel: string;
  fromPrefix: (location: string) => string;
  trackPrefix: string;
  cancelledDeparture: string;
  cancelledArrival: string;
  cancelledFallbackReason: string;
  srDepartureAt: (time: string) => string;
  srArrivalAt: (time: string) => string;
  srNewEstimatedTime: (time: string, delayMinutes: number) => string;
  srToPrefix: (location: string) => string;
  srFromPrefix: (location: string) => string;
  srViaPrefix: (via: string) => string;
  srTrack: (track: string) => string;
  srTrackUnassigned: string;
  srCancelled: string;
  srTrackChanged: string;
  srPreviousTrack: (track: string) => string;
  srActivateForRoute: string;

  // Train route dialog
  trainFallbackPrefix: (num: string) => string;
  routeDialogCloseAria: string;
  routeLoadingText: string;
  routeFetchError: string;
  routeNoStops: string;
  routeLoadedSr: (count: number, trainIdent: string, positionSummary: string) => string;
  routeTableCaption: (trainIdent: string) => string;
  colStation: string;
  colArrival: string;
  colDeparture: string;
  colTrack: string;
  srSelectedStation: string;
  srPassed: string;
  badgeHereNow: string;
  badgeNext: string;
  badgeCancelled: string;
  srNoArrival: string;
  srNoDeparture: string;
  srScheduledArrival: (time: string) => string;
  srScheduledDeparture: (time: string) => string;
  srNoTrackAssigned: string;
  posRegionAria: string;
  posEyebrowInTransit: string;
  posEyebrowAtStation: string;
  posEyebrowArrived: string;
  posEyebrowCanceled: string;
  posEyebrowNotDeparted: string;

  // Train route map
  mapZoomInTitle: string;
  mapZoomOutTitle: string;
  mapAriaLabel: (trainIdent: string) => string;
  mapHeading: string;
  mapLegendTrainPos: string;
  mapLegendSelectedStation: string;
  mapLegendStartEnd: string;
  mapLegendStop: string;
  mapPopupArr: string;
  mapPopupDep: string;
  mapPopupTrack: string;
  mapPopupCancelled: string;
  mapPopupSelectedStation: string;
  mapPopupPass: string;
  mapSummaryRange: (trainIdent: string, start: string, end: string, count: number) => string;
  mapSummarySingle: (trainIdent: string, name: string) => string;
}

const SV_TRANSLATIONS: TranslationStrings = {
  appTitle: 'Talande tågtavla',
  skipToTimetable: 'Hoppa direkt till tidtabellen',
  openMenuAria: 'Öppna meny med stationsval och inställningar',
  menuOpenAria: 'Meny öppen',
  menuTitle: 'Meny & Inställningar',
  closeMenuAria: 'Stäng meny',

  sectionStation: 'Station',
  sectionDisplay: 'Visning',
  sectionSpeech: 'Röst & Tal (Svenskt tal)',
  sectionStatus: 'Realtidsstatus',
  sectionAbout: 'Om',

  noStationSelected: 'Ingen station vald',
  changeStation: 'Byt station',
  chooseStation: 'Välj station',
  changeStationFromAria: (name) => `Byt station från ${name}`,
  findNearestGps: 'Hitta närmaste station (GPS)',
  locatingGps: 'Söker närmaste station...',
  findNearestGpsAria: 'Hitta och välj närmaste station med GPS',
  locatingGpsAria: 'Söker närmaste station via GPS...',
  filterLabel: 'Filter',
  filterSelectedCount: (count) => `${count} valda`,
  filterNoneSelected: 'Inga valda',
  filterButtonAria: (count) =>
    `Filter, ${count > 0 ? `${count} stationer valda` : 'inga stationer valda'}. Öppnar filterdialogruta.`,

  languageLabel: 'Språk',
  languageDesc: 'Välj språk för gränssnitt och avvikelser',
  languageSv: 'Svenska',
  languageEn: 'English',
  darkModeLabel: 'Mörkt läge',
  darkModeActiveDesc: 'Mörkt tema aktivt (växla till ljust läge)',
  lightModeActiveDesc: 'Ljust tema aktivt (växla till mörkt läge)',
  darkModeAnnounce: 'Mörkt läge aktiverat.',
  lightModeAnnounce: 'Ljust läge aktiverat.',
  languageChangedAnnounce: (lang) =>
    lang === 'en' ? 'Language changed to English.' : 'Språk ändrat till svenska.',
  fullscreenLabel: 'Fullskärmsläge',
  fullscreenActiveDesc: 'Tågtavlan visas i fullskärm',
  fullscreenInactiveDesc: 'Visa tågtavlan över hela skärmen',
  fullscreenUnsupported: 'Fullskärmsläge stöds inte av den här webbläsaren.',
  fullscreenError: 'Kunde inte aktivera fullskärmsläge (kan vara blockerat av webbläsare eller inbäddad vy).',
  fullscreenEnteredAnnounce: 'Fullskärmsläge aktiverat.',
  fullscreenExitedAnnounce: 'Fullskärmsläge avslutat.',

  speechSectionTitle: 'Röst & Tal (Svenskt tal)',
  autoSpeakLabel: 'Automatisk uppläsning',
  autoSpeakDesc: 'Ropa ut nya förseningar och spårändringar automatiskt',
  speechRateLabel: 'Talhastighet',
  speechRateValueText: (rate) => `${rate} gånger normal hastighet`,
  testVoiceButton: 'Provlyssna röst',
  testVoiceAria: 'Provlyssna svensk röstannonsering',
  testVoiceMessage: (stationName) =>
    stationName
      ? `Välkommen till talande tågtavla för ${stationName}. Detta är ett rösttest.`
      : 'Välkommen till talande tågtavla. Detta är ett rösttest.',

  autoRefreshLabel: 'Automatisk uppdatering:',
  autoRefreshInSeconds: (seconds) => `om ${seconds} sekunder`,
  autoRefreshProgressAria: 'Tid till nästa automatiska uppdatering',
  refreshNowButton: 'Uppdatera tågtavla nu',
  refreshingDataButton: 'Hämtar data...',
  refreshNowAria: 'Uppdatera tågtavla manuellt från Trafikverket',
  refreshingDataAria: 'Hämtar data från Trafikverket...',

  aboutVersion: (version) => `Version ${version}`,
  aboutDataSource:
    'Avgångar, ankomster, spårändringar och trafikmeddelanden hämtas från Trafikverkets öppna API.',

  trafficStatusSrPrefix: 'Trafikstatus: ',
  loadingTrafficStatus: 'Läser trafikstatus...',
  signatureSr: (sig) => `Signatur ${sig}`,

  stationFilterRegionAria: 'Stationsfilter',
  filterLegend: 'Filter',
  filterActiveLabel: 'Aktivt',
  filterAppliesToDepartures: '(gäller avgångar)',
  filterDescriptionSr: (count, names) =>
    `Filtrerar avgångar efter ${count} valda stationer: ${names}.`,
  filterEnabledAnnounce: (count) => `Filter aktiverat för ${count} valda stationer.`,
  filterEnabledEmptyAnnounce: 'Filter aktiverat, men inga stationer är valda ännu.',
  filterDisabledAnnounce: 'Filter inaktiverat.',
  filterDisabledAllAnnounce: 'Filter inaktiverat. Visar alla avgångar.',

  modeSectionAria: 'Trafikslag',
  modeTablistAria: 'Välj mellan avgångar och ankomster',
  departures: 'Avgångar',
  arrivals: 'Ankomster',
  departuresLower: 'avgångar',
  arrivalsLower: 'ankomster',
  showingNowAnnounce: (typeLabel, stationName) => `Visar nu ${typeLabel} för ${stationName}.`,

  connectionBannerAria: 'Anslutningsstatus',
  connectionSimulatedMsg: 'Kunde inte nå Trafikverkets API – visad data är inte i realtid.',
  connectionLostMsg: 'Anslutningen till Trafikverkets API har förlorats – visad data är inte i realtid.',
  lastUpdatedAt: (time) => `Senast uppdaterad ${time}`,
  retryConnectionAria: 'Försök återansluta till Trafikverkets API',
  retryingLabel: 'Försöker...',
  retryLabel: 'Försök igen',
  connectionSimulatedAnnounce: 'Kunde inte nå Trafikverkets API. Visad data är inte i realtid.',
  connectionLostAnnounce: 'Anslutningen till Trafikverkets API har förlorats. Visad data är inte i realtid.',
  connectionRestoredAnnounce: 'Anslutningen till Trafikverkets API är återställd. Visar nu data i realtid.',

  welcomeAnnounce: 'Välkommen till Talande tågtavla. Välj din station för att börja.',
  welcomeTitle: 'Hitta din tågstation',
  welcomeBody:
    'Få realtidsinformation om avgångar, ankomster, spårändringar och förseningar direkt från närmaste station.',
  findMyStation: 'Hitta min station',
  findMyStationAria: 'Hitta min station med hjälp av din nuvarande plats',
  locatingStationAria: 'Söker närmaste station via geolokalisering...',
  usesDeviceLocationHint: 'Använder enhetens plats för att välja stationen närmast dig.',
  chooseStationManually: 'Välj station manuellt',
  quickHubsIntro: 'Eller börja direkt med en större knutpunkt:',
  quickHubsAria: 'Större knutpunkter',
  geolocationUnsupported: 'Geolokalisering stöds inte av din webbläsare.',
  geolocationDenied: 'Platsbehörighet nekades. Välj en station manuellt istället.',
  geolocationFailed: 'Kunde inte läsa av din position. Försök igen eller välj station manuellt.',

  searchStationLabel: 'Sök station',
  searchStationPlaceholder: 'Skriv stationsnamn (t.ex. Göteborg, Uppsala)...',
  clearSearchAria: 'Rensa sökfält',
  stationAutocompleteStatus: (count) =>
    count === 0
      ? 'Inga stationer matchar sökningen.'
      : `${count} stationer visas. Använd piltangenterna eller tryck på en station för att välja.`,
  recentStationsHeading: 'Nyligen besökta stationer',
  clearRecentAria: 'Rensa nyligen besökta stationer',
  clearButton: 'Rensa',
  currentStationSuffix: ', nuvarande station',
  selectRecentStationAria: (name, sig, isCurrent) =>
    `${name}, signatur ${sig}${isCurrent ? ', nuvarande station' : ''}. Välj nyligen besökt station.`,
  searchResultsLabel: (count) => `Sökresultat (${count})`,
  hubsAndStationsLabel: 'Knutpunkter & stationer',
  suggestedStationsAria: 'Föreslagna stationer',
  noStationFoundFor: (query) => `Ingen station hittades för “${query}”`,
  stationOptionAria: (name, sig, isSelected) =>
    `${name}, signatur ${sig}${isSelected ? ', nuvarande station' : ''}`,
  cancelButton: 'Avbryt',
  okButton: 'Ok',
  closeButton: 'Stäng',

  filterDialogDesc: (count) =>
    `Visa avgångar som passerar någon av valda stationer (${count} valda)`,
  closeFilterDialogAria: 'Stäng filterdialog',
  searchAllStationsSr: 'Sök bland alla stationer',
  searchInListPlaceholder: 'Sök station i listan...',
  filterCountLive: (actionStatus, visibleCount, selectedCount) =>
    `${actionStatus ? `${actionStatus} ` : ''}${visibleCount} stationer visas. ${selectedCount} valda.`,
  clearedAllStationsStatus: 'Alla valda stationer rensades.',
  noStationMatches: (query) => `Ingen station matchar “${query}”`,
  allStationsAria: 'Alla stationer',

  noTrainsFoundTitle: (isDeparture) =>
    `Inga ${isDeparture ? 'avgångar' : 'ankomster'} hittades`,
  noTrainsFilteredBody: (stationName) =>
    `Inga avgångar från ${stationName} passerar någon av de valda filterstationerna just nu.`,
  noTrainsBody: (stationName) =>
    `Det finns inga schemalagda tåg just nu vid ${stationName}.`,
  loadingBoardSr: (isDeparture, stationName) =>
    `Laddar ${isDeparture ? 'avgångar' : 'ankomster'} för ${stationName}...`,
  refreshingBoardSr: (isDeparture, stationName) =>
    `Uppdaterar ${isDeparture ? 'avgångar' : 'ankomster'} för ${stationName}...`,
  boardListAria: (isDeparture, stationName) =>
    `${isDeparture ? 'Tågavgångar' : 'Tågankomster'} vid ${stationName}`,
  unknownLabel: 'Okänd',
  fromPrefix: (location) => `Från ${location}`,
  trackPrefix: 'Spår: ',
  cancelledDeparture: 'INSTÄLLD AVGÅNG',
  cancelledArrival: 'INSTÄLLD ANKOMST',
  cancelledFallbackReason: 'Resande hänvisas till nästa avgång eller operatörens kundtjänst.',
  srDepartureAt: (time) => `Avgång klockan ${time}`,
  srArrivalAt: (time) => `Ankomst klockan ${time}`,
  srNewEstimatedTime: (time, delayMinutes) =>
    `ny beräknad tid klockan ${time}, plus ${delayMinutes} minuter`,
  srToPrefix: (location) => `till ${location}`,
  srFromPrefix: (location) => `från ${location}`,
  srViaPrefix: (via) => `via ${via}`,
  srTrack: (track) => `spår ${track}`,
  srTrackUnassigned: 'spår ej angivet',
  srCancelled: 'Inställd',
  srTrackChanged: 'Spårändrat',
  srPreviousTrack: (track) => `, tidigare spår ${track}`,
  srActivateForRoute: 'Aktivera för att visa alla stationer tåget passerar.',

  trainFallbackPrefix: (num) => `Tåg ${num}`,
  routeDialogCloseAria: 'Stäng dialogruta',
  routeLoadingText: 'Hämtar stationer längs sträckan...',
  routeFetchError: 'Kunde inte hämta tågets stationer just nu.',
  routeNoStops: 'Inga stationer hittades för detta tåg.',
  routeLoadedSr: (count, trainIdent, positionSummary) =>
    `Visar ${count} stationer för ${trainIdent}. ${positionSummary}`,
  routeTableCaption: (trainIdent) =>
    `Stationer som ${trainIdent} passerar med ankomst, avgång och spår`,
  colStation: 'Station',
  colArrival: 'Ankomst',
  colDeparture: 'Avgång',
  colTrack: 'Spår',
  srSelectedStation: ' (vald station)',
  srPassed: ' (passerad)',
  badgeHereNow: 'Här nu',
  badgeNext: 'Nästa',
  badgeCancelled: 'Inställd',
  srNoArrival: 'Ingen ankomst',
  srNoDeparture: 'Ingen avgång',
  srScheduledArrival: (time) => `Ordinarie ankomst ${time}, ny beräknad tid `,
  srScheduledDeparture: (time) => `Ordinarie avgång ${time}, ny beräknad tid `,
  srNoTrackAssigned: 'Inget spår angivet',
  posRegionAria: 'Var tåget befinner sig',
  posEyebrowInTransit: 'Tågets position',
  posEyebrowAtStation: 'Står vid station',
  posEyebrowArrived: 'Ankommet',
  posEyebrowCanceled: 'Inställt',
  posEyebrowNotDeparted: 'Ej avgått',

  mapZoomInTitle: 'Zooma in',
  mapZoomOutTitle: 'Zooma ut',
  mapAriaLabel: (trainIdent) => `Interaktiv karta över färdväg för ${trainIdent}`,
  mapHeading: 'Färdväg på karta',
  mapLegendTrainPos: 'Tågets position',
  mapLegendSelectedStation: 'Vald station',
  mapLegendStartEnd: 'Start/Mål',
  mapLegendStop: 'Uppehåll',
  mapPopupArr: 'Ank',
  mapPopupDep: 'Avg',
  mapPopupTrack: 'Spår',
  mapPopupCancelled: 'Inställd',
  mapPopupSelectedStation: ' (Vald station)',
  mapPopupPass: 'Passage',
  mapSummaryRange: (trainIdent, start, end, count) =>
    `Karta över ${trainIdent} från ${start} till ${end} via ${count} stationer.`,
  mapSummarySingle: (trainIdent, name) => `Karta för ${trainIdent} vid ${name}.`,
};

const EN_TRANSLATIONS: TranslationStrings = {
  appTitle: 'Talking Train Board',
  skipToTimetable: 'Skip straight to the timetable',
  openMenuAria: 'Open menu with station selection and settings',
  menuOpenAria: 'Menu open',
  menuTitle: 'Menu & Settings',
  closeMenuAria: 'Close menu',

  sectionStation: 'Station',
  sectionDisplay: 'Display',
  sectionSpeech: 'Voice & Speech (English)',
  sectionStatus: 'Live status',
  sectionAbout: 'About',

  noStationSelected: 'No station selected',
  changeStation: 'Change station',
  chooseStation: 'Choose station',
  changeStationFromAria: (name) => `Change station from ${name}`,
  findNearestGps: 'Find nearest station (GPS)',
  locatingGps: 'Finding nearest station...',
  findNearestGpsAria: 'Find and select the nearest station using GPS',
  locatingGpsAria: 'Finding nearest station via GPS...',
  filterLabel: 'Filter',
  filterSelectedCount: (count) => `${count} selected`,
  filterNoneSelected: 'None selected',
  filterButtonAria: (count) =>
    `Filter, ${count > 0 ? `${count} stations selected` : 'no stations selected'}. Opens filter dialog.`,

  languageLabel: 'Language',
  languageDesc: 'Choose language for interface and disruptions',
  languageSv: 'Svenska',
  languageEn: 'English',
  darkModeLabel: 'Dark mode',
  darkModeActiveDesc: 'Dark theme active (switch to light mode)',
  lightModeActiveDesc: 'Light theme active (switch to dark mode)',
  darkModeAnnounce: 'Dark mode enabled.',
  lightModeAnnounce: 'Light mode enabled.',
  languageChangedAnnounce: (lang) =>
    lang === 'en' ? 'Language changed to English.' : 'Språk ändrat till svenska.',
  fullscreenLabel: 'Fullscreen mode',
  fullscreenActiveDesc: 'The train board is shown in fullscreen',
  fullscreenInactiveDesc: 'Show the train board across the entire screen',
  fullscreenUnsupported: 'Fullscreen mode is not supported by this browser.',
  fullscreenError: 'Could not enable fullscreen mode (may be blocked by browser or embedded view).',
  fullscreenEnteredAnnounce: 'Fullscreen mode enabled.',
  fullscreenExitedAnnounce: 'Fullscreen mode exited.',

  speechSectionTitle: 'Voice & Speech (English)',
  autoSpeakLabel: 'Auto-announce',
  autoSpeakDesc: 'Automatically announce new delays and platform changes',
  speechRateLabel: 'Speech rate',
  speechRateValueText: (rate) => `${rate} times normal speed`,
  testVoiceButton: 'Test voice',
  testVoiceAria: 'Preview English voice announcement',
  testVoiceMessage: (stationName) =>
    stationName
      ? `Welcome to the talking train board for ${stationName}. This is a voice test.`
      : 'Welcome to the talking train board. This is a voice test.',

  autoRefreshLabel: 'Auto-refresh:',
  autoRefreshInSeconds: (seconds) => `in ${seconds} seconds`,
  autoRefreshProgressAria: 'Time until next automatic refresh',
  refreshNowButton: 'Refresh board now',
  refreshingDataButton: 'Fetching data...',
  refreshNowAria: 'Manually refresh the train board from Trafikverket',
  refreshingDataAria: 'Fetching data from Trafikverket...',

  aboutVersion: (version) => `Version ${version}`,
  aboutDataSource:
    'Departures, arrivals, platform changes and traffic messages are fetched from Trafikverket Open API.',

  trafficStatusSrPrefix: 'Traffic status: ',
  loadingTrafficStatus: 'Loading traffic status...',
  signatureSr: (sig) => `Code ${sig}`,

  stationFilterRegionAria: 'Station filter',
  filterLegend: 'Filter',
  filterActiveLabel: 'Active',
  filterAppliesToDepartures: '(applies to departures)',
  filterDescriptionSr: (count, names) =>
    `Filters departures by ${count} selected stations: ${names}.`,
  filterEnabledAnnounce: (count) => `Filter enabled for ${count} selected stations.`,
  filterEnabledEmptyAnnounce: 'Filter enabled, but no stations are selected yet.',
  filterDisabledAnnounce: 'Filter disabled.',
  filterDisabledAllAnnounce: 'Filter disabled. Showing all departures.',

  modeSectionAria: 'Service type',
  modeTablistAria: 'Choose between departures and arrivals',
  departures: 'Departures',
  arrivals: 'Arrivals',
  departuresLower: 'departures',
  arrivalsLower: 'arrivals',
  showingNowAnnounce: (typeLabel, stationName) => `Now showing ${typeLabel} for ${stationName}.`,

  connectionBannerAria: 'Connection status',
  connectionSimulatedMsg: 'Could not reach Trafikverket API – displayed data is not real-time.',
  connectionLostMsg: 'Connection to Trafikverket API was lost – displayed data is not real-time.',
  lastUpdatedAt: (time) => `Last updated ${time}`,
  retryConnectionAria: 'Retry connecting to Trafikverket API',
  retryingLabel: 'Retrying...',
  retryLabel: 'Try again',
  connectionSimulatedAnnounce: 'Could not reach Trafikverket API. Displayed data is not real-time.',
  connectionLostAnnounce: 'Connection to Trafikverket API was lost. Displayed data is not real-time.',
  connectionRestoredAnnounce: 'Connection to Trafikverket API has been restored. Now showing live data.',

  welcomeAnnounce: 'Welcome to Talking Train Board. Select your station to get started.',
  welcomeTitle: 'Find your train station',
  welcomeBody:
    'Get real-time departures, arrivals, platform changes and delays straight from your nearest station.',
  findMyStation: 'Find my station',
  findMyStationAria: 'Find my station using your current location',
  locatingStationAria: 'Finding nearest station via geolocation...',
  usesDeviceLocationHint: 'Uses your device location to pick the station closest to you.',
  chooseStationManually: 'Choose station manually',
  quickHubsIntro: 'Or start directly with a major hub:',
  quickHubsAria: 'Major hubs',
  geolocationUnsupported: 'Geolocation is not supported by your browser.',
  geolocationDenied: 'Location permission was denied. Please choose a station manually instead.',
  geolocationFailed: 'Could not determine your location. Try again or select a station manually.',

  searchStationLabel: 'Search station',
  searchStationPlaceholder: 'Type station name (e.g. Göteborg, Uppsala)...',
  clearSearchAria: 'Clear search field',
  stationAutocompleteStatus: (count) =>
    count === 0
      ? 'No stations match your search.'
      : `${count} stations shown. Use the arrow keys or select a station.`,
  recentStationsHeading: 'Recently visited stations',
  clearRecentAria: 'Clear recently visited stations',
  clearButton: 'Clear',
  currentStationSuffix: ', current station',
  selectRecentStationAria: (name, sig, isCurrent) =>
    `${name}, code ${sig}${isCurrent ? ', current station' : ''}. Select recently visited station.`,
  searchResultsLabel: (count) => `Search results (${count})`,
  hubsAndStationsLabel: 'Hubs & stations',
  suggestedStationsAria: 'Suggested stations',
  noStationFoundFor: (query) => `No station found for “${query}”`,
  stationOptionAria: (name, sig, isSelected) =>
    `${name}, code ${sig}${isSelected ? ', current station' : ''}`,
  cancelButton: 'Cancel',
  okButton: 'OK',
  closeButton: 'Close',

  filterDialogDesc: (count) =>
    `Show departures calling at any of the selected stations (${count} selected)`,
  closeFilterDialogAria: 'Close filter dialog',
  searchAllStationsSr: 'Search all stations',
  searchInListPlaceholder: 'Search station in list...',
  filterCountLive: (actionStatus, visibleCount, selectedCount) =>
    `${actionStatus ? `${actionStatus} ` : ''}${visibleCount} stations shown. ${selectedCount} selected.`,
  clearedAllStationsStatus: 'All selected stations cleared.',
  noStationMatches: (query) => `No station matches “${query}”`,
  allStationsAria: 'All stations',

  noTrainsFoundTitle: (isDeparture) =>
    `No ${isDeparture ? 'departures' : 'arrivals'} found`,
  noTrainsFilteredBody: (stationName) =>
    `No departures from ${stationName} call at any of the selected filter stations right now.`,
  noTrainsBody: (stationName) =>
    `There are no scheduled trains at ${stationName} right now.`,
  loadingBoardSr: (isDeparture, stationName) =>
    `Loading ${isDeparture ? 'departures' : 'arrivals'} for ${stationName}...`,
  refreshingBoardSr: (isDeparture, stationName) =>
    `Refreshing ${isDeparture ? 'departures' : 'arrivals'} for ${stationName}...`,
  boardListAria: (isDeparture, stationName) =>
    `Train ${isDeparture ? 'departures' : 'arrivals'} at ${stationName}`,
  unknownLabel: 'Unknown',
  fromPrefix: (location) => `From ${location}`,
  trackPrefix: 'Track: ',
  cancelledDeparture: 'CANCELLED DEPARTURE',
  cancelledArrival: 'CANCELLED ARRIVAL',
  cancelledFallbackReason: 'Passengers are advised to take the next service or contact the operator.',
  srDepartureAt: (time) => `Departure at ${time}`,
  srArrivalAt: (time) => `Arrival at ${time}`,
  srNewEstimatedTime: (time, delayMinutes) =>
    `new estimated time ${time}, plus ${delayMinutes} minutes`,
  srToPrefix: (location) => `to ${location}`,
  srFromPrefix: (location) => `from ${location}`,
  srViaPrefix: (via) => `via ${via}`,
  srTrack: (track) => `track ${track}`,
  srTrackUnassigned: 'track not assigned',
  srCancelled: 'Cancelled',
  srTrackChanged: 'Platform changed',
  srPreviousTrack: (track) => `, previously track ${track}`,
  srActivateForRoute: 'Activate to view all stations this train calls at.',

  trainFallbackPrefix: (num) => `Train ${num}`,
  routeDialogCloseAria: 'Close dialog',
  routeLoadingText: 'Loading stations along the route...',
  routeFetchError: 'Could not load the stations for this train right now.',
  routeNoStops: 'No stations were found for this train.',
  routeLoadedSr: (count, trainIdent, positionSummary) =>
    `Showing ${count} stations for ${trainIdent}. ${positionSummary}`,
  routeTableCaption: (trainIdent) =>
    `Stations called at by ${trainIdent} with arrival, departure and track`,
  colStation: 'Station',
  colArrival: 'Arrival',
  colDeparture: 'Departure',
  colTrack: 'Track',
  srSelectedStation: ' (selected station)',
  srPassed: ' (passed)',
  badgeHereNow: 'Here now',
  badgeNext: 'Next',
  badgeCancelled: 'Cancelled',
  srNoArrival: 'No arrival',
  srNoDeparture: 'No departure',
  srScheduledArrival: (time) => `Scheduled arrival ${time}, new estimated time `,
  srScheduledDeparture: (time) => `Scheduled departure ${time}, new estimated time `,
  srNoTrackAssigned: 'No track assigned',
  posRegionAria: 'Current train position',
  posEyebrowInTransit: 'Train position',
  posEyebrowAtStation: 'At station',
  posEyebrowArrived: 'Arrived',
  posEyebrowCanceled: 'Cancelled',
  posEyebrowNotDeparted: 'Not departed',

  mapZoomInTitle: 'Zoom in',
  mapZoomOutTitle: 'Zoom out',
  mapAriaLabel: (trainIdent) => `Interactive route map for ${trainIdent}`,
  mapHeading: 'Route map',
  mapLegendTrainPos: 'Train position',
  mapLegendSelectedStation: 'Selected station',
  mapLegendStartEnd: 'Origin/Destination',
  mapLegendStop: 'Stop',
  mapPopupArr: 'Arr',
  mapPopupDep: 'Dep',
  mapPopupTrack: 'Track',
  mapPopupCancelled: 'Cancelled',
  mapPopupSelectedStation: ' (Selected station)',
  mapPopupPass: 'Passing',
  mapSummaryRange: (trainIdent, start, end, count) =>
    `Map of ${trainIdent} from ${start} to ${end} via ${count} stations.`,
  mapSummarySingle: (trainIdent, name) => `Map for ${trainIdent} at ${name}.`,
};

export const TRANSLATIONS: Record<Language, TranslationStrings> = {
  sv: SV_TRANSLATIONS,
  en: EN_TRANSLATIONS,
};

export function getTranslations(language: Language): TranslationStrings {
  return TRANSLATIONS[language];
}
