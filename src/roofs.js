export function roofTriangles(points, wallHeight, roofHeight, shape) {
  if (shape === 'flat' || roofHeight <= 0 || points.length < 3) return [];
  const top = wallHeight + roofHeight;
  if (shape === 'gable') return gableTriangles(points, wallHeight, top);
  if (shape === 'pyramidal') return hippedTriangles(points, wallHeight, top, 0);
  return hippedTriangles(points, wallHeight, top, 0.25);
}

export function extrusionColors(groups, vertexCount, wallColor, roofColor) {
  const colors = new Float32Array(vertexCount * 3);
  for (let i = 0; i < vertexCount; i++) {
    colors[i * 3] = wallColor.r;
    colors[i * 3 + 1] = wallColor.g;
    colors[i * 3 + 2] = wallColor.b;
  }
  for (const group of groups) {
    if (group.materialIndex !== 0) continue;
    for (let i = group.start; i < group.start + group.count; i++) {
      colors[i * 3] = roofColor.r;
      colors[i * 3 + 1] = roofColor.g;
      colors[i * 3 + 2] = roofColor.b;
    }
  }
  return colors;
}

function centroid(points) {
  let x = 0;
  let z = 0;
  for (const p of points) {
    x += p.x;
    z += p.z;
  }
  return { x: x / points.length, z: z / points.length };
}

function bounds(points) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z);
    maxZ = Math.max(maxZ, p.z);
  }
  return { minX, maxX, minZ, maxZ };
}

function gableTriangles(points, base, top) {
  const b = bounds(points);
  const alongX = b.maxX - b.minX >= b.maxZ - b.minZ;
  const ridgeZ = (b.minZ + b.maxZ) / 2;
  const ridgeX = (b.minX + b.maxX) / 2;
  const ridge = (p) => (alongX ? [p.x, top, ridgeZ] : [ridgeX, top, p.z]);
  const triangles = [];
  for (let i = 0; i < points.length; i++) {
    const j = (i + 1) % points.length;
    const a = [points[i].x, base, points[i].z];
    const b = [points[j].x, base, points[j].z];
    const r1 = ridge(points[i]);
    const r2 = ridge(points[j]);
    triangles.push([a, b, r2]);
    if (r1[0] !== r2[0] || r1[2] !== r2[2]) triangles.push([a, r2, r1]);
  }
  return triangles;
}

function hippedTriangles(points, base, top, ratio) {
  const c = centroid(points);
  const ring = points.map((p) => ({ x: c.x + (p.x - c.x) * ratio, z: c.z + (p.z - c.z) * ratio }));
  const triangles = [];
  for (let i = 0; i < points.length; i++) {
    const j = (i + 1) % points.length;
    const a = [points[i].x, base, points[i].z];
    const b = [points[j].x, base, points[j].z];
    const t1 = [ring[i].x, top, ring[i].z];
    const t2 = [ring[j].x, top, ring[j].z];
    if (ratio === 0) triangles.push([a, b, t1]);
    else triangles.push([a, b, t2], [a, t2, t1]);
  }
  if (ratio > 0) {
    const first = [ring[0].x, top, ring[0].z];
    for (let i = 1; i < ring.length - 1; i++) {
      triangles.push([first, [ring[i].x, top, ring[i].z], [ring[i + 1].x, top, ring[i + 1].z]]);
    }
  }
  return triangles;
}
