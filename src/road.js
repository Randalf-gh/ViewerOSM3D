import { parseLayer } from './levels.js';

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
    if (offsets[index] && offsets[index + 1]) segments.push({ a: offsets[index], b: offsets[index + 1], aElevation: clean[index].elevation, bElevation: clean[index + 1].elevation });
  }
  return segments;
}

const INTERSECTION_EPSILON = 1e-6;

function pointKey(point) {
  return `${point.x.toFixed(6)},${point.z.toFixed(6)}`;
}

function distanceToSegment(point, a, b) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const lengthSquared = dx * dx + dz * dz;
  const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.z - a.z) * dz) / lengthSquared));
  return Math.hypot(point.x - (a.x + t * dx), point.z - (a.z + t * dz));
}

function projectionT(point, a, b) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const lengthSquared = dx * dx + dz * dz;
  return lengthSquared === 0 ? 0 : ((point.x - a.x) * dx + (point.z - a.z) * dz) / lengthSquared;
}

function onSegment(point, a, b) {
  const t = projectionT(point, a, b);
  return t >= -INTERSECTION_EPSILON && t <= 1 + INTERSECTION_EPSILON && distanceToSegment(point, a, b) <= INTERSECTION_EPSILON;
}

function segmentIntersections(a, b, c, d) {
  const rx = b.x - a.x;
  const rz = b.z - a.z;
  const sx = d.x - c.x;
  const sz = d.z - c.z;
  const denominator = rx * sz - rz * sx;
  const qx = c.x - a.x;
  const qz = c.z - a.z;
  if (Math.abs(denominator) < INTERSECTION_EPSILON) {
    const candidates = [
      { point: a, t: 0, u: projectionT(a, c, d) },
      { point: b, t: 1, u: projectionT(b, c, d) },
      { point: c, t: projectionT(c, a, b), u: 0 },
      { point: d, t: projectionT(d, a, b), u: 1 },
    ];
    return candidates.filter(({ point, t, u }) => onSegment(point, a, b) && onSegment(point, c, d) && t >= -INTERSECTION_EPSILON && t <= 1 + INTERSECTION_EPSILON && u >= -INTERSECTION_EPSILON && u <= 1 + INTERSECTION_EPSILON);
  }
  const t = (qx * sz - qz * sx) / denominator;
  const u = (qx * rz - qz * rx) / denominator;
  if (t < -INTERSECTION_EPSILON || t > 1 + INTERSECTION_EPSILON || u < -INTERSECTION_EPSILON || u > 1 + INTERSECTION_EPSILON) return [];
  return [{
    point: { x: a.x + t * rx, z: a.z + t * rz },
    t: Math.max(0, Math.min(1, t)),
    u: Math.max(0, Math.min(1, u)),
  }];
}

function boxesOverlap(a, b, c, d) {
  return Math.max(a.x, b.x) >= Math.min(c.x, d.x) - INTERSECTION_EPSILON
    && Math.min(a.x, b.x) <= Math.max(c.x, d.x) + INTERSECTION_EPSILON
    && Math.max(a.z, b.z) >= Math.min(c.z, d.z) - INTERSECTION_EPSILON
    && Math.min(a.z, b.z) <= Math.max(c.z, d.z) + INTERSECTION_EPSILON;
}

function roadBounds(road) {
  return road.points.reduce((box, point) => ({
    minX: Math.min(box.minX, point.x),
    maxX: Math.max(box.maxX, point.x),
    minZ: Math.min(box.minZ, point.z),
    maxZ: Math.max(box.maxZ, point.z),
  }), { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity });
}

function boxesIntersect(a, b) {
  return a.maxX >= b.minX - INTERSECTION_EPSILON && a.minX <= b.maxX + INTERSECTION_EPSILON
    && a.maxZ >= b.minZ - INTERSECTION_EPSILON && a.minZ <= b.maxZ + INTERSECTION_EPSILON;
}

function roadLayer(road) {
  return parseLayer(road.layer);
}

function appendPoint(points, point, canonical, layer = 0) {
  const key = `${layer}:${pointKey(point)}`;
  const shared = canonical.get(key) || point;
  if (points.length > 0 && Math.hypot(points[points.length - 1].x - shared.x, points[points.length - 1].z - shared.z) <= INTERSECTION_EPSILON) {
    points[points.length - 1] = shared;
  } else {
    points.push(shared);
  }
}

export function connectRoadIntersections(roads) {
  if (roads.length < 2) return roads;
  const boxes = roads.map(roadBounds);
  const insertions = roads.map((road) => Array.from({ length: Math.max(0, road.points.length - 1) }, () => []));
  const canonical = new Map();
  let found = false;
  for (let first = 0; first < roads.length; first++) {
    for (let second = first + 1; second < roads.length; second++) {
      if (roadLayer(roads[first]) !== roadLayer(roads[second])) continue;
      if (!boxesIntersect(boxes[first], boxes[second])) continue;
      const aPoints = roads[first].points;
      const bPoints = roads[second].points;
      for (let aIndex = 0; aIndex < aPoints.length - 1; aIndex++) {
        for (let bIndex = 0; bIndex < bPoints.length - 1; bIndex++) {
          if (!boxesOverlap(aPoints[aIndex], aPoints[aIndex + 1], bPoints[bIndex], bPoints[bIndex + 1])) continue;
          for (const hit of segmentIntersections(aPoints[aIndex], aPoints[aIndex + 1], bPoints[bIndex], bPoints[bIndex + 1])) {
            const key = `${roadLayer(roads[first])}:${pointKey(hit.point)}`;
            if (!canonical.has(key)) canonical.set(key, { x: hit.point.x, z: hit.point.z });
            const point = canonical.get(key);
            insertions[first][aIndex].push({ t: hit.t, point });
            insertions[second][bIndex].push({ t: hit.u, point });
            found = true;
          }
        }
      }
    }
  }
  if (!found) return roads;
  return roads.map((road, roadIndex) => {
    const layer = roadLayer(road);
    const points = [road.points[0]];
    for (let index = 0; index < road.points.length - 1; index++) {
      const hits = [...insertions[roadIndex][index]].sort((a, b) => a.t - b.t);
      for (const hit of hits) appendPoint(points, hit.point, canonical, layer);
      appendPoint(points, road.points[index + 1], canonical, layer);
    }
    return { ...road, points };
  });
}
