export const GAME_TITLE = 'IRON VEIL';
export const GAME_SUBTITLE = 'SNIPER PROTOCOL';

export const RANKS = [
  'RECRUIT', 'SCOUT', 'MARKSMAN', 'SHARPSHOOTER', 'SNIPER',
  'SERGEANT', 'LIEUTENANT', 'CAPTAIN', 'MAJOR', 'COMMANDER',
  'GHOST', 'BLACK VEIL'
];

export const SCOPES = {
  x4: { id: 'x4', name: 'MIL-SPEC 4×', minZoom: 4, maxZoom: 4, price: 0, desc: 'Compact fixed optic. Fast target acquisition.' },
  x8: { id: 'x8', name: 'VECTOR 8×', minZoom: 4, maxZoom: 8, price: 1200, desc: 'Variable 4–8× with illuminated mil reticle.' },
  x12: { id: 'x12', name: 'LONGSHOT 12×', minZoom: 6, maxZoom: 12, price: 3200, desc: 'High magnification for extreme-range interdiction.' }
};

export const SKINS = {
  woodland: { id: 'woodland', name: 'Woodland', price: 0, color: 0x707a52, accent: 0x4b5138, metal: 0x575a52 },
  blackout: { id: 'blackout', name: 'Blackout', price: 450, color: 0x3a3e44, accent: 0x24272b, metal: 0x55595f },
  winter: { id: 'winter', name: 'Winter', price: 900, color: 0xc2c7c4, accent: 0x8a9391, metal: 0x5c6266 },
  desert: { id: 'desert', name: 'Desert', price: 1300, color: 0xa48f61, accent: 0x6e6145, metal: 0x5a5244 },
  gold: { id: 'gold', name: 'Gold Standard', price: 2800, color: 0xbe9a44, accent: 0x7d6029, metal: 0xd8ba65 }
};

export const WEAPONS = {
  ranger: {
    id: 'ranger', name: 'M40 RANGER', type: 'BOLT-ACTION', price: 0,
    damage: 96, headMul: 2.6, velocity: 780, mag: 5, reserve: 25,
    reload: 3.3, bolt: 1.05, stability: 0.58, suppressed: false, sound: 'heavy',
    desc: 'Reliable service rifle. Balanced damage and muzzle velocity.',
    scopeDefault: 'x8', unlockLevel: 1
  },
  vektor: {
    id: 'vektor', name: 'SVD VEKTOR', type: 'SEMI-AUTO', price: 2800,
    damage: 74, headMul: 2.3, velocity: 830, mag: 10, reserve: 40,
    reload: 2.5, bolt: 0.34, stability: 0.46, suppressed: false, sound: 'sharp',
    desc: 'Semi-automatic marksman rifle. Rapid follow-up, less punch.',
    scopeDefault: 'x8', unlockLevel: 3
  },
  nemesis: {
    id: 'nemesis', name: 'AWM NEMESIS', type: 'BOLT-ACTION', price: 6500,
    damage: 128, headMul: 2.8, velocity: 910, mag: 5, reserve: 25,
    reload: 3.9, bolt: 1.25, stability: 0.76, suppressed: false, sound: 'cannon',
    desc: 'Anti-materiel precision platform. Devastating at any range.',
    scopeDefault: 'x12', unlockLevel: 6
  },
  spectre: {
    id: 'spectre', name: 'VSS SPECTRE', type: 'SUPPRESSED', price: 9000,
    damage: 82, headMul: 2.5, velocity: 720, mag: 5, reserve: 30,
    reload: 3.1, bolt: 0.9, stability: 0.62, suppressed: true, sound: 'suppressed',
    desc: 'Integrally suppressed. Firing barely registers to distant patrols.',
    scopeDefault: 'x8', unlockLevel: 9
  }
};

export const ENEMY_ROSTER = [
  // ---- village ----
  { id: 'v_officer', name: 'Col. Markov', officer: true, zone: 'village', pos: [58, -74], patrol: [[45, -58], [72, -60], [74, -86], [47, -90]], look: 360 },
  { id: 'v_guard1', zone: 'village', pos: [24, -32], patrol: [[16, -18], [58, -14], [65, -42], [30, -48]] },
  { id: 'v_guard2', zone: 'village', pos: [98, -42], patrol: [[88, -30], [110, -35], [112, -70], [86, -74]] },
  { id: 'v_guard3', zone: 'village', pos: [40, -108], patrol: [[28, -95], [62, -100], [70, -118], [35, -122]] },
  { id: 'v_guard4', zone: 'village', pos: [96, -104], patrol: [[80, -95], [110, -98], [118, -112], [84, -116]] },
  { id: 'v_guard5', zone: 'village', pos: [116, -64], patrol: [[118, -50], [135, -60], [126, -84], [108, -76]] },
  { id: 'v_guard6', zone: 'village', pos: [18, -84], patrol: [[8, -68], [30, -64], [26, -92], [6, -98]] },
  { id: 'v_guard7', zone: 'village', pos: [62, -16], patrol: [[50, -12], [74, -10], [84, -32], [58, -35]] },
  // ---- military base ----
  { id: 'b_officer', name: 'Maj. Volkov', officer: true, zone: 'base', pos: [-172, -146], patrol: [[-155, -134], [-188, -128], [-200, -152], [-168, -165]], look: 360 },
  { id: 'b_guard1', zone: 'base', pos: [-132, -92], patrol: [[-126, -78], [-158, -84], [-166, -102], [-138, -108]] },
  { id: 'b_guard2', zone: 'base', pos: [-236, -112], patrol: [[-226, -96], [-252, -104], [-258, -128], [-232, -132]] },
  { id: 'b_guard3', zone: 'base', pos: [-246, -208], patrol: [[-234, -196], [-262, -200], [-266, -224], [-238, -228]] },
  { id: 'b_guard4', zone: 'base', pos: [-138, -226], patrol: [[-126, -212], [-150, -208], [-160, -236], [-136, -244]] },
  { id: 'b_guard5', zone: 'base', pos: [-186, -196], patrol: [[-170, -188], [-198, -188], [-204, -210], [-174, -214]] },
  { id: 'b_guard6', zone: 'base', pos: [-118, -176], patrol: [[-110, -160], [-132, -154], [-140, -180], [-116, -190]] },
  { id: 'b_guard7', zone: 'base', pos: [-204, -236], patrol: [[-190, -226], [-214, -222], [-222, -246], [-196, -252]] },
  { id: 'b_guard8', zone: 'base', pos: [-154, -242], patrol: [[-146, -230], [-164, -224], [-170, -248], [-150, -258]] },
  // ---- forest outpost ----
  { id: 'f_officer', name: 'Capt. Kirinov', officer: true, zone: 'forest', pos: [-270, 84], patrol: [[-258, 70], [-284, 66], [-290, 94], [-264, 104]], look: 360 },
  { id: 'f_guard1', zone: 'forest', pos: [-310, 124], patrol: [[-296, 110], [-322, 112], [-330, 138], [-302, 142]] },
  { id: 'f_guard2', zone: 'forest', pos: [-238, 142], patrol: [[-226, 126], [-248, 120], [-256, 148], [-232, 158]] },
  { id: 'f_guard3', zone: 'forest', pos: [-320, 44], patrol: [[-306, 32], [-332, 34], [-340, 56], [-312, 62]] },
  // ---- eastern checkpoint ----
  { id: 'c_officer', name: 'Lt. Sokolov', officer: true, zone: 'checkpoint', pos: [196, -124], patrol: [[180, -112], [208, -108], [216, -132], [188, -140]], look: 360 },
  { id: 'c_guard1', zone: 'checkpoint', pos: [176, -94], patrol: [[164, -82], [190, -78], [198, -100], [172, -106]] },
  { id: 'c_guard2', zone: 'checkpoint', pos: [230, -150], patrol: [[218, -138], [242, -134], [250, -158], [226, -164]] }
];

export const MISSION_UNLOCK_ORDER = ['m1', 'm2', 'm3', 'm4'];

export const MISSIONS = [
  {
    id: 'm1', number: '01', name: 'SILENT HAMLET', location: 'KARST VALLEY · SECTOR 4',
    time: '15:10', weather: 'clear', lighting: 'day', difficulty: 'VETERAN',
    brief: 'A warlord’s colonel is inspecting the village of Veles. Remove him, thin the garrison, and exfiltrate south before the QRF arrives.',
    intel: 'Wind from the north-west. Long sightlines from the southern ridge. Civilians were evacuated — all armed men are hostile.',
    start: [20, 335], facing: -0.1, exfil: [318, 272],
    objectives: [
      { id: 'kill_officer', type: 'kill', enemy: 'v_officer', label: 'Eliminate Col. Markov' },
      { id: 'clear', type: 'killcount', count: 6, label: 'Neutralise 6 hostiles' },
      { id: 'exfil', type: 'reach', label: 'Reach extraction' }
    ],
    killCount: 6, cash: 550, xp: 750, wind: [2.4, 4.2], timeOfDay: 15, starsBase: 1,
    reward: 'M40 Ranger tuned · 550 C', unlock: null
  },
  {
    id: 'm2', number: '02', name: 'IRON RIDGE', location: 'KAMEN AIRBASE · SECTOR 7',
    time: '18:40', weather: 'rain', lighting: 'dusk', difficulty: 'ELITE',
    brief: 'Three mobile AA batteries are keeping our drones blind. Sabotage every emplacement and break the garrison before the storm clears.',
    intel: 'Rain masks your approach but degrades visibility. Batteries are volatile — a round through the generator will cook them off.',
    start: [40, 320], facing: 0.44, exfil: [-326, 248],
    objectives: [
      { id: 'aa', type: 'destroy', objects: ['aa1', 'aa2', 'aa3'], label: 'Destroy 3 AA batteries' },
      { id: 'clear', type: 'killcount', count: 10, label: 'Neutralise 10 hostiles' },
      { id: 'exfil', type: 'reach', label: 'Reach extraction' }
    ],
    killCount: 10, cash: 900, xp: 1150, wind: [4.5, 7.5], timeOfDay: 18.6, starsBase: 1,
    reward: 'SVD Vektor access · 900 C', unlock: 'vektor'
  },
  {
    id: 'm3', number: '03', name: 'FROZEN PASS', location: 'BOROV FOREST · SECTOR 12',
    time: '22:35', weather: 'snow', lighting: 'night', difficulty: 'BLACK OPS',
    brief: 'Two enemy commanders are meeting at the forest relay. Plant a tap on the relay, then eliminate both before they scatter into the treeline.',
    intel: 'Thermal bloom makes optics glow. Snowfall covers sound. Hold your breath between gusts.',
    start: [300, 118], facing: 1.53, exfil: [318, -258],
    objectives: [
      { id: 'tap', type: 'interact', object: 'relayTap', label: 'Plant tap on forest relay', duration: 3.2 },
      { id: 'officers', type: 'kill', enemies: ['f_officer', 'b_officer'], label: 'Eliminate both commanders' },
      { id: 'exfil', type: 'reach', label: 'Reach extraction' }
    ],
    killCount: 0, cash: 1250, xp: 1650, wind: [3.0, 6.0], timeOfDay: 22.6, starsBase: 1,
    reward: 'AWM Nemesis access · 1250 C', unlock: 'nemesis'
  },
  {
    id: 'm4', number: '04', name: 'BLACKOUT PROTOCOL', location: 'KAMEN AIRBASE · SECTOR 0',
    time: '05:10', weather: 'fog', lighting: 'dawn', difficulty: 'NIGHTMARE',
    brief: 'The fortress command cell is evacuating. Cut the radar, eliminate all three commanders, and vanish before the fog lifts.',
    intel: 'Dense valley fog. Targets are moving between command posts. Expect heavy patrols and overlapping fields of fire.',
    start: [-20, 350], facing: -0.2, exfil: [30, 368],
    objectives: [
      { id: 'radar', type: 'destroy', objects: ['radar'], label: 'Destroy the radar array' },
      { id: 'officers', type: 'kill', enemies: ['v_officer', 'b_officer', 'c_officer'], label: 'Eliminate 3 commanders' },
      { id: 'clear', type: 'killcount', count: 12, label: 'Neutralise 12 hostiles' },
      { id: 'exfil', type: 'reach', label: 'Reach extraction' }
    ],
    killCount: 12, cash: 1800, xp: 2400, wind: [5.5, 8.5], timeOfDay: 5.1, starsBase: 1,
    reward: 'VSS Spectre access · 1800 C', unlock: 'spectre'
  }
];

export const DEFAULT_SETTINGS = {
  sensitivity: 1.0,
  aimToggle: true,
  invertY: false,
  quality: 'medium',
  sound: 0.8,
  music: 0.35,
  showMarkers: true,
  autoBolt: true,
  bulletCam: true,
  fov: 72
};

export const DEFAULT_SAVE = {
  version: 1,
  xp: 0,
  cash: 1200,
  availableWeapons: ['ranger'],
  unlockedWeapons: ['ranger'],
  unlockedScopes: ['x4', 'x8'],
  unlockedSkins: ['woodland'],
  equipped: { weapon: 'ranger', scope: 'x8', skin: 'woodland' },
  best: {},
  completed: {},
  stats: { kills: 0, headshots: 0, shots: 0, hits: 0, longest: 0, missions: 0 },
  settings: { ...DEFAULT_SETTINGS },
  lastMission: 'm1'
};

export const QUALITY = {
  low: { label: 'LOW', pixelRatio: 1, shadow: false, shadowSize: 512, treeScale: 0.55, grass: 1400, particle: 0.4, drawDist: 470 },
  medium: { label: 'MEDIUM', pixelRatio: 1.4, shadow: true, shadowSize: 2048, treeScale: 0.85, grass: 4800, particle: 0.75, drawDist: 650 },
  high: { label: 'HIGH', pixelRatio: 2, shadow: true, shadowSize: 2048, treeScale: 1.0, grass: 8000, particle: 1.0, drawDist: 850 }
};

export function missionById(id) {
  return MISSIONS.find(m => m.id === id) || MISSIONS[0];
}
