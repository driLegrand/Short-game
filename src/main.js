import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PIECE_CATALOG, PIECE_BY_ID, BOARD_TOP_Y } from './config.js';
import { hexToWorld, worldToHex, isInsideBoard, halfToY, getAlignedDirection, oppositeDir } from './hex.js';
import { World } from './world.js';
import {
  buildBoardMesh, buildItemMesh, buildConnectorMesh,
  buildTrampolineArcPreview, buildBridgeSpanPreview, applyGhostStyling, MATS,
  BOARD_CELL_W, BOARD_CELL_H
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
  bridgeSpan: 'auto',
  platformManualHalf: null,
  connectorStartTileId: null,
  movingItemId: null,
  underPlatformMode: false,
  altHeld: false,
  hoverHit: null,
  hoverHex: null,
  lastPointerPos: null,
  followMode: false,
  followIndex: 0
};

// --- Historique Undo / Redo ---
const MAX_UNDO = 40;
const undoStack = [];
const redoStack = [];

// --- Initialisation Three.js ---
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xeef2f6);
scene.fog = new THREE.Fog(0xeef2f6, 55, 170);

const initW = container.clientWidth || window.innerWidth;
const initH = container.clientHeight || window.innerHeight;
const camera = new THREE.PerspectiveCamera(46, initW / Math.max(1, initH), 0.15, 2500);
camera.position.set(10.5, 11.5, 13.5);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(initW, initH);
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
dirLight.shadow.camera.far = 80;
const d = 18;
dirLight.shadow.camera.left = -d;
dirLight.shadow.camera.right = d;
dirLight.shadow.camera.top = d;
dirLight.shadow.camera.bottom = -d;
dirLight.shadow.bias = -0.0006;
scene.add(dirLight);
scene.add(dirLight.target);

const fillLight = new THREE.DirectionalLight(0xdbeafe, 0.4);
fillLight.position.set(-14, 10, -10);
scene.add(fillLight);
scene.add(fillLight.target);

// Caméra orbitale fluide PC + Tactile Mobile
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.maxPolarAngle = Math.PI * 0.485;
controls.minDistance = 3.5;
controls.maxDistance = 600;
controls.screenSpacePanning = true;
controls.target.set(0, 0.8, 0.5);

// --- Plateau & Monde ---
const { group: boardGroup } = buildBoardMesh();
scene.add(boardGroup);

const world = new World();
const itemsGroup = new THREE.Group();
const connectorsGroup = new THREE.Group();
const helpersGroup = new THREE.Group();
scene.add(itemsGroup, connectorsGroup, helpersGroup);

const itemMeshes = new Map();
const connectorMeshes = new Map();

// Anneau de sélection (départ de connecteur ou pièce en cours de déplacement)
const selectRing = new THREE.Mesh(
  new THREE.RingGeometry(0.86, 1.04, 6),
  MATS.selectHighlight
);
selectRing.rotation.x = -Math.PI / 2;
selectRing.rotation.z = Math.PI / 6;
selectRing.visible = false;
helpersGroup.add(selectRing);

// Anneau de survol sur pièce existante (PC : feedback visuel immédiat)
const hoverRingMat = new THREE.MeshBasicMaterial({
  color: 0x0284c7,
  transparent: true,
  opacity: 0.72,
  side: THREE.DoubleSide
});
const hoverRing = new THREE.Mesh(
  new THREE.RingGeometry(0.88, 1.03, 6),
  hoverRingMat
);
hoverRing.rotation.x = -Math.PI / 2;
hoverRing.rotation.z = Math.PI / 6;
hoverRing.visible = false;
helpersGroup.add(hoverRing);

let ghostGroup = null;
let trampArcPreview = null;
let bridgeSpanPreview = null;
let connectorGhost = null;

// --- Moteur physique Rapier3D (WASM) ---
await PhysicsEngine.init();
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

// --- Helpers Undo / Redo ---
function pushUndo() {
  undoStack.push(world.exportSnapshot());
  if (undoStack.length > MAX_UNDO) undoStack.shift();
  redoStack.length = 0;
  syncUndoButtons();
}

function clearUndoHistory() {
  undoStack.length = 0;
  redoStack.length = 0;
  syncUndoButtons();
}

function performUndo() {
  if (!undoStack.length) return;
  if (physics.running) {
    physics.pause();
    syncSimButtons();
  }
  redoStack.push(world.exportSnapshot());
  const snap = undoStack.pop();
  state.connectorStartTileId = null;
  state.movingItemId = null;
  hideContextMenu();
  world.importSnapshot(snap);
  sound.rotate();
  syncUndoButtons();
  updateContextBar();
  refreshHoverFromLastPointer();
}

function performRedo() {
  if (!redoStack.length) return;
  if (physics.running) {
    physics.pause();
    syncSimButtons();
  }
  undoStack.push(world.exportSnapshot());
  const snap = redoStack.pop();
  state.connectorStartTileId = null;
  state.movingItemId = null;
  hideContextMenu();
  world.importSnapshot(snap);
  sound.rotate();
  syncUndoButtons();
  updateContextBar();
  refreshHoverFromLastPointer();
}

// --- Mode Sous dalle (passage à travers les plaques transparentes) ---
function isUnderPlatformActive() {
  return state.underPlatformMode || state.altHeld;
}

function syncUnderPlatformVisuals() {
  const active = isUnderPlatformActive();
  if (MATS.platformGlass) {
    MATS.platformGlass.opacity = active ? 0.16 : 0.48;
    MATS.platformGlass.needsUpdate = true;
  }
  btnUnderPlatform.classList.toggle('btn-under-active', active);
  refreshHoverFromLastPointer();
}

function getMovingIgnoreIds() {
  if (!state.movingItemId) return null;
  const item = world.items.get(state.movingItemId);
  if (!item) return null;
  if (item.platformGroupId) {
    const ids = new Set();
    for (const it of world.items.values()) {
      if (it.platformGroupId === item.platformGroupId) ids.add(it.id);
    }
    return ids;
  }
  return new Set([item.id]);
}

// --- Résolution unifiée de la hauteur de pose (dessus, dessous ou entre plaques transparentes) ---
function resolvePlacementInfo(hit, typeId, ignoreIds = null) {
  if (!hit || !hit.object || hit.object.userData.q === undefined) return null;
  const ud = hit.object.userData;
  const { q, r } = ud;
  if (!isInsideBoard(q, r)) return null;
  const def = PIECE_BY_ID[typeId];
  if (!def || !['tile', 'block', 'platform'].includes(def.kind)) return null;

  if (def.kind === 'platform') {
    let baseHalf;
    if (state.platformManualHalf !== null) {
      baseHalf = world.resolvePlatformBaseHalf(def.id, q, r, state.platformManualHalf, ignoreIds);
    } else if (isUnderPlatformActive()) {
      // Si mode sous-dalle actif en Auto : propose de poser au-dessus du sol inférieur
      const lower = world.getLowerFloorTopHalf(q, r, ignoreIds);
      baseHalf = Math.max(2, lower);
    } else {
      baseHalf = world.resolvePlatformBaseHalf(def.id, q, r, null, ignoreIds);
    }
    const check = world.canPlaceItemAt(def.id, q, r, baseHalf, { ignoreIds });
    const hasAbove = world.getPlatformsInColumn(q, r).some(
      p => (!ignoreIds || !ignoreIds.has(p.id)) && p.baseHalf > baseHalf
    );
    return {
      q, r, baseHalf,
      blocked: !check.ok,
      error: check.error || null,
      isUnderPlatform: hasAbove
    };
  }

  // Pour tuiles et blocs : détermine la bande d'étage exacte selon l'objet touché
  let refHalf;
  if (isUnderPlatformActive()) {
    refHalf = 0;
    if (ud.pickType === 'item') {
      const hitItem = world.items.get(ud.itemId);
      if (hitItem && (!ignoreIds || !ignoreIds.has(hitItem.id))) {
        refHalf = hitItem.baseHalf;
      }
    }
  } else if (ud.pickType === 'hex') {
    refHalf = 0;
  } else if (ud.pickType === 'item') {
    const hitItem = world.items.get(ud.itemId);
    if (hitItem && (!ignoreIds || !ignoreIds.has(hitItem.id))) {
      refHalf = hitItem.kind === 'platform'
        ? (hitItem.baseHalf + hitItem.heightHalf)
        : hitItem.baseHalf;
    } else {
      refHalf = world.getTopHalf(q, r, ignoreIds);
    }
  } else {
    refHalf = world.getTopHalf(q, r, ignoreIds);
  }

  const baseHalf = world.getFloorTopHalfForRef(q, r, refHalf, ignoreIds);
  const check = world.canPlaceItemAt(def.id, q, r, baseHalf, { ignoreIds });
  const isUnderPlatform = world.getPlatformsInColumn(q, r).some(
    p => (!ignoreIds || !ignoreIds.has(p.id)) && p.baseHalf >= baseHalf
  );

  return {
    q, r, baseHalf,
    blocked: !check.ok,
    error: check.error || null,
    isUnderPlatform
  };
}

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
  if (bridgeSpanPreview) {
    helpersGroup.remove(bridgeSpanPreview);
    bridgeSpanPreview = null;
  }
  if (connectorGhost) {
    helpersGroup.remove(connectorGhost);
    connectorGhost = null;
  }
  hoverRing.visible = false;
}

function updateCursorClass(modeClass = '') {
  container.classList.remove(
    'cursor-place', 'cursor-action', 'cursor-move', 'cursor-delete', 'cursor-blocked'
  );
  if (modeClass) container.classList.add(modeClass);
}

function getHoveredTileForConnector(hit) {
  if (!hit || !hit.object) return null;
  const ud = hit.object.userData;
  if (ud.pickType === 'item') {
    const it = world.items.get(ud.itemId);
    if (it && it.kind === 'tile') return it;
  }
  if (ud.q !== undefined) {
    const tiles = world.getTilesInColumn(ud.q, ud.r);
    if (!tiles.length) return null;
    if (isUnderPlatformActive()) {
      const plats = world.getPlatformsInColumn(ud.q, ud.r);
      if (plats.length) {
        const minPlat = plats[0].baseHalf;
        const lowerTiles = tiles.filter(t => t.baseHalf < minPlat);
        if (lowerTiles.length) return lowerTiles[lowerTiles.length - 1];
      }
    }
    return tiles[tiles.length - 1];
  }
  return null;
}

function updateGhostFromHit(hit) {
  clearGhost();
  if (!hit || !hit.object) {
    updateCursorClass('');
    return;
  }

  const ud = hit.object.userData;

  // Mode déplacement en cours (une pièce est saisie)
  if (state.movingItemId) {
    const movingItem = world.items.get(state.movingItemId);
    if (!movingItem) {
      state.movingItemId = null;
      updateSelectRing();
      updateContextBar();
      return;
    }
    const ignoreIds = getMovingIgnoreIds();
    const info = resolvePlacementInfo(hit, movingItem.type, ignoreIds);
    if (!info) {
      updateCursorClass('cursor-move');
      return;
    }
    renderGhostPiece(movingItem.type, info, state.placementRot);
    updateCursorClass(info.blocked ? 'cursor-blocked' : 'cursor-move');
    return;
  }

  const def = PIECE_BY_ID[state.selectedTool];
  if (!def) return;

  // Outils interactifs (Déplacer, Tourner, Supprimer) -> anneau de survol coloré
  if (def.kind === 'tool') {
    if (ud.pickType === 'item') {
      const it = world.items.get(ud.itemId);
      if (it) {
        const { x, z } = hexToWorld(it.q, it.r);
        hoverRing.position.set(x, halfToY(it.baseHalf) + 0.04, z);
        if (def.id === 'delete_tool') {
          hoverRingMat.color.setHex(0xef4444);
          updateCursorClass('cursor-delete');
        } else if (def.id === 'rotate_tool') {
          hoverRingMat.color.setHex(it.kind === 'tile' ? 0x6dc21d : 0x94a3b8);
          updateCursorClass(it.kind === 'tile' ? 'cursor-action' : 'cursor-blocked');
        } else if (def.id === 'move_tool') {
          hoverRingMat.color.setHex(0x0284c7);
          updateCursorClass('cursor-move');
        }
        hoverRing.visible = true;
        return;
      }
    } else if (ud.pickType === 'connector' && def.id === 'delete_tool') {
      updateCursorClass('cursor-delete');
      return;
    }
    updateCursorClass('');
    return;
  }

  // Outils Connecteurs (Rail / Pont / Tyrolienne) -> aperçu live de la connexion !
  if (def.kind === 'connector') {
    const targetTile = getHoveredTileForConnector(hit);
    if (targetTile) {
      const { x, z } = hexToWorld(targetTile.q, targetTile.r);
      hoverRing.position.set(x, halfToY(targetTile.baseHalf) + 0.04, z);
      hoverRingMat.color.setHex(0x6dc21d);
      hoverRing.visible = true;
      updateCursorClass('cursor-action');

      if (state.connectorStartTileId && state.connectorStartTileId !== targetTile.id) {
        const startTile = world.items.get(state.connectorStartTileId);
        if (startTile) {
          const aligned = getAlignedDirection(startTile.q, startTile.r, targetTile.q, targetTile.r);
          if (aligned) {
            const fromPort = aligned.dir;
            const toPort = oppositeDir(fromPort);
            const hA = world.getPortBaseHalf(startTile, fromPort);
            const hB = world.getPortBaseHalf(targetTile, toPort);
            const validDist = aligned.dist >= def.minDist && aligned.dist <= def.maxDist;
            const validPorts = world.tileHasPort(startTile, fromPort) && world.tileHasPort(targetTile, toPort);
            const validZipline = def.id !== 'zipline' || hA > hB;
            const valid = validDist && validPorts && validZipline;

            const fakeConn = {
              id: -1,
              type: def.id,
              fromTileId: startTile.id,
              fromPort,
              toTileId: targetTile.id,
              toPort,
              dist: aligned.dist,
              runtime: {}
            };
            connectorGhost = buildConnectorMesh(fakeConn, world);
            if (connectorGhost) {
              applyGhostStyling(connectorGhost, !valid);
              helpersGroup.add(connectorGhost);
            }
            hoverRingMat.color.setHex(valid ? 0x6dc21d : 0xef4444);
            updateCursorClass(valid ? 'cursor-action' : 'cursor-blocked');
          }
        }
      }
    } else {
      updateCursorClass('');
    }
    return;
  }

  // Pose de bloc, plateau transparent ou tuile
  const info = resolvePlacementInfo(hit, def.id);
  if (!info) {
    updateCursorClass('');
    return;
  }
  renderGhostPiece(def.id, info, state.placementRot);
  updateCursorClass(info.blocked ? 'cursor-blocked' : 'cursor-place');
}

function renderGhostPiece(typeId, info, rot) {
  const def = PIECE_BY_ID[typeId];
  if (!def) return;

  if (def.kind === 'platform') {
    const cells = world.getPlatformFootprint(def.id, info.q, info.r);
    ghostGroup = new THREE.Group();
    cells.forEach((c, idx) => {
      const fakePlat = {
        id: -1,
        type: def.id,
        kind: 'platform',
        q: c.q,
        r: c.r,
        baseHalf: info.baseHalf,
        heightHalf: def.heightHalf,
        rot: 0,
        isPillar: false,
        isPlatformCenter: idx === 0,
        meta: {}
      };
      const cellMesh = buildItemMesh(fakePlat, world);
      applyGhostStyling(cellMesh, info.blocked);
      ghostGroup.add(cellMesh);
    });
    helpersGroup.add(ghostGroup);
    return;
  }

  const activeBridgeSpan = state.movingItemId
    ? (world.items.get(state.movingItemId)?.meta?.bridgeSpan ?? state.bridgeSpan)
    : state.bridgeSpan;

  const fakeItem = {
    id: -1,
    type: def.id,
    kind: def.kind,
    q: info.q,
    r: info.r,
    baseHalf: info.baseHalf,
    heightHalf: def.heightHalf,
    rot,
    isPillar: def.kind === 'block' && world.hasTileBelow(info.q, info.r, info.baseHalf),
    meta: def.id === 'bridge' ? { bridgeSpan: activeBridgeSpan } : {}
  };

  ghostGroup = buildItemMesh(fakeItem, world);
  applyGhostStyling(ghostGroup, info.blocked);
  helpersGroup.add(ghostGroup);

  if (def.id === 'trampoline' && !info.blocked) {
    trampArcPreview = buildTrampolineArcPreview(info.q, info.r, info.baseHalf, rot);
    helpersGroup.add(trampArcPreview);
  } else if (def.id === 'bridge' && !info.blocked) {
    bridgeSpanPreview = buildBridgeSpanPreview(info.q, info.r, info.baseHalf, rot, world, activeBridgeSpan);
    helpersGroup.add(bridgeSpanPreview);
  }
}

function updateSelectRing() {
  const activeId = state.movingItemId || state.connectorStartTileId;
  if (!activeId) {
    selectRing.visible = false;
    return;
  }
  const item = world.items.get(activeId);
  if (!item) {
    state.connectorStartTileId = null;
    state.movingItemId = null;
    selectRing.visible = false;
    return;
  }
  const { x, z } = hexToWorld(item.q, item.r);
  selectRing.position.set(x, halfToY(item.baseHalf) + 0.03, z);
  selectRing.visible = true;
}

// --- Raycasting & Interaction PC / Mobile ---
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();

function setNDC(clientX, clientY) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
}

function shouldSkipHitInUnderPlatformMode(hit) {
  const ud = hit.object?.userData;
  if (!ud) return false;

  if (ud.pickType === 'item') {
    const it = world.items.get(ud.itemId);
    if (!it) return false;
    if (it.kind === 'platform') return true;
    const plats = world.getPlatformsInColumn(it.q, it.r);
    if (plats.length && it.baseHalf >= plats[0].baseHalf) return true;
    return false;
  }

  if (ud.pickType === 'connector') {
    const conn = world.connectors.get(ud.connectorId);
    if (!conn) return false;
    const tA = world.items.get(conn.fromTileId);
    const tB = world.items.get(conn.toTileId);
    const aAbove = tA && world.getPlatformsInColumn(tA.q, tA.r).some(p => tA.baseHalf >= p.baseHalf);
    const bAbove = tB && world.getPlatformsInColumn(tB.q, tB.r).some(p => tB.baseHalf >= p.baseHalf);
    if (aAbove || bAbove) return true;
  }

  return false;
}

const GROUND_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), -BOARD_TOP_Y);
const groundHitPt = new THREE.Vector3();

function raycastScene(clientX, clientY) {
  setNDC(clientX, clientY);
  raycaster.setFromCamera(pointerNDC, camera);
  const targets = [...connectorsGroup.children, ...itemsGroup.children];
  const hits = raycaster.intersectObjects(targets, true);

  const ignoreMoveIds = getMovingIgnoreIds();
  const skipPlatforms = isUnderPlatformActive();

  for (const h of hits) {
    const ud = h.object?.userData;
    if (ignoreMoveIds && ud?.pickType === 'item' && ignoreMoveIds.has(ud.itemId)) {
      continue;
    }
    if (skipPlatforms && shouldSkipHitInUnderPlatformMode(h)) {
      continue;
    }
    return h;
  }

  // Intersection analytique avec le plateau infini (aucune limite de rayon)
  if (raycaster.ray.intersectPlane(GROUND_PLANE, groundHitPt)) {
    const dist = groundHitPt.distanceTo(camera.position);
    const maxPickDist = Math.max(120, camera.position.distanceTo(controls.target) * 5.0);
    if (dist <= maxPickDist) {
      const { q, r } = worldToHex(groundHitPt.x, groundHitPt.z);
      return {
        point: groundHitPt.clone(),
        distance: dist,
        object: { userData: { pickType: 'hex', q, r } }
      };
    }
  }
  return null;
}

function refreshHoverFromLastPointer() {
  if (!state.lastPointerPos) return;
  const hit = raycastScene(state.lastPointerPos.x, state.lastPointerPos.y);
  state.hoverHit = hit;
  if (hit && hit.object.userData.q !== undefined) {
    state.hoverHex = { q: hit.object.userData.q, r: hit.object.userData.r };
  } else {
    state.hoverHex = null;
  }
  updateGhostFromHit(hit);
  updateHeightBadge();
}

// --- Pointeur Souris / Tactile ---
let leftDownPos = null;
let leftDownTime = 0;
let rightDownPos = null;
let rightDownTime = 0;
const activePointerIds = new Set();

renderer.domElement.addEventListener('contextmenu', (e) => {
  e.preventDefault();
});

renderer.domElement.addEventListener('pointerdown', (e) => {
  // Ferme le menu contextuel dès qu'on clique sur la scène
  hideContextMenu();

  // Clic molette (button === 1) : Pipette rapide
  if (e.button === 1) {
    e.preventDefault();
    const hit = raycastScene(e.clientX, e.clientY);
    if (hit) pickEyedropper(hit);
    return;
  }

  activePointerIds.add(e.pointerId);
  if (activePointerIds.size === 1 && e.button === 0) {
    leftDownPos = { x: e.clientX, y: e.clientY };
    leftDownTime = performance.now();
  } else {
    leftDownPos = null;
  }

  if (e.button === 2) {
    rightDownPos = { x: e.clientX, y: e.clientY };
    rightDownTime = performance.now();
  }
});

renderer.domElement.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse') {
    state.lastPointerPos = { x: e.clientX, y: e.clientY };
    if (activePointerIds.size === 0) {
      const hit = raycastScene(e.clientX, e.clientY);
      state.hoverHit = hit;
      if (hit && hit.object.userData.q !== undefined) {
        state.hoverHex = { q: hit.object.userData.q, r: hit.object.userData.r };
      } else {
        state.hoverHex = null;
      }
      updateGhostFromHit(hit);
      updateHeightBadge();
    }
  }
});

renderer.domElement.addEventListener('pointerup', (e) => {
  const wasSingle = activePointerIds.size === 1 && activePointerIds.has(e.pointerId);
  activePointerIds.delete(e.pointerId);

  // Clic droit court (PC) : annule une action en cours ou ouvre le menu contextuel sur la pièce
  if (e.button === 2 && rightDownPos) {
    const dist = Math.hypot(e.clientX - rightDownPos.x, e.clientY - rightDownPos.y);
    rightDownPos = null;
    if (dist < 6) {
      if (state.movingItemId || state.connectorStartTileId) {
        cancelActiveModes();
        showToast('Action annulée.');
        return;
      }
      const hit = raycastScene(e.clientX, e.clientY);
      if (hit && (hit.object.userData.pickType === 'item' || hit.object.userData.pickType === 'connector')) {
        openContextMenuForHit(hit, e.clientX, e.clientY);
      }
    }
    return;
  }

  if (!wasSingle || !leftDownPos || e.button !== 0) return;

  const dist = Math.hypot(e.clientX - leftDownPos.x, e.clientY - leftDownPos.y);
  leftDownPos = null;

  // Clic/tap sans glissement = action de construction (tolérance élargie sur tactile)
  const tapThreshold = e.pointerType === 'touch' ? 14 : 8;
  if (dist < tapThreshold) {
    handleGridTap(e.clientX, e.clientY);
  }
});

renderer.domElement.addEventListener('pointercancel', (e) => {
  activePointerIds.delete(e.pointerId);
  if (activePointerIds.size === 0) {
    leftDownPos = null;
    rightDownPos = null;
  }
});

window.addEventListener('pointerup', (e) => {
  activePointerIds.delete(e.pointerId);
});

window.addEventListener('pointercancel', (e) => {
  activePointerIds.delete(e.pointerId);
});

function ensurePausedForEdit() {
  if (physics.running) {
    physics.pause();
    syncSimButtons();
  }
}

function cancelActiveModes() {
  state.connectorStartTileId = null;
  state.movingItemId = null;
  updateSelectRing();
  updateContextBar();
  refreshHoverFromLastPointer();
}

function selectTool(toolId, switchTab = false) {
  const def = PIECE_BY_ID[toolId];
  if (!def) return;
  state.selectedTool = toolId;
  state.connectorStartTileId = null;
  state.movingItemId = null;
  if (switchTab && def.cat) {
    state.activeCat = def.cat;
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.cat === def.cat));
  }
  updateSelectRing();
  renderPalette();
  syncQuickToolButtons();
  updateContextBar();
  refreshHoverFromLastPointer();
}

function startMoveItem(itemId) {
  const item = world.items.get(itemId);
  if (!item) return;
  state.connectorStartTileId = null;
  state.movingItemId = item.id;
  state.placementRot = item.rot || 0;
  updateSelectRing();
  updateContextBar();
  sound.rotate();
  refreshHoverFromLastPointer();
}

function pickEyedropper(hit) {
  const ud = hit?.object?.userData;
  if (!ud) return;
  if (ud.pickType === 'item') {
    const it = world.items.get(ud.itemId);
    if (!it) return;
    state.placementRot = it.rot || 0;
    selectTool(it.type, true);
    sound.rotate();
    showToast(`Pipette : ${PIECE_BY_ID[it.type]?.name || it.type}`);
  } else if (ud.pickType === 'connector') {
    const conn = world.connectors.get(ud.connectorId);
    if (!conn) return;
    selectTool(conn.type, true);
    sound.rotate();
    showToast(`Pipette : ${PIECE_BY_ID[conn.type]?.name || conn.type}`);
  }
}

function handleGridTap(clientX, clientY) {
  const hit = raycastScene(clientX, clientY);
  if (!hit) return;

  const ud = hit.object.userData;

  // 1. Dépose d'une pièce en cours de déplacement
  if (state.movingItemId) {
    const movingItem = world.items.get(state.movingItemId);
    if (!movingItem) {
      cancelActiveModes();
      return;
    }
    const ignoreIds = getMovingIgnoreIds();
    const info = resolvePlacementInfo(hit, movingItem.type, ignoreIds);
    if (!info) return;
    if (info.blocked) {
      showToast(info.error || 'Emplacement bloqué.');
      return;
    }
    ensurePausedForEdit();
    pushUndo();
    const res = world.moveItem(movingItem.id, info.q, info.r, state.placementRot, {
      forcedBaseHalf: info.baseHalf
    });
    if (res && res.error) {
      undoStack.pop();
      syncUndoButtons();
      showToast(res.error);
    } else {
      sound.place();
      state.movingItemId = null;
      updateSelectRing();
      updateContextBar();
      refreshHoverFromLastPointer();
    }
    return;
  }

  const def = PIECE_BY_ID[state.selectedTool];
  if (!def) return;

  // 2. Outil Déplacer (saisie d'une pièce existante)
  if (def.id === 'move_tool') {
    if (ud.pickType === 'item') {
      startMoveItem(ud.itemId);
    } else {
      showToast('Cliquez sur une pièce posée pour la déplacer.');
    }
    return;
  }

  ensurePausedForEdit();

  // 3. Outil Supprimer
  if (def.id === 'delete_tool') {
    if (ud.pickType === 'connector') {
      pushUndo();
      world.removeConnector(ud.connectorId);
      sound.remove();
      refreshHoverFromLastPointer();
    } else if (ud.pickType === 'item') {
      pushUndo();
      world.removeItem(ud.itemId);
      sound.remove();
      refreshHoverFromLastPointer();
    }
    return;
  }

  // 4. Outil Tourner une tuile existante
  if (def.id === 'rotate_tool') {
    if (ud.pickType === 'item') {
      const it = world.items.get(ud.itemId);
      if (it && it.kind === 'tile') {
        pushUndo();
        world.rotateItem(ud.itemId, 1);
        sound.rotate();
        refreshHoverFromLastPointer();
      } else {
        showToast('Seules les tuiles peuvent pivoter.');
      }
    }
    return;
  }

  // 5. Outils Connecteurs (Rail / Pont / Tyrolienne)
  if (def.kind === 'connector') {
    const clickedTile = getHoveredTileForConnector(hit);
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
        refreshHoverFromLastPointer();
        return;
      }
      pushUndo();
      const res = world.addConnector(def.id, state.connectorStartTileId, clickedTile.id);
      if (res && res.error) {
        undoStack.pop();
        syncUndoButtons();
        showToast(res.error);
      } else {
        sound.place();
        state.connectorStartTileId = null;
        updateSelectRing();
        updateContextBar();
        refreshHoverFromLastPointer();
      }
    }
    return;
  }

  // 6. Pose de bloc, plateau transparent ou tuile (gère dessus, dessous et entre dalles !)
  const info = resolvePlacementInfo(hit, def.id);
  if (!info) return;
  if (info.blocked) {
    showToast(info.error || 'Emplacement bloqué.');
    return;
  }

  pushUndo();
  const res = world.addItem(def.id, info.q, info.r, state.placementRot, {
    ballCount: state.startBallCount,
    bridgeSpan: def.id === 'bridge' ? state.bridgeSpan : undefined,
    forcedBaseHalf: info.baseHalf
  });
  if (res && res.error) {
    undoStack.pop();
    syncUndoButtons();
    showToast(res.error);
  } else if (res) {
    sound.place();
    refreshHoverFromLastPointer();
  }
}

// --- Menu contextuel rapide (clic droit court PC) ---
const pieceCtxMenu = document.getElementById('piece-context-menu');

function hideContextMenu() {
  pieceCtxMenu.classList.add('hidden');
  pieceCtxMenu.innerHTML = '';
}

function openContextMenuForHit(hit, clientX, clientY) {
  const ud = hit.object.userData;
  pieceCtxMenu.innerHTML = '';

  const addHeader = (title, metaText = '') => {
    const h = document.createElement('div');
    h.className = 'ctx-menu-header';
    h.innerHTML = `<span>${title}</span><span>${metaText}</span>`;
    pieceCtxMenu.appendChild(h);
  };

  const addAction = (label, kbd, onClick, isDanger = false) => {
    const btn = document.createElement('button');
    btn.className = 'ctx-menu-item' + (isDanger ? ' danger' : '');
    btn.innerHTML = `<span>${label}</span>${kbd ? `<span class="ctx-menu-kbd">${kbd}</span>` : ''}`;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      hideContextMenu();
      onClick();
    });
    pieceCtxMenu.appendChild(btn);
  };

  if (ud.pickType === 'item') {
    const item = world.items.get(ud.itemId);
    if (!item) return;
    const def = PIECE_BY_ID[item.type];
    const lvl = item.baseHalf / 2;
    addHeader(def?.name || item.type, `Niv. ${Number.isInteger(lvl) ? lvl : lvl.toFixed(1)}`);

    if (item.kind === 'tile') {
      addAction('↻ Tourner +60°', 'E', () => {
        ensurePausedForEdit();
        pushUndo();
        world.rotateItem(item.id, 1);
        sound.rotate();
        refreshHoverFromLastPointer();
      });
      addAction('↺ Tourner −60°', 'Maj+E', () => {
        ensurePausedForEdit();
        pushUndo();
        world.rotateItem(item.id, -1);
        sound.rotate();
        refreshHoverFromLastPointer();
      });
    }

    if (item.type === 'start') {
      const cur = item.meta?.ballCount ?? 'auto';
      const nextMap = { auto: 3, 3: 2, 2: 1, 1: 'auto' };
      const curLabel = cur === 'auto' ? 'Auto' : String(cur);
      addAction(`⚽ Billes : ${curLabel} → Suivant`, '', () => {
        ensurePausedForEdit();
        pushUndo();
        const nextVal = nextMap[cur] ?? 'auto';
        world.setStartBallCount(item.id, nextVal);
        sound.rotate();
        showToast(`Départ réglé sur : ${nextVal === 'auto' ? 'Auto' : nextVal + ' bille(s)'}`);
      });
    }

    if (item.type === 'bridge') {
      const cur = item.meta?.bridgeSpan ?? 'auto';
      const nextMap = { auto: 2, 2: 3, 3: 'auto' };
      const labelMap = { auto: 'Auto', 2: '2 hex', 3: '3 hex' };
      addAction(`🌉 Portée : ${labelMap[cur] || 'Auto'} → Suivant`, '', () => {
        ensurePausedForEdit();
        pushUndo();
        const nextVal = nextMap[cur] ?? 'auto';
        world.setBridgeSpan(item.id, nextVal);
        sound.rotate();
        showToast(`Portée du pont : ${labelMap[nextVal]}`);
      });
    }

    addAction('✋ Déplacer', 'M', () => {
      startMoveItem(item.id);
    });

    addAction('🧪 Copier (Pipette)', 'I', () => {
      state.placementRot = item.rot || 0;
      selectTool(item.type, true);
      sound.rotate();
    });

    addAction('🗑 Supprimer', 'Suppr', () => {
      ensurePausedForEdit();
      pushUndo();
      world.removeItem(item.id);
      sound.remove();
      refreshHoverFromLastPointer();
    }, true);
  } else if (ud.pickType === 'connector') {
    const conn = world.connectors.get(ud.connectorId);
    if (!conn) return;
    const def = PIECE_BY_ID[conn.type];
    addHeader(def?.name || conn.type, `${conn.dist} hex`);

    addAction('🧪 Copier (Pipette)', 'I', () => {
      selectTool(conn.type, true);
      sound.rotate();
    });

    addAction('🗑 Supprimer', 'Suppr', () => {
      ensurePausedForEdit();
      pushUndo();
      world.removeConnector(conn.id);
      sound.remove();
      refreshHoverFromLastPointer();
    }, true);
  } else {
    return;
  }

  pieceCtxMenu.classList.remove('hidden');
  const rect = pieceCtxMenu.getBoundingClientRect();
  const x = Math.min(clientX + 6, window.innerWidth - rect.width - 10);
  const y = Math.min(clientY + 6, window.innerHeight - rect.height - 10);
  pieceCtxMenu.style.left = `${Math.max(8, x)}px`;
  pieceCtxMenu.style.top = `${Math.max(8, y)}px`;
}

// --- Interface utilisateur (HUD) ---
const paletteEl = document.getElementById('palette-items');
const ctxNameEl = document.getElementById('context-piece-name');
const ctxHintEl = document.getElementById('context-hint');
const ctxHeightEl = document.getElementById('context-height');
const btnUnderPlatform = document.getElementById('btn-under-platform');
const btnRotateCcwCtx = document.getElementById('btn-rotate-ccw-ctx');
const btnRotateCtx = document.getElementById('btn-rotate-ctx');
const btnStartBalls = document.getElementById('btn-start-balls');
const startBallsVal = document.getElementById('start-balls-val');
const btnBridgeSpan = document.getElementById('btn-bridge-span');
const bridgeSpanVal = document.getElementById('bridge-span-val');
const btnCancelCtx = document.getElementById('btn-cancel-ctx');
const platformHeightCtrl = document.getElementById('platform-height-ctrl');
const btnPlatDown = document.getElementById('btn-plat-down');
const btnPlatMode = document.getElementById('btn-plat-mode');
const btnPlatUp = document.getElementById('btn-plat-up');
const platHeightVal = document.getElementById('plat-height-val');
const btnPlay = document.getElementById('btn-play');
const btnPause = document.getElementById('btn-pause');
const btnReset = document.getElementById('btn-reset');
const btnFollow = document.getElementById('btn-follow');
const btnUndo = document.getElementById('btn-undo');
const btnRedo = document.getElementById('btn-redo');
const btnSound = document.getElementById('btn-sound');
const demoSelect = document.getElementById('demo-select');
const scoreFinishedEl = document.getElementById('score-finished');
const scoreTotalEl = document.getElementById('score-total');
const toastEl = document.getElementById('toast');
const quickToolBtns = document.querySelectorAll('.quick-tool-btn');

function updateHeightBadge() {
  if (!ctxHeightEl) return;
  if (!state.hoverHit || !state.hoverHex || !isInsideBoard(state.hoverHex.q, state.hoverHex.r)) {
    ctxHeightEl.classList.add('hidden');
    ctxHeightEl.classList.remove('under-floor');
    return;
  }

  const activeType = state.movingItemId
    ? world.items.get(state.movingItemId)?.type
    : state.selectedTool;
  const def = PIECE_BY_ID[activeType];

  if (def && ['tile', 'block', 'platform'].includes(def.kind)) {
    const info = resolvePlacementInfo(state.hoverHit, def.id, getMovingIgnoreIds());
    if (info) {
      const lvl = info.baseHalf / 2;
      const lvlStr = Number.isInteger(lvl) ? lvl : lvl.toFixed(1);
      ctxHeightEl.textContent = info.isUnderPlatform
        ? `Niv. ${lvlStr} (Sous dalle)`
        : `Niv. ${lvlStr}`;
      ctxHeightEl.classList.toggle('under-floor', info.isUnderPlatform);
      ctxHeightEl.classList.remove('hidden');
      return;
    }
  }

  const lvl = world.getTopHalf(state.hoverHex.q, state.hoverHex.r) / 2;
  ctxHeightEl.textContent = `Niv. ${Number.isInteger(lvl) ? lvl : lvl.toFixed(1)}`;
  ctxHeightEl.classList.remove('under-floor');
  ctxHeightEl.classList.remove('hidden');
}

function syncPlatformHeightLabel() {
  if (state.platformManualHalf === null) {
    platHeightVal.textContent = 'Auto';
  } else {
    const lvl = state.platformManualHalf / 2;
    platHeightVal.textContent = `Niv. ${Number.isInteger(lvl) ? lvl : lvl.toFixed(1)}`;
  }
}

function syncUndoButtons() {
  btnUndo.disabled = undoStack.length === 0;
  btnRedo.disabled = redoStack.length === 0;
}

function syncQuickToolButtons() {
  quickToolBtns.forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tool === state.selectedTool);
  });
}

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
          pushUndo();
          world.clear();
          demoSelect.value = 'empty';
          syncSimButtons();
          showToast('Plateau vidé (Ctrl+Z pour annuler).');
        }
        return;
      }
      selectTool(p.id, false);
    });
    paletteEl.appendChild(card);
  }
}

function updateContextBar() {
  if (state.movingItemId) {
    const movingItem = world.items.get(state.movingItemId);
    const mDef = movingItem ? PIECE_BY_ID[movingItem.type] : null;
    ctxNameEl.textContent = `Déplacer : ${mDef?.name || 'Pièce'}`;
    ctxHintEl.textContent = 'Cliquez pour reposer (R / Maj+R pour pivoter, Tab pour sous dalle, Échap pour annuler).';
    const isTile = movingItem?.kind === 'tile';
    btnRotateCtx.classList.toggle('hidden', !isTile);
    btnRotateCcwCtx.classList.toggle('hidden', !isTile);
    btnStartBalls.classList.add('hidden');
    btnBridgeSpan.classList.add('hidden');
    platformHeightCtrl.classList.toggle('hidden', movingItem?.kind !== 'platform');
    syncPlatformHeightLabel();
    btnCancelCtx.classList.remove('hidden');
    return;
  }

  const def = PIECE_BY_ID[state.selectedTool];
  if (!def) return;
  ctxNameEl.textContent = def.name;
  if (def.kind === 'connector' && state.connectorStartTileId) {
    ctxHintEl.textContent = 'Cliquez maintenant sur la tuile d\'arrivée alignée (clic droit ou Échap pour annuler).';
  } else {
    ctxHintEl.textContent = def.hint || '';
  }

  const showRot = def.kind === 'tile';
  btnRotateCtx.classList.toggle('hidden', !showRot);
  btnRotateCcwCtx.classList.toggle('hidden', !showRot);
  btnStartBalls.classList.toggle('hidden', def.id !== 'start');
  btnBridgeSpan.classList.toggle('hidden', def.id !== 'bridge');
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
const toolbarEl = document.getElementById('toolbar');
const btnToggleToolbar = document.getElementById('btn-toggle-toolbar');

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    state.activeCat = btn.dataset.cat;
    renderPalette();
    if (toolbarEl.classList.contains('collapsed')) {
      toolbarEl.classList.remove('collapsed');
      btnToggleToolbar.setAttribute('aria-expanded', 'true');
    }
  });
});

// Outils rapides dans la barre d'onglets
quickToolBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    selectTool(btn.dataset.tool, false);
  });
});

btnToggleToolbar.addEventListener('click', () => {
  const collapsed = toolbarEl.classList.toggle('collapsed');
  btnToggleToolbar.setAttribute('aria-expanded', String(!collapsed));
});

btnUnderPlatform.addEventListener('click', () => {
  state.underPlatformMode = !state.underPlatformMode;
  syncUnderPlatformVisuals();
  sound.rotate();
  showToast(state.underPlatformMode
    ? 'Mode Sous dalle activé : le curseur traverse les plaques transparentes.'
    : 'Mode Sous dalle désactivé.');
});

btnRotateCtx.addEventListener('click', () => {
  state.placementRot = (state.placementRot + 1) % 6;
  sound.rotate();
  refreshHoverFromLastPointer();
});

btnRotateCcwCtx.addEventListener('click', () => {
  state.placementRot = (state.placementRot + 5) % 6;
  sound.rotate();
  refreshHoverFromLastPointer();
});

const START_BALL_MODES = ['auto', 3, 2, 1];
btnStartBalls.addEventListener('click', () => {
  const idx = START_BALL_MODES.indexOf(state.startBallCount);
  state.startBallCount = START_BALL_MODES[(idx + 1) % START_BALL_MODES.length];
  startBallsVal.textContent = state.startBallCount === 'auto' ? 'Auto' : String(state.startBallCount);
  sound.rotate();
});

const BRIDGE_SPAN_MODES = ['auto', 2, 3];
const BRIDGE_SPAN_LABELS = { auto: 'Auto', 2: '2 hex', 3: '3 hex' };
btnBridgeSpan.addEventListener('click', () => {
  const idx = BRIDGE_SPAN_MODES.indexOf(state.bridgeSpan);
  state.bridgeSpan = BRIDGE_SPAN_MODES[(idx + 1) % BRIDGE_SPAN_MODES.length];
  bridgeSpanVal.textContent = BRIDGE_SPAN_LABELS[state.bridgeSpan];
  sound.rotate();
  refreshHoverFromLastPointer();
});

btnCancelCtx.addEventListener('click', () => {
  cancelActiveModes();
});

btnPlatDown.addEventListener('click', () => {
  state.platformManualHalf = state.platformManualHalf === null ? 3 : Math.max(2, state.platformManualHalf - 1);
  syncPlatformHeightLabel();
  sound.rotate();
  refreshHoverFromLastPointer();
});

btnPlatUp.addEventListener('click', () => {
  state.platformManualHalf = state.platformManualHalf === null ? 5 : state.platformManualHalf + 1;
  syncPlatformHeightLabel();
  sound.rotate();
  refreshHoverFromLastPointer();
});

btnPlatMode.addEventListener('click', () => {
  state.platformManualHalf = state.platformManualHalf === null ? 4 : null;
  syncPlatformHeightLabel();
  sound.rotate();
  refreshHoverFromLastPointer();
});

// Undo / Redo boutons
btnUndo.addEventListener('click', performUndo);
btnRedo.addEventListener('click', performRedo);

// Contrôles de simulation
btnPlay.addEventListener('click', () => {
  cancelActiveModes();
  hideContextMenu();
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
    showToast(`Suivi bille 1/${active.length}`);
  } else if (active.length > 1 && state.followIndex + 1 < active.length) {
    state.followIndex++;
    showToast(`Suivi bille ${state.followIndex + 1}/${active.length}`);
  } else {
    state.followMode = false;
    showToast('Suivi caméra désactivé.');
  }
  syncSimButtons();
});

btnSound.addEventListener('click', () => {
  const on = sound.toggle();
  btnSound.textContent = on ? '🔊' : '🔇';
});

function recenterCamera() {
  if (world.items.size === 0) {
    controls.target.set(0, 0.8, 0.5);
    camera.position.set(10.5, 11.5, 13.5);
    controls.update();
    return;
  }
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const it of world.items.values()) {
    const { x, z } = hexToWorld(it.q, it.r);
    const y0 = halfToY(it.baseHalf);
    const y1 = halfToY(it.baseHalf + it.heightHalf);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y0 < minY) minY = y0;
    if (y1 > maxY) maxY = y1;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  const cx = (minX + maxX) * 0.5;
  const cy = Math.max(0.8, (minY + maxY) * 0.45);
  const cz = (minZ + maxZ) * 0.5;
  const span = Math.max(10, maxX - minX, maxZ - minZ, (maxY - minY) * 1.6);
  const dist = Math.min(controls.maxDistance * 0.8, span * 1.15);
  controls.target.set(cx, cy, cz);
  camera.position.set(cx + dist * 0.56, cy + dist * 0.62, cz + dist * 0.72);
  controls.update();
}

demoSelect.addEventListener('change', () => {
  physics.pause();
  state.followMode = false;
  cancelActiveModes();
  hideContextMenu();
  clearUndoHistory();
  loadDemo(world, demoSelect.value);
  physics.reset();
  recenterCamera();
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

// Ferme le menu contextuel si on clique ailleurs dans le document
document.addEventListener('pointerdown', (e) => {
  if (!pieceCtxMenu.classList.contains('hidden') && !pieceCtxMenu.contains(e.target)) {
    hideContextMenu();
  }
});

// --- Raccourcis clavier PC ---
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA') return;

  // Maintenir Alt = mode Sous dalle temporaire
  if (e.key === 'Alt' && !state.altHeld) {
    state.altHeld = true;
    syncUnderPlatformVisuals();
    return;
  }

  // Undo / Redo (Ctrl+Z / Ctrl+Y / Ctrl+Maj+Z)
  if ((e.ctrlKey || e.metaKey) && !e.altKey) {
    const k = e.key.toLowerCase();
    if (k === 'z' && !e.shiftKey) {
      e.preventDefault();
      performUndo();
      return;
    }
    if (k === 'y' || (k === 'z' && e.shiftKey)) {
      e.preventDefault();
      performRedo();
      return;
    }
  }

  // Tab : bascule mode Sous dalle
  if (e.key === 'Tab') {
    e.preventDefault();
    state.underPlatformMode = !state.underPlatformMode;
    syncUnderPlatformVisuals();
    sound.rotate();
    showToast(state.underPlatformMode ? 'Mode Sous dalle activé (Tab)' : 'Mode Sous dalle désactivé');
    return;
  }

  const key = e.key.toLowerCase();

  // R / Maj+R : tourne l'aperçu (ou la tuile survolée si outil Tourner actif)
  if (key === 'r') {
    const delta = e.shiftKey ? 5 : 1;
    if (state.selectedTool === 'rotate_tool' && !state.movingItemId && state.hoverHit?.object?.userData?.pickType === 'item') {
      const it = world.items.get(state.hoverHit.object.userData.itemId);
      if (it && it.kind === 'tile') {
        ensurePausedForEdit();
        pushUndo();
        world.rotateItem(it.id, e.shiftKey ? -1 : 1);
        sound.rotate();
        refreshHoverFromLastPointer();
        return;
      }
    }
    state.placementRot = (state.placementRot + delta) % 6;
    sound.rotate();
    refreshHoverFromLastPointer();
    return;
  }

  // E / Maj+E : tourne directement la tuile posée sous le curseur sans changer d'outil !
  if (key === 'e') {
    const ud = state.hoverHit?.object?.userData;
    if (ud?.pickType === 'item') {
      const it = world.items.get(ud.itemId);
      if (it && it.kind === 'tile') {
        ensurePausedForEdit();
        pushUndo();
        world.rotateItem(it.id, e.shiftKey ? -1 : 1);
        sound.rotate();
        refreshHoverFromLastPointer();
        return;
      }
    }
    showToast('Survolez une tuile posée pour la faire pivoter avec E.');
    return;
  }

  // M : saisit directement la pièce survolée pour la déplacer (ou active l'outil Déplacer)
  if (key === 'm') {
    if (state.movingItemId) {
      cancelActiveModes();
      return;
    }
    const ud = state.hoverHit?.object?.userData;
    if (ud?.pickType === 'item') {
      startMoveItem(ud.itemId);
    } else {
      selectTool('move_tool', false);
    }
    return;
  }

  // I : Pipette sur la pièce survolée
  if (key === 'i') {
    if (state.hoverHit) pickEyedropper(state.hoverHit);
    return;
  }

  // Suppr / Backspace / X : supprime directement la pièce ou le rail survolé !
  if (e.key === 'Delete' || e.key === 'Backspace' || key === 'x') {
    const ud = state.hoverHit?.object?.userData;
    if (ud?.pickType === 'connector') {
      e.preventDefault();
      ensurePausedForEdit();
      pushUndo();
      world.removeConnector(ud.connectorId);
      sound.remove();
      refreshHoverFromLastPointer();
      return;
    }
    if (ud?.pickType === 'item') {
      e.preventDefault();
      ensurePausedForEdit();
      pushUndo();
      world.removeItem(ud.itemId);
      sound.remove();
      refreshHoverFromLastPointer();
      return;
    }
    selectTool('delete_tool', false);
    return;
  }

  if (e.code === 'Space') {
    e.preventDefault();
    if (physics.running) {
      physics.pause();
    } else {
      cancelActiveModes();
      hideContextMenu();
      clearGhost();
      physics.start();
    }
    syncSimButtons();
    return;
  }

  if (e.key === 'Escape') {
    hideContextMenu();
    helpModal.classList.add('hidden');
    if (state.movingItemId || state.connectorStartTileId) {
      cancelActiveModes();
    } else if (state.underPlatformMode) {
      state.underPlatformMode = false;
      syncUnderPlatformVisuals();
    }
    return;
  }

  if (key === 'f') {
    btnFollow.click();
    return;
  }

  if (key === 'c' || e.key === 'Home') {
    e.preventDefault();
    state.followMode = false;
    syncSimButtons();
    recenterCamera();
    showToast('Caméra recentrée sur le circuit.');
  }
});

window.addEventListener('keyup', (e) => {
  if (e.key === 'Alt' && state.altHeld) {
    state.altHeld = false;
    syncUnderPlatformVisuals();
  }
});

window.addEventListener('blur', () => {
  if (state.altHeld) {
    state.altHeld = false;
    syncUnderPlatformVisuals();
  }
});

// Statistiques de billes
physics.onStatsChange = ({ finished, total }) => {
  scoreFinishedEl.textContent = String(finished);
  scoreTotalEl.textContent = String(total);
};

// Redimensionnement responsive (y compris barres dynamiques mobile / visualViewport)
function handleResize() {
  const w = container.clientWidth || window.innerWidth;
  const h = container.clientHeight || window.innerHeight;
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
}
window.addEventListener('resize', handleResize);
window.visualViewport?.addEventListener('resize', handleResize);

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

  // Garde la cible au-dessus du sol sans limiter l'altitude
  if (controls.target.y < 0) controls.target.y = 0;

  // Recale le plateau infini par pas exacts de la période hexagonale (invisibilité totale du décalage)
  const snapX = Math.round(controls.target.x / BOARD_CELL_W) * BOARD_CELL_W;
  const snapZ = Math.round(controls.target.z / BOARD_CELL_H) * BOARD_CELL_H;
  boardGroup.position.set(snapX, 0, snapZ);

  // Adapte brouillard et zone d'ombres à la distance caméra courante
  const camDist = Math.max(14, camera.position.distanceTo(controls.target));
  scene.fog.near = Math.max(55, camDist * 2.2);
  scene.fog.far = Math.max(165, camDist * 5.2);

  const shadowSpan = Math.min(120, Math.max(18, camDist * 0.95));
  const tx = controls.target.x;
  const ty = controls.target.y;
  const tz = controls.target.z;
  dirLight.target.position.set(tx, ty, tz);
  dirLight.position.set(tx + shadowSpan * 0.8, ty + shadowSpan * 1.45, tz + shadowSpan * 0.65);
  dirLight.shadow.camera.left = -shadowSpan;
  dirLight.shadow.camera.right = shadowSpan;
  dirLight.shadow.camera.top = shadowSpan;
  dirLight.shadow.camera.bottom = -shadowSpan;
  dirLight.shadow.camera.far = shadowSpan * 4.0;
  dirLight.shadow.camera.updateProjectionMatrix();

  fillLight.target.position.set(tx, ty, tz);
  fillLight.position.set(tx - shadowSpan * 0.9, ty + shadowSpan * 0.7, tz - shadowSpan * 0.7);

  renderer.render(scene, camera);
}

// --- Démarrage avec la Démo 1 prête à lancer ---
renderPalette();
syncQuickToolButtons();
syncUndoButtons();
updateContextBar();
loadDemo(world, 'starter');
physics.reset();
syncSimButtons();
requestAnimationFrame(animate);
