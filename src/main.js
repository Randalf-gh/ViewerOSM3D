import { parseOSM } from './parser.js';
import { buildSceneData } from './scene-data.js';
import { createViewer } from './renderer.js';
import { loadAssets } from './assets.js';

const statsEl = document.getElementById('stats');
const errorEl = document.getElementById('error');
const fileInput = document.getElementById('file-input');
const assets = await loadAssets().catch(() => ({}));
const viewer = createViewer(document.getElementById('canvas-container'), assets);

async function loadFile(file) {
  errorEl.hidden = true;
  try {
    const text = await file.text();
    const data = buildSceneData(parseOSM(text));
    viewer.setData(data);
    const s = data.stats;
    statsEl.innerHTML = '';
    const title = document.createElement('strong');
    title.textContent = file.name;
    const line = document.createElement('div');
    line.textContent = `Bâtiments : ${s.buildings} · Routes/rails : ${s.roads} · Clôtures : ${s.fences} · Haies : ${s.hedges} · Eau : ${s.water} · Verts : ${s.green} · Autres zones : ${s.other} · POI : ${s.pois}`;
    statsEl.append(title, line);
  } catch (e) {
    errorEl.textContent = `Erreur : ${e.message}`;
    errorEl.hidden = false;
  }
}

fileInput.addEventListener('change', () => {
  if (fileInput.files.length > 0) loadFile(fileInput.files[0]);
});
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => {
  e.preventDefault();
  if (e.dataTransfer.files.length > 0) loadFile(e.dataTransfer.files[0]);
});
document.getElementById('fit-view').addEventListener('click', () => viewer.fitView());
