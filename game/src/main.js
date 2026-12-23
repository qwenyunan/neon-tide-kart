// Neon Tide Kart — game state, input, kart physics, rival AI, items and race flow.
// Original offline kart racer: 8 karts, 3 laps, 12 tide-shifting circuits,
// drift boosts, item boxes, soap bubbles, pearl lines, podium ceremony.
// Signature mechanic: the tide rises and falls during every race — high tide
// floods a fast shortcut channel and slicks the asphalt, low tide exposes
// sandbars that drag the edges of the road.
import {
  VIEW, SEGMENT_LENGTH, MAX_SPEED, TOTAL_LAPS, RACERS, TRACKS, DIFFICULTIES,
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

const GRID_ORDER = [1, 2, 3, 4, 0, 5, 6, 7]; // player starts 5th on the grid

function makeRacers() {
  return RACERS.map((def, i) => ({
    def,
    number: i + 1,
    isPlayer: i === 0,
    x: 0, z: 0, speed: 0,
    lap: 1, finished: false, finishTime: null, projected: false,
    spin: 0, boost: 0, shield: false, item: null, itemTimer: 0,
    pearls: 0, steerVisual: 0,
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
  track: buildTrack(TRACKS[0], seed),
  racers: makeRacers(),
  standings: [],
  position: 5,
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
  state.racers = makeRacers();
  GRID_ORDER.forEach((racerIndex, slot) => {
    const racer = state.racers[racerIndex];
    const row = Math.floor(slot / 2);
    racer.x = slot % 2 === 0 ? -0.45 : 0.45;
    racer.z = -row * SEGMENT_LENGTH * 2.4 - SEGMENT_LENGTH * 2;
  });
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
  state.tidePhase = 0; state.tideLevel = 0.35;
  state.tideState = "rising"; state.shortcutOpen = false;
  updateStandings();
}

function startRace() {
  audio.ensure();
  resetRace();
  state.screen = "countdown";
  state.countdown = 3.4;
  state.lastCountBeep = 4;
  showBanner(state.track.def.name, `${TOTAL_LAPS} laps · ${state.track.def.weather} · watch the tide!`, 2.6);
}

function showBanner(main, sub = "", seconds = 1.8) {
  state.banner = main;
  state.bannerSub = sub;
  state.bannerTimer = seconds;
}

function updateStandings() {
  state.standings = [...state.racers].sort((a, b) => {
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
  if (place <= 2) racer.item = roll < 0.45 ? "bubble" : roll < 0.8 ? "shield" : "magnet";
  else if (place <= 5) racer.item = ITEM_KEYS[Math.floor(rng() * ITEM_KEYS.length)];
  else racer.item = roll < 0.55 ? "turbo" : roll < 0.8 ? "magnet" : "shield";
  racer.itemTimer = 1.2 + rng() * 2.4;
}

function useItem(racer) {
  if (!racer.item || racer.spin > 0) return;
  const item = racer.item;
  racer.item = null;
  if (racer.isPlayer) state.itemsUsed += 1;
  if (item === "turbo") {
    racer.boost = Math.max(racer.boost, 1.6);
    if (racer.isPlayer) { audio.boost(); showBanner("TURBO PEARL!", "", 0.9); }
  } else if (item === "shield") {
    racer.shield = true;
    if (racer.isPlayer) { audio.pickup(); showBanner("SHELL SHIELD UP", "", 0.9); }
  } else if (item === "magnet") {
    racer.magnet = 6;
    if (racer.isPlayer) { audio.pickup(); showBanner("PEARL MAGNET!", "Pearls drift toward you", 1.1); }
  } else if (item === "bubble") {
    const dropZ = racer.z - SEGMENT_LENGTH * 1.6;
    state.bubbles.push({
      z: dropZ, x: racer.x, owner: racer, age: 0, life: 26,
      segmentIndex: segmentAt(state.track.segments, dropZ).index,
    });
    if (racer.isPlayer) { audio.pickup(); showBanner("SOAP BUBBLE DROPPED", "", 0.9); }
  }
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
        showBanner("ITEM BOX!", "Press Space to use it", 1.0);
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
const tideGrip = () => (state.track.def.grip || 1) * (state.shortcutOpen ? 0.84 : state.tideState === "low" ? 1.06 : 1);

// ---------------------------------------------------------------- physics
function updatePlayer(dt) {
  const player = state.racers[0];
  const seg = segmentAt(state.track.segments, player.z);
  const speedRatio = player.speed / MAX_SPEED;
  const steerInput = (keys.has("arrowright") || keys.has("d") ? 1 : 0)
    - (keys.has("arrowleft") || keys.has("a") ? 1 : 0) + pointerSteer;
  const gas = keys.has("arrowup") || keys.has("w") || pointerGas;
  const brake = keys.has("arrowdown") || keys.has("s");
  const wantDrift = (keys.has("shift")) && steerInput !== 0 && speedRatio > 0.42 && player.spin <= 0;

  state.steerVisual += (clamp(steerInput, -1, 1) - state.steerVisual) * Math.min(1, dt * 10);
  player.steerVisual = state.steerVisual;

  if (player.spin > 0) {
    player.spin -= dt;
    player.speed = Math.max(MAX_SPEED * 0.10, player.speed - MAX_SPEED * 1.4 * dt);
  } else {
    const offroad = Math.abs(player.x) > 1;
    let topSpeed = MAX_SPEED * (offroad ? 0.40 : 1);
    // Low tide: exposed sandbars drag both edges. High tide: the flooded
    // left channel is a current-boosted shortcut.
    if (state.tideState === "low" && Math.abs(player.x) > 0.82 && !offroad) topSpeed *= 0.72;
    const inChannel = state.shortcutOpen && player.x < -0.72 && player.x > -1.25;
    if (inChannel) {
      topSpeed = Math.max(topSpeed, MAX_SPEED * 1.14);
      if (rng() < 0.6) state.particles.push({
        x: VIEW.width / 2 - 150 + (rng() - 0.5) * 120, y: VIEW.height - 50,
        vx: -40 - rng() * 80, vy: -70 - rng() * 90,
        life: 0.45, size: 4 + rng() * 6, color: "rgba(127,231,255,0.9)",
      });
    }
    if (player.boost > 0) topSpeed = MAX_SPEED * 1.34;
    if (gas) player.speed += (MAX_SPEED / 4.2) * dt * (player.boost > 0 ? 1.7 : 1);
    else player.speed -= (MAX_SPEED / 7) * dt;
    if (brake) player.speed -= (MAX_SPEED / 1.7) * dt;
    if (offroad && player.speed > topSpeed) player.speed -= (MAX_SPEED / 1.4) * dt;
    player.speed = clamp(player.speed, 0, topSpeed);

    // Steering authority grows with speed; centrifugal force pushes wide in bends.
    const steerPower = dt * (1.15 + speedRatio * 1.5) * (state.drifting ? 1.45 : 1) * tideGrip();
    player.x += clamp(steerInput, -1, 1) * steerPower * clamp(speedRatio * 1.6, 0, 1);
    player.x -= seg.curve * speedRatio * speedRatio * dt * 0.30 / tideGrip();
    player.x = clamp(player.x, -2.35, 2.35);
    if (offroad && speedRatio > 0.25 && rng() < 0.5) {
      state.particles.push({
        x: VIEW.width / 2 + (rng() - 0.5) * 190, y: VIEW.height - 40,
        vx: (rng() - 0.5) * 160, vy: -60 - rng() * 120,
        life: 0.5, size: 5 + rng() * 7, color: "rgba(190,160,110,0.85)",
      });
    }
  }

  // Drift charge -> mini-turbo on release.
  if (wantDrift) {
    if (!state.drifting) audio.drift();
    state.drifting = true;
    state.driftCharge = clamp(state.driftCharge + dt / (state.shortcutOpen ? 0.95 : 1.35), 0, 1); // slick high tide charges faster
    for (const side of [-1, 1]) {
      state.particles.push({
        x: VIEW.width / 2 + side * 92, y: VIEW.height - 46,
        vx: side * (60 + rng() * 90), vy: -30 - rng() * 70,
        life: 0.42, size: 4 + rng() * 5,
        color: state.driftCharge > 0.66 ? "#ff8a2a" : "#bfe9ff",
      });
    }
  } else if (state.drifting) {
    state.drifting = false;
    if (state.driftCharge > 0.35) {
      player.boost = Math.max(player.boost, 0.55 + state.driftCharge * 1.05);
      audio.boost();
      showBanner(state.driftCharge > 0.85 ? "SUPER DRIFT TURBO!" : "DRIFT TURBO!", "", 0.9);
    }
    state.driftCharge = 0;
  }

  if (player.boost > 0) {
    player.boost -= dt;
    state.speedLines = Math.min(1, state.speedLines + dt * 3);
  } else {
    state.speedLines = Math.max(0, state.speedLines - dt * 2.2);
  }
  if (player.magnet > 0) player.magnet -= dt;

  advanceRacer(player, dt, true);
  state.skyOffset += seg.curve * speedRatio * dt * 46;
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
    const rubberBand = clamp(1 - gap / 26000, 0.94, 1.055);
    const curveSlow = 1 - Math.min(0.26, Math.abs(seg.curve) * 0.030) / racer.def.skill;
    let target = MAX_SPEED * racer.def.skill * difficulty.aiScale * rubberBand * curveSlow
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
    targetX = clamp(targetX, state.tideState === "low" ? -0.72 : -0.92, state.tideState === "low" ? 0.72 : 0.92);
    const before = racer.x;
    racer.x += clamp(targetX - racer.x, -dt * 1.5, dt * 1.5);
    racer.steerVisual = clamp((racer.x - before) / Math.max(dt, 0.001), -1, 1);
  }
  if (racer.magnet > 0) racer.magnet -= dt;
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
  if (!racer.finished) collectPickups(racer);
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
    if (Math.abs(dz) < SEGMENT_LENGTH * 0.85 && overlap(player.x, 0.36, other.x, 0.36)) {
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
      if (racer === bubble.owner || racer.finished) continue;
      if (Math.abs(racer.z - bubble.z) < SEGMENT_LENGTH * 0.8
        && overlap(racer.x, 0.34, bubble.x, 0.34)) {
        state.bubbles.splice(state.bubbles.indexOf(bubble), 1);
        if (racer.shield) {
          racer.shield = false;
          if (racer.isPlayer) showBanner("SHIELD SAVED YOU!", "", 1.2);
        } else {
          racer.spin = 1.7;
          racer.boost = 0;
          if (racer.isPlayer) { audio.spin(); showBanner("SPUN OUT!", "Soap bubble!", 1.4); }
          else if (bubble.owner.isPlayer) showBanner(`${racer.def.name} SPUN!`, "Your bubble landed", 1.2);
        }
        break;
      }
    }
  }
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

  if (state.screen === "countdown") {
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
      showBanner("GO!", "", 1.0);
      // A well-timed throttle press earns a launch boost.
      if (keys.has("arrowup") || keys.has("w")) state.racers[0].boost = 0.8;
    }
    assignKartsToSegments();
    return;
  }
  if (state.screen !== "racing") return;

  state.raceTime += dt;
  updateTide(dt);
  updatePlayer(dt);
  for (const racer of state.racers) if (!racer.isPlayer) updateAI(racer, dt);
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
    if (/^[1-9]$/.test(key)) selectTrack(Number(key) - 1);
    if (key === "0") selectTrack(9);
    if (key === "-") selectTrack(10);
    if (key === "=") selectTrack(11);
    if (key === "arrowleft" || key === "a") selectTrack((state.selectedTrack + 11) % 12);
    if (key === "arrowright" || key === "d") selectTrack((state.selectedTrack + 1) % 12);
    if (key === "arrowup" || key === "w") selectTrack((state.selectedTrack + 8) % 12);
    if (key === "arrowdown" || key === "s") selectTrack((state.selectedTrack + 4) % 12);
    if (key === "enter" || key === " ") startRace();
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
  if ((key === " " || key === "x") && state.screen === "racing") useItem(state.racers[0]);
  keys.add(key === " " ? "space" : key);
});
window.addEventListener("keyup", (event) => {
  keys.delete(event.key.toLowerCase());
});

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
      if (rect.id === "start" || rect.id === "again") startRace();
      else if (rect.id === "menu") { resetRace(); state.screen = "menu"; }
      else if (rect.id.startsWith("track-")) selectTrack(Number(rect.id.slice(6)));
      else if (rect.id.startsWith("diff-")) state.selectedDifficulty = Number(rect.id.slice(5));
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
    state.screen = "menu";
    state.time = 2.4;
    return;
  }
  // Distinct scenes per shot: sunset drift (play) vs neon final lap (item).
  state.selectedTrack = kind === "item" ? 11 : kind === "play" ? 6 : 3; // storm / dusk / storm menu backdrop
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
      player.item = "turbo";
      player.boost = 1.2;
      player.shield = false;
      state.raceTime = 34.472;
      state.bestLap = 22.908;
      state.lapStart = 22.908;
      state.driftCharge = 0.72;
      state.speedLines = 0.8;
      state.steerVisual = -0.7;
      state.tideLevel = 0.86; state.tideState = "high"; state.shortcutOpen = true;
      showBanner("HIGH TIDE — DRIFT TURBO!", "Tide channel open on the left!", 9);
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
      player.item = "shield";
      player.boost = 0;
      player.shield = true;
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
      showBanner("FINAL LAP — STORM SURGE!", "Item boxes ahead · shield up · channel open!", 9);
    }
    const offsets = kind === "item"
      ? [0, 3400, 2100, -900, 4600, -1900, -3000, -4200]
      : [0, 1500, 720, -640, 2600, -1500, -2600, -3600];
    const lanes = [-0.18, 0.42, -0.55, 0.3, -0.1, 0.58, -0.4, 0.15];
    state.racers.forEach((racer, i) => {
      if (i === 0) return;
      racer.z = player.z + offsets[i];
      racer.x = lanes[i];
      racer.speed = MAX_SPEED * 0.92;
      racer.lap = player.lap;
      racer.pearls = 6 + i;
    });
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
    const times = [69.952, 70.354, 70.891, 71.364, 73.270, 74.810, 75.370, 75.780];
    const order = [0, 1, 3, 2, 4, 6, 5, 7];
    order.forEach((racerIndex, place) => {
      const racer = state.racers[racerIndex];
      racer.finished = true;
      racer.finishTime = times[place];
      racer.z = length * TOTAL_LAPS - place * 900;
      racer.pearls = 18 - place * 2;
    });
    state.itemsUsed = 5;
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
