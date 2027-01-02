import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { roofTriangles, extrusionColors } from './roofs.js';
import { createPoiObject } from './poi-models.js';
import { createConstantSpeedNavigation } from './navigation.js';
import { createPoiPopup } from './poi-popup.js';
import { createPedestrianController, objectElevationAt, isEditableTarget, WALK_SPEED, MIN_WALK_SPEED, MAX_WALK_SPEED } from './pedestrian.js';
import { createSurfaceMaterial } from './materials.js';
import { fenceGeometries, hedgeGeometries } from './barrier-geometries.js';
import { splitExtrusion } from './extrusion.js';
import { ribbonSegments } from './road.js';
import { quadTriangles, retainingWallQuads } from './road-walls.js';
import { elevationOf, parseLayer } from './levels.js';

export function createViewer(container, assets = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xb8c5d0);
  scene.fog = new THREE.Fog(0xb8c5d0, 1000, 100000);
  const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.5, 2000000);
  camera.position.set(300, 400, 300);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.maxPolarAngle = Math.PI / 2 - 0.03;
  const navigation = createConstantSpeedNavigation(controls, camera, renderer.domElement);
  const popup = createPoiPopup(document.getElementById('poi-popup'), camera, renderer.domElement);
  let currentRoads = [];
  let currentBuildings = [];
  let pedestrianActive = false;
  let orbitState = null;
  const pedestrian = createPedestrianController(camera, renderer.domElement);
  const modeIndicator = document.getElementById('mode-indicator');
  const speedInput = document.getElementById('pedestrian-speed-input');
  const speedValue = document.getElementById('pedestrian-speed-value');
  if (speedInput && speedValue) {
    speedInput.min = String(MIN_WALK_SPEED);
    speedInput.max = String(MAX_WALK_SPEED);
    speedInput.value = String(WALK_SPEED);
    const updateSpeed = () => {
      const speed = Number(speedInput.value);
      speedValue.textContent = `${speed} m/s`;
      pedestrian.setSpeed(speed);
    };
    speedInput.addEventListener('input', updateSpeed);
    updateSpeed();
  }

  const sky = new Sky();
  sky.scale.setScalar(450000);
  const skyUniforms = sky.material.uniforms;
  skyUniforms.turbidity.value = 6;
  skyUniforms.rayleigh.value = 2;
  skyUniforms.mieCoefficient.value = 0.005;
  skyUniforms.mieDirectionalG.value = 0.8;
  const sunDirection = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(55), THREE.MathUtils.degToRad(135));
  skyUniforms.sunPosition.value.copy(sunDirection);
  scene.add(sky);
  if (assets.hdr) {
    assets.hdr.mapping = THREE.EquirectangularReflectionMapping;
    scene.environment = assets.hdr;
  } else {
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const environmentTarget = pmremGenerator.fromScene(scene, 0, 0.1, 1000000);
    scene.environment = environmentTarget.texture;
    pmremGenerator.dispose();
  }

  scene.add(new THREE.HemisphereLight(0xffffff, 0x404040, 0.65));
  const sun = new THREE.DirectionalLight(0xfff2df, 2.2);
  sun.position.copy(sunDirection).multiplyScalar(1000);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -500;
  sun.shadow.camera.right = 500;
  sun.shadow.camera.top = 500;
  sun.shadow.camera.bottom = -500;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 5000;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.05;
  scene.add(sun);
  scene.add(sun.target);

  const textures = assets.textures || {};
  const materials = {
    other: createSurfaceMaterial(renderer, 'default', { color: 0x616b76, roughness: 0.95, side: THREE.DoubleSide }, textures.grass),
    green: createSurfaceMaterial(renderer, 'grass', { color: 0x43a047, roughness: 0.95, side: THREE.DoubleSide }, textures.grass),
    water: createSurfaceMaterial(renderer, 'water', { color: 0x1e88e5, roughness: 0.18, metalness: 0.15, transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
    road: createSurfaceMaterial(renderer, 'asphalt', { vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, depthWrite: false }, textures.asphalt),
    fence: createSurfaceMaterial(renderer, 'default', { vertexColors: true, roughness: 0.8, metalness: 0.15 }),
    hedge: createSurfaceMaterial(renderer, 'grass', { vertexColors: true, roughness: 0.95 }, textures.leaves),
    building: createSurfaceMaterial(renderer, 'facade', { vertexColors: true, roughness: 0.92, side: THREE.DoubleSide, repeat: 0.1, normalScale: new THREE.Vector2(0.08, 0.08) }, textures.facade),
    roof: createSurfaceMaterial(renderer, 'roof', { vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }, textures.roof),
  };
  materials.rail = materials.road.clone();
  materials.rail.depthWrite = true;

  let content = new THREE.Group();
  scene.add(content);

  function updateModeIndicator() {
    if (!modeIndicator) return;
    modeIndicator.textContent = pedestrianActive
      ? 'Mode piéton · V : quitter · ASWD/ZQSD : marche · Souris : regard · Molette : zoom'
      : 'Vue orbitale · V : mode piéton';
  }

  function setPedestrianMode(active) {
    if (active === pedestrianActive) return;
    if (active) {
      orbitState = {
        position: camera.position.clone(),
        target: controls.target.clone(),
        fov: camera.fov,
      };
      controls.enabled = false;
      navigation.setEnabled(false);
      popup.setEnabled(false);
      popup.hide();
      pedestrian.enter({
        position: controls.target,
        direction: camera.getWorldDirection(new THREE.Vector3()),
        roads: currentRoads,
        buildings: currentBuildings,
      });
      pedestrianActive = true;
    } else {
      pedestrian.exit();
      if (orbitState) {
        camera.position.copy(orbitState.position);
        controls.target.copy(orbitState.target);
        camera.fov = orbitState.fov;
        camera.updateProjectionMatrix();
      }
      controls.enabled = true;
      navigation.setEnabled(true);
      popup.setEnabled(true);
      pedestrianActive = false;
      orbitState = null;
      controls.update();
    }
    updateModeIndicator();
  }

  window.addEventListener('keydown', (event) => {
    const isSpeedInput = speedInput && event.target === speedInput;
    if (event.code === 'KeyV' && !event.repeat && (!isEditableTarget(event.target) || isSpeedInput)) {
      event.preventDefault();
      if (speedInput) speedInput.blur();
      setPedestrianMode(!pedestrianActive);
    }
  });
  updateModeIndicator();

  function clearContent() {
    scene.remove(content);
    content.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
    });
    content = new THREE.Group();
    scene.add(content);
  }

  function shapeFromPoints(points) {
    const shape = new THREE.Shape();
    points.forEach((p, i) => {
      if (i === 0) shape.moveTo(p.x, -p.z);
      else shape.lineTo(p.x, -p.z);
    });
    shape.closePath();
    return shape;
  }

  function setPlanarUv(geometry) {
    const positions = geometry.getAttribute('position');
    const uv = new Float32Array(positions.count * 2);
    for (let i = 0; i < positions.count; i++) {
      uv[i * 2] = positions.getX(i);
      uv[i * 2 + 1] = positions.getZ(i);
    }
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }

  function flatGeometry(points, y) {
    const geo = new THREE.ShapeGeometry(shapeFromPoints(points));
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, y, 0);
    return geo;
  }

  function ribbonGeometry(points, style, baseY, defaultElevation = 0) {
    const positions = [];
    const colors = [];
    const color = new THREE.Color(style.color);
    for (const { a, b, aElevation, bElevation } of ribbonSegments(points, style.width / 2)) {
      const aY = baseY + (Number.isFinite(aElevation) ? aElevation : defaultElevation);
      const bY = baseY + (Number.isFinite(bElevation) ? bElevation : defaultElevation);
      const vertices = [
        [a.left.x, aY, a.left.z],
        [a.right.x, aY, a.right.z],
        [b.left.x, bY, b.left.z],
        [b.left.x, bY, b.left.z],
        [a.right.x, aY, a.right.z],
        [b.right.x, bY, b.right.z],
      ];
      for (const v of vertices) {
        positions.push(v[0], v[1], v[2]);
        colors.push(color.r, color.g, color.b);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    setPlanarUv(geo);
    return geo;
  }

  function retainingWallGeometry(quad) {
    const positions = [];
    const uvs = [];
    const origin = quad[0];
    const minY = Math.min(...quad.map((point) => point.y));
    for (const point of quadTriangles(quad)) {
      positions.push(point.x, point.y, point.z);
      uvs.push(Math.hypot(point.x - origin.x, point.z - origin.z), point.y - minY);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.computeVertexNormals();
    setColor(geometry, new THREE.Color(0xb0bec5));
    return geometry;
  }

  function setColor(geo, color) {
    const count = geo.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }

  function buildingGeometries(buildings) {
    const wallGeometries = [];
    const roofGeometries = [];
    for (const b of buildings) {
      const wallColor = new THREE.Color(b.color);
      const roofColorValue = new THREE.Color(b.roofColor ?? b.color);
      const wallGeometry = new THREE.ExtrudeGeometry(shapeFromPoints(b.points), { depth: b.wallHeight, bevelEnabled: false });
      wallGeometry.rotateX(-Math.PI / 2);
      const wallColors = extrusionColors(wallGeometry.groups, wallGeometry.getAttribute('position').count, wallColor, roofColorValue);
      wallGeometry.setAttribute('color', new THREE.BufferAttribute(wallColors, 3));
      const parts = splitExtrusion(wallGeometry);
      wallGeometries.push(...parts.walls);
      roofGeometries.push(...parts.roofs);
      const triangles = roofTriangles(b.points, b.wallHeight, b.roofHeight, b.shape);
      if (triangles.length > 0) {
        const positions = [];
        for (const t of triangles) {
          for (const v of t) positions.push(v[0], v[1], v[2]);
        }
        const roof = new THREE.BufferGeometry();
        roof.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        roof.computeVertexNormals();
        setColor(roof, roofColorValue);
        setPlanarUv(roof);
        roofGeometries.push(roof);
      }
    }
    return { walls: wallGeometries, roofs: roofGeometries };
  }

  function addMerged(geometries, material, castShadow = true, renderOrder = 0) {
    if (geometries.length === 0) return;
    const merged = mergeGeometries(geometries);
    geometries.forEach((g) => g.dispose());
    if (merged) {
      const mesh = new THREE.Mesh(merged, material);
      mesh.renderOrder = renderOrder;
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      content.add(mesh);
    }
  }

  function addRibbonLevels(items, material, baseY, renderOrder) {
    const groups = new Map();
    for (const item of items) {
      const layer = parseLayer(item.layer);
      if (!groups.has(layer)) groups.set(layer, []);
      groups.get(layer).push(item);
    }
    for (const [layer, group] of [...groups.entries()].sort((a, b) => a[0] - b[0])) {
      const geometries = group.map((item) => {
        const elevation = elevationOf(item);
        return ribbonGeometry(item.points, item.style, baseY, elevation);
      });
      addMerged(geometries, material, false, renderOrder + layer);
    }
  }

  function poiTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.beginPath();
    ctx.arc(32, 32, 26, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(0,0,0,0.65)';
    ctx.stroke();
    return new THREE.CanvasTexture(canvas);
  }

  function fitView() {
    if (pedestrianActive) setPedestrianMode(false);
    const box = new THREE.Box3().setFromObject(content);
    if (box.isEmpty()) return 0;
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 50);
    scene.fog.near = Math.max(maxDim * 1.5, 100);
    scene.fog.far = Math.max(scene.fog.near * 4, maxDim * 8);
    const dist = maxDim * 1.1;
    controls.target.copy(center);
    camera.position.set(center.x + dist * 0.6, center.y + dist * 0.7, center.z + dist * 0.6);
    camera.far = Math.max(5000, dist * 20);
    camera.updateProjectionMatrix();
    controls.update();
    const shadowDistance = Math.max(maxDim * 2, 1000);
    const shadowExtent = Math.max(maxDim * 0.75, 100);
    sun.position.copy(center).addScaledVector(sunDirection, shadowDistance);
    sun.target.position.copy(center);
    sun.shadow.camera.left = -shadowExtent;
    sun.shadow.camera.right = shadowExtent;
    sun.shadow.camera.top = shadowExtent;
    sun.shadow.camera.bottom = -shadowExtent;
    sun.shadow.camera.far = shadowDistance + shadowExtent * 2;
    sun.shadow.camera.updateProjectionMatrix();
    return maxDim;
  }

  function setData(data) {
    if (pedestrianActive) setPedestrianMode(false);
    currentRoads = data.roads;
    currentBuildings = data.buildings;
    clearContent();
    addMerged(data.other.map((pts) => flatGeometry(pts, 0.05)), materials.other, false);
    addMerged(data.green.map((pts) => flatGeometry(pts, 0.1)), materials.green, false);
    addMerged(data.water.map((pts) => flatGeometry(pts, 0.15)), materials.water, false);
    const retainingWalls = [
      ...retainingWallQuads(data.roads, 0.3, 0.05).map((quad) => retainingWallGeometry(quad)),
      ...retainingWallQuads(data.rails, 0.25, 0.05).map((quad) => retainingWallGeometry(quad)),
    ];
    addMerged(retainingWalls, materials.building);
    addRibbonLevels(data.rails, materials.rail, 0.25, 0);
    addRibbonLevels(data.roads, materials.road, 0.3, 1);
    addMerged(fenceGeometries(data.fences), materials.fence);
    addMerged(hedgeGeometries(data.hedges), materials.hedge);
    const buildingParts = buildingGeometries(data.buildings);
    addMerged(buildingParts.walls, materials.building);
    addMerged(buildingParts.roofs, materials.roof);
    const pointPois = [];
    const modelObjects = [];
    for (const poi of data.pois) {
      const elevation = objectElevationAt(poi, currentRoads);
      const groundedPoi = { ...poi, elevation };
      const object = poi.model ? createPoiObject(groundedPoi, assets) : null;
      if (object) {
        object.position.set(poi.x, elevation, poi.z);
        object.userData.poi = groundedPoi;
        object.traverse((child) => {
          if (child.isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });
        modelObjects.push(object);
        content.add(object);
      } else {
        pointPois.push(groundedPoi);
      }
    }
    for (const car of data.cars || []) {
      const elevation = objectElevationAt(car, currentRoads);
      const groundedCar = { ...car, elevation };
      const object = createPoiObject(groundedCar, assets);
      if (!object) continue;
      object.position.set(car.x, elevation + 0.08, car.z);
      object.rotation.y = car.rotation || 0;
      object.userData.poi = groundedCar;
      object.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });
      modelObjects.push(object);
      content.add(object);
    }
    popup.setPois(pointPois, modelObjects);
    if (pointPois.length > 0) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pointPois.flatMap((p) => [p.x, 15 + (Number.isFinite(p.elevation) ? p.elevation : 0), p.z]), 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(pointPois.flatMap((p) => {
        const c = new THREE.Color(p.color);
        return [c.r, c.g, c.b];
      }), 3));
      const mat = new THREE.PointsMaterial({ size: 12, sizeAttenuation: false, vertexColors: true, map: poiTexture(), transparent: true, alphaTest: 0.3 });
      content.add(new THREE.Points(geo, mat));
    }
    const maxDim = fitView();
    navigation.setSpan(maxDim > 0 ? maxDim : 100);
    if (maxDim > 0) {
      const grid = new THREE.GridHelper(maxDim * 1.4, 14, 0x37474f, 0x263238);
      grid.position.y = -0.05;
      content.add(grid);
    }
  }

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });
  let previousFrameTime = null;
  renderer.setAnimationLoop((time) => {
    const delta = previousFrameTime === null ? 1 / 60 : Math.min(Math.max((time - previousFrameTime) / 1000, 0), 0.1);
    previousFrameTime = time;
    if (pedestrianActive) {
      pedestrian.update(delta);
    } else {
      navigation.update();
      controls.update();
    }
    renderer.render(scene, camera);
  });

  return { setData, fitView };
}
