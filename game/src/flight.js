// Golden Hour Flight — the flight model: arcade physics with
// throttle, pitch, roll and yaw, stall, fuel, terrain collision,
// runway landings and crashes. One clear job: step the plane's
// state forward and report what happened.

import * as THREE from 'three';
import { PLANE, RUNWAY, WORLD } from './config.js';
import { terrainHeight } from './terrain.js';
import { clamp, lerp } from './noise.js';

export const FLIGHT_EVENTS = {
  NONE: 'none',
  CRASHED: 'crashed',
  DITCHED: 'ditched',
  LANDED: 'landed',
  STALL: 'stall',
  LOW_FUEL: 'low-fuel',
  OUT_OF_FUEL: 'out-of-fuel',
  OUT_OF_BOUNDS: 'out-of-bounds',
};

export function createFlightState() {
  return {
    pos: new THREE.Vector3(PLANE.startPos.x, PLANE.startPos.y, PLANE.startPos.z),
    yaw: PLANE.startYaw,
    pitch: 0,
    roll: 0,
    speed: PLANE.cruiseSpeed,
    throttle: 0.7,
    fuel: PLANE.fuelCapacity,
    grounded: false,
    crashed: false,
    airTime: 0,
    verticalSpeed: 0,
  };
}

// Is the point over the runway strip (ignoring height)?
export function overRunway(x, z) {
  const dx = x - RUNWAY.center.x;
  const dz = z - RUNWAY.center.z;
  // Runway runs east-west (heading PI/2), so length is along x.
  return Math.abs(dx) < RUNWAY.length / 2 && Math.abs(dz) < RUNWAY.width / 2;
}

// Step the flight model. input: { pitch, roll, yaw } each -1..1.
// Returns an event string (FLIGHT_EVENTS) or NONE.
export function stepFlight(state, input, dt) {
  if (state.crashed) return FLIGHT_EVENTS.NONE;
  let event = FLIGHT_EVENTS.NONE;

  // --- Fuel ---
  if (state.fuel > 0) {
    state.fuel = Math.max(0, state.fuel - PLANE.fuelDrain * state.throttle * dt * 10);
    if (state.fuel <= PLANE.lowFuelAt && state.fuel > 0) event = FLIGHT_EVENTS.LOW_FUEL;
  }
  if (state.fuel <= 0) {
    if (state.throttle > 0) event = FLIGHT_EVENTS.OUT_OF_FUEL;
    state.throttle = 0;
  }

  // --- Speed chases the throttle target ---
  const target = PLANE.minSpeed + state.throttle * (PLANE.maxSpeed - PLANE.minSpeed);
  state.speed += (target - state.speed) * clamp(dt * 0.55, 0, 1);

  // --- Attitude ---
  const stalling = state.speed < PLANE.stallSpeed && !state.grounded;
  const pitchAuthority = stalling ? 0.45 : 1;
  state.pitch = clamp(state.pitch + input.pitch * PLANE.pitchRate * pitchAuthority * dt, -0.7, 0.7);
  state.roll = clamp(state.roll + input.roll * PLANE.rollRate * dt, -1.1, 1.1);
  state.yaw += input.yaw * PLANE.yawRate * dt;
  // Banked turns pull the nose around; wings level themselves slowly.
  state.yaw += -state.roll * PLANE.turnFromBank * dt * clamp(state.speed / PLANE.cruiseSpeed, 0.4, 1.4);
  state.roll = lerp(state.roll, 0, clamp(dt * 0.25, 0, 1));
  if (stalling) {
    // The nose drops in a stall.
    state.pitch = lerp(state.pitch, -0.45, clamp(dt * 1.4, 0, 1));
    event = FLIGHT_EVENTS.STALL;
  }

  // --- Move ---
  const forward = new THREE.Vector3(
    -Math.sin(state.yaw) * Math.cos(state.pitch),
    Math.sin(state.pitch),
    -Math.cos(state.yaw) * Math.cos(state.pitch)
  );
  const sink = stalling ? (PLANE.stallSpeed - state.speed) * 0.9 : 0;
  state.verticalSpeed = forward.y * state.speed - sink;
  state.pos.addScaledVector(forward, state.speed * dt);
  state.pos.y -= sink * dt;
  if (!state.grounded) state.airTime += dt;

  // --- Soft boundary: warn and gently push back ---
  const dist = Math.sqrt(state.pos.x * state.pos.x + state.pos.z * state.pos.z);
  if (dist > WORLD.boundRadius) {
    event = FLIGHT_EVENTS.OUT_OF_BOUNDS;
    state.yaw += dt * 0.6; // nudge the nose back towards the island
  }

  // --- Ground ---
  const ground = terrainHeight(state.pos.x, state.pos.z);
  const clearance = state.pos.y - ground;
  const onStrip = overRunway(state.pos.x, state.pos.z);
  const stripTop = 14 + 1.2; // runway shelf height + strip thickness
  const floorY = onStrip ? Math.max(ground, stripTop) : ground;

  if (state.pos.y <= floorY + 0.4) {
    const gentle = Math.abs(state.verticalSpeed) < 5 && Math.abs(state.pitch) < 0.25 && Math.abs(state.roll) < 0.3;
    if (onStrip && gentle && state.speed < 52) {
      // Touchdown on the runway.
      state.pos.y = floorY + 0.4;
      state.pitch = 0;
      state.roll = 0;
      if (!state.grounded) {
        state.grounded = true;
        event = FLIGHT_EVENTS.LANDED;
      }
      if (state.throttle > 0.75) {
        // Full throttle on the strip: accelerate and lift off again.
        state.speed += 22 * dt;
        if (state.speed > 36) {
          state.grounded = false;
          state.pos.y = floorY + 3;
          state.pitch = 0.16;
        }
      } else {
        // Roll out: speed bleeds off on the ground.
        state.speed = Math.max(0, state.speed - 26 * dt);
      }
    } else if (state.pos.y <= floorY) {
      // Hard impact: terrain or water.
      state.crashed = true;
      event = ground <= 1 ? FLIGHT_EVENTS.DITCHED : FLIGHT_EVENTS.CRASHED;
    }
  } else {
    state.grounded = false;
  }

  return event;
}

// Heading in degrees, 0 = north (-z), clockwise.
export function headingDeg(state) {
  let deg = (-state.yaw * 180) / Math.PI;
  deg = ((deg % 360) + 360) % 360;
  return deg;
}

export function speedKnots(state) {
  return Math.round(state.speed * 1.944);
}

export function altitudeFeet(state) {
  return Math.max(0, Math.round(state.pos.y * 3.28084));
}
