import test from 'node:test';
import assert from 'node:assert/strict';
import { isClosedWay } from '../src/parser.js';
import { roadStyle, railStyle, wayCategory, poiInfo, poiModel, poiColour } from '../src/catalog.js';
import { parseHeight, parseColor, buildingColor, roofColor, roofShape, roofHeight, buildingSpec, DEFAULT_BUILDING_COLOR } from '../src/buildings.js';
import { roofTriangles, extrusionColors } from '../src/roofs.js';
import { makeProjector, joinRings, buildSceneData } from '../src/scene-data.js';
import { fenceSpec, hedgeSpec } from '../src/barriers.js';
import { ribbonSegments, connectRoadIntersections } from '../src/road.js';
import { connectRoadLevels } from '../src/road-levels.js';
import { quadTriangles, retainingWallQuads, retainingWallSegments } from '../src/road-walls.js';
import { resolveTunnelCollisions } from '../src/tunnel-collisions.js';
import { generateCars, carFits, CAR_SHAPES } from '../src/cars.js';
import { isPositionBlocked, resolveBuildingCollisions, findFreePosition } from '../src/collisions.js';
import { panSpeedForDistance, zoomSpeedForDistance, createConstantSpeedNavigation } from '../src/navigation.js';
import { isEvergreenTree, treeHeight, DEFAULT_TREE_HEIGHT } from '../src/trees.js';
import { createRandom, normalFromHeight } from '../src/procedural-textures.js';
import { EYE_HEIGHT, WALK_SPEED, MIN_WALK_SPEED, MAX_WALK_SPEED, PEDESTRIAN_FOV, movementDelta, lookAngles, fovAfterWheel, nearestRoadPoint, roadElevationAt, objectElevationAt, constrainToRoads, clampWalkSpeed, createPedestrianController, isEditableTarget } from '../src/pedestrian.js';
import { LAYER_HEIGHT, elevationOf, parseLayer, pointElevation, wayLevel } from '../src/levels.js';

test('isClosedWay', () => {
  assert.equal(isClosedWay(['1', '2', '1']), false);
  assert.equal(isClosedWay(['1', '2', '3', '1']), true);
});

test('wayCategory', () => {
  assert.equal(wayCategory({ barrier: 'fence' }), 'fence');
  assert.equal(wayCategory({ barrier: 'hedge' }), 'hedge');
  assert.equal(wayCategory({ barrier: 'wall' }), null);
  assert.equal(wayCategory({ building: 'yes' }), 'building');
  assert.equal(wayCategory({ building: 'no', landuse: 'grass' }), 'green');
  assert.equal(wayCategory({ natural: 'water' }), 'water');
  assert.equal(wayCategory({ highway: 'primary' }), 'road');
  assert.equal(wayCategory({ highway: 'construction' }), null);
  assert.equal(wayCategory({ railway: 'rail' }), 'rail');
  assert.equal(wayCategory({ amenity: 'parking' }), 'parking');
  assert.equal(wayCategory({ landuse: 'farmland' }), 'area');
  assert.equal(wayCategory({}), null);
});

test('roadStyle et poiInfo', () => {
  assert.equal(roadStyle('motorway').width, 14);
  assert.equal(roadStyle('unknown-road').width, 5);
  assert.equal(roadStyle({ highway: 'primary', width: '8.5 m', colour: '#123456' }).width, 8.5);
  assert.equal(roadStyle({ highway: 'primary', width: '8.5 m', colour: '#123456' }).color, 0x123456);
  assert.equal(roadStyle({ highway: 'primary', color: 'blue' }).color, 0x0000ff);
  assert.equal(roadStyle({ highway: 'primary', width: 'invalid', colour: 'invalid' }).width, 11);
  assert.equal(roadStyle({ highway: 'primary', width: 'invalid', colour: 'invalid' }).color, 0xf57c00);
  assert.equal(railStyle({ width: '2.5', color: 'red' }).width, 2.5);
  assert.equal(railStyle({ width: '2.5', color: 'red' }).color, 0xff0000);
  assert.equal(railStyle().width, 3);
  assert.equal(poiInfo({ amenity: 'cafe' }).color, 0xff9800);
  assert.equal(poiInfo({ shop: 'bakery', name: 'Boulangerie' }).name, 'Boulangerie');
  assert.equal(poiInfo({}), null);
  assert.equal(poiInfo({ building: 'yes' }), null);
});

test('niveaux : layer, tunnels et ponts', () => {
  assert.equal(LAYER_HEIGHT, 4);
  assert.equal(parseLayer(undefined), 0);
  assert.equal(parseLayer('-2'), -2);
  assert.equal(parseLayer('invalid'), 0);
  assert.equal(elevationOf({ layer: '-2' }), -8);
  assert.deepEqual(wayLevel({}), { layer: 0, elevation: 0, tunnel: false, bridge: false, structure: null });
  const tunnel = wayLevel({ tunnel: 'yes', layer: '-1' });
  assert.equal(tunnel.structure, 'tunnel');
  assert.equal(tunnel.elevation, -4);
  assert.equal(wayLevel({ tunnel: 'culvert' }).tunnel, true);
  assert.equal(wayLevel({ tunnel: 'no' }).tunnel, false);
  const bridge = wayLevel({ bridge: 'viaduct', layer: '2' });
  assert.equal(bridge.structure, 'bridge');
  assert.equal(bridge.elevation, 8);
  assert.equal(wayLevel({ bridge: 'no' }).bridge, false);
});

test('connectRoadLevels crée une rampe continue et ancre les objets dessus', () => {
  const ground = { points: [{ x: 0, z: 0 }, { x: 10, z: 0 }], elevation: 0, style: { width: 4 } };
  const lower = { points: [{ x: 10, z: 0 }, { x: 30, z: 0 }], elevation: -4, structure: 'tunnel', style: { width: 4 } };
  const roads = connectRoadLevels([ground, lower], 20);
  assert.equal(roads[1].points[0].elevation, 0);
  assert.equal(roads[1].points[1].elevation, -4);
  assert.equal(roadElevationAt({ x: 10, z: 0 }, roads, 0), 0);
  assert.ok(Math.abs(roadElevationAt({ x: 11, z: 0 }, roads, 0) + 0.2) < 1e-9);
  assert.equal(roadElevationAt({ x: 20, z: 0 }, roads, -4), -2);
  assert.equal(roadElevationAt({ x: 30, z: 0 }, roads, -4), -4);
  assert.equal(objectElevationAt({ x: 20, z: 0 }, roads), -2);
  assert.ok(Math.abs(objectElevationAt({ x: 11, z: 0 }, roads) + 0.2) < 1e-9);
  assert.equal(objectElevationAt({ x: 100, z: 100 }, [], -4), -4);
});

test('connectRoadLevels préserve les jointures et les altitudes canoniques', () => {
  const shared = { x: 10, z: 0 };
  const first = { points: [{ x: 0, z: 0 }, shared], elevation: 0, style: { width: 4 } };
  const second = { points: [shared, { x: 20, z: 0 }], elevation: 0, style: { width: 4 } };
  const lower = { points: [{ x: 0, z: 0 }, { x: 0, z: 10 }], elevation: -4, structure: 'tunnel', style: { width: 4 } };
  const roads = connectRoadLevels([first, second, lower], 20);
  assert.strictEqual(roads[0].points[1], roads[1].points[0]);
  assert.strictEqual(roads[0].points[0], roads[2].points[0]);
  assert.equal(pointElevation(roads[2].points[0], roads[2]), 0);
  assert.equal(pointElevation(roads[2].points[1], roads[2]), -4);
});

test('connectRoadLevels ne modifie pas les ways sans tunnel ou pont', () => {
  const ground = { points: [{ x: 0, z: 0 }, { x: 10, z: 0 }], elevation: 0, style: { width: 4 } };
  const lower = { points: [{ x: 10, z: 0 }, { x: 30, z: 0 }], elevation: -4, style: { width: 4 } };
  const roads = connectRoadLevels([ground, lower], 20);
  assert.strictEqual(roads[0], ground);
  assert.strictEqual(roads[1], lower);
});

test('ribbonSegments partage les points aux virages et ignore les doublons', () => {
  const segments = ribbonSegments([{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 10 }], 2);
  assert.equal(segments.length, 2);
  assert.strictEqual(segments[0].b, segments[1].a);
  assert.deepEqual(segments[0].b.left, { x: 8, z: 2 });
  assert.deepEqual(segments[0].b.right, { x: 12, z: -2 });
  assert.deepEqual(ribbonSegments([{ x: 0, z: 0 }, { x: 0, z: 0 }], 2), []);
});

test('retainingWallQuads dessine les murs des routes sous le sol', () => {
  const road = { points: [{ x: 0, z: 0 }, { x: 10, z: 0 }], style: { width: 4 }, elevation: -4 };
  const quads = retainingWallQuads([road], 0.3, 0.05);
  assert.equal(quads.length, 2);
  assert.equal(quads[0][0].z, 2);
  assert.equal(quads[1][0].z, -2);
  for (const quad of quads) {
    assert.equal(quad.length, 4);
    assert.equal(quadTriangles(quad).length, 6);
    assert.strictEqual(quadTriangles(quad)[3], quad[0]);
    assert.ok(quad.some((point) => Math.abs(point.y + 3.7) < 1e-9));
    assert.ok(quad.some((point) => point.y === 0.05));
  }
  assert.deepEqual(retainingWallQuads([{ ...road, elevation: 0 }], 0.3, 0.05), []);
});

test('murs de tunnel : rampe, ancrage et impossibilité de traverser', () => {
  const ramp = {
    points: [{ x: 0, z: 0, elevation: 0 }, { x: 10, z: 0, elevation: -4 }],
    style: { width: 4 },
    elevation: -4,
  };
  const quads = retainingWallQuads([ramp], 0.3, 0.05);
  assert.equal(quads.length, 2);
  assert.ok(quads.every((quad) => quad.some((point) => point.y === 0.05)));
  for (const quad of quads) {
    const triangles = quadTriangles(quad);
    assert.equal(triangles.length, 3);
    assert.ok(new Set(triangles.map((point) => point.y)).size > 1);
  }
  const road = { points: [{ x: 0, z: 0 }, { x: 10, z: 0 }], style: { width: 4 }, elevation: -4 };
  const walls = retainingWallSegments([road], 0.3, 0.05);
  const current = { x: 5, z: 0 };
  assert.deepEqual(resolveTunnelCollisions(current, { x: 5, z: 3 }, walls, -4), current);
  assert.deepEqual(resolveTunnelCollisions(current, { x: 6, z: 0 }, walls, -4), { x: 6, z: 0 });
  assert.deepEqual(resolveTunnelCollisions(current, { x: 5, z: 3 }, walls, 0), { x: 5, z: 3 });
  assert.deepEqual(resolveTunnelCollisions(current, { x: 5, z: 3 }, walls, 0, { currentOnRoad: false, proposedOnRoad: false, proposedElevation: -4 }), current);
  assert.deepEqual(resolveTunnelCollisions(current, { x: 5, z: 3 }, walls, 0, { currentOnRoad: true, proposedOnRoad: true, proposedElevation: 0 }), { x: 5, z: 3 });
});

test('connectRoadIntersections partage les points aux croisements', () => {
  const horizontal = { points: [{ x: 0, z: 0 }, { x: 10, z: 0 }] };
  const vertical = { points: [{ x: 5, z: -5 }, { x: 5, z: 5 }] };
  const connected = connectRoadIntersections([horizontal, vertical]);
  const horizontalIntersection = connected[0].points.find((point) => point.x === 5 && point.z === 0);
  const verticalIntersection = connected[1].points.find((point) => point.x === 5 && point.z === 0);
  assert.ok(horizontalIntersection);
  assert.strictEqual(horizontalIntersection, verticalIntersection);
  assert.equal(connected[0].points.length, 3);
  assert.equal(connected[1].points.length, 3);

  const first = { points: [{ x: 0, z: 0 }, { x: 5, z: 0 }] };
  const second = { points: [{ x: 5, z: 0 }, { x: 5, z: 5 }] };
  const endpoints = connectRoadIntersections([first, second]);
  assert.strictEqual(endpoints[0].points[1], endpoints[1].points[0]);
  assert.equal(endpoints[0].points.length, 2);
  assert.equal(endpoints[1].points.length, 2);
});

test('connectRoadIntersections ne fusionne pas les voies de niveaux différents', () => {
  const ground = { points: [{ x: 0, z: 0 }, { x: 10, z: 0 }], layer: 0, elevation: 0 };
  const bridge = { points: [{ x: 5, z: -5 }, { x: 5, z: 5 }], layer: 1, elevation: 4 };
  const connected = connectRoadIntersections([ground, bridge]);
  assert.equal(connected[0].points.length, 2);
  assert.equal(connected[1].points.length, 2);
  assert.equal(connected[0].points.some((point) => point.x === 5 && point.z === 0), false);
  assert.equal(connected[1].points.some((point) => point.x === 5 && point.z === 0), false);
});

test('generateCars place des voitures déterministes et variées dans un parking', () => {
  const area = { points: [{ x: 0, z: 0 }, { x: 40, z: 0 }, { x: 40, z: 40 }, { x: 0, z: 40 }] };
  const first = generateCars([area]);
  assert.deepEqual(generateCars([area]), first);
  assert.ok(first.length > 1);
  assert.ok(first.every((car) => car.model === 'car' && car.x >= 0 && car.x <= 40 && car.z >= 0 && car.z <= 40));
  assert.ok(first.every((car) => carFits(car.x, car.z, car.rotation, CAR_SHAPES[car.shape], area.points)));
  assert.ok(new Set(first.map((car) => car.shape)).size > 1);
  assert.ok(new Set(first.map((car) => car.color)).size > 1);
  assert.ok(first.every((car) => car.tags.parking === 'perpendicular'));
  assert.ok(first.every((car) => [0, Math.PI / 2, Math.PI, -Math.PI / 2].some((rotation) => Math.abs(car.rotation - rotation) < 1e-9)));
  assert.ok(first.every((car, index) => first.slice(0, index).every((other) => Math.hypot(car.x - other.x, car.z - other.z) >= 2.4)));
});

test('barrières : types, matériaux, hauteur et largeur', () => {
  assert.equal(fenceSpec({ fence_type: 'chain_link', height: '1', material: 'metal' }).type, 'chain_link');
  assert.equal(fenceSpec({ fence_type: 'chain_link', material: 'metal' }).color, 0x78909c);
  assert.equal(fenceSpec({ fence_type: 'panel', material: 'wood' }).color, 0x8d6e63);
  assert.equal(fenceSpec({ fence_type: 'concrete' }).color, 0xb0bec5);
  assert.equal(fenceSpec({ fence_type: 'inconnu' }).type, 'inconnu');
  assert.equal(fenceSpec({ height: '1' }).height, 1);
  assert.equal(hedgeSpec({ height: '2', width: '1.2', colour: '#00ff00' }).height, 2);
  assert.equal(hedgeSpec({ height: '2', width: '1.2', colour: '#00ff00' }).width, 1.2);
  assert.equal(hedgeSpec({ colour: '#00ff00' }).color, 0x00ff00);
});

test('poiModel reconnaît les éléments courants en 3D', () => {
  assert.equal(poiModel({ natural: 'tree' }).model, 'tree');
  assert.equal(poiModel({ amenity: 'bench' }).model, 'bench');
  assert.equal(poiModel({ information: 'board' }).model, 'informationBoard');
  assert.equal(poiModel({ amenity: 'post_box' }).model, 'postBox');
  assert.equal(poiModel({ emergency: 'fire_hydrant' }).model, 'fireHydrant');
  assert.equal(poiModel({ amenity: 'waste_basket' }).model, 'wasteBasket');
  assert.equal(poiModel({ highway: 'street_lamp' }).model, 'streetLamp');
  assert.equal(poiModel({ highway: 'bollard' }).model, 'bollard');
  assert.equal(poiModel({ barrier: 'bollard' }).model, 'bollard');
  assert.equal(poiInfo({ barrier: 'bollard' }).type, 'barrier');
  assert.equal(poiModel({ amenity: 'cafe' }), null);
  assert.equal(poiInfo({ natural: 'tree' }).model, 'tree');
  assert.equal(poiInfo({ amenity: 'bench' }).model, 'bench');
  assert.equal(poiInfo({ information: 'board' }).model, 'informationBoard');
  assert.equal(poiInfo({ tourism: 'information', information: 'board' }).model, 'informationBoard');
  assert.equal(poiInfo({ amenity: 'post_box', colour: 'blue' }).model, 'postBox');
  assert.equal(poiInfo({ amenity: 'cafe' }).model, null);
});

test('poiColour lit colour et color', () => {
  assert.equal(poiColour({ colour: 'blue' }), 0x0000ff);
  assert.equal(poiColour({ color: '#ff0000' }), 0xff0000);
  assert.equal(poiColour({ colour: 'invalid', color: 'red' }), 0xff0000);
  assert.equal(poiColour({}), null);
});

test('arbres : leaf_cycle et hauteur', () => {
  assert.equal(isEvergreenTree({ leaf_cycle: 'evergreen' }), true);
  assert.equal(isEvergreenTree({ leaf_cycle: ' Evergreen ' }), true);
  assert.equal(isEvergreenTree({ leaf_cycle: 'deciduous' }), false);
  assert.equal(isEvergreenTree({ leaf_cycle: 'mixed' }), false);
  assert.equal(isEvergreenTree({}), false);
  assert.equal(treeHeight({ height: '12' }), 12);
  assert.equal(treeHeight({ height: '12 m' }), 12);
  assert.equal(treeHeight({ est_height: '8.5' }), 8.5);
  assert.equal(treeHeight({ height: '12', est_height: '8' }), 12);
  assert.equal(treeHeight({ height: 'invalid', est_height: '8' }), 8);
  assert.equal(treeHeight({}), DEFAULT_TREE_HEIGHT);
  assert.equal(treeHeight({ height: '0' }), DEFAULT_TREE_HEIGHT);
});

test('navigation pan conserve la vitesse monde', () => {
  const height = 800;
  const fov = 50;
  const worldPerPixel = 2;
  for (const distance of [100, 1000]) {
    const speed = panSpeedForDistance(distance, height, fov, worldPerPixel);
    const targetDistance = distance * Math.tan((fov / 2) * Math.PI / 180);
    const worldForTenPixels = (2 * 10 * targetDistance / height) * speed;
    assert.ok(Math.abs(worldForTenPixels - worldPerPixel * 10) < 1e-9);
  }
});

test('navigation zoom conserve le pas monde', () => {
  const step = 10;
  for (const distance of [100, 1000]) {
    for (const deltaY of [-100, 100]) {
      const speed = zoomSpeedForDistance(distance, deltaY, step, 1, 0.5, Infinity);
      const normalizedDelta = Math.abs(deltaY) / 100;
      const scale = Math.pow(0.95, speed * normalizedDelta);
      const ratio = deltaY < 0 ? scale : 1 / scale;
      const expected = distance + (deltaY < 0 ? -step : step);
      assert.ok(Math.abs(distance * ratio - expected) < 1e-8);
    }
  }
  const speedAtMinDistance = zoomSpeedForDistance(1, -100, step, 1, 0.5, Infinity);
  assert.ok(Math.abs(Math.pow(0.95, speedAtMinDistance) - 0.5) < 1e-12);
});

test('navigation désactive le damping et met à jour les vitesses', () => {
  const previousWindow = globalThis.window;
  globalThis.window = { devicePixelRatio: 1 };
  const listeners = new Map();
  const domElement = {
    clientHeight: 800,
    addEventListener: (name, callback) => listeners.set(name, callback),
    removeEventListener: (name) => listeners.delete(name),
  };
  const controls = { target: {}, enableZoom: true, minDistance: 0, maxDistance: Infinity };
  let distance = 100;
  const camera = { fov: 50, position: { distanceTo: () => distance } };
  const navigation = createConstantSpeedNavigation(controls, camera, domElement, 1000);
  try {
    assert.equal(controls.enableDamping, false);
    assert.equal(controls.minDistance, 0.5);
    assert.ok(listeners.has('wheel'));
    const initialPanSpeed = controls.panSpeed;
    distance = 200;
    navigation.update();
    assert.ok(controls.panSpeed < initialPanSpeed);
    listeners.get('wheel')({ deltaY: -100 });
    assert.ok(Number.isFinite(controls.zoomSpeed));
    navigation.setSpan(2000);
    assert.ok(Number.isFinite(controls.panSpeed));
  } finally {
    navigation.dispose();
    assert.equal(listeners.size, 0);
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});

test('piéton : déplacements ASWD normalisés', () => {
  const forward = movementDelta(0, 1, 0, 2);
  assert.ok(Math.abs(forward.x) < 1e-9);
  assert.ok(Math.abs(forward.z + 2) < 1e-9);
  const strafe = movementDelta(0, 0, 1, 2);
  assert.ok(Math.abs(strafe.x - 2) < 1e-9);
  assert.ok(Math.abs(strafe.z) < 1e-9);
  const diagonal = movementDelta(0, 1, 1, 2);
  assert.ok(Math.abs(Math.hypot(diagonal.x, diagonal.z) - 2) < 1e-9);
  const left = movementDelta(Math.PI / 2, 1, 0, 2);
  assert.ok(Math.abs(left.x + 2) < 1e-9);
  assert.equal(isEditableTarget({ tagName: 'INPUT' }), true);
  assert.equal(isEditableTarget({ tagName: 'DIV' }), false);
});

test('piéton : vitesse réglable et bornée', () => {
  assert.equal(WALK_SPEED, 10);
  assert.equal(clampWalkSpeed(12), 12);
  assert.equal(clampWalkSpeed(0), MIN_WALK_SPEED);
  assert.equal(clampWalkSpeed(1000), MAX_WALK_SPEED);
  assert.equal(clampWalkSpeed('invalid'), WALK_SPEED);
});

test('piéton : regard souris et zoom molette', () => {
  const angles = lookAngles(0, 0, 100, -50);
  assert.ok(Math.abs(angles.yaw + 0.2) < 1e-9);
  assert.ok(Math.abs(angles.pitch - 0.1) < 1e-9);
  assert.ok(lookAngles(0, 1.4, 0, -1000).pitch <= Math.PI / 2);
  assert.equal(fovAfterWheel(70, -100), 68);
  assert.equal(fovAfterWheel(70, 100), 72);
  assert.equal(fovAfterWheel(20, -100), 20);
  assert.equal(fovAfterWheel(90, 100), 90);
  assert.equal(fovAfterWheel(70, 0), 70);
});

test('piéton : positionnement initial sur la rue', () => {
  const roads = [
    { points: [{ x: 0, z: 0 }, { x: 10, z: 0 }] },
    { points: [{ x: 0, z: 10 }, { x: 0, z: 20 }] },
  ];
  assert.deepEqual(nearestRoadPoint({ x: 5, z: 5 }, roads), { x: 5, z: 0 });
  assert.deepEqual(nearestRoadPoint({ x: 5, z: 5 }, []), { x: 5, z: 5 });
});

test('piéton : altitude de route et choix du niveau aux croisements', () => {
  const roads = [
    { points: [{ x: 0, z: 0 }, { x: 10, z: 0 }], style: { width: 4 }, elevation: 0 },
    { points: [{ x: 5, z: -5 }, { x: 5, z: 5 }], style: { width: 4 }, elevation: -4 },
    { points: [{ x: 5, z: -5 }, { x: 5, z: 5 }], style: { width: 4 }, elevation: 4 },
  ];
  assert.equal(roadElevationAt({ x: 5, z: 0 }, roads, 0), 0);
  assert.equal(roadElevationAt({ x: 5, z: 0 }, roads, -4), -4);
  assert.equal(roadElevationAt({ x: 5, z: 0 }, roads, 4), 4);
  assert.equal(roadElevationAt({ x: 5.2, z: 0.1 }, roads, -4), -4);
  assert.equal(roadElevationAt({ x: 5.2, z: 0.1 }, roads, 4), 4);
  assert.equal(objectElevationAt({ x: 5, z: 2 }, roads), -4);
  assert.equal(roadElevationAt({ x: 5, z: 0 }, [roads[1]]), -4);
  assert.equal(roadElevationAt({ x: 20, z: 20 }, roads, -4), 0);
});

test('piéton : déplacement contraint à l’emprise des rues', () => {
  const roads = [{ points: [{ x: 0, z: 0 }, { x: 10, z: 0 }], style: { width: 4 } }];
  assert.deepEqual(constrainToRoads({ x: 5, z: 1 }, roads), { x: 5, z: 1 });
  const constrained = constrainToRoads({ x: 5, z: 3 }, roads);
  assert.ok(Math.abs(constrained.x - 5) < 1e-9);
  assert.ok(Math.abs(constrained.z - 2) < 1e-9);
  assert.deepEqual(constrainToRoads({ x: 5, z: 3 }, []), { x: 5, z: 3 });
});

test('piéton : collisions avec les bâtiments et glissement le long des murs', () => {
  const building = { points: [{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 10 }, { x: 0, z: 10 }] };
  assert.equal(isPositionBlocked({ x: 5, z: 5 }, [building]), true);
  assert.equal(isPositionBlocked({ x: 5, z: -1 }, [building]), false);
  assert.equal(isPositionBlocked({ x: 5, z: -0.2 }, [building]), true);
  assert.deepEqual(resolveBuildingCollisions({ x: 5, z: -1 }, { x: 5, z: 1 }, [building]), { x: 5, z: -1 });
  assert.deepEqual(resolveBuildingCollisions({ x: -1, z: 5 }, { x: 1, z: 6 }, [building]), { x: -1, z: 6 });
  const free = findFreePosition({ x: 5, z: 5 }, [building]);
  assert.equal(isPositionBlocked(free, [building]), false);
});

test('piéton : contrôleur, marche, regard et sortie', () => {
  const previousWindow = globalThis.window;
  const previousDocument = globalThis.document;
  const windowListeners = new Map();
  const domListeners = new Map();
  globalThis.window = {
    addEventListener: (name, callback) => windowListeners.set(name, callback),
    removeEventListener: (name) => windowListeners.delete(name),
  };
  globalThis.document = { pointerLockElement: null, exitPointerLock: () => {} };
  const domElement = {
    addEventListener: (name, callback) => {
      if (!domListeners.has(name)) domListeners.set(name, []);
      domListeners.get(name).push(callback);
    },
    removeEventListener: (name, callback) => {
      domListeners.set(name, (domListeners.get(name) || []).filter((listener) => listener !== callback));
    },
  };
  const camera = {
    position: {
      x: 0,
      y: 0,
      z: 0,
      set(x, y, z) {
        this.x = x;
        this.y = y;
        this.z = z;
      },
    },
    rotation: { order: 'XYZ', x: 0, y: 0, z: 0 },
    fov: 50,
    updateProjectionMatrix() {
      this.projectionUpdated = true;
    },
  };
  const dispatch = (listeners, name, event) => {
    const callbacks = listeners.get(name) || [];
    for (const callback of Array.isArray(callbacks) ? callbacks : [callbacks]) callback(event);
  };
  const controller = createPedestrianController(camera, domElement);
  try {
    controller.enter({ position: { x: 0, z: 0 }, direction: { x: 0, y: 0, z: -1 }, roads: [{ points: [{ x: 0, z: 10 }, { x: 10, z: 10 }] }] });
    assert.equal(camera.position.z, 0);
    assert.equal(controller.isActive(), true);
    assert.equal(camera.position.y, EYE_HEIGHT);
    assert.equal(camera.fov, PEDESTRIAN_FOV);
    dispatch(windowListeners, 'keydown', { code: 'KeyW', target: null, preventDefault() {} });
    controller.update(1);
    assert.ok(Math.abs(camera.position.z + WALK_SPEED) < 1e-9);
    dispatch(windowListeners, 'keyup', { code: 'KeyW' });
    controller.update(1);
    assert.ok(Math.abs(camera.position.z + WALK_SPEED) < 1e-9);
    controller.setSpeed(12);
    dispatch(windowListeners, 'keydown', { code: 'KeyW', target: null, preventDefault() {} });
    controller.update(1);
    assert.ok(Math.abs(camera.position.z + (WALK_SPEED + 12)) < 1e-9);
    dispatch(windowListeners, 'keyup', { code: 'KeyW' });
    dispatch(domListeners, 'pointerdown', { clientX: 100, clientY: 100, button: 0 });
    dispatch(domListeners, 'pointermove', { clientX: 200, clientY: 50, buttons: 1 });
    assert.ok(Math.abs(camera.rotation.y + 0.2) < 1e-9);
    assert.ok(Math.abs(camera.rotation.x - 0.1) < 1e-9);
    dispatch(domListeners, 'pointerup', {});
    const fov = camera.fov;
    dispatch(domListeners, 'wheel', { deltaY: -100, preventDefault() {} });
    assert.equal(camera.fov, fov - 2);
    const building = { points: [{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 10 }, { x: 0, z: 10 }] };
    controller.enter({ position: { x: 5, z: -1 }, direction: { x: 0, y: 0, z: 1 }, buildings: [building] });
    dispatch(windowListeners, 'keydown', { code: 'KeyW', target: null, preventDefault() {} });
    controller.update(1);
    assert.ok(camera.position.z <= -0.35);
    dispatch(windowListeners, 'keyup', { code: 'KeyW' });
    const levelRoad = { points: [{ x: 0, z: 0 }, { x: 10, z: 0 }], style: { width: 4 }, elevation: -4 };
    controller.enter({ position: { x: 5, z: 0 }, direction: { x: 1, y: 0, z: 0 }, roads: [levelRoad] });
    assert.equal(camera.position.y, EYE_HEIGHT - 4);
    controller.setSpeed(WALK_SPEED);
    dispatch(windowListeners, 'keydown', { code: 'KeyW', target: null, preventDefault() {} });
    controller.update(0.25);
    assert.ok(camera.position.x > 5);
    assert.equal(camera.position.y, EYE_HEIGHT - 4);
    dispatch(windowListeners, 'keyup', { code: 'KeyW' });
    dispatch(windowListeners, 'keydown', { code: 'KeyD', target: null, preventDefault() {} });
    controller.update(0.5);
    assert.ok(camera.position.z < 2);
    dispatch(windowListeners, 'keyup', { code: 'KeyD' });
    const rampRoad = {
      points: [{ x: 0, z: 0, elevation: 0 }, { x: 20, z: 0, elevation: -4 }],
      style: { width: 4 },
      elevation: -4,
    };
    controller.enter({ position: { x: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 }, roads: [rampRoad] });
    assert.equal(camera.position.y, EYE_HEIGHT);
    dispatch(windowListeners, 'keydown', { code: 'KeyW', target: null, preventDefault() {} });
    controller.update(0.5);
    assert.ok(Math.abs(camera.position.y - (EYE_HEIGHT - 1)) < 1e-9);
    controller.update(0.5);
    assert.ok(Math.abs(camera.position.y - (EYE_HEIGHT - 2)) < 1e-9);
    dispatch(windowListeners, 'keyup', { code: 'KeyW' });
    controller.exit();
    assert.equal(controller.isActive(), false);
  } finally {
    controller.dispose();
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});

test('textures procédurales : aléa reproductible et normale plane', () => {
  const first = createRandom(42);
  const second = createRandom(42);
  assert.equal(first(), second());
  assert.equal(first(), second());
  const normal = normalFromHeight(new Float32Array(4).fill(0.5), 2, 2);
  assert.deepEqual([...normal.slice(0, 4)], [128, 128, 255, 255]);
});

test('parseHeight', () => {
  assert.equal(parseHeight({ height: '25' }), 25);
  assert.equal(parseHeight({ height: '25 m' }), 25);
  assert.equal(parseHeight({ 'building:levels': '3' }), 9);
  assert.equal(parseHeight({}), 8);
  assert.equal(parseHeight({ height: 'abc' }), 8);
});

test('parseColor', () => {
  assert.equal(parseColor('red', 0), 0xff0000);
  assert.equal(parseColor('BLUE', 0), 0x0000ff);
  assert.equal(parseColor('#f00', 0), 0xff0000);
  assert.equal(parseColor('#ff0000', 0), 0xff0000);
  assert.equal(parseColor('#ff000080', 0), 0xff0000);
  assert.equal(parseColor('rgb(1, 2, 3)', 0), 0x010203);
  assert.equal(parseColor('rgba(10,20,30,0.5)', 0), 0x0a141e);
  assert.equal(parseColor('passthrough', 0x123456), 0x123456);
  assert.equal(parseColor('', 0x123456), 0x123456);
});

test('buildingColor', () => {
  assert.equal(buildingColor({ 'building:color': '#ff0000' }), 0xff0000);
  assert.equal(buildingColor({ 'building:colour': 'blue' }), 0x0000ff);
  assert.equal(buildingColor({ 'building:color': '#ff0000', 'building:colour': 'blue' }), 0xff0000);
  assert.equal(buildingColor({}), DEFAULT_BUILDING_COLOR);
});

test('roofShape', () => {
  assert.equal(roofShape({}), 'flat');
  assert.equal(roofShape({ 'roof:shape': 'Flat' }), 'flat');
  assert.equal(roofShape({ 'roof:shape': 'gable' }), 'gable');
  assert.equal(roofShape({ 'roof:shape': 'mansard' }), 'gable');
  assert.equal(roofShape({ 'roof:shape': 'gambrel' }), 'gable');
  assert.equal(roofShape({ 'roof:shape': 'half-hipped' }), 'hipped');
  assert.equal(roofShape({ 'roof:shape': 'dome' }), 'hipped');
  assert.equal(roofShape({ 'roof:shape': 'onion' }), 'hipped');
  assert.equal(roofShape({ 'roof:shape': 'pyramidal' }), 'pyramidal');
  assert.equal(roofShape({ 'roof:shape': 'inconnu' }), 'hipped');
});

test('roofHeight', () => {
  assert.equal(roofHeight({ 'roof:height': '5' }, 10), 5);
  assert.equal(roofHeight({ 'roof:levels': '2' }, 10), 6);
  assert.equal(roofHeight({}, 12), 4);
  assert.equal(roofHeight({}, 3), 2);
  assert.equal(roofHeight({}, 100), 6);
});

const rect30 = [{ x: 0, z: 0 }, { x: 30, z: 0 }, { x: 30, z: 30 }, { x: 0, z: 30 }];

test('roofColor', () => {
  assert.equal(roofColor({ 'roof:color': '#00ff00', 'building:color': '#ff0000' }), 0x00ff00);
  assert.equal(roofColor({ 'roof:colour': 'blue', 'building:color': '#ff0000' }), 0x0000ff);
  assert.equal(roofColor({ 'building:color': '#ff0000' }), 0xff0000);
  assert.equal(roofColor({}), DEFAULT_BUILDING_COLOR);
});

test('buildingSpec', () => {
  const flat = buildingSpec({ height: '20' }, rect30);
  assert.deepEqual(flat, { color: DEFAULT_BUILDING_COLOR, roofColor: DEFAULT_BUILDING_COLOR, shape: 'flat', wallHeight: 20, roofHeight: 0 });
  const gable = buildingSpec({ height: '20', 'roof:height': '4', 'roof:shape': 'gable', 'building:color': '#ff0000' }, rect30);
  assert.deepEqual(gable, { color: 0xff0000, roofColor: 0xff0000, shape: 'gable', wallHeight: 16, roofHeight: 4 });
  const coloredRoof = buildingSpec({ height: '20', 'roof:height': '4', 'roof:shape': 'gable', 'building:color': '#ff0000', 'roof:color': '#0000ff' }, rect30);
  assert.equal(coloredRoof.color, 0xff0000);
  assert.equal(coloredRoof.roofColor, 0x0000ff);
  const estimated = buildingSpec({ height: '12', 'roof:shape': 'hipped' }, rect30);
  assert.equal(estimated.roofHeight, 6);
  assert.equal(estimated.wallHeight, 6);
});

test('extrusionColors colorie les caps en roofColor et les côtés en wallColor', () => {
  const groups = [{ start: 0, count: 6, materialIndex: 0 }, { start: 6, count: 12, materialIndex: 1 }];
  const wall = { r: 1, g: 0, b: 0 };
  const roof = { r: 0, g: 0, b: 1 };
  const colors = extrusionColors(groups, 18, wall, roof);
  assert.equal(colors.length, 54);
  for (let i = 0; i < 6; i++) {
    assert.equal(colors[i * 3], 0);
    assert.equal(colors[i * 3 + 2], 1);
  }
  for (let i = 6; i < 18; i++) {
    assert.equal(colors[i * 3], 1);
    assert.equal(colors[i * 3 + 2], 0);
  }
});

const rect = [{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 6 }, { x: 0, z: 6 }];

test('roofTriangles flat', () => {
  assert.deepEqual(roofTriangles(rect, 8, 3, 'flat'), []);
  assert.deepEqual(roofTriangles(rect, 8, 0, 'gable'), []);
});

test('roofTriangles gable produit une faisière et des pignons verticaux', () => {
  const tris = roofTriangles(rect, 8, 3, 'gable');
  assert.equal(tris.length, 6);
  const ys = tris.flat().map((v) => v[1]);
  assert.equal(Math.max(...ys), 11);
  assert.ok(ys.includes(8));
  const ridge = tris.flat().filter((v) => v[1] === 11);
  assert.ok(ridge.every((v) => v[2] === 3));
});

test('roofTriangles pyramidal converge vers le centroïde', () => {
  const tris = roofTriangles(rect, 8, 3, 'pyramidal');
  assert.equal(tris.length, 4);
  const tops = tris.flat().filter((v) => v[1] === 11);
  assert.ok(tops.length > 0);
  assert.ok(tops.every((v) => v[0] === 5 && v[2] === 3));
});

test('roofTriangles hipped a un petit faîtage plan', () => {
  const tris = roofTriangles(rect, 8, 3, 'hipped');
  assert.equal(tris.length, 10);
});

test('joinRings assemble les segments dans tous les sens', () => {
  assert.deepEqual(joinRings([['1', '2', '3'], ['3', '4', '5'], ['5', '6', '1']]), [['1', '2', '3', '4', '5', '6', '1']]);
  assert.deepEqual(joinRings([['1', '2', '3'], ['5', '4', '3'], ['5', '6', '1']]), [['1', '2', '3', '4', '5', '6', '1']]);
  assert.deepEqual(joinRings([['3', '4', '5'], ['1', '2', '3']]), [['1', '2', '3', '4', '5', '1']]);
  assert.deepEqual(joinRings([['2', '3', '4'], ['2', '1']]), [['1', '2', '3', '4', '1']]);
});

test('makeProjector centre et convertit en mètres', () => {
  const nodes = new Map([
    ['1', { lat: 48.85, lon: 2.35 }],
    ['2', { lat: 48.853, lon: 2.352 }],
  ]);
  const { project, lat0, lon0 } = makeProjector(nodes);
  assert.ok(Math.abs(lat0 - 48.8515) < 1e-9);
  assert.ok(Math.abs(lon0 - 2.351) < 1e-9);
  const p = project(48.85, 2.351);
  assert.ok(Math.abs(p.x) < 1e-9);
  assert.ok(Math.abs(p.z - 166.98) < 0.01);
});

function sampleOsm() {
  const node = (id, lat, lon, tags = {}) => [id, { lat, lon, tags }];
  const way = (id, refs, tags = {}) => [id, { refs, tags }];
  return {
    nodes: new Map([
      node('1', 48.85, 2.35, { amenity: 'cafe', name: 'Café Test', wheelchair: 'yes' }),
      node('2', 48.85, 2.351),
      node('3', 48.851, 2.351),
      node('4', 48.851, 2.35),
      node('5', 48.852, 2.35),
      node('6', 48.852, 2.351),
      node('7', 48.853, 2.351),
      node('8', 48.853, 2.35),
      node('9', 48.85, 2.352),
      node('101', 48.851, 2.352),
      node('102', 48.852, 2.352),
      node('103', 48.8515, 2.3505, { shop: 'bakery' }),
      node('104', 48.8505, 2.3505, { amenity: 'bench' }),
      node('105', 48.8505, 2.3515, { natural: 'tree' }),
      node('106', 48.8515, 2.3515, { emergency: 'fire_hydrant' }),
    ]),
    ways: new Map([
      way('100', ['2', '3', '4', '1', '2'], { building: 'yes', 'building:levels': '4', 'building:color': '#ff0000', 'roof:shape': 'gable', 'roof:color': '#ffff00' }),
      way('101', ['9', '101', '102'], { highway: 'primary' }),
      way('102', ['5', '6', '7', '8', '5'], { natural: 'water' }),
      way('103', ['4', '3', '6', '5', '4'], { leisure: 'park' }),
      way('104', ['1', '9'], { highway: 'footway' }),
      way('105', ['9', '102', '6', '3', '101', '9'], { landuse: 'farmland' }),
      way('106', ['5', '6', '7']),
      way('107', ['7', '8', '5']),
      way('108', ['1', '4', '3', '2', '1'], { building: 'yes', 'building:colour': 'blue', height: '10', 'roof:shape': 'flat' }),
      way('109', ['1', '2'], { barrier: 'fence', fence_type: 'chain_link', height: '1' }),
      way('110', ['2', '3'], { barrier: 'fence', fence_type: 'panel', material: 'wood' }),
      way('111', ['3', '4'], { barrier: 'hedge', height: '2' }),
      way('112', ['4', '5', '6', '4'], { barrier: 'hedge' }),
    ]),
    relations: [
      {
        members: [
          { type: 'way', ref: '106', role: 'outer' },
          { type: 'way', ref: '107', role: 'outer' },
        ],
        tags: { type: 'multipolygon', natural: 'water' },
      },
    ],
  };
}

test('buildSceneData catégorise et applique couleur et toit', () => {
  const data = buildSceneData(sampleOsm());
  assert.deepEqual(data.stats, { buildings: 2, roads: 2, water: 2, green: 1, other: 1, fences: 2, hedges: 2, pois: 5 });
  const [gable, flat] = data.buildings;
  assert.equal(gable.color, 0xff0000);
  assert.equal(gable.roofColor, 0xffff00);
  assert.equal(gable.shape, 'gable');
  assert.equal(gable.roofHeight, 6);
  assert.equal(gable.wallHeight, 6);
  assert.equal(gable.points.length, 4);
  assert.equal(flat.color, 0x0000ff);
  assert.equal(flat.roofColor, 0x0000ff);
  assert.equal(flat.shape, 'flat');
  assert.equal(flat.roofHeight, 0);
  assert.equal(flat.wallHeight, 10);
  assert.equal(data.roads[0].style.width, 11);
  assert.equal(data.fences.length, 2);
  assert.equal(data.fences[0].type, 'chain_link');
  assert.equal(data.fences[0].height, 1);
  assert.equal(data.fences[1].color, 0x8d6e63);
  assert.equal(data.hedges.length, 2);
  assert.equal(data.hedges[0].height, 2);
  assert.equal(data.hedges[1].width, 0.8);
  assert.ok(data.pois.some((p) => p.type === 'amenity' && p.name === 'Café Test'));
  assert.ok(data.pois.some((p) => p.type === 'shop'));
  assert.equal(data.pois.find((p) => p.type === 'amenity' && p.name === 'Café Test').model, null);
  assert.deepEqual(data.pois.find((p) => p.type === 'amenity' && p.name === 'Café Test').tags, { amenity: 'cafe', name: 'Café Test', wheelchair: 'yes' });
  assert.ok(data.pois.some((p) => p.model === 'bench'));
  assert.ok(data.pois.some((p) => p.model === 'tree'));
  assert.ok(data.pois.some((p) => p.model === 'fireHydrant'));
});

test('buildSceneData respecte les largeurs et couleurs OSM explicites', () => {
  const node = (id, lat, lon) => [id, { lat, lon, tags: {} }];
  const osm = {
    nodes: new Map([
      node('1', 48.85, 2.35),
      node('2', 48.85, 2.351),
      node('3', 48.851, 2.351),
    ]),
    ways: new Map([
      ['road', { refs: ['1', '2'], tags: { highway: 'primary', width: '8.5 m', colour: '#123456' } }],
      ['rail', { refs: ['2', '3'], tags: { railway: 'rail', width: '2.5', color: 'red' } }],
    ]),
    relations: [],
  };
  const data = buildSceneData(osm);
  assert.equal(data.roads[0].style.width, 8.5);
  assert.equal(data.roads[0].style.color, 0x123456);
  assert.equal(data.rails[0].style.width, 2.5);
  assert.equal(data.rails[0].style.color, 0xff0000);
});

test('buildSceneData détecte les parkings, les voitures et les panneaux', () => {
  const node = (id, lat, lon, tags = {}) => [id, { lat, lon, tags }];
  const osm = {
    nodes: new Map([
      node('1', 48.85, 2.35),
      node('2', 48.85, 2.351),
      node('3', 48.851, 2.351),
      node('4', 48.851, 2.35),
      node('5', 48.8505, 2.3505, { information: 'board', name: 'Panneau test' }),
    ]),
    ways: new Map([['parking', { refs: ['1', '2', '3', '4', '1'], tags: { amenity: 'parking' } }]]),
    relations: [],
  };
  const data = buildSceneData(osm);
  assert.equal(data.parking.length, 1);
  assert.equal(data.other.length, 1);
  assert.ok(data.cars.length > 0);
  assert.ok(data.cars.every((car) => car.model === 'car'));
  assert.ok(data.pois.some((poi) => poi.model === 'informationBoard' && poi.name === 'Panneau test'));
});

test('buildSceneData conserve les niveaux et reconnaît barrier=bollard', () => {
  const osm = sampleOsm();
  osm.nodes.set('bollard', { lat: 48.8505, lon: 2.3525, tags: { barrier: 'bollard', layer: '1' } });
  osm.ways.set('tunnel', { refs: ['9', '101'], tags: { highway: 'primary', tunnel: 'yes', layer: '-1' } });
  osm.ways.set('bridge', { refs: ['1', '2'], tags: { highway: 'primary', bridge: 'yes', layer: '2' } });
  osm.ways.set('rail-bridge', { refs: ['3', '4'], tags: { railway: 'rail', bridge: 'yes', layer: '1' } });
  const data = buildSceneData(osm);
  const tunnel = data.roads.find((road) => road.structure === 'tunnel');
  const bridge = data.roads.find((road) => road.structure === 'bridge');
  const rail = data.rails.find((road) => road.structure === 'bridge');
  assert.equal(tunnel.layer, -1);
  assert.equal(tunnel.elevation, -4);
  assert.equal(bridge.layer, 2);
  assert.equal(bridge.elevation, 8);
  assert.equal(rail.elevation, 4);
  const bollard = data.pois.find((poi) => poi.model === 'bollard');
  assert.equal(bollard.type, 'barrier');
  assert.equal(bollard.elevation, 4);
  assert.equal(bollard.tags.barrier, 'bollard');
});

test('buildSceneData relations type=building : outline ignoré, parts affichées', () => {
  const node = (id, lat, lon, tags = {}) => [id, { lat, lon, tags }];
  const way = (id, refs, tags = {}) => [id, { refs, tags }];
  const osm = {
    nodes: new Map([
      node('1', 48.85, 2.35),
      node('2', 48.85, 2.351),
      node('3', 48.851, 2.351),
      node('4', 48.851, 2.35),
      node('5', 48.852, 2.35),
      node('6', 48.852, 2.351),
      node('7', 48.853, 2.351),
      node('8', 48.853, 2.35),
    ]),
    ways: new Map([
      way('w1', ['1', '2', '3', '4', '1'], { building: 'yes', height: '20' }),
      way('w2', ['5', '6', '7', '8', '5'], { building: 'yes', 'building:part': 'yes', height: '12', 'building:color': '#00ff00', 'roof:color': '#0000ff' }),
      way('w3', ['1', '2', '3', '4', '1'], { 'building:part': 'yes' }),
    ]),
    relations: [
      {
        members: [
          { type: 'way', ref: 'w1', role: 'outline' },
          { type: 'way', ref: 'w2', role: 'part' },
          { type: 'way', ref: 'w3', role: 'part' },
        ],
        tags: { type: 'building', height: '9', 'building:color': '#ff0000' },
      },
    ],
  };
  const data = buildSceneData(osm);
  assert.equal(data.stats.buildings, 2);
  const [part1, part2] = data.buildings;
  assert.equal(part1.color, 0x00ff00);
  assert.equal(part1.roofColor, 0x0000ff);
  assert.equal(part1.wallHeight, 12);
  assert.equal(part1.roofHeight, 0);
  assert.equal(part1.shape, 'flat');
  assert.equal(part2.color, 0xff0000);
  assert.equal(part2.roofColor, 0xff0000);
  assert.equal(part2.wallHeight, 9);
});
