// The HUD: a 2D canvas over the WebGL canvas. Phosphor amber on dark
// translucent panels, monospace numerals, big enough to read when the
// contact sheet shrinks the frame. Everything the brief asks for is on it
// in every flying shot: altitude, speed and heading, the ring count, the
// score, and a message line. The cockpit view adds a lit instrument panel.
import { WORLD, PALETTE } from './config.js';
import { terrainHeight } from './terrain.js';

const AMBER = PALETTE.hudAmber;
const GREEN = PALETTE.hudGreen;
const RED = PALETTE.hudRed;
const PANEL = 'rgba(8, 12, 22, 0.58)';
const PANEL_EDGE = 'rgba(255, 180, 84, 0.45)';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PANEL;
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
}

function label(ctx, text, x, y, size = 13, color = AMBER) {
  ctx.fillStyle = color;
  ctx.font = `bold ${size}px monospace`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(text, x, y);
}

function big(ctx, text, x, y, size = 30, color = '#fff3df') {
  ctx.fillStyle = color;
  ctx.font = `bold ${size}px monospace`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(text, x, y);
}

function centred(ctx, text, x, y, size = 20, color = AMBER) {
  ctx.fillStyle = color;
  ctx.font = `bold ${size}px monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(text, x, y);
}

function headingDeg(state) {
  const deg = ((state.heading * 180) / Math.PI) % 360;
  return Math.round((deg + 360) % 360);
}

function feet(state) {
  return Math.max(0, Math.round((state.y - terrainHeight(state.x, state.z)) * 3.28084));
}

function knots(state) {
  return Math.round(state.speed * 1.94384);
}

// Compass strip across the top centre: ticks every 15 degrees, cardinals
// labelled, the current heading boxed in the middle.
function drawCompass(ctx, state, cx, y, width) {
  panel(ctx, cx - width / 2, y, width, 44);
  const deg = headingDeg(state);
  const pxPerDeg = width / 90;
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx - width / 2, y, width, 44);
  ctx.clip();
  ctx.fillStyle = AMBER;
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let d = -60; d <= 60; d += 15) {
    const h = (deg + d + 360) % 360;
    const x = cx + d * pxPerDeg;
    const major = h % 45 === 0;
    ctx.strokeStyle = major ? AMBER : 'rgba(255,180,84,0.5)';
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x, y + 26);
    ctx.lineTo(x, y + (major ? 12 : 19));
    ctx.stroke();
    if (major) {
      const name = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }[h];
      ctx.fillText(name, x, y + 30);
    }
  }
  ctx.restore();
  ctx.fillStyle = '#160d18';
  ctx.fillRect(cx - 26, y - 2, 52, 22);
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(cx - 26, y - 2, 52, 22);
  centred(ctx, String(deg).padStart(3, '0'), cx, y + 1, 15, '#fff3df');
  label(ctx, 'HDG', cx - 26, y + 24, 11, GREEN);
}

// Pitch ladder + flight-path marker in the middle of the frame.
function drawLadder(ctx, state) {
  const cx = 640;
  const cy = 218;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-state.roll);
  ctx.translate(0, (state.pitch * 180) / Math.PI * 3.2);
  ctx.strokeStyle = 'rgba(255, 243, 223, 0.85)';
  ctx.lineWidth = 2;
  ctx.fillStyle = 'rgba(255, 243, 223, 0.9)';
  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (const deg of [-20, -10, 10, 20]) {
    const y = (-deg * 3.2);
    const w = deg === 0 ? 150 : 64;
    ctx.beginPath();
    ctx.moveTo(-w, y);
    ctx.lineTo(-22, y);
    ctx.moveTo(22, y);
    ctx.lineTo(w, y);
    ctx.stroke();
    ctx.fillText(`${deg > 0 ? '+' : ''}${deg}`, w + 8, y);
  }
  // Horizon line, long and unmissable.
  ctx.beginPath();
  ctx.moveTo(-190, 0);
  ctx.lineTo(190, 0);
  ctx.stroke();
  ctx.restore();
  // Flight-path marker: a circle with wings, fixed at the centre.
  ctx.strokeStyle = GREEN;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 13, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 34, cy);
  ctx.lineTo(cx - 14, cy);
  ctx.moveTo(cx + 14, cy);
  ctx.lineTo(cx + 34, cy);
  ctx.moveTo(cx, cy + 13);
  ctx.lineTo(cx, cy + 26);
  ctx.stroke();
}

// The lit instrument panel the cockpit view shows at the bottom: attitude
// ball, altitude and airspeed tapes, compass rose and ring counter.
function drawInstruments(ctx, state) {
  const x0 = 260;
  const y0 = 356;
  const w = 760;
  const h = 112;
  panel(ctx, x0, y0, w, h);
  ctx.fillStyle = 'rgba(255, 180, 84, 0.08)';
  ctx.fillRect(x0 + 2, y0 + 2, w - 4, h - 4);
  // Attitude ball.
  const ax = x0 + 78;
  const ay = y0 + h / 2;
  const ar = 44;
  ctx.save();
  ctx.beginPath();
  ctx.arc(ax, ay, ar, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(ax, ay);
  ctx.rotate(-state.roll);
  ctx.translate(0, (state.pitch * 180) / Math.PI * 1.6);
  ctx.fillStyle = '#3a6ea8';
  ctx.fillRect(-ar - 4, -ar - 4, ar * 2 + 8, ar + 4);
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(-ar - 4, 0, ar * 2 + 8, ar + 4);
  ctx.strokeStyle = '#fff3df';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-ar, 0);
  ctx.lineTo(ar, 0);
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(ax, ay, ar, 0, Math.PI * 2);
  ctx.stroke();
  // Fixed aircraft symbol over the ball.
  ctx.strokeStyle = '#fff3df';
  ctx.beginPath();
  ctx.moveTo(ax - 26, ay);
  ctx.lineTo(ax - 8, ay);
  ctx.moveTo(ax + 8, ay);
  ctx.lineTo(ax + 26, ay);
  ctx.moveTo(ax, ay - 4);
  ctx.lineTo(ax, ay + 4);
  ctx.stroke();
  // Tapes: airspeed left of the ball, altitude right of it.
  big(ctx, `${knots(state)}`, x0 + 158, y0 + 18, 34);
  label(ctx, 'KT  IAS', x0 + 158, y0 + 56, 13);
  label(ctx, 'THR', x0 + 158, y0 + 78, 11, GREEN);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(x0 + 158, y0 + 94, 120, 7);
  ctx.fillStyle = GREEN;
  ctx.fillRect(x0 + 158, y0 + 94, 120 * state.throttle, 7);
  big(ctx, `${feet(state)}`, x0 + 330, y0 + 18, 34);
  label(ctx, 'FT  AGL', x0 + 330, y0 + 56, 13);
  label(ctx, `HDG ${String(headingDeg(state)).padStart(3, '0')}`, x0 + 330, y0 + 78, 13, GREEN);
  // Compass rose.
  const rx = x0 + 560;
  const ry = y0 + h / 2;
  ctx.save();
  ctx.translate(rx, ry);
  ctx.rotate(-state.heading);
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, 40, 0, Math.PI * 2);
  ctx.stroke();
  for (let d = 0; d < 360; d += 30) {
    const a = (d * Math.PI) / 180;
    ctx.beginPath();
    ctx.moveTo(Math.sin(a) * 34, -Math.cos(a) * 34);
    ctx.lineTo(Math.sin(a) * 40, -Math.cos(a) * 40);
    ctx.stroke();
  }
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(0, -40);
  ctx.lineTo(-6, -28);
  ctx.lineTo(6, -28);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#fff3df';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(rx, ry - 52);
  ctx.lineTo(rx, ry - 40);
  ctx.stroke();
  // Ring counter on the far right of the panel.
  centred(ctx, `RING`, x0 + 690, y0 + 16, 13, GREEN);
  centred(ctx, `${state.rings}/${WORLD.ringCount}`, x0 + 690, y0 + 36, 30);
  centred(ctx, `SCORE ${state.score}`, x0 + 690, y0 + 76, 13, AMBER);
}

function drawFlyingHud(ctx, state, camera) {
  // Top-left: speed, throttle and time.
  panel(ctx, 18, 14, 210, 86);
  label(ctx, 'AIRSPEED', 30, 22, 12, GREEN);
  big(ctx, `${knots(state)} KT`, 30, 40, 30);
  label(ctx, `THR ${Math.round(state.throttle * 100)}%   T+${Math.floor(state.time)}s`, 30, 76, 12);
  // Top-right: altitude, rings and score.
  panel(ctx, 1052, 14, 210, 86);
  label(ctx, 'ALTITUDE', 1064, 22, 12, GREEN);
  big(ctx, `${feet(state)} FT`, 1064, 40, 30);
  label(ctx, `RING ${state.rings}/${WORLD.ringCount}   SCORE ${state.score}`, 1064, 76, 12);
  // Compass across the top centre.
  drawCompass(ctx, state, 640, 14, 300);
  drawLadder(ctx, state);
  if (camera === 'cockpit') drawInstruments(ctx, state);
  // Message banner, bottom centre.
  if (state.message) {
    const w = Math.min(760, 34 + state.message.length * 11);
    panel(ctx, 640 - w / 2, 318, w, 34);
    centred(ctx, state.message, 640, 326, 17, state.status === 'crashed' ? RED : AMBER);
  }
  if (state.status === 'landed') {
    panel(ctx, 390, 150, 500, 66);
    centred(ctx, 'LANDED — RUNWAY 09', 640, 160, 30, GREEN);
    centred(ctx, `FINAL SCORE ${state.score}   •   PRESS R TO FLY AGAIN`, 640, 194, 14, AMBER);
  }
  if (state.status === 'crashed') {
    panel(ctx, 390, 150, 500, 66);
    centred(ctx, 'CRASHED', 640, 160, 30, RED);
    centred(ctx, 'PRESS R TO FLY AGAIN', 640, 194, 14, AMBER);
  }
}

function drawTitle(ctx, state) {
  // Golden-hour wash over the scene, then the title block.
  const grad = ctx.createLinearGradient(0, 0, 0, 480);
  grad.addColorStop(0, 'rgba(22, 10, 24, 0.42)');
  grad.addColorStop(0.55, 'rgba(22, 10, 24, 0.12)');
  grad.addColorStop(1, 'rgba(22, 10, 24, 0.55)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1280, 480);
  centred(ctx, 'EMBER ISLAND', 640, 62, 66, '#fff3df');
  centred(ctx, 'C O U R I E R', 640, 138, 30, AMBER);
  centred(ctx, '8 GOLD RINGS  •  ONE VOLCANIC ISLAND  •  RUNWAY 09 ON THE SOUTH COAST', 640, 186, 16, GREEN);
  panel(ctx, 400, 232, 480, 118);
  centred(ctx, 'FLY THE RINGS, THEN LAND', 640, 246, 17, '#fff3df');
  label(ctx, 'ARROWS / WASD .... PITCH + BANK', 428, 278, 14);
  label(ctx, 'W / S ............ THROTTLE', 428, 300, 14);
  label(ctx, 'V ................ CHASE / COCKPIT VIEW', 428, 322, 14);
  centred(ctx, 'PRESS ENTER TO FLY', 640, 372, 26, AMBER);
  centred(ctx, 'HAND-WRITTEN WEBGL  •  NO LIBRARIES  •  GOLDEN HOUR OVER EMBER ISLAND', 640, 424, 13, 'rgba(255,243,223,0.75)');
}

export function drawHUD(ctx, state, camera) {
  ctx.clearRect(0, 0, 1280, 480);
  if (state.status === 'title') {
    drawTitle(ctx, state);
    return;
  }
  drawFlyingHud(ctx, state, camera);
}
