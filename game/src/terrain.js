// Ember Island itself: a seeded heightfield with a volcano in the north-west,
// ridges in the east, a carved valley along the ring course, a sandy coast
// and a flat strip for the runway. Height is a pure function of (x, z) —
// the physics, the renderer and the screenshots all read the same ground.
import { WORLD, PALETTE, courseX } from './config.js';
import { fbm2, noise2, clamp, lerp, smoothstep } from './random.js';
import { emptyMesh, addTriangle, addQuad, addBox, addDisc } from './mesh.js';

const SEED = 20261127;

export function terrainHeight(x, z) {
  const r = Math.hypot(x, z);
  // The island fades into the sea: full height inside ~900 m, gone by ~1400 m.
  const island = 1 - smoothstep(900, 1400, r);
  let h = fbm2(x * 0.004, z * 0.004, SEED, 4) * 95 + 55;
  h += fbm2(x * 0.021, z * 0.021, SEED + 7, 2) * 10;
  // Volcano cone in the north-west, with a shallow crater at its top.
  const dv = Math.hypot(x - WORLD.volcano.x, z - WORLD.volcano.z);
  const cone = Math.max(0, 1 - dv / WORLD.volcano.radius);
  h += Math.pow(cone, 1.6) * WORLD.volcano.height;
  if (dv < 70) h -= (1 - dv / 70) * 46;
  // A long ridge along the east side, so the valley has a wall to fly past.
  const east = Math.max(0, (x - 480) / 620);
  h += east * east * 130 * (0.55 + 0.45 * Math.sin(z * 0.011 + 1.3));
  // Carve the valley along the ring course down to a gentle floor.
  const dCourse = Math.abs(x - courseX(z));
  const carve = smoothstep(70, 280, dCourse);
  h = lerp(16 + fbm2(x * 0.01, z * 0.01, SEED + 13, 2) * 6, h, carve);
  // Flatten the runway strip and its approach so a landing is possible.
  const rx = Math.abs(x - WORLD.runway.x);
  const rz = Math.abs(z - WORLD.runway.z);
  const flat = (1 - smoothstep(150, 280, rx)) * (1 - smoothstep(230, 330, rz));
  h = lerp(h, 2, Math.max(0, flat));
  // Below the coast the ground drops under the sea: full island height
  // inside ~900 m, sea floor at -26 m outside ~1400 m.
  return h * island - 26 * (1 - island);
}

function groundColor(x, z, h, slope) {
  const jitter = noise2(x * 0.11, z * 0.11, SEED + 29) * 0.05;
  const pick = (c) => [c[0] + jitter, c[1] + jitter, c[2] + jitter];
  if (h < 3.5) return pick(PALETTE.sand);
  if (slope > 0.55 || h > 150) return pick(PALETTE.volcanic);
  if (h > 95) return pick(PALETTE.rock);
  if (h > 55) return pick(PALETTE.grassDry);
  return pick(PALETTE.grass);
}

// The island as one flat-shaded grid mesh (109 x 109 vertices, ~23k triangles).
export function buildTerrainMesh() {
  const mesh = emptyMesh(0);
  const N = 109;
  const half = WORLD.half;
  const step = (half * 2) / (N - 1);
  const heights = new Float32Array(N * N);
  for (let j = 0; j < N; j += 1) {
    for (let i = 0; i < N; i += 1) {
      heights[j * N + i] = terrainHeight(-half + i * step, -half + j * step);
    }
  }
  const at = (i, j) => heights[clamp(j, 0, N - 1) * N + clamp(i, 0, N - 1)];
  for (let j = 0; j < N - 1; j += 1) {
    for (let i = 0; i < N - 1; i += 1) {
      const x0 = -half + i * step;
      const z0 = -half + j * step;
      const x1 = x0 + step;
      const z1 = z0 + step;
      const h00 = at(i, j);
      const h10 = at(i + 1, j);
      const h01 = at(i, j + 1);
      const h11 = at(i + 1, j + 1);
      const midH = (h00 + h10 + h01 + h11) / 4;
      const slope = Math.max(
        Math.abs(h10 - h00),
        Math.abs(h01 - h00),
        Math.abs(h11 - h10),
        Math.abs(h11 - h01),
      ) / step;
      const color = groundColor((x0 + x1) / 2, (z0 + z1) / 2, midH, slope);
      addTriangle(mesh, [x0, h00, z0], [x1, h10, z0], [x1, h11, z1], color);
      addTriangle(mesh, [x0, h00, z0], [x1, h11, z1], [x0, h01, z1], color);
    }
  }
  return mesh;
}

// The sea: one huge flat quad just below the coast, warm where the sun hits it.
export function buildSeaMesh() {
  const mesh = emptyMesh(0);
  const s = 4200;
  addQuad(
    mesh,
    [-s, WORLD.seaLevel, -s],
    [s, WORLD.seaLevel, -s],
    [s, WORLD.seaLevel, s],
    [-s, WORLD.seaLevel, s],
    PALETTE.sea,
  );
  return mesh;
}

// The runway: asphalt strip, white centre dashes and threshold bars, edge
// lines, and a row of amber approach lights. Everything sits just above the
// flattened ground so it never z-fights the terrain.
export function buildRunwayMeshes() {
  const strip = emptyMesh(0);
  const lights = emptyMesh(1);
  const r = WORLD.runway;
  const y = 2.6;
  const x0 = r.x - r.length / 2;
  const x1 = r.x + r.length / 2;
  const z0 = r.z - r.width / 2;
  const z1 = r.z + r.width / 2;
  addQuad(strip, [x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], PALETTE.runway);
  // Centre dashes down the strip.
  for (let x = x0 + 18; x < x1 - 18; x += 42) {
    addQuad(
      strip,
      [x, y + 0.15, r.z - 1.6],
      [x + 20, y + 0.15, r.z - 1.6],
      [x + 20, y + 0.15, r.z + 1.6],
      [x, y + 0.15, r.z + 1.6],
      PALETTE.runwayLine,
    );
  }
  // Threshold bars at both ends and edge lines along both sides.
  for (const xe of [x0 + 8, x1 - 8]) {
    addQuad(
      strip,
      [xe - 3, y + 0.15, z0 + 4],
      [xe + 3, y + 0.15, z0 + 4],
      [xe + 3, y + 0.15, z1 - 4],
      [xe - 3, y + 0.15, z1 - 4],
      PALETTE.runwayLine,
    );
  }
  for (const ze of [z0 + 2, z1 - 2]) {
    addQuad(
      strip,
      [x0 + 6, y + 0.15, ze - 0.8],
      [x1 - 6, y + 0.15, ze - 0.8],
      [x1 - 6, y + 0.15, ze + 0.8],
      [x0 + 6, y + 0.15, ze + 0.8],
      PALETTE.runwayLine,
    );
  }
  // Amber edge lights: small glowing posts along both edges, plus a green
  // threshold row and a red stop row so the strip reads at a glance.
  for (let x = x0 + 10; x <= x1 - 10; x += 38) {
    for (const ze of [z0 - 3, z1 + 3]) {
      addBox(lights, x, y + 1.2, ze, 1.6, 2.4, 1.6, [1.0, 0.72, 0.2]);
    }
  }
  for (let z = z0 + 6; z <= z1 - 6; z += 11) {
    addBox(lights, x0 - 6, y + 1.0, z, 1.4, 2.0, 1.4, [0.25, 1.0, 0.45]);
    addBox(lights, x1 + 6, y + 1.0, z, 1.4, 2.0, 1.4, [1.0, 0.25, 0.2]);
  }
  // A windsock mast and a low terminal hut beside the strip, for scale.
  addBox(strip, x1 + 26, y + 9, z1 + 26, 2, 18, 2, [0.75, 0.72, 0.68]);
  addBox(strip, x1 + 26, y + 19, z1 + 26, 9, 3, 3, PALETTE.planeOrange);
  addBox(strip, x0 - 34, y + 5, z1 + 30, 26, 10, 18, [0.82, 0.76, 0.66]);
  addBox(strip, x0 - 34, y + 11, z1 + 30, 28, 2, 20, PALETTE.planeOrange);
  return { strip, lights };
}

// The sun disc and its halo, hung low ahead of the flight path so the
// course flies into the sunset; plus a few flat warm clouds for depth.
export function buildSkyExtras(seed) {
  const sun = emptyMesh(1);
  const halo = emptyMesh(1);
  const clouds = emptyMesh(0.85);
  // Sun sits far ahead (+Z) and low, on the flight path's own line.
  const sunPos = [180, 190, 3400];
  const toDisc = (cx, cy, cz, r, segments, color, target) => {
    const ux = [1, 0, 0];
    const uy = [0, 1, 0];
    for (let i = 0; i < segments; i += 1) {
      const t0 = (i / segments) * Math.PI * 2;
      const t1 = ((i + 1) / segments) * Math.PI * 2;
      const p = (t) => [
        cx + (ux[0] * Math.cos(t) + uy[0] * Math.sin(t)) * r,
        cy + (ux[1] * Math.cos(t) + uy[1] * Math.sin(t)) * r,
        cz + (ux[2] * Math.cos(t) + uy[2] * Math.sin(t)) * r,
      ];
      addTriangle(target, [cx, cy, cz], p(t0), p(t1), color);
    }
  };
  // The halo sits 20 m behind the sun disc: coplanar discs z-fight and the
  // sun comes out with a pinwheel pattern.
  toDisc(sunPos[0], sunPos[1], sunPos[2], 150, 24, PALETTE.sun, sun);
  toDisc(sunPos[0], sunPos[1], sunPos[2] + 20, 320, 24, PALETTE.sunHalo, halo);
  // Clouds: seeded flat puffs high over the island, warm on their lit side.
  const next = (function rng() {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  })();
  for (let i = 0; i < 14; i += 1) {
    const cx = (next() - 0.5) * 3600;
    const cz = (next() - 0.5) * 3600 + 400;
    const cy = 420 + next() * 260;
    const w = 180 + next() * 260;
    const d = 60 + next() * 90;
    const shade = 0.92 + next() * 0.08;
    const col = [1.0 * shade, 0.82 * shade, 0.66 * shade];
    addQuad(clouds, [cx - w / 2, cy, cz - d / 2], [cx + w / 2, cy, cz - d / 2], [cx + w / 2, cy, cz + d / 2], [cx - w / 2, cy, cz + d / 2], col);
    addQuad(clouds, [cx - w / 3, cy + 14, cz - d / 3], [cx + w / 3, cy + 14, cz - d / 3], [cx + w / 3, cy + 14, cz + d / 3], [cx - w / 3, cy + 14, cz + d / 3], col);
  }
  return { sun, halo, clouds };
}
