export const PEDESTRIAN_RADIUS = 0.35;

function polygonOf(building) {
  return building?.points || building || [];
}

export function pointInPolygon(x, z, points) {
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

export function isPositionBlocked(position, buildings = [], radius = PEDESTRIAN_RADIUS) {
  return buildings.some((building) => {
    const points = polygonOf(building);
    if (points.length < 3) return false;
    return pointInPolygon(position.x, position.z, points) || distanceToEdges(position.x, position.z, points) < radius;
  });
}

export function findFreePosition(start, buildings = [], radius = PEDESTRIAN_RADIUS) {
  if (!isPositionBlocked(start, buildings, radius)) return { x: start.x, z: start.z };
  for (let distance = 1; distance <= 64; distance *= 2) {
    for (let index = 0; index < 16; index++) {
      const angle = (index / 16) * Math.PI * 2;
      const candidate = { x: start.x + Math.cos(angle) * distance, z: start.z + Math.sin(angle) * distance };
      if (!isPositionBlocked(candidate, buildings, radius)) return candidate;
    }
  }
  return { x: start.x, z: start.z };
}

export function resolveBuildingCollisions(current, proposed, buildings = [], radius = PEDESTRIAN_RADIUS) {
  if (!isPositionBlocked(proposed, buildings, radius)) return proposed;
  if (isPositionBlocked(current, buildings, radius)) return findFreePosition(current, buildings, radius);
  const horizontal = { x: proposed.x, z: current.z };
  if (!isPositionBlocked(horizontal, buildings, radius)) return horizontal;
  const vertical = { x: current.x, z: proposed.z };
  if (!isPositionBlocked(vertical, buildings, radius)) return vertical;
  return { x: current.x, z: current.z };
}
