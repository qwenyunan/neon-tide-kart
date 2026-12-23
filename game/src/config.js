// Neon Tide Kart — 12 tide-shifting circuits (3 coasts x forward/reverse,
// dawn/day/dusk/storm weather), 8 racers, 4 items. All procedural, offline.
// Everything is procedural: no image, font, sound or library files are loaded.

export const VIEW = { width: 1280, height: 720 };
export const SEGMENT_LENGTH = 200;      // world units per road segment
export const RUMBLE_LENGTH = 3;         // segments per red/white rumble band
export const ROAD_WIDTH = 2100;         // half-width of the asphalt in world units
export const LANES = 3;
export const DRAW_DISTANCE = 140;       // segments drawn ahead of the camera
export const CAMERA_HEIGHT = 1150;
export const CAMERA_DEPTH = 0.84;       // ~1 / tan(fov/2)
export const PLAYER_Z = CAMERA_HEIGHT * CAMERA_DEPTH;
export const MAX_SPEED = SEGMENT_LENGTH * 62;
export const TOTAL_LAPS = 3;
export const RACER_COUNT = 8;

export const RACERS = [
  { name: "YOU",   driver: "Pip",   body: "#ffcf3f", trim: "#173f8a", skin: "#f2b183", skill: 1.00 },
  { name: "MIRA",  driver: "Mira",  body: "#ff5d73", trim: "#ffffff", skin: "#8d5524", skill: 0.985 },
  { name: "ORO",   driver: "Oro",   body: "#ff8a2a", trim: "#40260a", skin: "#c68642", skill: 0.972 },
  { name: "JUNIPER", driver: "Juniper", body: "#39c26d", trim: "#0d3b22", skin: "#ffdbac", skill: 0.965 },
  { name: "COBALT", driver: "Cobalt", body: "#3f7dff", trim: "#dceaff", skin: "#6b4423", skill: 0.958 },
  { name: "VIOLET", driver: "Violet", body: "#9b5cff", trim: "#2a1454", skin: "#f1c27d", skill: 0.950 },
  { name: "PEARL", driver: "Pearl", body: "#f4f6f8", trim: "#ff5d9e", skin: "#e0ac69", skill: 0.942 },
  { name: "BASALT", driver: "Basalt", body: "#39424e", trim: "#ffb02e", skin: "#a9744f", skill: 0.934 },
];

export const ITEMS = {
  turbo:  { label: "TURBO PEARL", icon: "»", color: "#ffd23f", blurb: "A burst of tide-speed" },
  bubble: { label: "SOAP BUBBLE", icon: "○", color: "#7fe7ff", blurb: "Drop it; rivals spin" },
  shield: { label: "SHELL SHIELD", icon: "◍", color: "#7dff9a", blurb: "Blocks one bubble" },
  magnet: { label: "PEARL MAGNET", icon: "✦", color: "#ff8ae2", blurb: "Pulls pearls to you" },
};
export const ITEM_KEYS = Object.keys(ITEMS);

// Each circuit is a list of [enter, hold, leave, curve, hill] road-building sections,
// plus a palette. Curves are signed; hills rise and fall over the section.
const BASE_TRACKS = [
  {
    id: "coral", name: "Coral Coast Circuit", tagline: "Lighthouse bends, pearl shallows",
    skyTop: "#2f9be8", skyBottom: "#c9f2ff", sun: "#fff3a6", far: "#3d8fa8", near: "#2e7d6b",
    grassA: "#37b06a", grassB: "#2f9e5f", roadA: "#59636e", roadB: "#525c66",
    rumbleA: "#f6f6f6", rumbleB: "#e63b4e", lane: "#ffffff", fog: "#bfe9f7",
    sections: [
      [30, 30, 30, 0, 0], [40, 40, 40, 2, 12], [40, 40, 40, -3, 24], [30, 30, 30, 0, -18],
      [50, 50, 50, 4, 30], [40, 40, 40, -2, -8], [40, 40, 40, 3, 18], [30, 30, 30, 0, 0],
      [45, 45, 45, -4, 26], [40, 40, 40, 2, -30], [35, 35, 35, 5, 10], [40, 40, 40, -3, 0],
    ],
  },
  {
    id: "dunes", name: "Sunset Dune Dash", tagline: "Golden crests, long drift sweepers",
    skyTop: "#5b4bb5", skyBottom: "#ffb36b", sun: "#ffe08a", far: "#b5654d", near: "#8a4b3a",
    grassA: "#e0aa5e", grassB: "#d69c4e", roadA: "#6b5a52", roadB: "#62524b",
    rumbleA: "#fff4e0", rumbleB: "#c94f30", lane: "#ffe9c4", fog: "#f7c489",
    sections: [
      [30, 30, 30, 0, 10], [50, 50, 50, -3, 34], [40, 40, 40, 3, -22], [55, 55, 55, 5, 18],
      [35, 35, 35, -5, 40], [45, 45, 45, 0, -36], [40, 40, 40, -4, 12], [50, 50, 50, 4, 28],
      [35, 35, 35, -2, -16], [45, 45, 45, 6, 8], [40, 40, 40, -3, 0], [30, 30, 30, 0, -10],
    ],
  },
  {
    id: "neon", name: "Neon Night Harbor", tagline: "Glowing buoys, tight chicanes",
    skyTop: "#0b1035", skyBottom: "#274b7a", sun: "#e8f4ff", far: "#1c2f52", near: "#14263f",
    grassA: "#173d3a", grassB: "#143633", roadA: "#2c3444", roadB: "#272f3e",
    rumbleA: "#e8fbff", rumbleB: "#ff3fa4", lane: "#7fe7ff", fog: "#1d3355",
    sections: [
      [30, 30, 30, 0, 0], [35, 35, 35, 5, 8], [35, 35, 35, -5, 16], [45, 45, 45, 3, 26],
      [30, 30, 30, -6, -12], [50, 50, 50, 4, 20], [35, 35, 35, -3, -24], [45, 45, 45, 6, 6],
      [35, 35, 35, -4, 30], [40, 40, 40, 2, -18], [35, 35, 35, -6, 0], [30, 30, 30, 0, 0],
    ],
  },
];

// 3 coasts x 4 layouts = 12 circuits: forward, reverse, dusk and storm.
// Reverse mirrors every curve; weather changes palette, grip and tide speed,
// so each of the 12 drives differently, not just looks different.
const VARIANTS = [
  { suffix: "", tag: "Tide rises every lap", weather: "Clear", grip: 1.0, tideRate: 1.0, palette: {} },
  { suffix: " Reverse", tag: "Mirrored bends · Breeze", weather: "Breeze", grip: 0.98, tideRate: 1.15, reverse: true,
    palette: { skyTop: "#3a7bd5", skyBottom: "#ffe3b3", sun: "#fff0b0" } },
  { suffix: " at Dusk", tag: "Slick dusk asphalt", weather: "Dusk", grip: 0.94, tideRate: 1.3,
    palette: { skyTop: "#40256e", skyBottom: "#ff9e5e", sun: "#ffd23f", fog: "#e8a06a", grassA: "#4a7d4f", grassB: "#406e45" } },
  { suffix: " Storm Surge", tag: "Rain · fastest tide", weather: "Storm", grip: 0.86, tideRate: 1.6,
    palette: { skyTop: "#141c2e", skyBottom: "#3d5a73", sun: "#dfeaf5", fog: "#54707f", grassA: "#24503f", grassB: "#1e4536", roadA: "#3a424e", roadB: "#333b46", lane: "#bfe9ff" } },
];
export const TRACKS = BASE_TRACKS.flatMap((base) =>
  VARIANTS.map((v, vi) => ({
    ...base, ...v.palette,
    id: vi === 0 ? base.id : `${base.id}-${["", "rev", "dusk", "storm"][vi]}`,
    baseId: base.id,
    name: base.name + v.suffix,
    tagline: v.tag,
    weather: v.weather, grip: v.grip, tideRate: v.tideRate, reverse: !!v.reverse,
    sections: v.reverse
      ? [...base.sections].reverse().map(([a, b, c, curve, hill]) => [a, b, c, -curve, -hill])
      : base.sections,
  })));

export const DIFFICULTIES = [
  { id: "cruise", label: "CRUISE", aiScale: 0.92, blurb: "Learn the racing line" },
  { id: "cup", label: "CUP", aiScale: 1.00, blurb: "A fair fight for the trophy" },
  { id: "storm", label: "STORM", aiScale: 1.06, blurb: "Rivals at full tide" },
];

// Deterministic RNG so screenshot staging and tests are reproducible.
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
  return ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th"][n - 1] || `${n}th`;
}
