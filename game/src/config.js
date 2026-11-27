// Ember Island Courier — shared constants: the island, the ring course,
// the runway, and the golden-hour palette. One file, one job: every number
// the world, the physics and the HUD agree on lives here.
export const VIEW = { width: 1280, height: 480 };

export const WORLD = {
  half: 1300, // terrain spans -1300..1300 on x and z; the sea runs past it
  seaLevel: -1.5,
  volcano: { x: -640, z: -560, height: 300, radius: 430 },
  // The flight runs north to south: start high over the north coast, finish
  // on the coastal runway in the south. Heading 0 means flying +Z.
  start: { x: 0, y: 235, z: -820, heading: 0, speed: 46 },
  runway: { x: 0, z: 920, length: 460, width: 46 },
  ringRadius: 26,
  ringCount: 8,
};

// The 8 gold rings: an S-curve down from the start to the runway threshold,
// losing altitude the whole way so the last ring sits on final approach.
export function ringAt(index) {
  const t = index / (WORLD.ringCount - 1);
  const z = -780 + t * 1620;
  const x = 235 * Math.sin(t * Math.PI * 1.15) - 30 * t;
  const y = 228 - t * 168 + 26 * Math.sin(t * Math.PI);
  return { x, y, z };
}

// The valley the course threads: the centre line the autopilot follows.
export function courseX(z) {
  const t = Math.min(1, Math.max(0, (z + 780) / 1620));
  return 235 * Math.sin(t * Math.PI * 1.15) - 30 * t;
}

export const PALETTE = {
  skyTop: [0.16, 0.11, 0.34],
  skyMid: [0.91, 0.46, 0.32],
  skyHorizon: [1.0, 0.78, 0.45],
  sun: [1.0, 0.87, 0.62],
  sunHalo: [1.0, 0.66, 0.38],
  fog: [0.93, 0.62, 0.42],
  sea: [0.16, 0.32, 0.44],
  sand: [0.85, 0.70, 0.50],
  grass: [0.55, 0.58, 0.28],
  grassDry: [0.72, 0.60, 0.30],
  rock: [0.48, 0.35, 0.27],
  volcanic: [0.29, 0.20, 0.20],
  runway: [0.16, 0.16, 0.18],
  runwayLine: [0.92, 0.90, 0.82],
  ringGold: [1.0, 0.76, 0.18],
  planeCream: [0.95, 0.89, 0.76],
  planeOrange: [0.91, 0.42, 0.17],
  canopy: [0.12, 0.23, 0.33],
  hudAmber: '#ffb454',
  hudGreen: '#7dff9a',
  hudRed: '#ff6b5e',
};
