import * as THREE from 'three';
import { createSurfaceCanvases } from './procedural-textures.js';

function configureTexture(texture, renderer, repeat, color = false) {
  const result = texture.clone();
  result.wrapS = THREE.RepeatWrapping;
  result.wrapT = THREE.RepeatWrapping;
  result.repeat.set(repeat, repeat);
  result.anisotropy = renderer.capabilities.getMaxAnisotropy();
  result.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  result.needsUpdate = true;
  return result;
}

function canvasTexture(canvas, renderer, repeat, color = false) {
  return configureTexture(new THREE.CanvasTexture(canvas), renderer, repeat, color);
}

export function createSurfaceMaterial(renderer, kind, options = {}, assetMaps = null) {
  const { repeat = 0.25, normalScale = new THREE.Vector2(0.35, 0.35), ...materialOptions } = options;
  const needsProcedural = !assetMaps || !assetMaps.map || !assetMaps.normalMap || !assetMaps.roughnessMap;
  const canvases = needsProcedural ? createSurfaceCanvases(kind) : null;
  const map = assetMaps?.map
    ? configureTexture(assetMaps.map, renderer, repeat, true)
    : canvasTexture(canvases.color, renderer, repeat, true);
  const normalMap = assetMaps?.normalMap
    ? configureTexture(assetMaps.normalMap, renderer, repeat)
    : canvasTexture(canvases.normal, renderer, repeat);
  const roughnessMap = assetMaps?.roughnessMap
    ? configureTexture(assetMaps.roughnessMap, renderer, repeat)
    : canvasTexture(canvases.roughness, renderer, repeat);
  return new THREE.MeshStandardMaterial({
    ...materialOptions,
    map,
    normalMap,
    roughnessMap,
    normalScale,
  });
}

export const createProceduralMaterial = createSurfaceMaterial;
