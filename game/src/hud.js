// Golden Hour Flight — the HUD: speed, altitude, heading, throttle,
// fuel, score, rings, the artificial horizon, the next-ring pointer
// and on-screen messages. One clear job: turn game state into
// readable instruments, all in the DOM (no canvas 3D cost).

import { speedKnots, altitudeFeet, headingDeg } from './flight.js';

export function createHud() {
  const el = (id) => document.getElementById(id);
  const horizon = el('horizon');
  const hctx = horizon.getContext('2d');
  const compass = el('compass-strip');
  const cctx = compass.getContext('2d');
  return {
    spd: el('hud-speed'),
    alt: el('hud-alt'),
    hdg: el('hud-hdg'),
    spd2: el('hud-speed2'),
    alt2: el('hud-alt2'),
    hdg2: el('hud-hdg2'),
    score: el('hud-score'),
    rings: el('hud-rings'),
    time: el('hud-time'),
    throttleFill: el('throttle-fill'),
    throttleVal: el('throttle-val'),
    fuelFill: el('fuel-fill'),
    fuelVal: el('fuel-val'),
    warnStall: el('warn-stall'),
    warnFuel: el('warn-fuel'),
    warnBounds: el('warn-bounds'),
    msg: el('hud-message'),
    pointer: el('ring-pointer'),
    pointerDist: el('ring-pointer-dist'),
    horizon,
    hctx,
    compass,
    cctx,
  };
}

let msgTimer = null;
export function showMessage(hud, text, ms = 2600) {
  hud.msg.textContent = text;
  hud.msg.classList.add('show');
  if (msgTimer) clearTimeout(msgTimer);
  msgTimer = setTimeout(() => hud.msg.classList.remove('show'), ms);
}

// Draw the artificial horizon: sky/ground split rotated by roll,
// shifted by pitch. 160x160 canvas.
export function drawHorizon(hud, pitch, roll) {
  const { hctx: g, horizon: c } = hud;
  const w = c.width;
  const h = c.height;
  const cx = w / 2;
  const cy = h / 2;
  g.clearRect(0, 0, w, h);
  g.save();
  g.beginPath();
  g.arc(cx, cy, w / 2 - 2, 0, Math.PI * 2);
  g.clip();
  g.translate(cx, cy);
  g.rotate(-roll);
  const pitchPx = pitch * 90;
  g.translate(0, pitchPx);
  // Sky.
  g.fillStyle = '#7fb2e0';
  g.fillRect(-w, -h, w * 2, h);
  // Ground.
  g.fillStyle = '#8a6a42';
  g.fillRect(-w, 0, w * 2, h);
  // Horizon line.
  g.strokeStyle = '#ffffff';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(-w, 0);
  g.lineTo(w, 0);
  g.stroke();
  g.restore();
  // Fixed aircraft symbol.
  g.strokeStyle = '#ffd76a';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(cx - 34, cy);
  g.lineTo(cx - 10, cy);
  g.moveTo(cx + 10, cy);
  g.lineTo(cx + 34, cy);
  g.moveTo(cx, cy);
  g.lineTo(cx, cy + 8);
  g.stroke();
  // Rim.
  g.strokeStyle = 'rgba(255,255,255,0.65)';
  g.lineWidth = 2;
  g.beginPath();
  g.arc(cx, cy, w / 2 - 2, 0, Math.PI * 2);
  g.stroke();
}

// Compass strip: a scrolling tape of headings, 360 wide.
export function drawCompass(hud, heading) {
  const { cctx: g, compass: c } = hud;
  const w = c.width;
  const h = c.height;
  g.clearRect(0, 0, w, h);
  g.fillStyle = 'rgba(10,14,22,0.55)';
  g.fillRect(0, 0, w, h);
  const pxPerDeg = w / 90;
  const center = w / 2;
  g.font = 'bold 15px system-ui, sans-serif';
  g.textAlign = 'center';
  for (let d = -60; d <= 60; d += 5) {
    let deg = Math.round(heading + d);
    deg = ((deg % 360) + 360) % 360;
    const x = center + d * pxPerDeg;
    const major = deg % 30 === 0;
    g.strokeStyle = major ? '#ffd76a' : 'rgba(255,255,255,0.5)';
    g.lineWidth = major ? 2 : 1;
    g.beginPath();
    g.moveTo(x, h - 6);
    g.lineTo(x, h - (major ? 22 : 12));
    g.stroke();
    if (major) {
      const label = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : String(deg).padStart(3, '0');
      g.fillStyle = '#ffffff';
      g.fillText(label, x, 18);
    }
  }
  // Centre caret.
  g.fillStyle = '#ffd76a';
  g.beginPath();
  g.moveTo(center - 7, h - 2);
  g.lineTo(center + 7, h - 2);
  g.lineTo(center, h - 12);
  g.closePath();
  g.fill();
}

// Push the whole game state into the HUD. `view` carries the extra
// display values main.js computes (next ring bearing + distance).
export function updateHud(hud, state, view) {
  hud.spd.textContent = String(speedKnots(state)).padStart(3, '0');
  hud.alt.textContent = String(altitudeFeet(state)).padStart(4, '0');
  hud.hdg.textContent = String(Math.round(headingDeg(state))).padStart(3, '0');
  if (hud.spd2) hud.spd2.textContent = hud.spd.textContent;
  if (hud.alt2) hud.alt2.textContent = hud.alt.textContent;
  if (hud.hdg2) hud.hdg2.textContent = hud.hdg.textContent;
  hud.score.textContent = String(view.score);
  hud.rings.textContent = `${view.ringsPassed}/${view.ringsTotal}`;
  const mins = Math.floor(view.time / 60);
  const secs = Math.floor(view.time % 60);
  hud.time.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const thr = Math.round(state.throttle * 100);
  hud.throttleFill.style.width = `${thr}%`;
  hud.throttleVal.textContent = `${thr}%`;
  const fuel = Math.round(state.fuel * 100);
  hud.fuelFill.style.width = `${fuel}%`;
  hud.fuelVal.textContent = `${fuel}%`;
  hud.fuelFill.classList.toggle('low', state.fuel < 0.25);
  hud.warnStall.classList.toggle('on', view.stalling);
  hud.warnFuel.classList.toggle('on', state.fuel < 0.25 && state.fuel > 0);
  hud.warnBounds.classList.toggle('on', view.outOfBounds);
  drawHorizon(hud, state.pitch, state.roll);
  drawCompass(hud, headingDeg(state));
  // Ring pointer: rotate towards the next ring, hide when close.
  if (view.ringBearing !== null && view.ringDistance > 60) {
    hud.pointer.style.display = 'block';
    hud.pointer.style.transform = `translate(-50%,-50%) rotate(${view.ringBearing}deg)`;
    hud.pointerDist.textContent = `${Math.round(view.ringDistance)}m`;
  } else {
    hud.pointer.style.display = 'none';
  }
}
