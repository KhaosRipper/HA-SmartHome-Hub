/* ---------- Neutrales Start-Gerüst für Neuinstallationen ---------- */
const EMPTY_CONFIG = {
  language: "auto",
  sidebarTitle: "Smart Home Hub",
  sidebarIcon: "mdi:home-automation",
  title: "Smart Home",
  subtitle: "Home Assistant",
  userName: "",
  role: "Bewohner",
  showDateTime: true,
  dateTimeSize: 13,
  dateTimeLocale: "de-DE",
  dateTimeTimeZone: "Europe/Berlin",
  greetingEntity: "",
  greetingIgnore: ["bereit"],
  go2rtcHost: "",

  kioskMode: false,
  hideSystemLinks: false,
  pinCode: "",
  pinProtect: {
    editor: true,
    systemLinks: true,
    kioskExit: true,
    doorUnlock: false
  },

  theme: {
    bg: "#080912",
    acc: "#7c6cf0",
    acc2: "#a99bff",
    ok: "#34d399",
    warn: "#f59e0b",
    cool: "#38bdf8",
    greetingColor: "",
    nameColor: "",
    activityColor: "",
    dateTimeColor: "",
    performanceMode: false,
    uiStyle: "classic"
  },

  dashboardLayoutMode: "columns",
  dashboardColRatio: "",

  systemLinks: [
    { label: "Geräte",        icon: "devices",  path: "/config/devices/dashboard" },
    { label: "Automationen",  icon: "auto",     path: "/config/automation/dashboard" },
    { label: "Energie",       icon: "bolt",     path: "/energy" },
    { label: "Sicherheit",    icon: "shield",   path: "/logbook" },
    { label: "Szenen",        icon: "scenes",   path: "/config/scene/dashboard" },
    { label: "Skripte",       icon: "cal",      path: "/config/script/dashboard" },
    { label: "Einstellungen", icon: "settings", path: "/config/dashboard" }
  ],

  headerBadgeItems: [],

  calendars: {
    weatherEntity: "",
    familyEntities: [],
    trashEntities: [],
    calendarHomeStyle: "agenda",
    calendarPageStyle: "apple"
  },
  calendarHomeStyle: "agenda",
  calendarPageStyle: "apple",

  alerts: [],
  routines: [],
  presence: { show: false, members: [] },
  ventilation: { show: false, showOpenTimer: true, openWarnMinutes: 10, warnOutdoorTempThreshold: 12, outdoorTemp: "", outdoorHum: "", rooms: [] },
  batteryForecast: { show: false, capacityKwh: 10, minSoC: 5, maxSoC: 100, defaultBaseLoad: 450, socEntity: "", chargePowerEntity: "", dischargePowerEntity: "", housePowerEntity: "", pvPowerEntity: "" },
  energyPrices: { show: false, title: "Dynamische Strompreise", entity: "", priceUnit: "Cent", cheapThreshold: 20, expensiveThreshold: 32 },
  wallbox: { show: false, title: "Wallbox", socEntity: "", powerEntity: "", statusEntity: "", modeEntity: "" },
  appliances: { show: false, title: "Haushaltsgeräte", items: [] },
  screensaver: { show: true, timeoutMins: 3 },
  bellPopup: { show: false, behavior: "popup", pageFilter: "all", allowedPages: ["dashboard", "kameras"], triggerHoldSeconds: 10, triggerEntity: "", cameraEntity: "", title: "Türklingel", durationSec: 30 },
  systemHealth: { show: false, title: "Server & Docker", cpu: "", ram: "", disk: "", temp: "", containers: [] },
  mediaHub: {
    show: false,
    title: "Media Hub",
    profile: "free_direct",
    players: [],
    defaultPlayer: "",
    providers: {
      radio: { enabled: true, liveSearch: true },
      ytube_free: { enabled: false, entity: "" },
      local_library: { enabled: false, entity: "" },
      direct_url: { enabled: true },
      spotify: { enabled: false, mode: "spotifyplus", entity: "" },
      music_assistant: { enabled: false, configEntryId: "" }
    },
    multiroom: {
      enabled: true,
      groupablePlayers: [],
      presets: []
    },
    radioFavorites: [],
    search: {
      scope: "active_tab",
      mediaTypes: ["track", "artist", "album", "radio"]
    },
    ui: {
      density: "standard",
      tabSwipe: true,
      trackSwipe: false,
      searchPosition: "below_tabs",
      searchStyle: "full",
      playerSelectorStyle: "pills",
      volumeStyle: "slider",
      showCoverArt: true,
      radioGridCols: 2
    }
  },

  powerFlow: [],

  webrtcCameras: [],
  covers: [],
  deviceTabs: [
    { id: "geraete", name: "Geräte" },
    { id: "covers",  name: "Rolläden" }
  ],
  rooms: [
    {
      name: "Home",
      image: "",
      color: "#2a2370",
      webrtc: "",
      camera: "",
      showLiveBadge: true,
      camButtons: [],
      chips: []
    }
  ],
  devices: [],
  climate: { title: "Raumklima", label: "Hauptbereich", entity: "", min: 16, max: 30, step: 0.5 },

  weather: {
    showCard: true,
    title: "Wetter",
    label: "Zuhause",
    entity: "",
    tempEntity: "",
    tempUnit: "°C",
    showForecast: true,
    showRainTimeline: true,
    rainEntity: "",
    forecastTitle: "Wettervorhersage · 7 Tage",
    forecastEntity: "",
    items: [
      { label: "Luftfeuchtigkeit", entity: "", attr: "humidity",      unit: "%",    icon: "drop",   decimals: 0 },
      { label: "Wind",             entity: "", attr: "wind_speed",    unit: "km/h", icon: "fan",    decimals: 1 },
      { label: "Luftdruck",        entity: "", attr: "pressure",      unit: "hPa",  icon: "thermo", decimals: 0 },
      { label: "Niederschlag",     entity: "", attr: "precipitation", unit: "mm",   icon: "drop",   decimals: 1 }
    ]
  },

  climateRooms: [],
  metrics: [],
  security: {
    lock: "",
    locks: [],
    windows: [],
    cameras: []
  },
  favorites: [],
  lights: [],

  customPages: [
    {
      id: "kalender",
      label: "Kalender",
      icon: "calendar",
      eyebrow: "Termine & Abholungen",
      title: "Kalender",
      intro: "Familienkalender und Abfallkalender im Überblick.",
      widgets: [
        { type: "calendar", title: "Familienkalender · 14 Tage", days: 14 },
        { type: "trash", title: "Abfallkalender", days: 30, maxItems: 25, subtitle: "Nächste 30 Tage" }
      ]
    },
    {
      id: "statistik",
      label: "Statistik",
      icon: "chart",
      eyebrow: "Verläufe",
      title: "Statistik",
      intro: "24-Stunden-Verläufe und aktuelle Leistungsdaten.",
      widgets: []
    }
  ]
};

let CONFIG = JSON.parse(JSON.stringify(EMPTY_CONFIG));
