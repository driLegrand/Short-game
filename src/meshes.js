import * as THREE from 'three';
import {
  HEX_R, HEX_APOTHEM, HALF_LEVEL_H, BOARD_TOP_Y, TILE_DECK_Y, TRACK_OFFSET_Y,
  BALL_R, COLORS, PIECE_BY_ID, GRAVITY
} from './config.js';
import {
  allBoardHexes, hexToWorld, halfToY, trackY, dirAngle, getPortWorldPos, localToWorldDir,
  sampleSpiralLocalPoints, sampleCurve120LocalPoints, sampleCurveDoubleLocalPoints, sampleRailFloorPoints
} from './hex.js';

// --- Chargeur et cache des textures PNG () ---
const texLoader = new THREE.TextureLoader();
const TEXTURE_CACHE = new Map();

function loadTex(path, repeatX = 1, repeatY = 1) {
  const key = `${path}_${repeatX}_${repeatY}`;
  if (!TEXTURE_CACHE.has(key)) {
    const tex = texLoader.load(path);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    if (repeatX !== 1 || repeatY !== 1) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
    }
    TEXTURE_CACHE.set(key, tex);
  }
  return TEXTURE_CACHE.get(key);
}

const TEX_BOARD_HEX = loadTex('assets/textures/board_hex.png');
const TEX_BLOCK_FULL = loadTex('assets/textures/block_full_side.png', 3, 1);
const TEX_BLOCK_HALF = loadTex('assets/textures/block_half_side.png', 3, 1);
const TEX_RAIL_METAL = loadTex('assets/textures/rail_metal.png', 1, 2);

const TILE_TOP_MATS = new Map();
function getTileTopMaterial(tileType) {
  if (!TILE_TOP_MATS.has(tileType)) {
    const tex = loadTex(`assets/textures/tile_${tileType}.png`);
    TILE_TOP_MATS.set(tileType, new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.36,
      metalness: 0.08
    }));
  }
  return TILE_TOP_MATS.get(tileType);
}

// Matériaux partagés
export const MATS = {
  boardBase: new THREE.MeshStandardMaterial({ color: COLORS.boardBase, roughness: 0.72, metalness: 0.05 }),
  boardHexTop: new THREE.MeshStandardMaterial({ map: TEX_BOARD_HEX, roughness: 0.7, metalness: 0.04 }),
  boardHexSide: new THREE.MeshStandardMaterial({ color: 0xd5dee8, roughness: 0.65, metalness: 0.06 }),
  boardRim: new THREE.MeshStandardMaterial({ color: COLORS.boardRim, roughness: 0.5, metalness: 0.15 }),

  tileWhite: new THREE.MeshStandardMaterial({ color: COLORS.tileWhite, roughness: 0.34, metalness: 0.06 }),
  tileWall: new THREE.MeshStandardMaterial({ color: 0xeef3f8, roughness: 0.32, metalness: 0.06 }),
  tileGroove: new THREE.MeshStandardMaterial({ color: 0x7a8a9c, roughness: 0.28, metalness: 0.35 }),
  accentGreen: new THREE.MeshStandardMaterial({ color: COLORS.accentGreen, roughness: 0.3, metalness: 0.08 }),
  accentGreenDark: new THREE.MeshStandardMaterial({ color: COLORS.accentGreenDark, roughness: 0.34, metalness: 0.1 }),

  // Blocs de hauteur avec textures striées & joints de séparation nets
  blockFullSide: new THREE.MeshStandardMaterial({ map: TEX_BLOCK_FULL, roughness: 0.42, metalness: 0.08 }),
  blockFullTop: new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.38, metalness: 0.05 }),
  blockFullSeam: new THREE.MeshStandardMaterial({ color: COLORS.blockFullSeam, roughness: 0.45, metalness: 0.2 }),

  blockHalfSide: new THREE.MeshStandardMaterial({ map: TEX_BLOCK_HALF, roughness: 0.38, metalness: 0.18 }),
  blockHalfTop: new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.35, metalness: 0.18 }),
  blockHalfSeam: new THREE.MeshStandardMaterial({ color: COLORS.blockHalfSeam, roughness: 0.35, metalness: 0.3 }),

  railMetal: new THREE.MeshStandardMaterial({ map: TEX_RAIL_METAL, roughness: 0.24, metalness: 0.68 }),
  railSilver: new THREE.MeshStandardMaterial({ map: TEX_RAIL_METAL, color: 0xe2e8f0, roughness: 0.18, metalness: 0.78 }),
  magnetRed: new THREE.MeshStandardMaterial({ color: COLORS.magnetRed, roughness: 0.28, metalness: 0.42 }),
  bridgeAmber: new THREE.MeshStandardMaterial({ color: COLORS.bridgeAmber, roughness: 0.35, metalness: 0.22 }),
  ziplineCyan: new THREE.MeshStandardMaterial({ color: COLORS.ziplineCyan, roughness: 0.28, metalness: 0.32 }),
  clearGlass: new THREE.MeshPhysicalMaterial({
    color: 0xdff6ff, roughness: 0.12, metalness: 0.0,
    transparent: true, opacity: 0.44, depthWrite: false
  }),
  vortexGreen: new THREE.MeshStandardMaterial({
    color: 0x6dc21d,
    roughness: 0.28,
    metalness: 0.06,
    side: THREE.DoubleSide
  }),
  vortexGreenRim: new THREE.MeshStandardMaterial({
    color: 0x5bb014,
    roughness: 0.30,
    metalness: 0.06,
    side: THREE.DoubleSide
  }),
  chromeMarble: new THREE.MeshStandardMaterial({
    color: 0xd8dee9,
    roughness: 0.12,
    metalness: 0.92
  }),
  pillarClear: new THREE.MeshStandardMaterial({
    color: 0xe2e8f0, roughness: 0.25, metalness: 0.12,
    transparent: true, opacity: 0.68
  }),
  platformGlass: new THREE.MeshPhysicalMaterial({
    color: 0xdff4ff,
    roughness: 0.14,
    metalness: 0.05,
    transparent: true,
    opacity: 0.48,
    depthWrite: false
  }),
  platformEdge: new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    roughness: 0.25,
    metalness: 0.18,
    transparent: true,
    opacity: 0.78
  }),
  platformLeg: new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.22,
    metalness: 0.15,
    transparent: true,
    opacity: 0.62
  }),
  pillarSeam: new THREE.MeshStandardMaterial({
    color: 0x64748b, roughness: 0.4, metalness: 0.25
  }),
  trampolineNet: new THREE.MeshStandardMaterial({
    color: 0x22c55e, roughness: 0.48, metalness: 0.05, side: THREE.DoubleSide
  }),
  cable: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.28, metalness: 0.8 }),
  selectHighlight: new THREE.MeshBasicMaterial({
    color: 0x6dc21d, transparent: true, opacity: 0.55, side: THREE.DoubleSide
  }),

  // Matériaux d'aperçu fantôme (distincts pour que la piste et la direction restent 100% lisibles !)
  ghostBodyOk: new THREE.MeshStandardMaterial({
    color: 0x86efac, transparent: true, opacity: 0.38, depthWrite: false
  }),
  ghostTrackOk: new THREE.MeshStandardMaterial({
    color: 0x16a34a, emissive: 0x15803d, emissiveIntensity: 0.35,
    transparent: true, opacity: 0.92
  }),
  ghostBodyBad: new THREE.MeshStandardMaterial({
    color: 0xfca5a5, transparent: true, opacity: 0.42, depthWrite: false
  }),
  ghostTrackBad: new THREE.MeshStandardMaterial({
    color: 0xdc2626, emissive: 0x991b1b, emissiveIntensity: 0.35,
    transparent: true, opacity: 0.92
  })
};

const HEX_BASE_GEO_CACHE = new Map();
function getHexCylinder(radius, height) {
  const key = `${radius.toFixed(3)}_${height.toFixed(3)}`;
  if (!HEX_BASE_GEO_CACHE.has(key)) {
    HEX_BASE_GEO_CACHE.set(key, new THREE.CylinderGeometry(radius, radius, height, 6));
  }
  return HEX_BASE_GEO_CACHE.get(key);
}

// Crée une face hexagonale plane (ou percée au centre) avec UV exacts alignés aux 6 ports
function createHexCapGeometry(radius, innerHoleR = 0) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  const toUV = (lx, lz) => [0.5 + lx / (2.0 * HEX_R), 0.5 - lz / (2.0 * HEX_R)];

  if (innerHoleR <= 0) {
    // Centre + 6 sommets
    positions.push(0, 0, 0);
    normals.push(0, 1, 0);
    uvs.push(0.5, 0.5);
    for (let i = 0; i < 6; i++) {
      const th = i * (Math.PI / 3);
      const lx = Math.sin(th) * radius;
      const lz = Math.cos(th) * radius;
      positions.push(lx, 0, lz);
      normals.push(0, 1, 0);
      const [u, v] = toUV(lx, lz);
      uvs.push(u, v);
    }
    for (let i = 0; i < 6; i++) {
      indices.push(0, 1 + i, 1 + ((i + 1) % 6));
    }
  } else {
    // Couronne hexagonale percée (24 segments pour un trou circulaire propre)
    const segs = 24;
    for (let i = 0; i < segs; i++) {
      const th = (i / segs) * Math.PI * 2;
      // Intersection rayon à l'angle th avec le bord hexagonal
      const sector = Math.floor(((th + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 3));
      const a0 = sector * (Math.PI / 3);
      const a1 = (sector + 1) * (Math.PI / 3);
      const x0 = Math.sin(a0) * radius, z0 = Math.cos(a0) * radius;
      const x1 = Math.sin(a1) * radius, z1 = Math.cos(a1) * radius;
      const frac = (((th % (Math.PI / 3)) + Math.PI / 3) % (Math.PI / 3)) / (Math.PI / 3);
      const ox = x0 + (x1 - x0) * frac;
      const oz = z0 + (z1 - z0) * frac;

      const ix = Math.sin(th) * innerHoleR;
      const iz = Math.cos(th) * innerHoleR;

      positions.push(ix, 0, iz, ox, 0, oz);
      normals.push(0, 1, 0, 0, 1, 0);
      const [ui, vi] = toUV(ix, iz);
      const [uo, vo] = toUV(ox, oz);
      uvs.push(ui, vi, uo, vo);
    }
    for (let i = 0; i < segs; i++) {
      const n = (i + 1) % segs;
      const i0 = i * 2, o0 = i * 2 + 1;
      const i1 = n * 2, o1 = n * 2 + 1;
      indices.push(i0, o0, o1, i0, o1, i1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

const HEX_CAP_SOLID = createHexCapGeometry(HEX_R * 0.948, 0);
const HEX_CAP_HOLE = createHexCapGeometry(HEX_R * 0.948, 0.34);
const HEX_CAP_BOARD = createHexCapGeometry(HEX_R * 0.96, 0);

// Crée un anneau hexagonal creux pour chutes libres, vortex et couronnes de blocs
function createHexRingGeometry(outerR, innerR, height) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 6) + i * (Math.PI / 3);
    const x = Math.cos(a) * outerR;
    const y = Math.sin(a) * outerR;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const hole = new THREE.Path();
  hole.absarc(0, 0, innerR, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: 20 });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

const RING_TILE_HOLE_GEO = createHexRingGeometry(HEX_R * 0.95, 0.34, TILE_DECK_Y);
const PLATFORM_DECK_THICK = 0.075;
const RING_PLATFORM_GEO = createHexRingGeometry(HEX_R * 0.97, 0.36, PLATFORM_DECK_THICK);
const RING_PLATFORM_RIM_GEO = createHexRingGeometry(HEX_R * 0.99, HEX_R * 0.91, 0.038);

// --- Profil exact du bol Vortex GraviTrax (partagé entre LatheGeometry et la physique polaire) ---
export const VORTEX_R_HOLE = 0.21;
export const VORTEX_R_ENTRY = 0.68;
export const VORTEX_R_RIM = 0.755;

// Décalage vertical de la surface du bol par rapport à TILE_DECK_Y (0.0 exactement au rayon d'entrée r = 0.68)
export function vortexSurfaceYOffset(r) {
  const rc = Math.max(VORTEX_R_HOLE, Math.min(VORTEX_R_RIM, r));
  if (rc <= VORTEX_R_ENTRY) {
    const u = (rc - VORTEX_R_HOLE) / (VORTEX_R_ENTRY - VORTEX_R_HOLE);
    return -0.225 * (0.48 * (1 - u) + 0.52 * Math.pow(1 - u, 2.0));
  }
  const w = (rc - VORTEX_R_ENTRY) / (VORTEX_R_RIM - VORTEX_R_ENTRY);
  const baseSlope = (0.225 * 0.48) / (VORTEX_R_ENTRY - VORTEX_R_HOLE);
  return baseSlope * (rc - VORTEX_R_ENTRY) + 0.125 * w * w;
}

// Dérivée exacte dy/dr de la surface du bol Vortex (pour la gravité radiale et l'inclinaison)
export function vortexSurfaceSlope(r) {
  const rc = Math.max(VORTEX_R_HOLE, Math.min(VORTEX_R_RIM, r));
  const innerSpan = VORTEX_R_ENTRY - VORTEX_R_HOLE;
  if (rc <= VORTEX_R_ENTRY) {
    const u = (rc - VORTEX_R_HOLE) / innerSpan;
    return (0.225 / innerSpan) * (0.48 + 0.52 * 2.0 * Math.pow(1 - u, 1.0));
  }
  const outerSpan = VORTEX_R_RIM - VORTEX_R_ENTRY;
  const w = (rc - VORTEX_R_ENTRY) / outerSpan;
  const baseSlope = (0.225 * 0.48) / innerSpan;
  return baseSlope + (0.250 * w) / outerSpan;
}

// Apothème de HEX_R*0.95 = 0.8227 > 0.72 (marge de 0.103 -> aucune auto-intersection Earcut, trou 100 % ouvert !)
const VORTEX_OUTER_RING_GEO = createHexRingGeometry(HEX_R * 0.95, 0.72, TILE_DECK_Y);
const VORTEX_BASE_SEAM_GEO = createHexRingGeometry(HEX_R * 0.90, 0.70, 0.022);
const VORTEX_BOWL_GEO = (() => {
  const pts = [];
  // Lèvre verticale du trou central ouvert descendant légèrement sous la tuile (comme le vrai col Vortex)
  pts.push(new THREE.Vector2(VORTEX_R_HOLE, -0.105));
  const steps = 28;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const r = VORTEX_R_HOLE + (VORTEX_R_ENTRY - VORTEX_R_HOLE) * t;
    pts.push(new THREE.Vector2(r, TILE_DECK_Y + vortexSurfaceYOffset(r)));
  }
  // Collerette plate sous le rebord blanc extérieur pour une jonction sans fente
  pts.push(new THREE.Vector2(0.735, TILE_DECK_Y - 0.004));
  return new THREE.LatheGeometry(pts, 48);
})();

// Génère un arc de paroi de retenue du Vortex (x = cos(a)*r, z = sin(a)*r) avec embouts fermés aux fentes d'entrée
function createVortexRimArcGeo(angStart, angEnd, segs = 22) {
  const profile = [
    [VORTEX_R_ENTRY, TILE_DECK_Y],
    [0.702, TILE_DECK_Y + 0.015],
    [0.726, TILE_DECK_Y + 0.048],
    [0.745, TILE_DECK_Y + 0.095],
    [VORTEX_R_RIM, TILE_DECK_Y + 0.130],
    [0.790, TILE_DECK_Y + 0.130],
    [0.790, TILE_DECK_Y]
  ];
  const pCount = profile.length;
  const positions = [];
  const indices = [];

  for (let i = 0; i <= segs; i++) {
    const a = angStart + ((angEnd - angStart) * i) / segs;
    const c = Math.cos(a);
    const s = Math.sin(a);
    for (let j = 0; j < pCount; j++) {
      const [r, y] = profile[j];
      positions.push(c * r, y, s * r);
    }
  }

  for (let i = 0; i < segs; i++) {
    const rowA = i * pCount;
    const rowB = (i + 1) * pCount;
    for (let j = 0; j < pCount - 1; j++) {
      const a = rowA + j;
      const b = rowA + j + 1;
      const c = rowB + j + 1;
      const d = rowB + j;
      indices.push(a, d, c, a, c, b);
    }
  }

  // Embouts fermés aux 2 extrémités (éventail simple sur la face de coupe)
  const addCap = (baseIdx, flip) => {
    const corner = baseIdx + pCount - 1;
    for (let j = 0; j < pCount - 2; j++) {
      if (flip) indices.push(corner, baseIdx + j + 1, baseIdx + j);
      else indices.push(corner, baseIdx + j, baseIdx + j + 1);
    }
  };
  addCap(0, false);
  addCap(segs * pCount, true);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Périodes exactes du pavage rectangulaire de la grille hexagonale pointy-top
export const BOARD_CELL_W = HEX_R * Math.sqrt(3);
export const BOARD_CELL_H = HEX_R * 3.0;

function drawHexPoly(ctx, cx, cy, r, fill, stroke = null, lineWidth = 0) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = i * (Math.PI / 3);
    const x = cx + Math.sin(a) * r;
    const y = cy + Math.cos(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke && lineWidth > 0) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function createInfiniteHexBoardTexture() {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return null;
  }
  const canvas = document.createElement('canvas');
  const W = 512;
  const H = 1024;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#e6ebf0';
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.scale(W / BOARD_CELL_W, H / BOARD_CELL_H);

  const centers = [
    [0, 0],
    [BOARD_CELL_W, 0],
    [0, BOARD_CELL_H],
    [BOARD_CELL_W, BOARD_CELL_H],
    [BOARD_CELL_W * 0.5, BOARD_CELL_H * 0.5]
  ];
  for (const [cx, cy] of centers) {
    drawHexPoly(ctx, cx, cy, HEX_R * 0.965, '#cbd5e1');
    drawHexPoly(ctx, cx, cy, HEX_R * 0.915, '#f8fafc');
    drawHexPoly(ctx, cx, cy, HEX_R * 0.865, '#eef2f7', '#dce3ec', 0.015);
    ctx.beginPath();
    ctx.arc(cx, cy, HEX_R * 0.255, 0, Math.PI * 2);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 0.032;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, HEX_R * 0.085, 0, Math.PI * 2);
    ctx.fillStyle = '#dde4ec';
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// Construit le plateau hexagonal infini aligné exactement sur hexToWorld(q, r)
export function buildBoardMesh() {
  const group = new THREE.Group();

  // Entiers PAIRS : l'origine monde (0, 0) tombe exactement au centre de l'hexagone (0, 0)
  const N_X = 600;
  const N_Z = 346;
  const planeW = N_X * BOARD_CELL_W;
  const planeH = N_Z * BOARD_CELL_H;

  const tex = createInfiniteHexBoardTexture();
  if (tex) tex.repeat.set(N_X, N_Z);

  const geo = new THREE.PlaneGeometry(planeW, planeH);
  const mat = new THREE.MeshStandardMaterial({
    map: tex || undefined,
    color: tex ? 0xffffff : 0xeef2f7,
    roughness: 0.72,
    metalness: 0.04
  });

  const plane = new THREE.Mesh(geo, mat);
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = BOARD_TOP_Y;
  plane.receiveShadow = true;
  group.add(plane);

  return { group, pickMeshes: [] };
}

// Ajoute des bordures 3D sculptées + fond de piste AU-DESSUS du plateau texturé (jamais enfouis !)
function addTrackCurbs3D(group, localPts, curbMat = MATS.accentGreen, width = 0.27) {
  if (localPts.length < 2) return;
  const curve = new THREE.CatmullRomCurve3(localPts);
  const up = new THREE.Vector3(0, 1, 0);

  const leftPts = [];
  const rightPts = [];
  const samples = Math.max(10, localPts.length * 2);
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const p = curve.getPoint(t);
    const tan = curve.getTangent(t).normalize();
    const side = new THREE.Vector3().crossVectors(up, tan).normalize().multiplyScalar(width * 0.5);
    leftPts.push(new THREE.Vector3(p.x + side.x, p.y + 0.048, p.z + side.z));
    rightPts.push(new THREE.Vector3(p.x - side.x, p.y + 0.048, p.z - side.z));
  }

  const geoL = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(leftPts), samples, 0.032, 6, false);
  const geoR = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rightPts), samples, 0.032, 6, false);
  const meshL = new THREE.Mesh(geoL, curbMat);
  const meshR = new THREE.Mesh(geoR, curbMat);
  meshL.castShadow = true;
  meshR.castShadow = true;
  meshL.userData.isTrackVisual = true;
  meshR.userData.isTrackVisual = true;
  group.add(meshL, meshR);
}

// Ajoute les 6 coins surélevés + murets pleins uniquement sur les côtés SANS port (encoches de ports visibles !)
function addOuterRimWithPortNotches(group, openLocalPorts = [], rimMat = MATS.tileWhite) {
  const openSet = new Set(openLocalPorts);
  const rimH = HALF_LEVEL_H - TILE_DECK_Y; // 0.12
  const rimY = TILE_DECK_Y + rimH * 0.5;

  // 6 piliers d'angle (pour empiler proprement un bloc au-dessus)
  const postGeo = new THREE.CylinderGeometry(0.085, 0.095, rimH, 6);
  for (let i = 0; i < 6; i++) {
    const th = i * (Math.PI / 3);
    const post = new THREE.Mesh(postGeo, rimMat);
    post.position.set(Math.sin(th) * HEX_R * 0.85, rimY, Math.cos(th) * HEX_R * 0.85);
    post.castShadow = true;
    post.receiveShadow = true;
    group.add(post);
  }

  // Murets pleins sur les faces fermées (sans port)
  const wallGeo = new THREE.BoxGeometry(0.085, rimH * 0.88, 0.62);
  for (let d = 0; d < 6; d++) {
    if (openSet.has(d)) continue;
    const a = dirAngle(d);
    const wall = new THREE.Mesh(wallGeo, rimMat);
    wall.position.set(Math.cos(a) * (HEX_APOTHEM - 0.07), rimY - 0.005, Math.sin(a) * (HEX_APOTHEM - 0.07));
    wall.rotation.y = -a;
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);
  }
}

function localPortVec(localDir, y = TILE_DECK_Y) {
  const a = dirAngle(localDir);
  return new THREE.Vector3(Math.cos(a) * HEX_APOTHEM * 0.94, y, Math.sin(a) * HEX_APOTHEM * 0.94);
}

function quadPts(p0, p1, p2, n = 12) {
  const res = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, mt = 1 - t;
    res.push(new THREE.Vector3(
      mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x,
      mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y,
      mt * mt * p0.z + 2 * mt * t * p1.z + t * t * p2.z
    ));
  }
  return res;
}

// Construit le mesh 3D complet d'un item (bloc de hauteur ou tuile)
export function buildItemMesh(item, world = null) {
  const group = new THREE.Group();
  const { x, z } = hexToWorld(item.q, item.r);
  const yBase = halfToY(item.baseHalf);
  group.position.set(x, yBase, z);
  group.rotation.y = -item.rot * (Math.PI / 3);
  group.userData = { pickType: 'item', itemId: item.id, q: item.q, r: item.r, tileType: item.type };

  const h = item.heightHalf * HALF_LEVEL_H;
  const def = PIECE_BY_ID[item.type];

  // =========================================================================
  // 1. BLOCS DE HAUTEUR (avec séparateurs biseautés nets pour lire la hauteur)
  // =========================================================================
  if (item.kind === 'block') {
    if (item.isPillar) {
      // Pilier ajouré (au-dessus d'une tuile) avec bagues de séparation bas + haut
      const seamH = 0.036;
      const botRing = new THREE.Mesh(createHexRingGeometry(HEX_R * 0.94, 0.72, seamH), MATS.pillarSeam);
      botRing.position.y = 0;
      const topRing = new THREE.Mesh(createHexRingGeometry(HEX_R * 0.94, 0.72, seamH), MATS.pillarSeam);
      topRing.position.y = h - seamH;
      group.add(botRing, topRing);

      const colGeo = new THREE.CylinderGeometry(0.075, 0.075, h - seamH * 1.5, 8);
      for (let i = 0; i < 6; i++) {
        const th = i * (Math.PI / 3);
        const col = new THREE.Mesh(colGeo, MATS.pillarClear);
        col.position.set(Math.sin(th) * HEX_R * 0.84, h * 0.5, Math.cos(th) * HEX_R * 0.84);
        col.castShadow = true;
        group.add(col);
      }
    } else {
      const isFull = item.type === 'block_full';
      const seamH = isFull ? 0.036 : 0.028;
      const bodyH = Math.max(0.04, h - seamH * 2);
      const seamMat = isFull ? MATS.blockFullSeam : MATS.blockHalfSeam;
      const sideMat = isFull ? MATS.blockFullSide : MATS.blockHalfSide;
      const topMat = isFull ? MATS.blockFullTop : MATS.blockHalfTop;

      // Joint biseauté inférieur (légèrement en retrait = ombre réelle entre 2 blocs empilés !)
      const botBevel = new THREE.Mesh(getHexCylinder(HEX_R * 0.89, seamH), seamMat);
      botBevel.position.y = seamH * 0.5;
      botBevel.castShadow = true;
      botBevel.receiveShadow = true;

      // Corps principal strié (texturé sur les 6 flancs)
      const body = new THREE.Mesh(getHexCylinder(HEX_R * 0.945, bodyH), [sideMat, topMat, topMat]);
      body.position.y = seamH + bodyH * 0.5;
      body.castShadow = true;
      body.receiveShadow = true;

      // Joint biseauté supérieur
      const topBevel = new THREE.Mesh(getHexCylinder(HEX_R * 0.89, seamH), seamMat);
      topBevel.position.y = h - seamH * 0.5;
      topBevel.castShadow = true;
      topBevel.receiveShadow = true;

      // Petit liseré vert discret au centre des grands blocs (signature GraviTrax)
      group.add(botBevel, body, topBevel);
      if (isFull) {
        const innerHole = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.012, 16), MATS.blockFullSeam);
        innerHole.position.y = h + 0.001;
        group.add(innerHole);
      }
    }
    tagPickable(group, item);
    return group;
  }

  // =========================================================================
  // 1b. PLATEAUX TRANSPARENTS EN HAUTEUR (dalle 1 hex ou plateau 7 hex)
  // =========================================================================
  if (item.kind === 'platform') {
    const deckTopY = h;
    const deckBaseY = deckTopY - PLATFORM_DECK_THICK;

    // Dalle translucide en polycarbonate avec trou central (permet aux Chutes libres / Vortex de traverser !)
    const plate = new THREE.Mesh(RING_PLATFORM_GEO, MATS.platformGlass);
    plate.position.y = deckBaseY;
    plate.receiveShadow = true;
    plate.userData.isTrackVisual = true;
    group.add(plate);

    // Bordure biseautée bleu-glace pour une excellente lisibilité de la hauteur et des contours
    const rim = new THREE.Mesh(RING_PLATFORM_RIM_GEO, MATS.platformEdge);
    rim.position.y = deckTopY - 0.038;
    rim.userData.isTrackVisual = true;
    group.add(rim);

    // Anneau moulé autour de l'ouverture centrale
    const innerLip = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.022, 8, 24), MATS.platformEdge);
    innerLip.rotation.x = Math.PI / 2;
    innerLip.position.y = deckTopY - 0.012;
    group.add(innerLip);

    // Pieds transparents discrets aux angles (ne gênent jamais les billes en dessous)
    const hasSupportDirectlyUnder = world ? !!world.getSupportItemAt(item.q, item.r, item.baseHalf) : false;
    const shouldDrawLegs = (item.type === 'platform_small' && !hasSupportDirectlyUnder) ||
                           (item.type === 'platform_large' && !item.isPlatformCenter && !hasSupportDirectlyUnder);

    if (shouldDrawLegs && item.baseHalf > 0) {
      // Calcule la hauteur de descente jusqu'au plateau de base (ou jusqu'au sommet d'un bloc dessous)
      let floorY = BOARD_TOP_Y;
      if (world) {
        const below = world.getColumn(item.q, item.r).filter(it => it.baseHalf + it.heightHalf <= item.baseHalf);
        if (below.length > 0) {
          const highestBelow = below[below.length - 1];
          // Si c'est une tuile en dessous, les colonnettes d'angle descendent autour jusqu'au sol (sans toucher la piste)
          if (highestBelow.kind !== 'tile') {
            floorY = halfToY(highestBelow.baseHalf + highestBelow.heightHalf);
          }
        }
      }
      const legH = Math.max(0.05, (yBase + deckBaseY) - floorY);
      const legGeo = new THREE.CylinderGeometry(0.038, 0.044, legH, 8);
      const footGeo = new THREE.CylinderGeometry(0.075, 0.085, 0.04, 8);

      // Pour le plateau 7 hex : 2 pieds fins sur les coins extérieurs opposés au centre ; pour 1 hex : 3 pieds alternés
      const cornerIndices = item.type === 'platform_small' ? [0, 2, 4] : [0, 3];
      for (const ci of cornerIndices) {
        const th = ci * (Math.PI / 3);
        const lx = Math.sin(th) * HEX_R * 0.87;
        const lz = Math.cos(th) * HEX_R * 0.87;
        const leg = new THREE.Mesh(legGeo, MATS.platformLeg);
        leg.position.set(lx, deckBaseY - legH * 0.5, lz);
        const foot = new THREE.Mesh(footGeo, MATS.platformEdge);
        foot.position.set(lx, deckBaseY - legH + 0.02, lz);
        group.add(leg, foot);
      }
    }

    tagPickable(group, item);
    return group;
  }

  // =========================================================================
  // 2. TUILES (base blanche + texture PNG haute-déf + pistes 3D sculptées !)
  // =========================================================================
  const addTexturedTileBase = (baseMat = MATS.tileWhite, hasHole = false) => {
    if (hasHole) {
      const ring = new THREE.Mesh(RING_TILE_HOLE_GEO, baseMat);
      ring.castShadow = true;
      ring.receiveShadow = true;
      group.add(ring);

      const cap = new THREE.Mesh(HEX_CAP_HOLE, getTileTopMaterial(item.type));
      cap.position.y = TILE_DECK_Y + 0.003;
      cap.receiveShadow = true;
      cap.userData.isTopCap = true;
      group.add(cap);
    } else {
      const base = new THREE.Mesh(getHexCylinder(HEX_R * 0.95, TILE_DECK_Y), baseMat);
      base.position.y = TILE_DECK_Y * 0.5;
      base.castShadow = true;
      base.receiveShadow = true;
      group.add(base);

      const cap = new THREE.Mesh(HEX_CAP_SOLID, getTileTopMaterial(item.type));
      cap.position.y = TILE_DECK_Y + 0.003;
      cap.receiveShadow = true;
      cap.userData.isTopCap = true;
      group.add(cap);
    }

    // Liseré de séparation net à la base de la tuile pour bien la distinguer du bloc dessous
    const baseRim = new THREE.Mesh(getHexCylinder(HEX_R * 0.90, 0.022), MATS.blockFullSeam);
    baseRim.position.y = 0.011;
    group.add(baseRim);
  };

  const deckY = TILE_DECK_Y + 0.005;

  switch (item.type) {
    case 'start': {
      addTexturedTileBase(MATS.accentGreen);
      // 3 sorties ouvertes à 120° (ports 0, 2, 4) fidèles au vrai bloc Départ GraviTrax
      addOuterRimWithPortNotches(group, [0, 2, 4], MATS.accentGreen);
      for (const ld of [0, 2, 4]) {
        addTrackCurbs3D(group, [new THREE.Vector3(0, deckY, 0), localPortVec(ld, deckY)], MATS.tileWhite, 0.26);
      }
      // Anneau blanc central + bouton-poussoir vert animé qui s'enfonce au lancement
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.31, 0.08, 18), MATS.tileWhite);
      collar.position.y = deckY + 0.04;
      group.add(collar);

      const plunger = new THREE.Group();
      plunger.position.y = deckY + 0.14;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.10, 18), MATS.accentGreenDark);
      cap.castShadow = true;
      cap.userData.isTrackVisual = true;
      plunger.add(cap);
      // 3 petites barrières solidaires du poussoir devant les 3 emplacements de billes
      for (const ld of [0, 2, 4]) {
        const a = dirAngle(ld);
        const gate = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.22), MATS.accentGreen);
        gate.position.set(Math.cos(a) * 0.56, -0.02, Math.sin(a) * 0.56);
        gate.rotation.y = -a;
        gate.userData.isTrackVisual = true;
        plunger.add(gate);
      }
      group.add(plunger);
      group.userData.animParts = { plunger, restY: deckY + 0.14, pressedY: deckY + 0.01 };
      break;
    }

    case 'finish': {
      addTexturedTileBase(MATS.tileWhite);
      const openPorts = world ? world.getFinishOpenLocalPorts(item) : [0, 1, 2, 3, 4, 5];
      const openSet = new Set(openPorts);

      // 6 piliers d'angle alignés sur le collider
      const postGeo = new THREE.CylinderGeometry(0.08, 0.09, 0.20, 6);
      for (let i = 0; i < 6; i++) {
        const th = i * (Math.PI / 3);
        const post = new THREE.Mesh(postGeo, MATS.tileWhite);
        post.position.set(Math.sin(th) * HEX_R * 0.86, deckY + 0.10, Math.cos(th) * HEX_R * 0.86);
        post.castShadow = true;
        post.receiveShadow = true;
        group.add(post);
      }

      // Parois de rétention fermées uniquement sur les ports non connectés
      const finWallGeo = new THREE.BoxGeometry(0.08, 0.17, 0.72);
      const finCapGeo = new THREE.BoxGeometry(0.088, 0.032, 0.74);
      for (let d = 0; d < 6; d++) {
        if (openSet.has(d)) continue;
        const a = dirAngle(d);
        const wx = Math.cos(a) * (HEX_APOTHEM - 0.055);
        const wz = Math.sin(a) * (HEX_APOTHEM - 0.055);
        const wall = new THREE.Mesh(finWallGeo, MATS.tileWhite);
        wall.position.set(wx, deckY + 0.085, wz);
        wall.rotation.y = -a;
        wall.castShadow = true;
        wall.receiveShadow = true;
        group.add(wall);

        const cap = new THREE.Mesh(finCapGeo, MATS.accentGreen);
        cap.position.set(wx, deckY + 0.185, wz);
        cap.rotation.y = -a;
        cap.castShadow = true;
        cap.userData.isTrackVisual = true;
        group.add(cap);
      }

      // Cible d'arrivée affleurante (sans tore surélevé qui traverse les billes)
      const outerTarget = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.56, 32), MATS.accentGreen);
      outerTarget.rotation.x = -Math.PI / 2;
      outerTarget.position.y = deckY + 0.004;
      outerTarget.userData.isTrackVisual = true;
      const innerTarget = new THREE.Mesh(new THREE.RingGeometry(0.14, 0.22, 24), MATS.accentGreen);
      innerTarget.rotation.x = -Math.PI / 2;
      innerTarget.position.y = deckY + 0.004;
      innerTarget.userData.isTrackVisual = true;
      const centerDisc = new THREE.Mesh(new THREE.CircleGeometry(0.14, 24), MATS.boardHexSide);
      centerDisc.rotation.x = -Math.PI / 2;
      centerDisc.position.y = deckY + 0.003;
      centerDisc.userData.isTrackVisual = true;
      group.add(outerTarget, innerTarget, centerDisc);

      // Arche d'arrivée GraviTrax posée sur les deux piliers arrière (dégagée des ports et de l'arène)
      const archX = Math.sin((2 * Math.PI) / 3) * HEX_R * 0.86;
      const archZ = Math.cos((2 * Math.PI) / 3) * HEX_R * 0.86;
      const archL = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.038, 0.62, 10), MATS.tileWhite);
      archL.position.set(-archX, deckY + 0.31, archZ);
      const archR = archL.clone();
      archR.position.set(archX, deckY + 0.31, archZ);
      const crossBar = new THREE.Mesh(new THREE.BoxGeometry(archX * 2 + 0.09, 0.11, 0.07), MATS.accentGreen);
      crossBar.position.set(0, deckY + 0.62, archZ);
      crossBar.castShadow = true;
      crossBar.userData.isTrackVisual = true;
      group.add(archL, archR, crossBar);
      break;
    }

    case 'straight': {
      addTexturedTileBase();
      addOuterRimWithPortNotches(group, [0, 3]);
      addTrackCurbs3D(group, [localPortVec(3, deckY), localPortVec(0, deckY)]);
      break;
    }

    case 'curve_60': {
      addTexturedTileBase();
      addOuterRimWithPortNotches(group, [1, 3]);
      const pts = quadPts(localPortVec(3, deckY), new THREE.Vector3(0, deckY, 0), localPortVec(1, deckY));
      addTrackCurbs3D(group, pts);
      break;
    }

    case 'curve_120': {
      addTexturedTileBase();
      addOuterRimWithPortNotches(group, [2, 3]);
      addTrackCurbs3D(group, sampleCurve120LocalPoints(deckY, 3, 2, 20));
      break;
    }

    case 'curve_double': {
      addTexturedTileBase();
      addOuterRimWithPortNotches(group, [0, 2, 3, 5]);
      addTrackCurbs3D(group, sampleCurveDoubleLocalPoints(deckY, 0, 2, 18));
      addTrackCurbs3D(group, sampleCurveDoubleLocalPoints(deckY, 3, 5, 18));
      break;
    }

    case 'cross': {
      addTexturedTileBase();
      addOuterRimWithPortNotches(group, [0, 1, 2, 3, 4, 5]);
      // 6 petits îlots triangulaires entre les 3 axes croisés
      const islandGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.09, 3);
      for (let i = 0; i < 6; i++) {
        const a = Math.PI / 6 + i * (Math.PI / 3);
        const isl = new THREE.Mesh(islandGeo, MATS.accentGreen);
        isl.position.set(Math.cos(a) * 0.56, deckY + 0.045, Math.sin(a) * 0.56);
        isl.rotation.y = -a;
        isl.userData.isTrackVisual = true;
        group.add(isl);
      }
      break;
    }

    case 'merge': {
      addTexturedTileBase();
      addOuterRimWithPortNotches(group, [0, 2, 3, 4]);
      const c = new THREE.Vector3(0, deckY, 0);
      addTrackCurbs3D(group, quadPts(localPortVec(2, deckY), c, localPortVec(0, deckY)), MATS.accentGreen, 0.25);
      addTrackCurbs3D(group, quadPts(localPortVec(4, deckY), c, localPortVec(0, deckY)), MATS.accentGreen, 0.25);
      break;
    }

    case 'switch': {
      addTexturedTileBase();
      addOuterRimWithPortNotches(group, [1, 3, 5]);
      const c = new THREE.Vector3(0, deckY, 0);
      addTrackCurbs3D(group, quadPts(localPortVec(3, deckY), c, localPortVec(1, deckY)), MATS.accentGreen, 0.25);
      addTrackCurbs3D(group, quadPts(localPortVec(3, deckY), c, localPortVec(5, deckY)), MATS.accentGreen, 0.25);
      // Palette mobile animée bien visible au-dessus du deck
      const paddlePivot = new THREE.Group();
      paddlePivot.position.set(0.20, deckY + 0.08, 0);
      const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.13, 0.065), MATS.accentGreenDark);
      paddle.position.set(-0.20, 0, 0);
      paddle.castShadow = true;
      paddle.userData.isTrackVisual = true;
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.16, 12), MATS.tileWhite);
      paddlePivot.add(paddle, knob);
      paddlePivot.rotation.y = 0.45;
      group.add(paddlePivot);
      group.userData.animParts = { paddlePivot };
      break;
    }

    case 'freefall': {
      addTexturedTileBase(MATS.tileWhite, true);
      addOuterRimWithPortNotches(group, [0, 3]);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.048, 10, 24), MATS.accentGreen);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = deckY + 0.04;
      rim.userData.isTrackVisual = true;
      group.add(rim);
      addTrackCurbs3D(group, [localPortVec(3, deckY), new THREE.Vector3(-0.36, deckY, 0)]);
      addTrackCurbs3D(group, [localPortVec(0, deckY), new THREE.Vector3(0.36, deckY, 0)]);
      break;
    }

    case 'vortex': {
      // Boîtier extérieur hexagonal blanc mat (trou circulaire 0.72 << apothème 0.8227 -> ouverture 100 % propre !)
      const outerRing = new THREE.Mesh(VORTEX_OUTER_RING_GEO, MATS.tileWhite);
      outerRing.castShadow = true;
      outerRing.receiveShadow = true;
      group.add(outerRing);

      const baseSeam = new THREE.Mesh(VORTEX_BASE_SEAM_GEO, MATS.blockFullSeam);
      baseSeam.position.y = 0.011;
      group.add(baseSeam);

      // 6 piliers d'angle + murets pleins sur les faces fermées (1, 2, 4, 5) : 2 vraies entrées opposées [0, 3]
      addOuterRimWithPortNotches(group, [0, 3], MATS.tileWhite);

      // Entonnoir vert lime GraviTrax concave opaque avec trou central réellement ouvert (diamètre 0.42)
      const bowl = new THREE.Mesh(VORTEX_BOWL_GEO, MATS.vortexGreen);
      bowl.castShadow = true;
      bowl.receiveShadow = true;
      bowl.userData.isTrackVisual = true;
      group.add(bowl);

      // Deux arcs de paroi de retenue courbés autour du bol laissant ouvertes les fentes aux ports 0 et 3
      const rimArc1 = new THREE.Mesh(createVortexRimArcGeo(0.25, Math.PI - 0.25, 22), MATS.vortexGreenRim);
      const rimArc2 = new THREE.Mesh(createVortexRimArcGeo(Math.PI + 0.25, Math.PI * 2 - 0.25, 22), MATS.vortexGreenRim);
      rimArc1.castShadow = true;
      rimArc1.receiveShadow = true;
      rimArc2.castShadow = true;
      rimArc2.receiveShadow = true;
      rimArc1.userData.isTrackVisual = true;
      rimArc2.userData.isTrackVisual = true;
      group.add(rimArc1, rimArc2);

      // Deux goulottes d'entrée inclinées + déflecteurs tangentiels guidant la bille le long de la paroi courbe
      for (const sgn of [-1, 1]) {
        const sill = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.030, 0.26), MATS.tileWhite);
        sill.position.set(sgn * (HEX_APOTHEM - 0.08), TILE_DECK_Y - 0.015, 0);
        sill.receiveShadow = true;
        group.add(sill);

        // Rampe d'entrée verte alignée sur la courbe de Bézier exacte utilisée par la physique
        const p0 = new THREE.Vector3(sgn * HEX_APOTHEM, TILE_DECK_Y + 0.004, 0);
        const p1 = new THREE.Vector3(sgn * 0.740, TILE_DECK_Y + 0.004, 0);
        const p2 = new THREE.Vector3(sgn * 0.625, TILE_DECK_Y + 0.002, -sgn * 0.268);
        const chutePts = quadPts(p0, p1, p2, 10);
        const chuteCurve = new THREE.CatmullRomCurve3(chutePts);
        const up = new THREE.Vector3(0, 1, 0);
        const outerWallPts = [];
        const innerWallPts = [];
        for (let k = 0; k <= 10; k++) {
          const t = k / 10;
          const pt = chuteCurve.getPoint(t);
          const tan = chuteCurve.getTangent(t).normalize();
          const side = new THREE.Vector3().crossVectors(up, tan).normalize();
          // Paroi extérieure plus longue/haute pour dévier la bille tangentiellement dans le bol
          outerWallPts.push(new THREE.Vector3(pt.x - side.x * 0.125, pt.y + 0.055, pt.z - side.z * 0.125));
          if (k <= 6) {
            innerWallPts.push(new THREE.Vector3(pt.x + side.x * 0.125, pt.y + 0.042, pt.z + side.z * 0.125));
          }
        }
        const deflOuter = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(outerWallPts), 12, 0.026, 6, false),
          MATS.accentGreenDark
        );
        deflOuter.castShadow = true;
        deflOuter.userData.isTrackVisual = true;
        const deflInner = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(innerWallPts), 8, 0.022, 6, false),
          MATS.accentGreen
        );
        deflInner.userData.isTrackVisual = true;
        group.add(deflOuter, deflInner);
      }

      // Anneau vert foncé discret soulignant le vrai trou central ouvert (aucun disque plein !)
      const throatRing = new THREE.Mesh(
        new THREE.TorusGeometry(VORTEX_R_HOLE + 0.008, 0.012, 8, 28),
        MATS.accentGreenDark
      );
      throatRing.rotation.x = Math.PI / 2;
      throatRing.position.y = 0.016;
      throatRing.userData.isTrackVisual = true;
      group.add(throatRing);
      break;
    }

    case 'bridge': {
      // Vrai Bloc d'action Pont GraviTrax :
      // Tuile de base blanche + berceau vert + 2 billes de contrepoids argentées + pont accordéon vert replié au repos
      const base = new THREE.Mesh(getHexCylinder(HEX_R * 0.95, TILE_DECK_Y), MATS.tileWhite);
      base.position.y = TILE_DECK_Y * 0.5;
      base.castShadow = true;
      base.receiveShadow = true;
      group.add(base);

      const baseRim = new THREE.Mesh(getHexCylinder(HEX_R * 0.90, 0.022), MATS.blockFullSeam);
      baseRim.position.y = 0.011;
      group.add(baseRim);

      addOuterRimWithPortNotches(group, [0, 3], MATS.tileWhite);

      // Rampe verte d'entrée en légère montée avant la charnière (comme le vrai bloc Pont GraviTrax)
      const rampPts = [
        new THREE.Vector3(-HEX_APOTHEM + 0.02, TILE_DECK_Y, 0),
        new THREE.Vector3(0.0, TILE_DECK_Y + 0.004, 0),
        new THREE.Vector3(0.35, TILE_DECK_Y + 0.008, 0),
        new THREE.Vector3(0.58, TILE_DECK_Y + 0.006, 0)
      ];
      const rampCurve = new THREE.CatmullRomCurve3(rampPts);
      const rampSamples = rampCurve.getPoints(12);
      for (let k = 0; k < rampSamples.length - 1; k++) {
        const a = rampSamples[k];
        const b = rampSamples[k + 1];
        const segL = a.distanceTo(b);
        const mx = (a.x + b.x) * 0.5;
        const my = (a.y + b.y) * 0.5;
        const tilt = Math.atan2(b.y - a.y, b.x - a.x);
        const slab = new THREE.Mesh(new THREE.BoxGeometry(segL + 0.015, 0.038, 0.28), MATS.accentGreen);
        slab.position.set(mx, my - 0.016, 0);
        slab.rotation.z = tilt;
        slab.receiveShadow = true;
        slab.userData.isTrackVisual = true;
        group.add(slab);
      }
      addTrackCurbs3D(group, rampPts, MATS.accentGreenDark, 0.27);

      // Les 2 BILLES DE CONTREPOIDS ARGENTÉES logées sur les côtés de la tuile de base
      const pocketGeo = new THREE.TorusGeometry(BALL_R * 1.12, 0.032, 8, 18);
      const weightGeo = new THREE.SphereGeometry(BALL_R, 20, 14);
      for (const sz of [-0.48, 0.48]) {
        const pocket = new THREE.Mesh(pocketGeo, MATS.accentGreen);
        pocket.rotation.x = Math.PI / 2;
        pocket.position.set(-0.10, TILE_DECK_Y + 0.030, sz);
        pocket.castShadow = true;
        pocket.receiveShadow = true;
        pocket.userData.isTrackVisual = true;

        const cwMarble = new THREE.Mesh(weightGeo, MATS.chromeMarble);
        cwMarble.position.set(-0.10, TILE_DECK_Y + BALL_R * 0.72, sz);
        cwMarble.castShadow = true;
        group.add(pocket, cwMarble);
      }

      // Support de charnière avant à (0.58, TILE_DECK_Y + 0.015, 0)
      const hingeX = 0.58;
      const hingeY = TILE_DECK_Y + 0.006;
      const cheekGeo = new THREE.BoxGeometry(0.14, 0.14, 0.055);
      const hCheekL = new THREE.Mesh(cheekGeo, MATS.tileWhite);
      hCheekL.position.set(hingeX - 0.02, hingeY - 0.015, 0.175);
      hCheekL.castShadow = true;
      const hCheekR = hCheekL.clone();
      hCheekR.position.z = -0.175;
      const hAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.38, 8), MATS.railSilver);
      hAxle.rotation.x = Math.PI / 2;
      hAxle.position.set(hingeX, hingeY, 0);
      group.add(hCheekL, hCheekR, hAxle);

      // Chaîne cinématique hiérarchique des maillons verts pliables en accordéon (Z-fold replié sur la tuile !)
      const targetInfo = world
        ? world.resolveBridgeTarget(item)
        : { connected: false, dist: 2, segCount: 4, hingeLocalX: hingeX, dx: 2.018, dy: -0.24 };
      const segCount = targetInfo.segCount;
      const totalLen = Math.hypot(targetInfo.dx, targetInfo.dy);
      const segLen = totalLen / segCount;
      const slopeAngle = Math.atan2(targetInfo.dy, targetInfo.dx);

      const deckGeo = new THREE.BoxGeometry(segLen * 0.96, 0.042, 0.28);
      const railWallGeo = new THREE.BoxGeometry(segLen * 0.96, 0.095, 0.042);
      const stripGeo = new THREE.BoxGeometry(segLen * 0.94, 0.016, 0.024);
      const knuckleGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.34, 8);
      const clawGeo = new THREE.BoxGeometry(0.11, 0.048, 0.036);

      const bridgePivots = [];
      const restAngles = [];
      const flatAngles = [];
      let parentNode = group;

      for (let i = 0; i < segCount; i++) {
        const pivot = new THREE.Group();
        if (i === 0) pivot.position.set(targetInfo.hingeLocalX, hingeY, 0);
        else pivot.position.set(segLen, 0, 0);

        const deck = new THREE.Mesh(deckGeo, MATS.accentGreen);
        deck.position.set(segLen * 0.5, -0.021, 0);
        deck.castShadow = true;
        deck.receiveShadow = true;
        deck.userData.isTrackVisual = true;

        const wallL = new THREE.Mesh(railWallGeo, MATS.accentGreen);
        wallL.position.set(segLen * 0.5, 0.036, 0.135);
        wallL.castShadow = true;
        wallL.userData.isTrackVisual = true;
        const wallR = wallL.clone();
        wallR.position.z = -0.135;

        const stripL = new THREE.Mesh(stripGeo, MATS.railSilver);
        stripL.position.set(segLen * 0.5, 0.008, 0.088);
        const stripR = stripL.clone();
        stripR.position.z = -0.088;

        const knuckle = new THREE.Mesh(knuckleGeo, MATS.accentGreenDark);
        knuckle.rotation.x = Math.PI / 2;
        knuckle.position.set(0, 0, 0);
        knuckle.userData.isTrackVisual = true;

        pivot.add(deck, wallL, wallR, stripL, stripR, knuckle);

        // Griffes d'accroche blanches (Greifer) sur le dernier maillon (Endstück)
        if (i === segCount - 1) {
          const clawL = new THREE.Mesh(clawGeo, MATS.tileWhite);
          clawL.position.set(segLen + 0.03, -0.01, 0.11);
          clawL.castShadow = true;
          const clawR = clawL.clone();
          clawR.position.z = -0.11;
          const tipL = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.068, 0.036), MATS.accentGreenDark);
          tipL.position.set(segLen + 0.075, -0.028, 0.11);
          const tipR = tipL.clone();
          tipR.position.z = -0.11;
          pivot.add(clawL, clawR, tipL, tipR);
        }

        const restA = i === 0 ? 1.62 : (i % 2 === 1 ? 2.96 : -2.96);
        const flatA = i === 0 ? slopeAngle : 0;
        pivot.rotation.z = restA;

        parentNode.add(pivot);
        bridgePivots.push(pivot);
        restAngles.push(restA);
        flatAngles.push(flatA);
        parentNode = pivot;
      }

      group.userData.animParts = { bridgePivots, restAngles, flatAngles, targetInfo, segLen, hingeX, hingeY };
      break;
    }

    case 'splash': {
      addTexturedTileBase(MATS.accentGreen);
      addOuterRimWithPortNotches(group, [0, 2, 4], MATS.accentGreen);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 0.12, 16), MATS.tileWhite);
      hub.position.y = deckY + 0.06;
      hub.userData.isTrackVisual = true;
      group.add(hub);
      for (const d of [0, 2, 4]) {
        const pOut = localPortVec(d, deckY);
        addTrackCurbs3D(group, [new THREE.Vector3(0, deckY, 0), pOut], MATS.tileWhite, 0.25);
      }
      group.userData.animParts = { hub };
      break;
    }

    case 'cannon': {
      addTexturedTileBase();
      addOuterRimWithPortNotches(group, [0, 3]);
      addTrackCurbs3D(group, [localPortVec(3, deckY), localPortVec(0, deckY)]);
      // Boîtier aimant rouge + argent
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.26, 0.44), MATS.accentGreen);
      housing.position.set(-0.08, deckY + 0.13, 0);
      housing.castShadow = true;
      housing.userData.isTrackVisual = true;
      const magnet = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.26, 16), MATS.magnetRed);
      magnet.rotation.z = Math.PI / 2;
      magnet.position.set(-0.08, deckY + 0.15, 0);
      magnet.userData.isTrackVisual = true;
      group.add(housing, magnet);
      // Anneau flash à l'impact
      const flash = new THREE.Mesh(
        new THREE.TorusGeometry(0.28, 0.045, 8, 20),
        new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0 })
      );
      flash.rotation.y = Math.PI / 2;
      flash.position.set(0.12, deckY + 0.15, 0);
      group.add(flash);
      group.userData.animParts = { flash };
      break;
    }

    case 'trampoline': {
      addTexturedTileBase();
      addOuterRimWithPortNotches(group, [0, 3]);
      const frameGroup = new THREE.Group();
      frameGroup.position.set(0, deckY + 0.09, 0);
      frameGroup.rotation.z = -0.18;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.50, 0.055, 10, 24), MATS.blockHalfTop);
      rim.rotation.x = Math.PI / 2;
      rim.userData.isTrackVisual = true;
      const net = new THREE.Mesh(new THREE.CircleGeometry(0.48, 24), MATS.trampolineNet);
      net.rotation.x = -Math.PI / 2;
      net.userData.isTrackVisual = true;
      frameGroup.add(rim, net);
      group.add(frameGroup);
      group.userData.animParts = { net, frameGroup };
      break;
    }

    case 'spiral': {
      const hTotal = item.heightHalf * HALF_LEVEL_H;
      addTexturedTileBase();
      // Colonne centrale fine et élégante (laisse tout l'espace à la rampe tangente)
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.23, hTotal, 18), MATS.accentGreen);
      core.position.y = hTotal * 0.5;
      core.castShadow = true;
      core.userData.isTrackVisual = true;
      group.add(core);

      // Chapeau de colonne + 6 colonnettes transparentes aux angles (sans obstruer la rampe tangente)
      const capKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.21, 0.07, 18), MATS.tileWhite);
      capKnob.position.y = hTotal + 0.02;
      group.add(capKnob);
      const strutGeo = new THREE.CylinderGeometry(0.042, 0.042, hTotal - TILE_DECK_Y, 8);
      for (let i = 0; i < 6; i++) {
        const th = i * (Math.PI / 3);
        const strut = new THREE.Mesh(strutGeo, MATS.pillarClear);
        strut.position.set(Math.sin(th) * HEX_R * 0.85, TILE_DECK_Y + (hTotal - TILE_DECK_Y) * 0.5, Math.cos(th) * HEX_R * 0.85);
        group.add(strut);
      }

      // Piste hélicoïdale 3D : exactement la MÊME courbe tangente que la physique !
      const yTop = HALF_LEVEL_H * 4 + deckY;
      const yBot = deckY;
      const pts = sampleSpiralLocalPoints(yTop, yBot, 0.52);
      addTrackCurbs3D(group, pts, MATS.accentGreen, 0.25);

      // Ruban de roulement métallique sous la piste hélicoïdale
      const ribbon = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 110, 0.056, 6, false),
        MATS.railSilver
      );
      ribbon.castShadow = true;
      ribbon.userData.isTrackVisual = true;
      group.add(ribbon);
      break;
    }

    case 'transfer': {
      addTexturedTileBase();
      addOuterRimWithPortNotches(group, [0, 3]);

      // Deux flasques latérales blanches moulées portant l'axe central du vrai Transfert GraviTrax
      const cheekShape = new THREE.Shape();
      cheekShape.moveTo(-0.34, 0);
      cheekShape.lineTo(0.34, 0);
      cheekShape.lineTo(0.18, 0.38);
      cheekShape.lineTo(-0.18, 0.38);
      cheekShape.closePath();
      const cheekGeo = new THREE.ExtrudeGeometry(cheekShape, { depth: 0.065, bevelEnabled: false });
      const cheekL = new THREE.Mesh(cheekGeo, MATS.tileWhite);
      cheekL.position.set(0, deckY, 0.24);
      cheekL.castShadow = true;
      const cheekR = new THREE.Mesh(cheekGeo, MATS.tileWhite);
      cheekR.position.set(0, deckY, -0.305);
      cheekR.castShadow = true;
      group.add(cheekL, cheekR);

      // Axe métallique horizontal traversant les 2 flasques
      const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.66, 12), MATS.railSilver);
      axle.rotation.x = Math.PI / 2;
      axle.position.set(0, deckY + 0.108, 0);
      group.add(axle);

      // Grand berceau basculant unique blanc & vert (fidèle à la vraie pièce Transfert Obstacle !)
      const cradlePivot = new THREE.Group();
      cradlePivot.position.set(0, deckY + 0.108, 0);

      // Tambour-contrepoids vert lime au moyeu central
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.44, 20), MATS.accentGreen);
      hub.rotation.x = Math.PI / 2;
      hub.position.set(0, -0.04, 0);
      hub.castShadow = true;
      hub.userData.isTrackVisual = true;
      cradlePivot.add(hub);

      // Contrepoids inférieur vert foncé (qui ramène le berceau en position d'attente)
      const weight = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.34), MATS.accentGreenDark);
      weight.position.set(-0.08, -0.17, 0);
      weight.userData.isTrackVisual = true;
      cradlePivot.add(weight);

      // Goulotte courbe en C (berceau blanc + rails métalliques argentés + joues latérales hautes)
      const cradleCurvePts = [];
      for (let i = 0; i <= 18; i++) {
        const t = i / 18;
        const lx = -0.72 + t * 1.44;
        // Douce cuvette concave alignée au ras du port d'entrée/sortie quand le berceau est incliné à ±0.028 rad
        const ly = -0.086 + 0.005 * Math.pow((t - 0.5) * 2, 2);
        cradleCurvePts.push(new THREE.Vector3(lx, ly, 0));
      }
      const cradleCurve = new THREE.CatmullRomCurve3(cradleCurvePts);

      // Fond blanc incurvé du berceau
      const bed = new THREE.Mesh(new THREE.TubeGeometry(cradleCurve, 22, 0.072, 8, false), MATS.tileWhite);
      bed.scale.set(1, 0.45, 2.2);
      bed.position.y = -0.025;
      bed.castShadow = true;
      bed.userData.isTrackVisual = true;
      cradlePivot.add(bed);

      // Deux rails de guidage argentés sur le dessus du berceau
      const railOffset = 0.12;
      const gL = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cradleCurvePts.map(p => new THREE.Vector3(p.x, p.y + 0.03, railOffset))), 20, 0.026, 6, false),
        MATS.railSilver
      );
      const gR = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cradleCurvePts.map(p => new THREE.Vector3(p.x, p.y + 0.03, -railOffset))), 20, 0.026, 6, false),
        MATS.railSilver
      );
      gL.userData.isTrackVisual = true;
      gR.userData.isTrackVisual = true;
      cradlePivot.add(gL, gR);

      // Deux joues latérales blanches galbées (silhouette iconique du Transfert GraviTrax)
      for (const sz of [-0.19, 0.19]) {
        const sideWall = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cradleCurvePts.map(p => new THREE.Vector3(p.x, p.y + 0.055, sz))), 20, 0.032, 6, false),
          MATS.tileWhite
        );
        sideWall.scale.set(1, 2.1, 0.7);
        sideWall.castShadow = true;
        sideWall.userData.isTrackVisual = true;
        cradlePivot.add(sideWall);
      }

      // Position de repos : incliné vers l'arrière (+0.028 rad) prêt à recevoir la bille venant de port 3 (-X)
      cradlePivot.rotation.z = 0.028;
      group.add(cradlePivot);
      group.userData.animParts = { cradlePivot };
      break;
    }
  }

  tagPickable(group, item);
  return group;
}

function tagPickable(group, item) {
  group.traverse(obj => {
    if (obj.isMesh) {
      obj.userData.pickType = 'item';
      obj.userData.itemId = item.id;
      obj.userData.q = item.q;
      obj.userData.r = item.r;
    }
  });
}

// Applique un style d'aperçu fantôme lisible (conserve la texture du dessus + piste 3D contrastée !)
export function applyGhostStyling(group, isBlocked) {
  const bodyMat = isBlocked ? MATS.ghostBodyBad : MATS.ghostBodyOk;
  const trackMat = isBlocked ? MATS.ghostTrackBad : MATS.ghostTrackOk;

  group.traverse(obj => {
    if (!obj.isMesh) return;
    obj.castShadow = false;
    obj.receiveShadow = false;

    if (obj.userData.isTopCap && obj.material && obj.material.map) {
      // Conserve la texture haute définition de la tuile avec une teinte verte ou rouge translucide !
      obj.material = new THREE.MeshStandardMaterial({
        map: obj.material.map,
        color: isBlocked ? 0xff9999 : 0xc8ffba,
        transparent: true,
        opacity: 0.86,
        roughness: 0.4
      });
    } else if (obj.userData.isTrackVisual) {
      obj.material = trackMat;
    } else {
      obj.material = bodyMat;
    }
  });
}

// Extrude un profil rectangulaire fermé (uMin..uMax, vMin..vMax) sans roulis le long de worldPts
function createExtrudedRailBarGeo(worldPts, uMin, uMax, vMin, vMax) {
  const n = worldPts.length;
  const positions = [];
  const indices = [];
  const uvs = [];
  const up = new THREE.Vector3(0, 1, 0);
  const tan = new THREE.Vector3();
  const right = new THREE.Vector3();
  const corners = [
    [uMin, vMin],
    [uMax, vMin],
    [uMax, vMax],
    [uMin, vMax]
  ];

  let cumLen = 0;
  for (let i = 0; i < n; i++) {
    if (i > 0) cumLen += worldPts[i].distanceTo(worldPts[i - 1]);
    const pPrev = worldPts[Math.max(0, i - 1)];
    const pNext = worldPts[Math.min(n - 1, i + 1)];
    tan.subVectors(pNext, pPrev);
    tan.y = 0;
    if (tan.lengthSq() < 1e-10) tan.set(1, 0, 0);
    else tan.normalize();
    right.crossVectors(tan, up).normalize();

    const pt = worldPts[i];
    for (let j = 0; j < 4; j++) {
      const [u, v] = corners[j];
      positions.push(
        pt.x + right.x * u,
        pt.y + v,
        pt.z + right.z * u
      );
      uvs.push(j === 1 || j === 2 ? 1 : 0, cumLen * 0.5);
    }
  }

  const pushQuad = (a, b, c, d) => indices.push(a, b, c, a, c, d);
  for (let i = 0; i < n - 1; i++) {
    const r0 = i * 4;
    const r1 = (i + 1) * 4;
    // Top (+UP), Bottom (-UP), Right (+right), Left (-right)
    pushQuad(r0 + 3, r0 + 2, r1 + 2, r1 + 3);
    pushQuad(r0 + 1, r0 + 0, r1 + 0, r1 + 1);
    pushQuad(r0 + 2, r0 + 1, r1 + 1, r1 + 2);
    pushQuad(r0 + 0, r0 + 3, r1 + 3, r1 + 0);
  }
  // Capuchons de début (-tan) et de fin (+tan)
  pushQuad(0, 1, 2, 3);
  const last = (n - 1) * 4;
  pushQuad(last + 3, last + 2, last + 1, last + 0);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Construit le mesh 3D d'un connecteur (rail, pont ou tyrolienne)
export function buildConnectorMesh(conn, world) {
  const tA = world.items.get(conn.fromTileId);
  const tB = world.items.get(conn.toTileId);
  if (!tA || !tB) return null;

  const hA = world.getPortBaseHalf(tA, conn.fromPort);
  const hB = world.getPortBaseHalf(tB, conn.toPort);
  const pA = getPortWorldPos(tA.q, tA.r, hA, conn.fromPort, 0.0);
  const pB = getPortWorldPos(tB.q, tB.r, hB, conn.toPort, 0.0);

  const group = new THREE.Group();
  group.userData = { pickType: 'connector', connectorId: conn.id };

  if (conn.type === 'rail') {
    const pts = sampleRailFloorPoints(tA, tB, hA, hB, conn.fromPort, conn.toPort, conn.dist, { flatAdjacentInset: true });
    if (pts.length < 2) return group;

    // Plancher métallique affleurant exactement aux tuiles (0,000 d'écart vertical + congé C¹ identique au collider)
    const floorMesh = new THREE.Mesh(
      createExtrudedRailBarGeo(pts, -0.115, 0.115, -0.026, 0.002),
      MATS.railMetal
    );
    floorMesh.receiveShadow = true;
    group.add(floorMesh);

    // Deux longerons latéraux argentés continus sans roulis
    const leftBar = new THREE.Mesh(
      createExtrudedRailBarGeo(pts, -0.145, -0.095, -0.022, 0.072),
      MATS.railSilver
    );
    leftBar.castShadow = true;
    const rightBar = new THREE.Mesh(
      createExtrudedRailBarGeo(pts, 0.095, 0.145, -0.022, 0.072),
      MATS.railSilver
    );
    rightBar.castShadow = true;
    group.add(leftBar, rightBar);

    // Deux embouts verts d'accroche horizontaux posés au ras des ports sans obstruer la rainure
    const cheekGeo = new THREE.BoxGeometry(0.11, 0.098, 0.044);
    const barGeo = new THREE.BoxGeometry(0.11, 0.026, 0.34);
    const addClip = (pt, nextPt, sign) => {
      const dirH = new THREE.Vector3().subVectors(nextPt, pt);
      dirH.y = 0;
      if (dirH.lengthSq() < 1e-8) dirH.set(1, 0, 0);
      else dirH.normalize();
      const clip = new THREE.Group();
      clip.position.set(
        pt.x + dirH.x * (sign * 0.055),
        pt.y,
        pt.z + dirH.z * (sign * 0.055)
      );
      clip.rotation.y = -Math.atan2(dirH.z, dirH.x);
      const cL = new THREE.Mesh(cheekGeo, MATS.accentGreen);
      cL.position.set(0, 0.028, -0.160);
      cL.castShadow = true;
      const cR = cL.clone();
      cR.position.z = 0.160;
      const bot = new THREE.Mesh(barGeo, MATS.accentGreen);
      bot.position.set(0, -0.018, 0);
      clip.add(cL, cR, bot);
      group.add(clip);
    };
    addClip(pts[0], pts[1], 1);
    addClip(pts[pts.length - 1], pts[pts.length - 2], 1);
  } else if (conn.type === 'zipline') {
    const towerH = 1.02;
    // Portiques et câble ancrés exactement sur les ports pA et pB : zéro téléportation entrée/sortie !
    const topA = new THREE.Vector3(pA.x, pA.y + towerH, pA.z);
    const topB = new THREE.Vector3(pB.x, pB.y + towerH, pB.z);

    const buildGantry = (px, yBottom, pz, colorMat) => {
      const g = new THREE.Group();
      g.position.set(px, yBottom, pz);
      g.rotation.y = -conn.fromPort * (Math.PI / 3);
      const postGeo = new THREE.BoxGeometry(0.085, towerH + 0.14, 0.085);
      const pL = new THREE.Mesh(postGeo, colorMat);
      pL.position.set(0, (towerH + 0.14) * 0.5, 0.34);
      const pR = pL.clone();
      pR.position.z = -0.34;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.10, 0.78), MATS.tileWhite);
      bar.position.set(0, towerH + 0.10, 0);
      g.add(pL, pR, bar);
      return g;
    };

    group.add(buildGantry(pA.x, pA.y - BALL_R, pA.z, MATS.accentGreen));
    group.add(buildGantry(pB.x, pB.y - BALL_R, pB.z, MATS.ziplineCyan));

    const cableVec = new THREE.Vector3().subVectors(topB, topA);
    const cableLen = cableVec.length();
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, cableLen, 8), MATS.cable);
    cable.position.copy(topA).add(topB).multiplyScalar(0.5);
    cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), cableVec.clone().normalize());
    group.add(cable);

    const carriage = new THREE.Group();
    const pulley = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.18), MATS.ziplineCyan);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, towerH - 0.08, 6), MATS.railSilver);
    stem.position.y = -(towerH - 0.08) * 0.5;
    const cradle = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.036, 8, 16), MATS.accentGreen);
    cradle.rotation.x = Math.PI / 2;
    cradle.position.y = -towerH;
    carriage.add(pulley, stem, cradle);
    carriage.position.copy(topA);
    carriage.rotation.y = -conn.fromPort * (Math.PI / 3);
    group.add(carriage);

    group.userData.animParts = { carriage, topA, topB, towerH };
  }

  group.traverse(obj => {
    if (obj.isMesh) {
      obj.userData.pickType = 'connector';
      obj.userData.connectorId = conn.id;
    }
  });
  return group;
}

// Aperçu parabolique pointillé pour le Trampoline
export function buildTrampolineArcPreview(q, r, baseHalf, rot) {
  const { x, z } = hexToWorld(q, r);
  const y0 = trackY(baseHalf) + 0.06;
  const wd = localToWorldDir(0, rot);
  const a = dirAngle(wd);
  const vh = 4.20;
  const vy = 5.75;
  const pts = [];
  for (let i = 0; i <= 24; i++) {
    const t = (i / 24) * (2 * vy / GRAVITY) * 1.05;
    pts.push(new THREE.Vector3(
      x + Math.cos(a) * vh * t,
      y0 + vy * t - 0.5 * GRAVITY * t * t,
      z + Math.sin(a) * vh * t
    ));
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineDashedMaterial({ color: 0x16a34a, dashSize: 0.18, gapSize: 0.1 });
  const line = new THREE.Line(geo, mat);
  line.computeLineDistances();
  return line;
}

// Aperçu pointillé de la portée du Pont articulé GraviTrax + anneau sur le port récepteur
export function buildBridgeSpanPreview(q, r, baseHalf, rot, world, bridgeSpan = 'auto') {
  const previewGroup = new THREE.Group();
  const fakeTile = { q, r, baseHalf, rot, meta: { bridgeSpan } };
  const info = world.resolveBridgeTarget(fakeTile);
  const { x: cx, z: cz } = hexToWorld(q, r);
  const yStart = trackY(baseHalf) + 0.006;
  const rotRad = -rot * (Math.PI / 3);
  const cosR = Math.cos(rotRad);
  const sinR = Math.sin(rotRad);
  const toWorld = (lx, ly, lz) => new THREE.Vector3(
    cx + lx * cosR + lz * sinR,
    ly,
    cz - lx * sinR + lz * cosR
  );

  const pStart = toWorld(info.hingeLocalX, yStart, 0);
  const pEnd = info.connected
    ? getPortWorldPos(info.targetTile.q, info.targetTile.r, info.targetPortHalf, info.targetPort, 0.0)
    : toWorld(info.hingeLocalX + info.dx, yStart + info.dy, 0);

  const color = info.connected ? 0x16a34a : 0xf59e0b;
  const geo = new THREE.BufferGeometry().setFromPoints([pStart, pEnd]);
  const mat = new THREE.LineDashedMaterial({ color, dashSize: 0.18, gapSize: 0.1 });
  const line = new THREE.Line(geo, mat);
  line.computeLineDistances();
  previewGroup.add(line);

  if (info.connected) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.14, 0.24, 18),
      new THREE.MeshBasicMaterial({ color: 0x16a34a, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pEnd.x, pEnd.y - BALL_R + 0.025, pEnd.z);
    previewGroup.add(ring);
  }

  return previewGroup;
}

// Bille métallique chromée haute brillance
export function buildMarbleMesh(colorHex) {
  const geo = new THREE.SphereGeometry(BALL_R, 24, 18);
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.12,
    metalness: 0.92
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;

  // Anneau subtil rendant la rotation physique de la bille visible
  const stripe = new THREE.Mesh(
    new THREE.TorusGeometry(BALL_R * 0.985, 0.011, 6, 20),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 })
  );
  mesh.add(stripe);
  return mesh;
}
