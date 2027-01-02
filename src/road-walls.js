import { ribbonSegments } from './road.js';
import { elevationOf } from './levels.js';

function halfWidthOf(road) {
  const width = Number(road.style?.width);
  return (Number.isFinite(width) && width > 0 ? width : 5) / 2;
}

function triangleAreaSquared(a, b, c) {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const abz = b.z - a.z;
  const acx = c.x - a.x;
  const acy = c.y - a.y;
  const acz = c.z - a.z;
  const x = aby * acz - abz * acy;
  const y = abz * acx - abx * acz;
  const z = abx * acy - aby * acx;
  return x * x + y * y + z * z;
}

export function quadTriangles(quad) {
  const triangles = [[quad[0], quad[1], quad[2]], [quad[0], quad[2], quad[3]]];
  return triangles.filter(([a, b, c]) => {
    if (Math.abs(a.y - b.y) <= 1e-9 && Math.abs(a.y - c.y) <= 1e-9) return false;
    return triangleAreaSquared(a, b, c) > 1e-12;
  }).flat();
}

function wallSections(roads, baseY, groundY) {
  const sections = [];
  for (const road of roads) {
    const fallbackElevation = elevationOf(road);
    for (const { a, b, aElevation, bElevation } of ribbonSegments(road.points || [], halfWidthOf(road))) {
      const aY = baseY + (Number.isFinite(aElevation) ? aElevation : fallbackElevation);
      const bY = baseY + (Number.isFinite(bElevation) ? bElevation : fallbackElevation);
      for (const side of ['left', 'right']) {
        if (aY >= groundY && bY >= groundY) continue;
        const aPoint = a[side];
        const bPoint = b[side];
        let bottomA = { x: aPoint.x, y: aY, z: aPoint.z };
        let bottomB = { x: bPoint.x, y: bY, z: bPoint.z };
        if (aY >= groundY || bY >= groundY) {
          const t = (groundY - aY) / (bY - aY);
          const crossing = {
            x: aPoint.x + (bPoint.x - aPoint.x) * t,
            z: aPoint.z + (bPoint.z - aPoint.z) * t,
          };
          if (aY >= groundY) bottomA = { ...crossing, y: groundY };
          else bottomB = { ...crossing, y: groundY };
        }
        sections.push({ road, side, a: bottomA, b: bottomB });
      }
    }
  }
  return sections;
}

export function retainingWallQuads(roads, baseY = 0.3, groundY = 0) {
  return wallSections(roads, baseY, groundY).map(({ side, a, b }) => {
    const topA = { x: a.x, y: groundY, z: a.z };
    const topB = { x: b.x, y: groundY, z: b.z };
    return side === 'left' ? [a, b, topB, topA] : [a, topA, topB, b];
  });
}

export function retainingWallSegments(roads, baseY = 0.3, groundY = 0) {
  return wallSections(roads, baseY, groundY).map(({ road, a, b }) => ({
    road,
    a: { x: a.x, z: a.z },
    b: { x: b.x, z: b.z },
  }));
}
