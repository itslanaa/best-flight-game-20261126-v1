// The aircraft: a low-poly prop plane built from a lofted fuselage, thin
// box wings and tail, a dark canopy, a spinning prop disc and tiny nav
// lights. Model space: forward is +Z, up is +Y, about 14 m nose to tail.
// Colours are the livery: cream fuselage, orange wings and tail.
import { PALETTE } from './config.js';
import { emptyMesh, addBox, addLoft } from './mesh.js';

export function buildPlaneMeshes() {
  const body = emptyMesh(0);
  // Fuselage loft: orange nose, cream middle, orange tail.
  addLoft(
    body,
    [
      { z: 7.2, radius: 0.55, color: PALETTE.planeOrange },
      { z: 4.5, radius: 1.05, color: PALETTE.planeOrange },
      { z: 0.5, radius: 1.25, color: PALETTE.planeCream },
      { z: -4.5, radius: 0.85, color: PALETTE.planeCream },
      { z: -7.0, radius: 0.30, color: PALETTE.planeOrange },
    ],
    8,
  );
  // Canopy: dark glass over the front cockpit, kept low and narrow so the
  // cockpit camera looks over it instead of at a wall of glass.
  addBox(body, 0, 0.95, 3.1, 1.2, 0.6, 2.4, PALETTE.canopy);
  // Main wings, orange with cream tips; tailplane and fin to match.
  addBox(body, 0, 0.05, 0.6, 16.0, 0.28, 2.7, PALETTE.planeOrange);
  addBox(body, -8.4, 0.05, 0.6, 1.4, 0.30, 2.7, PALETTE.planeCream);
  addBox(body, 8.4, 0.05, 0.6, 1.4, 0.30, 2.7, PALETTE.planeCream);
  addBox(body, 0, 0.25, -6.3, 5.6, 0.22, 1.7, PALETTE.planeOrange);
  addBox(body, 0, 1.15, -6.4, 0.24, 2.3, 1.8, PALETTE.planeOrange);
  // Propeller hub and two blades, kept as their own mesh so the renderer
  // can spin them: a static vertical blade dead-centre fills the cockpit
  // view like a black monolith. A blur disc was tried and removed: even
  // dark and faint, a solid disc reads as a balloon glued to the nose.
  addBox(body, 0, 0, 7.5, 0.7, 0.7, 0.9, [0.2, 0.2, 0.22]);
  const blades = emptyMesh(0);
  addBox(blades, 0, 1.7, 7.4, 0.32, 3.4, 0.18, [0.16, 0.16, 0.18]);
  addBox(blades, 1.7, 0, 7.4, 3.4, 0.32, 0.18, [0.16, 0.16, 0.18]);
  // Fixed gear: two legs and wheels under the wings.
  addBox(body, -2.2, -1.25, 1.4, 0.3, 1.1, 0.3, [0.2, 0.2, 0.22]);
  addBox(body, 2.2, -1.25, 1.4, 0.3, 1.1, 0.3, [0.2, 0.2, 0.22]);
  addBox(body, -2.2, -1.85, 1.4, 0.5, 0.9, 0.9, [0.12, 0.12, 0.14]);
  addBox(body, 2.2, -1.85, 1.4, 0.5, 0.9, 0.9, [0.12, 0.12, 0.14]);
  // Nav lights: red left, green right, white tail — full-bright.
  const lights = emptyMesh(1);
  addBox(lights, -8.9, 0.05, 0.6, 0.5, 0.4, 0.5, [1.0, 0.15, 0.1]);
  addBox(lights, 8.9, 0.05, 0.6, 0.5, 0.4, 0.5, [0.15, 1.0, 0.3]);
  addBox(lights, 0, 0.3, -7.2, 0.4, 0.4, 0.4, [1.0, 1.0, 0.9]);
  return { body, blades, lights };
}

// Forward vector for a heading (radians, 0 = +Z) and pitch (radians, +up).
export function forwardVector(heading, pitch) {
  return [
    Math.sin(heading) * Math.cos(pitch),
    Math.sin(pitch),
    Math.cos(heading) * Math.cos(pitch),
  ];
}
