import { elevationOf } from './levels.js';

export const RAMP_LENGTH = 20;
const LINK_EPSILON = 1e-6;

function endpoint(road, side) {
  const points = road.points || [];
  return side === 'start' ? points[0] : points[points.length - 1];
}

function endpointLinks(roads) {
  const groups = new Map();
  roads.forEach((road, roadIndex) => {
    for (const side of ['start', 'end']) {
      const point = endpoint(road, side);
      if (!point) continue;
      const key = `${point.x.toFixed(6)},${point.z.toFixed(6)}`;
      if (!groups.has(key)) groups.set(key, { entries: [], roadIndices: new Set(), elevation: -Infinity });
      const group = groups.get(key);
      const baseElevation = elevationOf(road);
      group.entries.push({ roadIndex, side, baseElevation });
      group.roadIndices.add(roadIndex);
      group.elevation = Math.max(group.elevation, baseElevation);
    }
  });
  const links = roads.map(() => ({ start: null, end: null }));
  for (const group of groups.values()) {
    if (group.roadIndices.size < 2) continue;
    for (const entry of group.entries) {
      if (Math.abs(entry.baseElevation - group.elevation) <= LINK_EPSILON) continue;
      links[entry.roadIndex][entry.side] = { elevation: group.elevation };
    }
  }
  return links;
}

function distancesAlong(points) {
  const distances = [0];
  for (let index = 1; index < points.length; index++) {
    distances.push(distances[index - 1] + Math.hypot(points[index].x - points[index - 1].x, points[index].z - points[index - 1].z));
  }
  return distances;
}

function rampValue(distance, length, linkedElevation, baseElevation) {
  const t = Math.max(0, Math.min(1, distance / length));
  return linkedElevation + (baseElevation - linkedElevation) * t;
}

export function connectRoadLevels(roads, rampLength = RAMP_LENGTH) {
  const links = endpointLinks(roads);
  if (!links.some((link) => link.start || link.end)) return roads;
  return roads.map((road, roadIndex) => {
    const link = links[roadIndex];
    if (!link.start && !link.end) return road;
    const points = road.points || [];
    const distances = distancesAlong(points);
    const total = distances[distances.length - 1] || 0;
    const baseElevation = elevationOf(road);
    const length = Math.min(Math.max(0, rampLength), total);
    return {
      ...road,
      points: points.map((point, index) => {
        const distance = distances[index];
        let elevation = baseElevation;
        if (total > 0 && length > 0) {
          if (link.start && link.end && total <= length * 2) {
            const midpoint = total / 2;
            if (distance <= midpoint) elevation = rampValue(distance, midpoint, link.start.elevation, baseElevation);
            else elevation = rampValue(total - distance, midpoint, link.end.elevation, baseElevation);
          } else {
            if (link.start && distance < length) elevation = rampValue(distance, length, link.start.elevation, baseElevation);
            if (link.end && total - distance < length) elevation = rampValue(total - distance, length, link.end.elevation, baseElevation);
          }
        }
        return { ...point, elevation };
      }),
    };
  });
}
