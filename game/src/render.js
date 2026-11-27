// The renderer: hand-written WebGL, one shader program, no libraries.
// Flat-shaded coloured vertices, one directional sun, distance fog in the
// warm haze colour, and full-bright meshes (emissive) for the sky, the sun
// and the lights. No face culling: the sky dome is viewed from inside.
// Matrices are written by hand; the model matrix for the plane is
// translate * yaw * pitch * roll, in that order.
import { VIEW, WORLD, PALETTE, ringAt } from './config.js';
import { skyDomeMesh } from './mesh.js';
import {
  buildTerrainMesh,
  buildSeaMesh,
  buildRunwayMeshes,
  buildSkyExtras,
} from './terrain.js';
import { buildPlaneMeshes, forwardVector } from './plane.js';
import { torusMesh } from './mesh.js';

const VERT = `
attribute vec3 aPos;
attribute vec3 aColor;
attribute vec3 aNormal;
uniform mat4 uProj;
uniform mat4 uView;
uniform mat4 uModel;
varying vec3 vColor;
varying vec3 vNormal;
varying float vDist;
void main() {
  vec4 world = uModel * vec4(aPos, 1.0);
  vec4 view = uView * world;
  vDist = -view.z;
  vColor = aColor;
  vNormal = mat3(uModel) * aNormal;
  gl_Position = uProj * view;
}
`;

const FRAG = `
precision mediump float;
uniform vec3 uSunDir;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
uniform float uEmissive;
varying vec3 vColor;
varying vec3 vNormal;
varying float vDist;
void main() {
  vec3 color = vColor;
  if (uEmissive < 0.9) {
    vec3 n = normalize(vNormal);
    float diff = max(dot(n, uSunDir), 0.0);
    float light = 0.52 + 0.48 * diff;
    color = vColor * light;
    color = mix(color, color * vec3(1.05, 0.82, 0.62) + vec3(0.02, 0.0, 0.0), uEmissive);
  }
  if (uEmissive < 0.9) {
    float f = smoothstep(uFogNear, uFogFar, vDist);
    color = mix(color, uFogColor, f);
  }
  gl_FragColor = vec4(color, 1.0);
}
`;

function identity() {
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}

function multiply(a, b) {
  const out = new Array(16).fill(0);
  for (let c = 0; c < 4; c += 1) {
    for (let r = 0; r < 4; r += 1) {
      let sum = 0;
      for (let k = 0; k < 4; k += 1) sum += a[k * 4 + r] * b[c * 4 + k];
      out[c * 4 + r] = sum;
    }
  }
  return out;
}

function perspective(fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY / 2);
  const nf = 1 / (near - far);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
}

function normalize3(v) {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

function lookAt(eye, center, up) {
  const f = normalize3([center[0] - eye[0], center[1] - eye[1], center[2] - eye[2]]);
  const s = normalize3([
    f[1] * up[2] - f[2] * up[1],
    f[2] * up[0] - f[0] * up[2],
    f[0] * up[1] - f[1] * up[0],
  ]);
  const u = [s[1] * f[2] - s[2] * f[1], s[2] * f[0] - s[0] * f[2], s[0] * f[1] - s[1] * f[0]];
  return [
    s[0], u[0], -f[0], 0,
    s[1], u[1], -f[1], 0,
    s[2], u[2], -f[2], 0,
    -(s[0] * eye[0] + s[1] * eye[1] + s[2] * eye[2]),
    -(u[0] * eye[0] + u[1] * eye[1] + u[2] * eye[2]),
    f[0] * eye[0] + f[1] * eye[1] + f[2] * eye[2],
    1,
  ];
}

function translate(x, y, z) {
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
}

function rotX(a) {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1];
}

function rotY(a) {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1];
}

function rotZ(a) {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}

function scale(s) {
  return [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1];
}

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(`shader compile: ${gl.getShaderInfoLog(shader)}`);
  }
  return shader;
}

function toBuffer(gl, mesh) {
  const pos = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, pos);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.positions), gl.STATIC_DRAW);
  const col = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, col);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.colors), gl.STATIC_DRAW);
  const nor = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, nor);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.normals), gl.STATIC_DRAW);
  return { mesh, pos, col, nor, count: mesh.positions.length / 3 };
}

export function createRenderer(canvas) {
  const gl = canvas.getContext('webgl', { antialias: true, preserveDrawingBuffer: true });
  if (!gl) throw new Error('WebGL is not available in this browser');
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERT));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(`program link: ${gl.getProgramInfoLog(program)}`);
  }
  gl.useProgram(program);
  const loc = {
    proj: gl.getUniformLocation(program, 'uProj'),
    view: gl.getUniformLocation(program, 'uView'),
    model: gl.getUniformLocation(program, 'uModel'),
    sunDir: gl.getUniformLocation(program, 'uSunDir'),
    fogColor: gl.getUniformLocation(program, 'uFogColor'),
    fogNear: gl.getUniformLocation(program, 'uFogNear'),
    fogFar: gl.getUniformLocation(program, 'uFogFar'),
    emissive: gl.getUniformLocation(program, 'uEmissive'),
    pos: gl.getAttribLocation(program, 'aPos'),
    color: gl.getAttribLocation(program, 'aColor'),
    normal: gl.getAttribLocation(program, 'aNormal'),
  };
  gl.enable(gl.DEPTH_TEST);
  gl.disable(gl.CULL_FACE);
  gl.clearColor(PALETTE.skyHorizon[0], PALETTE.skyHorizon[1], PALETTE.skyHorizon[2], 1);
  gl.viewport(0, 0, VIEW.width, VIEW.height);

  // The whole scene, built once from the seeded world.
  // A fine dome (40 segments, 16 rings) so the golden-hour gradient reads
  // as a smooth dusk sky, not as a few hard flat triangles.
  const dome = toBuffer(gl, skyDomeMesh(3600, PALETTE.skyTop, PALETTE.skyMid, 40, 16));
  const extras = buildSkyExtras(20261127);
  const sun = toBuffer(gl, extras.sun);
  const halo = toBuffer(gl, extras.halo);
  const clouds = toBuffer(gl, extras.clouds);
  const sea = toBuffer(gl, buildSeaMesh());
  const terrain = toBuffer(gl, buildTerrainMesh());
  const runway = buildRunwayMeshes();
  const strip = toBuffer(gl, runway.strip);
  const runwayLights = toBuffer(gl, runway.lights);
  const plane = buildPlaneMeshes();
  const planeBody = toBuffer(gl, plane.body);
  const planeBlades = toBuffer(gl, plane.blades);
  const planeLights = toBuffer(gl, plane.lights);
  const rings = [];
  for (let i = 0; i < WORLD.ringCount; i += 1) {
    rings.push(toBuffer(gl, torusMesh(WORLD.ringRadius, 1.7, PALETTE.ringGold, 0.55)));
  }
  const proj = perspective((55 * Math.PI) / 180, VIEW.width / VIEW.height, 0.5, 8000);
  const sunDir = normalize3([0.22, 0.30, 0.92]);

  function draw(buffered, model) {
    const { mesh, pos, col, nor, count } = buffered;
    gl.uniformMatrix4fv(loc.model, false, new Float32Array(model));
    gl.uniform1f(loc.emissive, mesh.emissive);
    gl.bindBuffer(gl.ARRAY_BUFFER, pos);
    gl.enableVertexAttribArray(loc.pos);
    gl.vertexAttribPointer(loc.pos, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, col);
    gl.enableVertexAttribArray(loc.color);
    gl.vertexAttribPointer(loc.color, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, nor);
    gl.enableVertexAttribArray(loc.normal);
    gl.vertexAttribPointer(loc.normal, 3, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, count);
  }

  // Camera per mode. Chase rides behind and above the plane; cockpit sits
  // in the pilot's seat; chaseLow is the low valley / landing framing.
  function cameraFor(state, camera) {
    const fwd = forwardVector(state.heading, state.pitch * 0.5);
    if (camera === 'cockpit') {
      // Sit just behind the canopy, high enough to see over the nose: the
      // canopy top is at +1.5 m, so the eye at +2.4 m looks over it, not
      // through it, and the nose fills only the bottom of the frame.
      const eye = [
        state.x + Math.sin(state.heading) * 1.2,
        state.y + 2.7,
        state.z + Math.cos(state.heading) * 1.2,
      ];
      const fwdFull = forwardVector(state.heading, state.pitch);
      const center = [state.x + fwdFull[0] * 80, state.y + fwdFull[1] * 80 - 2, state.z + fwdFull[2] * 80];
      return { eye, center };
    }
    const dist = camera === 'chaseLow' ? 23 : 26;
    const lift = camera === 'chaseLow' ? 4.6 : 7.2;
    const eye = [state.x - fwd[0] * dist, state.y + lift, state.z - fwd[2] * dist];
    const center = [state.x + fwd[0] * 38, state.y + fwd[1] * 38 + 1, state.z + fwd[2] * 38];
    return { eye, center };
  }

  function render(state, camera) {
    const { eye, center } = cameraFor(state, camera);
    const view = lookAt(eye, center, [0, 1, 0]);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(loc.proj, false, new Float32Array(proj));
    gl.uniformMatrix4fv(loc.view, false, new Float32Array(view));
    gl.uniform3fv(loc.sunDir, new Float32Array(sunDir));
    gl.uniform3fv(loc.fogColor, new Float32Array(PALETTE.fog));
    gl.uniform1f(loc.fogNear, 480);
    gl.uniform1f(loc.fogFar, 2600);
    // Sky dome first, glued to the camera, depth off so it never occludes.
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    draw(dome, translate(eye[0], eye[1], eye[2]));
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    draw(halo, identity());
    draw(sun, identity());
    draw(clouds, identity());
    draw(sea, identity());
    draw(terrain, identity());
    draw(strip, identity());
    draw(runwayLights, identity());
    // Rings: the next one on the course pulses gently so the eye finds
    // it at a glance; the flown ones stay gold behind the plane.
    for (let i = 0; i < rings.length; i += 1) {
      const ring = ringAt(i);
      const pulse = i === state.rings ? 1 + 0.05 * Math.sin(state.time * 3) : 1;
      const model = multiply(translate(ring.x, ring.y, ring.z), scale(pulse));
      draw(rings[i], model);
    }
    // The plane, yawed, pitched and rolled around its own centre.
    const model = multiply(
      translate(state.x, state.y, state.z),
      multiply(rotY(state.heading), multiply(rotX(state.pitch), rotZ(state.roll))),
    );
    draw(planeBody, model);
    // The prop spins with flight time (a fixed angle in a scripted shot,
    // so the same shot always stages the same blades). In the cockpit view
    // the blades sit dead-centre across the windscreen as a black bar, so
    // they are not drawn there — the nose and the instruments carry it.
    if (camera !== 'cockpit') {
      const spin = multiply(model, rotZ(state.time * 18));
      draw(planeBlades, spin);
    }
    draw(planeLights, model);
  }

  return { render, gl };
}
