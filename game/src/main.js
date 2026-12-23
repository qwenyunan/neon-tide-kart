// NEON TIDE UFO — 10 alien pilots, 12 landmark circuits, 3 surfaces.
// Drift to charge: spend charge on a laser shot at the rival ahead or on a
// hover boost. Slipstream behind rivals, nail the perfect start, race the
// cup for medals, chase your ghost, or split-screen versus a friend.
// Signature mechanic: the gravity tide rises and falls during every race —
// high tide floods a fast flux channel, low tide exposes dragging sandbars.
import {
  VIEW, SEGMENT_LENGTH, MAX_SPEED, TOTAL_LAPS, RACERS, TRACKS, DIFFICULTIES, MODES,
  ITEM_KEYS, clamp, makeRng, overlap,
} from "./config.js";
import { buildTrack, segmentAt, wrapZ } from "./track.js";
import { drawScene } from "./render.js";
import { KartAudio } from "./audio.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const audio = new KartAudio();
const params = new URLSearchParams(location.search);
const seed = Number(params.get("seed") || 1);
const rng = makeRng(seed * 104729 + 17);

const GRID_ORDER = [1, 2, 3, 4, 5, 6, 7, 8, 0, 9]; // player 9th of 10
const store = {
  get(k) { try { return typeof localStorage !== "undefined" ? localStorage.getItem(k) : null; } catch { return null; } },
  set(k, v) { try { if (typeof localStorage !== "undefined") localStorage.setItem(k, v); } catch { /* offline/private */ } },
};

function makeRacers(selectedRacer = 0) {
  // Player flies the selected alien; P2/ghost flies the next; the other 14 fill the grid.
  const order = [selectedRacer, (selectedRacer + 1) % RACERS.length,
    ...RACERS.map((_, i) => i).filter((i) => i !== selectedRacer && i !== (selectedRacer + 1) % RACERS.length)];
  return order.map((defIndex, i) => ({
    def: RACERS[defIndex],
    number: defIndex + 1,
    isPlayer: i === 0,
    isP2: i === 1,
    x: 0, z: 0, speed: 0,
    lap: 1, finished: false, finishTime: null, projected: false,
    spin: 0, boost: 0, shield: false, item: null, itemTimer: 0,
    pearls: 0, steerVisual: 0,
    charge: 0, hover: 0, cloak: 0, star: 0, magnet: 0,
    driftCharge: 0, drifting: false, slip: 0, slipTarget: null, hidden: false, aqua: 0, slide: 0,
    lanePhase: rng() * Math.PI * 2,
    laneBias: (rng() - 0.5) * 0.9,
    aggression: 0.85 + rng() * 0.3,
  }));
}

const state = {
  screen: "menu",
  time: 0,
  selectedTrack: 0,
  selectedDifficulty: 1,
  selectedRacer: 0,
  mode: "gp",
  cupRace: 0, cupPoints: {}, cupMedal: store.get("ntu-medal") || "",
  weather: "sunny", lightning: 0, thunderTimer: 4, mothership: null,
  strikeWarning: null, lightningStrike: null,
  season: (() => { try { return JSON.parse(store.get("ntu-season") || "{}"); } catch { return {}; } })(),
  profile: (() => { try { return JSON.parse(store.get("ntu-profile") || "{}"); } catch { return {}; } })(),
  lasers: [], ghostSamples: [], ghostBest: null, ghostTime: 0,
  gasAt: null, launch: "", launchPenalty: 0,
  track: buildTrack(TRACKS[0], seed),
  racers: makeRacers(),
  standings: [],
  position: 9,
  raceTime: 0,
  lapStart: 0,
  bestLap: null,
  countdown: 0,
  lastCountBeep: 4,
  banner: "",
  bannerSub: "",
  bannerTimer: 0,
  bubbles: [],
  particles: [],
  takenPickups: [],
  steerVisual: 0,
  driftCharge: 0,
  drifting: false,
  speedLines: 0,
  skyOffset: 0,
  itemsUsed: 0,
  muted: false,
  uiRects: [],
  bumpCooldown: 0,
  tideLevel: 0.35, tidePhase: 0, tideState: "rising", shortcutOpen: false,
};
state.standings = [...state.racers];

const keys = new Set();
let pointerSteer = 0;
let pointerGas = false;

function resetRace() {
  state.track = buildTrack(TRACKS[state.selectedTrack], seed);
  state.racers = makeRacers(state.selectedRacer);
  GRID_ORDER.forEach((racerIndex, slot) => {
    const racer = state.racers[racerIndex];
    const row = Math.floor(slot / 2);
    racer.x = slot % 2 === 0 ? -0.45 : 0.45;
    racer.z = -row * SEGMENT_LENGTH * 2.4 - SEGMENT_LENGTH * 2;
  });
  if (state.mode === "ghost") {
    state.racers.forEach((r, i) => { r.hidden = i > 1; });
    const ghost = state.racers[1];
    ghost.x = 0.45; ghost.z = -SEGMENT_LENGTH * 2;
    try { state.ghostBest = JSON.parse(store.get(`ntu-ghost-${state.track.def.id}`) || "null"); }
    catch { state.ghostBest = null; }
    state.ghostSamples = []; state.ghostTime = 0;
  }
  state.bubbles = [];
  state.particles = [];
  state.takenPickups = [];
  state.raceTime = 0;
  state.lapStart = 0;
  state.bestLap = null;
  state.itemsUsed = 0;
  state.driftCharge = 0;
  state.drifting = false;
  state.skyOffset = 0;
  state.lasers = []; state.gasAt = null; state.launch = ""; state.launchPenalty = 0;
  state.tidePhase = 0; state.tideLevel = 0.35;
  state.tideState = "rising"; state.shortcutOpen = false;
  updateStandings();
}

export function seasonPoints() { return state.season.points || 0; }
export function layoutUnlocked(index) {
  return index % 2 === 0 || seasonPoints() >= index * 2;
}
export function aiLearnedText() {
  const p = state.profile;
  const bits = [];
  if ((p.lasers || 0) >= 3) bits.push("weave vs your laser");
  if ((p.drifts || 0) >= 6) bits.push("charge faster vs your drift");
  if (Math.abs(p.lane || 0) > 2) bits.push(`block your ${p.lane < 0 ? "left" : "right"} lane`);
  if ((p.hovers || 0) >= 3) bits.push("hover when you hover");
  return bits.length ? `AI learned: ${bits.join(" · ")}` : "AI is studying your driving…";
}
function saveSeason(place) {
  const points = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1][place - 1] || 1;
  state.season.points = (state.season.points || 0) + points;
  state.season.races = (state.season.races || 0) + 1;
  if (place === 1) state.season.wins = (state.season.wins || 0) + 1;
  if (place <= 3) state.season.podiums = (state.season.podiums || 0) + 1;
  state.season.unlocked = TRACKS.filter((_, i) => layoutUnlocked(i)).length;
  store.set("ntu-season", JSON.stringify(state.season));
  store.set("ntu-profile", JSON.stringify(state.profile));
}
function startRace() {
  if (!layoutUnlocked(state.selectedTrack)) {
    showBanner("LAYOUT LOCKED", `Earn ${state.selectedTrack * 2} season points to unlock this reverse layout`, 2.2);
    return;
  }
  audio.ensure();
  resetRace();
  state.screen = "countdown";
  state.countdown = 3.4;
  state.lastCountBeep = 4;
  const modeLabel = MODES.find((m) => m.id === state.mode)?.label || "";
  showBanner(state.track.def.name,
    `${modeLabel} · ${TOTAL_LAPS} laps · perfect start: hit gas on GO!`, 2.6);
}

function showBanner(main, sub = "", seconds = 1.8) {
  state.banner = main;
  state.bannerSub = sub;
  state.bannerTimer = seconds;
}

function updateStandings() {
  state.standings = state.racers.filter((r) => !r.hidden).sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.z - a.z;
  });
  state.position = state.standings.findIndex((r) => r.isPlayer) + 1;
}

// ---------------------------------------------------------------- items
function grantItem(racer) {
  // Racers further back draw stronger items — classic kart rubber-banding.
  const place = state.standings.findIndex((r) => r === racer) + 1;
  const roll = rng();
  // Thunderstorm: the shield is the anti-lightning item, so it drops often.
  if (state.weather === "storm" && roll < 0.38) racer.item = "shield";
  else
  if (place <= 3) racer.item = roll < 0.35 ? "bubble" : roll < 0.65 ? "shield" : roll < 0.85 ? "cloak" : "magnet";
  else if (place <= 7) racer.item = ITEM_KEYS[Math.floor(rng() * ITEM_KEYS.length)];
  else racer.item = roll < 0.3 ? "turbo" : roll < 0.5 ? "comet" : roll < 0.68 ? "star" : roll < 0.85 ? "emp" : "magnet";
  racer.itemTimer = 1.2 + rng() * 2.4;
}

function useItem(racer) {
  if (!racer.item || racer.spin > 0) return;
  const item = racer.item;
  racer.item = null;
  if (racer.isPlayer) state.itemsUsed += 1;
  if (item === "turbo") {
    racer.boost = Math.max(racer.boost, 1.6);
    if (racer.isPlayer) { audio.boost(); showBanner("WARP CORE!", "", 0.9); }
  } else if (item === "shield") {
    racer.shield = true;
    if (racer.isPlayer) { audio.shield(); showBanner("⚡ LIGHTNING SHIELD UP", "Blocks one lightning strike", 1.1); }
  } else if (item === "magnet") {
    // Cute mothership: abduct the nearest rival ahead for 1 second, then drop them.
    const target = state.racers.filter((r) => r !== racer && !r.hidden && !r.finished
      && r.z > racer.z && r.cloak <= 0 && r.star <= 0 && !r.abducted)
      .sort((a, b) => a.z - b.z)[0];
    racer.magnet = 6;
    if (target && !target.shield) {
      target.abducted = 1.0;
      target.abductFrom = target.z;
      target.speed *= 0.25;
      target.boost = 0;
      state.mothership = { target, owner: racer, life: 1.45 };
      if (racer.isPlayer || target.isPlayer) audio.abduct();
      if (racer.isPlayer) showBanner("🛸 MOTHERSHIP!", `Abducting ${target.def.name} for 1s…`, 1.2);
      if (target.isPlayer) showBanner("🛸 ABDUCTED!", "The mothership has you!", 1.2);
    } else {
      if (target && target.shield) target.shield = false;
      if (racer.isPlayer) { audio.magnet(); showBanner("🛸 MOTHERSHIP!", target ? "Shield blocked the beam!" : "No rival ahead — pearls incoming", 1.1); }
    }
  } else if (item === "comet") {
    const ahead = state.racers.filter((r) => r !== racer && !r.hidden && !r.finished && r.z > racer.z)
      .sort((a, b) => a.z - b.z)[0];
    if (ahead) hitRacer(ahead, racer, "COMET HIT!");
    if (racer.isPlayer) { audio.comet(); showBanner("COMET AWAY!", ahead ? `Homing on ${ahead.def.name}` : "No target ahead", 1.1); }
  } else if (item === "cloak") {
    racer.cloak = 5;
    if (racer.isPlayer) { audio.cloak(); showBanner("CLOAKED!", "Invisible + untouchable", 1.1); }
  } else if (item === "emp") {
    let hit = 0;
    for (const other of state.racers) {
      if (other === racer || other.hidden || other.finished) continue;
      if (Math.abs(other.z - racer.z) < SEGMENT_LENGTH * 14 && other.cloak <= 0 && other.star <= 0) {
        other.speed *= 0.45; other.boost = 0; hit++;
      }
    }
    if (racer.isPlayer) { audio.emp(); showBanner("EMP PULSE!", `${hit} UFOs slowed`, 1.1); }
  } else if (item === "star") {
    racer.star = 6; racer.boost = Math.max(racer.boost, 2.2);
    if (racer.isPlayer) { audio.star(); showBanner("STAR FUEL!", "Ram through rivals!", 1.1); }
  } else if (item === "bubble") {
    const dropZ = racer.z - SEGMENT_LENGTH * 1.6;
    state.bubbles.push({
      z: dropZ, x: racer.x, owner: racer, age: 0, life: 26,
      segmentIndex: segmentAt(state.track.segments, dropZ).index,
    });
    if (racer.isPlayer) { audio.mine(); showBanner("PLASMA MINE DROPPED", "", 0.9); }
  }
}

// Drift charge is banked on release; spend 1 charge to laser the rival
// ahead (one shot) or to hover-boost over sandbars and rough ground.
function hitRacer(target, attacker, label) {
  if (target.cloak > 0 || target.star > 0) return false;
  if (target.shield) {
    target.shield = false;
    if (target.isPlayer) showBanner("SHIELD SAVED YOU!", "", 1.2);
    return false;
  }
  target.spin = 1.7; target.boost = 0; target.hover = 0;
  if (target.isPlayer) { audio.spin(); showBanner("LASERED!", "You spun out!", 1.4); }
  else if (attacker && attacker.isPlayer) showBanner(`${target.def.name} SPUN!`, label, 1.2);
  return true;
}
function fireLaser(racer) {
  if (racer.charge < 1 || racer.spin > 0 || state.screen !== "racing") {
    if (racer.isPlayer) showBanner("NO CHARGE", "Drift to charge your laser", 0.9);
    return;
  }
  racer.charge -= 1;
  if (racer.isPlayer) state.profile.lasers = (state.profile.lasers || 0) + 1;
  const target = state.racers
    .filter((r) => r !== racer && !r.hidden && !r.finished
      && r.z > racer.z && r.z - racer.z < SEGMENT_LENGTH * 22
      && Math.abs(r.x - racer.x) < 0.85)
    .sort((a, b) => a.z - b.z)[0] || null;
  state.lasers.push({ from: racer, target, life: 0.32, missX: racer.x + (rng() - 0.5) * 0.4 });
  if (racer.isPlayer || (target && target.isPlayer)) audio.laser();
  if (target) hitRacer(target, racer, "Laser hit!");
  else if (racer.isPlayer) showBanner("LASER MISSED", "Line up behind a rival", 0.9);
}
function activateHover(racer) {
  if (racer.charge < 1 || racer.spin > 0 || state.screen !== "racing") {
    if (racer.isPlayer) showBanner("NO CHARGE", "Drift to charge hover", 0.9);
    return;
  }
  racer.charge -= 1;
  if (racer.isPlayer) state.profile.hovers = (state.profile.hovers || 0) + 1;
  racer.hover = 2.4;
  racer.boost = Math.max(racer.boost, 1.1);
  if (racer.isPlayer) { audio.hover(); showBanner("HOVER BOOST!", "Floating over everything", 1.0); }
}

function collectPickups(racer) {
  const seg = segmentAt(state.track.segments, racer.z);
  for (const pickup of seg.pickups) {
    if (pickup.taken) continue;
    const reach = pickup.kind === "pearl" && racer.magnet > 0 ? 0.85 : 0.34;
    if (!overlap(racer.x, 0.34, pickup.offset, reach)) continue;
    if (pickup.kind === "item") {
      if (racer.item) continue;
      pickup.taken = true;
      pickup.respawn = 9;
      state.takenPickups.push(pickup);
      grantItem(racer);
      if (racer.isPlayer) {
        audio.pickup();
        showBanner("ITEM BOX!", "Space item · F laser · G hover", 1.0);
        burst(W2S(racer), 14, "#7fe7ff");
      }
    } else {
      pickup.taken = true;
      pickup.respawn = 14;
      state.takenPickups.push(pickup);
      racer.pearls += 1;
      racer.speed = Math.min(MAX_SPEED * 1.05, racer.speed + MAX_SPEED * 0.012);
      if (racer.isPlayer) {
        audio.pearl();
        burst(W2S(racer), 8, "#ffd9ec");
      }
    }
  }
}

function W2S() { return { x: VIEW.width / 2, y: VIEW.height - 150 }; }

function burst(at, count, color) {
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2;
    const sp = 60 + rng() * 220;
    state.particles.push({
      x: at.x, y: at.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 90,
      life: 0.55 + rng() * 0.5, size: 3 + rng() * 5, color,
    });
  }
}

// ---------------------------------------------------------------- tide
// The tide cycles roughly every 36s (faster in storm layouts) and its
// baseline rises each lap, so lap 3 is wetter and slicker than lap 1.
function updateTide(dt) {
  const def = state.track.def;
  const lap = Math.min(state.racers[0].lap, TOTAL_LAPS);
  state.tidePhase += dt * (Math.PI * 2 / 36) * (def.tideRate || 1);
  const baseline = 0.30 + (lap - 1) * 0.16;
  state.tideLevel = clamp(baseline + Math.sin(state.tidePhase) * 0.34, 0.02, 0.98);
  const wasOpen = state.shortcutOpen;
  state.shortcutOpen = state.tideLevel > 0.64;
  state.tideState = state.shortcutOpen ? "high"
    : state.tideLevel < 0.30 ? "low"
    : Math.cos(state.tidePhase) > 0 ? "rising" : "falling";
  if (state.screen === "racing" && state.shortcutOpen !== wasOpen) {
    if (state.shortcutOpen) showBanner("HIGH TIDE!", "Tide channel open — ride the left edge!", 1.6);
    else showBanner("TIDE FALLING", "Channel closed — sandbars drag the edges", 1.4);
  }
}
const weatherGrip = () => state.weather === "storm" ? 0.82 : state.weather === "snow" ? 0.86 : 1;
const tideGrip = () => (state.track.def.grip || 1) * (state.shortcutOpen ? 0.84 : state.tideState === "low" ? 1.06 : 1) * weatherGrip();

// Standing water (storm) / frozen ice patches (snow): the puddle zones laid
// into the track. Hitting one at speed aquaplanes — steering goes vague and
// the kart keeps sliding the way it was already going. Hover flies over.
function puddleAt(racer) {
  if (state.weather === "sunny" || racer.hover > 0) return null;
  const seg = segmentAt(state.track.segments, racer.z);
  if (!seg) return null;
  // Deep snowdrift on one edge (snow only) slides like an ice patch.
  if (state.weather === "snow" && seg.snowPatch
      && Math.abs(racer.x - seg.snowPatch.x) < seg.snowPatch.w / 2) {
    return seg.snowPatch;
  }
  const puddle = seg.puddle;
  return puddle && Math.abs(racer.x - puddle.x) < puddle.w / 2 ? puddle : null;
}
function updateAqua(racer, dt) {
  const puddle = puddleAt(racer);
  const speedRatio = racer.speed / MAX_SPEED;
  if (puddle && speedRatio > 0.35) {
    const ice = state.weather === "snow" ? 1.35 : 1; // frozen puddles are slicker
    racer.aqua = clamp(racer.aqua + dt * 4.2 * puddle.depth * ice, 0, 1);
    if (racer.isPlayer && racer.aqua > 0.25 && rng() < 0.85) {
      // Splash spray kicked up on both sides.
      for (const side of [-1, 1]) state.particles.push({
        x: VIEW.width / 2 + side * (70 + rng() * 40), y: VIEW.height - 44,
        vx: side * (120 + rng() * 190), vy: -(90 + rng() * 170),
        life: 0.5, size: 3 + rng() * 6,
        color: state.weather === "snow" ? "rgba(240,250,255,0.95)" : "rgba(160,220,255,0.95)",
      });
      if (rng() < 0.3) audio.splash();
    }
  } else {
    racer.aqua = Math.max(0, racer.aqua - dt * 1.2);
  }
  if (racer.isPlayer) state.aqua = racer.aqua;
  return racer.aqua;
}

// ---------------------------------------------------------------- physics
// Slipstream: tuck in behind a rival to build charge and top speed.
function slipstreamFor(racer) {
  let best = null;
  for (const other of state.racers) {
    if (other === racer || other.hidden || other.finished) continue;
    const dz = other.z - racer.z;
    if (dz > SEGMENT_LENGTH * 1.2 && dz < SEGMENT_LENGTH * 13 && Math.abs(other.x - racer.x) < 0.38) {
      if (!best || dz < best.dz) best = { other, dz };
    }
  }
  return best;
}

function updateHuman(player, dt, controls) {
  const seg = segmentAt(state.track.segments, player.z);
  const speedRatio = player.speed / MAX_SPEED;
  const steerInput = controls.steer;
  const gas = controls.gas;
  const brake = controls.brake;
  const wantDrift = controls.drift && steerInput !== 0 && speedRatio > 0.42 && player.spin <= 0;

  player.steerVisual += (clamp(steerInput, -1, 1) - player.steerVisual) * Math.min(1, dt * 10);
  if (player.isPlayer) { state.steerVisual = player.steerVisual; state.driftCharge = player.driftCharge; state.drifting = player.drifting; }

  // Slipstream builds while tucked behind a rival at speed.
  const slip = player.spin <= 0 && speedRatio > 0.55 ? slipstreamFor(player) : null;
  player.slipTarget = slip ? slip.other : null;
  if (player.isPlayer && Math.abs(player.x) > 0.45) {
    state.profile.lane = clamp((state.profile.lane || 0) + Math.sign(player.x) * dt * 0.12, -6, 6);
  }
  if (slip) {
    const before = player.slip;
    player.slip = clamp(player.slip + dt / 1.6, 0, 1);
    if (player.isPlayer && before < 0.25 && player.slip >= 0.25) audio.slip();
    if (player.slip >= 1) {
      player.slip = 0;
      player.charge = Math.min(2, player.charge + 1);
      if (player.isPlayer) state.profile.drifts = (state.profile.drifts || 0) + 1;
      player.boost = Math.max(player.boost, 0.9);
      if (player.isPlayer) { audio.boost(); showBanner("SLIPSTREAM BURST!", "+1 charge · F laser / G hover", 1.1); }
    }
    if (rng() < 0.7) state.particles.push({
      x: VIEW.width / 2 + (rng() - 0.5) * 320, y: VIEW.height - 120 - rng() * 160,
      vx: (rng() - 0.5) * 60, vy: 260 + rng() * 200,
      life: 0.3, size: 2 + rng() * 3, color: "rgba(182,255,94,0.9)",
    });
  } else {
    player.slip = Math.max(0, player.slip - dt * 0.8);
  }

  if (player.spin > 0) {
    player.spin -= dt;
    player.speed = Math.max(MAX_SPEED * 0.10, player.speed - MAX_SPEED * 1.4 * dt);
  } else {
    const offroad = Math.abs(player.x) > 1 && player.hover <= 0;
    let topSpeed = MAX_SPEED * (offroad ? 0.40 : 1) * (0.96 + player.def.stats[0] * 0.012);
    if (state.tideState === "low" && Math.abs(player.x) > 0.82 && !offroad && player.hover <= 0) topSpeed *= 0.72;
    const inChannel = state.shortcutOpen && player.x < -0.72 && player.x > -1.25;
    if (inChannel) {
      topSpeed = Math.max(topSpeed, MAX_SPEED * 1.14);
      if (player.isPlayer && rng() < 0.6) state.particles.push({
        x: VIEW.width / 2 - 150 + (rng() - 0.5) * 120, y: VIEW.height - 50,
        vx: -40 - rng() * 80, vy: -70 - rng() * 90,
        life: 0.45, size: 4 + rng() * 6, color: "rgba(127,231,255,0.9)",
      });
    }
    if (slip) topSpeed *= 1 + player.slip * 0.10;
    if (player.hover > 0) topSpeed = Math.max(topSpeed, MAX_SPEED * 1.20);
    if (player.boost > 0) topSpeed = MAX_SPEED * 1.34;
    if (player.isPlayer && state.launchPenalty > 0) topSpeed = Math.min(topSpeed, MAX_SPEED * 0.45);
    const accelStat = 0.9 + player.def.stats[1] * 0.05;
    if (gas) player.speed += (MAX_SPEED / 4.2) * accelStat * dt * (player.boost > 0 ? 1.7 : 1);
    else player.speed -= (MAX_SPEED / 7) * dt;
    if (brake) player.speed -= (MAX_SPEED / 1.7) * dt;
    if (offroad && player.speed > topSpeed) player.speed -= (MAX_SPEED / 1.4) * dt;
    player.speed = clamp(player.speed, 0, topSpeed);

    const aqua = updateAqua(player, dt);
    const handling = 0.9 + player.def.stats[2] * 0.05;
    // Aquaplaning: steering authority collapses, the bend throws you wide,
    // and the kart keeps sliding in its old direction (player.slide).
    const steerPower = dt * (1.15 + speedRatio * 1.5) * (player.drifting ? 1.45 : 1)
      * tideGrip() * handling * (1 - 0.62 * aqua);
    const steerDelta = clamp(steerInput, -1, 1) * steerPower * clamp(speedRatio * 1.6, 0, 1);
    player.slide = player.slide * Math.exp(-dt * (aqua > 0.05 ? 2.2 : 6))
      + steerDelta * aqua * 0.9;
    player.x += steerDelta + player.slide * dt * 0.9;
    player.x -= seg.curve * speedRatio * speedRatio * dt * 0.30 / tideGrip() * (1 + 1.1 * aqua);
    if (aqua > 0.05) player.speed -= MAX_SPEED * 0.10 * aqua * dt; // water drag
    player.x = clamp(player.x, -2.35, 2.35);
    if (offroad && speedRatio > 0.25 && player.isPlayer && rng() < 0.5) {
      state.particles.push({
        x: VIEW.width / 2 + (rng() - 0.5) * 190, y: VIEW.height - 40,
        vx: (rng() - 0.5) * 160, vy: -60 - rng() * 120,
        life: 0.5, size: 5 + rng() * 7, color: "rgba(190,160,110,0.85)",
      });
    }
  }

  // Drift: release for a mini-turbo AND bank 1 charge (laser or hover).
  if (wantDrift) {
    if (!player.drifting && player.isPlayer) audio.drift();
    player.drifting = true;
    player.driftCharge = clamp(player.driftCharge + dt / (state.shortcutOpen ? 0.95 : 1.35), 0, 1);
    if (player.isPlayer) for (const side of [-1, 1]) {
      state.particles.push({
        x: VIEW.width / 2 + side * 92, y: VIEW.height - 46,
        vx: side * (60 + rng() * 90), vy: -30 - rng() * 70,
        life: 0.42, size: 4 + rng() * 5,
        color: player.driftCharge > 0.66 ? "#ff8a2a" : "#bfe9ff",
      });
    }
  } else if (player.drifting) {
    player.drifting = false;
    if (player.driftCharge > 0.35) {
      player.boost = Math.max(player.boost, 0.55 + player.driftCharge * 1.05);
      player.charge = Math.min(2, player.charge + 1);
      if (player.isPlayer) {
        audio.boost();
        showBanner(player.driftCharge > 0.85 ? "SUPER DRIFT + CHARGE!" : "DRIFT TURBO + CHARGE!",
          "F = laser ahead · G = hover boost", 1.1);
      }
    }
    player.driftCharge = 0;
  }
  if (player.isPlayer) { state.driftCharge = player.driftCharge; state.drifting = player.drifting; }

  if (player.boost > 0) {
    player.boost -= dt;
    if (player.isPlayer) state.speedLines = Math.min(1, state.speedLines + dt * 3);
  } else if (player.isPlayer) {
    state.speedLines = Math.max(0, state.speedLines - dt * 2.2);
  }
  if (player.magnet > 0) player.magnet -= dt;
  if (player.hover > 0) player.hover -= dt;
  if (player.cloak > 0) player.cloak -= dt;
  if (player.star > 0) player.star -= dt;

  advanceRacer(player, dt, player.isPlayer);
  if (player.isPlayer) state.skyOffset += seg.curve * speedRatio * dt * 46;
}

function humanControls(which) {
  if (which === 1) { // P2: arrows + , . /
    return {
      steer: (keys.has("arrowright") ? 1 : 0) - (keys.has("arrowleft") ? 1 : 0),
      gas: keys.has("arrowup"), brake: keys.has("arrowdown"),
      drift: keys.has("shift") || keys.has("/"),
    };
  }
  if (state.mode === "versus") { // P1: WASD + Shift
    return {
      steer: (keys.has("d") ? 1 : 0) - (keys.has("a") ? 1 : 0) + pointerSteer,
      gas: keys.has("w") || pointerGas, brake: keys.has("s"),
      drift: keys.has("shift"),
    };
  }
  return {
    steer: (keys.has("arrowright") || keys.has("d") ? 1 : 0)
      - (keys.has("arrowleft") || keys.has("a") ? 1 : 0) + pointerSteer,
    gas: keys.has("arrowup") || keys.has("w") || pointerGas,
    brake: keys.has("arrowdown") || keys.has("s"),
    drift: keys.has("shift"),
  };
}

function updateAI(racer, dt) {
  const seg = segmentAt(state.track.segments, racer.z);
  const player = state.racers[0];
  const difficulty = DIFFICULTIES[state.selectedDifficulty];
  if (racer.spin > 0) {
    racer.spin -= dt;
    racer.speed = Math.max(MAX_SPEED * 0.10, racer.speed - MAX_SPEED * 1.4 * dt);
  } else {
    const gap = racer.z - player.z;
    const rubberBand = clamp(1 - gap / 26000, 0.93, 1.075); // strong adaptive AI
    const curveSlow = 1 - Math.min(0.26, Math.abs(seg.curve) * 0.030) / racer.def.skill;
    const aiSlip = slipstreamFor(racer);
    racer.slipTarget = aiSlip ? aiSlip.other : null;
    if (aiSlip) racer.slip = clamp(racer.slip + dt / 1.8, 0, 1);
    else racer.slip = Math.max(0, racer.slip - dt * 0.8);
    if (racer.slip >= 1) { racer.slip = 0; racer.charge = Math.min(2, racer.charge + 1); racer.boost = Math.max(racer.boost, 0.8); }
    if (Math.abs(seg.curve) > 2.5 && racer.speed > MAX_SPEED * 0.6) {
      const learnDrift = (state.profile.drifts || 0) >= 6 ? 1.45 : 1;
      racer.driftCharge = clamp(racer.driftCharge + dt / 1.5 * learnDrift, 0, 1);
      if (racer.driftCharge >= 1) { racer.driftCharge = 0; racer.charge = Math.min(2, racer.charge + 1); racer.boost = Math.max(racer.boost, 0.7); }
    }
    const aqua = updateAqua(racer, dt);
    let target = MAX_SPEED * racer.def.skill * difficulty.aiScale * rubberBand * curveSlow
      * (1 - 0.16 * aqua)
      * (1 + racer.slip * 0.08) * (racer.hover > 0 ? 1.16 : 1)
      * (state.shortcutOpen && racer.x < -0.72 ? 1.10 : state.tideState === "low" && Math.abs(racer.x) > 0.82 ? 0.78 : 1)
      * (0.97 + tideGrip() * 0.03);
    if (Math.abs(racer.x) > 1) target = Math.min(target, MAX_SPEED * 0.42);
    if (racer.boost > 0) { target = MAX_SPEED * 1.3; racer.boost -= dt; }
    if (racer.finished) target = MAX_SPEED * 0.55;
    const accel = racer.speed < target ? MAX_SPEED / 4.6 : MAX_SPEED / 2.2;
    racer.speed += clamp(target - racer.speed, -accel * dt, accel * dt);
    racer.speed = clamp(racer.speed, 0, MAX_SPEED * 1.34);

    // Racing line: sway between lanes, lean into bends, dodge bubbles and karts.
    let targetX = racer.laneBias + Math.sin(state.time * 0.35 * racer.aggression + racer.lanePhase) * 0.5
      - seg.curve * 0.085;
    if ((state.profile.lasers || 0) >= 3 && gap > 0 && gap < SEGMENT_LENGTH * 24) {
      targetX += Math.sin(state.time * 5.2 + racer.lanePhase) * 0.55;
    }
    if (Math.abs(state.profile.lane || 0) > 2 && gap > 0 && gap < SEGMENT_LENGTH * 18) {
      targetX = Math.sign(state.profile.lane) * 0.62;
    }
    if ((state.profile.hovers || 0) >= 3 && player.hover > 0 && racer.charge >= 1
      && gap > 0 && gap < SEGMENT_LENGTH * 20) activateHover(racer);
    for (const bubble of state.bubbles) {
      const dz = bubble.z - racer.z;
      if (dz > 0 && dz < SEGMENT_LENGTH * 7 && Math.abs(bubble.x - racer.x) < 0.45) {
        targetX = bubble.x + (racer.x >= bubble.x ? 0.72 : -0.72);
      }
    }
    for (const other of state.racers) {
      if (other === racer) continue;
      const dz = other.z - racer.z;
      if (dz > 0 && dz < SEGMENT_LENGTH * 2.2 && Math.abs(other.x - racer.x) < 0.4) {
        targetX = other.x + (racer.x >= other.x ? 0.62 : -0.62);
        if (other.speed < racer.speed * 0.82) racer.speed *= 0.985;
      }
    }
    if (state.shortcutOpen && racer.number % 3 === 0) targetX = -0.88; // some rivals ride the channel
    // Rivals steer around standing water / ice when they spot it ahead,
    // and wobble while aquaplaning through it.
    if (state.weather !== "sunny" && racer.hover <= 0) {
      const ahead = segmentAt(state.track.segments, racer.z + SEGMENT_LENGTH * 9);
      const hazard = ahead && (state.weather === "snow" && ahead.snowPatch ? ahead.snowPatch : ahead.puddle);
      if (hazard && Math.abs(racer.x - hazard.x) < hazard.w / 2 + 0.15) {
        targetX = hazard.x + (racer.x >= hazard.x ? 0.78 : -0.78);
      }
      if (aqua > 0.1) targetX += Math.sin(state.time * 7 + racer.lanePhase) * 0.45 * aqua;
    }
    targetX = clamp(targetX, state.tideState === "low" ? -0.72 : -0.92, state.tideState === "low" ? 0.72 : 0.92);
    const before = racer.x;
    racer.x += clamp(targetX - racer.x, -dt * 1.5, dt * 1.5);
    racer.steerVisual = clamp((racer.x - before) / Math.max(dt, 0.001), -1, 1);
  }
  if (racer.magnet > 0) racer.magnet -= dt;
  if (racer.hover > 0) racer.hover -= dt;
  if (racer.cloak > 0) racer.cloak -= dt;
  if (racer.star > 0) racer.star -= dt;
  if (racer.charge >= 1 && state.screen === "racing" && racer.spin <= 0 && rng() < dt * 0.55) {
    if (slipstreamFor(racer)) fireLaser(racer);
    else if (state.tideState === "low" || Math.abs(racer.x) > 0.9) activateHover(racer);
  }
  if (racer.item && state.screen === "racing") {
    racer.itemTimer -= dt;
    if (racer.itemTimer <= 0) useItem(racer);
  }
  advanceRacer(racer, dt, false);
}

function advanceRacer(racer, dt, isPlayer) {
  const prevLap = Math.floor(racer.z / state.track.length) + 1;
  racer.z += racer.speed * dt;
  const newLap = Math.floor(racer.z / state.track.length) + 1;
  racer.lap = Math.max(1, newLap);
  if (newLap > prevLap && prevLap >= 1 && !racer.finished) {
    if (isPlayer) {
      const lapTime = state.raceTime - state.lapStart;
      state.lapStart = state.raceTime;
      if (state.bestLap == null || lapTime < state.bestLap) state.bestLap = lapTime;
      if (newLap > TOTAL_LAPS) finishPlayer();
      else if (newLap === TOTAL_LAPS) { showBanner("FINAL LAP!", `Lap time ${lapTime.toFixed(2)}s`, 2); audio.lap(); }
      else { showBanner(`LAP ${newLap} — TIDE RISING`, `Lap time ${lapTime.toFixed(2)}s · grip falling`, 1.8); audio.lap(); }
    } else if (newLap > TOTAL_LAPS) {
      racer.finished = true;
      racer.finishTime = state.raceTime;
    }
  }
  if (!racer.finished && !racer.hidden) collectPickups(racer);
  if (state.mode === "ghost" && isPlayer && state.screen === "racing") {
    if (!state.ghostSamples.length || state.raceTime - state.ghostSamples[state.ghostSamples.length - 1][0] > 0.2) {
      state.ghostSamples.push([+state.raceTime.toFixed(2), Math.round(racer.z), +racer.x.toFixed(2)]);
    }
  }
}

// Ghost replay: recorded best run if present, else a pace UFO at 97% speed.
function updateGhost(dt) {
  const ghost = state.racers[1];
  state.ghostTime += dt;
  const samples = state.ghostBest && state.ghostBest.samples;
  if (samples && samples.length > 2) {
    let i = ghost.ghostIndex || 0;
    while (i < samples.length - 1 && samples[i + 1][0] < state.ghostTime) i++;
    ghost.ghostIndex = i;
    const a = samples[i], b = samples[Math.min(i + 1, samples.length - 1)];
    const span = Math.max(0.01, b[0] - a[0]);
    const t = clamp((state.ghostTime - a[0]) / span, 0, 1);
    ghost.z = a[1] + (b[1] - a[1]) * t;
    ghost.x = a[2] + (b[2] - a[2]) * t;
    ghost.speed = MAX_SPEED * 0.95;
    ghost.lap = Math.max(1, Math.floor(ghost.z / state.track.length) + 1);
    if (ghost.z >= state.track.length * TOTAL_LAPS && !ghost.finished) {
      ghost.finished = true; ghost.finishTime = state.ghostBest.time;
    }
  } else {
    ghost.speed = MAX_SPEED * 0.965;
    ghost.x = Math.sin(state.ghostTime * 0.5) * 0.45;
    ghost.z += ghost.speed * dt;
    ghost.lap = Math.max(1, Math.floor(ghost.z / state.track.length) + 1);
    if (ghost.z >= state.track.length * TOTAL_LAPS && !ghost.finished) {
      ghost.finished = true; ghost.finishTime = state.raceTime;
    }
  }
}

function finishPlayer() {
  const player = state.racers[0];
  player.finished = true;
  player.finishTime = state.raceTime;
  // Project unfinished rivals' times from their remaining distance so the
  // final table is complete the moment the player crosses the line.
  const finishZ = state.track.length * TOTAL_LAPS;
  for (const racer of state.racers) {
    if (racer.finished) continue;
    const remaining = Math.max(0, finishZ - racer.z);
    const pace = Math.max(MAX_SPEED * 0.55, racer.speed);
    racer.finishTime = state.raceTime + remaining / pace;
    racer.finished = true;
    racer.projected = true;
  }
  updateStandings();
  if (state.mode === "cup") {
    const points = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
    state.standings.forEach((racer, i) => {
      state.cupPoints[racer.def.name] = (state.cupPoints[racer.def.name] || 0) + (points[i] || 0);
    });
    if (state.cupRace >= 3) {
      const table = Object.entries(state.cupPoints).sort((a, b) => b[1] - a[1]);
      const place = table.findIndex(([name]) => name === player.def.name) + 1;
      state.cupMedal = place === 1 ? "GOLD" : place === 2 ? "SILVER" : place === 3 ? "BRONZE" : "";
      if (state.cupMedal) store.set("ntu-medal", state.cupMedal);
    }
  }
  if (state.mode === "ghost") {
    const prev = state.ghostBest && state.ghostBest.time;
    if (!prev || state.raceTime < prev) {
      store.set(`ntu-ghost-${state.track.def.id}`,
        JSON.stringify({ time: +state.raceTime.toFixed(3), samples: state.ghostSamples }));
      state.ghostBest = { time: state.raceTime, samples: state.ghostSamples };
      showBanner("NEW GHOST SAVED!", "Beat yourself next run", 2);
    }
  }
  saveSeason(state.position);
  state.screen = "results";
  audio.fanfare();
  audio.setEngine(0, false);
}

function updateCollisions(dt) {
  const player = state.racers[0];
  state.bumpCooldown = Math.max(0, state.bumpCooldown - dt);
  for (const other of state.racers) {
    if (other.isPlayer) continue;
    const dz = other.z - player.z;
    if (other.hidden) continue;
    if (Math.abs(dz) < SEGMENT_LENGTH * 0.85 && overlap(player.x, 0.36, other.x, 0.36)) {
      if (player.star > 0 && other.spin <= 0) { hitRacer(other, player, "Star ram!"); continue; }
      if (other.star > 0 && player.spin <= 0) { hitRacer(player, other, "Star ram!"); continue; }
      const push = player.x >= other.x ? 1 : -1;
      player.x = clamp(player.x + push * dt * 2.4, -2.35, 2.35);
      other.x = clamp(other.x - push * dt * 1.6, -1.4, 1.4);
      if (dz > 0 && player.speed > other.speed) {
        player.speed = other.speed + (player.speed - other.speed) * 0.35;
        if (state.bumpCooldown <= 0) { audio.bump(); state.bumpCooldown = 0.4; }
      }
    }
  }
  // Soap bubbles: age, expire, and spin whoever runs through one.
  for (const bubble of [...state.bubbles]) {
    bubble.age += dt;
    bubble.life -= dt;
    if (bubble.life <= 0) {
      state.bubbles.splice(state.bubbles.indexOf(bubble), 1);
      continue;
    }
    if (bubble.age < 0.6) continue;
    for (const racer of state.racers) {
      if (racer === bubble.owner || racer.finished || racer.hidden) continue;
      if (Math.abs(racer.z - bubble.z) < SEGMENT_LENGTH * 0.8
        && overlap(racer.x, 0.34, bubble.x, 0.34)) {
        state.bubbles.splice(state.bubbles.indexOf(bubble), 1);
        if (racer.cloak > 0 || racer.star > 0) {
          // cloaked / star-fuelled UFOs pass straight through
        } else if (racer.shield) {
          racer.shield = false;
          if (racer.isPlayer) showBanner("SHIELD SAVED YOU!", "", 1.2);
        } else {
          racer.spin = 1.7;
          racer.boost = 0;
          if (racer.isPlayer) { audio.explosion(); showBanner("SPUN OUT!", "Plasma mine!", 1.4); }
          else if (bubble.owner.isPlayer) showBanner(`${racer.def.name} SPUN!`, "Your bubble landed", 1.2);
        }
        break;
      }
    }
  }
}

// Thunderstorm lightning: randomly telegraphs one racer, then strikes.
// The shield item is the counter — it absorbs the bolt and is consumed.
function strikeRacer(target) {
  state.lightning = 0.26;
  state.lightningStrike = { target, life: 0.38 };
  audio.thunder();
  for (let i = 0; i < 26; i++) {
    state.particles.push({
      x: 640 + (target.x - state.racers[0].x) * 240 + (rng() - 0.5) * 90,
      y: 430 + (rng() - 0.5) * 70,
      vx: (rng() - 0.5) * 320, vy: -rng() * 240,
      life: 0.5 + rng() * 0.5, size: 2 + rng() * 3,
      color: i % 3 ? "#bfe3ff" : "#ffd23f",
    });
  }
  if (target.shield || target.star > 0 || target.cloak > 0) {
    if (target.shield) target.shield = false;
    if (target.isPlayer) { audio.shield(); showBanner("⚡ SHIELD BLOCKED LIGHTNING!", "Anti-lightning shield consumed", 1.5); }
    else showBanner(`⚡ ${target.def.name} BLOCKED IT`, "Shield absorbed the lightning", 1.2);
    return;
  }
  target.spin = Math.max(target.spin, 1.5);
  target.speed *= 0.28;
  target.boost = 0;
  target.charge = 0;
  if (target.isPlayer) { audio.spin(); showBanner("⚡ STRUCK BY LIGHTNING!", "Grab a shield item to block the next bolt", 1.6); }
  else showBanner(`⚡ LIGHTNING HIT ${target.def.name}!`, "Random storm strike — shield item blocks it", 1.3);
}

function assignKartsToSegments() {
  for (const seg of state.track.segments) seg.karts.length = 0;
  for (const racer of state.racers) {
    segmentAt(state.track.segments, racer.z).karts.push(racer);
  }
}

function update(dt) {
  state.time += dt;
  if (state.bannerTimer > 0) state.bannerTimer -= dt;
  if (state.weather === "storm" && state.screen === "racing") {
    if (state.strikeWarning) {
      state.strikeWarning.timer -= dt;
      if (state.strikeWarning.timer <= 0) {
        const target = state.strikeWarning.target;
        state.strikeWarning = null;
        if (!target.finished && !target.hidden) strikeRacer(target);
      }
    } else {
      state.thunderTimer -= dt;
      if (state.thunderTimer <= 0) {
        state.thunderTimer = 3.2 + rng() * 4.6;
        state.lightning = 0.18;
        audio.thunder();
        // Most thunderclaps pick a random racer to strike after a warning.
        if (rng() < 0.78) {
          const pool = state.racers.filter((r) => !r.hidden && !r.finished && !r.abducted);
          if (pool.length) {
            const target = pool[Math.floor(rng() * pool.length)];
            state.strikeWarning = { target, timer: 0.55 };
            if (target.isPlayer) showBanner("⚡ LIGHTNING INCOMING!", target.shield ? "Your shield will block it" : "No shield — brace!", 0.8);
          }
        }
      }
    }
  }
  if (state.lightningStrike) {
    state.lightningStrike.life -= dt;
    if (state.lightningStrike.life <= 0) state.lightningStrike = null;
  }
  if (state.lightning > 0) state.lightning -= dt;
  for (const p of state.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; p.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  for (const pickup of [...state.takenPickups]) {
    pickup.respawn -= dt;
    if (pickup.respawn <= 0) {
      pickup.taken = false;
      state.takenPickups.splice(state.takenPickups.indexOf(pickup), 1);
    }
  }

  for (const laser of state.lasers) laser.life -= dt;
  state.lasers = state.lasers.filter((l) => l.life > 0);
  // Mothership abduction: lift for exactly 1s, then drop them back down.
  for (const racer of state.racers) {
    if (racer.abducted > 0) {
      racer.abducted -= dt;
      racer.speed = Math.min(racer.speed, MAX_SPEED * 0.12);
      racer.z -= MAX_SPEED * 0.10 * dt; // carried backwards while lifted
      if (racer.abducted <= 0) {
        racer.abducted = 0;
        racer.spin = Math.max(racer.spin, 0.55);
        racer.speed = MAX_SPEED * 0.18;
        if (racer.isPlayer || (state.mothership && state.mothership.owner.isPlayer)) audio.drop();
        if (racer.isPlayer) showBanner("DROPPED!", "Back on the track — go!", 1.0);
      }
    }
  }
  if (state.mothership) {
    state.mothership.life -= dt;
    if (state.mothership.life <= 0) state.mothership = null;
  }
  if (state.launchPenalty > 0) state.launchPenalty -= dt;
  if (state.screen === "countdown") {
    if (humanControls(0).gas && state.gasAt === null) state.gasAt = state.countdown;
    state.countdown -= dt;
    const beep = Math.ceil(state.countdown);
    if (beep < state.lastCountBeep && beep >= 1) {
      state.lastCountBeep = beep;
      audio.countdown(false);
    }
    if (state.countdown <= 0) {
      state.screen = "racing";
      state.lapStart = 0;
      audio.countdown(true);
      // Perfect start: first throttle press in the last 0.35s before GO.
      // Holding gas from early bogs the UFO down (launch penalty).
      const player = state.racers[0];
      if (state.gasAt !== null && state.gasAt <= 0.35) {
        state.launch = "perfect";
        player.boost = 1.5; player.charge = Math.min(2, player.charge + 1);
        audio.perfectStart(); showBanner("PERFECT START!", "+1 charge · F laser / G hover", 1.4);
        audio.boost();
      } else if (state.gasAt !== null && state.gasAt <= 1.1) {
        state.launch = "good";
        player.boost = 0.8;
        showBanner("GO!", "Good launch", 1.0);
      } else if (state.gasAt !== null) {
        state.launch = "early";
        state.launchPenalty = 0.9;
        audio.tooEarly(); showBanner("TOO EARLY!", "Bogged down — hit gas on GO", 1.3);
      } else {
        showBanner("GO!", "", 1.0);
      }
      for (const racer of state.racers) {
        if (!racer.isPlayer && !racer.hidden && rng() < 0.5) racer.boost = 0.4 + rng() * 0.6;
      }
    }
    assignKartsToSegments();
    return;
  }
  if (state.screen !== "racing") return;

  state.raceTime += dt;
  updateTide(dt);
  updateHuman(state.racers[0], dt, humanControls(0));
  if (state.mode === "versus") updateHuman(state.racers[1], dt, humanControls(1));
  else if (state.mode === "ghost") updateGhost(dt);
  for (const racer of state.racers) {
    if (racer.isPlayer || racer.hidden) continue;
    if ((state.mode === "versus" || state.mode === "ghost") && racer.isP2) continue;
    updateAI(racer, dt);
  }
  updateCollisions(dt);
  updateStandings();
  assignKartsToSegments();
  const player = state.racers[0];
  audio.setEngine(player.speed / MAX_SPEED, true);
  audio.updateMusic(dt, true);
}

// ---------------------------------------------------------------- input
window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) event.preventDefault();
  audio.ensure();
  if (key === "m") { state.muted = audio.toggleMute(); return; }
  if (state.screen === "menu") {
    if (key === "arrowleft" || key === "a") selectTrack((state.selectedTrack + 49) % 50);
    if (key === "arrowright" || key === "d") selectTrack((state.selectedTrack + 1) % 50);
    if (key === "arrowup" || key === "w") selectTrack((state.selectedTrack + 40) % 50);
    if (key === "arrowdown" || key === "s") selectTrack((state.selectedTrack + 10) % 50);
    if (key === "[") selectRacer((state.selectedRacer + RACERS.length - 1) % RACERS.length);
    if (key === "]") selectRacer((state.selectedRacer + 1) % RACERS.length);
    if (key === "g") setMode("gp");
    if (key === "c") setMode("cup");
    if (key === "t") setMode("ghost");
    if (key === "v") setMode("versus");
    if (key === "e") { state.weather = state.weather === "sunny" ? "storm" : state.weather === "storm" ? "snow" : "sunny"; audio.rainLoop(state.weather !== "sunny"); }
    if (key === "enter" || key === " ") {
      if (state.mode === "cup") { state.cupRace = 0; state.cupPoints = {}; }
      startRace();
    }
    return;
  }
  if (key === "p" || key === "escape") {
    if (state.screen === "racing") { state.screen = "paused"; audio.setEngine(0, false); }
    else if (state.screen === "paused") state.screen = "racing";
    return;
  }
  if (key === "r" && (state.screen === "paused" || state.screen === "results" || state.screen === "racing")) {
    startRace();
    return;
  }
  if (key === "q" && (state.screen === "paused" || state.screen === "results")) {
    state.screen = "menu";
    resetRace();
    state.screen = "menu";
    return;
  }
  if (state.screen === "racing") {
    if (key === " " || key === "x") useItem(state.racers[0]);
    if (key === "f") fireLaser(state.racers[0]);
    if (key === "g") activateHover(state.racers[0]);
    if (state.mode === "versus") {
      if (key === ",") useItem(state.racers[1]);
      if (key === ".") fireLaser(state.racers[1]);
      if (key === "/") activateHover(state.racers[1]);
    }
  }
  if (key === "n" && state.screen === "results" && state.mode === "cup" && state.cupRace < 3) {
    state.cupRace += 1;
    selectTrack((state.selectedTrack + 7) % 50);
    startRace();
    return;
  }
  keys.add(key === " " ? "space" : key);
});
window.addEventListener("keyup", (event) => {
  keys.delete(event.key.toLowerCase());
});

function setMode(mode) {
  state.mode = mode;
  resetRace();
  state.screen = "menu";
}
function selectRacer(index) {
  state.selectedRacer = index;
  resetRace();
  state.screen = "menu";
}
function selectTrack(index) {
  state.selectedTrack = index;
  state.track = buildTrack(TRACKS[index], seed);
  resetRace();
  state.screen = "menu";
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * VIEW.width,
    y: ((event.clientY - rect.top) / rect.height) * VIEW.height,
  };
}

canvas.addEventListener("pointerdown", (event) => {
  audio.ensure();
  const point = canvasPoint(event);
  for (const rect of state.uiRects) {
    if (point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h) {
      if (rect.id === "start") {
        if (state.mode === "cup") { state.cupRace = 0; state.cupPoints = {}; }
        startRace();
      }
      else if (rect.id === "again") startRace();
      else if (rect.id === "next") {
        state.cupRace += 1;
        selectTrack((state.selectedTrack + 7) % 50);
        startRace();
      }
      else if (rect.id.startsWith("mode-")) setMode(rect.id.slice(5));
      else if (rect.id === "racer-prev") selectRacer((state.selectedRacer + RACERS.length - 1) % RACERS.length);
      else if (rect.id === "racer-next") selectRacer((state.selectedRacer + 1) % RACERS.length);
      else if (rect.id === "menu") { resetRace(); state.screen = "menu"; }
      else if (rect.id.startsWith("track-")) selectTrack(Number(rect.id.slice(6)));
      else if (rect.id.startsWith("diff-")) state.selectedDifficulty = Number(rect.id.slice(5));
      else if (rect.id === "weather") { state.weather = state.weather === "sunny" ? "storm" : state.weather === "storm" ? "snow" : "sunny"; audio.rainLoop(state.weather !== "sunny"); }
      return;
    }
  }
  if (state.screen === "racing") {
    pointerGas = true;
    pointerSteer = point.x < VIEW.width / 3 ? -1 : point.x > (VIEW.width * 2) / 3 ? 1 : 0;
    if (point.y < 130) useItem(state.racers[0]);
  }
});
window.addEventListener("pointerup", () => { pointerGas = false; pointerSteer = 0; });

// ---------------------------------------------------------------- screenshot staging
// ?shot=start|play|item|end renders a deterministic real scene for screenshots.
function stageShot(kind) {
  if (kind === "start") {
    state.season = { points: 240, races: 18, wins: 7, podiums: 12, unlocked: 50 };
    state.profile = { lasers: 9, drifts: 14, hovers: 5, lane: -3.4 };
    state.screen = "menu";
    state.mode = "cup";
    state.time = 2.4;
    return;
  }
  // Distinct scenes per shot: sunset drift (play) vs neon final lap (item).
  state.selectedTrack = kind === "item" ? 2 : 0; // Eiffel neon / White House asphalt
  state.mode = kind === "end" ? "cup" : "gp";
  if (kind === "item") { state.weather = "storm"; state.lightning = 0.18; }
  startRace();
  state.screen = "racing";
  const player = state.racers[0];
  const length = state.track.length;
  if (kind === "play" || kind === "item") {
    if (kind === "play") {
      // Lap 2 in a Sunset Dune bend, drift turbo lit, rivals around.
      let bendZ = length * 0.42;
      for (let z = length * 0.3; z < length * 0.7; z += SEGMENT_LENGTH) {
        const seg = segmentAt(state.track.segments, z);
        const archAhead = state.track.segments
          .slice(seg.index, seg.index + 34)
          .some((sg) => sg.sprites.some((sp) => sp.kind === "arch" || sp.kind === "gantry"));
        if (Math.abs(seg.curve) >= 3 && !archAhead) { bendZ = z; break; }
      }
      player.z = length + bendZ;
      player.x = -0.18;
      player.speed = MAX_SPEED * 0.98;
      player.lap = 2;
      player.pearls = 14;
      player.item = "comet";
      player.boost = 1.2;
      player.shield = false;
      player.charge = 2;
      player.hover = 1.8;
      player.slip = 0.8;
      state.raceTime = 34.472;
      state.bestLap = 22.908;
      state.lapStart = 22.908;
      state.driftCharge = 0.72;
      state.speedLines = 0.8;
      state.steerVisual = -0.7;
      state.tideLevel = 0.86; state.tideState = "high"; state.shortcutOpen = true;
      state.skyOffset = 760;
      state.racers[4].abducted = 0.72;
      state.mothership = { target: state.racers[4], owner: player, life: 9 };
      showBanner("LASER + HOVER + MOTHERSHIP!", "Drift charge spent: laser ahead, mothership abducts a rival!", 9);
    } else {
      // Final lap at Neon Night Harbor, staged just before a row of item
      // boxes so the ? boxes, pearls and shield all read in one frame.
      const itemSegs = state.track.segments.filter(
        (sg) => sg.pickups.some((pk) => pk.kind === "item"));
      const clear = itemSegs.filter((sg) => !state.track.segments
        .slice(Math.max(0, sg.index - 16), sg.index + 26)
        .some((x) => x.sprites.some((sp) => sp.kind === "arch" || sp.kind === "gantry")));
      const pool = clear.length ? clear : itemSegs;
      const target = pool[Math.floor(pool.length * 0.55)] || pool[0];
      player.z = length * 2 + target.index * SEGMENT_LENGTH - SEGMENT_LENGTH * 13;
      player.x = 0.12;
      player.speed = MAX_SPEED * 0.9;
      player.lap = 3;
      player.pearls = 21;
      player.item = "star";
      player.boost = 0;
      player.shield = true;
      player.charge = 1;
      player.star = 4;
      state.raceTime = 57.906;
      state.bestLap = 22.415;
      state.lapStart = 45.323;
      state.driftCharge = 0.3;
      state.speedLines = 0;
      state.steerVisual = 0.35;
      const bubbleZ = player.z + SEGMENT_LENGTH * 8;
      state.bubbles.push({
        z: bubbleZ, x: -0.5, owner: state.racers[2], age: 2, life: 20,
        segmentIndex: segmentAt(state.track.segments, bubbleZ).index,
      });
      state.tideLevel = 0.92; state.tideState = "high"; state.shortcutOpen = true;
      state.lightningStrike = { target: state.racers[1], life: 9 };
      state.aqua = 0.85; player.aqua = 0.85; // mid-puddle aquaplane
      showBanner("⚡ LIGHTNING STRIKE!", "Shield blocks the bolt · puddles aquaplane — hover skips them", 9);
    }
    const offsets = kind === "item"
      ? [0, 3400, 2100, -900, 4600, -1900, -3000, -4200, 5600, -5200, 1300, -6200, 6800, -7200, 8000, -8200]
      : [0, 1500, 720, -640, 2600, -1500, -2600, -3600, 3600, -4600, 4600, -5600, 5600, -6600, 6600, -7600];
    const lanes = [-0.18, 0.42, -0.55, 0.3, -0.1, 0.58, -0.4, 0.15, -0.62, 0.66, -0.28, 0.5, -0.5, 0.24, -0.36, 0.6];
    state.racers.forEach((racer, i) => {
      if (i === 0) return;
      racer.z = player.z + offsets[i];
      racer.x = lanes[i];
      racer.speed = MAX_SPEED * 0.92;
      racer.lap = player.lap;
      racer.pearls = 6 + i;
    });
    if (kind === "play") {
      // A laser beam mid-flight toward the rival directly ahead.
      state.lasers.push({ from: player, target: state.racers[4], life: 9, missX: 0 });
      state.racers[4].x = -0.12;
    }
    state.bannerTimer = 9;
    for (let i = 0; i < 70; i++) {
      const side = i % 2 ? 1 : -1;
      state.particles.push({
        x: 640 + side * (60 + rng() * 190), y: 600 + rng() * 55,
        vx: side * (80 + rng() * 260), vy: -40 - rng() * 190,
        life: 0.4 + rng() * 0.6, size: 2 + rng() * 5,
        color: ["#ff8a2a", "#ffd23f", "#7fe7ff", "rgba(255,255,255,0.85)"][i % 4],
      });
    }
    updateStandings();
    assignKartsToSegments();
    return;
  }
  if (kind === "end") {
    state.raceTime = 69.952;
    state.bestLap = 22.650;
    const times = Array.from({ length: RACERS.length }, (_, i) => 69.952 + i * 0.42 + (i % 3) * 0.13);
    const order = [0, 1, 3, 2, 4, 6, 5, 7, 8, 9];
    order.forEach((racerIndex, place) => {
      const racer = state.racers[racerIndex];
      racer.finished = true;
      racer.finishTime = times[place];
      racer.z = length * TOTAL_LAPS - place * 900;
      racer.pearls = 18 - place * 2;
    });
    state.itemsUsed = 7;
    state.cupRace = 3;
    state.cupMedal = "GOLD";
      state.season = { points: 240, races: 18, wins: 7, podiums: 12, unlocked: 50 };
      state.profile = { lasers: 9, drifts: 14, hovers: 5, lane: -3.4 };
    state.cupPoints = {};
    order.forEach((racerIndex, place) => {
      state.cupPoints[state.racers[racerIndex].def.name] = 92 - place * 5;
    });
    updateStandings();
    state.screen = "results";
    state.time = 3.2;
  }
}

// ---------------------------------------------------------------- boot & loop
resetRace();
state.screen = "menu";
const shot = params.get("shot");
if (shot) {
  stageShot(shot);
  drawScene(ctx, state);
  window.__kartShotReady = true;
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = clamp((now - last) / 1000, 0, 1 / 30);
    last = now;
    update(dt);
    drawScene(ctx, state);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
window.__kartState = state;
