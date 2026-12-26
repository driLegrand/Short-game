import * as THREE from 'three';
import {
  HEX_R, HEX_APOTHEM, HALF_LEVEL_H, BOARD_TOP_Y, TILE_DECK_Y, TRACK_OFFSET_Y,
  BALL_R, COLORS, PIECE_BY_ID, GRAVITY
} from './config.js';
import {
  allBoardHexes, hexToWorld, halfToY, trackY, dirAngle, getPortWorldPos, localToWorldDir
} from './hex.js';

// --- Chargeur et cache des textures PNG (assets/textures/) ---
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
  pillarClear: new THREE.MeshStandardMaterial({
    color: 0xe2e8f0, roughness: 0.25, metalness: 0.12,
    transparent: true, opacity: 0.68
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
  arrowWhite: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25, metalness: 0.1 }),
  arrowYellow: new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.25, metalness: 0.1 }),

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

// Construit le plateau hexagonal de base avec texture GraviTrax sur chaque alvéole
export function buildBoardMesh() {
  const group = new THREE.Group();
  const hexes = allBoardHexes();

  // Socle large biseauté sous la grille
  const basePlate = new THREE.Mesh(
    new THREE.CylinderGeometry(HEX_R * 12.6, HEX_R * 12.95, 0.36, 6),
    MATS.boardRim
  );
  basePlate.position.y = BOARD_TOP_Y - 0.19;
  basePlate.rotation.y = Math.PI / 6;
  basePlate.receiveShadow = true;
  group.add(basePlate);

  const hexBodyGeo = getHexCylinder(HEX_R * 0.96, 0.08);
  const pickMeshes = [];

  for (const { q, r } of hexes) {
    const { x, z } = hexToWorld(q, r);
    const sideMesh = new THREE.Mesh(hexBodyGeo, MATS.boardHexSide);
    sideMesh.position.set(x, BOARD_TOP_Y - 0.04, z);
    sideMesh.receiveShadow = true;
    sideMesh.userData = { pickType: 'hex', q, r };
    group.add(sideMesh);
    pickMeshes.push(sideMesh);

    // Face supérieure texturée (alvéole GraviTrax)
    const topCap = new THREE.Mesh(HEX_CAP_BOARD, MATS.boardHexTop);
    topCap.position.set(x, BOARD_TOP_Y + 0.002, z);
    topCap.receiveShadow = true;
    topCap.userData = { pickType: 'hex', q, r };
    group.add(topCap);
    pickMeshes.push(topCap);
  }

  return { group, pickMeshes };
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

// Ajoute un chevron 3D directionnel bien visible sur la piste
function add3DArrow(group, pos, dirVec, mat = MATS.accentGreen, scale = 1.0) {
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.085 * scale, 0.20 * scale, 4), mat);
  arrow.position.copy(pos);
  const flatDir = new THREE.Vector3(dirVec.x, 0, dirVec.z).normalize();
  arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), flatDir);
  arrow.scale.set(1.15, 1.0, 0.45); // Aplati en chevron élégant
  arrow.userData.isTrackVisual = true;
  group.add(arrow);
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
export function buildItemMesh(item) {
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
      addOuterRimWithPortNotches(group, [0], MATS.accentGreen);
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.07, 18), MATS.tileWhite);
      pad.position.y = deckY + 0.035;
      group.add(pad);
      addTrackCurbs3D(group, [new THREE.Vector3(0.08, deckY, 0), localPortVec(0, deckY)], MATS.tileWhite, 0.28);
      add3DArrow(group, new THREE.Vector3(0.45, deckY + 0.075, 0), new THREE.Vector3(1, 0, 0), MATS.accentGreenDark, 1.35);
      break;
    }

    case 'finish': {
      addTexturedTileBase(MATS.tileWhite);
      const basin = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.065, 10, 24), MATS.accentGreen);
      basin.rotation.x = Math.PI / 2;
      basin.position.y = deckY + 0.055;
      basin.userData.isTrackVisual = true;
      group.add(basin);
      // Mât + fanion d'arrivée
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.78, 8), MATS.railMetal);
      pole.position.set(0, deckY + 0.39, -0.46);
      const flag = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.24, 0.032), MATS.accentGreen);
      flag.position.set(0.19, deckY + 0.65, -0.46);
      flag.userData.isTrackVisual = true;
      group.add(pole, flag);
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
      add3DArrow(group, new THREE.Vector3(0.02, deckY + 0.05, 0.14), new THREE.Vector3(0.86, 0, 0.5), MATS.accentGreenDark, 1.0);
      break;
    }

    case 'curve_120': {
      addTexturedTileBase();
      addOuterRimWithPortNotches(group, [2, 3]);
      const p3 = localPortVec(3, deckY);
      const p2 = localPortVec(2, deckY);
      const mid = new THREE.Vector3().addVectors(p3, p2).multiplyScalar(0.5);
      const ctrl = new THREE.Vector3().lerpVectors(new THREE.Vector3(0, deckY, 0), mid, 0.35);
      addTrackCurbs3D(group, quadPts(p3, ctrl, p2), MATS.magnetRed);
      // Balise d'angle serré
      const warn = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.16, 3), MATS.bridgeAmber);
      warn.position.set(0.36, deckY + 0.08, -0.22);
      warn.userData.isTrackVisual = true;
      group.add(warn);
      break;
    }

    case 'curve_double': {
      addTexturedTileBase();
      addOuterRimWithPortNotches(group, [0, 2, 3, 5]);
      const c = new THREE.Vector3(0, deckY, 0);
      const p0 = localPortVec(0, deckY), p2 = localPortVec(2, deckY);
      const p3 = localPortVec(3, deckY), p5 = localPortVec(5, deckY);
      const m1 = new THREE.Vector3().addVectors(p0, p2).multiplyScalar(0.5);
      const m2 = new THREE.Vector3().addVectors(p3, p5).multiplyScalar(0.5);
      addTrackCurbs3D(group, quadPts(p0, new THREE.Vector3().lerpVectors(c, m1, 0.42), p2));
      addTrackCurbs3D(group, quadPts(p3, new THREE.Vector3().lerpVectors(c, m2, 0.42), p5));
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
      add3DArrow(group, new THREE.Vector3(0.42, deckY + 0.065, 0), new THREE.Vector3(1, 0, 0), MATS.accentGreenDark, 1.2);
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
      addTexturedTileBase(MATS.tileWhite, true);
      // Entonnoir translucide
      const funnel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.84, 0.28, 0.28, 28, 1, true),
        MATS.clearGlass
      );
      funnel.position.y = deckY + 0.12;
      group.add(funnel);
      const topLip = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.04, 10, 28), MATS.accentGreen);
      topLip.rotation.x = Math.PI / 2;
      topLip.position.y = deckY + 0.26;
      topLip.userData.isTrackVisual = true;
      group.add(topLip);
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
        add3DArrow(group, pOut.clone().multiplyScalar(0.62).setY(deckY + 0.06), pOut, MATS.accentGreenDark, 0.95);
      }
      group.userData.animParts = { hub };
      break;
    }

    case 'cannon': {
      addTexturedTileBase();
      addOuterRimWithPortNotches(group, [0, 3]);
      addTrackCurbs3D(group, [localPortVec(3, deckY), localPortVec(0, deckY)], MATS.magnetRed);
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
      add3DArrow(group, new THREE.Vector3(0.45, deckY + 0.14, 0), new THREE.Vector3(1, 0, 0), MATS.magnetRed, 1.3);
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
      add3DArrow(group, new THREE.Vector3(0.46, deckY + 0.16, 0), new THREE.Vector3(1, 0, 0), MATS.accentGreen, 1.25);
      group.userData.animParts = { net, frameGroup };
      break;
    }

    case 'spiral': {
      const hTotal = item.heightHalf * HALF_LEVEL_H;
      addTexturedTileBase();
      // Colonne centrale verte
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, hTotal, 16), MATS.accentGreen);
      core.position.y = hTotal * 0.5;
      core.castShadow = true;
      core.userData.isTrackVisual = true;
      group.add(core);
      // Couronne haute
      const topCap = new THREE.Mesh(createHexRingGeometry(HEX_R * 0.94, 0.52, 0.08), MATS.clearGlass);
      topCap.position.y = hTotal - 0.12;
      group.add(topCap);

      // Piste hélicoïdale 3D alignée sur la hauteur exacte des billes
      const yTop = HALF_LEVEL_H * 4 + deckY;
      const yBot = deckY;
      const pts = [new THREE.Vector3(-HEX_APOTHEM * 0.94, yTop, 0)];
      const rH = 0.56;
      for (let i = 0; i <= 52; i++) {
        const t = i / 52;
        const a = Math.PI + t * Math.PI * 3;
        pts.push(new THREE.Vector3(Math.cos(a) * rH, yTop + (yBot - yTop) * t, Math.sin(a) * rH));
      }
      pts.push(new THREE.Vector3(HEX_APOTHEM * 0.94, yBot, 0));
      addTrackCurbs3D(group, pts, MATS.accentGreen, 0.24);
      // Ruban métallique sous la piste hélicoïdale
      const ribbon = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.055, 6, false),
        MATS.railSilver
      );
      ribbon.userData.isTrackVisual = true;
      group.add(ribbon);
      add3DArrow(group, new THREE.Vector3(-0.62, yTop + 0.1, 0), new THREE.Vector3(1, 0, 0), MATS.accentGreenDark, 1.1);
      add3DArrow(group, new THREE.Vector3(0.62, yBot + 0.1, 0), new THREE.Vector3(1, 0, 0), MATS.accentGreenDark, 1.1);
      break;
    }

    case 'transfer': {
      addTexturedTileBase();
      addOuterRimWithPortNotches(group, [0, 3]);
      // Châssis latéral + 3 bras basculants animés (set Obstacle)
      const railL = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.16, 0.075), MATS.tileGroove);
      railL.position.set(0, deckY + 0.08, 0.29);
      const railR = railL.clone();
      railR.position.z = -0.29;
      group.add(railL, railR);

      const arms = [];
      const armXs = [-0.46, 0.0, 0.46];
      for (let i = 0; i < 3; i++) {
        const pivot = new THREE.Group();
        pivot.position.set(armXs[i], deckY + 0.09, 0);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.36), MATS.accentGreen);
        bar.position.y = 0.14;
        bar.userData.isTrackVisual = true;
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.08, 12), MATS.accentGreenDark);
        cup.position.set(-0.08, 0.32, 0);
        cup.userData.isTrackVisual = true;
        pivot.add(bar, cup);
        pivot.rotation.z = 0.42;
        group.add(pivot);
        arms.push(pivot);
      }
      add3DArrow(group, new THREE.Vector3(0.58, deckY + 0.10, 0), new THREE.Vector3(1, 0, 0), MATS.accentGreenDark, 1.0);
      group.userData.animParts = { arms };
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

// Construit le mesh 3D d'un connecteur (rail, pont ou tyrolienne)
export function buildConnectorMesh(conn, world) {
  const tA = world.items.get(conn.fromTileId);
  const tB = world.items.get(conn.toTileId);
  if (!tA || !tB) return null;

  const hA = world.getPortBaseHalf(tA, conn.fromPort);
  const hB = world.getPortBaseHalf(tB, conn.toPort);
  const inset = conn.dist === 1 ? 0.16 : 0.0;
  const pA = getPortWorldPos(tA.q, tA.r, hA, conn.fromPort, inset);
  const pB = getPortWorldPos(tB.q, tB.r, hB, conn.toPort, inset);

  const group = new THREE.Group();
  group.userData = { pickType: 'connector', connectorId: conn.id };

  const dirVec = new THREE.Vector3().subVectors(pB, pA);
  const len = Math.max(0.1, dirVec.length());
  const mid = new THREE.Vector3().addVectors(pA, pB).multiplyScalar(0.5);
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dirVec.clone().normalize());

  if (conn.type === 'rail') {
    const railGroup = new THREE.Group();
    railGroup.position.copy(mid);
    railGroup.quaternion.copy(quat);

    // Deux longerons en aluminium brossé + traverses de renfort
    const barGeo = new THREE.BoxGeometry(0.052, 0.075, len);
    const leftBar = new THREE.Mesh(barGeo, MATS.railSilver);
    leftBar.position.set(-0.115, -BALL_R * 0.52, 0);
    leftBar.castShadow = true;
    const rightBar = leftBar.clone();
    rightBar.position.x = 0.115;
    railGroup.add(leftBar, rightBar);

    const floorGeo = new THREE.BoxGeometry(0.25, 0.032, len);
    const floor = new THREE.Mesh(floorGeo, MATS.railMetal);
    floor.position.set(0, -BALL_R * 0.92, 0);
    railGroup.add(floor);

    // Embouts verts GraviTrax d'accroche
    const clipGeo = new THREE.BoxGeometry(0.34, 0.095, 0.11);
    const c1 = new THREE.Mesh(clipGeo, MATS.accentGreen);
    c1.position.set(0, -BALL_R * 0.65, -len * 0.5 + 0.05);
    const c2 = c1.clone();
    c2.position.z = len * 0.5 - 0.05;
    railGroup.add(c1, c2);

    group.add(railGroup);
  } else if (conn.type === 'bridge') {
    const bridgeGroup = new THREE.Group();
    bridgeGroup.position.copy(mid);
    bridgeGroup.quaternion.copy(quat);

    const slatCount = Math.max(6, Math.round(len / 0.24));
    const slatLen = (len - 0.14) / slatCount;
    const slats = [];

    for (let i = 0; i < slatCount; i++) {
      const zPos = -len * 0.5 + 0.07 + (i + 0.5) * slatLen;
      const pivot = new THREE.Group();
      pivot.position.set(0, -BALL_R * 0.8, zPos);

      const slat = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.045, slatLen * 0.86),
        i % 2 === 0 ? MATS.bridgeAmber : MATS.accentGreen
      );
      slat.castShadow = true;
      pivot.add(slat);
      const sag = Math.sin(((i + 0.5) / slatCount) * Math.PI);
      pivot.userData.restY = -BALL_R * 0.8 - sag * 0.22;
      pivot.userData.flatY = -BALL_R * 0.8;
      pivot.userData.t = (i + 0.5) / slatCount;
      pivot.position.y = pivot.userData.restY;
      pivot.rotation.x = sag * 0.35;
      bridgeGroup.add(pivot);
      slats.push(pivot);
    }

    const sideWireGeo = new THREE.CylinderGeometry(0.016, 0.016, len, 6);
    sideWireGeo.rotateX(Math.PI / 2);
    const wL = new THREE.Mesh(sideWireGeo, MATS.railMetal);
    wL.position.set(-0.18, 0.02, 0);
    const wR = wL.clone();
    wR.position.x = 0.18;
    bridgeGroup.add(wL, wR);

    group.add(bridgeGroup);
    group.userData.animParts = { slats };
  } else if (conn.type === 'zipline') {
    const towerH = 1.05;
    const cA = hexToWorld(tA.q, tA.r);
    const cB = hexToWorld(tB.q, tB.r);
    const topA = new THREE.Vector3(cA.x, trackY(hA) + towerH, cA.z);
    const topB = new THREE.Vector3(cB.x, trackY(hB) + towerH, cB.z);

    const buildGantry = (cx, yBottom, cz, colorMat) => {
      const g = new THREE.Group();
      g.position.set(cx, yBottom, cz);
      g.rotation.y = -conn.fromPort * (Math.PI / 3);
      const postGeo = new THREE.BoxGeometry(0.09, towerH + 0.12, 0.09);
      const pL = new THREE.Mesh(postGeo, colorMat);
      pL.position.set(0, (towerH + 0.12) * 0.5, 0.44);
      const pR = pL.clone();
      pR.position.z = -0.44;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.11, 0.98), MATS.tileWhite);
      bar.position.set(0, towerH + 0.08, 0);
      g.add(pL, pR, bar);
      return g;
    };

    group.add(buildGantry(cA.x, trackY(hA) - 0.12, cA.z, MATS.accentGreen));
    group.add(buildGantry(cB.x, trackY(hB) - 0.12, cB.z, MATS.ziplineCyan));

    const cableVec = new THREE.Vector3().subVectors(topB, topA);
    const cableLen = cableVec.length();
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, cableLen, 8), MATS.cable);
    cable.position.copy(topA).add(topB).multiplyScalar(0.5);
    cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), cableVec.clone().normalize());
    group.add(cable);

    const carriage = new THREE.Group();
    const pulley = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.13, 0.19), MATS.ziplineCyan);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, towerH - 0.12, 6), MATS.railSilver);
    stem.position.y = -(towerH - 0.12) * 0.5;
    const cradle = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.038, 8, 16), MATS.accentGreen);
    cradle.rotation.x = Math.PI / 2;
    cradle.position.y = -(towerH - 0.04);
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
  const vh = 3.92;
  const vy = 6.45;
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
