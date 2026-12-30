export function createRandom(seed = 1) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function normalFromHeight(values, width, height, strength = 2) {
  const result = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const left = values[y * width + (x - 1 + width) % width];
      const right = values[y * width + (x + 1) % width];
      const top = values[((y - 1 + height) % height) * width + x];
      const bottom = values[((y + 1) % height) * width + x];
      const dx = (right - left) * strength;
      const dy = (bottom - top) * strength;
      const length = Math.hypot(dx, dy, 1);
      const offset = (y * width + x) * 4;
      result[offset] = Math.round((-dx / length * 0.5 + 0.5) * 255);
      result[offset + 1] = Math.round((-dy / length * 0.5 + 0.5) * 255);
      result[offset + 2] = Math.round((1 / length * 0.5 + 0.5) * 255);
      result[offset + 3] = 255;
    }
  }
  return result;
}

export function createSurfaceCanvases(kind = 'default', size = 128) {
  if (typeof document === 'undefined') throw new Error('Les textures procédurales nécessitent un navigateur.');
  const dimension = Number.isFinite(size) ? Math.max(32, Math.min(512, Math.floor(size))) : 128;
  const seed = [...kind].reduce((hash, character) => (Math.imul(hash, 31) + character.charCodeAt(0)) >>> 0, 7);
  const random = createRandom(seed);
  const heights = new Float32Array(dimension * dimension);
  const color = new Uint8ClampedArray(dimension * dimension * 4);
  const roughness = new Uint8ClampedArray(dimension * dimension * 4);

  for (let y = 0; y < dimension; y++) {
    for (let x = 0; x < dimension; x++) {
      const index = y * dimension + x;
      const offset = index * 4;
      const noise = random();
      let height = noise;
      let shade = 225 + noise * 30;
      let rough = 215 + noise * 40;

      if (kind === 'asphalt') {
        height = noise * 0.7 + random() * 0.3;
        shade = 205 + noise * 50;
        rough = 225 + noise * 30;
      } else if (kind === 'grass') {
        height = 0.5 + Math.sin(x * 0.35) * 0.2 + Math.sin(y * 0.27) * 0.2 + noise * 0.2;
        shade = 220 + noise * 35;
        rough = 235 + noise * 20;
      } else if (kind === 'facade') {
        const mortar = x % 24 < 2 || y % 16 < 2;
        height = mortar ? 0.1 : 0.75 + noise * 0.25;
        shade = mortar ? 175 : 225 + noise * 30;
        rough = mortar ? 245 : 205 + noise * 35;
      } else if (kind === 'roof') {
        const seam = x % 20 < 2 || y % 14 < 2;
        height = seam ? 0.15 : 0.7 + Math.sin((x % 20) / 20 * Math.PI) * 0.3;
        shade = seam ? 180 : 225 + noise * 30;
        rough = 210 + noise * 35;
      } else if (kind === 'water') {
        height = 0.5 + Math.sin(x * 0.18) * 0.25 + Math.sin(y * 0.23) * 0.25 + noise * 0.1;
        shade = 235 + noise * 20;
        rough = 70 + noise * 50;
      }

      heights[index] = height;
      color[offset] = shade;
      color[offset + 1] = shade;
      color[offset + 2] = shade;
      color[offset + 3] = 255;
      roughness[offset] = rough;
      roughness[offset + 1] = rough;
      roughness[offset + 2] = rough;
      roughness[offset + 3] = 255;
    }
  }

  const colorCanvas = document.createElement('canvas');
  const normalCanvas = document.createElement('canvas');
  const roughnessCanvas = document.createElement('canvas');
  for (const canvas of [colorCanvas, normalCanvas, roughnessCanvas]) {
    canvas.width = dimension;
    canvas.height = dimension;
  }
  colorCanvas.getContext('2d').putImageData(new ImageData(color, dimension, dimension), 0, 0);
  roughnessCanvas.getContext('2d').putImageData(new ImageData(roughness, dimension, dimension), 0, 0);
  const normal = normalFromHeight(heights, dimension, dimension, kind === 'water' ? 3 : 1.5);
  normalCanvas.getContext('2d').putImageData(new ImageData(normal, dimension, dimension), 0, 0);
  return { color: colorCanvas, normal: normalCanvas, roughness: roughnessCanvas };
}
