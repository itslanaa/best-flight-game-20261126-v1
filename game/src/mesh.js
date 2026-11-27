// Mesh builders: every mesh is flat-shaded (one normal per face, vertices
// duplicated per triangle), so the low-poly look comes from the geometry
// itself, not from a texture. A mesh is { positions, colors, normals,
// indices, emissive }: positions/normals are flat xyz arrays, colors are
// flat rgb arrays in 0..1, emissive 0 means lit, 1 means full-bright.
export function emptyMesh(emissive = 0) {
  return { positions: [], colors: [], normals: [], indices: [], emissive };
}

function pushVertex(mesh, p, c, n) {
  mesh.positions.push(p[0], p[1], p[2]);
  mesh.colors.push(c[0], c[1], c[2]);
  mesh.normals.push(n[0], n[1], n[2]);
  return mesh.positions.length / 3 - 1;
}

function faceNormal(a, b, c) {
  const ux = b[0] - a[0];
  const uy = b[1] - a[1];
  const uz = b[2] - a[2];
  const vx = c[0] - a[0];
  const vy = c[1] - a[1];
  const vz = c[2] - a[2];
  let nx = uy * vz - uz * vy;
  let ny = uz * vx - ux * vz;
  let nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz) || 1;
  nx /= len;
  ny /= len;
  nz /= len;
  return [nx, ny, nz];
}

// One triangle, all three corners the same colour.
export function addTriangle(mesh, a, b, c, color) {
  const n = faceNormal(a, b, c);
  const i0 = pushVertex(mesh, a, color, n);
  const i1 = pushVertex(mesh, b, color, n);
  const i2 = pushVertex(mesh, c, color, n);
  mesh.indices.push(i0, i1, i2);
}

// One quad (two triangles), one colour, wound counter-clockwise from the front.
export function addQuad(mesh, a, b, c, d, color) {
  addTriangle(mesh, a, b, c, color);
  addTriangle(mesh, a, c, d, color);
}

// An axis-aligned box centred at (cx, cy, cz) with size (sx, sy, sz).
export function addBox(mesh, cx, cy, cz, sx, sy, sz, color) {
  const x0 = cx - sx / 2;
  const x1 = cx + sx / 2;
  const y0 = cy - sy / 2;
  const y1 = cy + sy / 2;
  const z0 = cz - sz / 2;
  const z1 = cz + sz / 2;
  addQuad(mesh, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], color); // top
  addQuad(mesh, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], color); // bottom
  addQuad(mesh, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], color); // front (+z)
  addQuad(mesh, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], color); // back (-z)
  addQuad(mesh, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], color); // right
  addQuad(mesh, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], color); // left
}

// A lofted tube: `sections` are { z, radius, color } rings of `radial`
// points around the z axis; each ring's colour paints its band of faces.
export function addLoft(mesh, sections, radial) {
  for (let s = 0; s < sections.length - 1; s += 1) {
    const a = sections[s];
    const b = sections[s + 1];
    for (let i = 0; i < radial; i += 1) {
      const t0 = (i / radial) * Math.PI * 2;
      const t1 = ((i + 1) / radial) * Math.PI * 2;
      const p = (t, sec) => [Math.cos(t) * sec.radius, Math.sin(t) * sec.radius * 0.82, sec.z];
      addQuad(mesh, p(t0, a), p(t1, a), p(t1, b), p(t0, b), a.color);
    }
  }
  // Nose cap: a fan closing the first ring toward its centre point.
  const first = sections[0];
  const tip = [0, 0, first.z + first.radius * 1.1];
  for (let i = 0; i < radial; i += 1) {
    const t0 = (i / radial) * Math.PI * 2;
    const t1 = ((i + 1) / radial) * Math.PI * 2;
    const p = (t) => [Math.cos(t) * first.radius, Math.sin(t) * first.radius * 0.82, first.z];
    addTriangle(mesh, tip, p(t1), p(t0), first.color);
  }
}

// A flat disc in the xy plane at height z, radius r, `segments` triangles.
export function addDisc(mesh, z, r, segments, color) {
  const centre = [0, 0, z];
  for (let i = 0; i < segments; i += 1) {
    const t0 = (i / segments) * Math.PI * 2;
    const t1 = ((i + 1) / segments) * Math.PI * 2;
    addTriangle(
      mesh,
      centre,
      [Math.cos(t0) * r, Math.sin(t0) * r, z],
      [Math.cos(t1) * r, Math.sin(t1) * r, z],
      color,
    );
  }
}

// A torus (a ring course marker): `radius` to the tube centre, `tube` the
// tube radius, lying in the xy plane so the plane flies through its hole.
export function torusMesh(radius, tube, color, emissive) {
  const mesh = emptyMesh(emissive);
  const around = 28;
  const tubeSeg = 10;
  const point = (u, v) => {
    const cu = Math.cos(u);
    const su = Math.sin(u);
    const cv = Math.cos(v);
    const sv = Math.sin(v);
    return [(radius + tube * cv) * cu, (radius + tube * cv) * su, tube * sv];
  };
  for (let i = 0; i < around; i += 1) {
    const u0 = (i / around) * Math.PI * 2;
    const u1 = ((i + 1) / around) * Math.PI * 2;
    for (let j = 0; j < tubeSeg; j += 1) {
      const v0 = (j / tubeSeg) * Math.PI * 2;
      const v1 = ((j + 1) / tubeSeg) * Math.PI * 2;
      addQuad(mesh, point(u0, v0), point(u1, v0), point(u1, v1), point(u0, v1), color);
    }
  }
  return mesh;
}

// A sphere shell used for the sky dome: vertex colours grade from the
// horizon colour at the equator to the zenith colour at the top.
export function skyDomeMesh(radius, topColor, horizonColor, segments = 24, rings = 10) {
  const mesh = emptyMesh(1);
  for (let r = 0; r < rings; r += 1) {
    const p0 = (r / rings) * (Math.PI / 2);
    const p1 = ((r + 1) / rings) * (Math.PI / 2);
    for (let s = 0; s < segments; s += 1) {
      const a0 = (s / segments) * Math.PI * 2;
      const a1 = ((s + 1) / segments) * Math.PI * 2;
      const at = (phi, theta) => [
        radius * Math.cos(phi) * Math.cos(theta),
        radius * Math.sin(phi),
        radius * Math.cos(phi) * Math.sin(theta),
      ];
      const mix = (phi) => {
        const t = Math.sin(phi);
        return [
          horizonColor[0] + (topColor[0] - horizonColor[0]) * t,
          horizonColor[1] + (topColor[1] - horizonColor[1]) * t,
          horizonColor[2] + (topColor[2] - horizonColor[2]) * t,
        ];
      };
      const c0 = mix(p0);
      const c1 = mix(p1);
      // Two triangles per cell, each corner coloured by its own ring.
      addTriangle(mesh, at(p0, a0), at(p1, a0), at(p1, a1), c0);
      addTriangle(mesh, at(p0, a0), at(p1, a1), at(p0, a1), c1);
    }
  }
  return mesh;
}
