// Flight model: arcade, not a simulator. Throttle sets target speed, roll
// banks the plane into a turn, pitch climbs and descends; the ground, the
// rings and the runway decide the score. Pure functions of state + input,
// stepped at a fixed dt, so a scripted run is byte-for-byte repeatable.
import { WORLD, ringAt } from './config.js';
import { terrainHeight } from './terrain.js';
import { forwardVector } from './plane.js';
import { clamp, lerp } from './random.js';

export const STEP = 1 / 60;

export function freshState() {
  return {
    x: WORLD.start.x,
    y: WORLD.start.y,
    z: WORLD.start.z,
    heading: WORLD.start.heading,
    pitch: 0,
    roll: 0,
    speed: WORLD.start.speed,
    throttle: 0.62,
    rings: 0,
    score: 0,
    time: 0,
    status: 'title', // title | flying | landed | crashed
    message: 'PRESS ENTER TO FLY',
    messageUntil: 0,
    chimed: false,
    landedBonus: 0,
  };
}

function say(state, text, seconds = 3) {
  state.message = text;
  state.messageUntil = state.time + seconds;
}

function onRunway(state) {
  const r = WORLD.runway;
  return (
    Math.abs(state.x - r.x) < r.length / 2 - 20 && Math.abs(state.z - r.z) < r.width / 2 - 4
  );
}

// One fixed step. `input` is { pitch: -1..1, roll: -1..1, throttle: -1..1 }
// where pitch +1 is pull up, roll +1 banks right.
export function stepFlight(state, input, dt) {
  if (state.status !== 'flying') return;
  state.time += dt;
  state.throttle = clamp(state.throttle + input.throttle * dt * 0.55, 0, 1);
  const targetSpeed = 16 + state.throttle * 52;
  state.speed = lerp(state.speed, targetSpeed, 1 - Math.exp(-dt * 0.8));
  // Roll eases toward the stick, then banks the heading around.
  const targetRoll = input.roll * 0.85;
  state.roll = lerp(state.roll, targetRoll, 1 - Math.exp(-dt * 3.2));
  state.heading += -Math.sin(state.roll) * (state.speed / 52) * dt * 0.55;
  const targetPitch = input.pitch * 0.34;
  state.pitch = lerp(state.pitch, targetPitch, 1 - Math.exp(-dt * 3.0));
  // Slow flight sinks: below 24 m/s the wing stops holding the plane up.
  const sink = state.speed < 24 ? (24 - state.speed) * 0.55 : 0;
  const fwd = forwardVector(state.heading, state.pitch);
  state.x += fwd[0] * state.speed * dt;
  state.y += (fwd[1] * state.speed - sink) * dt;
  state.z += fwd[2] * state.speed * dt;
  // Stay inside the island's airspace; the sea is a wall, not a crash.
  state.x = clamp(state.x, -1250, 1250);
  state.z = clamp(state.z, -1250, 1250);
  if (state.y > 420) state.y = 420;
  // Ring check: flying through the next ring's hole collects it.
  if (state.rings < WORLD.ringCount) {
    const ring = ringAt(state.rings);
    const d = Math.hypot(state.x - ring.x, state.y - ring.y, state.z - ring.z);
    if (d < WORLD.ringRadius) {
      state.rings += 1;
      state.score += 100;
      state.chimed = true;
      if (state.rings === WORLD.ringCount) {
        say(state, 'ALL 8 RINGS — CLEARED TO LAND, RUNWAY 09', 6);
      } else {
        say(state, `RING ${state.rings}/8  +100`, 2.5);
      }
    }
  }
  // Ground: a gentle touchdown on the runway wins; anything else crashes.
  const ground = terrainHeight(state.x, state.z);
  if (state.y <= ground + 3.2) {
    if (onRunway(state) && state.speed < 52 && Math.abs(state.pitch) < 0.22) {
      state.y = ground + 3.2;
      state.status = 'landed';
      state.landedBonus = 250 + Math.max(0, Math.round(120 - state.time));
      state.score += state.landedBonus;
      say(state, `LANDED — RUNWAY 09  +${state.landedBonus}`, 999);
    } else {
      state.y = ground + 3.2;
      state.status = 'crashed';
      say(state, state.y <= 2 ? 'DITCHED IN THE SEA' : 'TERRAIN — PRESS R TO FLY AGAIN', 999);
    }
  }
  if (state.time > state.messageUntil && state.status === 'flying') {
    state.message =
      state.rings < WORLD.ringCount
        ? `NEXT RING ${state.rings + 1}/8 — FOLLOW THE GOLD`
        : 'ALL RINGS CLEAR — LAND ON RUNWAY 09';
  }
}

// Autopilot: steer toward the next ring (or the runway once they are all
// collected), used to stage the scripted screenshot scenes and as a demo.
export function autopilotInput(state) {
  const target =
    state.rings < WORLD.ringCount ? ringAt(state.rings) : { x: WORLD.runway.x, y: 30, z: WORLD.runway.z - 260 };
  const dx = target.x - state.x;
  const dy = target.y - state.y;
  const dz = target.z - state.z;
  const wantHeading = Math.atan2(dx, dz);
  let dh = wantHeading - state.heading;
  while (dh > Math.PI) dh -= Math.PI * 2;
  while (dh < -Math.PI) dh += Math.PI * 2;
  const dist = Math.hypot(dx, dz);
  const wantPitch = clamp(Math.atan2(dy, Math.max(30, dist)) * 1.4, -0.3, 0.3);
  // A positive heading error means the target sits toward +X, which is
  // screen-left from the chase camera, so the bank is negative: the sign
  // here is the one that turns the plane toward the target, not away.
  const roll = clamp(-dh * 1.6, -1, 1);
  const pitch = clamp((wantPitch - state.pitch) * 2.4, -1, 1);
  // Hold a cruise throttle, easing off on final approach so the landing
  // is gentle. The step treats throttle as a rate, so aim at a target.
  const wantThrottle = state.rings === WORLD.ringCount && dist < 420 ? 0.3 : 0.62;
  const throttle = clamp((wantThrottle - state.throttle) * 2.5, -1, 1);
  return { pitch, roll, throttle };
}

// Fly the autopilot forward `seconds` from the start, at fixed steps.
export function flyForward(state, seconds) {
  state.status = 'flying';
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    stepFlight(state, autopilotInput(state), STEP);
    if (state.status !== 'flying') break;
  }
  return state;
}
