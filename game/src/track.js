// Road construction: turns a circuit's section list into projected segments,
// scenery, item boxes and pearl lines. Pure data — rendering lives in render.js.
import {
  SEGMENT_LENGTH, RUMBLE_LENGTH, ROAD_WIDTH, easeIn, easeInOut, makeRng,
} from "./config.js";

const SCENERY_KINDS = ["palm","pine","rock","sign","buoy","lamp","cactus","banner","crystal","antenna","dome"];

export function buildTrack(trackDef, seed = 7) {
  const rng = makeRng(seed * 7919 + [...trackDef.id].reduce((a, c) => a + c.charCodeAt(0) * 131, 0));
  const segments = [];
  let lastY = 0;

  function addSegment(curve, y) {
    const n = segments.length;
    segments.push({
      index: n,
      curve,
      p1: { world: { x: 0, y: lastY, z: n * SEGMENT_LENGTH }, camera: {}, screen: {} },
      p2: { world: { x: 0, y, z: (n + 1) * SEGMENT_LENGTH }, camera: {}, screen: {} },
      sprites: [],
      karts: [],
      pickups: [],
      color: Math.floor(n / RUMBLE_LENGTH) % 2,
      fog: 0,
      clip: 0,
      looped: false,
    });
    lastY = y;
  }

  function addRoad(enter, hold, leave, curve, hill) {
    const startY = lastY;
    const endY = startY + hill * SEGMENT_LENGTH;
    const total = enter + hold + leave;
    for (let n = 0; n < enter; n++) {
      addSegment(easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
    }
    for (let n = 0; n < hold; n++) {
      addSegment(curve, easeInOut(startY, endY, (enter + n) / total));
    }
    for (let n = 0; n < leave; n++) {
      addSegment(easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
    }
  }

  for (const [enter, hold, leave, curve, hill] of trackDef.sections) {
    addRoad(enter, hold, leave, curve, hill);
  }
  // Close the loop smoothly back to the start height.
  const closing = 24;
  const fromY = lastY;
  for (let n = 0; n < closing; n++) {
    addSegment(0, easeInOut(fromY, 0, (n + 1) / closing));
  }

  const trackLength = segments.length * SEGMENT_LENGTH;
  decorate(segments, rng, trackDef);
  placePickups(segments, rng);
  placePuddles(segments, rng);
  placeSnowPatches(segments, rng);
  return { def: trackDef, segments, length: trackLength, segmentCount: segments.length };
}

function decorate(segments, rng, trackDef) {
  const allKinds = trackDef.scenery && trackDef.scenery.length ? trackDef.scenery : SCENERY_KINDS;
  // Signs/banners only as occasional accents, not every other segment.
  const kinds = allKinds.filter((k) => k !== "sign" && k !== "banner");
  const pick = () => {
    const roll = rng();
    return roll < 0.07
      ? allKinds[Math.floor(roll / 0.07 * allKinds.length) % allKinds.length]
      : kinds[Math.floor((roll - 0.07) / 0.93 * kinds.length) % kinds.length];
  };
  for (let i = 8; i < segments.length; i++) {
    const seg = segments[i];
    if (i % 2 === 0) {
      seg.sprites.push({ kind: pick(), offset: -2.3 - rng() * 2.4, scale: 0.9 + rng() * 0.8 });
    }
    if (i % 2 === 1) {
      seg.sprites.push({ kind: pick(), offset: 2.3 + rng() * 2.4, scale: 0.9 + rng() * 0.8 });
    }
    if (i % 29 === 3) {
      seg.sprites.push({ kind: "banner", offset: i % 58 === 3 ? -3.4 : 3.4, scale: 1.0 });
    }
    // Second, farther row for depth (smaller, offset wider).
    if (i % 3 === 0) {
      seg.sprites.push({ kind: pick(), offset: (i % 6 === 0 ? -1 : 1) * (5.2 + rng() * 2.6), scale: 1.3 + rng() * 0.9 });
    }
    if (i % 44 === 20) {
      seg.sprites.push({ kind: "arch", offset: 0, scale: 1 });
    }
  }
  // Start gantry and grandstand markers near the grid.
  segments[2].sprites.push({ kind: "gantry", offset: 0, scale: 1 });
  segments[6].sprites.push({ kind: "stand", offset: -4.6, scale: 1.4 });
  segments[10].sprites.push({ kind: "stand", offset: 4.8, scale: 1.4 });
  for (let i = 60; i < segments.length; i += 92) {
    segments[i].sprites.push({ kind: "stand", offset: i % 184 === 60 ? -5.0 : 5.0, scale: 1.6 });
    segments[i + 3].sprites.push({ kind: "banner", offset: i % 184 === 60 ? 3.4 : -3.4, scale: 1.3 });
  }
}

function placePickups(segments, rng) {
  for (let i = 30; i < segments.length - 10; i++) {
    if (i % 110 === 55) {
      // A row of three item boxes across the lanes.
      for (const offset of [-0.55, 0, 0.55]) {
        segments[i].pickups.push({ kind: "item", offset, taken: false, respawn: 0 });
      }
    } else if (i % 100 === 10) {
      // A short pearl line that rewards a clean racing line.
      const base = -0.6 + rng() * 1.2;
      for (let k = 0; k < 4; k++) {
        const seg = segments[i + k * 2];
        if (seg) seg.pickups.push({ kind: "pearl", offset: base + Math.sin(k) * 0.12, taken: false, respawn: 0 });
      }
    }
  }
}

// Rain puddles: standing-water zones that only bite in a thunderstorm.
// Each zone spans 10-16 segments in one lane band; driving through one at
// speed aquaplanes (steering goes vague, the kart slides wide). Hover
// boost flies clean over them. Deterministic per layout like everything else.
function placePuddles(segments, rng) {
  for (let i = 70; i < segments.length - 20; i += 78 + Math.floor(rng() * 46)) {
    const len = 10 + Math.floor(rng() * 7);
    const puddle = {
      x: -0.55 + rng() * 1.1,          // lane centre, -1..1 across the road
      w: 0.62 + rng() * 0.34,          // width across the road
      depth: 0.6 + rng() * 0.4,        // deeper = slicker
    };
    for (let k = 0; k < len && i + k < segments.length; k++) {
      segments[i + k].puddle = puddle;
    }
  }
}

// Snowdrift patches: a few short stretches of deep accumulated snow piled
// on the left or right edge of the road. Only present in snow weather —
// riding one side through deep snow drags and slides that side of the kart.
function placeSnowPatches(segments, rng) {
  let side = rng() < 0.5 ? -1 : 1;
  for (let i = 95; i < segments.length - 16; i += 120 + Math.floor(rng() * 70)) {
    const len = 6 + Math.floor(rng() * 4); // a few segments only
    const patch = { side, x: side * 0.74, w: 0.58, depth: 0.7 + rng() * 0.3 };
    for (let k = 0; k < len && i + k < segments.length; k++) {
      segments[i + k].snowPatch = patch;
    }
    side = -side; // alternate left / right
  }
}

export function segmentAt(segments, z) {
  const n = segments.length;
  const idx = Math.floor(z / SEGMENT_LENGTH) % n;
  return segments[(idx + n) % n];
}

export function wrapZ(z, length) {
  return ((z % length) + length) % length;
}

// Project a world point into screen space (classic pseudo-3D road projection).
export function project(point, cameraX, cameraY, cameraZ, width, height) {
  point.camera.x = (point.world.x || 0) - cameraX;
  point.camera.y = (point.world.y || 0) - cameraY;
  point.camera.z = (point.world.z || 0) - cameraZ;
  const scale = 0.84 / Math.max(1, point.camera.z);
  point.screen.scale = scale;
  point.screen.x = Math.round(width / 2 + (scale * point.camera.x * width) / 2);
  point.screen.y = Math.round(height / 2 - (scale * point.camera.y * height) / 2);
  point.screen.w = Math.round((scale * ROAD_WIDTH * width) / 2);
  return point.screen;
}
