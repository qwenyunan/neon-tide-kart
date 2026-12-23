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
  ctx.fillStyle = "rgba(38,32,96,0.65)";   // coloured text shadow
  ctx.fillText(str, x + 2, y + 2);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function panel(ctx, x, y, w, h, fill = "rgba(8,24,38,0.72)") {
  // Layered glass panel: drop shadow, vertical gradient, top sheen, rim.
  roundRect(ctx, x + 4, y + 7, w, h, 14);
  ctx.fillStyle = "rgba(64,32,128,0.45)";   // violet coloured panel shadow
  ctx.fill();
  roundRect(ctx, x + 2, y + 4, w, h, 14);
  ctx.fillStyle = "rgba(16,80,110,0.40)";   // teal offset layer = depth
  ctx.fill();
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, fill);
  g.addColorStop(1, "rgba(4,12,26,0.88)");
  roundRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = g;
  ctx.fill();
  roundRect(ctx, x + 2, y + 2, w - 4, Math.min(26, h * 0.42), 12);
  ctx.fillStyle = "rgba(255,255,255,0.10)";
  ctx.fill();
  roundRect(ctx, x, y, w, h, 14);
  ctx.strokeStyle = "rgba(180,235,255,0.55)";
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = "rgba(127,231,255,0.85)";
  ctx.fillRect(x + 14, y + 1.5, Math.min(64, w - 28), 2.5);
}

function glowDot(ctx, x, y, r, color) {
  ctx.globalAlpha *= 0.28;
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, r * 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha /= 0.28;
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.3, Math.max(0.7, r * 0.34), 0, Math.PI * 2); ctx.fill();
}

function vignette(ctx) {
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(0.78, "rgba(0,0,0,0.06)");
  g.addColorStop(1, "rgba(2,6,16,0.34)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

// ---------------------------------------------------------------- sky & backdrop
function drawBackdrop(ctx, trackDef, skyOffset) {
  const grad = ctx.createLinearGradient(0, 0, 0, H * 0.66);
  grad.addColorStop(0, trackDef.skyTop);
  grad.addColorStop(0.55, trackDef.skyBottom);
  grad.addColorStop(1, trackDef.fog);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  // Sun / moon with a soft halo.
  const sunX = W * 0.78 - (skyOffset % 400) * 0.15;
  const halo = ctx.createRadialGradient(sunX, 118, 8, sunX, 118, 130);
  halo.addColorStop(0, trackDef.sun);
  halo.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 140, -20, 280, 280);
  const sunG = ctx.createRadialGradient(sunX - 12, 104, 4, sunX, 118, 44);
  sunG.addColorStop(0, "#ffffff");
  sunG.addColorStop(0.55, trackDef.sun);
  sunG.addColorStop(1, "rgba(255,180,80,0.25)");
  ctx.fillStyle = sunG;
  ctx.beginPath(); ctx.arc(sunX, 118, 42, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(sunX, 118, 54, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.16)";
  ctx.beginPath(); ctx.arc(sunX, 118, 68, 0, Math.PI * 2); ctx.stroke();
  // Clouds (or stars on the night harbor).
  const darkSky = trackDef.surface !== "asphalt" || ["moon","nebula","station","aurora","atlantis","mothership"].includes(trackDef.landmark);
  ctx.fillStyle = darkSky ? "rgba(255,255,255,0.9)" : "rgba(255,255,255,0.85)";
  for (let i = 0; i < 46; i++) {
    const cx = ((i * 173 - skyOffset * (0.2 + (i % 3) * 0.12)) % (W + 220) + W + 220) % (W + 220) - 110;
    const cy = 28 + (i * 47) % 185;
    if (darkSky) {
      const r = 1 + (i % 3) * 0.8;
      ctx.globalAlpha = 0.45 + (i % 5) * 0.13;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      if (i % 7 === 0) {
        ctx.strokeStyle = "rgba(255,255,255,0.75)"; ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(cx - 7, cy); ctx.lineTo(cx + 7, cy);
        ctx.moveTo(cx, cy - 7); ctx.lineTo(cx, cy + 7);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else if (i < 20) {
      const s = 0.7 + (i % 4) * 0.22;
      ctx.fillStyle = "rgba(120,160,200,0.35)";
      ctx.beginPath(); ctx.ellipse(cx + 4, cy + 9 * s, 52 * s, 15 * s, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      for (const [ox, oy, rx, ry] of [[-34, 3, 34, 13], [0, -6, 44, 18], [36, 3, 32, 12], [8, 6, 48, 13]]) {
        ctx.beginPath(); ctx.ellipse(cx + ox * s, cy + oy * s, rx * s, ry * s, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.beginPath(); ctx.ellipse(cx - 10 * s, cy - 12 * s, 26 * s, 9 * s, -0.15, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Three parallax hill / skyline layers: far haze ridge, mid, near.
  // Layered depth + coloured shadows are what make the scene feel 3D.
  for (const [color, base, amp, speed, layer] of [
    [trackDef.fog, H * 0.47, 66, 0.18, -1],
    [trackDef.far, H * 0.52, 54, 0.35, 0],
    [trackDef.near, H * 0.58, 38, 0.7, 1],
  ]) {
    const hg = ctx.createLinearGradient(0, base - amp - 20, 0, H * 0.64);
    hg.addColorStop(0, color);
    hg.addColorStop(1, "rgba(6,14,26,0.92)");
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.moveTo(0, H * 0.62);
    for (let x = 0; x <= W; x += 16) {
      const y = base - Math.abs(Math.sin((x + skyOffset * speed) * 0.006)) * amp
        - Math.sin((x + skyOffset * speed) * 0.017) * 12
        - Math.sin((x + skyOffset * speed) * 0.043) * 4;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H * 0.62);
    ctx.closePath();
    ctx.fill();
    // Ridgeline light + scattered tree/window texture on the near layer.
    ctx.strokeStyle = layer ? "rgba(255,255,255,0.28)" : "rgba(255,255,255,0.16)";
    ctx.lineWidth = layer ? 2.4 : 1.6;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 16) {
      const y = base - Math.abs(Math.sin((x + skyOffset * speed) * 0.006)) * amp
        - Math.sin((x + skyOffset * speed) * 0.017) * 12
        - Math.sin((x + skyOffset * speed) * 0.043) * 4;
      x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
    // Coloured shadow on the lee slopes (blue-violet, never grey).
    ctx.strokeStyle = layer > 0 ? "rgba(38,32,96,0.45)" : "rgba(52,64,140,0.35)";
    ctx.lineWidth = layer > 0 ? 5 : 3.5;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 16) {
      const ph = (x + skyOffset * speed) * 0.006;
      const y = base - Math.abs(Math.sin(ph)) * amp
        - Math.sin((x + skyOffset * speed) * 0.017) * 12 + 7;
      if (Math.cos(ph) > 0.25) { ctx.moveTo(x, y); ctx.lineTo(x + 14, y + 5); }
    }
    ctx.stroke();
    if (layer > 0) {
      for (let i = 0; i < 90; i++) {
        const tx = ((i * 149 - skyOffset * speed) % (W + 40) + W + 40) % (W + 40) - 20;
        const ty = base - Math.abs(Math.sin((tx + skyOffset * speed) * 0.006)) * amp + 12 + (i * 29) % 44;
        ctx.fillStyle = i % 5 === 0 ? "rgba(255,220,130,0.85)" : "rgba(0,0,0,0.30)";
        ctx.beginPath(); ctx.arc(tx, ty, i % 5 === 0 ? 1.8 : 3.4, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  // Spectator UFOs hovering over the landmark, searchlights sweeping.
  for (let i = 0; i < 7; i++) {
    const ux = ((i * 211 - skyOffset * (0.5 + (i % 3) * 0.2)) % (W + 240) + W + 240) % (W + 240) - 120;
    const uy = 74 + (i * 41) % 150 + Math.sin(skyOffset * 0.02 + i * 2) * 7;
    const ug = ctx.createLinearGradient(ux, uy - 16, ux, uy + 12);
    ug.addColorStop(0, "rgba(90,120,165,0.95)");
    ug.addColorStop(0.55, "rgba(28,42,70,0.95)");
    ug.addColorStop(1, "rgba(10,16,32,0.95)");
    ctx.fillStyle = ug;
    ctx.beginPath(); ctx.ellipse(ux, uy, 36, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(180,235,255,0.6)"; ctx.lineWidth = 1.4; ctx.stroke();
    const dg = ctx.createLinearGradient(ux, uy - 20, ux, uy);
    dg.addColorStop(0, "rgba(235,250,255,0.95)");
    dg.addColorStop(1, "rgba(127,231,255,0.45)");
    ctx.fillStyle = dg;
    ctx.beginPath(); ctx.ellipse(ux, uy - 6, 18, 12, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    ctx.beginPath(); ctx.ellipse(ux - 6, uy - 13, 6, 3.4, -0.5, 0, Math.PI * 2); ctx.fill();
    for (let l = 0; l < 5; l++) {
      glowDot(ctx, ux - 24 + l * 12, uy + 6, 2.4, (i + l) % 2 ? "#ffd23f" : "#ff3fa4");
    }
    ctx.fillStyle = "rgba(255,243,166,0.13)";
    polygon(ctx, [[ux - 8, uy + 9], [ux + 8, uy + 9], [ux + 52, H * 0.60], [ux - 52, H * 0.60]],
      "rgba(255,243,166,0.13)");
  }
  // Horizon haze band: aerial perspective pushes the landmark back.
  const haze = ctx.createLinearGradient(0, H * 0.40, 0, H * 0.62);
  haze.addColorStop(0, "rgba(255,255,255,0)");
  haze.addColorStop(1, trackDef.fog);
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = haze;
  ctx.fillRect(0, H * 0.40, W, H * 0.22);
  ctx.globalAlpha = 1;
  // Landmark coloured cast shadow on the ground (deep blue-violet).
  ctx.globalAlpha = 0.4;
  ctx.fillStyle = "#262060";
  ctx.beginPath();
  ctx.ellipse(600 - ((skyOffset * 0.22) % 300), H * 0.555, 430, 26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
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
      // Side wings, shaded facade, portico, hedges and fence.
      ctx.fillStyle = "#d7dee6";
      ctx.fillRect(cx - 392, base - 96, 120, 96);
      ctx.fillRect(cx + 272, base - 96, 120, 96);
      polygon(ctx, [[cx - 402, base - 96], [cx - 332, base - 126], [cx - 262, base - 96]], "#7d8b9a");
      polygon(ctx, [[cx + 262, base - 96], [cx + 332, base - 126], [cx + 402, base - 96]], "#7d8b9a");
      const facade = ctx.createLinearGradient(cx - 280, base - 140, cx + 280, base);
      facade.addColorStop(0, "#ffffff");
      facade.addColorStop(0.55, "#eef2f6");
      facade.addColorStop(1, "#c3cedb");
      ctx.fillStyle = facade;
      ctx.fillRect(cx - 280, base - 140, 560, 140);
      polygon(ctx, [[cx - 305, base - 140], [cx, base - 205], [cx + 305, base - 140]], "#8a97a5");
      polygon(ctx, [[cx, base - 205], [cx + 305, base - 140], [cx, base - 140]], "#6e7d8e");
      ctx.fillStyle = "#aeb9c6";
      ctx.fillRect(cx - 280, base - 146, 560, 9);
      for (let i = 0; i < 8; i++) {
        const colX = cx - 238 + i * 68;
        const cg = ctx.createLinearGradient(colX, 0, colX + 20, 0);
        cg.addColorStop(0, "#ffffff"); cg.addColorStop(1, "#aeb9c6");
        ctx.fillStyle = cg;
        ctx.fillRect(colX, base - 132, 20, 132);
        ctx.fillRect(colX - 3, base - 136, 26, 7);
        ctx.fillRect(colX - 3, base - 8, 26, 8);
      }
      for (let i = 0; i < 7; i++) {
        const wx = cx - 204 + i * 68;
        ctx.fillStyle = "#24425c";
        ctx.fillRect(wx, base - 108, 28, 42);
        ctx.fillStyle = "rgba(160,220,255,0.85)";
        ctx.fillRect(wx + 3, base - 105, 10, 36);
        ctx.fillStyle = "#f7e8b0";
        ctx.fillRect(wx + 16, base - 96, 8, 12);
        ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(wx + 14, base - 108); ctx.lineTo(wx + 14, base - 66); ctx.stroke();
      }
      ctx.fillStyle = "#24425c";
      ctx.fillRect(cx - 14, base - 52, 28, 52);
      ctx.fillStyle = "#ffd23f";
      ctx.beginPath(); ctx.arc(cx + 8, base - 26, 3, 0, Math.PI * 2); ctx.fill();
      for (const side of [-1, 1]) {
        ctx.fillStyle = "#1f6e3d";
        ctx.beginPath(); ctx.ellipse(cx + side * 300, base - 8, 105, 20, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#2e8b57";
        for (let i = 0; i < 12; i++) {
          ctx.beginPath(); ctx.arc(cx + side * (215 + i * 15), base - 18 - (i % 3) * 6, 11, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.strokeStyle = "rgba(20,32,48,0.8)"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(cx - 430, base - 2); ctx.lineTo(cx + 430, base - 2); ctx.stroke();
      ctx.lineWidth = 2;
      for (let i = 0; i < 29; i++) {
        ctx.beginPath(); ctx.moveTo(cx - 420 + i * 30, base); ctx.lineTo(cx - 420 + i * 30, base - 20); ctx.stroke();
      }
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
      // Inner arch, lattice diagonals and glowing bulbs.
      ctx.strokeStyle = "rgba(255,210,120,0.85)"; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(cx, base - 6, 92, Math.PI, 0); ctx.stroke();
      ctx.strokeStyle = "rgba(42,26,61,0.85)"; ctx.lineWidth = 3.4;
      for (let i = 0; i < 7; i++) {
        const y0 = base - i * 46, w0 = 150 - i * 19, w1 = 150 - (i + 1) * 19;
        ctx.beginPath(); ctx.moveTo(cx - w0, y0); ctx.lineTo(cx - w1, y0 - 46); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx + w0, y0); ctx.lineTo(cx + w1, y0 - 46); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx - w0, y0); ctx.lineTo(cx + w1, y0 - 46); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx + w0, y0); ctx.lineTo(cx - w1, y0 - 46); ctx.stroke();
      }
      glowDot(ctx, cx, base - 345, 7, "#ffd23f");
      for (let i = 0; i < 34; i++) {
        const t = i / 34, side = i % 2 ? 1 : -1;
        glowDot(ctx, cx + side * (150 - t * 136), base - t * 330, 2.7, i % 3 ? "#ffd23f" : "#ff8ae2");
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
function renderSegment(ctx, trackDef, x1, y1, w1, x2, y2, w2, colorBand, puddle = null, weather = "sunny", snowPatch = null) {
  const r1 = w1 * 1.26, r2 = w2 * 1.26;
  const l1 = w1 * 0.035, l2 = w2 * 0.035;
  const surface = trackDef.surface || "asphalt";
  ctx.fillStyle = colorBand ? trackDef.grassA : trackDef.grassB;
  ctx.fillRect(0, y2, W, y1 - y2);
  // Ground texture: deterministic speckle + mow sheen, denser near camera.
  const bandH = Math.max(1, y1 - y2);
  if (bandH > 2.2) {
    const seed = Math.round(y1 * 7 + w1);
    ctx.fillStyle = colorBand ? "rgba(255,255,255,0.13)" : "rgba(0,0,0,0.14)";
    const dots = Math.min(26, 4 + Math.floor(bandH * 1.6));
    for (let i = 0; i < dots; i++) {
      const gx = ((seed * (i + 3) * 37) % 997) / 997 * W;
      const gy = y2 + (((seed + i * 53) % 89) / 89) * bandH;
      ctx.fillRect(gx, gy, Math.max(1, bandH * 0.16), Math.max(1, bandH * 0.10));
    }
    ctx.fillStyle = "rgba(255,255,255,0.07)";
    ctx.fillRect(0, y2, W, bandH * 0.28);
  }
  if (colorBand) {
    ctx.fillStyle = "rgba(255,255,255,0.10)";
    ctx.fillRect(0, y2, W * 0.16, Math.max(1, (y1 - y2) * 0.4));
    ctx.fillRect(W * 0.84, y2, W * 0.16, Math.max(1, (y1 - y2) * 0.4));
  }
  // Raised track bed: embankment walls drop to the ground on both sides,
  // sunlit on the left, coloured blue-violet shadow on the right.
  const bed1 = Math.max(1.5, (y1 - y2) * 0.55), bed2 = Math.max(1, (y1 - y2) * 0.3);
  polygon(ctx, [[x1 - r1 * 1.10, y1 + bed1], [x1 - r1, y1], [x2 - r2, y2], [x2 - r2 * 1.10, y2 + bed2]],
    "rgba(255,236,190,0.20)");
  polygon(ctx, [[x1 + r1, y1], [x1 + r1 * 1.12, y1 + bed1], [x2 + r2 * 1.12, y2 + bed2], [x2 + r2, y2]],
    "rgba(38,32,96,0.42)");
  // ---- Raised 3D kerbs (路肩): wide alternating blocks standing proud of
  // the road. Each block is built from shaded faces, not a flat stripe:
  // violet cast shadow on the grass, a dark outer slope face (the side of
  // the block), a bright flat top, a white inner bevel catching the light,
  // a groove line, block joints at every segment boundary and speckle on
  // the top face near the camera. Left kerb is sunlit, right kerb falls
  // into coloured blue-violet shade, so the pair reads as solid geometry.
  const kerbBase = colorBand ? trackDef.rumbleA : trackDef.rumbleB;
  for (const side of [-1, 1]) {
    const sun = side < 0;
    const band = (a, b, color) => polygon(ctx, [
      [x1 + side * w1 * a, y1], [x1 + side * w1 * b, y1],
      [x2 + side * w2 * b, y2], [x2 + side * w2 * a, y2],
    ], color);
    band(1.26, 1.345, sun ? "rgba(64,32,128,0.30)" : "rgba(38,32,96,0.52)"); // cast shadow
    band(1.17, 1.26, shade(kerbBase, sun ? -62 : -108));                      // outer slope face
    band(1.245, 1.26, shade(kerbBase, sun ? -105 : -150));                    // slope foot shadow
    band(1.035, 1.17, shade(kerbBase, sun ? 22 : -6));                        // flat top face
    band(1.10, 1.115, shade(kerbBase, sun ? -34 : -58));                      // top groove
    band(1.00, 1.035, shade(kerbBase, sun ? 58 : 30));                        // inner bevel highlight
    // Block joint: dark seam + light lip at the far edge of each block.
    const jointH = Math.min(4, Math.max(0.8, (y1 - y2) * 0.20));
    if (y1 - y2 > 2.5) {
      polygon(ctx, [
        [x1 + side * w1 * 1.00, y2 + jointH], [x1 + side * w1 * 1.26, y2 + jointH],
        [x2 + side * w2 * 1.26, y2], [x2 + side * w2 * 1.00, y2],
      ], "rgba(20,16,48,0.55)");
      polygon(ctx, [
        [x1 + side * w1 * 1.035, y2 + jointH * 2], [x1 + side * w1 * 1.17, y2 + jointH * 2],
        [x1 + side * w1 * 1.17, y2 + jointH], [x1 + side * w1 * 1.035, y2 + jointH],
      ], "rgba(255,255,255,0.35)");
    }
    // Worn speckle on the top face, denser near the camera.
    if (y1 - y2 > 6) {
      const sp = Math.max(1, w1 * 0.008);
      for (let i = 0; i < 7; i++) {
        const fx = x1 + side * w1 * (1.05 + (((i * 29 + Math.round(y1)) % 10) / 10) * 0.10);
        ctx.fillStyle = i % 2 ? "rgba(255,255,255,0.28)" : "rgba(20,16,48,0.28)";
        ctx.fillRect(fx, y2 + ((i * 17) % 9) / 9 * (y1 - y2), sp * 1.8, sp);
      }
    }
  }
  polygon(ctx, [[x1 - w1, y1], [x1 + w1, y1], [x2 + w2, y2], [x2 - w2, y2]],
    colorBand ? trackDef.roadA : trackDef.roadB);
  // Step shadow the raised kerb throws onto the road edge + bright lip line.
  for (const side of [-1, 1]) {
    polygon(ctx, [
      [x1 + side * w1 * 0.955, y1], [x1 + side * w1, y1],
      [x2 + side * w2, y2], [x2 + side * w2 * 0.955, y2],
    ], side < 0 ? "rgba(20,16,48,0.20)" : "rgba(38,32,96,0.38)");
  }
  // Standing water / ice patch: glossy reflective band with ripple rings
  // in rain, pale cracked sheet in snow. This is the aquaplaning zone.
  if (puddle) {
    const a = puddle.x - puddle.w / 2, b = puddle.x + puddle.w / 2;
    const ice = weather === "snow";
    polygon(ctx, [
      [x1 + a * w1, y1], [x1 + b * w1, y1], [x2 + b * w2, y2], [x2 + a * w2, y2],
    ], ice ? "rgba(205,238,255,0.78)" : "rgba(56,140,235,0.62)");
    polygon(ctx, [
      [x1 + (a + 0.06) * w1, y1], [x1 + (a + puddle.w * 0.45) * w1, y1],
      [x2 + (a + puddle.w * 0.45) * w2, y2], [x2 + (a + 0.06) * w2, y2],
    ], ice ? "rgba(255,255,255,0.55)" : "rgba(170,225,255,0.50)"); // sky reflection
    polygon(ctx, [
      [x1 + (b - 0.05) * w1, y1], [x1 + b * w1, y1], [x2 + b * w2, y2], [x2 + (b - 0.05) * w2, y2],
    ], ice ? "rgba(120,180,230,0.65)" : "rgba(18,70,160,0.55)"); // deep edge
    if (y1 - y2 > 5) {
      ctx.strokeStyle = ice ? "rgba(255,255,255,0.85)" : "rgba(220,245,255,0.8)";
      ctx.lineWidth = Math.max(1, (y1 - y2) * 0.07);
      const cxp = x1 + puddle.x * w1, cyp = (y1 + y2) / 2;
      ctx.beginPath();
      ctx.ellipse(cxp, cyp, Math.max(2, puddle.w * w1 * 0.30), Math.max(1, (y1 - y2) * 0.30), 0, 0, Math.PI * 2);
      ctx.stroke();
      if (ice) { // cracks across the frozen sheet
        ctx.strokeStyle = "rgba(90,150,210,0.7)"; ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x1 + a * w1, y1); ctx.lineTo(cxp, cyp); ctx.lineTo(x1 + b * w1, y2);
        ctx.moveTo(cxp, cyp); ctx.lineTo(x1 + (b - 0.1) * w1, y1);
        ctx.stroke();
      }
    }
  }
  // Snowdrift patch: mounded deep snow piled on one road edge — bright
  // crest, blue-violet shaded flank, sparkle. Riding it slides that side.
  if (snowPatch) {
    const a = snowPatch.x - snowPatch.w / 2, b = snowPatch.x + snowPatch.w / 2;
    polygon(ctx, [
      [x1 + a * w1, y1], [x1 + b * w1, y1], [x2 + b * w2, y2], [x2 + a * w2, y2],
    ], "rgba(238,247,255,0.96)");
    const crest = snowPatch.x + snowPatch.side * 0.10;
    polygon(ctx, [
      [x1 + (crest - 0.13) * w1, y1], [x1 + (crest + 0.13) * w1, y1],
      [x2 + (crest + 0.13) * w2, y2], [x2 + (crest - 0.13) * w2, y2],
    ], "rgba(255,255,255,0.95)"); // sunlit crest
    const flank = snowPatch.side > 0 ? [crest + 0.13, b] : [a, crest - 0.13];
    polygon(ctx, [
      [x1 + flank[0] * w1, y1], [x1 + flank[1] * w1, y1],
      [x2 + flank[1] * w2, y2], [x2 + flank[0] * w2, y2],
    ], "rgba(150,190,240,0.75)"); // shaded flank
    if (y1 - y2 > 5) {
      for (let i = 0; i < 6; i++) {
        const fx = x1 + (a + ((i * 37 + Math.round(y1)) % 10) / 10 * snowPatch.w) * w1;
        ctx.fillStyle = i % 2 ? "rgba(255,255,255,0.95)" : "rgba(170,215,255,0.8)";
        const sp = Math.max(1, w1 * 0.007);
        ctx.fillRect(fx, y2 + ((i * 13) % 9) / 9 * (y1 - y2), sp * 1.6, sp);
      }
    }
  }
  // Wet-look centre sheen + glowing road edges on every surface.
  polygon(ctx, [[x1 - w1 * 0.42, y1], [x1 + w1 * 0.10, y1], [x2 + w2 * 0.10, y2], [x2 - w2 * 0.42, y2]],
    "rgba(255,255,255,0.075)");
  polygon(ctx, [[x1 + w1 * 0.55, y1], [x1 + w1 * 0.92, y1], [x2 + w2 * 0.92, y2], [x2 + w2 * 0.55, y2]],
    "rgba(0,0,0,0.10)");
  for (const edge of [-1, 1]) {
    polygon(ctx, [
      [x1 + edge * w1 - l1 * 0.7, y1], [x1 + edge * w1 + l1 * 0.7, y1],
      [x2 + edge * w2 + l2 * 0.7, y2], [x2 + edge * w2 - l2 * 0.7, y2],
    ], surface === "asphalt" ? "rgba(255,255,255,0.75)" : trackDef.lane);
  }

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
      const sp = Math.max(1, w1 * 0.007);
      for (let i = 0; i < 22; i++) {
        ctx.fillStyle = i % 3 ? "rgba(255,255,255,0.15)" : "rgba(0,0,0,0.22)";
        const fx = x1 + ((((i * 37 + Math.round(y1)) % 23) / 23) - 0.5) * 1.84 * w1;
        ctx.fillRect(fx, y2 + ((i * 13) % 11) / 11 * Math.max(1, y1 - y2), sp * 1.7, sp);
      }
      // Hairline cracks near the camera.
      if (y1 - y2 > 7) {
        ctx.strokeStyle = "rgba(12,16,22,0.35)"; ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x1 - w1 * 0.55, y1);
        ctx.lineTo(x1 - w1 * 0.42, y2 + (y1 - y2) * 0.55);
        ctx.lineTo(x1 - w1 * 0.30, y2);
        ctx.stroke();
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
// 16 alien UFOs with real 3D feel: 10 hull styles x 5 hull colours, 10 pilot
// styles x 5 skin colours. Hulls are extruded (stacked offset copies form a
// coloured side wall), topped with a radial-lit deck, bevel rim, specular
// streak and a COLOURED cast shadow tinted by the hull colour — coloured
// shadows, not grey, are what sell the volume. opts: bounce/tilt/spin/boost/
// shield/name/hover/cloak/ghost/time/star.
export function drawKart(ctx, cx, cy, width, racer, opts = {}) {
  const w = width;
  const h = width * 0.62;
  const bounce = opts.bounce || 0;
  const tilt = opts.tilt || 0;
  const spin = opts.spin || 0;
  const def = racer.def;
  const shape = def.shape || 0;
  const pilotStyle = def.pilot || 0;
  const hoverLift = (opts.hover ? h * 0.30 : h * 0.10) + Math.sin((opts.time || 0) * 6 + racer.number) * h * 0.03;
  ctx.save();
  if (opts.cloak) ctx.globalAlpha = 0.35;
  if (opts.ghost) ctx.globalAlpha = 0.55;
  ctx.translate(cx, cy + bounce - hoverLift);
  ctx.rotate(tilt + spin);
  // Coloured cast shadow: hull-colour ellipse + trim-colour core, offset
  // down-right like a low sun; hover beam tints the road cyan.
  ctx.globalAlpha *= 0.5;
  ctx.fillStyle = shade(def.body, -70);
  ctx.beginPath(); ctx.ellipse(w * 0.07, hoverLift + 3, w * 0.50, h * 0.13, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = def.trim;
  ctx.beginPath(); ctx.ellipse(w * 0.04, hoverLift + 2, w * 0.34, h * 0.09, 0, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = opts.cloak ? 0.35 : opts.ghost ? 0.55 : 1;
  const beam = ctx.createLinearGradient(0, -h * 0.1, 0, hoverLift + h * 0.1);
  beam.addColorStop(0, "rgba(127,231,255,0.55)");
  beam.addColorStop(1, "rgba(127,231,255,0)");
  ctx.fillStyle = beam;
  polygon(ctx, [[-w * 0.20, -h * 0.08], [w * 0.20, -h * 0.08], [w * 0.42, hoverLift], [-w * 0.42, hoverLift]],
    "rgba(127,231,255,0.30)");
  if (opts.boost) {
    const flame = ctx.createLinearGradient(0, -h * 0.2, 0, h * 0.55);
    flame.addColorStop(0, "#ffffff"); flame.addColorStop(0.4, def.trim); flame.addColorStop(1, "rgba(255,60,160,0)");
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-w * 0.16, -h * 0.14);
    ctx.lineTo(w * 0.16, -h * 0.14);
    ctx.lineTo(0, h * (0.42 + (opts.flame || 0) * 0.2));
    ctx.closePath(); ctx.fill();
  }
  if (w > 34) {
    for (let i = 0; i < 9; i++) {
      const t = ((opts.time || 0) * 2.2 + i / 9 + racer.number * 0.13) % 1;
      const px = Math.sin(i * 2.7 + racer.number) * w * (0.10 + t * 0.30);
      const py = -h * 0.05 + t * h * 0.62;
      ctx.globalAlpha = (1 - t) * 0.75;
      glowDot(ctx, px, py, Math.max(1.2, w * 0.020 * (1 - t * 0.5)),
        i % 3 ? def.trim : "#7fe7ff");
    }
    ctx.globalAlpha = opts.cloak ? 0.35 : opts.ghost ? 0.55 : 1;
  }
  // Hull silhouette path for the 10 styles, shifted down by dy (extrusion).
  const hullPath = (dy) => {
    ctx.beginPath();
    if (shape === 1) {            // ring ship
      ctx.ellipse(0, -h * 0.30 + dy, w * 0.52, h * 0.30, 0, 0, Math.PI * 2);
    } else if (shape === 2) {     // triangle dart
      ctx.moveTo(-w * 0.54, -h * 0.06 + dy); ctx.lineTo(0, -h * 0.80 + dy);
      ctx.lineTo(w * 0.54, -h * 0.06 + dy); ctx.lineTo(w * 0.22, -h * 0.30 + dy);
      ctx.lineTo(-w * 0.22, -h * 0.30 + dy); ctx.closePath();
    } else if (shape === 3) {     // cigar cruiser
      ctx.moveTo(-w * 0.33, -h * 0.52 + dy);
      ctx.lineTo(w * 0.33, -h * 0.52 + dy);
      ctx.quadraticCurveTo(w * 0.56, -h * 0.52 + dy, w * 0.56, -h * 0.31 + dy);
      ctx.quadraticCurveTo(w * 0.56, -h * 0.10 + dy, w * 0.33, -h * 0.10 + dy);
      ctx.lineTo(-w * 0.33, -h * 0.10 + dy);
      ctx.quadraticCurveTo(-w * 0.56, -h * 0.10 + dy, -w * 0.56, -h * 0.31 + dy);
      ctx.quadraticCurveTo(-w * 0.56, -h * 0.52 + dy, -w * 0.33, -h * 0.52 + dy);
      ctx.closePath();
    } else if (shape === 4) {     // dome pod: small thick disc
      ctx.ellipse(0, -h * 0.20 + dy, w * 0.44, h * 0.22, 0, 0, Math.PI * 2);
    } else if (shape === 5) {     // crescent wing (sampled arcs)
      for (let i = 0; i <= 24; i++) {
        const a = Math.PI * (i / 24);
        const x = Math.cos(a) * w * 0.54, y = -h * 0.30 + dy + Math.sin(a) * h * 0.32;
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      for (let i = 24; i >= 0; i--) {
        const a = Math.PI * (i / 24);
        ctx.lineTo(Math.cos(a) * w * 0.54, -h * 0.42 + dy + Math.sin(a) * h * 0.30);
      }
      ctx.closePath();
    } else if (shape === 6) {     // crystal shard
      ctx.moveTo(-w * 0.46, -h * 0.10 + dy); ctx.lineTo(-w * 0.20, -h * 0.72 + dy);
      ctx.lineTo(0, -h * 0.94 + dy); ctx.lineTo(w * 0.20, -h * 0.72 + dy);
      ctx.lineTo(w * 0.46, -h * 0.10 + dy); ctx.lineTo(0, -h * 0.28 + dy);
      ctx.closePath();
    } else if (shape === 7) {     // mini mothership: wide stepped hull
      ctx.ellipse(0, -h * 0.24 + dy, w * 0.57, h * 0.28, 0, 0, Math.PI * 2);
    } else if (shape === 8) {     // twin saucer: two stacked discs
      ctx.ellipse(0, -h * 0.16 + dy, w * 0.54, h * 0.24, 0, 0, Math.PI * 2);
    } else if (shape === 9) {     // winged saucer: disc + swept wings
      ctx.moveTo(-w * 0.66, -h * 0.02 + dy); ctx.lineTo(-w * 0.30, -h * 0.40 + dy);
      ctx.lineTo(w * 0.30, -h * 0.40 + dy); ctx.lineTo(w * 0.66, -h * 0.02 + dy);
      ctx.lineTo(w * 0.34, -h * 0.16 + dy); ctx.lineTo(-w * 0.34, -h * 0.16 + dy);
      ctx.closePath();
    } else {                      // 0 classic saucer
      ctx.ellipse(0, -h * 0.28 + dy, w * 0.52, h * 0.32, 0, 0, Math.PI * 2);
    }
  };
  // 3D extrusion: coloured side wall (deep hull shade -> trim) under the deck.
  const thick = h * 0.16;
  for (let i = 4; i >= 1; i--) {
    ctx.fillStyle = i % 2 ? shade(def.body, -88) : shade(def.trim, -18);
    hullPath(thick * i / 4);
    ctx.fill();
  }
  // Lit top deck: radial light from upper-left.
  const deck = ctx.createRadialGradient(-w * 0.18, -h * 0.62, w * 0.08, 0, -h * 0.28, w * 0.62);
  deck.addColorStop(0, shade(def.body, 78));
  deck.addColorStop(0.45, def.body);
  deck.addColorStop(1, shade(def.body, -46));
  ctx.fillStyle = deck;
  hullPath(0);
  ctx.fill();
  // Bevel rim light along the top edge + dark underside crescent.
  ctx.strokeStyle = "rgba(255,255,255,0.65)";
  ctx.lineWidth = Math.max(1.2, w * 0.016);
  hullPath(-h * 0.012);
  ctx.stroke();
  ctx.fillStyle = "rgba(8,14,26,0.38)";
  ctx.beginPath(); ctx.ellipse(0, -h * 0.10, w * 0.42, h * 0.15, 0, 0, Math.PI); ctx.fill();
  // Style-specific 3D details.
  if (shape === 1) {              // ring hole with inner wall shading
    ctx.fillStyle = shade(def.body, -96);
    ctx.beginPath(); ctx.ellipse(0, -h * 0.26, w * 0.30, h * 0.17, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(6,12,24,0.85)";
    ctx.beginPath(); ctx.ellipse(0, -h * 0.32, w * 0.30, h * 0.17, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = def.trim; ctx.lineWidth = Math.max(1.4, w * 0.02);
    ctx.beginPath(); ctx.ellipse(0, -h * 0.32, w * 0.30, h * 0.17, 0, Math.PI * 0.1, Math.PI * 0.9); ctx.stroke();
  } else if (shape === 4) {       // dome pod collar ring
    ctx.strokeStyle = def.trim; ctx.lineWidth = Math.max(2, w * 0.03);
    ctx.beginPath(); ctx.ellipse(0, -h * 0.24, w * 0.34, h * 0.17, 0, 0, Math.PI * 2); ctx.stroke();
  } else if (shape === 6) {       // crystal facets
    ctx.strokeStyle = "rgba(255,255,255,0.7)"; ctx.lineWidth = Math.max(1.2, w * 0.016);
    for (const fx of [-0.20, 0, 0.20]) {
      ctx.beginPath(); ctx.moveTo(fx * w, -h * (fx === 0 ? 0.94 : 0.72));
      ctx.lineTo(0, -h * 0.28); ctx.stroke();
    }
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    polygon(ctx, [[-w * 0.20, -h * 0.72], [0, -h * 0.94], [0, -h * 0.28]], "rgba(255,255,255,0.35)");
  } else if (shape === 7) {       // mothership upper tier + hangar lights
    const tier = ctx.createLinearGradient(0, -h * 0.68, 0, -h * 0.30);
    tier.addColorStop(0, shade(def.body, 60)); tier.addColorStop(1, shade(def.body, -30));
    ctx.fillStyle = tier;
    ctx.beginPath(); ctx.ellipse(0, -h * 0.40, w * 0.38, h * 0.26, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = shade(def.body, -70);
    ctx.beginPath(); ctx.ellipse(0, -h * 0.40 + thick * 0.5, w * 0.38, h * 0.10, 0, 0, Math.PI); ctx.fill();
    for (let i = 0; i < 5; i++) glowDot(ctx, -w * 0.24 + i * w * 0.12, -h * 0.16, Math.max(1.6, w * 0.024), "#ffe9a6");
  } else if (shape === 8) {       // twin saucer upper disc, extruded too
    ctx.fillStyle = shade(def.body, -80);
    ctx.beginPath(); ctx.ellipse(0, -h * 0.40 + thick * 0.7, w * 0.38, h * 0.19, 0, 0, Math.PI * 2); ctx.fill();
    const up = ctx.createRadialGradient(-w * 0.12, -h * 0.58, w * 0.06, 0, -h * 0.40, w * 0.44);
    up.addColorStop(0, shade(def.body, 84)); up.addColorStop(1, shade(def.body, -36));
    ctx.fillStyle = up;
    ctx.beginPath(); ctx.ellipse(0, -h * 0.40, w * 0.38, h * 0.19, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = def.trim; ctx.lineWidth = Math.max(1.6, w * 0.022);
    ctx.beginPath(); ctx.ellipse(0, -h * 0.40, w * 0.38, h * 0.19, 0, Math.PI * 0.12, Math.PI * 0.88); ctx.stroke();
  } else if (shape === 9) {       // winged: centre disc over the wings
    const disc = ctx.createRadialGradient(-w * 0.14, -h * 0.56, w * 0.06, 0, -h * 0.28, w * 0.5);
    disc.addColorStop(0, shade(def.body, 84)); disc.addColorStop(1, shade(def.body, -40));
    ctx.fillStyle = disc;
    ctx.beginPath(); ctx.ellipse(0, -h * 0.28, w * 0.40, h * 0.26, 0, 0, Math.PI * 2); ctx.fill();
    for (const side of [-1, 1]) glowDot(ctx, side * w * 0.62, -h * 0.06, Math.max(1.8, w * 0.03), side < 0 ? "#ff4d5e" : "#7dff9a");
  } else if (shape === 2 || shape === 3 || shape === 5) {
    // Spine ridge catching the light.
    ctx.strokeStyle = "rgba(255,255,255,0.55)"; ctx.lineWidth = Math.max(1.4, w * 0.02);
    ctx.beginPath();
    if (shape === 2) { ctx.moveTo(0, -h * 0.80); ctx.lineTo(0, -h * 0.30); }
    else { ctx.moveTo(-w * 0.40, -h * 0.40); ctx.quadraticCurveTo(0, -h * 0.52, w * 0.40, -h * 0.40); }
    ctx.stroke();
  }
  // Trim band, panel arcs, side pods with their own coloured shade.
  ctx.strokeStyle = def.trim;
  ctx.lineWidth = Math.max(1.6, w * 0.022);
  ctx.beginPath(); ctx.ellipse(0, -h * 0.28, w * 0.50, h * 0.30, 0, Math.PI * 0.12, Math.PI * 0.88); ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.45)";
  ctx.lineWidth = Math.max(1, w * 0.012);
  for (const rr of [0.36, 0.24]) {
    ctx.beginPath(); ctx.ellipse(0, -h * 0.30, w * rr, h * rr * 0.58, 0, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
  }
  for (const side of [-1, 1]) {
    ctx.fillStyle = shade(def.body, -72);
    ctx.beginPath(); ctx.ellipse(side * w * 0.50, -h * 0.24 + thick * 0.55, w * 0.10, h * 0.15, side * 0.35, 0, Math.PI * 2); ctx.fill();
    const podG = ctx.createLinearGradient(side * w * 0.52, -h * 0.4, side * w * 0.52, -h * 0.05);
    podG.addColorStop(0, shade(def.body, 44));
    podG.addColorStop(1, shade(def.body, -54));
    ctx.fillStyle = podG;
    ctx.beginPath(); ctx.ellipse(side * w * 0.50, -h * 0.24, w * 0.10, h * 0.15, side * 0.35, 0, Math.PI * 2); ctx.fill();
    glowDot(ctx, side * w * 0.54, -h * 0.20, Math.max(1.6, w * 0.026), def.trim);
  }
  // Specular streak on the deck.
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.beginPath(); ctx.ellipse(-w * 0.18, -h * 0.46, w * 0.20, h * 0.075, -0.28, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * (0.08 + i * 0.105);
    const lx = Math.cos(a) * w * 0.50, ly = -h * 0.28 + Math.sin(a) * h * 0.30;
    const on = Math.floor((opts.time || 0) * 6 + i + racer.number) % 2 === 0;
    glowDot(ctx, lx, ly, Math.max(1.6, w * 0.028), on ? "#ffd23f" : def.trim);
  }
  ctx.fillStyle = "#ffffff";
  ctx.beginPath(); ctx.arc(w * 0.30, -h * 0.30, w * 0.095, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = shade(def.body, -60); ctx.lineWidth = Math.max(1.2, w * 0.014); ctx.stroke();
  text(ctx, String(racer.number), w * 0.30, -h * 0.30, Math.max(8, w * 0.13), "#173f5f", "center");
  // ---- Alien pilot: 10 styles x 5 skin colours, shaded 3D head. ----
  const headY = -h * 0.86;
  const headR = w * 0.17 * [1, 1.02, 1.08, 0.94, 1, 0.96, 1, 1.04, 1, 1][pilotStyle];
  const headH = headR * [1.18, 1.30, 1.05, 1.10, 1.22, 1.26, 1.14, 1.08, 1.20, 1.16][pilotStyle];
  // Coloured pilot shadow cast onto the deck.
  ctx.globalAlpha *= 0.45;
  ctx.fillStyle = shade(def.skin, -80);
  ctx.beginPath(); ctx.ellipse(headR * 0.55, -h * 0.34, headR * 1.05, headR * 0.34, 0, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = opts.cloak ? 0.35 : opts.ghost ? 0.55 : 1;
  ctx.lineCap = "round";
  // Headgear / appendages behind the head.
  if (pilotStyle === 0) {         // twin antennae
    ctx.strokeStyle = def.skin; ctx.lineWidth = Math.max(1.6, w * 0.022);
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(side * headR * 0.4, headY - headH * 0.8);
      ctx.quadraticCurveTo(side * headR * 0.9, headY - headH * 1.3, side * headR * 1.05, headY - headH * 1.55); ctx.stroke();
      glowDot(ctx, side * headR * 1.05, headY - headH * 1.58, Math.max(2, w * 0.035), def.trim);
    }
  } else if (pilotStyle === 2) {  // cyclops single stalk
    ctx.strokeStyle = def.skin; ctx.lineWidth = Math.max(1.8, w * 0.026);
    ctx.beginPath(); ctx.moveTo(0, headY - headH * 0.9);
    ctx.quadraticCurveTo(headR * 0.3, headY - headH * 1.45, headR * 0.1, headY - headH * 1.7); ctx.stroke();
    glowDot(ctx, headR * 0.1, headY - headH * 1.74, Math.max(2.2, w * 0.04), "#ffd23f");
  } else if (pilotStyle === 3) {  // horned imp: curved horns + pointy ears
    for (const side of [-1, 1]) {
      ctx.fillStyle = shade(def.trim, 20);
      polygon(ctx, [[side * headR * 0.55, headY - headH * 0.72], [side * headR * 1.25, headY - headH * 1.35],
        [side * headR * 0.95, headY - headH * 0.55]], shade(def.trim, 20));
      ctx.fillStyle = def.skin;
      polygon(ctx, [[side * headR * 0.9, headY - headH * 0.1], [side * headR * 1.55, headY - headH * 0.42],
        [side * headR * 0.95, headY + headH * 0.28]], def.skin);
    }
  } else if (pilotStyle === 4) {  // mohawk fin
    ctx.fillStyle = def.trim;
    polygon(ctx, [[-headR * 0.16, headY - headH * 0.72], [0, headY - headH * 1.85],
      [headR * 0.30, headY - headH * 0.95], [headR * 0.16, headY - headH * 0.66]], def.trim);
    ctx.fillStyle = "rgba(255,255,255,0.4)";
    polygon(ctx, [[-headR * 0.16, headY - headH * 0.72], [0, headY - headH * 1.85],
      [headR * 0.05, headY - headH * 0.8]], "rgba(255,255,255,0.4)");
  } else if (pilotStyle === 5) {  // long ears
    for (const side of [-1, 1]) {
      const earG = ctx.createLinearGradient(side * headR, headY, side * headR * 2.1, headY - headH);
      earG.addColorStop(0, def.skin); earG.addColorStop(1, shade(def.skin, -46));
      ctx.fillStyle = earG;
      ctx.beginPath(); ctx.ellipse(side * headR * 1.45, headY - headH * 0.45, headR * 0.85, headR * 0.30, side * -0.7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(255,140,190,0.65)";
      ctx.beginPath(); ctx.ellipse(side * headR * 1.42, headY - headH * 0.45, headR * 0.52, headR * 0.16, side * -0.7, 0, Math.PI * 2); ctx.fill();
    }
  } else if (pilotStyle === 6) {  // crown spikes
    for (let i = -2; i <= 2; i++) {
      ctx.fillStyle = i % 2 ? "#ffd23f" : def.trim;
      polygon(ctx, [[i * headR * 0.42 - headR * 0.17, headY - headH * 0.82],
        [i * headR * 0.42, headY - headH * (1.5 - Math.abs(i) * 0.16)],
        [i * headR * 0.42 + headR * 0.17, headY - headH * 0.82]], i % 2 ? "#ffd23f" : def.trim);
    }
  } else if (pilotStyle === 8) {  // tentacle hair
    ctx.strokeStyle = shade(def.skin, -26); ctx.lineWidth = Math.max(2.2, w * 0.034);
    for (let i = -2; i <= 2; i++) {
      const sway = Math.sin((opts.time || 0) * 5 + i * 1.6 + racer.number) * headR * 0.22;
      ctx.beginPath(); ctx.moveTo(i * headR * 0.38, headY - headH * 0.82);
      ctx.quadraticCurveTo(i * headR * 0.62 + sway, headY - headH * 1.45,
        i * headR * 0.85 + sway * 1.6, headY - headH * 1.28 + Math.abs(i) * headH * 0.12);
      ctx.stroke();
      glowDot(ctx, i * headR * 0.85 + sway * 1.6, headY - headH * 1.28 + Math.abs(i) * headH * 0.12,
        Math.max(1.6, w * 0.026), def.trim);
    }
  } else if (pilotStyle === 1) {  // sage brow ridge + side fins
    for (const side of [-1, 1]) {
      ctx.fillStyle = shade(def.skin, -34);
      polygon(ctx, [[side * headR * 0.85, headY - headH * 0.35], [side * headR * 1.5, headY - headH * 0.05],
        [side * headR * 0.9, headY + headH * 0.3]], shade(def.skin, -34));
    }
  }
  // Head sphere: radial light, coloured terminator shadow on the right.
  const headG = ctx.createRadialGradient(-headR * 0.45, headY - headH * 0.55, headR * 0.18, 0, headY, headR * 1.55);
  headG.addColorStop(0, shade(def.skin, 58));
  headG.addColorStop(0.55, def.skin);
  headG.addColorStop(1, shade(def.skin, -58));
  ctx.fillStyle = headG;
  ctx.beginPath(); ctx.ellipse(0, headY, headR, headH, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  ctx.beginPath(); ctx.ellipse(-headR * 0.42, headY - headH * 0.52, headR * 0.34, headH * 0.2, -0.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(255,120,170,0.55)";
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.ellipse(side * headR * 0.62, headY + headH * 0.42, headR * 0.24, headR * 0.15, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = def.trim;
  ctx.beginPath(); ctx.ellipse(0, headY + headH * 1.02, headR * 0.78, headR * 0.34, 0, 0, Math.PI); ctx.fill();
  // Eyes per pilot style.
  const eye = (ex, ey, erx, ery, tiltA) => {
    ctx.fillStyle = "#101826";
    ctx.beginPath(); ctx.ellipse(ex, ey, erx, ery, tiltA, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(ex - erx * 0.3, ey - ery * 0.4, Math.max(1, erx * 0.3), 0, Math.PI * 2); ctx.fill();
  };
  if (pilotStyle === 9) {         // visor ace: wrap visor + headset mic
    const visor = ctx.createLinearGradient(-headR, headY - headH * 0.4, headR, headY + headH * 0.25);
    visor.addColorStop(0, "#7fe7ff"); visor.addColorStop(0.5, "#173f8a"); visor.addColorStop(1, "#ff3fa4");
    ctx.fillStyle = visor;
    ctx.beginPath(); ctx.ellipse(0, headY - headH * 0.08, headR * 0.92, headH * 0.34, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.beginPath(); ctx.ellipse(-headR * 0.4, headY - headH * 0.24, headR * 0.36, headH * 0.1, -0.35, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = def.trim; ctx.lineWidth = Math.max(1.8, w * 0.026);
    ctx.beginPath(); ctx.arc(0, headY - headH * 0.1, headR * 1.06, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(headR * 1.02, headY + headH * 0.15);
    ctx.quadraticCurveTo(headR * 0.95, headY + headH * 0.62, headR * 0.42, headY + headH * 0.66); ctx.stroke();
    glowDot(ctx, headR * 0.4, headY + headH * 0.66, Math.max(1.8, w * 0.03), "#ffd23f");
  } else if (pilotStyle === 2) {  // cyclops
    eye(0, headY - headH * 0.12, headR * 0.46, headH * 0.42, 0);
  } else if (pilotStyle === 1) {  // tri-eye sage
    eye(-headR * 0.44, headY + headH * 0.02, headR * 0.27, headH * 0.3, -0.3);
    eye(headR * 0.44, headY + headH * 0.02, headR * 0.27, headH * 0.3, 0.3);
    eye(0, headY - headH * 0.52, headR * 0.24, headH * 0.27, 0);
    ctx.strokeStyle = shade(def.skin, -60); ctx.lineWidth = Math.max(1.6, w * 0.024);
    ctx.beginPath(); ctx.moveTo(-headR * 0.7, headY - headH * 0.34);
    ctx.quadraticCurveTo(0, headY - headH * 0.52, headR * 0.7, headY - headH * 0.34); ctx.stroke();
  } else if (pilotStyle === 7) {  // quad eyes
    for (const [ex, ey] of [[-0.46, -0.34], [0.46, -0.34], [-0.4, 0.18], [0.4, 0.18]]) {
      eye(ex * headR, headY + ey * headH, headR * 0.24, headH * 0.26, ex * 0.5);
    }
  } else {
    eye(-headR * 0.42, headY - headH * 0.08, headR * 0.30, headH * 0.38, -0.35);
    eye(headR * 0.42, headY - headH * 0.08, headR * 0.30, headH * 0.38, 0.35);
  }
  // Mouth: imp grin with fangs, others a smile.
  if (pilotStyle === 3) {
    ctx.fillStyle = "#40101e";
    ctx.beginPath(); ctx.ellipse(0, headY + headH * 0.52, headR * 0.42, headH * 0.2, 0, 0, Math.PI); ctx.fill();
    ctx.fillStyle = "#ffffff";
    for (const side of [-1, 1]) {
      polygon(ctx, [[side * headR * 0.3, headY + headH * 0.52], [side * headR * 0.18, headY + headH * 0.52],
        [side * headR * 0.24, headY + headH * 0.72]], "#ffffff");
    }
  } else if (pilotStyle !== 9) {
    ctx.strokeStyle = "rgba(16,24,38,0.7)"; ctx.lineWidth = Math.max(1.2, w * 0.016);
    ctx.beginPath(); ctx.arc(0, headY + headH * 0.42, headR * 0.34, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  }
  // Glass dome over the pilot (taller for the dome pod).
  const domeTop = shape === 4 ? -h * 1.28 : -h * 0.96;
  const dome = ctx.createLinearGradient(0, headY - headH * 1.9, 0, -h * 0.3);
  dome.addColorStop(0, "rgba(191,233,255,0.55)");
  dome.addColorStop(1, "rgba(127,231,255,0.10)");
  ctx.fillStyle = dome;
  ctx.beginPath(); ctx.ellipse(0, -h * 0.34, w * (shape === 4 ? 0.34 : 0.30), -h * 0.34 - domeTop, 0, Math.PI, 0); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.75)"; ctx.lineWidth = Math.max(1.4, w * 0.018); ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.65)";
  ctx.beginPath(); ctx.ellipse(-w * 0.13, domeTop + h * 0.18, w * 0.07, h * 0.16, -0.5, 0, Math.PI * 2); ctx.fill();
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
    const labelW = Math.max(54, def.name.length * 9 + 18);
    panel(ctx, cx - labelW / 2, cy - h * 1.72 - hoverLift, labelW, 22, "rgba(8,24,38,0.66)");
    text(ctx, def.name, cx, cy - h * 1.72 - hoverLift + 11, 13, "#ffffff", "center");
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
  // Coloured cast shadow stretched down-right (teal-violet, never grey):
  // every roadside prop sits IN the scene instead of floating on it.
  ctx.globalAlpha = 0.38;
  ctx.fillStyle = "#1d3a6e";
  ctx.beginPath(); ctx.ellipse(s * 0.30, s * 0.045, s * 0.52, s * 0.10, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#0f5c4d";
  ctx.beginPath(); ctx.ellipse(s * 0.16, s * 0.03, s * 0.34, s * 0.07, 0, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
  if (kind === "pine") {
    ctx.fillStyle = "rgba(29,58,110,0.35)";  // coloured shadow
    ctx.beginPath(); ctx.ellipse(0, s * 0.03, s * 0.44, s * 0.09, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#5a3d24";
    ctx.fillRect(-s * 0.06, -s * 0.34, s * 0.12, s * 0.34);
    for (let tier = 0; tier < 4; tier++) {
      const tw = s * (0.62 - tier * 0.13), ty = -s * (0.28 + tier * 0.30);
      const tg = ctx.createLinearGradient(-tw, ty, tw, ty - s * 0.42);
      tg.addColorStop(0, "#0f4d33"); tg.addColorStop(0.55, "#1c7a4d"); tg.addColorStop(1, "#35a866");
      polygon(ctx, [[-tw, ty], [0, ty - s * 0.46], [tw, ty], [tw * 0.45, ty - s * 0.10], [-tw * 0.45, ty - s * 0.10]], "#1c7a4d");
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.moveTo(-tw, ty); ctx.lineTo(0, ty - s * 0.46); ctx.lineTo(tw, ty);
      ctx.lineTo(tw * 0.45, ty - s * 0.10); ctx.lineTo(-tw * 0.45, ty - s * 0.10);
      ctx.closePath(); ctx.fill();
    }
    glowDot(ctx, 0, -s * 1.52, Math.max(1.6, s * 0.045), "#ffd23f");
  } else if (kind === "palm") {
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
    ctx.fillStyle = "rgba(29,58,110,0.35)";  // coloured shadow
    ctx.beginPath(); ctx.ellipse(0, s * 0.03, s * 0.42, s * 0.09, 0, 0, Math.PI * 2); ctx.fill();
    const signG = ctx.createLinearGradient(0, -s * 1.28, 0, -s * 0.90);
    if (kind === "sign") { signG.addColorStop(0, "#2a63c9"); signG.addColorStop(1, "#122f66"); }
    else { signG.addColorStop(0, "#ff8aa0"); signG.addColorStop(1, "#d92b4a"); }
    ctx.fillStyle = signG;
    roundRect(ctx, -s * 0.48, -s * 1.28, s * 0.96, s * 0.38, s * 0.08); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = Math.max(1.2, s * 0.03); ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.28)";
    roundRect(ctx, -s * 0.44, -s * 1.25, s * 0.88, s * 0.13, s * 0.06); ctx.fill();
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
    // Pink coloured cast shadow + sphere shading with terminator.
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = "#a4136e";
    ctx.beginPath(); ctx.ellipse(size * 0.10, size * 0.05, size * 0.34, size * 0.10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    const g = ctx.createRadialGradient(-size * 0.12, -size * 0.42, 1, 0, -size * 0.25, size * 0.36);
    g.addColorStop(0, "#ffffff"); g.addColorStop(0.45, "#ffd9ec");
    g.addColorStop(0.8, "#ff8ae2"); g.addColorStop(1, "#c93a92");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, -size * 0.25, size * 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.beginPath(); ctx.arc(-size * 0.11, -size * 0.38, size * 0.07, 0, Math.PI * 2); ctx.fill();
  } else {
    // Glow halo + ground shadow so item boxes read at a glance, even far away.
    const halo = ctx.createRadialGradient(0, -size * 0.52, size * 0.1, 0, -size * 0.52, size * 0.95);
    halo.addColorStop(0, "rgba(127,231,255,0.55)");
    halo.addColorStop(1, "rgba(127,231,255,0)");
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(0, -size * 0.52, size * 0.95, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = "#3b1d8f";   // violet coloured cast shadow
    ctx.beginPath(); ctx.ellipse(size * 0.10, size * 0.06, size * 0.54, size * 0.13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#0e4d7a";
    ctx.beginPath(); ctx.ellipse(size * 0.05, size * 0.04, size * 0.38, size * 0.09, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.rotate(Math.sin(time * 2.4 + cx * 0.02) * 0.16);
    // 3D cube: extruded side wall (deep violet) + top face (pale cyan).
    const ex = size * 0.14, ey = -size * 0.14;
    polygon(ctx, [[-size * 0.42, -size * 0.95], [-size * 0.42 + ex, -size * 0.95 + ey],
      [size * 0.42 + ex, -size * 0.95 + ey], [size * 0.42, -size * 0.95]], "#bdf3ff");
    polygon(ctx, [[size * 0.42, -size * 0.95], [size * 0.42 + ex, -size * 0.95 + ey],
      [size * 0.42 + ex, -size * 0.11 + ey], [size * 0.42, -size * 0.11]], "#4b2a9e");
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
      seg.p2.screen.x, seg.p2.screen.y, seg.p2.screen.w, seg.color,
      state.weather === "sunny" ? null : seg.puddle, state.weather,
      state.weather === "snow" ? seg.snowPatch : null);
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
      if (size < 3 || size > 305 || sx < -size * 3 || sx > W + size * 3) continue;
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
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = "#0e4d7a";   // cyan-blue coloured cast shadow
        ctx.beginPath(); ctx.ellipse(sx + size * 0.08, seg.p1.screen.y + size * 0.03, size * 0.40, size * 0.10, 0, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
        const core = ctx.createRadialGradient(sx - size * 0.12, seg.p1.screen.y - size * 0.48, 1,
          sx, seg.p1.screen.y - size * 0.35, size * 0.4);
        core.addColorStop(0, "rgba(255,255,255,0.95)");
        core.addColorStop(0.5, "rgba(160,240,255,0.55)");
        core.addColorStop(1, "rgba(38,90,200,0.65)");
        ctx.fillStyle = core;
        ctx.beginPath(); ctx.arc(sx, seg.p1.screen.y - size * 0.35, size * 0.36, 0, Math.PI * 2); ctx.fill();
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
  for (let i = 0; i < 130; i++) {
    const mx = ((i * 173 + state.time * (30 + (i % 5) * 17)) % (W + 40)) - 20;
    const my = (i * 97 + Math.sin(state.time * 2 + i) * 22) % (H * 0.82);
    ctx.globalAlpha = 0.22 + (i % 4) * 0.15;
    glowDot(ctx, mx, my, 1.3 + (i % 3) * 0.8, ["#ffd23f", "#7fe7ff", "#ff8ae2", "#b6ff5e"][i % 4]);
  }
  ctx.globalAlpha = 1;
  drawLasers(ctx, state, player, baseSegment);
  drawMothership(ctx, state, player, baseSegment);
  drawLightningStrike(ctx, state, player);
  drawParticles(ctx, state);
  // The player's kart, anchored low-centre with steering lean and drift smoke.
  const speedRatio = player.speed / MAX_SPEED;
  const playerW = 202;
  const playerX = W / 2 + player.steerVisual * 26;
  const playerYScreen = H - 52 + Math.sin(state.time * 24) * (1 + speedRatio * 2.4);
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
    ctx.font = 'bold 40px "Trebuchet MS", Verdana, sans-serif';
    const bannerW = Math.min(W - 560, Math.max(400, ctx.measureText(state.banner).width + 80));
    panel(ctx, W / 2 - 70 - bannerW / 2, 124, bannerW, state.bannerSub ? 74 : 58, "rgba(8,24,38,0.60)");
    text(ctx, state.banner, W / 2 - 70, state.bannerSub ? 148 : 153, 37, "#ffd23f", "center");
    if (state.bannerSub) text(ctx, state.bannerSub, W / 2 - 70, 180, 19, "#ffffff", "center");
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
    ctx.strokeStyle = "rgba(122,20,86,0.55)"; ctx.lineWidth = 20; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(x1 + 5, y1 + 7); ctx.lineTo(x2 + 5, y2 + 7); ctx.stroke();
    ctx.strokeStyle = "#ff3fa4"; ctx.lineWidth = 14;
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


function racerScreenPos(state, cameraRacer, target) {
  if (target === cameraRacer) return [W / 2, H - 185];
  const dz = target.z - cameraRacer.z;
  const y = clamp(H * 0.64 - dz / 40, H * 0.30, H * 0.72);
  const x = W / 2 + (target.x - cameraRacer.x) * clamp(9500 / Math.max(500, Math.abs(dz)), 70, 330);
  return [x, y];
}

function drawLightningStrike(ctx, state, cameraRacer) {
  const warn = state.strikeWarning;
  if (warn && warn.target) {
    const [x, y] = racerScreenPos(state, cameraRacer, warn.target);
    const pulse = 30 + Math.sin(state.time * 22) * 7;
    ctx.strokeStyle = "rgba(255,210,63,0.95)"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(x, y - 18, pulse, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "rgba(255,93,115,0.9)";
    ctx.beginPath(); ctx.arc(x, y - 18, pulse * 0.62, 0, Math.PI * 2); ctx.stroke();
    text(ctx, "⚡", x, y - 18 - pulse - 16, 30, "#ffd23f", "center");
    if (warn.target.shield) text(ctx, "SHIELD", x, y + pulse + 4, 14, "#7dff9a", "center");
  }
  const strike = state.lightningStrike;
  if (!strike || !strike.target) return;
  const [tx, ty] = racerScreenPos(state, cameraRacer, strike.target);
  const topX = tx + 120;
  const pts = [[topX, -10]];
  for (let i = 1; i < 7; i++) {
    const t = i / 7;
    pts.push([topX + (tx - topX) * t + (i % 2 ? -34 : 26) * (1 - t), ty * t]);
  }
  pts.push([tx, ty - 24]);
  for (const [width, color] of [[17, "rgba(127,180,255,0.45)"], [9, "#bfe3ff"], [4, "#ffffff"]]) {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = "round";
    ctx.beginPath();
    pts.forEach(([x, y], i) => i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y));
    ctx.stroke();
  }
  // Branch forks + impact burst.
  ctx.strokeStyle = "rgba(191,227,255,0.85)"; ctx.lineWidth = 3.4;
  for (const [fx, fy, dx, dy] of [[0.35, 0.35, -74, 54], [0.58, 0.58, 66, 48], [0.78, 0.78, -52, 40]]) {
    const bx = topX + (tx - topX) * fx, by = ty * fy;
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + dx, by + dy); ctx.stroke();
  }
  glowDot(ctx, tx, ty - 24, 17, "#ffd23f");
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + state.time * 7;
    glowDot(ctx, tx + Math.cos(a) * 42, ty - 24 + Math.sin(a) * 26, 3.2, i % 2 ? "#bfe3ff" : "#ffd23f");
  }
  text(ctx, `⚡ ${strike.target.def.name}`, tx, ty - 92, 19, "#ffd23f", "center");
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
  for (let i = 0; i < 9; i++) {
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
  // Speed arc gauge behind the number.
  ctx.strokeStyle = "rgba(255,255,255,0.22)"; ctx.lineWidth = 7; ctx.lineCap = "round";
  ctx.beginPath(); ctx.arc(W - 208, 58, 25, Math.PI * 0.85, Math.PI * 2.15); ctx.stroke();
  ctx.strokeStyle = kmh > 125 ? "#ff5d73" : "#7fe7ff";
  ctx.beginPath(); ctx.arc(W - 208, 58, 25, Math.PI * 0.85,
    Math.PI * (0.85 + 1.3 * clamp(player.speed / MAX_SPEED, 0, 1))); ctx.stroke();
  text(ctx, `${kmh}`, W - 122, 58, 42, "#ffffff", "center");
  text(ctx, "km/h", W - 52, 70, 18, "#9fd8ff", "center");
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
    if (racer === player) {
      ctx.fillStyle = "rgba(255,210,63,0.28)";
      roundRect(ctx, W - 244, y - rowH / 2 + 1, 214, rowH - 2, 7); ctx.fill();
      ctx.fillStyle = "#ffd23f"; ctx.fillRect(W - 244, y - rowH / 2 + 1, 4, rowH - 2);
    } else if (i % 2) {
      ctx.fillStyle = "rgba(255,255,255,0.05)";
      roundRect(ctx, W - 244, y - rowH / 2 + 1, 214, rowH - 2, 7); ctx.fill();
    }
    glowDot(ctx, W - 224, y, 7, racer.def.body);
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
  const cy = 330 - t * 118 + Math.sin(state.time * 3) * 7;
  const w = 104 + t * 248;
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
  // Magenta coloured shadow pooled at the beam base + extruded hull wall.
  ctx.globalAlpha = 0.4;
  ctx.fillStyle = "#7a1456";
  ctx.beginPath(); ctx.ellipse(cx + w * 0.06, beamBottomY + 8, w * 0.34, w * 0.07, 0, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
  for (let i = 3; i >= 1; i--) {
    ctx.fillStyle = i % 2 ? "#8f1f6e" : "#5c2a8f";
    ctx.beginPath(); ctx.ellipse(cx, cy + w * 0.035 * i, w * 0.52, w * 0.17, 0, 0, Math.PI * 2); ctx.fill();
  }
  const shipG = ctx.createLinearGradient(cx, cy - w * 0.18, cx, cy + w * 0.18);
  shipG.addColorStop(0, "#ffc7f1");
  shipG.addColorStop(0.5, "#ff8ae2");
  shipG.addColorStop(1, "#c93a92");
  ctx.fillStyle = shipG;
  ctx.beginPath(); ctx.ellipse(cx, cy, w * 0.52, w * 0.17, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.75)"; ctx.lineWidth = Math.max(1.6, w * 0.008); ctx.stroke();
  ctx.fillStyle = "rgba(90,16,64,0.35)";
  ctx.beginPath(); ctx.ellipse(cx, cy + w * 0.07, w * 0.42, w * 0.10, 0, 0, Math.PI); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.beginPath(); ctx.ellipse(cx - w * 0.20, cy - w * 0.09, w * 0.20, w * 0.045, -0.22, 0, Math.PI * 2); ctx.fill();
  const shipDome = ctx.createLinearGradient(cx, cy - w * 0.30, cx, cy);
  shipDome.addColorStop(0, "rgba(240,252,255,0.97)");
  shipDome.addColorStop(1, "rgba(127,231,255,0.55)");
  ctx.fillStyle = shipDome;
  ctx.beginPath(); ctx.ellipse(cx, cy - w * 0.13, w * 0.24, w * 0.17, 0, Math.PI, 0); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.stroke();
  // Alien captain face in the dome (radial-lit sphere).
  const capG = ctx.createRadialGradient(cx - w * 0.04, cy - w * 0.20, 2, cx, cy - w * 0.14, w * 0.15);
  capG.addColorStop(0, "#d8ffb0"); capG.addColorStop(0.6, "#8dff6a"); capG.addColorStop(1, "#3d9e2e");
  ctx.fillStyle = capG;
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
  if (state.weather === "snow") {
    // Snowfall: three flake layers drifting sideways, pale blue wash,
    // snow settling along the bottom of the frame.
    ctx.fillStyle = "rgba(190,220,250,0.13)";
    ctx.fillRect(0, 0, W, H);
    for (let layer = 0; layer < 3; layer++) {
      const count = 90 - layer * 22, fall = 90 + layer * 85, sway = 26 + layer * 20;
      ctx.fillStyle = `rgba(255,255,255,${0.55 + layer * 0.2})`;
      for (let i = 0; i < count; i++) {
        const fx = ((i * 173 + layer * 61 + Math.sin(state.time * 0.9 + i) * sway + state.time * 24) % (W + 30) + W + 30) % (W + 30) - 15;
        const fy = ((i * 97 + layer * 43 + state.time * fall) % (H + 24)) - 12;
        ctx.beginPath(); ctx.arc(fx, fy, 1.4 + layer * 1.5 + (i % 3) * 0.7, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.fillStyle = "rgba(245,250,255,0.85)";
    ctx.beginPath(); ctx.ellipse(W * 0.18, H + 6, W * 0.30, 26, 0, Math.PI, 0); ctx.fill();
    ctx.beginPath(); ctx.ellipse(W * 0.82, H + 8, W * 0.34, 30, 0, Math.PI, 0); ctx.fill();
    panel(ctx, 18, H - 196, 300, 34, "rgba(16,32,58,0.72)");
    text(ctx, "❄ SNOW · grip -14% · ice + snowdrifts slide!", 30, H - 174, 16, "#e3f2ff");
    if (state.aqua > 0.25) {
      panel(ctx, W / 2 - 170, H - 238, 340, 40, "rgba(20,50,90,0.78)");
      text(ctx, "🧊 ICE PATCH — SLIDING!", W / 2, H - 218, 20, "#bfe9ff", "center");
    }
    return;
  }
  if (state.weather !== "storm") return;
  ctx.fillStyle = "rgba(10,16,44,0.16)";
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
    ctx.fillStyle = `rgba(235,242,255,${Math.min(0.26, state.lightning * 1.4)})`;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(160,200,255,0.85)"; ctx.lineWidth = 11;
    ctx.beginPath();
    let lx = W * 0.72, ly = 0;
    ctx.moveTo(lx, ly);
    for (let i = 0; i < 7; i++) { lx += (i % 2 ? -34 : 26); ly += 52; ctx.lineTo(lx, ly); }
    ctx.stroke();
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 5; ctx.stroke();
  }
  panel(ctx, 18, H - 196, 312, 34, "rgba(8,16,38,0.72)");
  text(ctx, "⛈ STORM · grip -18% · puddles aquaplane!", 30, H - 174, 16, "#bfe3ff");
  if (state.aqua > 0.25) {
    panel(ctx, W / 2 - 190, H - 238, 380, 40, "rgba(10,40,80,0.78)");
    text(ctx, "💦 AQUAPLANING — STEERING GONE!", W / 2, H - 218, 20, "#aee2ff", "center");
  }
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
  // Menu road sheen, lane dashes and glowing edges.
  polygon(ctx, [[W * 0.40, H], [W * 0.52, H], [W * 0.515, H * 0.60], [W * 0.485, H * 0.60]], "rgba(255,255,255,0.10)");
  for (let i = 0; i < 6; i++) {
    const t0 = i / 6, y0 = H - t0 * H * 0.40, y1 = H - (t0 + 0.07) * H * 0.40;
    const hw0 = 14 - t0 * 10;
    polygon(ctx, [[W / 2 - hw0, y0], [W / 2 + hw0, y0], [W / 2 + hw0 * 0.8, y1], [W / 2 - hw0 * 0.8, y1]], def.lane);
  }
  for (let i = 0; i < 90; i++) {
    const gx = (i * 173) % W, gy = H * 0.62 + (i * 61) % (H * 0.36);
    ctx.fillStyle = i % 3 ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.16)";
    ctx.fillRect(gx, gy, 5, 3);
  }
  // Menu kerbs: same raised 3D blocks as the race — cast shadow, dark outer
  // slope, bright top, inner bevel, alternating rumble colours per block.
  for (let i = 0; i < 7; i++) {
    const t0 = i / 7, t1 = (i + 1) / 7;
    const y0 = H - t0 * H * 0.40, y1 = H - t1 * H * 0.40;
    const in0 = 0.20 - t0 * 0.155, in1 = 0.20 - t1 * 0.155;   // half road width / W
    const base = i % 2 ? def.rumbleA : def.rumbleB;
    for (const side of [-1, 1]) {
      const sun = side < 0;
      const strip = (a, b, color) => polygon(ctx, [
        [W * (0.5 + side * (in0 + a)), y0], [W * (0.5 + side * (in0 + b)), y0],
        [W * (0.5 + side * (in1 + b * 0.3)), y1], [W * (0.5 + side * (in1 + a * 0.3)), y1],
      ], color);
      strip(0.052, 0.070, sun ? "rgba(64,32,128,0.30)" : "rgba(38,32,96,0.52)");
      strip(0.034, 0.052, shade(base, sun ? -62 : -108));
      strip(0.007, 0.034, shade(base, sun ? 22 : -6));
      strip(0.000, 0.007, shade(base, sun ? 58 : 30));
    }
  }
  // Title block: name + mechanism hook + number string.
  panel(ctx, W / 2 - 560, 10, 1120, 118, "rgba(8,16,38,0.55)");
  text(ctx, "NEON TIDE UFO", W / 2 + 3, 45, 56, "rgba(255,63,164,0.75)", "center");
  text(ctx, "NEON TIDE UFO", W / 2 - 3, 39, 56, "rgba(127,231,255,0.75)", "center");
  text(ctx, "NEON TIDE UFO", W / 2, 42, 56, "#ffffff", "center");
  text(ctx, "16 pilots · 10 UFO styles ×5 colours · 10 pilots ×5 skins · 50 layouts · 8 items · 4 modes",
    W / 2, 82, 22, "#ffd23f", "center");
  text(ctx, "Drift-charge laser + hover · slipstream · perfect start · cup medals · ghost TT · 2P split",
    W / 2, 108, 18, "#eaf7ff", "center");
  // All 16 alien UFOs in formation, selected pilot front and centre.
  const order = state.racers.map((r, i) => i);
  order.forEach((racerIndex, slot) => {
    const row = Math.floor(slot / 8), col = slot % 8;
    const cx = W / 2 + (col - 3.5) * (122 + row * 24);
    const cy = 202 + row * 62;
    drawKart(ctx, cx, cy, 86 + row * 20, state.racers[racerIndex],
      { time: state.time, boost: slot % 5 === 0 });
  });
  // Selected pilot card + arrows.
  state.uiRects = [];
  const pilot = state.racers[0].def;
  panel(ctx, W / 2 - 330, 312, 660, 62, "rgba(8,16,38,0.78)");
  text(ctx, `◀  ${pilot.name} · ${pilot.ability} · SPD${pilot.stats[0]} ACC${pilot.stats[1]} HND${pilot.stats[2]} WGT${pilot.stats[3]}  ▶`,
    W / 2, 328, 20, "#ffd23f", "center");
  text(ctx, `${pilot.ufoStyle} · ${pilot.hullColor} hull · ${pilot.pilotStyle} · ${pilot.skinColor}`,
    W / 2, 342, 12, "#9fd8ff", "center");
  text(ctx, "[ ] alien · G/C/T/V mode · E weather · arrows layout", W / 2, 354, 11, "#cfe8ff", "center");
  const season = state.season || {};
  text(ctx, `SEASON ${season.points || 0} pts · ${season.wins || 0} wins · ${season.podiums || 0} podiums · ${season.unlocked || 25}/50 unlocked · ${state.weather === "storm" ? "⛈ THUNDERSTORM" : state.weather === "snow" ? "❄ SNOW" : "☀ SUNNY"} · AI learns you`,
    W / 2, 366, 11, "#ffd23f", "center");
  state.uiRects.push({ id: "racer-prev", x: W / 2 - 330, y: 318, w: 70, h: 52 });
  state.uiRects.push({ id: "racer-next", x: W / 2 + 260, y: 318, w: 70, h: 52 });
  // 50 layout cards: 25 scenes, forward + reverse, 10 x 5 mini grid.
  TRACKS.forEach((track, i) => {
    const x = 30 + (i % 10) * 124, y = 378 + Math.floor(i / 10) * 40, w = 118, h = 36;
    const selected = i === state.selectedTrack;
    panel(ctx, x, y, w, h, selected ? "rgba(255,210,63,0.97)" : "rgba(8,16,38,0.82)");
    const ink = selected ? "#173f5f" : "#ffffff";
    let short = track.name.replace(" Reverse", " R").replace(" Circuit", "").replace(" Loop", "")
      .replace("White House", "White Hse").replace("Eiffel Tower GP", "Eiffel GP")
      .replace("Coral Tide Coast", "Tide Coast").replace("Mothership Deck", "Mothership")
      .replace("Great Wall Ridge", "Great Wall").replace("Liberty Harbor", "Liberty")
      .replace("Aurora Icefield", "Aurora").replace("Shibuya Neon GP", "Shibuya GP")
      .replace("Sydney Opera Bay", "Sydney Bay").replace("Rome Colosseum", "Rome")
      .replace("London Clocktower", "London").replace("Table Mountain", "Table Mt")
      .replace("Iceland Volcano", "Iceland").replace("Amazon Canopy", "Amazon")
      .replace("Orbital Station", "Orbital").replace("Grand Canyon", "Grand Cyn")
      .replace("Mars Canyon Run", "Mars Canyon").replace("Nebula Ringway", "Nebula")
      .replace("Pyramid Sands", "Pyramids").replace("Mt. Fuji Sakura", "Mt. Fuji");
    if (short.length > 15) short = short.slice(0, 14) + "…";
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
  // Weather button: click (or E) cycles sunny -> thunderstorm -> snow.
  panel(ctx, 450, 646, 222, 44, state.weather === "snow" ? "rgba(120,190,240,0.95)"
    : state.weather === "storm" ? "rgba(70,90,180,0.95)" : "rgba(8,16,38,0.82)");
  text(ctx, state.weather === "snow" ? "❄ SNOW (E)" : state.weather === "storm" ? "⛈ STORM (E)" : "☀ SUNNY (E)",
    561, 668, 17, "#ffffff", "center");
  state.uiRects.push({ id: "weather", x: 450, y: 646, w: 222, h: 44 });
  const sx = 692, sy = 586, sw = 558, sh = 104;
  const pulse = 0.92 + Math.sin(state.time * 5) * 0.08;
  roundRect(ctx, sx, sy, sw, sh, 16);
  ctx.fillStyle = `rgba(230,59,78,${pulse})`;
  ctx.fill();
  ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 3; ctx.stroke();
  const startG = ctx.createLinearGradient(sx, sy, sx, sy + sh);
  startG.addColorStop(0, "rgba(255,120,140,0.95)");
  startG.addColorStop(1, "rgba(190,24,52,0.95)");
  roundRect(ctx, sx + 3, sy + 3, sw - 6, sh - 6, 14);
  ctx.fillStyle = startG; ctx.fill();
  text(ctx, `▶  START — ${def.name}`, sx + sw / 2, sy + 38, 26, "#ffffff", "center");
  text(ctx, "Shift drift · F laser · G hover · Space item",
    sx + sw / 2, sy + 74, 16, "#ffe3e8", "center");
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
    const blockG = ctx.createLinearGradient(cx - 96, baseY - blockH, cx + 96, baseY);
    blockG.addColorStop(0, ["#ffe98a", "#f2f6fb", "#f4c08a"][place]);
    blockG.addColorStop(0.55, ["#ffd23f", "#cfd8e3", "#e09a5a"][place]);
    blockG.addColorStop(1, ["#c99612", "#8a97a5", "#9c5f2e"][place]);
    // Coloured cast shadow + 3D top/side faces on the podium block.
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = ["#8a5c00", "#33546e", "#6e3410"][place];
    ctx.beginPath(); ctx.ellipse(cx + 14, baseY + 10, 118, 16, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    polygon(ctx, [[cx + 96, baseY - blockH], [cx + 112, baseY - blockH - 14],
      [cx + 112, baseY - 14], [cx + 96, baseY]], ["#a87a10", "#77879a", "#8a5226"][place]);
    ctx.fillStyle = blockG;
    roundRect(ctx, cx - 96, baseY - blockH, 192, blockH, 10); ctx.fill();
    polygon(ctx, [[cx - 96, baseY - blockH], [cx - 80, baseY - blockH - 14],
      [cx + 112, baseY - blockH - 14], [cx + 96, baseY - blockH]],
      ["#fff3b0", "#ffffff", "#ffd9ae"][place]);
    ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    ctx.fillRect(cx - 96, baseY - blockH, 192, 12);
    glowDot(ctx, cx, baseY - blockH + 34, 17, ["#ffd23f", "#e8ecf2", "#e09a5a"][place]);
    text(ctx, String(place + 1), cx, baseY - blockH / 2 + 16, 58, "#173f5f", "center");
    drawKart(ctx, cx, baseY - blockH - 6, place === 0 ? 190 : 155, racer,
      { name: place !== 0, time: state.time, boost: place === 0 });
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
    const fx = 120 + f * 260, fy = 168 + (f % 2) * 42;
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
    ["Season", `${state.season.points || 0} pts · ${state.season.unlocked || 25}/50`],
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
  vignette(ctx);
}
