// NEON TIDE UFO — 10 alien pilots (10 pilot styles x 5 skin colours) in
// UFOs of 10 hull styles x 5 hull colours, 25 scenes x2 = 50 layouts on
// 3 surfaces (asphalt / neon light-track / metal deck), 8 items, drift-charge
// laser + hover, slipstream, perfect-start boost, cup medals, ghost time
// trial and 2P split-screen. Everything procedural: no assets, no network.

export const VIEW = { width: 1280, height: 720 };
export const SEGMENT_LENGTH = 200;
export const RUMBLE_LENGTH = 3;
export const ROAD_WIDTH = 2100;
export const LANES = 3;
export const DRAW_DISTANCE = 140;
export const CAMERA_HEIGHT = 1150;
export const CAMERA_DEPTH = 0.84;
export const PLAYER_Z = CAMERA_HEIGHT * CAMERA_DEPTH;
export const MAX_SPEED = SEGMENT_LENGTH * 62;
export const TOTAL_LAPS = 3;
export const RACER_COUNT = 10;

// UFO garage: 10 hull styles x 5 hull colours; 10 pilot styles x 5 skin
// colours. Every racer below picks one of each, so the 10-ship grid shows
// all 10 hulls, all 5 hull colours, all 10 pilots and all 5 skins.
export const UFO_STYLES = ["Classic Saucer", "Ring Ship", "Triangle Dart",
  "Cigar Cruiser", "Dome Pod", "Crescent Wing", "Crystal Shard",
  "Mini Mothership", "Twin Saucer", "Winged Saucer"];
export const UFO_COLORS = [
  { name: "Solar Gold", body: "#ffcf3f", trim: "#173f8a" },
  { name: "Nebula Pink", body: "#ff5d9e", trim: "#3d0a28" },
  { name: "Ion Cyan", body: "#2ec5ff", trim: "#063b5c" },
  { name: "Void Violet", body: "#9b5cff", trim: "#24104d" },
  { name: "Comet Mint", body: "#2fe08a", trim: "#0d3b22" },
];
export const PILOT_STYLES = ["Twin Antennae", "Tri-Eye Sage", "Cyclops",
  "Horned Imp", "Mohawk Fin", "Long Ears", "Crown Spikes", "Quad Eyes",
  "Tentacle Hair", "Visor Ace"];
export const PILOT_COLORS = [
  { name: "Martian Green", skin: "#7dff6a" },
  { name: "Bubblegum Pink", skin: "#ff9de2" },
  { name: "Glacier Cyan", skin: "#6ae2ff" },
  { name: "Solar Amber", skin: "#ffd23f" },
  { name: "Cosmic Violet", skin: "#c99aff" },
];

// 10 alien pilots on track (first 10 seeds cover all styles/colours): hull style (0-9) x hull colour (0-4), pilot style (0-9)
// x skin colour (0-4), stats (spd/acc/hnd/wgt 1-5) and a named ability.
const RACER_SEED = [
  ["ZORP", 0, 0, 0, 0, 1.000, [4, 4, 4, 3], "Tide Rider"],
  ["MIRA-9", 1, 1, 1, 1, 0.992, [5, 3, 4, 2], "Laser Lock"],
  ["ORO", 2, 0, 2, 3, 0.986, [4, 5, 3, 3], "Solar Flare"],
  ["JUNIPER", 3, 4, 3, 0, 0.980, [3, 4, 5, 2], "Vine Snare"],
  ["COBALT", 4, 2, 4, 2, 0.974, [5, 3, 3, 4], "Ion Wake"],
  ["VIOLET", 5, 3, 5, 4, 0.968, [4, 4, 5, 2], "Void Drift"],
  ["PEARL", 6, 1, 6, 1, 0.962, [3, 5, 4, 2], "Pearl Magnet+"],
  ["BASALT", 7, 3, 7, 4, 0.956, [4, 3, 3, 5], "Meteor Ram"],
  ["KEPLER", 8, 2, 8, 2, 0.950, [5, 4, 3, 3], "Orbit Slingshot"],
  ["NOVA", 9, 1, 9, 1, 0.944, [5, 5, 2, 3], "Supernova"],
  ["QUARK", 0, 2, 2, 2, 0.938, [3, 5, 5, 1], "Quantum Hop"],
  ["XENO", 2, 4, 0, 0, 0.932, [4, 4, 4, 3], "Acid Trail"],
  ["LUNA", 4, 3, 1, 4, 0.926, [3, 4, 5, 2], "Moon Gravity"],
  ["PYRO", 6, 0, 3, 3, 0.920, [5, 4, 2, 4], "Plasma Burn"],
  ["GLACIER", 8, 2, 6, 2, 0.914, [4, 3, 5, 3], "Freeze Ray"],
  ["VOID", 9, 3, 9, 4, 0.908, [5, 3, 4, 4], "Event Horizon"],
];
export const RACERS = RACER_SEED.slice(0, RACER_COUNT).map(([name, shape, hull, pilot, skin, skill, stats, ability]) => ({
  name, driver: name.charAt(0) + name.slice(1).toLowerCase(),
  body: UFO_COLORS[hull].body, trim: UFO_COLORS[hull].trim,
  skin: PILOT_COLORS[skin].skin, shape, hull, pilot, skinTone: skin,
  ufoStyle: UFO_STYLES[shape], hullColor: UFO_COLORS[hull].name,
  pilotStyle: PILOT_STYLES[pilot], skinColor: PILOT_COLORS[skin].name,
  skill, stats, ability,
}));

// 8 items. Stronger draws for racers further back (see main.js grantItem).
export const ITEMS = {
  turbo:  { label: "WARP CORE",    icon: "»", color: "#ffd23f", blurb: "Instant warp burst" },
  bubble: { label: "PLASMA MINE",  icon: "○", color: "#7fe7ff", blurb: "Drop it; rivals spin" },
  shield: { label: "FORCE SHIELD", icon: "◍", color: "#7dff9a", blurb: "Blocks one hit" },
  magnet: { label: "MOTHERSHIP", icon: "🛸", color: "#ff8ae2", blurb: "Cute mothership abducts a rival for 1s, then drops them" },
  comet:  { label: "COMET",        icon: "☄", color: "#ff8a2a", blurb: "Homes to the rival ahead" },
  cloak:  { label: "CLOAK",        icon: "◐", color: "#b46aff", blurb: "Invisible + untouchable" },
  emp:    { label: "EMP PULSE",    icon: "⚡", color: "#6ae2ff", blurb: "Slows every UFO nearby" },
  star:   { label: "STAR FUEL",    icon: "★", color: "#fff3a6", blurb: "Boost + ram through rivals" },
};
export const ITEM_KEYS = Object.keys(ITEMS);

export const MODES = [
  { id: "gp",    label: "GRAND PRIX", blurb: "10 UFOs · 3 laps" },
  { id: "cup",   label: "CUP · MEDALS", blurb: "4 races · points · gold" },
  { id: "ghost", label: "GHOST TT", blurb: "Race your best lap" },
  { id: "versus",label: "2P SPLIT", blurb: "P1 WASD · P2 arrows" },
];

// Section patterns: [enter, hold, leave, curve, hill] rows, varied per scene.
function sections(seedPattern) {
  return seedPattern.map(([curve, hill], i) => {
    const len = 30 + ((i * 7) % 3) * 8;
    return [len, len, len, curve, hill];
  });
}
const PATTERNS = [
  [[0,0],[2,10],[-3,20],[0,-14],[4,26],[-2,-6],[3,16],[0,0],[-4,22],[2,-26],[5,8],[-3,0]],
  [[0,8],[-3,30],[3,-20],[5,16],[-5,36],[0,-32],[-4,10],[4,24],[-2,-14],[6,6],[-3,0],[0,-8]],
  [[0,0],[5,6],[-5,14],[3,22],[-6,-10],[4,18],[-3,-20],[6,4],[-4,26],[2,-16],[-6,0],[0,0]],
  [[0,14],[3,-18],[-4,28],[2,10],[-3,-24],[5,20],[0,6],[-5,-12],[4,30],[-2,-20],[3,12],[0,-16]],
];

// 12 landmark scenes. surface: asphalt (realistic) / neon (light-track) /
// metal (deck plates), assigned per scene. landmark drives the backdrop art.
const SCENES = [
  { id: "whitehouse", name: "White House Loop", tagline: "Around the White House · asphalt", landmark: "whitehouse", surface: "asphalt",
    skyTop: "#2f7fd0", skyBottom: "#cfeaff", sun: "#fff3a6", far: "#5b7d99", near: "#3d5a73",
    grassA: "#3f9e5f", grassB: "#358a52", roadA: "#565e68", roadB: "#4d555f", rumbleA: "#f6f6f6", rumbleB: "#c22e3e", lane: "#ffffff", fog: "#c4e2f5", grip: 1.0, tideRate: 1.0, scenery: ["lamp","sign","banner","pine"] },
  { id: "eiffel", name: "Eiffel Tower GP", tagline: "Paris at dusk · neon light-track", landmark: "eiffel", surface: "neon",
    skyTop: "#40256e", skyBottom: "#ff9e5e", sun: "#ffd23f", far: "#5a3a6e", near: "#3d2a52",
    grassA: "#2e4a3a", grassB: "#274033", roadA: "#241a3d", roadB: "#1e1533", rumbleA: "#ffe9c4", rumbleB: "#ff3fa4", lane: "#ffd23f", fog: "#8a5a7a", grip: 0.96, tideRate: 1.15, scenery: ["lamp","banner","sign","crystal"] },
  { id: "coast", name: "Coral Tide Coast", tagline: "Lighthouse bends · living tide", landmark: "coast", surface: "asphalt",
    skyTop: "#2f9be8", skyBottom: "#c9f2ff", sun: "#fff3a6", far: "#3d8fa8", near: "#2e7d6b",
    grassA: "#37b06a", grassB: "#2f9e5f", roadA: "#59636e", roadB: "#525c66", rumbleA: "#f6f6f6", rumbleB: "#e63b4e", lane: "#ffffff", fog: "#bfe9f7", grip: 1.0, tideRate: 1.3, scenery: ["palm","buoy","banner","rock"] },
  { id: "moon", name: "Moon Base Circuit", tagline: "Low gravity · metal deck", landmark: "moon", surface: "metal",
    skyTop: "#05060f", skyBottom: "#1c2440", sun: "#e8f4ff", far: "#39424e", near: "#272f3e",
    grassA: "#6b7280", grassB: "#5d646f", roadA: "#8a939e", roadB: "#7a838e", rumbleA: "#e8fbff", rumbleB: "#3f7dff", lane: "#bfe9ff", fog: "#232c44", grip: 0.9, tideRate: 0.8, scenery: ["dome","antenna","rock","crystal"] },
  { id: "mars", name: "Mars Canyon Run", tagline: "Red mesas · dust asphalt", landmark: "mars", surface: "asphalt",
    skyTop: "#7a2e1d", skyBottom: "#ffb36b", sun: "#ffe08a", far: "#b5654d", near: "#8a4b3a",
    grassA: "#c96f3f", grassB: "#b96234", roadA: "#6b4a3a", roadB: "#604233", rumbleA: "#fff4e0", rumbleB: "#c94f30", lane: "#ffe9c4", fog: "#e09a6a", grip: 0.94, tideRate: 1.0, scenery: ["rock","cactus","antenna","sign"] },
  { id: "nebula", name: "Nebula Ringway", tagline: "Through the nebula · neon", landmark: "nebula", surface: "neon",
    skyTop: "#12082e", skyBottom: "#4a1d7a", sun: "#ffb3ff", far: "#2a1454", near: "#1c0f3d",
    grassA: "#1c1440", grassB: "#170f36", roadA: "#1a1038", roadB: "#150c2e", rumbleA: "#7fe7ff", rumbleB: "#ff3fa4", lane: "#b46aff", fog: "#3d2a6e", grip: 0.98, tideRate: 1.2, scenery: ["crystal","antenna","banner","lamp"] },
  { id: "mothership", name: "Mothership Deck", tagline: "On the carrier deck · metal", landmark: "mothership", surface: "metal",
    skyTop: "#0b1035", skyBottom: "#274b7a", sun: "#e8f4ff", far: "#1c2f52", near: "#14263f",
    grassA: "#2c3a4a", grassB: "#253242", roadA: "#5a6a7a", roadB: "#4e5e6e", rumbleA: "#e8fbff", rumbleB: "#ffd23f", lane: "#7fe7ff", fog: "#1d3355", grip: 1.02, tideRate: 1.1, scenery: ["antenna","dome","lamp","banner"] },
  { id: "pyramid", name: "Pyramid Sands", tagline: "Giza at dawn · asphalt", landmark: "pyramid", surface: "asphalt",
    skyTop: "#5b4bb5", skyBottom: "#ffb36b", sun: "#ffe08a", far: "#b5654d", near: "#8a4b3a",
    grassA: "#e0aa5e", grassB: "#d69c4e", roadA: "#6b5a52", roadB: "#62524b", rumbleA: "#fff4e0", rumbleB: "#c94f30", lane: "#ffe9c4", fog: "#f7c489", grip: 0.95, tideRate: 1.0, scenery: ["palm","rock","sign","banner"] },
  { id: "wall", name: "Great Wall Ridge", tagline: "Along the wall · asphalt", landmark: "wall", surface: "asphalt",
    skyTop: "#3a7bd5", skyBottom: "#ffe3b3", sun: "#fff0b0", far: "#4a7d5a", near: "#35604a",
    grassA: "#3f8a52", grassB: "#35784a", roadA: "#5a5e58", roadB: "#50544e", rumbleA: "#f6f6f6", rumbleB: "#c22e3e", lane: "#ffffff", fog: "#c4dfc8", grip: 0.97, tideRate: 1.05, scenery: ["pine","banner","sign","lamp"] },
  { id: "liberty", name: "Liberty Harbor", tagline: "NY harbor night · neon", landmark: "liberty", surface: "neon",
    skyTop: "#0b1e3d", skyBottom: "#2a5a8a", sun: "#e8f4ff", far: "#1c3a5c", near: "#142c47",
    grassA: "#173d4a", grassB: "#14333f", roadA: "#16263d", roadB: "#122033", rumbleA: "#e8fbff", rumbleB: "#ff3fa4", lane: "#7fe7ff", fog: "#1d3a5c", grip: 0.96, tideRate: 1.25, scenery: ["lamp","buoy","banner","sign"] },
  { id: "fuji", name: "Mt. Fuji Sakura", tagline: "Cherry blossom dusk · asphalt", landmark: "fuji", surface: "asphalt",
    skyTop: "#6e3a7a", skyBottom: "#ffb3d9", sun: "#fff0f5", far: "#7a5a8a", near: "#4a3a66",
    grassA: "#3a6e4a", grassB: "#32603f", roadA: "#54505e", roadB: "#4a4654", rumbleA: "#ffffff", rumbleB: "#ff8ae2", lane: "#ffe3f1", fog: "#d9a8c8", grip: 0.98, tideRate: 1.1, scenery: ["pine","lamp","banner","sign"] },
  { id: "aurora", name: "Aurora Icefield", tagline: "Northern lights · metal ice deck", landmark: "aurora", surface: "metal",
    skyTop: "#04101f", skyBottom: "#0d3350", sun: "#dff6ff", far: "#1d4a5c", near: "#14384a",
    grassA: "#cfe8f2", grassB: "#bcd9e8", roadA: "#7a97a8", roadB: "#6e8a9c", rumbleA: "#ffffff", rumbleB: "#00d9c0", lane: "#b6ff5e", fog: "#2a5a73", grip: 0.86, tideRate: 1.4, scenery: ["pine","crystal","lamp","rock"] },

  { id: "shibuya", name: "Shibuya Neon GP", tagline: "Tokyo crossing · neon", landmark: "shibuya", surface: "neon",
    skyTop: "#101736", skyBottom: "#3d2a6e", sun: "#ffb3ff", far: "#232c52", near: "#182040",
    grassA: "#1c2440", grassB: "#171e36", roadA: "#1a2038", roadB: "#151b30", rumbleA: "#7fe7ff", rumbleB: "#ff3fa4", lane: "#ffd23f", fog: "#2a3566", grip: 0.97, tideRate: 1.1, scenery: ["lamp","banner","sign","antenna"] },
  { id: "sydney", name: "Sydney Opera Bay", tagline: "Harbour sails · asphalt", landmark: "sydney", surface: "asphalt",
    skyTop: "#2f8fd0", skyBottom: "#c9f2ff", sun: "#fff3a6", far: "#3d7d99", near: "#2e6473",
    grassA: "#37a06a", grassB: "#2f8f5f", roadA: "#565e68", roadB: "#4d555f", rumbleA: "#ffffff", rumbleB: "#e63b4e", lane: "#ffffff", fog: "#bfe2f5", grip: 1.0, tideRate: 1.2, scenery: ["palm","buoy","lamp","banner"] },
  { id: "rio", name: "Rio Skyline", tagline: "Christ the Redeemer · asphalt", landmark: "rio", surface: "asphalt",
    skyTop: "#3a9be8", skyBottom: "#ffe3b3", sun: "#fff0b0", far: "#3d8a6a", near: "#2e6e52",
    grassA: "#2f9e5f", grassB: "#288a52", roadA: "#5a5e58", roadB: "#50544e", rumbleA: "#ffffff", rumbleB: "#39c26d", lane: "#ffffff", fog: "#c4e8d9", grip: 0.98, tideRate: 1.05, scenery: ["palm","banner","lamp","rock"] },
  { id: "dubai", name: "Dubai Spire", tagline: "Burj Khalifa · neon", landmark: "dubai", surface: "neon",
    skyTop: "#1c1440", skyBottom: "#7a3a6e", sun: "#ffd9ec", far: "#33255c", near: "#241a47",
    grassA: "#4a3a2e", grassB: "#403227", roadA: "#241a38", roadB: "#1e1530", rumbleA: "#ffd23f", rumbleB: "#ff8ae2", lane: "#7fe7ff", fog: "#5c3a66", grip: 0.97, tideRate: 1.0, scenery: ["lamp","banner","crystal","sign"] },
  { id: "rome", name: "Rome Colosseum", tagline: "Ancient arches · asphalt", landmark: "rome", surface: "asphalt",
    skyTop: "#5b7bd5", skyBottom: "#ffe0b3", sun: "#fff0b0", far: "#a87a52", near: "#8a6242",
    grassA: "#7d9e52", grassB: "#6e8c47", roadA: "#6b5f52", roadB: "#605447", rumbleA: "#fff4e0", rumbleB: "#c94f30", lane: "#ffe9c4", fog: "#e8cfa8", grip: 0.96, tideRate: 1.0, scenery: ["pine","sign","banner","rock"] },
  { id: "london", name: "London Clocktower", tagline: "Thames fog · asphalt", landmark: "london", surface: "asphalt",
    skyTop: "#3d5a73", skyBottom: "#b8cdd9", sun: "#e8f4ff", far: "#4a657a", near: "#38505f",
    grassA: "#3a6e52", grassB: "#326047", roadA: "#4d555f", roadB: "#454d57", rumbleA: "#ffffff", rumbleB: "#c22e3e", lane: "#ffffff", fog: "#9ab8c8", grip: 0.92, tideRate: 1.15, scenery: ["lamp","sign","banner","pine"] },
  { id: "capetown", name: "Table Mountain", tagline: "Cape Town coast · asphalt", landmark: "capetown", surface: "asphalt",
    skyTop: "#2f9be8", skyBottom: "#ffe3b3", sun: "#fff3a6", far: "#5a7d8a", near: "#40606e",
    grassA: "#4a9e6a", grassB: "#408a5c", roadA: "#5a5e58", roadB: "#50544e", rumbleA: "#ffffff", rumbleB: "#ff8a2a", lane: "#ffffff", fog: "#c4e2e8", grip: 0.98, tideRate: 1.1, scenery: ["palm","rock","banner","buoy"] },
  { id: "iceland", name: "Iceland Volcano", tagline: "Lava fields · metal deck", landmark: "volcano", surface: "metal",
    skyTop: "#141c2e", skyBottom: "#5c2e2e", sun: "#ffb36b", far: "#3a2e33", near: "#2a2126",
    grassA: "#33302e", grassB: "#2b2826", roadA: "#5e5a58", roadB: "#524e4c", rumbleA: "#ffd23f", rumbleB: "#ff4d2e", lane: "#ffb02e", fog: "#4a3535", grip: 0.9, tideRate: 1.3, scenery: ["rock","crystal","antenna","lamp"] },
  { id: "sahara", name: "Sahara Oasis", tagline: "Dunes + oasis · asphalt", landmark: "oasis", surface: "asphalt",
    skyTop: "#7a4bb5", skyBottom: "#ffb36b", sun: "#ffe08a", far: "#c98a52", near: "#a86e42",
    grassA: "#e8b96a", grassB: "#dda857", roadA: "#7a6248", roadB: "#6e563f", rumbleA: "#fff4e0", rumbleB: "#2e8b9e", lane: "#ffe9c4", fog: "#f7c489", grip: 0.93, tideRate: 0.9, scenery: ["palm","cactus","rock","sign"] },
  { id: "amazon", name: "Amazon Canopy", tagline: "Rainforest river · asphalt", landmark: "amazon", surface: "asphalt",
    skyTop: "#2e7d5c", skyBottom: "#c9f2d9", sun: "#fff3a6", far: "#1f6e4a", near: "#175c3d",
    grassA: "#1f8a52", grassB: "#1a7847", roadA: "#4a5a4e", roadB: "#404f44", rumbleA: "#ffffff", rumbleB: "#ffd23f", lane: "#eaffea", fog: "#8ac8a8", grip: 0.91, tideRate: 1.35, scenery: ["palm","pine","banner","rock"] },
  { id: "atlantis", name: "Atlantis Deep", tagline: "Sunken city · neon", landmark: "atlantis", surface: "neon",
    skyTop: "#041e33", skyBottom: "#0d4a66", sun: "#7fe7ff", far: "#0d3a52", near: "#082c40",
    grassA: "#0d3d47", grassB: "#0a333d", roadA: "#102e42", roadB: "#0d2738", rumbleA: "#7fe7ff", rumbleB: "#ffd23f", lane: "#b6ff5e", fog: "#14506e", grip: 0.89, tideRate: 1.6, scenery: ["crystal","dome","buoy","antenna"] },
  { id: "station", name: "Orbital Station", tagline: "Ring station · metal deck", landmark: "station", surface: "metal",
    skyTop: "#03040c", skyBottom: "#141c38", sun: "#ffffff", far: "#232c47", near: "#182038",
    grassA: "#2c3444", grassB: "#252c3a", roadA: "#66788c", roadB: "#596b7d", rumbleA: "#e8fbff", rumbleB: "#ff3fa4", lane: "#7fe7ff", fog: "#1a2440", grip: 1.0, tideRate: 0.85, scenery: ["antenna","dome","lamp","crystal"] },
  { id: "grandcanyon", name: "Grand Canyon", tagline: "Canyon rim · asphalt", landmark: "canyon", surface: "asphalt",
    skyTop: "#4a6ec9", skyBottom: "#ffd9a8", sun: "#fff0b0", far: "#b5654d", near: "#96503a",
    grassA: "#c97d4a", grassB: "#ba6f3f", roadA: "#6b4f3d", roadB: "#604636", rumbleA: "#fff4e0", rumbleB: "#c22e3e", lane: "#ffe9c4", fog: "#e8b88a", grip: 0.95, tideRate: 1.0, scenery: ["cactus","rock","sign","banner"] },
];
// 25 scenes x forward/reverse = 50 layouts. Reverse mirrors every curve.
export const TRACKS = SCENES.flatMap((scene, i) => {
  const base = sections(PATTERNS[i % PATTERNS.length]);
  const weather = scene.surface === "neon" ? "Neon" : scene.surface === "metal" ? "Deck" : "Clear";
  return [
    { ...scene, baseId: scene.id, weather, reverse: false, sections: base },
    { ...scene, baseId: scene.id, weather, reverse: true,
      id: `${scene.id}-rev`, name: `${scene.name} Reverse`,
      tagline: `${scene.tagline} · mirrored`,
      sections: [...base].reverse().map(([a, b, c, curve, hill]) => [a, b, c, -curve, -hill]) },
  ];
});

export const DIFFICULTIES = [
  { id: "cruise", label: "CRUISE", aiScale: 0.92, blurb: "Learn the racing line" },
  { id: "cup", label: "CUP", aiScale: 1.00, blurb: "A fair fight for the trophy" },
  { id: "storm", label: "STORM", aiScale: 1.06, blurb: "Rivals at full tide" },
];

export function makeRng(seed = 1) {
  let state = (seed >>> 0) || 1;
  return function next() {
    state ^= state << 13; state >>>= 0;
    state ^= state >> 17;
    state ^= state << 5; state >>>= 0;
    return state / 4294967296;
  };
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeIn = (a, b, t) => a + (b - a) * t * t;
export const easeInOut = (a, b, t) => a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5);
export const overlap = (x1, w1, x2, w2, pct = 1) => {
  const half1 = (w1 * pct) / 2, half2 = (w2 * pct) / 2;
  return !(x1 + half1 < x2 - half2 || x1 - half1 > x2 + half2);
};
export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds == null) return "--:--.---";
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, "0")}`;
}
export function ordinal(n) {
  return ["1st","2nd","3rd","4th","5th","6th","7th","8th","9th","10th","11th","12th","13th","14th","15th","16th"][n - 1] || `${n}th`;
}
