import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const assetUrl = (path) => new URL(`../assets/${path}`, import.meta.url);

test('assets open source et dépendances glTF présents', () => {
  const textureSets = {
    brick_wall_001: 'diffuse',
    roof_tiles_14: 'diff',
    grass_ground: 'diff',
    forest_leaves_02: 'diffuse',
    asphalt_02: 'diff',
  };
  for (const [id, diffuse] of Object.entries(textureSets)) {
    for (const filename of [`${id}_${diffuse}_1k.jpg`, `${id}_nor_gl_1k.jpg`, `${id}_rough_1k.jpg`]) {
      assert.ok(existsSync(assetUrl(`textures/${id}/${filename}`)), `Asset manquant: ${id}/${filename}`);
    }
  }
  for (const id of ['brick_wall_001', 'roof_tiles_14']) {
    assert.ok(existsSync(assetUrl(`textures/${id}/${id}_gray_1k.jpg`)), `Variante en niveaux de gris manquante: ${id}`);
  }
  assert.ok(existsSync(assetUrl('hdri/kloofendal_48d_partly_cloudy_puresky_1k.hdr')));
  assert.ok(existsSync(assetUrl('LICENSES.md')));

  const gltfUrl = assetUrl('models/painted_wooden_bench/painted_wooden_bench_1k.gltf');
  const gltf = JSON.parse(readFileSync(gltfUrl, 'utf8'));
  for (const resource of [...gltf.buffers, ...gltf.images]) {
    assert.ok(existsSync(new URL(resource.uri, gltfUrl)), `Ressource glTF manquante: ${resource.uri}`);
  }
});
