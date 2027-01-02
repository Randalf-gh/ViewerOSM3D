import { PEDESTRIAN_RADIUS } from './collisions.js';

const EPSILON = 1e-9;

function distanceToSegment(position, a, b) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const lengthSquared = dx * dx + dz * dz;
  if (lengthSquared <= EPSILON) return Math.hypot(position.x - a.x, position.z - a.z);
  const t = Math.max(0, Math.min(1, ((position.x - a.x) * dx + (position.z - a.z) * dz) / lengthSquared));
  return Math.hypot(position.x - (a.x + t * dx), position.z - (a.z + t * dz));
}

function segmentsIntersect(a, b, c, d) {
  const rx = b.x - a.x;
  const rz = b.z - a.z;
  const sx = d.x - c.x;
  const sz = d.z - c.z;
  const denominator = rx * sz - rz * sx;
  if (Math.abs(denominator) <= EPSILON) return false;
  const t = ((c.x - a.x) * sz - (c.z - a.z) * sx) / denominator;
  const u = ((c.x - a.x) * rz - (c.z - a.z) * rx) / denominator;
  return t >= -EPSILON && t <= 1 + EPSILON && u >= -EPSILON && u <= 1 + EPSILON;
}

function blocked(position, walls, radius) {
  return walls.some((wall) => distanceToSegment(position, wall.a, wall.b) < radius);
}

function crossesWall(current, proposed, walls) {
  return walls.some((wall) => segmentsIntersect(current, proposed, wall.a, wall.b));
}

export function resolveTunnelCollisions(current, proposed, walls = [], currentElevation = 0, options = {}) {
  const {
    radius = PEDESTRIAN_RADIUS,
    currentOnRoad = true,
    proposedOnRoad = currentOnRoad,
    proposedElevation = currentElevation,
    groundY = 0.05,
  } = options;
  const currentLevel = Number.isFinite(currentElevation) ? currentElevation : 0;
  const proposedLevel = Number.isFinite(proposedElevation) ? proposedElevation : currentLevel;
  const currentHeight = currentLevel + (currentOnRoad ? 0.3 : 0);
  const proposedHeight = proposedLevel + (proposedOnRoad ? 0.3 : 0);
  if (Math.min(currentHeight, proposedHeight) > groundY) return proposed;
  if (!crossesWall(current, proposed, walls) && !blocked(proposed, walls, radius)) return proposed;
  const horizontal = { x: proposed.x, z: current.z };
  if (!crossesWall(current, horizontal, walls) && !blocked(horizontal, walls, radius)) return horizontal;
  const vertical = { x: current.x, z: proposed.z };
  if (!crossesWall(current, vertical, walls) && !blocked(vertical, walls, radius)) return vertical;
  return current;
}
