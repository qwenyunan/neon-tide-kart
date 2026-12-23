// Road construction: turns a circuit's section list into projected segments,
// scenery, item boxes and pearl lines. Pure data — rendering lives in render.js.
import {
  SEGMENT_LENGTH, RUMBLE_LENGTH, ROAD_WIDTH, easeIn, easeInOut, makeRng,
} from "./config.js";

const SCENERY_KINDS = ["palm", "pine", "rock", "sign", "buoy", "lamp", "cactus", "banner"];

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
  return { def: trackDef, segments, length: trackLength, segmentCount: segments.length };
}

function decorate(segments, rng, trackDef) {
  const kinds = trackDef.baseId === "dunes"
    ? ["cactus", "rock", "sign", "banner", "lamp"]
    : trackDef.baseId === "neon"
      ? ["lamp", "buoy", "banner", "sign", "rock"]
      : ["palm", "pine", "buoy", "sign", "banner", "rock"];
  for (let i = 8; i < segments.length; i++) {
    const seg = segments[i];
    if (i % 3 === 0) {
      seg.sprites.push({ kind: kinds[Math.floor(rng() * kinds.length)], offset: -2.4 - rng() * 2.6, scale: 0.9 + rng() * 0.7 });
    }
    if (i % 4 === 2) {
      seg.sprites.push({ kind: kinds[Math.floor(rng() * kinds.length)], offset: 2.4 + rng() * 2.6, scale: 0.9 + rng() * 0.7 });
    }
    if (i % 52 === 20) {
      seg.sprites.push({ kind: "arch", offset: 0, scale: 1 });
    }
  }
  // Start gantry and grandstand markers near the grid.
  segments[2].sprites.push({ kind: "gantry", offset: 0, scale: 1 });
  segments[6].sprites.push({ kind: "stand", offset: -4.6, scale: 1.4 });
  segments[10].sprites.push({ kind: "stand", offset: 4.8, scale: 1.4 });
  for (let i = 60; i < segments.length; i += 140) {
    segments[i].sprites.push({ kind: "stand", offset: i % 280 === 60 ? -5.0 : 5.0, scale: 1.5 });
    segments[i + 3].sprites.push({ kind: "banner", offset: i % 280 === 60 ? 3.4 : -3.4, scale: 1.2 });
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
