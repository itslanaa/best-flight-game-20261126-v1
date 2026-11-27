// Procedural audio only — no sound files. The engine is two detuned
// oscillators through a low-pass filter, a ring chime is a short sine
// arpeggio, and the wind is a looped noise buffer. Everything is created on
// the first user gesture; every call is guarded, so a browser without audio
// simply stays silent.
let ctx = null;
let engineOscA = null;
let engineOscB = null;
let engineGain = null;
let windGain = null;
let master = null;

export function ensureAudio() {
  try {
    if (ctx) {
      if (ctx.state === 'suspended') void ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    filter.connect(master);
    engineGain = ctx.createGain();
    engineGain.gain.value = 0.0;
    engineGain.connect(filter);
    engineOscA = ctx.createOscillator();
    engineOscA.type = 'sawtooth';
    engineOscA.frequency.value = 62;
    engineOscA.connect(engineGain);
    engineOscA.start();
    engineOscB = ctx.createOscillator();
    engineOscB.type = 'sawtooth';
    engineOscB.frequency.value = 93;
    engineOscB.connect(engineGain);
    engineOscB.start();
    // Wind: one second of seeded noise, looped, shaped by speed.
    const len = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 1234567;
    for (let i = 0; i < len; i += 1) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      data[i] = (seed / 4294967296) * 2 - 1;
    }
    const wind = ctx.createBufferSource();
    wind.buffer = buffer;
    wind.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 700;
    windFilter.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0.0;
    wind.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    wind.start();
    return true;
  } catch {
    return false;
  }
}

// Called every frame while flying: engine pitch follows throttle, wind
// follows speed, both fade out on the title screen.
export function updateAudio(state) {
  if (!ctx || !engineOscA) return;
  try {
    const flying = state.status === 'flying';
    const base = 52 + state.throttle * 46;
    engineOscA.frequency.setTargetAtTime(base, ctx.currentTime, 0.08);
    engineOscB.frequency.setTargetAtTime(base * 1.5 + 3, ctx.currentTime, 0.08);
    engineGain.gain.setTargetAtTime(flying ? 0.05 + state.throttle * 0.05 : 0.0, ctx.currentTime, 0.15);
    windGain.gain.setTargetAtTime(flying ? Math.min(0.09, state.speed * 0.0016) : 0.0, ctx.currentTime, 0.2);
  } catch {
    /* audio is best-effort */
  }
}

export function playChime() {
  if (!ctx) return;
  try {
    const notes = [660, 880, 1320];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t0 = ctx.currentTime + i * 0.07;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.22, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.5);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t0);
      osc.stop(t0 + 0.55);
    });
  } catch {
    /* audio is best-effort */
  }
}

export function playThud() {
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(120, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(38, ctx.currentTime + 0.25);
    gain.gain.setValueAtTime(0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.3);
    osc.connect(gain);
    gain.connect(master);
    osc.start();
    osc.stop(ctx.currentTime + 0.32);
  } catch {
    /* audio is best-effort */
  }
}
