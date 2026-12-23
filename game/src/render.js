// Canvas rendering: pseudo-3D road, 25 scenes x2 = 50 layouts, landmark
// backdrops, 3 road surfaces, 16 alien UFOs, lasers, HUD, menu, podium.
// Every pixel is drawn from code — no assets, no network.
import {
  VIEW, SEGMENT_LENGTH, ROAD_WIDTH, DRAW_DISTANCE, CAMERA_HEIGHT, CAMERA_DEPTH,
  PLAYER_Z, MAX_SPEED, TOTAL_LAPS, TRACKS, DIFFICULTIES, ITEMS, MODES, clamp, formatTime, ordinal,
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
  const darkSky = trackDef.surface !== "asphalt" || ["moon","nebula","station","aurora","atlantis","mothership"].includes(trackDef.landmark);
  ctx.fillStyle = darkSky ? "rgba(255,255,255,0.9)" : "rgba(255,255,255,0.85)";
  for (let i = 0; i < 26; i++) {
    const cx = ((i * 173 - skyOffset * (0.2 + (i % 3) * 0.12)) % (W + 220) + W + 220) % (W + 220) - 110;
    const cy = 36 + (i * 47) % 170;
    if (darkSky) {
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
  // Spectator UFOs hovering over the landmark, searchlights sweeping.
  for (let i = 0; i < 7; i++) {
    const ux = ((i * 211 - skyOffset * (0.5 + (i % 3) * 0.2)) % (W + 240) + W + 240) % (W + 240) - 120;
    const uy = 74 + (i * 41) % 150 + Math.sin(skyOffset * 0.02 + i * 2) * 7;
    ctx.fillStyle = "rgba(20,30,52,0.88)";
    ctx.beginPath(); ctx.ellipse(ux, uy, 34, 11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(191,233,255,0.85)";
    ctx.beginPath(); ctx.ellipse(ux, uy - 7, 17, 10, 0, Math.PI, 0); ctx.fill();
    for (let l = 0; l < 5; l++) {
      ctx.fillStyle = (i + l) % 2 ? "#ffd23f" : "#ff3fa4";
      ctx.beginPath(); ctx.arc(ux - 24 + l * 12, uy + 5, 2.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = "rgba(255,243,166,0.13)";
    polygon(ctx, [[ux - 8, uy + 9], [ux + 8, uy + 9], [ux + 52, H * 0.60], [ux - 52, H * 0.60]],
      "rgba(255,243,166,0.13)");
  }
  drawLandmark(ctx, trackDef, skyOffset);
  if (trackDef.landmark === "aurora") drawAurora(ctx, skyOffset);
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


function drawAurora(ctx, skyOffset) {
  const bands = ["rgba(94,255,195,0.35)", "rgba(182,255,94,0.28)", "rgba(180,106,255,0.30)"];
  bands.forEach((color, b) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 40) {
      const y = 60 + b * 34 + Math.sin((x + skyOffset * 0.6) * 0.008 + b * 1.7) * 30;
      x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    for (let x = W; x >= 0; x -= 40) {
      const y = 118 + b * 34 + Math.sin((x + skyOffset * 0.6) * 0.008 + b * 1.7) * 30;
      ctx.lineTo(x, y);
    }
    ctx.closePath(); ctx.fill();
  });
}

// One unmistakable landmark silhouette per scene, parallax-shifted.
function drawLandmark(ctx, def, skyOffset) {
  const cx = 560 - ((skyOffset * 0.22) % 300);
  const base = H * 0.54;
  const ink = def.near, glow = def.lane;
  ctx.save();
  const tower = (x, h, w) => { ctx.fillStyle = ink; ctx.fillRect(x - w / 2, base - h, w, h); };
  switch (def.landmark) {
    case "whitehouse": {
      ctx.fillStyle = "rgba(23,63,95,0.35)";
      ctx.fillRect(cx - 272, base - 128, 560, 140);
      ctx.fillStyle = "#f4f6f8";
      ctx.fillRect(cx - 280, base - 140, 560, 140);
      polygon(ctx, [[cx - 305, base - 140], [cx, base - 205], [cx + 305, base - 140]], "#8a97a5");
      ctx.fillStyle = "#ffffff";
      for (let i = 0; i < 8; i++) ctx.fillRect(cx - 238 + i * 68, base - 132, 20, 132);
      ctx.fillStyle = "#33546e";
      for (let i = 0; i < 7; i++) ctx.fillRect(cx - 204 + i * 68, base - 108, 28, 42);
      ctx.fillRect(cx - 14, base - 52, 28, 52);
      ctx.strokeStyle = "#8a97a5"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(cx, base - 205); ctx.lineTo(cx, base - 262); ctx.stroke();
      ctx.fillStyle = "#c22e3e"; ctx.fillRect(cx, base - 262, 52, 19);
      ctx.fillStyle = "#173f8a"; ctx.fillRect(cx, base - 262, 21, 10);
      break;
    }
    case "eiffel": {
      ctx.strokeStyle = "#2a1a3d"; ctx.lineWidth = 13; ctx.lineCap = "round";
      for (const side of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(cx + side * 150, base);
        ctx.quadraticCurveTo(cx + side * 62, base - 190, cx + side * 14, base - 330); ctx.stroke();
      }
      ctx.lineWidth = 7;
      for (const [y, w] of [[base - 95, 205], [base - 185, 128], [base - 265, 70]]) {
        ctx.beginPath(); ctx.moveTo(cx - w / 2, y); ctx.lineTo(cx + w / 2, y); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx - w / 2, y); ctx.lineTo(cx + w / 2, y - 42); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx + w / 2, y); ctx.lineTo(cx - w / 2, y - 42); ctx.stroke();
      }
      ctx.fillStyle = "#ffd23f";
      ctx.beginPath(); ctx.arc(cx, base - 345, 9, 0, Math.PI * 2); ctx.fill();
      for (let i = 0; i < 26; i++) {
        ctx.fillStyle = i % 2 ? "#ffd23f" : "#ff8ae2";
        const t = i / 26, side = i % 2 ? 1 : -1;
        ctx.beginPath(); ctx.arc(cx + side * (150 - t * 136), base - t * 330, 3.4, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    case "coast": drawLighthouse(ctx, cx - 260); drawLighthouse(ctx, cx + 320); break;
    case "moon": {
      ctx.fillStyle = "#bfe9ff";
      ctx.beginPath(); ctx.arc(cx + 300, 105, 52, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#3f7dff";
      ctx.beginPath(); ctx.arc(cx + 282, 92, 30, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#39c26d";
      ctx.beginPath(); ctx.ellipse(cx + 318, 122, 26, 15, 0.5, 0, Math.PI * 2); ctx.fill();
      for (const [x, r] of [[cx - 220, 78], [cx - 60, 105], [cx + 130, 66]]) {
        ctx.fillStyle = "rgba(191,233,255,0.85)";
        ctx.beginPath(); ctx.arc(x, base, r, Math.PI, 0); ctx.fill();
        ctx.fillStyle = "#ffd23f"; ctx.fillRect(x - 12, base - 34, 24, 34);
      }
      break;
    }
    case "mars": case "canyon": {
      for (const [x, w, h] of [[cx - 330, 300, 150], [cx - 40, 360, 205], [cx + 300, 280, 130]]) {
        polygon(ctx, [[x - w / 2, base], [x - w / 2 + 34, base - h], [x + w / 2 - 34, base - h], [x + w / 2, base]], ink);
        ctx.fillStyle = "rgba(255,255,255,0.20)"; ctx.fillRect(x - w / 2 + 34, base - h, w - 68, 13);
      }
      break;
    }
    case "nebula": {
      const g = ctx.createRadialGradient(cx, 190, 20, cx, 190, 250);
      g.addColorStop(0, "rgba(255,179,255,0.85)"); g.addColorStop(0.5, "rgba(180,106,255,0.4)"); g.addColorStop(1, "rgba(180,106,255,0)");
      ctx.fillStyle = g; ctx.fillRect(cx - 260, -60, 520, 520);
      ctx.fillStyle = "#e8c8ff"; ctx.beginPath(); ctx.arc(cx, 190, 74, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#7fe7ff"; ctx.lineWidth = 9;
      ctx.beginPath(); ctx.ellipse(cx, 198, 168, 36, -0.18, 0, Math.PI * 2); ctx.stroke();
      break;
    }
    case "mothership": case "station": {
      ctx.fillStyle = "#2c3a52";
      ctx.beginPath(); ctx.ellipse(cx, 150, 330, 62, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#43597a";
      ctx.beginPath(); ctx.ellipse(cx, 128, 190, 52, 0, Math.PI, 0); ctx.fill();
      ctx.fillStyle = "rgba(127,231,255,0.5)";
      ctx.beginPath(); ctx.ellipse(cx, 122, 120, 38, 0, Math.PI, 0); ctx.fill();
      for (let i = 0; i < 15; i++) {
        ctx.fillStyle = i % 2 ? "#ffd23f" : "#7fe7ff";
        ctx.beginPath(); ctx.arc(cx - 280 + i * 40, 162 + Math.sin(i) * 8, 6, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = "rgba(127,231,255,0.20)";
      polygon(ctx, [[cx - 60, 205], [cx + 60, 205], [cx + 150, base], [cx - 150, base]], "rgba(127,231,255,0.20)");
      break;
    }
    case "pyramid": {
      for (const [x, w, h] of [[cx - 260, 380, 230], [cx + 90, 470, 300], [cx + 360, 300, 175]]) {
        polygon(ctx, [[x - w / 2, base], [x, base - h], [x, base]], "#d9a85e");
        polygon(ctx, [[x, base - h], [x + w / 2, base], [x, base]], "#b98542");
      }
      break;
    }
    case "wall": {
      ctx.strokeStyle = ink; ctx.lineWidth = 26; ctx.lineCap = "round";
      ctx.beginPath();
      for (let x = -40; x <= W + 40; x += 60) {
        const y = base - 88 - Math.abs(Math.sin((x + skyOffset * 0.4) * 0.006)) * 95;
        x === -40 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.fillStyle = ink;
      for (let i = 0; i < 5; i++) {
        const x = 90 + i * 265, y = base - 118 - Math.abs(Math.sin((x + skyOffset * 0.4) * 0.006)) * 95;
        ctx.fillRect(x - 30, y - 58, 60, 72);
        polygon(ctx, [[x - 40, y - 58], [x, y - 88], [x + 40, y - 58]], "#8a2e2e");
      }
      break;
    }
    case "liberty": {
      ctx.fillStyle = "#2e8b7a";
      polygon(ctx, [[cx - 42, base], [cx - 20, base - 215], [cx + 20, base - 215], [cx + 42, base]], "#2e8b7a");
      ctx.beginPath(); ctx.arc(cx, base - 238, 24, 0, Math.PI * 2); ctx.fill();
      for (let i = -3; i <= 3; i++) {
        ctx.strokeStyle = "#2e8b7a"; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(cx, base - 252); ctx.lineTo(cx + i * 15, base - 292); ctx.stroke();
      }
      ctx.strokeStyle = "#2e8b7a"; ctx.lineWidth = 15; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(cx + 16, base - 205); ctx.lineTo(cx + 82, base - 292); ctx.stroke();
      ctx.fillStyle = "#ffd23f"; ctx.beginPath(); ctx.arc(cx + 88, base - 306, 14, 0, Math.PI * 2); ctx.fill();
      for (let i = 0; i < 9; i++) tower(cx - 430 + i * 58, 90 + (i % 4) * 42, 42);
      break;
    }
    case "fuji": {
      polygon(ctx, [[cx - 360, base], [cx, base - 300], [cx + 360, base]], "#4a5a8a");
      polygon(ctx, [[cx - 92, base - 226], [cx, base - 300], [cx + 92, base - 226], [cx + 40, base - 205], [cx, base - 228], [cx - 40, base - 205]], "#ffffff");
      ctx.fillStyle = "#ff8ae2";
      for (let i = 0; i < 40; i++) {
        const x = ((i * 137 - skyOffset * 0.8) % (W + 60) + W + 60) % (W + 60) - 30;
        ctx.beginPath(); ctx.arc(x, 90 + (i * 53) % 300, 4.5, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    case "shibuya": case "dubai": case "london": {
      for (let i = 0; i < 11; i++) {
        const x = cx - 480 + i * 96, h = 130 + ((i * 67) % 170);
        tower(x, h, 72);
        ctx.fillStyle = glow;
        for (let r = 0; r < 6; r++) for (let c = 0; c < 3; c++) {
          if ((i + r + c) % 3) ctx.fillRect(x - 24 + c * 20, base - h + 16 + r * 30, 11, 15);
        }
      }
      if (def.landmark === "dubai") {
        polygon(ctx, [[cx - 34, base], [cx, base - 390], [cx + 34, base]], "#33255c");
        ctx.fillStyle = "#ffd23f"; ctx.beginPath(); ctx.arc(cx, base - 392, 6, 0, Math.PI * 2); ctx.fill();
      }
      if (def.landmark === "london") {
        tower(cx, 300, 64);
        ctx.fillStyle = "#f4f6f8"; ctx.beginPath(); ctx.arc(cx, base - 262, 25, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#173f5f"; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(cx, base - 262); ctx.lineTo(cx, base - 280); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx, base - 262); ctx.lineTo(cx + 14, base - 256); ctx.stroke();
        polygon(ctx, [[cx - 42, base - 300], [cx, base - 355], [cx + 42, base - 300]], ink);
      }
      break;
    }
    case "sydney": {
      ctx.fillStyle = "#f4f6f8";
      for (let i = 0; i < 5; i++) {
        const x = cx - 230 + i * 105, h = 150 + (i % 3) * 62;
        ctx.beginPath(); ctx.moveTo(x - 58, base);
        ctx.quadraticCurveTo(x - 8, base - h, x + 58, base); ctx.closePath(); ctx.fill();
      }
      break;
    }
    case "rio": {
      polygon(ctx, [[cx - 330, base], [cx - 60, base - 265], [cx + 190, base]], ink);
      ctx.fillStyle = "#e8ecf2";
      ctx.fillRect(cx - 74, base - 360, 26, 98);
      ctx.fillRect(cx - 118, base - 332, 114, 18);
      ctx.beginPath(); ctx.arc(cx - 61, base - 372, 15, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case "rome": {
      ctx.fillStyle = "#c9a06a";
      roundRect(ctx, cx - 300, base - 185, 600, 185, 60); ctx.fill();
      ctx.fillStyle = def.skyBottom;
      for (let r = 0; r < 3; r++) for (let i = 0; i < 11; i++) {
        roundRect(ctx, cx - 262 + i * 50, base - 152 + r * 52, 28, 38, 13); ctx.fill();
      }
      break;
    }
    case "capetown": {
      polygon(ctx, [[cx - 430, base], [cx - 330, base - 205], [cx + 330, base - 205], [cx + 430, base]], ink);
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.beginPath(); ctx.ellipse(cx, base - 222, 330, 30, 0, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case "volcano": {
      polygon(ctx, [[cx - 340, base], [cx - 60, base - 265], [cx + 60, base - 265], [cx + 340, base]], ink);
      ctx.fillStyle = "#ff4d2e";
      ctx.beginPath(); ctx.ellipse(cx, base - 265, 62, 15, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#ff8a2a"; ctx.lineWidth = 10; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(cx - 18, base - 258); ctx.quadraticCurveTo(cx - 70, base - 150, cx - 44, base - 20); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + 26, base - 258); ctx.quadraticCurveTo(cx + 88, base - 170, cx + 60, base - 30); ctx.stroke();
      break;
    }
    case "oasis": case "amazon": {
      for (let i = 0; i < 9; i++) {
        const x = cx - 460 + i * 115, h = 120 + (i % 3) * 55;
        ctx.strokeStyle = "#5a4632"; ctx.lineWidth = 10; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(x, base); ctx.quadraticCurveTo(x + 18, base - h * 0.6, x + 8, base - h); ctx.stroke();
        ctx.strokeStyle = "#1f9d63"; ctx.lineWidth = 8;
        for (let f = 0; f < 7; f++) {
          const a = (f / 7) * Math.PI;
          ctx.beginPath(); ctx.moveTo(x + 8, base - h);
          ctx.quadraticCurveTo(x + 8 + Math.cos(a) * 62, base - h - Math.sin(a) * 42,
            x + 8 + Math.cos(a) * 92, base - h + 16 - Math.sin(a) * 18);
          ctx.stroke();
        }
      }
      break;
    }
    case "atlantis": {
      for (const [x, r] of [[cx - 260, 95], [cx, 135], [cx + 260, 85]]) {
        ctx.fillStyle = "rgba(127,231,255,0.55)";
        ctx.beginPath(); ctx.arc(x, base, r, Math.PI, 0); ctx.fill();
        ctx.fillStyle = "#ffd23f";
        for (let i = 0; i < 6; i++) ctx.fillRect(x - r * 0.6 + i * r * 0.22, base - r * 0.45, 12, 18);
      }
      tower(cx, 250, 34);
      ctx.fillStyle = "#7fe7ff"; ctx.beginPath(); ctx.arc(cx, base - 262, 15, 0, Math.PI * 2); ctx.fill();
      break;
    }
    default: break;
  }
  ctx.restore();
}

// ---------------------------------------------------------------- road segments
function renderSegment(ctx, trackDef, x1, y1, w1, x2, y2, w2, colorBand) {
  const r1 = w1 * 1.14, r2 = w2 * 1.14;
  const l1 = w1 * 0.035, l2 = w2 * 0.035;
  const surface = trackDef.surface || "asphalt";
  ctx.fillStyle = colorBand ? trackDef.grassA : trackDef.grassB;
  ctx.fillRect(0, y2, W, y1 - y2);
  if (colorBand) {
    ctx.fillStyle = "rgba(255,255,255,0.10)";
    ctx.fillRect(0, y2, W * 0.16, Math.max(1, (y1 - y2) * 0.4));
    ctx.fillRect(W * 0.84, y2, W * 0.16, Math.max(1, (y1 - y2) * 0.4));
  }
  polygon(ctx, [[x1 - r1, y1], [x1 + r1, y1], [x2 + r2, y2], [x2 - r2, y2]],
    colorBand ? trackDef.rumbleA : trackDef.rumbleB);
  polygon(ctx, [[x1 - w1, y1], [x1 + w1, y1], [x2 + w2, y2], [x2 - w2, y2]],
    colorBand ? trackDef.roadA : trackDef.roadB);

  if (surface === "neon") {
    // Glowing light-track: bright edges, centre spine, cross bars.
    for (const edge of [-0.97, 0.97]) {
      polygon(ctx, [
        [x1 + edge * w1 - l1 * 1.6, y1], [x1 + edge * w1 + l1 * 1.6, y1],
        [x2 + edge * w2 + l2 * 1.6, y2], [x2 + edge * w2 - l2 * 1.6, y2],
      ], trackDef.lane);
    }
    if (colorBand) {
      polygon(ctx, [[x1 - l1, y1], [x1 + l1, y1], [x2 + l2, y2], [x2 - l2, y2]], trackDef.rumbleB);
      ctx.fillStyle = "rgba(127,231,255,0.35)";
      ctx.fillRect(x2 - w2, y2, w2 * 2, Math.max(1, (y1 - y2) * 0.22));
    }
  } else if (surface === "metal") {
    // Deck plates: seams across + rivet rows + painted centre line.
    if (colorBand) {
      ctx.fillStyle = "rgba(10,20,32,0.55)";
      ctx.fillRect(x2 - w2, y2, w2 * 2, Math.max(1, (y1 - y2) * 0.30));
      for (const laneX of [-0.5, 0.5]) {
        polygon(ctx, [
          [x1 + laneX * w1 - l1 * 0.5, y1], [x1 + laneX * w1 + l1 * 0.5, y1],
          [x2 + laneX * w2 + l2 * 0.5, y2], [x2 + laneX * w2 - l2 * 0.5, y2],
        ], "rgba(10,20,32,0.45)");
      }
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      const rivet = Math.max(1, w1 * 0.012);
      for (const laneX of [-0.88, -0.25, 0.25, 0.88]) {
        ctx.beginPath(); ctx.arc(x1 + laneX * w1, y1 - (y1 - y2) * 0.4, rivet, 0, Math.PI * 2); ctx.fill();
      }
    }
    polygon(ctx, [[x1 - l1, y1], [x1 + l1, y1], [x2 + l2, y2], [x2 - l2, y2]], trackDef.lane);
  } else {
    // Realistic asphalt: tyre-polished dark lines, speckle, dashed lanes.
    for (const laneX of [-0.62, -0.28, 0.28, 0.62]) {
      polygon(ctx, [
        [x1 + laneX * w1 - l1 * 1.5, y1], [x1 + laneX * w1 + l1 * 1.5, y1],
        [x2 + laneX * w2 + l2 * 1.5, y2], [x2 + laneX * w2 - l2 * 1.5, y2],
      ], "rgba(20,24,30,0.28)");
    }
    if (colorBand) {
      for (const laneX of [-1 / 3, 1 / 3]) {
        polygon(ctx, [
          [x1 + laneX * w1 - l1, y1], [x1 + laneX * w1 + l1, y1],
          [x2 + laneX * w2 + l2, y2], [x2 + laneX * w2 - l2, y2],
        ], trackDef.lane);
      }
      ctx.fillStyle = "rgba(255,255,255,0.16)";
      const sp = Math.max(1, w1 * 0.008);
      for (let i = 0; i < 6; i++) {
        const fx = x1 + (((i * 37) % 17) / 17 - 0.5) * 1.7 * w1;
        ctx.fillRect(fx, y2 + ((i * 13) % 7) / 7 * Math.max(1, y1 - y2), sp, sp);
      }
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
// 16 alien UFOs: 8 saucer shapes x hull/skin colours, glass dome, big-eyed
// pilot, rim lights, hover glow and particle trail. opts: bounce/tilt/spin/
// boost/shield/name/hover/cloak/ghost/time.
export function drawKart(ctx, cx, cy, width, racer, opts = {}) {
  const w = width;
  const h = width * 0.62;
  const bounce = opts.bounce || 0;
  const tilt = opts.tilt || 0;
  const spin = opts.spin || 0;
  const hoverLift = (opts.hover ? h * 0.30 : h * 0.10) + Math.sin((opts.time || 0) * 6 + racer.number) * h * 0.03;
  ctx.save();
  if (opts.cloak) ctx.globalAlpha = 0.35;
  if (opts.ghost) ctx.globalAlpha = 0.55;
  ctx.translate(cx, cy + bounce - hoverLift);
  ctx.rotate(tilt + spin);
  // Hover shadow + underglow beam on the road.
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.beginPath(); ctx.ellipse(0, hoverLift + 2, w * 0.46, h * 0.12, 0, 0, Math.PI * 2); ctx.fill();
  const beam = ctx.createLinearGradient(0, -h * 0.1, 0, hoverLift + h * 0.1);
  beam.addColorStop(0, "rgba(127,231,255,0.55)");
  beam.addColorStop(1, "rgba(127,231,255,0)");
  ctx.fillStyle = beam;
  polygon(ctx, [[-w * 0.20, -h * 0.08], [w * 0.20, -h * 0.08], [w * 0.42, hoverLift], [-w * 0.42, hoverLift]],
    "rgba(127,231,255,0.30)");
  // Boost flames / plasma trail.
  if (opts.boost) {
    const flame = ctx.createLinearGradient(0, -h * 0.2, 0, h * 0.55);
    flame.addColorStop(0, "#ffffff"); flame.addColorStop(0.4, racer.def.trim); flame.addColorStop(1, "rgba(255,60,160,0)");
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-w * 0.16, -h * 0.14);
    ctx.lineTo(w * 0.16, -h * 0.14);
    ctx.lineTo(0, h * (0.42 + (opts.flame || 0) * 0.2));
    ctx.closePath(); ctx.fill();
  }
  const shape = racer.def.shape || 0;
  const bodyGrad = ctx.createLinearGradient(0, -h * 0.85, 0, h * 0.05);
  bodyGrad.addColorStop(0, racer.def.body);
  bodyGrad.addColorStop(1, shade(racer.def.body, -46));
  ctx.fillStyle = bodyGrad;
  // Saucer hull by shape.
  if (shape === 1) {          // ring ship
    ctx.beginPath(); ctx.ellipse(0, -h * 0.30, w * 0.52, h * 0.30, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = shade(racer.def.body, -70);
    ctx.beginPath(); ctx.ellipse(0, -h * 0.30, w * 0.30, h * 0.16, 0, 0, Math.PI * 2); ctx.fill();
  } else if (shape === 2) {   // triangle dart
    polygon(ctx, [[-w * 0.52, -h * 0.08], [0, -h * 0.78], [w * 0.52, -h * 0.08], [w * 0.22, -h * 0.30], [-w * 0.22, -h * 0.30]], racer.def.body);
  } else if (shape === 3) {   // cigar cruiser
    roundRect(ctx, -w * 0.54, -h * 0.52, w * 1.08, h * 0.42, h * 0.21); ctx.fill();
  } else if (shape === 5) {   // crescent
    ctx.beginPath(); ctx.ellipse(0, -h * 0.34, w * 0.52, h * 0.34, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(8,16,30,0.85)";
    ctx.beginPath(); ctx.ellipse(w * 0.16, -h * 0.48, w * 0.40, h * 0.26, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = bodyGrad;
    ctx.beginPath(); ctx.ellipse(0, -h * 0.22, w * 0.48, h * 0.20, 0, 0, Math.PI); ctx.fill();
  } else if (shape === 6) {   // crystal shard
    polygon(ctx, [[-w * 0.46, -h * 0.10], [-w * 0.20, -h * 0.72], [0, -h * 0.92], [w * 0.20, -h * 0.72], [w * 0.46, -h * 0.10], [0, -h * 0.28]], racer.def.body);
  } else if (shape === 7) {   // mini mothership
    ctx.beginPath(); ctx.ellipse(0, -h * 0.26, w * 0.56, h * 0.30, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = shade(racer.def.body, 26);
    ctx.beginPath(); ctx.ellipse(0, -h * 0.44, w * 0.38, h * 0.24, 0, Math.PI, 0); ctx.fill();
  } else {                    // classic saucer (0) / dome pod (4)
    ctx.beginPath(); ctx.ellipse(0, -h * 0.28, w * 0.52, h * 0.32, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.30)";
    ctx.beginPath(); ctx.ellipse(-w * 0.14, -h * 0.44, w * 0.26, h * 0.12, -0.3, 0, Math.PI * 2); ctx.fill();
  }
  // Rim lights blinking around the hull.
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * (0.08 + i * 0.105);
    const lx = Math.cos(a) * w * 0.50, ly = -h * 0.28 + Math.sin(a) * h * 0.30;
    const on = Math.floor((opts.time || 0) * 6 + i + racer.number) % 2 === 0;
    ctx.fillStyle = on ? "#ffd23f" : racer.def.trim;
    ctx.beginPath(); ctx.arc(lx, ly, Math.max(1.6, w * 0.028), 0, Math.PI * 2); ctx.fill();
  }
  // Number roundel on the hull.
  ctx.fillStyle = "#ffffff";
  ctx.beginPath(); ctx.arc(w * 0.30, -h * 0.30, w * 0.095, 0, Math.PI * 2); ctx.fill();
  text(ctx, String(racer.number), w * 0.30, -h * 0.30, Math.max(8, w * 0.13), "#173f5f", "center");
  // Alien pilot: big head, huge eyes, antennae — skin colour per pilot.
  const headY = -h * 0.86, headR = w * 0.17;
  ctx.strokeStyle = racer.def.skin; ctx.lineWidth = Math.max(1.6, w * 0.022); ctx.lineCap = "round";
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(side * headR * 0.4, headY - headR * 0.8);
    ctx.quadraticCurveTo(side * headR * 0.9, headY - headR * 1.5, side * headR * 1.05, headY - headR * 1.75); ctx.stroke();
    ctx.fillStyle = racer.def.trim;
    ctx.beginPath(); ctx.arc(side * headR * 1.05, headY - headR * 1.78, Math.max(2, w * 0.035), 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = racer.def.skin;
  ctx.beginPath(); ctx.ellipse(0, headY, headR, headR * 1.18, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#101826";
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.ellipse(side * headR * 0.42, headY - headR * 0.08, headR * 0.30, headR * 0.44, side * 0.35, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(side * headR * 0.34, headY - headR * 0.30, headR * 0.09, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#101826";
  }
  ctx.strokeStyle = "rgba(16,24,38,0.7)"; ctx.lineWidth = Math.max(1.2, w * 0.016);
  ctx.beginPath(); ctx.arc(0, headY + headR * 0.48, headR * 0.34, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  // Glass dome over the pilot.
  const dome = ctx.createLinearGradient(0, headY - headR * 1.9, 0, -h * 0.3);
  dome.addColorStop(0, "rgba(191,233,255,0.55)");
  dome.addColorStop(1, "rgba(127,231,255,0.10)");
  ctx.fillStyle = dome;
  ctx.beginPath(); ctx.ellipse(0, -h * 0.34, w * 0.30, h * 0.62, 0, Math.PI, 0); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.75)"; ctx.lineWidth = Math.max(1.4, w * 0.018); ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.65)";
  ctx.beginPath(); ctx.ellipse(-w * 0.13, -h * 0.78, w * 0.07, h * 0.16, -0.5, 0, Math.PI * 2); ctx.fill();
  // Force shield bubble.
  if (opts.shield) {
    ctx.strokeStyle = "rgba(125,255,154,0.9)";
    ctx.lineWidth = Math.max(2, w * 0.02);
    ctx.fillStyle = "rgba(125,255,154,0.16)";
    ctx.beginPath(); ctx.arc(0, -h * 0.55, w * 0.66, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  if (opts.star) {
    ctx.strokeStyle = "rgba(255,243,166,0.95)";
    ctx.lineWidth = Math.max(2, w * 0.03);
    ctx.beginPath(); ctx.arc(0, -h * 0.55, w * 0.72, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
  if (opts.name && width > 46) {
    const labelW = Math.max(54, racer.def.name.length * 9 + 18);
    panel(ctx, cx - labelW / 2, cy - h * 1.72 - hoverLift, labelW, 22, "rgba(8,24,38,0.66)");
    text(ctx, racer.def.name, cx, cy - h * 1.72 - hoverLift + 11, 13, "#ffffff", "center");
  }
}
export const drawUFO = drawKart;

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
    roundRect(ctx, -s * 0.48, -s * 1.28, s * 0.96, s * 0.38, s * 0.08); ctx.fill();
    text(ctx, kind === "sign" ? "UFO →" : "GO!", 0, -s * 1.09, Math.max(8, s * 0.24), "#ffffff", "center");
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
    text(ctx, kind === "gantry" ? "NEON TIDE UFO" : trackDef.name.toUpperCase(), 0, -h - s * 0.13,
      Math.max(9, s * 0.24), "#ffd23f", "center");
  } else if (kind === "crystal") {
    polygon(ctx, [[-s * 0.34, 0], [-s * 0.12, -s * 1.15], [s * 0.10, -s * 0.7], [s * 0.30, 0]], "#7fe7ff");
    polygon(ctx, [[-s * 0.12, -s * 1.15], [s * 0.28, -s * 0.9], [s * 0.44, 0], [s * 0.10, -s * 0.7]], "#b46aff");
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    ctx.beginPath(); ctx.arc(-s * 0.08, -s * 0.95, s * 0.06, 0, Math.PI * 2); ctx.fill();
  } else if (kind === "antenna") {
    ctx.strokeStyle = "#8a97a5"; ctx.lineWidth = Math.max(2, s * 0.06); ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -s * 1.35); ctx.stroke();
    for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(-s * (0.34 - i * 0.09), -s * (0.85 + i * 0.22));
      ctx.lineTo(s * (0.34 - i * 0.09), -s * (0.85 + i * 0.22)); ctx.stroke();
    }
    ctx.fillStyle = "#ff3fa4";
    ctx.beginPath(); ctx.arc(0, -s * 1.42, s * 0.09, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(127,231,255,0.8)"; ctx.lineWidth = Math.max(1.5, s * 0.04);
    ctx.beginPath(); ctx.arc(0, -s * 1.42, s * 0.24, -0.6, 0.9); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -s * 1.42, s * 0.38, -0.6, 0.9); ctx.stroke();
  } else if (kind === "dome") {
    ctx.fillStyle = "rgba(191,233,255,0.80)";
    ctx.beginPath(); ctx.arc(0, 0, s * 0.72, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = Math.max(1.5, s * 0.04); ctx.stroke();
    ctx.fillStyle = "#ffd23f"; ctx.fillRect(-s * 0.13, -s * 0.34, s * 0.26, s * 0.34);
    ctx.fillStyle = "#7dff9a";
    ctx.beginPath(); ctx.arc(s * 0.34, -s * 0.30, s * 0.09, 0, Math.PI * 2); ctx.fill();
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
export function drawRace(ctx, state, cameraIdx = 0) {
  const { track } = state;
  const def = track.def;
  const segments = track.segments;
  const player = state.racers[cameraIdx];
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
      if (size < 3 || size > 430 || sx < -size * 3 || sx > W + size * 3) continue;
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
      if (kart === player || kart.hidden) continue;
      const sx = seg.p1.screen.x + (scale * kart.x * ROAD_WIDTH * W) / 2;
      const kartW = (scale * 340 * W) / 2;
      if (kartW < 4) continue;
      drawClipped(ctx, seg, () => drawKart(ctx, sx, seg.p1.screen.y, kartW, kart, {
        bounce: Math.sin(state.time * 22 + kart.number) * kartW * 0.012,
        tilt: kart.steerVisual * 0.08,
        spin: kart.spin > 0 ? Math.sin(state.time * 18) * 0.5 : 0,
        boost: kart.boost > 0, flame: Math.sin(state.time * 30) * 0.5 + 0.5,
        shield: kart.shield, name: kartW > 70, time: state.time,
        hover: kart.hover > 0, cloak: kart.cloak > 0, star: kart.star > 0,
        ghost: state.mode === "ghost" && kart.isP2,
      }));
    }
  }

  drawTideWater(ctx, state);
  // Ambient light motes drifting through the scene.
  for (let i = 0; i < 70; i++) {
    const mx = ((i * 173 + state.time * (30 + (i % 5) * 17)) % (W + 40)) - 20;
    const my = (i * 97 + Math.sin(state.time * 2 + i) * 22) % (H * 0.78);
    ctx.globalAlpha = 0.25 + (i % 4) * 0.16;
    ctx.fillStyle = ["#ffd23f", "#7fe7ff", "#ff8ae2", "#b6ff5e"][i % 4];
    ctx.beginPath(); ctx.arc(mx, my, 1.6 + (i % 3), 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  drawLasers(ctx, state, player, baseSegment);
  drawMothership(ctx, state, player, baseSegment);
  drawParticles(ctx, state);
  // The player's kart, anchored low-centre with steering lean and drift smoke.
  const speedRatio = player.speed / MAX_SPEED;
  const playerW = 215;
  const playerX = W / 2 + player.steerVisual * 26;
  const playerYScreen = H - 26 + Math.sin(state.time * 24) * (1 + speedRatio * 2.4);
  drawKart(ctx, playerX, playerYScreen, playerW, player, {
    tilt: player.steerVisual * 0.10,
    spin: player.spin > 0 ? Math.sin(state.time * 18) * 0.55 : 0,
    boost: player.boost > 0, flame: Math.sin(state.time * 34) * 0.5 + 0.5,
    shield: player.shield, time: state.time,
    hover: player.hover > 0, cloak: player.cloak > 0, star: player.star > 0,
  });
  if (player.slip > 0.05 && player.slipTarget) {
    panel(ctx, W / 2 - 130, H - 196, 260, 40, "rgba(20,60,20,0.72)");
    text(ctx, `SLIPSTREAM ${Math.round(player.slip * 100)}%`, W / 2, H - 176, 19, "#b6ff5e", "center");
  }
  if (state.speedLines > 0.05) drawSpeedLines(ctx, state);

  drawHud(ctx, state, cameraIdx);
  if (state.screen === "countdown") drawCountdown(ctx, state);
  if (state.screen === "paused") drawPaused(ctx, state);
  if (state.banner && state.bannerTimer > 0) {
    ctx.font = 'bold 50px "Trebuchet MS", Verdana, sans-serif';
    const bannerW = Math.min(W - 80, Math.max(420, ctx.measureText(state.banner).width + 90));
    panel(ctx, W / 2 - 70 - bannerW / 2, 118, bannerW, state.bannerSub ? 92 : 70, "rgba(8,24,38,0.52)");
    text(ctx, state.banner, W / 2 - 70, state.bannerSub ? 150 : 154, 46, "#ffd23f", "center");
    if (state.bannerSub) text(ctx, state.bannerSub, W / 2 - 70, 192, 22, "#ffffff", "center");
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

function drawLasers(ctx, state, cameraRacer, baseSegment) {
  for (const laser of state.lasers || []) {
    const fromPlayer = laser.from === cameraRacer;
    const x1 = fromPlayer ? W / 2 + 78 : W / 2 + (laser.from.x - cameraRacer.x) * 180;
    const y1 = fromPlayer ? H - 150 : H * 0.58;
    let x2 = W / 2 + ((laser.target ? laser.target.x : laser.missX) - cameraRacer.x) * 260;
    let y2 = H * 0.46;
    if (laser.target) {
      const dz = laser.target.z - cameraRacer.z;
      y2 = clamp(H * 0.62 - dz / 42, H * 0.30, H * 0.66);
      x2 = W / 2 + (laser.target.x - cameraRacer.x) * clamp(9000 / Math.max(600, dz), 60, 300);
    }
    ctx.globalAlpha = clamp(laser.life * 3, 0, 1);
    ctx.strokeStyle = "#ff3fa4"; ctx.lineWidth = 14; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.fillStyle = "#ffd23f";
    ctx.beginPath(); ctx.arc(x2, y2, 17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(x2, y2, 8, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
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
function drawHud(ctx, state, cameraIdx = 0) {
  const player = state.racers[cameraIdx];
  // Position + lap, top-left.
  panel(ctx, 22, 20, 218, 104);
  const myPlace = state.standings.findIndex((r) => r === player) + 1;
  text(ctx, ordinal(myPlace || state.position), 44, 62, 52, "#ffd23f");
  text(ctx, `of ${state.standings.length}`, 150, 74, 20, "#cfe8ff");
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
  drawItemSlot(ctx, state, W - 232, 84, 190, 32, cameraIdx);
  // Pearls + drift charge, bottom-left.
  panel(ctx, 22, H - 118, 218, 88);
  text(ctx, `✦ ${player.pearls} pearls`, 40, H - 96, 22, "#ffd9ec");
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  roundRect(ctx, 40, H - 78, 180, 12, 6); ctx.fill();
  ctx.fillStyle = player.driftCharge > 0.66 ? "#ff8a2a" : "#7fe7ff";
  roundRect(ctx, 40, H - 78, 180 * clamp(player.driftCharge, 0, 1), 12, 6); ctx.fill();
  text(ctx, "DRIFT → CHARGE", 40, H - 60, 12, "#cfe8ff");
  for (let i = 0; i < 2; i++) {
    ctx.fillStyle = player.charge > i ? "#ff3fa4" : "rgba(255,255,255,0.20)";
    ctx.beginPath(); ctx.arc(52 + i * 30, H - 42, 10, 0, Math.PI * 2); ctx.fill();
    text(ctx, "⚡", 52 + i * 30, H - 42, 13, "#ffffff", "center");
  }
  text(ctx, "F laser · G hover", 92, H - 42, 13, "#ffd9ec");
  // Live standings, right side.
  const rowH = state.standings.length > 8 ? 21 : 27;
  panel(ctx, W - 252, 140, 230, 34 + state.standings.length * rowH);
  text(ctx, state.mode === "cup" ? `CUP RACE ${state.cupRace + 1}/4` : "STANDINGS", W - 232, 160, 16, "#9fd8ff");
  state.standings.forEach((racer, i) => {
    const y = 184 + i * rowH;
    ctx.fillStyle = racer.def.body;
    ctx.beginPath(); ctx.arc(W - 224, y, 8, 0, Math.PI * 2); ctx.fill();
    text(ctx, `${i + 1}. ${racer.def.name}`, W - 206, y, rowH > 24 ? 17 : 14,
      racer === player ? "#ffd23f" : "#ffffff");
    const gap = racer.finished ? formatTime(racer.finishTime)
      : i === 0 ? "LEADER" : `+${Math.max(0, (state.standings[0].z - racer.z) / MAX_SPEED).toFixed(1)}s`;
    text(ctx, gap, W - 36, y, 14, "#cfe8ff", "right");
  });
  drawWeather(ctx, state);
  drawMinimap(ctx, state, player);
  drawProgressBar(ctx, state);
  if (state.muted) text(ctx, "MUTED (M)", W - 36, H - 44, 15, "#ffffff", "right");
}

function drawMothership(ctx, state, player, baseSegment) {
  const ship = state.mothership;
  if (!ship || !ship.target) return;
  const target = ship.target;
  const dz = target.z - player.z;
  const t = clamp(1 - dz / (SEGMENT_LENGTH * 30), 0.15, 1);
  const cx = W / 2 + target.x * 300 * t;
  const cy = 352 - t * 128 + Math.sin(state.time * 3) * 7;
  const w = 120 + t * 300;
  const lift = target.abducted > 0 ? clamp(1 - Math.abs(target.abducted - 0.5) * 2, 0, 1) : 0;
  // Tractor beam cone down to the victim.
  const beamBottomY = cy + 150 + t * 190 - lift * 60;
  polygon(ctx, [[cx - w * 0.16, cy + w * 0.10], [cx + w * 0.16, cy + w * 0.10],
    [cx + w * 0.30, beamBottomY], [cx - w * 0.30, beamBottomY]], "rgba(140,255,190,0.30)");
  polygon(ctx, [[cx - w * 0.08, cy + w * 0.10], [cx + w * 0.08, cy + w * 0.10],
    [cx + w * 0.16, beamBottomY], [cx - w * 0.16, beamBottomY]], "rgba(220,255,230,0.38)");
  for (let i = 0; i < 12; i++) {
    const yy = cy + w * 0.14 + ((state.time * 160 + i * 47) % (beamBottomY - cy));
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.beginPath(); ctx.arc(cx + Math.sin(i * 2.4) * w * 0.13, yy, 3.2, 0, Math.PI * 2); ctx.fill();
  }
  // Cute mothership: pink dome, big eyes, blush, heart lights.
  ctx.fillStyle = "rgba(20,30,52,0.30)";
  ctx.beginPath(); ctx.ellipse(cx, cy + w * 0.16, w * 0.52, w * 0.13, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ff8ae2";
  ctx.beginPath(); ctx.ellipse(cx, cy, w * 0.52, w * 0.17, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ffb3ec";
  ctx.beginPath(); ctx.ellipse(cx, cy - w * 0.05, w * 0.40, w * 0.13, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(191,233,255,0.92)";
  ctx.beginPath(); ctx.ellipse(cx, cy - w * 0.13, w * 0.24, w * 0.17, 0, Math.PI, 0); ctx.fill();
  // Alien captain face in the dome.
  ctx.fillStyle = "#8dff6a";
  ctx.beginPath(); ctx.ellipse(cx, cy - w * 0.14, w * 0.11, w * 0.10, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#173f5f";
  ctx.beginPath(); ctx.ellipse(cx - w * 0.045, cy - w * 0.15, w * 0.028, w * 0.042, -0.3, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx + w * 0.045, cy - w * 0.15, w * 0.028, w * 0.042, 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(255,120,170,0.8)";
  ctx.beginPath(); ctx.arc(cx - w * 0.085, cy - w * 0.10, w * 0.028, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + w * 0.085, cy - w * 0.10, w * 0.028, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 9; i++) {
    const lx = cx - w * 0.42 + i * w * 0.105;
    ctx.fillStyle = ["#ffd23f", "#7fe7ff", "#ff3fa4"][i % 3];
    ctx.beginPath(); ctx.arc(lx, cy + w * 0.09, w * 0.026, 0, Math.PI * 2); ctx.fill();
  }
  text(ctx, "🛸 MOTHERSHIP", cx, cy - w * 0.34, Math.max(15, w * 0.075), "#ffb3ec", "center");
  if (target.abducted > 0) {
    text(ctx, `${target.def.name} ${target.abducted.toFixed(1)}s`, cx, beamBottomY + 24, 17, "#b6ff5e", "center");
  }
}

function drawWeather(ctx, state) {
  if (state.weather !== "storm") return;
  ctx.fillStyle = "rgba(10,16,44,0.28)";
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "rgba(190,225,255,0.75)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 190; i++) {
    const x = ((i * 137 + state.time * 520) % (W + 120)) - 60;
    const y = ((i * 89 + state.time * 780) % (H + 80)) - 40;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 9, y + 30);
  }
  ctx.stroke();
  for (let i = 0; i < 46; i++) {
    const x = (i * 173 + Math.floor(state.time * 9) * 61) % W;
    const y = H * 0.62 + ((i * 71) % (H * 0.34));
    ctx.strokeStyle = "rgba(190,225,255,0.55)";
    ctx.beginPath(); ctx.ellipse(x, y, 9 + (i % 4) * 4, 3.2, 0, 0, Math.PI * 2); ctx.stroke();
  }
  if (state.lightning > 0) {
    ctx.fillStyle = `rgba(235,242,255,${Math.min(0.5, state.lightning * 2.2)})`;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(160,200,255,0.85)"; ctx.lineWidth = 11;
    ctx.beginPath();
    let lx = W * 0.72, ly = 0;
    ctx.moveTo(lx, ly);
    for (let i = 0; i < 7; i++) { lx += (i % 2 ? -34 : 26); ly += 52; ctx.lineTo(lx, ly); }
    ctx.stroke();
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 5; ctx.stroke();
  }
  panel(ctx, 18, H - 196, 252, 34, "rgba(8,16,38,0.72)");
  text(ctx, "⛈ THUNDERSTORM · grip -18%", 30, H - 174, 16, "#bfe3ff");
}

function drawMinimap(ctx, state, player) {
  const cx = W - 128, cy = H - 112, rx = 92, ry = 48;
  panel(ctx, cx - 112, cy - 72, 224, 140, "rgba(8,16,38,0.66)");
  text(ctx, `${state.track.def.name.toUpperCase()} · ${state.track.def.surface.toUpperCase()}`,
    cx, cy - 58, 11, "#9fd8ff", "center");
  ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.ellipse(cx, cy + 4, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = state.track.def.lane; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(cx, cy + 4, rx - 7, ry - 6, 0, 0, Math.PI * 2); ctx.stroke();
  for (const racer of state.racers) {
    if (racer.hidden) continue;
    const t = ((racer.z / state.track.length) % 1 + 1) % 1;
    const a = t * Math.PI * 2 - Math.PI / 2;
    const dx = cx + Math.cos(a) * rx, dy = cy + 4 + Math.sin(a) * ry;
    ctx.fillStyle = racer.def.body;
    ctx.strokeStyle = racer === player ? "#ffd23f" : "rgba(0,0,0,0.6)";
    ctx.lineWidth = racer === player ? 3 : 1.2;
    ctx.beginPath(); ctx.arc(dx, dy, racer === player ? 7 : 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  const ahead = state.standings[state.standings.findIndex((r) => r === player) - 1];
  const behind = state.standings[state.standings.findIndex((r) => r === player) + 1];
  const gapText = [
    ahead ? `▲ ${ahead.def.name} +${Math.max(0, (ahead.z - player.z) / MAX_SPEED).toFixed(1)}s` : "▲ LEADER",
    behind ? `▼ ${behind.def.name} -${Math.max(0, (player.z - behind.z) / MAX_SPEED).toFixed(1)}s` : "",
  ].join("  ");
  text(ctx, gapText, cx, cy + 60, 12, "#eaf7ff", "center");
}

function drawItemSlot(ctx, state, x, y, w, h, cameraIdx = 0) {
  const item = state.racers[cameraIdx].item ? ITEMS[state.racers[cameraIdx].item] : null;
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
    if (racer.hidden) continue;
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
  polygon(ctx, [[W * 0.30, H], [W * 0.70, H], [W * 0.545, H * 0.60], [W * 0.455, H * 0.60]], def.roadA);
  polygon(ctx, [[W * 0.285, H], [W * 0.30, H], [W * 0.455, H * 0.60], [W * 0.44, H * 0.60]], def.rumbleB);
  polygon(ctx, [[W * 0.70, H], [W * 0.715, H], [W * 0.56, H * 0.60], [W * 0.545, H * 0.60]], def.rumbleB);
  // Title block: name + mechanism hook + number string.
  panel(ctx, W / 2 - 560, 10, 1120, 118, "rgba(8,16,38,0.55)");
  text(ctx, "NEON TIDE UFO", W / 2, 42, 56, "#ffffff", "center");
  text(ctx, "16 pilots · 8 UFO shapes · 25 scenes ×2 = 50 layouts · 3 surfaces · 8 items · 4 modes",
    W / 2, 82, 22, "#ffd23f", "center");
  text(ctx, "Drift-charge laser + hover · slipstream · perfect start · cup medals · ghost TT · 2P split",
    W / 2, 108, 18, "#eaf7ff", "center");
  // All 16 alien UFOs in formation, selected pilot front and centre.
  const order = state.racers.map((r, i) => i);
  order.forEach((racerIndex, slot) => {
    const row = Math.floor(slot / 8), col = slot % 8;
    const cx = W / 2 + (col - 3.5) * (118 + row * 26);
    const cy = 214 + row * 64;
    drawKart(ctx, cx, cy, 92 + row * 22, state.racers[racerIndex],
      { time: state.time, boost: slot % 5 === 0 });
  });
  // Selected pilot card + arrows.
  state.uiRects = [];
  const pilot = state.racers[0].def;
  panel(ctx, W / 2 - 330, 318, 660, 52, "rgba(8,16,38,0.78)");
  text(ctx, `◀  ${pilot.name} · ${pilot.ability} · SPD${pilot.stats[0]} ACC${pilot.stats[1]} HND${pilot.stats[2]} WGT${pilot.stats[3]}  ▶`,
    W / 2, 338, 20, "#ffd23f", "center");
  text(ctx, "[ ] alien · G/C/T/V mode · E weather · arrows layout", W / 2, 352, 12, "#cfe8ff", "center");
  const season = state.season || {};
  text(ctx, `SEASON ${season.points || 0} pts · ${season.wins || 0} wins · ${season.podiums || 0} podiums · ${season.unlocked || 25}/50 unlocked · ${state.weather === "storm" ? "⛈ THUNDERSTORM" : "☀ SUNNY"} · AI learns you`,
    W / 2, 367, 12, "#ffd23f", "center");
  state.uiRects.push({ id: "racer-prev", x: W / 2 - 330, y: 318, w: 70, h: 52 });
  state.uiRects.push({ id: "racer-next", x: W / 2 + 260, y: 318, w: 70, h: 52 });
  // 50 layout cards: 25 scenes, forward + reverse, 10 x 5 mini grid.
  TRACKS.forEach((track, i) => {
    const x = 30 + (i % 10) * 124, y = 378 + Math.floor(i / 10) * 40, w = 118, h = 36;
    const selected = i === state.selectedTrack;
    panel(ctx, x, y, w, h, selected ? "rgba(255,210,63,0.97)" : "rgba(8,16,38,0.82)");
    const ink = selected ? "#173f5f" : "#ffffff";
    const short = track.name.replace(" Reverse", " R").replace(" Circuit", "").replace(" Loop", "");
    text(ctx, `${i + 1}. ${short}`, x + 7, y + 12, 11, ink);
    const locked = i % 2 === 1 && (state.season.points || 0) < i * 2;
    text(ctx, locked ? `🔒 ${i * 2} season pts` : `${track.surface}${track.reverse ? " · rev" : ""}`,
      x + 7, y + 27, 10, locked ? "#ffb3b3" : selected ? "#33546e" : "#9fd8ff");
    state.uiRects.push({ id: `track-${i}`, x, y, w, h });
  });
  // Mode pills + difficulty + start.
  MODES.forEach((mode, i) => {
    const x = 30 + i * 162, y = 586, w = 154, h = 52;
    const selected = mode.id === state.mode;
    panel(ctx, x, y, w, h, selected ? "rgba(255,63,164,0.95)" : "rgba(8,16,38,0.82)");
    text(ctx, mode.label, x + w / 2, y + 18, 15, "#ffffff", "center");
    text(ctx, mode.blurb, x + w / 2, y + 39, 11, "#ffe3f1", "center");
    state.uiRects.push({ id: `mode-${mode.id}`, x, y, w, h });
  });
  DIFFICULTIES.forEach((diff, i) => {
    const x = 30 + i * 140, y = 646, w = 132, h = 44;
    const selected = i === state.selectedDifficulty;
    panel(ctx, x, y, w, h, selected ? "rgba(63,125,255,0.95)" : "rgba(8,16,38,0.82)");
    text(ctx, diff.label, x + w / 2, y + 22, 17, "#ffffff", "center");
    state.uiRects.push({ id: `diff-${i}`, x, y, w, h });
  });
  const sx = 692, sy = 586, sw = 558, sh = 104;
  const pulse = 0.92 + Math.sin(state.time * 5) * 0.08;
  roundRect(ctx, sx, sy, sw, sh, 16);
  ctx.fillStyle = `rgba(230,59,78,${pulse})`;
  ctx.fill();
  ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, `▶  START — ${def.name}`, sx + sw / 2, sy + 38, 27, "#ffffff", "center");
  text(ctx, "Shift drift→charge · F laser · G hover · Space item · P pause",
    sx + sw / 2, sy + 74, 17, "#ffe3e8", "center");
  state.uiRects.push({ id: "start", x: sx, y: sy, w: sw, h: sh });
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
  const cupDone = state.mode === "cup" && state.cupRace >= 3;
  text(ctx, cupDone && state.cupMedal ? `★ ${state.cupMedal} MEDAL! ★`
    : playerPlace === 1 ? "★ YOU WIN! ★" : `${winner.def.driver} wins`,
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
    drawKart(ctx, cx, baseY - blockH - 6, place === 0 ? 190 : 155, racer,
      { name: true, time: state.time, boost: place === 0 });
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
  // Full 16-UFO standings (+ cup points when in cup mode).
  const rowH = state.standings.length > 8 ? 24 : 34;
  panel(ctx, W - 340, 150, 304, 40 + state.standings.length * rowH);
  text(ctx, state.mode === "cup" ? `CUP POINTS · RACE ${state.cupRace + 1}/4` : "FINAL STANDINGS",
    W - 318, 174, 18, "#9fd8ff");
  state.standings.forEach((racer, i) => {
    const y = 202 + i * rowH;
    ctx.fillStyle = racer.def.body;
    ctx.beginPath(); ctx.arc(W - 312, y, 9, 0, Math.PI * 2); ctx.fill();
    text(ctx, `${i + 1}. ${racer.def.name}`, W - 294, y, rowH > 28 ? 19 : 15, racer.isPlayer ? "#ffd23f" : "#ffffff");
    const right = state.mode === "cup"
      ? `${state.cupPoints[racer.def.name] || 0} pts`
      : racer.finished ? formatTime(racer.finishTime) : "DNF";
    text(ctx, right, W - 58, y, rowH > 28 ? 17 : 14, "#cfe8ff", "right");
  });
  const player = state.racers[0];
  const rows = [
    ["Finish", ordinal(playerPlace)],
    ["Race time", formatTime(player.finishTime ?? state.raceTime)],
    ["Best lap", formatTime(state.bestLap)],
    ["Pearls", String(player.pearls)],
    ["Items used", String(state.itemsUsed)],
    ...(state.mode === "cup" ? [["Cup points", String(state.cupPoints[player.def.name] || 0)],
      ["Medal", state.cupMedal || (cupDone ? "—" : "race " + (state.cupRace + 1) + "/4")]] : []),
    ...(state.mode === "ghost" ? [["Ghost best", formatTime(state.ghostBest && state.ghostBest.time)]] : []),
    ["Season save", `${state.season.points || 0} pts · ${state.season.unlocked || 25}/50`],
  ];
  panel(ctx, 36, 150, 304, 196 + Math.max(0, rows.length - 5) * 27);
  text(ctx, "YOUR RACE", 58, 186, 19, "#9fd8ff");
  rows.forEach(([label, value], i) => {
    text(ctx, label, 58, 222 + i * 27, 18, "#cfe8ff");
    text(ctx, value, 318, 222 + i * 27, 18, "#ffffff", "right");
  });
  state.uiRects = [];
  const buttons = state.mode === "cup" && state.cupRace < 3
    ? [["next", "▶ NEXT CUP RACE (N)", 330], ["menu", "MENU (Q)", 690]]
    : [["again", "↻ RACE AGAIN (R)", 330], ["menu", "MENU (Q)", 690]];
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
  else if (state.mode === "versus" && (state.screen === "racing" || state.screen === "countdown" || state.screen === "paused")) {
    // 2P split-screen: P1 top (WASD), P2 bottom (arrows).
    for (const [idx, yOff, label] of [[0, 0, "P1 · WASD · F/G"], [1, H / 2, "P2 · ARROWS · , . /"]]) {
      ctx.save();
      ctx.beginPath(); ctx.rect(0, yOff, W, H / 2); ctx.clip();
      ctx.translate(0, yOff);
      ctx.scale(1, 0.5);
      drawRace(ctx, state, idx);
      ctx.restore();
      panel(ctx, 22, yOff + 8, 210, 34, "rgba(8,16,38,0.75)");
      text(ctx, label, 36, yOff + 25, 16, "#ffd23f");
    }
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, H / 2 - 2, W, 4);
  } else drawRace(ctx, state);
}
