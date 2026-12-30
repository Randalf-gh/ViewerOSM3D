import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { roofTriangles, extrusionColors } from './roofs.js';
import { createPoiObject } from './poi-models.js';
import { createConstantSpeedNavigation } from './navigation.js';
import { createPoiPopup } from './poi-popup.js';
import { createPedestrianController, isEditableTarget, WALK_SPEED, MIN_WALK_SPEED, MAX_WALK_SPEED } from './pedestrian.js';

export function createViewer(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x14181d);
  const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.5, 2000000);
  camera.position.set(300, 400, 300);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.maxPolarAngle = Math.PI / 2 - 0.03;
  const navigation = createConstantSpeedNavigation(controls, camera, renderer.domElement);
  const popup = createPoiPopup(document.getElementById('poi-popup'), camera, renderer.domElement);
  let currentRoads = [];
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

  scene.add(new THREE.HemisphereLight(0xffffff, 0x404040, 1.2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8);
  sun.position.set(500, 1000, 300);
  scene.add(sun);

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

  function flatGeometry(points, y) {
    const geo = new THREE.ShapeGeometry(shapeFromPoints(points));
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, y, 0);
    return geo;
  }

  function ribbonGeometry(points, style, y) {
    const positions = [];
    const colors = [];
    const half = style.width / 2;
    const color = new THREE.Color(style.color);
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      if (len < 1e-6) continue;
      const nx = (-dz / len) * half;
      const nz = (dx / len) * half;
      const vertices = [
        [a.x + nx, y, a.z + nz],
        [a.x - nx, y, a.z - nz],
        [b.x + nx, y, b.z + nz],
        [b.x + nx, y, b.z + nz],
        [a.x - nx, y, a.z - nz],
        [b.x - nx, y, b.z - nz],
      ];
      for (const v of vertices) {
        positions.push(v[0], v[1], v[2]);
        colors.push(color.r, color.g, color.b);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    return geo;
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
    const geometries = [];
    for (const b of buildings) {
      const wallColor = new THREE.Color(b.color);
      const roofColorValue = new THREE.Color(b.roofColor ?? b.color);
      const walls = new THREE.ExtrudeGeometry(shapeFromPoints(b.points), { depth: b.wallHeight, bevelEnabled: false });
      walls.rotateX(-Math.PI / 2);
      walls.deleteAttribute('uv');
      const wallColors = extrusionColors(walls.groups, walls.getAttribute('position').count, wallColor, roofColorValue);
      walls.setAttribute('color', new THREE.BufferAttribute(wallColors, 3));
      geometries.push(walls);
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
        geometries.push(roof);
      }
    }
    return geometries;
  }

  function addMerged(geometries, material) {
    if (geometries.length === 0) return;
    const merged = mergeGeometries(geometries);
    geometries.forEach((g) => g.dispose());
    if (merged) content.add(new THREE.Mesh(merged, material));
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
    const dist = maxDim * 1.1;
    controls.target.copy(center);
    camera.position.set(center.x + dist * 0.6, center.y + dist * 0.7, center.z + dist * 0.6);
    camera.far = Math.max(5000, dist * 20);
    camera.updateProjectionMatrix();
    controls.update();
    return maxDim;
  }

  function setData(data) {
    if (pedestrianActive) setPedestrianMode(false);
    currentRoads = data.roads;
    clearContent();
    addMerged(data.other.map((pts) => flatGeometry(pts, 0.05)), new THREE.MeshBasicMaterial({ color: 0x616b76, side: THREE.DoubleSide }));
    addMerged(data.green.map((pts) => flatGeometry(pts, 0.1)), new THREE.MeshBasicMaterial({ color: 0x43a047, side: THREE.DoubleSide }));
    addMerged(data.water.map((pts) => flatGeometry(pts, 0.15)), new THREE.MeshBasicMaterial({ color: 0x1e88e5, side: THREE.DoubleSide }));
    const roadGeos = [
      ...data.roads.map((r) => ribbonGeometry(r.points, r.style, 0.3)),
      ...data.rails.map((r) => ribbonGeometry(r.points, r.style, 0.25)),
    ];
    addMerged(roadGeos, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    addMerged(buildingGeometries(data.buildings), new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 }));
    const pointPois = [];
    const modelObjects = [];
    for (const poi of data.pois) {
      const object = poi.model ? createPoiObject(poi) : null;
      if (object) {
        object.position.set(poi.x, 0, poi.z);
        object.userData.poi = poi;
        modelObjects.push(object);
        content.add(object);
      } else {
        pointPois.push(poi);
      }
    }
    popup.setPois(pointPois, modelObjects);
    if (pointPois.length > 0) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pointPois.flatMap((p) => [p.x, 15, p.z]), 3));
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
