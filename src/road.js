function segmentNormal(a, b) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const length = Math.hypot(dx, dz);
  if (length < 1e-6) return null;
  return { x: -dz / length, z: dx / length };
}

function offset(point, normal, halfWidth, scale = 1) {
  const distance = halfWidth * scale;
  return {
    left: { x: point.x + normal.x * distance, z: point.z + normal.z * distance },
    right: { x: point.x - normal.x * distance, z: point.z - normal.z * distance },
  };
}

function offsetAt(points, index, halfWidth) {
  const point = points[index];
  const previous = index > 0 ? segmentNormal(points[index - 1], point) : null;
  const next = index < points.length - 1 ? segmentNormal(point, points[index + 1]) : null;
  if (!previous && !next) return null;
  if (!previous) return offset(point, next, halfWidth);
  if (!next) return offset(point, previous, halfWidth);

  const nx = previous.x + next.x;
  const nz = previous.z + next.z;
  const length = Math.hypot(nx, nz);
  if (length < 1e-6) return offset(point, next, halfWidth);
  const normal = { x: nx / length, z: nz / length };
  const dot = normal.x * next.x + normal.z * next.z;
  if (dot < 0.2) return offset(point, next, halfWidth);
  return offset(point, normal, halfWidth, 1 / Math.max(dot, 0.35));
}

export function ribbonSegments(points, halfWidth) {
  const clean = points.filter((point, index) => index === 0 || Math.hypot(point.x - points[index - 1].x, point.z - points[index - 1].z) >= 1e-6);
  const offsets = clean.map((_, index) => offsetAt(clean, index, halfWidth));
  const segments = [];
  for (let index = 0; index < clean.length - 1; index++) {
    if (offsets[index] && offsets[index + 1]) segments.push({ a: offsets[index], b: offsets[index + 1] });
  }
  return segments;
}
