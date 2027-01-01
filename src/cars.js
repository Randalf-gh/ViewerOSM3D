export const CAR_SHAPES = {
  compact: { length: 3.8, width: 1.7, height: 1.45, cabin: 0.42 },
  sedan: { length: 4.4, width: 1.8, height: 1.4, cabin: 0.45 },
  suv: { length: 4.7, width: 1.9, height: 1.75, cabin: 0.5 },
  van: { length: 5.2, width: 2, height: 2.1, cabin: 0.62 },
};

export const CAR_COLORS = [0xd32f2f, 0x1565c0, 0xf9a825, 0x455a64, 0xeceff1, 0x2e7d32, 0x6a1b9a];

const SHAPES = Object.keys(CAR_SHAPES);

function hashSeed(value) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function randomFrom(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let value = seed;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function polygonArea(points) {
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const next = points[(i + 1) % points.length];
    area += points[i].x * next.z - next.x * points[i].z;
  }
  return Math.abs(area) / 2;
}

function pointInPolygon(x, z, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i];
    const b = points[j];
    const intersects = (a.z > z) !== (b.z > z) && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x;
    if (intersects) inside = !inside;
  }
  return inside;
}

function distanceToEdges(x, z, points) {
  let minimum = Infinity;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const lengthSquared = dx * dx + dz * dz;
    const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / lengthSquared));
    minimum = Math.min(minimum, Math.hypot(x - (a.x + t * dx), z - (a.z + t * dz)));
  }
  return minimum;
}

function bounds(points) {
  return points.reduce((result, point) => ({
    minX: Math.min(result.minX, point.x),
    maxX: Math.max(result.maxX, point.x),
    minZ: Math.min(result.minZ, point.z),
    maxZ: Math.max(result.maxZ, point.z),
  }), { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity });
}

function inwardNormal(a, b, points) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const length = Math.hypot(dx, dz);
  if (length < 1e-6) return null;
  const normal = { x: -dz / length, z: dx / length };
  const midpoint = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
  let best = null;
  for (const candidate of [normal, { x: -normal.x, z: -normal.z }]) {
    const x = midpoint.x + candidate.x * 2.5;
    const z = midpoint.z + candidate.z * 2.5;
    if (!pointInPolygon(x, z, points)) continue;
    const clearance = distanceToEdges(x, z, points);
    if (!best || clearance > best.clearance) best = { ...candidate, clearance };
  }
  return best ? { x: best.x, z: best.z } : null;
}

export function carFits(x, z, rotation, shape, points) {
  const cosine = Math.cos(rotation);
  const sine = Math.sin(rotation);
  const corners = [
    [-shape.width / 2, -shape.length / 2],
    [shape.width / 2, -shape.length / 2],
    [shape.width / 2, shape.length / 2],
    [-shape.width / 2, shape.length / 2],
  ];
  return corners.every(([localX, localZ]) => {
    const worldX = x + localX * cosine + localZ * sine;
    const worldZ = z - localX * sine + localZ * cosine;
    return pointInPolygon(worldX, worldZ, points) && distanceToEdges(worldX, worldZ, points) >= 0.25;
  });
}

function rowCandidates(points, shapeOffset) {
  const candidates = [];
  let serial = 0;
  for (let index = 0; index < points.length; index++) {
    const a = points[index];
    const b = points[(index + 1) % points.length];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const length = Math.hypot(dx, dz);
    if (length < 7) continue;
    const inward = inwardNormal(a, b, points);
    if (!inward) continue;
    const outward = { x: -inward.x, z: -inward.z };
    const rotation = Math.atan2(outward.x, outward.z);
    const direction = { x: dx / length, z: dz / length };
    for (let distance = 2.5; distance <= length - 2.5; distance += 2.6) {
      const shapeName = SHAPES[(shapeOffset + serial) % SHAPES.length];
      serial++;
      const shape = CAR_SHAPES[shapeName];
      const offset = shape.length / 2 + 0.35;
      const x = a.x + direction.x * distance + inward.x * offset;
      const z = a.z + direction.z * distance + inward.z * offset;
      if (!carFits(x, z, rotation, shape, points)) continue;
      candidates.push({ x, z, rotation, shape: shapeName });
    }
  }
  return candidates;
}

function shuffle(values, random) {
  for (let index = values.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [values[index], values[other]] = [values[other], values[index]];
  }
  return values;
}

function colourTag(color) {
  return `#${color.toString(16).padStart(6, '0')}`;
}

export function generateCars(areas = []) {
  const cars = [];
  areas.forEach((area, areaIndex) => {
    const points = area.points || [];
    if (points.length < 3) return;
    const areaSize = polygonArea(points);
    if (areaSize < 20) return;
    const box = bounds(points);
    if (box.maxX - box.minX < 4 || box.maxZ - box.minZ < 4) return;
    const seed = hashSeed(`${areaIndex}:${points.map((point) => `${point.x.toFixed(2)},${point.z.toFixed(2)}`).join(';')}`);
    const random = randomFrom(seed);
    const shapeOffset = Math.floor(random() * SHAPES.length);
    const colorOffset = Math.floor(random() * CAR_COLORS.length);
    const candidates = shuffle(rowCandidates(points, shapeOffset), random);
    if (candidates.length === 0) return;
    const maximum = Math.max(1, Math.min(12, Math.floor(areaSize / 50)));
    const occupancy = 0.45 + random() * 0.35;
    const target = Math.min(maximum, Math.max(1, Math.floor(candidates.length * occupancy)));
    const placed = [];
    let selected = 0;
    for (const candidate of candidates) {
      if (selected >= target) break;
      if (placed.some((point) => Math.hypot(point.x - candidate.x, point.z - candidate.z) < 2.4)) continue;
      const color = CAR_COLORS[(colorOffset + selected * 3) % CAR_COLORS.length];
      cars.push({
        model: 'car',
        type: 'amenity',
        value: 'car',
        name: 'Voiture générée',
        shape: candidate.shape,
        color,
        x: candidate.x,
        z: candidate.z,
        rotation: candidate.rotation,
        tags: { amenity: 'parking', generated: 'car', parking: 'perpendicular', shape: candidate.shape, colour: colourTag(color) },
      });
      placed.push(candidate);
      selected++;
    }
  });
  return cars;
}
