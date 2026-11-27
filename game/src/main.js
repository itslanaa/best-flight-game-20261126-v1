// Ember Island Courier — entry point for the playable game.
// ?shot=chase|cockpit|valley|landing stages one scripted screenshot scene
// and renders it deterministically; without a shot the game plays: Enter
// to fly, arrows or WASD to pitch and bank, W/S for throttle, V to switch
// between chase and cockpit view, R to fly again after a crash or landing.
import { createRenderer } from './render.js';
import { drawHUD } from './hud.js';
import { freshState, stepFlight } from './physics.js';
import { stageShot } from './shots.js';
import { ensureAudio, updateAudio, playChime, playThud } from './audio.js';

const glCanvas = document.getElementById('gl');
const hudCanvas = document.getElementById('hud');
const hudCtx = hudCanvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');

let renderer;
try {
  renderer = createRenderer(glCanvas);
} catch (error) {
  statusEl.textContent = `WebGL is not available: ${error.message}`;
  throw error;
}

let state = freshState();
let camera = 'chase';
const keys = new Set();
let lastStatus = state.status;
let lastAnnounce = 0;

if (shotName) {
  // Screenshot mode: stage the scene once and keep rendering that exact
  // frame, so a capture at any moment after load shows the same picture.
  const staged = stageShot(shotName);
  state = staged.state;
  camera = staged.camera;
  state.messageUntil = Math.max(state.messageUntil, 9999);
  const renderShot = () => {
    renderer.render(state, camera);
    drawHUD(hudCtx, state, camera);
    window.__shotReady = true;
  };
  renderShot();
  const loop = () => {
    renderShot();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
} else {
  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) {
      event.preventDefault();
    }
    keys.add(event.key.toLowerCase());
    ensureAudio();
    if (event.key === 'Enter' && state.status === 'title') {
      state.status = 'flying';
      state.message = 'NEXT RING 1/8 — FOLLOW THE GOLD';
      state.messageUntil = state.time + 4;
    }
    if ((event.key === 'r' || event.key === 'R') && state.status !== 'title' && state.status !== 'flying') {
      state = freshState();
      state.status = 'flying';
      camera = 'chase';
    }
    if (event.key === 'v' || event.key === 'V') {
      camera = camera === 'chase' ? 'cockpit' : 'chase';
    }
  });
  window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    if (state.status === 'flying') {
      // Arrows pitch the nose and bank the wings; W/S work the throttle.
      const pitchInput =
        (keys.has('arrowup') ? 1 : 0) - (keys.has('arrowdown') ? 1 : 0);
      const roll =
        (keys.has('arrowright') || keys.has('d') ? 1 : 0) - (keys.has('arrowleft') || keys.has('a') ? 1 : 0);
      const throttle =
        (keys.has('w') ? 1 : 0) - (keys.has('s') ? 1 : 0);
      stepFlight(state, { pitch: pitchInput, roll, throttle }, dt);
      if (state.chimed) {
        state.chimed = false;
        playChime();
      }
      if (state.status !== 'flying' && lastStatus === 'flying') playThud();
    }
    lastStatus = state.status;
    updateAudio(state);
    renderer.render(state, camera);
    drawHUD(hudCtx, state, camera);
    if (now - lastAnnounce > 900) {
      lastAnnounce = now;
      statusEl.textContent =
        state.status === 'title'
          ? 'Ember Island Courier. Press Enter to fly.'
          : `Ring ${state.rings} of 8, score ${state.score}, ${state.status}.`;
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
