import { ribbonSegments } from './road.js';
import { elevationOf } from './levels.js';

function halfWidthOf(road) {
  const width = Number(road.style?.width);
  return (Number.isFinite(width) && width > 0 ? width : 5) / 2;
}

export function quadTriangles(quad) {
  return [quad[0], quad[1], quad[2], quad[0], quad[2], quad[3]];
}

export function retainingWallQuads(roads, baseY = 0.3, groundY = 0) {
  const quads = [];
  for (const road of roads) {
    const roadY = baseY + elevationOf(road);
    if (roadY >= groundY) continue;
    for (const { a, b } of ribbonSegments(road.points || [], halfWidthOf(road))) {
      for (const side of ['left', 'right']) {
        const aPoint = a[side];
        const bPoint = b[side];
        const bottomA = { x: aPoint.x, y: roadY, z: aPoint.z };
        const bottomB = { x: bPoint.x, y: roadY, z: bPoint.z };
        const topA = { x: aPoint.x, y: groundY, z: aPoint.z };
        const topB = { x: bPoint.x, y: groundY, z: bPoint.z };
        quads.push(side === 'left' ? [bottomA, bottomB, topB, topA] : [bottomA, topA, topB, bottomB]);
      }
    }
  }
  return quads;
}
