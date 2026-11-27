// Golden Hour Flight — main: boot, game loop, cameras, input and
// state machine. One clear job: wire the world, the plane, the
// rings and the HUD into a playable game.

import * as THREE from 'three';
import { WORLD, PLANE, RINGS, GAME } from './config.js';
import { buildTerrain, terrainHeight } from './terrain.js';
import { buildAircraft, animateAircraft } from './aircraft.js';
import { createFlightState, stepFlight, FLIGHT_EVENTS, overRunway } from './flight.js';
import { buildRings, updateRings, checkRingPass, resetRings } from './rings.js';
import { createHud, updateHud, showMessage } from './hud.js';
import { createAudio } from './audio.js';
import { clamp, lerp } from './noise.js';

const params = new URLSearchParams(window.location.search);
const AUTO_START = params.get('start') === '1';
const START_CAM = params.get('cam') === 'cockpit' ? 'cockpit' : 'chase';

// ---------------------------------------------------------------- setup

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.getElementById('game').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 12000);

buildTerrain(scene);
const aircraft = buildAircraft();
aircraft.group.rotation.order = 'YXZ';
scene.add(aircraft.group);
const rings = buildRings(scene);

const hud = createHud();
const audio = createAudio();

// ---------------------------------------------------------------- state

const state = createFlightState();
let mode = 'menu'; // menu | flying | paused | crashed
let camMode = START_CAM;
let score = 0;
let landings = 0;
let laps = 0;
let nextRing = 0;
let ringsPassed = 0;
let crashTimer = 0;
let prevPos = state.pos.clone();
let explosion = null;

// Menu attract mode: the plane circles the bay on its own.
let attractAngle = 0.6;

// ---------------------------------------------------------------- input

const keys = new Set();
const mouse = { x: 0, y: 0, active: false };

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if (e.code === 'KeyC') toggleCamera();
  if (e.code === 'KeyM') {
    const muted = audio.toggleMute();
    showMessage(hud, muted ? 'Sound off' : 'Sound on', 1200);
  }
  if (e.code === 'KeyP') togglePause();
  if (e.code === 'KeyR') restart();
  if (e.code === 'Enter' && mode === 'menu') startGame();
  if (e.code === 'Enter' && mode === 'crashed') restart();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('pointermove', (e) => {
  mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
  mouse.y = (e.clientY / window.innerHeight) * 2 - 1;
  mouse.active = true;
});
window.addEventListener('blur', () => keys.clear());

function readInput() {
  let pitch = 0;
  let roll = 0;
  let yaw = 0;
  if (keys.has('ArrowUp') || keys.has('KeyW')) pitch += 1;
  if (keys.has('ArrowDown') || keys.has('KeyS')) pitch -= 1;
  if (keys.has('ArrowLeft')) roll -= 1;
  if (keys.has('ArrowRight')) roll += 1;
  if (keys.has('KeyA') || keys.has('KeyQ')) yaw += 1;
  if (keys.has('KeyD') || keys.has('KeyE')) yaw -= 1;
  // Mouse steers gently: up is climb, left banks left.
  if (mouse.active) {
    const dead = 0.08;
    const mx = Math.abs(mouse.x) < dead ? 0 : mouse.x;
    const my = Math.abs(mouse.y) < dead ? 0 : mouse.y;
    roll += clamp(mx * 1.1, -1, 1);
    pitch += clamp(-my * 1.1, -1, 1);
  }
  return {
    pitch: clamp(pitch, -1, 1),
    roll: clamp(roll, -1, 1),
    yaw: clamp(yaw, -1, 1),
  };
}

function readThrottle(dt) {
  // Throttle lives on Shift / Control and F / V (W/S steer pitch).
  if (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyF')) state.throttle += 0.7 * dt;
  if (keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('KeyV')) state.throttle -= 0.7 * dt;
  state.throttle = clamp(state.throttle, 0, 1);
}

// ---------------------------------------------------------------- cameras

function toggleCamera() {
  camMode = camMode === 'chase' ? 'cockpit' : 'chase';
  aircraft.group.visible = camMode === 'chase';
  document.getElementById('cockpit-panel').classList.toggle('on', camMode === 'cockpit');
  showMessage(hud, camMode === 'cockpit' ? 'Cockpit view' : 'Chase view', 1200);
}

const chasePos = new THREE.Vector3();
const chaseLook = new THREE.Vector3();
function updateCamera(dt) {
  const fwd = new THREE.Vector3(
    -Math.sin(state.yaw) * Math.cos(state.pitch),
    Math.sin(state.pitch),
    -Math.cos(state.yaw) * Math.cos(state.pitch)
  );
  const up = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(fwd, up).normalize();

  if (camMode === 'chase') {
    const desired = new THREE.Vector3()
      .copy(state.pos)
      .addScaledVector(fwd, -15)
      .addScaledVector(up, 4.6)
      .addScaledVector(right, -state.roll * 2.2);
    const k = 1 - Math.exp(-dt * 4.5);
    chasePos.lerp(desired, k);
    camera.position.copy(chasePos);
    chaseLook.lerp(new THREE.Vector3().copy(state.pos).addScaledVector(fwd, 22), 1 - Math.exp(-dt * 7));
    camera.lookAt(chaseLook);
  } else {
    // Cockpit: just over the canopy, looking forward over the nose.
    const eye = new THREE.Vector3()
      .copy(state.pos)
      .addScaledVector(up, 2.05)
      .addScaledVector(fwd, 0.6);
    camera.position.copy(eye);
    const look = new THREE.Vector3().copy(state.pos).addScaledVector(fwd, 60);
    look.y -= 1.5;
    camera.lookAt(look);
    camera.rotation.z = -state.roll * 0.55;
  }
  camera.updateMatrixWorld();
}

// ---------------------------------------------------------------- states

function startGame() {
  document.getElementById('menu').classList.add('hidden');
  document.getElementById('end').classList.add('hidden');
  audio.ensure();
  resetRun();
  mode = 'flying';
  showMessage(hud, 'Fly through the golden rings — land on the runway to refuel', 4200);
}

function resetRun() {
  const fresh = createFlightState();
  Object.assign(state, fresh);
  state.pos.copy(fresh.pos);
  prevPos.copy(state.pos);
  score = 0;
  landings = 0;
  laps = 0;
  nextRing = 0;
  ringsPassed = 0;
  resetRings(rings);
  if (explosion) {
    scene.remove(explosion);
    explosion = null;
  }
  aircraft.group.visible = camMode === 'chase';
}

function restart() {
  if (mode === 'menu') return;
  document.getElementById('end').classList.add('hidden');
  document.getElementById('menu').classList.add('hidden');
  audio.ensure();
  resetRun();
  mode = 'flying';
  showMessage(hud, 'Back in the air — good luck, pilot', 2200);
}

function togglePause() {
  if (mode === 'flying') {
    mode = 'paused';
    document.getElementById('pause').classList.remove('hidden');
  } else if (mode === 'paused') {
    mode = 'flying';
    document.getElementById('pause').classList.add('hidden');
  }
}

function crash(event) {
  mode = 'crashed';
  crashTimer = 0;
  audio.crash();
  spawnExplosion(state.pos);
  const title = event === FLIGHT_EVENTS.DITCHED ? 'DITCHED IN THE SEA' : 'CRASHED';
  const sub = event === FLIGHT_EVENTS.DITCHED
    ? 'The Meridian Sea claims another one. Watch your altitude over water.'
    : 'Terrain wins this round. Mind the mountains and mind your speed.';
  document.getElementById('end-title').textContent = title;
  document.getElementById('end-sub').textContent = sub;
  document.getElementById('end-score').textContent = `Score ${score}  ·  Rings ${ringsPassed}  ·  Landings ${landings}`;
  document.getElementById('end').classList.remove('hidden');
}

function spawnExplosion(pos) {
  explosion = new THREE.Group();
  const geo = new THREE.SphereGeometry(1.6, 8, 6);
  for (let i = 0; i < 22; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: i % 3 === 0 ? 0xffd76a : i % 3 === 1 ? 0xff7a2a : 0x5a5a5a,
      transparent: true,
      opacity: 0.95,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(pos);
    const a = Math.random() * Math.PI * 2;
    const b = Math.random() * Math.PI - Math.PI / 2;
    const sp = 6 + Math.random() * 22;
    m.userData.vel = new THREE.Vector3(
      Math.cos(a) * Math.cos(b) * sp,
      Math.abs(Math.sin(b)) * sp + 6,
      Math.sin(a) * Math.cos(b) * sp
    );
    explosion.add(m);
  }
  scene.add(explosion);
}

// ---------------------------------------------------------------- game loop

const clock = new THREE.Clock();
let lastEvent = FLIGHT_EVENTS.NONE;
let elapsed = 0;

function ringBearingAndDistance() {
  const ring = rings.meshes[nextRing];
  if (!ring) return { bearing: null, distance: 0 };
  const to = new THREE.Vector3().subVectors(ring.position, state.pos);
  const distance = to.length();
  // Project the ring into screen space for the pointer arrow.
  const ndc = ring.position.clone().project(camera);
  const behind = ndc.z > 1;
  let angle = Math.atan2(-ndc.y, ndc.x) * 180 / Math.PI;
  if (behind) angle = angle > 0 ? angle - 180 : angle + 180;
  // Arrow rotation: 0 = up on screen.
  const bearing = angle - 90;
  return { bearing, distance };
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  if (mode === 'menu') {
    // Attract mode: a slow scenic circle over the bay.
    attractAngle += dt * 0.045;
    state.pos.set(Math.cos(attractAngle) * 700, 185, Math.sin(attractAngle) * 700);
    state.yaw = -attractAngle + Math.PI / 2 + Math.PI;
    state.pitch = 0.02;
    state.roll = -0.35;
    state.throttle = 0.6;
    state.speed = 40;
    aircraft.group.position.copy(state.pos);
    aircraft.group.rotation.set(state.pitch, state.yaw, -state.roll);
    animateAircraft(aircraft, dt, state.throttle, state.roll);
    updateCamera(dt);
    audio.update(0, 0, false);
    renderer.render(scene, camera);
    return;
  }

  if (mode === 'paused') {
    renderer.render(scene, camera);
    return;
  }

  if (mode === 'crashed') {
    crashTimer += dt;
    if (explosion) {
      for (const m of explosion.children) {
        m.position.addScaledVector(m.userData.vel, dt);
        m.userData.vel.y -= 12 * dt;
        m.material.opacity = Math.max(0, 0.95 - crashTimer * 0.55);
        m.scale.setScalar(1 + crashTimer * 1.4);
      }
      if (crashTimer > 1.8) {
        scene.remove(explosion);
        explosion = null;
      }
    }
    updateCamera(dt);
    renderer.render(scene, camera);
    return;
  }

  // --- flying ---
  elapsed += dt;
  prevPos.copy(state.pos);
  readThrottle(dt);
  const input = readInput();
  const event = stepFlight(state, input, dt);

  // Rings.
  const ring = rings.meshes[nextRing];
  if (ring && checkRingPass(ring, prevPos, state.pos)) {
    ring.userData.passed = true;
    ring.material = rings.passedMat;
    score += RINGS.passScore;
    ringsPassed += 1;
    audio.chime();
    if (ringsPassed >= RINGS.count) {
      score += RINGS.courseScore;
      laps += 1;
      showMessage(hud, `COURSE COMPLETE! +${RINGS.courseScore} — lap ${laps + 1}`, 3400);
      resetRings(rings);
      ringsPassed = 0;
      nextRing = 0;
    } else {
      nextRing = (nextRing + 1) % RINGS.count;
      showMessage(hud, `Ring ${ringsPassed}/${RINGS.count}  +${RINGS.passScore}`, 1600);
    }
  }
  updateRings(rings, nextRing);

  // Events.
  if (event === FLIGHT_EVENTS.LANDED) {
    score += RINGS.landingScore;
    landings += 1;
    state.fuel = 1;
    audio.land();
    showMessage(hud, `TOUCHDOWN! +${RINGS.landingScore} — tank refuelled`, 3000);
  } else if (event === FLIGHT_EVENTS.STALL && lastEvent !== FLIGHT_EVENTS.STALL) {
    showMessage(hud, 'STALL — push the throttle up!', 1800);
  } else if (event === FLIGHT_EVENTS.LOW_FUEL && lastEvent !== FLIGHT_EVENTS.LOW_FUEL) {
    showMessage(hud, 'LOW FUEL — land on the runway to refuel', 2600);
  } else if (event === FLIGHT_EVENTS.OUT_OF_FUEL && lastEvent !== FLIGHT_EVENTS.OUT_OF_FUEL) {
    showMessage(hud, 'OUT OF FUEL — gliding. Find the runway!', 3000);
  } else if (event === FLIGHT_EVENTS.OUT_OF_BOUNDS && lastEvent !== FLIGHT_EVENTS.OUT_OF_BOUNDS) {
    showMessage(hud, 'Turn back — you are leaving the isles', 2200);
  }
  if (event === FLIGHT_EVENTS.CRASHED || event === FLIGHT_EVENTS.DITCHED) {
    crash(event);
  }
  lastEvent = event;

  // Plane mesh follows the flight state.
  aircraft.group.position.copy(state.pos);
  aircraft.group.rotation.set(state.pitch, state.yaw, -state.roll);
  animateAircraft(aircraft, dt, state.throttle, state.roll);

  // HUD.
  const rb = ringBearingAndDistance();
  updateHud(hud, state, {
    score,
    ringsPassed,
    ringsTotal: RINGS.count,
    time: elapsed,
    stalling: state.speed < 24 && !state.grounded,
    outOfBounds: Math.sqrt(state.pos.x * state.pos.x + state.pos.z * state.pos.z) > WORLD.boundRadius,
    ringBearing: rb.bearing,
    ringDistance: rb.distance,
  });
  audio.update(state.throttle, state.speed, true);

  updateCamera(dt);
  renderer.render(scene, camera);
}

// ---------------------------------------------------------------- boot

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

document.getElementById('fly-btn').addEventListener('click', startGame);
document.getElementById('again-btn').addEventListener('click', restart);
document.getElementById('resume-btn').addEventListener('click', togglePause);

// Start the menu backdrop immediately; the player joins with a click.
chasePos.set(state.pos.x + 14, state.pos.y + 5, state.pos.z + 14);
chaseLook.copy(state.pos);
if (AUTO_START) {
  document.getElementById('menu').classList.add('hidden');
  resetRun();
  mode = 'flying';
  const t = parseFloat(params.get('throttle') || '0.7');
  state.throttle = clamp(Number.isFinite(t) ? t : 0.7, 0, 1);
  audio.ensure();
}
animate();
