import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PIECE_CATALOG, PIECE_BY_ID } from './config.js';
import { hexToWorld, isInsideBoard, halfToY } from './hex.js';
import { World } from './world.js';
import {
  buildBoardMesh, buildItemMesh, buildConnectorMesh,
  buildTrampolineArcPreview, applyGhostStyling, MATS
} from './meshes.js';
import { PhysicsEngine } from './physics.js';
import { loadDemo } from './demos.js';
import { sound } from './audio.js';

// --- État de l'éditeur ---
const state = {
  activeCat: 'base',
  selectedTool: 'curve_60',
  placementRot: 0,
  startBallCount: 'auto',
  platformManualHalf: null,
  connectorStartTileId: null,
  hoverHex: null,
  followMode: false,
  followIndex: 0
};

// --- Initialisation Three.js ---
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xeef2f6);
scene.fog = new THREE.Fog(0xeef2f6, 32, 65);

const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.1, 120);
camera.position.set(10.5, 11.5, 13.5);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
container.appendChild(renderer.domElement);

// Environnement studio pour des reflets réalistes sur les billes chromées et rails
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;

// Éclairage studio clair façon GraviTrax
const hemiLight = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 0.95);
hemiLight.position.set(0, 20, 0);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(0xffffff, 1.15);
dirLight.position.set(12, 22, 10);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(2048, 2048);
dirLight.shadow.camera.near = 2;
dirLight.shadow.camera.far = 55;
const d = 15;
dirLight.shadow.camera.left = -d;
dirLight.shadow.camera.right = d;
dirLight.shadow.camera.top = d;
dirLight.shadow.camera.bottom = -d;
dirLight.shadow.bias = -0.0006;
scene.add(dirLight);

const fillLight = new THREE.DirectionalLight(0xdbeafe, 0.4);
fillLight.position.set(-14, 10, -10);
scene.add(fillLight);

// Caméra orbitale fluide PC + Tactile Mobile
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.maxPolarAngle = Math.PI * 0.47;
controls.minDistance = 4.5;
controls.maxDistance = 36;
controls.target.set(0, 0.8, 0.5);

// --- Plateau & Monde ---
const { group: boardGroup, pickMeshes: boardPickMeshes } = buildBoardMesh();
scene.add(boardGroup);

const world = new World();
const itemsGroup = new THREE.Group();
const connectorsGroup = new THREE.Group();
const helpersGroup = new THREE.Group();
scene.add(itemsGroup, connectorsGroup, helpersGroup);

const itemMeshes = new Map();
const connectorMeshes = new Map();

// Anneau de sélection pour la première tuile d'un connecteur (rail / pont / tyrolienne)
const selectRing = new THREE.Mesh(
  new THREE.RingGeometry(0.86, 1.04, 6),
  MATS.selectHighlight
);
selectRing.rotation.x = -Math.PI / 2;
selectRing.rotation.z = Math.PI / 6;
selectRing.visible = false;
helpersGroup.add(selectRing);

let ghostGroup = null;
let trampArcPreview = null;

// --- Moteur physique ---
const physics = new PhysicsEngine(world, scene, itemMeshes, connectorMeshes);

// --- Synchronisation Monde <-> Meshes 3D ---
function rebuildSceneMeshes() {
  while (itemsGroup.children.length) itemsGroup.remove(itemsGroup.children[0]);
  while (connectorsGroup.children.length) connectorsGroup.remove(connectorsGroup.children[0]);
  itemMeshes.clear();
  connectorMeshes.clear();

  for (const item of world.items.values()) {
    const mesh = buildItemMesh(item, world);
    itemsGroup.add(mesh);
    itemMeshes.set(item.id, mesh);
  }

  for (const conn of world.connectors.values()) {
    const mesh = buildConnectorMesh(conn, world);
    if (mesh) {
      connectorsGroup.add(mesh);
      connectorMeshes.set(conn.id, mesh);
    }
  }

  updateSelectRing();
  if (!physics.running) {
    physics.reset();
  }
}

world.onChange = rebuildSceneMeshes;

// --- Aperçu fantôme 3D ---
function clearGhost() {
  if (ghostGroup) {
    helpersGroup.remove(ghostGroup);
    ghostGroup = null;
  }
  if (trampArcPreview) {
    helpersGroup.remove(trampArcPreview);
    trampArcPreview = null;
  }
}

function updateGhost(hex) {
  clearGhost();
  if (!hex || !isInsideBoard(hex.q, hex.r)) return;
  const def = PIECE_BY_ID[state.selectedTool];
  if (!def || !['tile', 'block', 'platform'].includes(def.kind)) return;

  if (def.kind === 'platform') {
    const targetHalf = world.resolvePlatformBaseHalf(def.id, hex.q, hex.r, state.platformManualHalf);
    const cells = world.getPlatformFootprint(def.id, hex.q, hex.r);
    const blocked = (targetHalf + def.heightHalf > 20) ||
      cells.some(c => world.hasOverlap(c.q, c.r, targetHalf, def.heightHalf));

    ghostGroup = new THREE.Group();
    cells.forEach((c, idx) => {
      const fakePlat = {
        id: -1,
        type: def.id,
        kind: 'platform',
        q: c.q,
        r: c.r,
        baseHalf: targetHalf,
        heightHalf: def.heightHalf,
        rot: 0,
        isPillar: false,
        isPlatformCenter: idx === 0,
        meta: {}
      };
      const cellMesh = buildItemMesh(fakePlat, world);
      applyGhostStyling(cellMesh, blocked);
      ghostGroup.add(cellMesh);
    });
    helpersGroup.add(ghostGroup);
    return;
  }

  const baseHalf = world.getTopHalf(hex.q, hex.r);
  const support = world.getSupportItemAt(hex.q, hex.r, baseHalf);
  const blocked = (def.kind === 'tile' && support && support.kind === 'tile') ||
                  (baseHalf + def.heightHalf > 20);

  const fakeItem = {
    id: -1,
    type: def.id,
    kind: def.kind,
    q: hex.q,
    r: hex.r,
    baseHalf,
    heightHalf: def.heightHalf,
    rot: state.placementRot,
    isPillar: def.kind === 'block' && world.hasTileBelow(hex.q, hex.r, baseHalf),
    meta: {}
  };

  ghostGroup = buildItemMesh(fakeItem, world);
  applyGhostStyling(ghostGroup, blocked);
  helpersGroup.add(ghostGroup);

  if (def.id === 'trampoline' && !blocked) {
    trampArcPreview = buildTrampolineArcPreview(hex.q, hex.r, baseHalf, state.placementRot);
    helpersGroup.add(trampArcPreview);
  }
}

function updateSelectRing() {
  if (!state.connectorStartTileId) {
    selectRing.visible = false;
    return;
  }
  const tile = world.items.get(state.connectorStartTileId);
  if (!tile) {
    state.connectorStartTileId = null;
    selectRing.visible = false;
    return;
  }
  const { x, z } = hexToWorld(tile.q, tile.r);
  selectRing.position.set(x, halfToY(tile.baseHalf) + 0.03, z);
  selectRing.visible = true;
}

// --- Raycasting & Interaction PC / Mobile (distinction propre tap court vs drag caméra) ---
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();

function setNDC(clientX, clientY) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
}

function raycastScene(clientX, clientY) {
  setNDC(clientX, clientY);
  raycaster.setFromCamera(pointerNDC, camera);
  const targets = [...connectorsGroup.children, ...itemsGroup.children, ...boardPickMeshes];
  const hits = raycaster.intersectObjects(targets, true);
  return hits.length ? hits[0] : null;
}

let pointerDownPos = null;
let pointerDownTime = 0;
let activePointers = 0;

renderer.domElement.addEventListener('pointerdown', (e) => {
  activePointers++;
  if (activePointers === 1 && e.button === 0) {
    pointerDownPos = { x: e.clientX, y: e.clientY };
    pointerDownTime = performance.now();
  } else {
    pointerDownPos = null;
  }
});

renderer.domElement.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse' && activePointers === 0) {
    const hit = raycastScene(e.clientX, e.clientY);
    if (hit && hit.object.userData.q !== undefined) {
      const { q, r } = hit.object.userData;
      if (!state.hoverHex || state.hoverHex.q !== q || state.hoverHex.r !== r) {
        state.hoverHex = { q, r };
        updateGhost(state.hoverHex);
        updateHeightBadge();
      }
    } else if (state.hoverHex) {
      state.hoverHex = null;
      clearGhost();
      updateHeightBadge();
    }
  }
});

renderer.domElement.addEventListener('pointerup', (e) => {
  const wasSingle = activePointers === 1;
  activePointers = Math.max(0, activePointers - 1);
  if (!wasSingle || !pointerDownPos || e.button !== 0) return;

  const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
  const dur = performance.now() - pointerDownTime;
  pointerDownPos = null;

  // Si l'utilisateur a peu bougé (< 8px) et rapidement (< 350ms), c'est un clic/tap de construction
  if (dist < 8 && dur < 350) {
    handleGridTap(e.clientX, e.clientY);
  }
});

renderer.domElement.addEventListener('pointercancel', () => {
  activePointers = 0;
  pointerDownPos = null;
});

function handleGridTap(clientX, clientY) {
  const hit = raycastScene(clientX, clientY);
  if (!hit) return;

  const ud = hit.object.userData;
  const def = PIECE_BY_ID[state.selectedTool];
  if (!def) return;

  // Si la simulation tourne, on met en pause lors d'une modification
  if (physics.running) {
    physics.pause();
    syncSimButtons();
  }

  // Outil Supprimer
  if (def.id === 'delete_tool') {
    if (ud.pickType === 'connector') {
      world.removeConnector(ud.connectorId);
      sound.remove();
    } else if (ud.pickType === 'item') {
      world.removeItem(ud.itemId);
      sound.remove();
    }
    return;
  }

  // Outil Tourner une tuile existante
  if (def.id === 'rotate_tool') {
    if (ud.pickType === 'item') {
      const ok = world.rotateItem(ud.itemId, 1);
      if (ok) sound.rotate();
      else showToast('Seules les tuiles peuvent pivoter.');
    }
    return;
  }

  // Outils Connecteurs (Rail / Pont / Tyrolienne)
  if (def.kind === 'connector') {
    let clickedTile = null;
    if (ud.pickType === 'item') {
      const it = world.items.get(ud.itemId);
      if (it && it.kind === 'tile') clickedTile = it;
    }
    if (!clickedTile && ud.q !== undefined) {
      const tiles = world.getTilesInColumn(ud.q, ud.r);
      if (tiles.length) clickedTile = tiles[tiles.length - 1];
    }
    if (!clickedTile) {
      showToast('Cliquez sur une tuile pour démarrer la connexion.');
      return;
    }

    if (!state.connectorStartTileId) {
      state.connectorStartTileId = clickedTile.id;
      updateSelectRing();
      updateContextBar();
      sound.rotate();
    } else {
      if (state.connectorStartTileId === clickedTile.id) {
        state.connectorStartTileId = null;
        updateSelectRing();
        updateContextBar();
        return;
      }
      const res = world.addConnector(def.id, state.connectorStartTileId, clickedTile.id);
      if (res && res.error) {
        showToast(res.error);
      } else {
        sound.place();
        state.connectorStartTileId = null;
        updateSelectRing();
        updateContextBar();
      }
    }
    return;
  }

  // Pose de bloc, plateau transparent ou tuile
  if (ud.q !== undefined && ud.r !== undefined) {
    // Si l'utilisateur clique directement sur la case du plateau de base (ou une pièce basse) SOUS un plateau transparent flottant
    const clickedLower = (def.kind !== 'platform') && (
      ud.pickType === 'hex' && world.getPlatformsInColumn(ud.q, ud.r).length > 0 &&
      world.getLowerFloorTopHalf(ud.q, ud.r) < world.getTopHalf(ud.q, ud.r)
    );
    const res = world.addItem(def.id, ud.q, ud.r, state.placementRot, {
      ballCount: state.startBallCount,
      manualHalf: def.kind === 'platform' ? state.platformManualHalf : undefined,
      preferLowerFloor: clickedLower
    });
    if (res && res.error) {
      showToast(res.error);
    } else if (res) {
      sound.place();
      if (state.hoverHex) { updateGhost(state.hoverHex); updateHeightBadge(); }
    }
  }
}

// --- Interface utilisateur (HUD) ---
const paletteEl = document.getElementById('palette-items');
const ctxNameEl = document.getElementById('context-piece-name');
const ctxHintEl = document.getElementById('context-hint');
const ctxHeightEl = document.getElementById('context-height');

function updateHeightBadge() {
  if (!ctxHeightEl) return;
  if (!state.hoverHex || !isInsideBoard(state.hoverHex.q, state.hoverHex.r)) {
    ctxHeightEl.classList.add('hidden');
    return;
  }
  const lvl = world.getTopHalf(state.hoverHex.q, state.hoverHex.r) / 2;
  ctxHeightEl.textContent = `Niv. ${Number.isInteger(lvl) ? lvl : lvl.toFixed(1)}`;
  ctxHeightEl.classList.remove('hidden');
}
const btnRotateCtx = document.getElementById('btn-rotate-ctx');
const btnStartBalls = document.getElementById('btn-start-balls');
const startBallsVal = document.getElementById('start-balls-val');
const btnCancelCtx = document.getElementById('btn-cancel-ctx');
const platformHeightCtrl = document.getElementById('platform-height-ctrl');
const btnPlatDown = document.getElementById('btn-plat-down');
const btnPlatMode = document.getElementById('btn-plat-mode');
const btnPlatUp = document.getElementById('btn-plat-up');
const platHeightVal = document.getElementById('plat-height-val');

function syncPlatformHeightLabel() {
  if (state.platformManualHalf === null) {
    platHeightVal.textContent = 'Auto';
  } else {
    const lvl = state.platformManualHalf / 2;
    platHeightVal.textContent = `Niv. ${Number.isInteger(lvl) ? lvl : lvl.toFixed(1)}`;
  }
}
const btnPlay = document.getElementById('btn-play');
const btnPause = document.getElementById('btn-pause');
const btnReset = document.getElementById('btn-reset');
const btnFollow = document.getElementById('btn-follow');
const btnSound = document.getElementById('btn-sound');
const demoSelect = document.getElementById('demo-select');
const scoreFinishedEl = document.getElementById('score-finished');
const scoreTotalEl = document.getElementById('score-total');
const toastEl = document.getElementById('toast');

let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.add('hidden'), 2600);
}

function renderPalette() {
  paletteEl.innerHTML = '';
  const items = PIECE_CATALOG.filter(p => p.cat === state.activeCat);
  for (const p of items) {
    const card = document.createElement('button');
    card.className = 'piece-card';
    if (p.id === state.selectedTool) card.classList.add('selected');
    if (p.danger) card.classList.add('danger');
    card.innerHTML = `
      <img class="piece-icon-img" src="${p.icon}" alt="${p.name}" draggable="false" />
      <span class="piece-name">${p.name}</span>
      ${p.badge ? `<span class="piece-badge obstacle">${p.badge}</span>` : ''}
    `;
    card.addEventListener('click', () => {
      if (p.id === 'clear_all') {
        if (confirm('Vider tout le plateau ?')) {
          physics.pause();
          world.clear();
          demoSelect.value = 'empty';
          syncSimButtons();
          showToast('Plateau vidé.');
        }
        return;
      }
      state.selectedTool = p.id;
      state.connectorStartTileId = null;
      updateSelectRing();
      renderPalette();
      updateContextBar();
      if (state.hoverHex) { updateGhost(state.hoverHex); updateHeightBadge(); }
    });
    paletteEl.appendChild(card);
  }
}

function updateContextBar() {
  const def = PIECE_BY_ID[state.selectedTool];
  if (!def) return;
  ctxNameEl.textContent = def.name;
  if (def.kind === 'connector' && state.connectorStartTileId) {
    ctxHintEl.textContent = 'Cliquez maintenant sur la tuile d\'arrivée alignée.';
  } else {
    ctxHintEl.textContent = def.hint || '';
  }

  const showRot = def.kind === 'tile';
  btnRotateCtx.classList.toggle('hidden', !showRot);
  btnStartBalls.classList.toggle('hidden', def.id !== 'start');
  platformHeightCtrl.classList.toggle('hidden', def.kind !== 'platform');
  syncPlatformHeightLabel();
  btnCancelCtx.classList.toggle('hidden', !state.connectorStartTileId);
}

function syncSimButtons() {
  btnPlay.disabled = physics.running;
  btnPause.disabled = !physics.running;
  btnFollow.classList.toggle('btn-active', state.followMode);
}

// Onglets de la palette
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    state.activeCat = btn.dataset.cat;
    renderPalette();
  });
});

document.getElementById('btn-toggle-toolbar').addEventListener('click', () => {
  document.getElementById('toolbar').classList.toggle('collapsed');
});

btnRotateCtx.addEventListener('click', () => {
  state.placementRot = (state.placementRot + 1) % 6;
  sound.rotate();
  if (state.hoverHex) { updateGhost(state.hoverHex); updateHeightBadge(); }
});

const START_BALL_MODES = ['auto', 3, 2, 1];
btnStartBalls.addEventListener('click', () => {
  const idx = START_BALL_MODES.indexOf(state.startBallCount);
  state.startBallCount = START_BALL_MODES[(idx + 1) % START_BALL_MODES.length];
  startBallsVal.textContent = state.startBallCount === 'auto' ? 'Auto' : String(state.startBallCount);
  sound.rotate();
});

btnCancelCtx.addEventListener('click', () => {
  state.connectorStartTileId = null;
  updateSelectRing();
  updateContextBar();
});

btnPlatDown.addEventListener('click', () => {
  state.platformManualHalf = state.platformManualHalf === null ? 3 : Math.max(2, state.platformManualHalf - 1);
  syncPlatformHeightLabel();
  sound.rotate();
  if (state.hoverHex) updateGhost(state.hoverHex);
});

btnPlatUp.addEventListener('click', () => {
  state.platformManualHalf = state.platformManualHalf === null ? 5 : Math.min(18, state.platformManualHalf + 1);
  syncPlatformHeightLabel();
  sound.rotate();
  if (state.hoverHex) updateGhost(state.hoverHex);
});

btnPlatMode.addEventListener('click', () => {
  state.platformManualHalf = state.platformManualHalf === null ? 4 : null;
  syncPlatformHeightLabel();
  sound.rotate();
  if (state.hoverHex) updateGhost(state.hoverHex);
});

// Contrôles de simulation
btnPlay.addEventListener('click', () => {
  state.connectorStartTileId = null;
  updateSelectRing();
  clearGhost();
  physics.start();
  syncSimButtons();
});

btnPause.addEventListener('click', () => {
  physics.pause();
  syncSimButtons();
});

btnReset.addEventListener('click', () => {
  physics.reset();
  state.followMode = false;
  syncSimButtons();
});

btnFollow.addEventListener('click', () => {
  const active = physics.getActiveMarbles();
  if (!state.followMode) {
    if (active.length === 0) {
      showToast('Lancez la simulation pour suivre une bille.');
      return;
    }
    state.followMode = true;
    state.followIndex = 0;
  } else if (active.length > 1) {
    state.followIndex = (state.followIndex + 1) % active.length;
    showToast(`Suivi bille ${state.followIndex + 1}/${active.length}`);
  } else {
    state.followMode = false;
  }
  syncSimButtons();
});

btnSound.addEventListener('click', () => {
  const on = sound.toggle();
  btnSound.textContent = on ? '🔊' : '🔇';
});

demoSelect.addEventListener('change', () => {
  physics.pause();
  state.followMode = false;
  state.connectorStartTileId = null;
  loadDemo(world, demoSelect.value);
  physics.reset();
  syncSimButtons();
  showToast('Circuit chargé ! Cliquez sur ▶ Lancer.');
});

// Modale d'aide
const helpModal = document.getElementById('help-modal');
document.getElementById('btn-help').addEventListener('click', () => helpModal.classList.remove('hidden'));
document.getElementById('btn-close-help').addEventListener('click', () => helpModal.classList.add('hidden'));
helpModal.addEventListener('click', (e) => {
  if (e.target === helpModal) helpModal.classList.add('hidden');
});

// Raccourcis clavier PC
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  if (e.key === 'r' || e.key === 'R') {
    state.placementRot = (state.placementRot + 1) % 6;
    sound.rotate();
    if (state.hoverHex) { updateGhost(state.hoverHex); updateHeightBadge(); }
  } else if (e.code === 'Space') {
    e.preventDefault();
    if (physics.running) physics.pause();
    else { clearGhost(); physics.start(); }
    syncSimButtons();
  } else if (e.key === 'Escape') {
    state.connectorStartTileId = null;
    updateSelectRing();
    updateContextBar();
    helpModal.classList.add('hidden');
  } else if (e.key === 'Delete' || e.key === 'Backspace') {
    state.selectedTool = 'delete_tool';
    state.activeCat = 'tools';
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.cat === 'tools'));
    renderPalette();
    updateContextBar();
  } else if (e.key === 'f' || e.key === 'F') {
    btnFollow.click();
  }
});

// Statistiques de billes
physics.onStatsChange = ({ finished, total }) => {
  scoreFinishedEl.textContent = String(finished);
  scoreTotalEl.textContent = String(total);
};

// Redimensionnement responsive
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// --- Boucle principale d'animation ---
let lastTime = performance.now();
const followTargetPos = new THREE.Vector3();
const followCamPos = new THREE.Vector3();

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  physics.update(dt);

  // Caméra de suivi fluide d'une bille active
  if (state.followMode) {
    const active = physics.getActiveMarbles();
    if (active.length > 0) {
      const m = active[state.followIndex % active.length];
      followTargetPos.copy(m.pos);
      controls.target.lerp(followTargetPos, Math.min(1, dt * 6));
      followCamPos.set(m.pos.x + 3.6, m.pos.y + 3.8, m.pos.z + 4.4);
      camera.position.lerp(followCamPos, Math.min(1, dt * 3.2));
    }
  }

  controls.update();
  renderer.render(scene, camera);
}

// --- Démarrage avec la Démo 1 prête à lancer ---
renderPalette();
updateContextBar();
loadDemo(world, 'starter');
physics.reset();
syncSimButtons();
requestAnimationFrame(animate);
