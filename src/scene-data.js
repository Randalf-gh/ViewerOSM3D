import { isClosedWay } from './parser.js';
import { roadStyle, railStyle, wayCategory, poiInfo } from './catalog.js';
import { buildingSpec } from './buildings.js';
import { fenceSpec, hedgeSpec } from './barriers.js';
import { generateCars } from './cars.js';
import { connectRoadIntersections } from './road.js';
import { connectRoadLevels } from './road-levels.js';
import { wayLevel } from './levels.js';

export function makeProjector(nodes) {
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLon = Infinity;
  let maxLon = -Infinity;
  for (const n of nodes.values()) {
    minLat = Math.min(minLat, n.lat);
    maxLat = Math.max(maxLat, n.lat);
    minLon = Math.min(minLon, n.lon);
    maxLon = Math.max(maxLon, n.lon);
  }
  if (!isFinite(minLat) || !isFinite(minLon)) throw new Error('Aucun nœud trouvé dans le fichier.');
  const lat0 = (minLat + maxLat) / 2;
  const lon0 = (minLon + maxLon) / 2;
  const kLat = 111320;
  const kLon = 111320 * Math.cos((lat0 * Math.PI) / 180);
  return {
    lat0,
    lon0,
    project: (lat, lon) => ({ x: (lon - lon0) * kLon, z: -(lat - lat0) * kLat }),
  };
}

export function joinRings(refLists) {
  const segments = refLists.map((r) => r.slice());
  const rings = [];
  while (segments.length > 0) {
    let ring = segments.shift();
    let progressed = true;
    while (progressed) {
      progressed = false;
      for (let i = 0; i < segments.length; i++) {
        const s = segments[i];
        const first = ring[0];
        const last = ring[ring.length - 1];
        if (last === s[0]) ring.push(...s.slice(1));
        else if (last === s[s.length - 1]) ring.push(...s.slice(0, -1).reverse());
        else if (first === s[s.length - 1]) ring.unshift(...s.slice(0, -1));
        else if (first === s[0]) ring.unshift(...s.slice(1).reverse());
        else continue;
        segments.splice(i, 1);
        progressed = true;
        break;
      }
    }
    if (ring[0] !== ring[ring.length - 1]) ring.push(ring[0]);
    if (ring.length >= 4) rings.push(ring);
  }
  return rings;
}

export function buildSceneData(osm) {
  const { project } = makeProjector(osm.nodes);
  const pointOf = (ref) => {
    const n = osm.nodes.get(ref);
    return n ? project(n.lat, n.lon) : null;
  };
  const data = { buildings: [], roads: [], rails: [], water: [], green: [], other: [], fences: [], hedges: [], parking: [], cars: [], pois: [] };
  const toPoints = (refs) => {
    const pts = refs.map(pointOf);
    return pts.some((p) => p === null) ? null : pts;
  };
  const buildingRelationRoles = new Map();
  for (const rel of osm.relations) {
    if (rel.tags.type !== 'building') continue;
    for (const m of rel.members) {
      if (m.type === 'way' && (m.role === 'outline' || m.role === 'part')) buildingRelationRoles.set(m.ref, m.role);
    }
  }
  for (const [wayId, way] of osm.ways) {
    if (buildingRelationRoles.has(wayId)) continue;
    if (way.refs.length < 2) continue;
    const category = wayCategory(way.tags);
    if (category === null) continue;
    const pts = toPoints(way.refs);
    if (pts === null) continue;
    const level = wayLevel(way.tags);
    if (category === 'fence') data.fences.push({ points: pts, ...fenceSpec(way.tags) });
    else if (category === 'hedge') data.hedges.push({ points: pts, ...hedgeSpec(way.tags) });
    else if (category === 'road') data.roads.push({ points: pts, style: roadStyle(way.tags), ...level });
    else if (category === 'rail') data.rails.push({ points: pts, style: railStyle(way.tags), ...level });
    else if (!isClosedWay(way.refs)) continue;
    else if (category === 'building') {
      const poly = pts.slice(0, -1);
      data.buildings.push({ points: poly, ...buildingSpec(way.tags, poly) });
    } else if (category === 'water') data.water.push(pts.slice(0, -1));
    else if (category === 'green') data.green.push(pts.slice(0, -1));
    else if (category === 'parking') {
      const poly = pts.slice(0, -1);
      data.other.push(poly);
      data.parking.push({ points: poly, tags: { ...way.tags } });
    } else data.other.push(pts.slice(0, -1));
  }
  for (const rel of osm.relations) {
    if (rel.tags.type === 'building') {
      for (const m of rel.members) {
        if (m.type !== 'way' || m.role !== 'part') continue;
        const way = osm.ways.get(m.ref);
        if (!way || !isClosedWay(way.refs)) continue;
        const pts = toPoints(way.refs);
        if (pts === null) continue;
        const poly = pts.slice(0, -1);
        data.buildings.push({ points: poly, ...buildingSpec({ ...rel.tags, ...way.tags }, poly) });
      }
      continue;
    }
    if (rel.tags.type !== 'multipolygon') continue;
    const category = wayCategory(rel.tags);
    if (category === null || category === 'road' || category === 'rail' || category === 'fence' || category === 'hedge') continue;
    const outerRefs = rel.members
      .filter((m) => m.type === 'way' && (m.role === 'outer' || m.role === ''))
      .map((m) => osm.ways.get(m.ref))
      .filter((w) => w && w.refs.length >= 2)
      .map((w) => w.refs);
    for (const ring of joinRings(outerRefs)) {
      const pts = toPoints(ring);
      if (pts === null) continue;
      const poly = pts.slice(0, -1);
      if (category === 'building') data.buildings.push({ points: poly, ...buildingSpec(rel.tags, poly) });
      else if (category === 'water') data.water.push(poly);
      else if (category === 'green') data.green.push(poly);
      else if (category === 'parking') {
        data.other.push(poly);
        data.parking.push({ points: poly, tags: { ...rel.tags } });
      } else data.other.push(poly);
    }
  }
  for (const node of osm.nodes.values()) {
    const info = poiInfo(node.tags);
    if (info === null) continue;
    const p = project(node.lat, node.lon);
    data.pois.push({ x: p.x, z: p.z, ...info, ...wayLevel(node.tags), tags: { ...node.tags } });
  }
  data.roads = connectRoadIntersections(data.roads);
  const roadCount = data.roads.length;
  const leveledWays = connectRoadLevels([...data.roads, ...data.rails]);
  data.roads = leveledWays.slice(0, roadCount);
  data.rails = leveledWays.slice(roadCount);
  data.cars = generateCars(data.parking);
  data.stats = {
    buildings: data.buildings.length,
    roads: data.roads.length + data.rails.length,
    water: data.water.length,
    green: data.green.length,
    other: data.other.length,
    fences: data.fences.length,
    hedges: data.hedges.length,
    pois: data.pois.length,
  };
  return data;
}
