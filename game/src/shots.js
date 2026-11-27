// The four scripted screenshot scenes. Each one flies the real autopilot
// forward from the start for a fixed number of seconds (fixed steps, no
// clock, no randomness), so the same seed always stages the same frame:
// a chase cover with the next ring and the runway ahead, a cockpit shot
// over the instruments, a low valley run, and the final approach.
import { WORLD } from './config.js';
import { freshState, flyForward } from './physics.js';
import { terrainHeight } from './terrain.js';

export function stageShot(name) {
  const state = freshState();
  if (name === 'cockpit') {
    flyForward(state, 24);
    return { state, camera: 'cockpit' };
  }
  if (name === 'valley') {
    flyForward(state, 33);
    // Drop the framing low so the valley walls fill the sides of the shot.
    state.y = Math.min(state.y, terrainHeight(state.x, state.z) + 62);
    return { state, camera: 'chaseLow' };
  }
  if (name === 'landing') {
    flyForward(state, 46);
    // Final approach, all 8 rings flown: low over the threshold, gear down
    // in spirit, runway lights ahead, sun dead ahead.
    state.x = -24;
    state.y = 44;
    state.z = 590;
    state.heading = 0.02;
    state.pitch = -0.05;
    state.roll = 0;
    state.speed = 40;
    state.throttle = 0.34;
    state.rings = WORLD.ringCount;
    state.score = 800;
    state.time = 96;
    state.status = 'flying';
    state.message = 'CLEARED TO LAND — RUNWAY 09';
    state.messageUntil = 9999;
    return { state, camera: 'chaseLow' };
  }
  // Default: the cover. Thirteen seconds in, second ring ahead, volcano on
  // the left, runway and sun ahead on the right.
  flyForward(state, 13);
  return { state, camera: 'chase' };
}
