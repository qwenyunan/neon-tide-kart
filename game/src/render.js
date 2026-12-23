// Canvas rendering: pseudo-3D road, 12 circuits, tide water, storm rain,
// vector karts/scenery, HUD with tide gauge, menu, countdown and podium.
// HUD, menu, countdown and podium. Every pixel is drawn from code — no assets.
import {
  VIEW, SEGMENT_LENGTH, ROAD_WIDTH, DRAW_DISTANCE, CAMERA_HEIGHT, CAMERA_DEPTH,
  PLAYER_Z, MAX_SPEED, TOTAL_LAPS, TRACKS, DIFFICULTIES, ITEMS, clamp, formatTime, ordinal,
} from "./config.js";
import { segmentAt, wrapZ, project } from "./track.js";

const W = VIEW.width;
const H = VIEW.height;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function polygon(ctx, points, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath();
  ctx.fill();
}

function text(ctx, str, x, y, size, color, align = "left", weight = "bold") {
  ctx.font = `${weight} ${size}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.fillText(str, x + 2, y + 2);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function panel(ctx, x, y, w, h, fill = "rgba(8,24,38,0.72)") {
  roundRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.lineWidth = 2;
  ctx.stroke();
}

// ---------------------------------------------------------------- sky & backdrop
function drawBackdrop(ctx, trackDef, skyOffset) {
  const grad = ctx.createLinearGradient(0, 0, 0, H * 0.62);
  grad.addColorStop(0, trackDef.skyTop);
  grad.addColorStop(1, trackDef.skyBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  // Sun / moon with a soft halo.
  const sunX = W * 0.78 - (skyOffset % 400) * 0.15;
  const halo = ctx.createRadialGradient(sunX, 118, 8, sunX, 118, 130);
  halo.addColorStop(0, trackDef.sun);
  halo.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 140, -20, 280, 280);
  ctx.fillStyle = trackDef.sun;
  ctx.beginPath(); ctx.arc(sunX, 118, 42, 0, Math.PI * 2); ctx.fill();
  // Clouds (or stars on the night harbor).
  ctx.fillStyle = (trackDef.baseId === "neon" || trackDef.weather === "Storm") ? "rgba(255,255,255,0.9)" : "rgba(255,255,255,0.85)";
  for (let i = 0; i < 26; i++) {
    const cx = ((i * 173 - skyOffset * (0.2 + (i % 3) * 0.12)) % (W + 220) + W + 220) % (W + 220) - 110;
    const cy = 36 + (i * 47) % 170;
    if ((trackDef.baseId === "neon" || trackDef.weather === "Storm")) {
      ctx.fillRect(cx, cy, 3, 3);
    } else {
      ctx.beginPath();
      ctx.ellipse(cx, cy, 46, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(cx + 30, cy + 5, 34, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Two parallax hill / skyline layers.
  for (const [color, base, amp, speed] of [
    [trackDef.far, H * 0.52, 54, 0.35],
    [trackDef.near, H * 0.58, 38, 0.7],
  ]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, H * 0.62);
    for (let x = 0; x <= W; x += 32) {
      const y = base - Math.abs(Math.sin((x + skyOffset * speed) * 0.006)) * amp
        - Math.sin((x + skyOffset * speed) * 0.017) * 12;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H * 0.62);
    ctx.closePath();
    ctx.fill();
  }
  if (trackDef.baseId === "coral") drawLighthouse(ctx, 150 - (skyOffset % 900) * 0.1);
  if (trackDef.weather === "Storm") {
    ctx.strokeStyle = "rgba(190,225,255,0.55)"; ctx.lineWidth = 2;
    for (let i = 0; i < 110; i++) {
      const rx = (i * 97 + skyOffset * 3) % W, ry = (i * 61) % (H * 0.75);
      ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 9, ry + 26); ctx.stroke();
    }
  }
}

function drawLighthouse(ctx, x) {
  const y = H * 0.58;
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 ? "#e63b4e" : "#ffffff";
    ctx.fillRect(x - 16 + i * 1.5, y - 130 + i * 26, 32 - i * 3, 26);
  }
  ctx.fillStyle = "#173f5f";
  ctx.fillRect(x - 13, y - 152, 26, 24);
  ctx.fillStyle = "#fff3a6";
  ctx.beginPath(); ctx.arc(x, y - 140, 8, 0, Math.PI * 2); ctx.fill();
}

// ---------------------------------------------------------------- road segments
function renderSegment(ctx, trackDef, x1, y1, w1, x2, y2, w2, colorBand) {
  const r1 = w1 * 1.14, r2 = w2 * 1.14;
  const l1 = w1 * 0.035, l2 = w2 * 0.035;
  ctx.fillStyle = colorBand ? trackDef.grassA : trackDef.grassB;
  ctx.fillRect(0, y2, W, y1 - y2);
  // Water / sand shimmer stripes on the verge.
  if (colorBand) {
    ctx.fillStyle = "rgba(255,255,255,0.10)";
    ctx.fillRect(0, y2, W * 0.16, Math.max(1, (y1 - y2) * 0.4));
    ctx.fillRect(W * 0.84, y2, W * 0.16, Math.max(1, (y1 - y2) * 0.4));
  }
  polygon(ctx, [[x1 - r1, y1], [x1 + r1, y1], [x2 + r2, y2], [x2 - r2, y2]],
    colorBand ? trackDef.rumbleA : trackDef.rumbleB);
  polygon(ctx, [[x1 - w1, y1], [x1 + w1, y1], [x2 + w2, y2], [x2 - w2, y2]],
    colorBand ? trackDef.roadA : trackDef.roadB);
  if (colorBand) {
    for (const laneX of [-1 / 3, 1 / 3]) {
      polygon(ctx, [
        [x1 + laneX * w1 - l1, y1], [x1 + laneX * w1 + l1, y1],
        [x2 + laneX * w2 + l2, y2], [x2 + laneX * w2 - l2, y2],
      ], trackDef.lane);
    }
  }
}

function fogOverlay(ctx, x, y, w, h, fog, color) {
  if (fog <= 0.01) return;
  ctx.globalAlpha = clamp(fog, 0, 0.92);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- karts & props
export function drawKart(ctx, cx, cy, width, racer, opts = {}) {
  const w = width;
  const h = width * 0.62;
  const bounce = opts.bounce || 0;
  const tilt = opts.tilt || 0;
  const spin = opts.spin || 0;
  ctx.save();
  ctx.translate(cx, cy + bounce);
  ctx.rotate(tilt + spin);
  // Shadow.
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.beginPath(); ctx.ellipse(0, 2, w * 0.52, h * 0.14, 0, 0, Math.PI * 2); ctx.fill();
  // Rear wheels.
  ctx.fillStyle = "#14181d";
  for (const side of [-1, 1]) {
    roundRect(ctx, side * w * 0.40 - w * 0.11, -h * 0.42, w * 0.22, h * 0.44, w * 0.06);
    ctx.fill();
    ctx.fillStyle = "#cfd8e3";
    ctx.beginPath(); ctx.arc(side * w * 0.40, -h * 0.20, w * 0.055, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#14181d";
  }
  // Exhaust flames while boosting.
  if (opts.boost) {
    for (const side of [-1, 1]) {
      const flame = ctx.createLinearGradient(0, -h * 0.18, 0, h * 0.35);
      flame.addColorStop(0, "#fff3a6"); flame.addColorStop(0.5, "#ff8a2a"); flame.addColorStop(1, "rgba(255,60,60,0)");
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(side * w * 0.20 - w * 0.07, -h * 0.16);
      ctx.lineTo(side * w * 0.20 + w * 0.07, -h * 0.16);
      ctx.lineTo(side * w * 0.20, h * (0.28 + (opts.flame || 0) * 0.12));
      ctx.closePath(); ctx.fill();
    }
  }
  // Body shell with a lighter top deck.
  const bodyGrad = ctx.createLinearGradient(0, -h * 0.75, 0, 0);
  bodyGrad.addColorStop(0, racer.def.body);
  bodyGrad.addColorStop(1, shade(racer.def.body, -38));
  ctx.fillStyle = bodyGrad;
  roundRect(ctx, -w * 0.42, -h * 0.58, w * 0.84, h * 0.56, w * 0.16);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.28)";
  roundRect(ctx, -w * 0.34, -h * 0.58, w * 0.68, h * 0.16, w * 0.08);
  ctx.fill();
  // Racing stripe and number roundel.
  ctx.fillStyle = racer.def.trim;
  ctx.fillRect(-w * 0.07, -h * 0.58, w * 0.14, h * 0.52);
  ctx.fillStyle = "#ffffff";
  ctx.beginPath(); ctx.arc(0, -h * 0.30, w * 0.115, 0, Math.PI * 2); ctx.fill();
  text(ctx, String(racer.number), 0, -h * 0.30, Math.max(9, w * 0.15), "#173f5f", "center");
  // Seat, driver torso, arms and helmet.
  ctx.fillStyle = "#222a33";
  roundRect(ctx, -w * 0.24, -h * 0.92, w * 0.48, h * 0.42, w * 0.10); ctx.fill();
  ctx.fillStyle = racer.def.trim;
  roundRect(ctx, -w * 0.20, -h * 0.88, w * 0.40, h * 0.36, w * 0.12); ctx.fill();
  ctx.strokeStyle = racer.def.skin;
  ctx.lineWidth = Math.max(2, w * 0.07);
  ctx.lineCap = "round";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * w * 0.18, -h * 0.78);
    ctx.lineTo(side * w * 0.30, -h * 0.58);
    ctx.stroke();
  }
  ctx.fillStyle = racer.def.body;
  ctx.beginPath(); ctx.arc(0, -h * 1.02, w * 0.20, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = racer.def.trim;
  ctx.beginPath(); ctx.arc(0, -h * 1.02, w * 0.20, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
  ctx.fillStyle = "rgba(20,30,45,0.9)";
  roundRect(ctx, -w * 0.16, -h * 1.06, w * 0.32, h * 0.13, w * 0.05); ctx.fill();
  // Spoiler.
  ctx.fillStyle = shade(racer.def.body, -22);
  roundRect(ctx, -w * 0.46, -h * 0.86, w * 0.92, h * 0.10, w * 0.04); ctx.fill();
  ctx.fillRect(-w * 0.30, -h * 0.78, w * 0.06, h * 0.18);
  ctx.fillRect(w * 0.24, -h * 0.78, w * 0.06, h * 0.18);
  // Shield bubble.
  if (opts.shield) {
    ctx.strokeStyle = "rgba(125,255,154,0.9)";
    ctx.lineWidth = Math.max(2, w * 0.02);
    ctx.fillStyle = "rgba(125,255,154,0.16)";
    ctx.beginPath(); ctx.arc(0, -h * 0.55, w * 0.62, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
  if (opts.name && width > 46) {
    const labelW = Math.max(54, racer.def.name.length * 9 + 18);
    panel(ctx, cx - labelW / 2, cy - h * 1.48 - 14, labelW, 22, "rgba(8,24,38,0.66)");
    text(ctx, racer.def.name, cx, cy - h * 1.48 - 3, 13, "#ffffff", "center");
  }
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + amt, 0, 255);
  const g = clamp(((n >> 8) & 255) + amt, 0, 255);
  const b = clamp((n & 255) + amt, 0, 255);
  return `rgb(${r},${g},${b})`;
}

function drawScenery(ctx, kind, cx, cy, size, trackDef) {
  const s = size;
  ctx.save();
  ctx.translate(cx, cy);
  if (kind === "palm" || kind === "pine") {
    ctx.strokeStyle = "#7a4a21"; ctx.lineWidth = Math.max(2, s * 0.07); ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(s * 0.12, -s * 0.6, s * 0.05, -s * 1.05); ctx.stroke();
    ctx.strokeStyle = kind === "palm" ? "#1f9d63" : "#176b4a";
    ctx.lineWidth = Math.max(2, s * 0.06);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI - Math.PI * 0.05;
      ctx.beginPath();
      ctx.moveTo(s * 0.05, -s * 1.05);
      ctx.quadraticCurveTo(s * 0.05 + Math.cos(a) * s * 0.55, -s * 1.05 - Math.sin(a) * s * 0.34,
        s * 0.05 + Math.cos(a) * s * 0.85, -s * 0.82 - Math.sin(a) * s * 0.18);
      ctx.stroke();
    }
  } else if (kind === "cactus") {
    ctx.fillStyle = "#2e8b57";
    roundRect(ctx, -s * 0.13, -s * 1.05, s * 0.26, s * 1.05, s * 0.13); ctx.fill();
    roundRect(ctx, -s * 0.48, -s * 0.78, s * 0.2, s * 0.42, s * 0.1); ctx.fill();
    roundRect(ctx, s * 0.28, -s * 0.92, s * 0.2, s * 0.5, s * 0.1); ctx.fill();
    ctx.fillStyle = "#ff8ae2";
    ctx.beginPath(); ctx.arc(0, -s * 1.08, s * 0.09, 0, Math.PI * 2); ctx.fill();
  } else if (kind === "rock") {
    ctx.fillStyle = "#7d8894";
    polygon(ctx, [[-s * 0.6, 0], [-s * 0.35, -s * 0.55], [s * 0.05, -s * 0.8], [s * 0.55, -s * 0.4], [s * 0.65, 0]], "#7d8894");
    polygon(ctx, [[-s * 0.35, -s * 0.55], [s * 0.05, -s * 0.8], [s * 0.2, -s * 0.2], [-s * 0.1, 0], [-s * 0.45, 0]], "#98a4b0");
  } else if (kind === "buoy") {
    ctx.fillStyle = "#e63b4e";
    polygon(ctx, [[-s * 0.3, 0], [0, -s * 0.95], [s * 0.3, 0]], "#e63b4e");
    ctx.fillStyle = "#ffffff"; ctx.fillRect(-s * 0.18, -s * 0.55, s * 0.36, s * 0.16);
    ctx.fillStyle = "#ffd23f"; ctx.beginPath(); ctx.arc(0, -s * 1.0, s * 0.1, 0, Math.PI * 2); ctx.fill();
  } else if (kind === "lamp") {
    ctx.strokeStyle = "#26313d"; ctx.lineWidth = Math.max(2, s * 0.06);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -s * 1.25); ctx.lineTo(s * 0.34, -s * 1.25); ctx.stroke();
    const glow = ctx.createRadialGradient(s * 0.38, -s * 1.2, 2, s * 0.38, -s * 1.2, s * 0.5);
    glow.addColorStop(0, "rgba(255,240,170,0.95)"); glow.addColorStop(1, "rgba(255,240,170,0)");
    ctx.fillStyle = glow; ctx.fillRect(s * 0.38 - s * 0.5, -s * 1.7, s, s);
    ctx.fillStyle = "#fff3a6"; ctx.beginPath(); ctx.arc(s * 0.38, -s * 1.2, s * 0.09, 0, Math.PI * 2); ctx.fill();
  } else if (kind === "sign" || kind === "banner") {
    ctx.fillStyle = "#5a4632"; ctx.fillRect(-s * 0.05, -s * 0.95, s * 0.1, s * 0.95);
    ctx.fillStyle = kind === "sign" ? "#173f8a" : "#ff5d73";
    roundRect(ctx, -s * 0.62, -s * 1.35, s * 1.24, s * 0.46, s * 0.08); ctx.fill();
    text(ctx, kind === "sign" ? "TIDE →" : "GO!", 0, -s * 1.12, Math.max(8, s * 0.3), "#ffffff", "center");
  } else if (kind === "arch" || kind === "gantry") {
    const w = s * 5.4, h = s * 1.9;
    ctx.fillStyle = kind === "gantry" ? "#173f5f" : "rgba(23,63,95,0.9)";
    ctx.fillRect(-w / 2, -h, s * 0.22, h);
    ctx.fillRect(w / 2 - s * 0.22, -h, s * 0.22, h);
    roundRect(ctx, -w / 2, -h - s * 0.42, w, s * 0.46, s * 0.1); ctx.fill();
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = i % 2 ? "#111" : "#fff";
      ctx.fillRect(-w / 2 + (w / 12) * i, -h - s * 0.42, w / 12, s * 0.14);
    }
    text(ctx, kind === "gantry" ? "NEON TIDE KART" : trackDef.name.toUpperCase(), 0, -h - s * 0.13,
      Math.max(9, s * 0.24), "#ffd23f", "center");
  } else if (kind === "stand") {
    ctx.fillStyle = "#33546e"; ctx.fillRect(-s * 1.1, -s * 0.9, s * 2.2, s * 0.9);
    ctx.fillStyle = "#ff5d73"; polygon(ctx, [[-s * 1.25, -s * 0.9], [0, -s * 1.45], [s * 1.25, -s * 0.9]], "#ff5d73");
    const crowd = ["#ffd23f", "#7fe7ff", "#ffffff", "#ff8ae2", "#7dff9a"];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 12; c++) {
      ctx.fillStyle = crowd[(r * 12 + c) % crowd.length];
      ctx.beginPath(); ctx.arc(-s + c * s * 0.18, -s * 0.72 + r * s * 0.24, s * 0.055, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

function drawPickup(ctx, pickup, cx, cy, size, time) {
  const bob = Math.sin(time * 4 + cx * 0.01) * size * 0.08;
  ctx.save();
  ctx.translate(cx, cy + bob);
  if (pickup.kind === "pearl") {
    const g = ctx.createRadialGradient(-size * 0.1, -size * 0.35, 1, 0, -size * 0.25, size * 0.34);
    g.addColorStop(0, "#ffffff"); g.addColorStop(0.55, "#ffd9ec"); g.addColorStop(1, "#ff8ae2");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, -size * 0.25, size * 0.3, 0, Math.PI * 2); ctx.fill();
  } else {
    // Glow halo + ground shadow so item boxes read at a glance, even far away.
    const halo = ctx.createRadialGradient(0, -size * 0.52, size * 0.1, 0, -size * 0.52, size * 0.95);
    halo.addColorStop(0, "rgba(127,231,255,0.55)");
    halo.addColorStop(1, "rgba(127,231,255,0)");
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(0, -size * 0.52, size * 0.95, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(0,0,0,0.30)";
    ctx.beginPath(); ctx.ellipse(0, size * 0.04, size * 0.5, size * 0.12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(Math.sin(time * 2.4 + cx * 0.02) * 0.16);
    const g = ctx.createLinearGradient(0, -size, 0, 0);
    g.addColorStop(0, "#7fe7ff"); g.addColorStop(0.5, "#3f7dff"); g.addColorStop(1, "#9b5cff");
    ctx.fillStyle = g;
    roundRect(ctx, -size * 0.42, -size * 0.95, size * 0.84, size * 0.84, size * 0.16); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = Math.max(1.5, size * 0.05); ctx.stroke();
    text(ctx, "?", 0, -size * 0.53, size * 0.62, "#ffffff", "center");
  }
  ctx.restore();
}

// ---------------------------------------------------------------- race scene
export function drawRace(ctx, state) {
  const { track } = state;
  const def = track.def;
  const segments = track.segments;
  const player = state.racers[0];
  drawBackdrop(ctx, def, state.skyOffset);

  const position = wrapZ(player.z - PLAYER_Z, track.length);
  const baseSegment = segmentAt(segments, position);
  const basePercent = (position % SEGMENT_LENGTH) / SEGMENT_LENGTH;
  const playerSegment = segmentAt(segments, player.z);
  const playerPercent = (wrapZ(player.z, track.length) % SEGMENT_LENGTH) / SEGMENT_LENGTH;
  const playerY = playerSegment.p1.world.y
    + (playerSegment.p2.world.y - playerSegment.p1.world.y) * playerPercent;

  let maxY = H;
  let x = 0;
  let dx = -(baseSegment.curve * basePercent);
  for (let n = 0; n < DRAW_DISTANCE; n++) {
    const seg = segments[(baseSegment.index + n) % segments.length];
    seg.looped = seg.index < baseSegment.index;
    seg.fog = Math.pow(n / DRAW_DISTANCE, 2.1);
    seg.clip = maxY;
    project(seg.p1, player.x * ROAD_WIDTH - x, playerY + CAMERA_HEIGHT,
      position - (seg.looped ? track.length : 0), W, H);
    project(seg.p2, player.x * ROAD_WIDTH - x - dx, playerY + CAMERA_HEIGHT,
      position - (seg.looped ? track.length : 0), W, H);
    x += dx;
    dx += seg.curve;
    if (seg.p1.camera.z <= CAMERA_DEPTH || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxY) continue;
    renderSegment(ctx, def,
      seg.p1.screen.x, seg.p1.screen.y, seg.p1.screen.w,
      seg.p2.screen.x, seg.p2.screen.y, seg.p2.screen.w, seg.color);
    if (seg.index === 0) drawStartLine(ctx, seg);
    fogOverlay(ctx, 0, seg.p2.screen.y, W, seg.p1.screen.y - seg.p2.screen.y, seg.fog * 0.85, def.fog);
    maxY = seg.p1.screen.y;
  }

  // Sprites, pickups, bubbles and rival karts, far to near.
  for (let n = DRAW_DISTANCE - 1; n >= 0; n--) {
    const seg = segments[(baseSegment.index + n) % segments.length];
    const scale = seg.p1.screen.scale;
    if (!scale || seg.p1.camera.z <= CAMERA_DEPTH) continue;
    for (const sprite of seg.sprites) {
      const sx = seg.p1.screen.x + (scale * sprite.offset * ROAD_WIDTH * W) / 2;
      const size = (scale * 1500 * W) / 2 * sprite.scale;
      if (size < 3 || sx < -size * 3 || sx > W + size * 3) continue;
      drawClipped(ctx, seg, () => drawScenery(ctx, sprite.kind, sx, seg.p1.screen.y, size * 0.62, def));
    }
    for (const pickup of seg.pickups) {
      if (pickup.taken) continue;
      const sx = seg.p1.screen.x + (scale * pickup.offset * ROAD_WIDTH * W) / 2;
      const size = (scale * (pickup.kind === "pearl" ? 300 : 520) * W) / 2;
      if (size < 3) continue;
      drawClipped(ctx, seg, () => drawPickup(ctx, pickup, sx, seg.p1.screen.y, size, state.time));
    }
    for (const bubble of state.bubbles) {
      if (bubble.segmentIndex !== seg.index) continue;
      const sx = seg.p1.screen.x + (scale * bubble.x * ROAD_WIDTH * W) / 2;
      const size = (scale * 430 * W) / 2;
      drawClipped(ctx, seg, () => {
        ctx.strokeStyle = "rgba(160,240,255,0.95)";
        ctx.fillStyle = "rgba(160,240,255,0.28)";
        ctx.lineWidth = Math.max(1.5, size * 0.05);
        ctx.beginPath(); ctx.arc(sx, seg.p1.screen.y - size * 0.35, size * 0.36, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = "rgba(255,255,255,0.9)";
        ctx.beginPath(); ctx.arc(sx - size * 0.13, seg.p1.screen.y - size * 0.5, size * 0.07, 0, Math.PI * 2); ctx.fill();
      });
    }
    for (const kart of seg.karts) {
      if (kart.isPlayer) continue;
      const sx = seg.p1.screen.x + (scale * kart.x * ROAD_WIDTH * W) / 2;
      const kartW = (scale * 340 * W) / 2;
      if (kartW < 4) continue;
      drawClipped(ctx, seg, () => drawKart(ctx, sx, seg.p1.screen.y, kartW, kart, {
        bounce: Math.sin(state.time * 22 + kart.number) * kartW * 0.012,
        tilt: kart.steerVisual * 0.08,
        spin: kart.spin > 0 ? Math.sin(state.time * 18) * 0.5 : 0,
        boost: kart.boost > 0, flame: Math.sin(state.time * 30) * 0.5 + 0.5,
        shield: kart.shield, name: true,
      }));
    }
  }

  drawTideWater(ctx, state);
  drawParticles(ctx, state);
  // The player's kart, anchored low-centre with steering lean and drift smoke.
  const speedRatio = player.speed / MAX_SPEED;
  const playerW = 215;
  const playerX = W / 2 + state.steerVisual * 26;
  const playerYScreen = H - 26 + Math.sin(state.time * 24) * (1 + speedRatio * 2.4);
  drawKart(ctx, playerX, playerYScreen, playerW, player, {
    tilt: state.steerVisual * 0.10,
    spin: player.spin > 0 ? Math.sin(state.time * 18) * 0.55 : 0,
    boost: player.boost > 0, flame: Math.sin(state.time * 34) * 0.5 + 0.5,
    shield: player.shield,
  });
  if (state.speedLines > 0.05) drawSpeedLines(ctx, state);

  drawHud(ctx, state);
  if (state.screen === "countdown") drawCountdown(ctx, state);
  if (state.screen === "paused") drawPaused(ctx, state);
  if (state.banner && state.bannerTimer > 0) {
    ctx.font = 'bold 50px "Trebuchet MS", Verdana, sans-serif';
    const bannerW = Math.min(W - 80, Math.max(420, ctx.measureText(state.banner).width + 90));
    panel(ctx, W / 2 - bannerW / 2, 118, bannerW, state.bannerSub ? 92 : 70, "rgba(8,24,38,0.52)");
    text(ctx, state.banner, W / 2, state.bannerSub ? 150 : 154, 50, "#ffd23f", "center");
    if (state.bannerSub) text(ctx, state.bannerSub, W / 2, 192, 23, "#ffffff", "center");
  }
}

function drawClipped(ctx, seg, draw) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, seg.clip || H);
  ctx.clip();
  draw();
  ctx.restore();
}

function drawStartLine(ctx, seg) {
  const { x, y, w } = seg.p1.screen;
  const cells = 10;
  for (let i = 0; i < cells; i++) {
    ctx.fillStyle = i % 2 ? "#111418" : "#ffffff";
    const cx = x - w + (2 * w * i) / cells;
    ctx.fillRect(cx, y - Math.max(2, w * 0.02), (2 * w) / cells, Math.max(3, w * 0.035));
  }
}

function drawParticles(ctx, state) {
  for (const p of state.particles) {
    ctx.globalAlpha = clamp(p.life, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawSpeedLines(ctx, state) {
  ctx.strokeStyle = `rgba(255,255,255,${0.35 * state.speedLines})`;
  ctx.lineWidth = 3;
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + state.time * 2;
    const r1 = 300 + (i % 3) * 60;
    ctx.beginPath();
    ctx.moveTo(W / 2 + Math.cos(a) * r1, H / 2 + Math.sin(a) * r1 * 0.62);
    ctx.lineTo(W / 2 + Math.cos(a) * (r1 + 90), H / 2 + Math.sin(a) * (r1 + 90) * 0.62);
    ctx.stroke();
  }
}

function drawTideWater(ctx, state) {
  const level = state.tideLevel ?? 0.35;
  const waterY = H - 20 - level * 250;
  for (const side of [0, 1]) {
    const x0 = side ? W * 0.82 : 0, x1 = side ? W : W * 0.18;
    const g = ctx.createLinearGradient(0, waterY, 0, H);
    g.addColorStop(0, "rgba(63,199,255,0.55)"); g.addColorStop(1, "rgba(10,80,140,0.75)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(x0, H);
    for (let x = x0; x <= x1; x += 18) ctx.lineTo(x, waterY + Math.sin(x * 0.05 + state.time * 5) * 5);
    ctx.lineTo(x1, H); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = x0; x <= x1; x += 18) {
      const y = waterY + Math.sin(x * 0.05 + state.time * 5) * 5;
      x === x0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  if (state.shortcutOpen) {
    panel(ctx, 22, 300, 196, 58, "rgba(6,70,110,0.78)");
    text(ctx, "≪ TIDE CHANNEL", 120, 322, 19, "#7fe7ff", "center");
    text(ctx, "OPEN · +speed", 120, 345, 15, "#ffffff", "center");
  }
}

// ---------------------------------------------------------------- HUD
function drawHud(ctx, state) {
  const player = state.racers[0];
  // Position + lap, top-left.
  panel(ctx, 22, 20, 218, 104);
  text(ctx, ordinal(state.position), 44, 62, 52, "#ffd23f");
  text(ctx, `of ${state.racers.length}`, 150, 74, 20, "#cfe8ff");
  text(ctx, `LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 44, 104, 24, "#ffffff");
  // Race clock, top-centre.
  panel(ctx, W / 2 - 150, 20, 300, 66);
  text(ctx, formatTime(state.raceTime), W / 2, 46, 32, "#ffffff", "center");
  text(ctx, `BEST ${formatTime(state.bestLap)}`, W / 2, 72, 16, "#9fd8ff", "center");
  panel(ctx, W / 2 - 150, 92, 300, 40, "rgba(6,50,84,0.72)");
  const tideLabel = state.shortcutOpen ? "HIGH TIDE · CHANNEL OPEN"
    : state.tideState === "low" ? "LOW TIDE · SANDBARS" : `TIDE ${String(state.tideState || "rising").toUpperCase()}`;
  text(ctx, tideLabel, W / 2 - 138, 106, 14, "#7fe7ff");
  ctx.fillStyle = "rgba(255,255,255,0.22)"; roundRect(ctx, W / 2 - 138, 118, 276, 9, 5); ctx.fill();
  ctx.fillStyle = state.shortcutOpen ? "#3fc7ff" : "#7fe7ff";
  roundRect(ctx, W / 2 - 138, 118, 276 * clamp(state.tideLevel ?? 0.35, 0, 1), 9, 5); ctx.fill();
  // Speed + item, top-right.
  panel(ctx, W - 252, 20, 230, 104);
  const kmh = Math.round((player.speed / MAX_SPEED) * 148);
  text(ctx, `${kmh}`, W - 150, 58, 46, "#ffffff", "center");
  text(ctx, "km/h", W - 66, 70, 18, "#9fd8ff", "center");
  drawItemSlot(ctx, state, W - 232, 84, 190, 32);
  // Pearls + drift charge, bottom-left.
  panel(ctx, 22, H - 92, 218, 62);
  text(ctx, `✦ ${player.pearls} pearls`, 40, H - 70, 22, "#ffd9ec");
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  roundRect(ctx, 40, H - 52, 180, 12, 6); ctx.fill();
  ctx.fillStyle = state.driftCharge > 0.66 ? "#ff8a2a" : "#7fe7ff";
  roundRect(ctx, 40, H - 52, 180 * clamp(state.driftCharge, 0, 1), 12, 6); ctx.fill();
  text(ctx, "DRIFT", 40, H - 38, 12, "#cfe8ff");
  // Live standings, right side.
  panel(ctx, W - 252, 140, 230, 34 + state.standings.length * 27);
  text(ctx, "STANDINGS", W - 232, 160, 16, "#9fd8ff");
  state.standings.forEach((racer, i) => {
    const y = 188 + i * 27;
    ctx.fillStyle = racer.def.body;
    ctx.beginPath(); ctx.arc(W - 224, y, 8, 0, Math.PI * 2); ctx.fill();
    text(ctx, `${i + 1}. ${racer.def.name}`, W - 206, y, 17,
      racer.isPlayer ? "#ffd23f" : "#ffffff");
    const gap = racer.finished ? formatTime(racer.finishTime)
      : i === 0 ? "LEADER" : `+${Math.max(0, (state.standings[0].z - racer.z) / MAX_SPEED).toFixed(1)}s`;
    text(ctx, gap, W - 36, y, 14, "#cfe8ff", "right");
  });
  drawProgressBar(ctx, state);
  if (state.muted) text(ctx, "MUTED (M)", W - 36, H - 44, 15, "#ffffff", "right");
}

function drawItemSlot(ctx, state, x, y, w, h) {
  const item = state.racers[0].item ? ITEMS[state.racers[0].item] : null;
  roundRect(ctx, x, y, w, h, 9);
  ctx.fillStyle = item ? "rgba(255,210,63,0.92)" : "rgba(255,255,255,0.14)";
  ctx.fill();
  if (item) {
    text(ctx, `${item.icon} ${item.label}`, x + w / 2, y + h / 2 + 1, 17, "#173f5f", "center");
  } else {
    text(ctx, "ITEM — drive through ?", x + w / 2, y + h / 2 + 1, 14, "#cfe8ff", "center");
  }
}

function drawProgressBar(ctx, state) {
  const x = W / 2 - 330, y = H - 46, w = 660;
  panel(ctx, x - 14, y - 24, w + 28, 52, "rgba(8,24,38,0.55)");
  ctx.strokeStyle = "rgba(255,255,255,0.75)";
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.stroke();
  for (let lap = 1; lap < TOTAL_LAPS; lap++) {
    const lx = x + (w * lap) / TOTAL_LAPS;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(lx - 1, y - 9, 2, 18);
  }
  for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) {
    ctx.fillStyle = (r + c) % 2 ? "#111418" : "#ffffff";
    ctx.fillRect(x + w + 8 + c * 7, y - 8 + r * 7, 7, 7);
  }
  for (const racer of state.racers) {
    const progress = clamp(racer.z / (state.track.length * TOTAL_LAPS), 0, 1);
    const dx = x + progress * w;
    ctx.fillStyle = racer.def.body;
    ctx.strokeStyle = racer.isPlayer ? "#ffd23f" : "rgba(0,0,0,0.5)";
    ctx.lineWidth = racer.isPlayer ? 3 : 1.5;
    ctx.beginPath(); ctx.arc(dx, y, racer.isPlayer ? 10 : 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
}

function drawCountdown(ctx, state) {
  const n = Math.ceil(state.countdown);
  const label = state.countdown > 0.15 ? String(clamp(n, 1, 3)) : "GO!";
  const scale = 1 + (state.countdown % 1) * 0.25;
  ctx.save();
  ctx.translate(W / 2, 270);
  ctx.scale(scale, scale);
  text(ctx, label, 0, 0, 130, label === "GO!" ? "#7dff9a" : "#ffd23f", "center");
  ctx.restore();
  text(ctx, `${state.track.def.name} · ${TOTAL_LAPS} laps · finish first!`, W / 2, 372, 26, "#ffffff", "center");
  // Starting lights.
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = state.countdown <= 3 - i ? "#e63b4e" : "rgba(255,255,255,0.25)";
    ctx.beginPath(); ctx.arc(W / 2 - 52 + i * 52, 428, 20, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#173f5f"; ctx.lineWidth = 4; ctx.stroke();
  }
}

function drawPaused(ctx, state) {
  ctx.fillStyle = "rgba(4,14,24,0.62)";
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 260, 210, 520, 300);
  text(ctx, "PAUSED", W / 2, 268, 52, "#ffd23f", "center");
  text(ctx, "P / Esc — resume", W / 2, 336, 24, "#ffffff", "center");
  text(ctx, "R — restart race", W / 2, 376, 24, "#ffffff", "center");
  text(ctx, "Q — back to menu", W / 2, 416, 24, "#ffffff", "center");
  text(ctx, state.track.def.name, W / 2, 468, 18, "#9fd8ff", "center");
}

// ---------------------------------------------------------------- menu & results
export function drawMenu(ctx, state) {
  const def = TRACKS[state.selectedTrack];
  drawBackdrop(ctx, def, state.time * 26);
  ctx.fillStyle = def.grassA;
  ctx.fillRect(0, H * 0.60, W, H * 0.40);
  ctx.fillStyle = def.grassB;
  for (let i = 0; i < 7; i++) ctx.fillRect(0, H * 0.60 + i * 42, W, 20);
  // Stylised road sweeping to the horizon.
  polygon(ctx, [[W * 0.30, H], [W * 0.70, H], [W * 0.545, H * 0.60], [W * 0.455, H * 0.60]], def.roadA);
  polygon(ctx, [[W * 0.285, H], [W * 0.30, H], [W * 0.455, H * 0.60], [W * 0.44, H * 0.60]], def.rumbleB);
  polygon(ctx, [[W * 0.70, H], [W * 0.715, H], [W * 0.56, H * 0.60], [W * 0.545, H * 0.60]], def.rumbleB);
  ctx.fillStyle = def.lane;
  for (let i = 0; i < 6; i++) {
    const t = i / 6;
    const y = H * 0.62 + t * t * H * 0.36;
    ctx.fillRect(W / 2 - 3 - t * 8, y, 6 + t * 16, 8 + t * 30);
  }
  // Title block.
  panel(ctx, W / 2 - 520, 14, 1040, 160, "rgba(8,24,38,0.45)");
  text(ctx, "NEON TIDE KART", W / 2, 54, 64, "#ffffff", "center");
  text(ctx, "12 tide-shifting circuits · 8 karts · items, drifts, pearls & storm surges",
    W / 2, 102, 23, "#ffd23f", "center");
  text(ctx, "The tide floods a shortcut every lap — ride it or lose the cup!",
    W / 2, 132, 19, "#eaf7ff", "center");
  // Checkered start line across the road, item boxes and a pearl line flanking it.
  for (let r = 0; r < 2; r++) for (let c = 0; c < 14; c++) {
    ctx.fillStyle = (r + c) % 2 ? "#111418" : "#ffffff";
    ctx.fillRect(W / 2 - 196 + c * 28, 356 + r * 11, 28, 11);
  }
  drawPickup(ctx, { kind: "item" }, W / 2 - 338, 350, 64, state.time);
  drawPickup(ctx, { kind: "item" }, W / 2 + 338, 350, 64, state.time + 1.3);
  for (let i = 0; i < 4; i++) {
    drawPickup(ctx, { kind: "pearl" }, W / 2 - 360 + i * 34, 374 - i * 6, 34, state.time + i);
    drawPickup(ctx, { kind: "pearl" }, W / 2 + 360 - i * 34, 374 - i * 6, 34, state.time + i + 2);
  }
  // The grid: all eight racers two abreast, front pair largest (perspective),
  // drawn back-to-front so no kart hides another.
  const gridOrder = [6, 7, 4, 5, 2, 3, 0, 1];
  gridOrder.forEach((racerIndex, slot) => {
    const row = Math.floor(slot / 2); // 0 = back row, 3 = front row
    const col = slot % 2;
    const cx = W / 2 + (col === 0 ? -1 : 1) * (70 + row * 38);
    const cy = 238 + row * 34;
    drawKart(ctx, cx, cy, 72 + row * 15, state.racers[racerIndex], { name: row === 3 });
  });
  // 12 track cards: 3 coasts x forward / reverse / dusk / storm.
  state.uiRects = [];
  TRACKS.forEach((track, i) => {
    const x = 42 + (i % 4) * 304, y = 392 + Math.floor(i / 4) * 66, w = 292, h = 58;
    const selected = i === state.selectedTrack;
    panel(ctx, x, y, w, h, selected ? "rgba(255,210,63,0.96)" : "rgba(8,24,38,0.80)");
    const ink = selected ? "#173f5f" : "#ffffff";
    const sub = selected ? "#33546e" : "#cfe8ff";
    text(ctx, `${i + 1}. ${track.name.replace(" Circuit", "").replace(" Dash", "").replace(" Harbor", "")}`, x + 14, y + 19, 17, ink);
    text(ctx, track.tagline, x + 14, y + 41, 12, sub);
    state.uiRects.push({ id: `track-${i}`, x, y, w, h });
  });
  // Difficulty pills + start button.
  DIFFICULTIES.forEach((diff, i) => {
    const x = 42 + i * 196, y = 600, w = 180, h = 50;
    const selected = i === state.selectedDifficulty;
    panel(ctx, x, y, w, h, selected ? "rgba(63,125,255,0.95)" : "rgba(8,24,38,0.78)");
    text(ctx, diff.label, x + w / 2, y + 18, 20, "#ffffff", "center");
    text(ctx, diff.blurb, x + w / 2, y + 39, 12, "#dbeeff", "center");
    state.uiRects.push({ id: `diff-${i}`, x, y, w, h });
  });
  const sx = 640, sy = 596, sw = 598, sh = 58;
  const pulse = 0.92 + Math.sin(state.time * 5) * 0.08;
  roundRect(ctx, sx, sy, sw, sh, 16);
  ctx.fillStyle = `rgba(230,59,78,${pulse})`;
  ctx.fill();
  ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, "▶  START RACE  (Enter)", sx + sw / 2, sy + sh / 2 + 1, 30, "#ffffff", "center");
  state.uiRects.push({ id: "start", x: sx, y: sy, w: sw, h: sh });
  text(ctx, "←→↑↓ pick circuit · Enter race · Shift drift · Space item · mouse works too",
    W / 2, 160, 17, "#eaf7ff", "center");
}

export function drawResults(ctx, state) {
  const def = state.track.def;
  drawBackdrop(ctx, def, state.skyOffset);
  ctx.fillStyle = def.grassA;
  ctx.fillRect(0, H * 0.60, W, H * 0.40);
  ctx.fillStyle = "rgba(4,14,24,0.30)";
  ctx.fillRect(0, 0, W, H);
  const winner = state.standings[0];
  const playerPlace = state.standings.findIndex((r) => r.isPlayer) + 1;
  text(ctx, playerPlace === 1 ? "★ YOU WIN THE CUP! ★" : `${winner.def.driver} takes the cup`,
    W / 2, 74, 52, "#ffd23f", "center");
  text(ctx, `${def.name} · your finish: ${ordinal(playerPlace)} · best lap ${formatTime(state.bestLap)}`,
    W / 2, 122, 23, "#ffffff", "center");
  // Podium for the top three.
  const podium = [[1, W / 2 - 205, 140], [0, W / 2, 200], [2, W / 2 + 205, 100]];
  for (const [place, cx, blockH] of podium) {
    const racer = state.standings[place];
    if (!racer) continue;
    const baseY = 520;
    ctx.fillStyle = ["#ffd23f", "#cfd8e3", "#e09a5a"][place];
    roundRect(ctx, cx - 96, baseY - blockH, 192, blockH, 10); ctx.fill();
    text(ctx, String(place + 1), cx, baseY - blockH / 2, 64, "#173f5f", "center");
    drawKart(ctx, cx, baseY - blockH - 6, place === 0 ? 190 : 155, racer, { name: true });
  }
  // Confetti.
  const colors = ["#ffd23f", "#ff5d73", "#7fe7ff", "#7dff9a", "#ff8ae2"];
  for (let i = 0; i < 240; i++) {
    const cx = (i * 149 + Math.sin(state.time * 2 + i) * 18) % W;
    const cy = ((i * 83 + state.time * (40 + (i % 5) * 14)) % (H * 0.72));
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(state.time * 3 + i);
    ctx.fillStyle = colors[i % colors.length];
    ctx.fillRect(-5, -3, 10, 6);
    ctx.restore();
  }
  for (let f = 0; f < 5; f++) {
    const fx = 150 + f * 245, fy = 205 + (f % 2) * 55;
    ctx.strokeStyle = colors[f % colors.length]; ctx.lineWidth = 3;
    for (let s = 0; s < 12; s++) {
      const a = (s / 12) * Math.PI * 2 + state.time;
      ctx.beginPath(); ctx.moveTo(fx, fy);
      ctx.lineTo(fx + Math.cos(a) * 36, fy + Math.sin(a) * 36); ctx.stroke();
    }
  }
  // Full standings table.
  panel(ctx, W - 340, 160, 304, 40 + state.standings.length * 34);
  text(ctx, "FINAL STANDINGS", W - 318, 186, 19, "#9fd8ff");
  state.standings.forEach((racer, i) => {
    const y = 222 + i * 34;
    ctx.fillStyle = racer.def.body;
    ctx.beginPath(); ctx.arc(W - 312, y, 9, 0, Math.PI * 2); ctx.fill();
    text(ctx, `${i + 1}. ${racer.def.name}`, W - 294, y, 19, racer.isPlayer ? "#ffd23f" : "#ffffff");
    text(ctx, racer.finished ? formatTime(racer.finishTime) : "DNF", W - 58, y, 17, "#cfe8ff", "right");
  });
  panel(ctx, 36, 160, 304, 196);
  text(ctx, "YOUR RACE", 58, 186, 19, "#9fd8ff");
  const player = state.racers[0];
  const rows = [
    ["Finish", ordinal(playerPlace)],
    ["Race time", formatTime(player.finishTime ?? state.raceTime)],
    ["Best lap", formatTime(state.bestLap)],
    ["Pearls", String(player.pearls)],
    ["Items used", String(state.itemsUsed)],
  ];
  rows.forEach(([label, value], i) => {
    text(ctx, label, 58, 222 + i * 27, 18, "#cfe8ff");
    text(ctx, value, 318, 222 + i * 27, 18, "#ffffff", "right");
  });
  state.uiRects = [];
  const buttons = [["again", "↻ RACE AGAIN (R)", 330], ["menu", "MENU (Q)", 690]];
  for (const [id, label, x] of buttons) {
    roundRect(ctx, x, 586, 300, 60, 15);
    ctx.fillStyle = id === "again" ? "#e63b4e" : "rgba(8,24,38,0.85)";
    ctx.fill();
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2.5; ctx.stroke();
    text(ctx, label, x + 150, 617, 24, "#ffffff", "center");
    state.uiRects.push({ id, x, y: 586, w: 300, h: 60 });
  }
}

export function drawScene(ctx, state) {
  ctx.clearRect(0, 0, W, H);
  if (state.screen === "menu") drawMenu(ctx, state);
  else if (state.screen === "results") drawResults(ctx, state);
  else drawRace(ctx, state);
}
