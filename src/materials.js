import * as THREE from 'three';
import { createSurfaceCanvases } from './procedural-textures.js';

function canvasTexture(canvas, renderer, repeat, color = false) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  if (color) texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createProceduralMaterial(renderer, kind, options = {}) {
  const { repeat = 0.25, normalScale = new THREE.Vector2(0.35, 0.35), ...materialOptions } = options;
  const canvases = createSurfaceCanvases(kind);
  return new THREE.MeshStandardMaterial({
    ...materialOptions,
    map: canvasTexture(canvases.color, renderer, repeat, true),
    normalMap: canvasTexture(canvases.normal, renderer, repeat),
    roughnessMap: canvasTexture(canvases.roughness, renderer, repeat),
    normalScale,
  });
}
