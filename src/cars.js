export const CAR_SHAPES = {
  compact: { length: 3.8, width: 1.7, height: 1.45, cabin: 0.42 },
  sedan: { length: 4.4, width: 1.8, height: 1.4, cabin: 0.45 },
  suv: { length: 4.7, width: 1.9, height: 1.75, cabin: 0.5 },
  van: { length: 5.2, width: 2, height: 2.1, cabin: 0.62 },
};

export const CAR_COLORS = [0xd32f2f, 0x1565c0, 0xf9a825, 0x455a64, 0xeceff1, 0x2e7d32, 0x6a1b9a];

const ROTATIONS = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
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

function findPosition(points, box, random, placed, margin) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const x = box.minX + random() * (box.maxX - box.minX);
    const z = box.minZ + random() * (box.maxZ - box.minZ);
    if (!pointInPolygon(x, z, points) || distanceToEdges(x, z, points) < margin) continue;
    if (placed.some((point) => Math.hypot(point.x - x, point.z - z) < 3.5)) continue;
    return { x, z };
  }
  return null;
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
    const maximum = Math.max(1, Math.min(12, Math.floor(areaSize / 50)));
    const count = 1 + Math.floor(random() * maximum);
    const shapeOffset = Math.floor(random() * SHAPES.length);
    const colorOffset = Math.floor(random() * CAR_COLORS.length);
    const placed = [];
    for (let index = 0; index < count; index++) {
      const position = findPosition(points, box, random, placed, 2) || findPosition(points, box, random, placed, 0.5);
      if (!position) continue;
      placed.push(position);
      const shape = SHAPES[(shapeOffset + index) % SHAPES.length];
      const color = CAR_COLORS[(colorOffset + index * 3) % CAR_COLORS.length];
      cars.push({
        model: 'car',
        type: 'amenity',
        value: 'car',
        name: 'Voiture générée',
        shape,
        color,
        x: position.x,
        z: position.z,
        rotation: ROTATIONS[Math.floor(random() * ROTATIONS.length)],
        tags: { amenity: 'parking', generated: 'car', shape, colour: colourTag(color) },
      });
    }
  });
  return cars;
}
