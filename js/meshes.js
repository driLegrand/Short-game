import * as THREE from 'three';
import {
  HEX_R, HEX_APOTHEM, HALF_LEVEL_H, BOARD_TOP_Y, TRACK_OFFSET_Y,
  BALL_R, COLORS, PIECE_BY_ID, GRAVITY
} from './config.js';
import {
  allBoardHexes, hexToWorld, halfToY, trackY, dirAngle, getPortWorldPos, localToWorldDir
} from './hex.js';

// Matériaux partagés pour des performances optimales sur mobile & PC
export const MATS = {
  boardBase: new THREE.MeshStandardMaterial({ color: COLORS.boardBase, roughness: 0.75, metalness: 0.05 }),
  boardHex: new THREE.MeshStandardMaterial({ color: COLORS.boardHex, roughness: 0.72, metalness: 0.05 }),
  boardHexAlt: new THREE.MeshStandardMaterial({ color: COLORS.boardHexAlt, roughness: 0.72, metalness: 0.05 }),
  boardRim: new THREE.MeshStandardMaterial({ color: COLORS.boardRim, roughness: 0.55, metalness: 0.15 }),
  tileWhite: new THREE.MeshStandardMaterial({ color: COLORS.tileWhite, roughness: 0.35, metalness: 0.05 }),
  tileGroove: new THREE.MeshStandardMaterial({ color: COLORS.tileGroove, roughness: 0.3, metalness: 0.1 }),
  accentGreen: new THREE.MeshStandardMaterial({ color: COLORS.accentGreen, roughness: 0.32, metalness: 0.08 }),
  accentGreenDark: new THREE.MeshStandardMaterial({ color: COLORS.accentGreenDark, roughness: 0.35, metalness: 0.1 }),
  blockFull: new THREE.MeshStandardMaterial({ color: COLORS.blockFull, roughness: 0.45, metalness: 0.05 }),
  blockHalf: new THREE.MeshStandardMaterial({ color: COLORS.blockHalf, roughness: 0.4, metalness: 0.15 }),
  railMetal: new THREE.MeshStandardMaterial({ color: COLORS.railMetal, roughness: 0.25, metalness: 0.65 }),
  railSilver: new THREE.MeshStandardMaterial({ color: COLORS.railSilver, roughness: 0.2, metalness: 0.75 }),
  magnetRed: new THREE.MeshStandardMaterial({ color: COLORS.magnetRed, roughness: 0.3, metalness: 0.4 }),
  bridgeAmber: new THREE.MeshStandardMaterial({ color: COLORS.bridgeAmber, roughness: 0.38, metalness: 0.2 }),
  ziplineCyan: new THREE.MeshStandardMaterial({ color: COLORS.ziplineCyan, roughness: 0.3, metalness: 0.3 }),
  clearGlass: new THREE.MeshPhysicalMaterial({
    color: 0xdff6ff, roughness: 0.12, metalness: 0.0,
    transparent: true, opacity: 0.42, depthWrite: false
  }),
  pillarClear: new THREE.MeshStandardMaterial({
    color: 0xe2e8f0, roughness: 0.25, metalness: 0.1,
    transparent: true, opacity: 0.62
  }),
  trampolineNet: new THREE.MeshStandardMaterial({
    color: 0x22c55e, roughness: 0.5, metalness: 0.05, side: THREE.DoubleSide
  }),
  cable: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.3, metalness: 0.8 }),
  selectHighlight: new THREE.MeshBasicMaterial({
    color: 0x6dc21d, transparent: true, opacity: 0.45, side: THREE.DoubleSide
  }),
  ghostOk: new THREE.MeshStandardMaterial({
    color: 0x6dc21d, transparent: true, opacity: 0.45, depthWrite: false
  }),
  ghostBad: new THREE.MeshStandardMaterial({
    color: 0xef4444, transparent: true, opacity: 0.45, depthWrite: false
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

// Crée un anneau hexagonal creux (ExtrudeGeometry) pour blocs, chutes libres et vortex
function createHexRingGeometry(outerR, innerR, height) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 6; i++) {
    // Aligne les sommets à 30° + i*60° comme CylinderGeometry(6)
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

const RING_FULL_GEO = createHexRingGeometry(HEX_R * 0.94, 0.42, HALF_LEVEL_H * 2);
const RING_HALF_GEO = createHexRingGeometry(HEX_R * 0.94, 0.42, HALF_LEVEL_H);
const RING_TILE_HOLE_GEO = createHexRingGeometry(HEX_R * 0.95, 0.34, HALF_LEVEL_H);

// Construit le plateau hexagonal de base + les zones de clic invisibles
export function buildBoardMesh() {
  const group = new THREE.Group();
  const hexes = allBoardHexes();

  // Socle large sous la grille
  const basePlate = new THREE.Mesh(
    new THREE.CylinderGeometry(HEX_R * 12.6, HEX_R * 12.9, 0.34, 6),
    MATS.boardRim
  );
  basePlate.position.y = BOARD_TOP_Y - 0.18;
  basePlate.rotation.y = Math.PI / 6;
  basePlate.receiveShadow = true;
  group.add(basePlate);

  const hexGeo = getHexCylinder(HEX_R * 0.96, 0.08);
  const pickMeshes = [];

  for (const { q, r } of hexes) {
    const { x, z } = hexToWorld(q, r);
    const alt = ((q - r) % 3 === 0);
    const mesh = new THREE.Mesh(hexGeo, alt ? MATS.boardHexAlt : MATS.boardHex);
    mesh.position.set(x, BOARD_TOP_Y - 0.04, z);
    mesh.receiveShadow = true;
    mesh.userData = { pickType: 'hex', q, r };
    group.add(mesh);
    pickMeshes.push(mesh);

    // Discret anneau gravé au centre de chaque case
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.33, 6),
      MATS.boardRim
    );
    ring.rotation.x = -Math.PI / 2;
    ring.rotation.z = Math.PI / 6;
    ring.position.set(x, BOARD_TOP_Y + 0.002, z);
    group.add(ring);
  }

  return { group, pickMeshes };
}

// Helper pour ajouter une gouttière de piste le long d'une liste de points locaux
function addTrackGroove(group, localPts, mat = MATS.tileGroove, width = 0.24) {
  if (localPts.length < 2) return;
  const curve = new THREE.CatmullRomCurve3(localPts);
  // Deux rails latéraux fins + fond de gouttière
  const tube = new THREE.Mesh(
    new THREE.TubeGeometry(curve, Math.max(8, localPts.length * 2), 0.032, 6, false),
    mat
  );
  group.add(tube);

  // Bordures de guidage gauche/droite
  const leftPts = [];
  const rightPts = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < localPts.length; i++) {
    const t = i / (localPts.length - 1);
    const tan = curve.getTangent(t).normalize();
    const side = new THREE.Vector3().crossVectors(up, tan).normalize().multiplyScalar(width * 0.5);
    const p = localPts[i];
    leftPts.push(new THREE.Vector3(p.x + side.x, p.y + 0.025, p.z + side.z));
    rightPts.push(new THREE.Vector3(p.x - side.x, p.y + 0.025, p.z - side.z));
  }
  const railGeoL = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(leftPts), 14, 0.024, 5, false);
  const railGeoR = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rightPts), 14, 0.024, 5, false);
  group.add(new THREE.Mesh(railGeoL, MATS.accentGreen));
  group.add(new THREE.Mesh(railGeoR, MATS.accentGreen));
}

function localPortVec(localDir, y = TRACK_OFFSET_Y - 0.08) {
  const a = dirAngle(localDir);
  return new THREE.Vector3(Math.cos(a) * HEX_APOTHEM * 0.94, y, Math.sin(a) * HEX_APOTHEM * 0.94);
}

function quadPts(p0, p1, p2, n = 10) {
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

function addDirectionArrow(group, y, colorMat = MATS.accentGreen) {
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.26, 4), colorMat);
  cone.rotation.z = -Math.PI / 2;
  cone.position.set(0.32, y, 0);
  group.add(cone);
}

// Construit le mesh 3D complet d'un item (bloc ou tuile)
export function buildItemMesh(item) {
  const group = new THREE.Group();
  const { x, z } = hexToWorld(item.q, item.r);
  const yBase = halfToY(item.baseHalf);
  group.position.set(x, yBase, z);
  group.rotation.y = -item.rot * (Math.PI / 3);
  group.userData = { pickType: 'item', itemId: item.id, q: item.q, r: item.r };

  const h = item.heightHalf * HALF_LEVEL_H;
  const grooveY = TRACK_OFFSET_Y - BALL_R * 0.72;

  // --- BLOCS DE HAUTEUR ---
  if (item.kind === 'block') {
    if (item.isPillar) {
      // Pilier ajouré (6 colonnes d'angle + couronne) permettant le passage sous/à travers
      const colGeo = new THREE.CylinderGeometry(0.07, 0.07, h, 8);
      for (let i = 0; i < 6; i++) {
        const a = Math.PI / 6 + i * Math.PI / 3;
        const col = new THREE.Mesh(colGeo, MATS.pillarClear);
        col.position.set(Math.cos(a) * HEX_R * 0.82, h / 2, Math.sin(a) * HEX_R * 0.82);
        col.castShadow = true;
        group.add(col);
      }
      const topRim = new THREE.Mesh(createHexRingGeometry(HEX_R * 0.94, 0.62, 0.05), MATS.pillarClear);
      topRim.position.y = h - 0.05;
      group.add(topRim);
    } else {
      const geo = item.type === 'block_full' ? RING_FULL_GEO : RING_HALF_GEO;
      const mat = item.type === 'block_full' ? MATS.blockFull : MATS.blockHalf;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    tagPickable(group, item);
    return group;
  }

  // --- TUILES ---
  const addStandardHexBase = (mat = MATS.tileWhite) => {
    const base = new THREE.Mesh(getHexCylinder(HEX_R * 0.95, HALF_LEVEL_H * 0.85), mat);
    base.position.y = HALF_LEVEL_H * 0.425;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);
    return base;
  };

  switch (item.type) {
    case 'start': {
      addStandardHexBase(MATS.accentGreen);
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 0.12, 16), MATS.tileWhite);
      pad.position.y = HALF_LEVEL_H * 0.95;
      group.add(pad);
      addTrackGroove(group, [new THREE.Vector3(0, grooveY + 0.03, 0), localPortVec(0, grooveY)], MATS.tileWhite);
      addDirectionArrow(group, HALF_LEVEL_H + 0.12, MATS.tileWhite);
      break;
    }

    case 'finish': {
      addStandardHexBase(MATS.tileWhite);
      const basin = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.07, 10, 24), MATS.accentGreen);
      basin.rotation.x = Math.PI / 2;
      basin.position.y = HALF_LEVEL_H + 0.05;
      group.add(basin);
      // Mât + fanion d'arrivée
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.72, 8), MATS.railMetal);
      pole.position.set(0, HALF_LEVEL_H + 0.36, -0.45);
      group.add(pole);
      const flag = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.03), MATS.accentGreen);
      flag.position.set(0.18, HALF_LEVEL_H + 0.6, -0.45);
      group.add(flag);
      break;
    }

    case 'straight': {
      addStandardHexBase();
      addTrackGroove(group, [localPortVec(3, grooveY), localPortVec(0, grooveY)]);
      break;
    }

    case 'curve_60': {
      addStandardHexBase();
      const c = new THREE.Vector3(0, grooveY, 0);
      addTrackGroove(group, quadPts(localPortVec(3, grooveY), c, localPortVec(1, grooveY)));
      break;
    }

    case 'curve_120': {
      addStandardHexBase();
      const p3 = localPortVec(3, grooveY);
      const p2 = localPortVec(2, grooveY);
      const mid = new THREE.Vector3().addVectors(p3, p2).multiplyScalar(0.5);
      const ctrl = new THREE.Vector3().lerpVectors(new THREE.Vector3(0, grooveY, 0), mid, 0.35);
      addTrackGroove(group, quadPts(p3, ctrl, p2), MATS.magnetRed);
      // Petit repère visuel d'angle serré
      const warn = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 12), MATS.bridgeAmber);
      warn.position.set(0.35, HALF_LEVEL_H, -0.2);
      group.add(warn);
      break;
    }

    case 'curve_double': {
      addStandardHexBase();
      const c = new THREE.Vector3(0, grooveY, 0);
      const p0 = localPortVec(0, grooveY), p2 = localPortVec(2, grooveY);
      const p3 = localPortVec(3, grooveY), p5 = localPortVec(5, grooveY);
      const m1 = new THREE.Vector3().addVectors(p0, p2).multiplyScalar(0.5);
      const m2 = new THREE.Vector3().addVectors(p3, p5).multiplyScalar(0.5);
      addTrackGroove(group, quadPts(p0, new THREE.Vector3().lerpVectors(c, m1, 0.42), p2));
      addTrackGroove(group, quadPts(p3, new THREE.Vector3().lerpVectors(c, m2, 0.42), p5));
      break;
    }

    case 'cross': {
      addStandardHexBase();
      addTrackGroove(group, [localPortVec(0, grooveY), localPortVec(3, grooveY)]);
      addTrackGroove(group, [localPortVec(1, grooveY), localPortVec(4, grooveY)]);
      addTrackGroove(group, [localPortVec(2, grooveY), localPortVec(5, grooveY)]);
      break;
    }

    case 'merge': {
      addStandardHexBase();
      const c = new THREE.Vector3(0, grooveY, 0);
      addTrackGroove(group, [localPortVec(3, grooveY), localPortVec(0, grooveY)]);
      addTrackGroove(group, quadPts(localPortVec(2, grooveY), c, localPortVec(0, grooveY)));
      addTrackGroove(group, quadPts(localPortVec(4, grooveY), c, localPortVec(0, grooveY)));
      addDirectionArrow(group, HALF_LEVEL_H + 0.08);
      break;
    }

    case 'switch': {
      addStandardHexBase();
      const c = new THREE.Vector3(0, grooveY, 0);
      addTrackGroove(group, quadPts(localPortVec(3, grooveY), c, localPortVec(1, grooveY)));
      addTrackGroove(group, quadPts(localPortVec(3, grooveY), c, localPortVec(5, grooveY)));
      // Palette mobile animée
      const paddlePivot = new THREE.Group();
      paddlePivot.position.set(0.18, HALF_LEVEL_H + 0.05, 0);
      const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.06), MATS.accentGreenDark);
      paddle.position.set(-0.2, 0, 0);
      paddlePivot.add(paddle);
      paddlePivot.rotation.y = 0.45;
      group.add(paddlePivot);
      group.userData.animParts = { paddlePivot };
      break;
    }

    case 'freefall': {
      const ring = new THREE.Mesh(RING_TILE_HOLE_GEO, MATS.tileWhite);
      ring.castShadow = true;
      ring.receiveShadow = true;
      group.add(ring);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.04, 8, 20), MATS.accentGreen);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = HALF_LEVEL_H;
      group.add(rim);
      addTrackGroove(group, [localPortVec(3, grooveY), new THREE.Vector3(-0.34, grooveY, 0)]);
      addTrackGroove(group, [localPortVec(0, grooveY), new THREE.Vector3(0.34, grooveY, 0)]);
      break;
    }

    case 'vortex': {
      const ring = new THREE.Mesh(RING_TILE_HOLE_GEO, MATS.tileWhite);
      ring.castShadow = true;
      group.add(ring);
      // Entonnoir translucide
      const funnel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.84, 0.26, 0.28, 24, 1, true),
        MATS.clearGlass
      );
      funnel.position.y = HALF_LEVEL_H + 0.08;
      group.add(funnel);
      const topLip = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.035, 8, 24), MATS.accentGreen);
      topLip.rotation.x = Math.PI / 2;
      topLip.position.y = HALF_LEVEL_H + 0.22;
      group.add(topLip);
      break;
    }

    case 'splash': {
      addStandardHexBase(MATS.accentGreen);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.14, 16), MATS.tileWhite);
      hub.position.y = HALF_LEVEL_H;
      group.add(hub);
      for (const d of [0, 2, 4]) {
        addTrackGroove(group, [new THREE.Vector3(0, grooveY, 0), localPortVec(d, grooveY)], MATS.tileWhite);
      }
      group.userData.animParts = { hub };
      break;
    }

    case 'cannon': {
      addStandardHexBase();
      addTrackGroove(group, [localPortVec(3, grooveY), localPortVec(0, grooveY)]);
      // Aimant rouge & argent central
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.44), MATS.accentGreen);
      housing.position.set(-0.08, HALF_LEVEL_H + 0.1, 0);
      group.add(housing);
      const magnet = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.24, 14), MATS.magnetRed);
      magnet.rotation.z = Math.PI / 2;
      magnet.position.set(-0.08, HALF_LEVEL_H + 0.14, 0);
      group.add(magnet);
      // Anneau flash à l'impact
      const flash = new THREE.Mesh(
        new THREE.TorusGeometry(0.28, 0.04, 8, 20),
        new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0 })
      );
      flash.rotation.y = Math.PI / 2;
      flash.position.set(0.1, HALF_LEVEL_H + 0.14, 0);
      group.add(flash);
      addDirectionArrow(group, HALF_LEVEL_H + 0.26, MATS.magnetRed);
      group.userData.animParts = { flash };
      break;
    }

    case 'trampoline': {
      addStandardHexBase();
      // Cadre incliné du trampoline
      const frameGroup = new THREE.Group();
      frameGroup.position.set(0, HALF_LEVEL_H + 0.08, 0);
      frameGroup.rotation.z = -0.18; // Légèrement incliné vers l'avant (+X)
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.05, 8, 20), MATS.accentGreenDark);
      rim.rotation.x = Math.PI / 2;
      frameGroup.add(rim);
      const net = new THREE.Mesh(new THREE.CircleGeometry(0.5, 20), MATS.trampolineNet);
      net.rotation.x = -Math.PI / 2;
      frameGroup.add(net);
      group.add(frameGroup);
      addDirectionArrow(group, HALF_LEVEL_H + 0.2, MATS.accentGreen);
      group.userData.animParts = { net, frameGroup };
      break;
    }

    case 'spiral': {
      const hTotal = item.heightHalf * HALF_LEVEL_H;
      // Socle bas
      const botBase = new THREE.Mesh(getHexCylinder(HEX_R * 0.94, HALF_LEVEL_H * 0.8), MATS.tileWhite);
      botBase.position.y = HALF_LEVEL_H * 0.4;
      group.add(botBase);
      // Colonne centrale
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, hTotal, 14), MATS.accentGreen);
      core.position.y = hTotal * 0.5;
      core.castShadow = true;
      group.add(core);
      // Couronne haute
      const topCap = new THREE.Mesh(createHexRingGeometry(HEX_R * 0.94, 0.52, 0.08), MATS.clearGlass);
      topCap.position.y = hTotal - 0.12;
      group.add(topCap);

      // Piste hélicoïdale 3D
      const yTop = HALF_LEVEL_H * 4 + grooveY;
      const yBot = grooveY;
      const pts = [new THREE.Vector3(-HEX_APOTHEM * 0.94, yTop, 0)];
      const rH = 0.56;
      for (let i = 0; i <= 48; i++) {
        const t = i / 48;
        const a = Math.PI + t * Math.PI * 3;
        pts.push(new THREE.Vector3(Math.cos(a) * rH, yTop + (yBot - yTop) * t, Math.sin(a) * rH));
      }
      pts.push(new THREE.Vector3(HEX_APOTHEM * 0.94, yBot, 0));
      addTrackGroove(group, pts, MATS.railSilver, 0.22);
      break;
    }

    case 'transfer': {
      addStandardHexBase();
      // Châssis latéral + 3 bras basculants animés (set Obstacle)
      const railL = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.18, 0.08), MATS.tileGroove);
      railL.position.set(0, HALF_LEVEL_H + 0.06, 0.28);
      const railR = railL.clone();
      railR.position.z = -0.28;
      group.add(railL, railR);

      const arms = [];
      const armXs = [-0.46, 0.0, 0.46];
      for (let i = 0; i < 3; i++) {
        const pivot = new THREE.Group();
        pivot.position.set(armXs[i], HALF_LEVEL_H + 0.08, 0);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.36), MATS.accentGreen);
        bar.position.y = 0.14;
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.08, 12), MATS.accentGreenDark);
        cup.position.set(-0.08, 0.32, 0);
        pivot.add(bar, cup);
        pivot.rotation.z = 0.42; // Prêt à accueillir la bille venant de -X
        group.add(pivot);
        arms.push(pivot);
      }
      addDirectionArrow(group, HALF_LEVEL_H + 0.04, MATS.accentGreenDark);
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

    // Deux tiges métalliques parallèles + traverses (fidèle aux rails GraviTrax)
    const barGeo = new THREE.BoxGeometry(0.045, 0.06, len);
    const leftBar = new THREE.Mesh(barGeo, MATS.railSilver);
    leftBar.position.set(-0.11, -BALL_R * 0.55, 0);
    leftBar.castShadow = true;
    const rightBar = leftBar.clone();
    rightBar.position.x = 0.11;
    railGroup.add(leftBar, rightBar);

    const floorGeo = new THREE.BoxGeometry(0.24, 0.025, len);
    const floor = new THREE.Mesh(floorGeo, MATS.railMetal);
    floor.position.set(0, -BALL_R * 0.9, 0);
    railGroup.add(floor);

    // Embouts verts d'accroche
    const clipGeo = new THREE.BoxGeometry(0.32, 0.08, 0.09);
    const c1 = new THREE.Mesh(clipGeo, MATS.accentGreen);
    c1.position.set(0, -BALL_R * 0.65, -len * 0.5 + 0.04);
    const c2 = c1.clone();
    c2.position.z = len * 0.5 - 0.04;
    railGroup.add(c1, c2);

    group.add(railGroup);
  } else if (conn.type === 'bridge') {
    // Pont articulé (Obstacle) : lamelles qui se déploient dynamiquement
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
        new THREE.BoxGeometry(0.30, 0.04, slatLen * 0.86),
        i % 2 === 0 ? MATS.bridgeAmber : MATS.accentGreen
      );
      slat.castShadow = true;
      pivot.add(slat);
      // Au repos, les lamelles pendent légèrement en courbe souple
      const sag = Math.sin(((i + 0.5) / slatCount) * Math.PI);
      pivot.userData.restY = -BALL_R * 0.8 - sag * 0.22;
      pivot.userData.flatY = -BALL_R * 0.8;
      pivot.userData.t = (i + 0.5) / slatCount;
      pivot.position.y = pivot.userData.restY;
      pivot.rotation.x = sag * 0.35;
      bridgeGroup.add(pivot);
      slats.push(pivot);
    }

    // Deux câbles latéraux fins
    const sideWireGeo = new THREE.CylinderGeometry(0.015, 0.015, len, 6);
    sideWireGeo.rotateX(Math.PI / 2);
    const wL = new THREE.Mesh(sideWireGeo, MATS.railMetal);
    wL.position.set(-0.17, 0.02, 0);
    const wR = wL.clone();
    wR.position.x = 0.17;
    bridgeGroup.add(wL, wR);

    group.add(bridgeGroup);
    group.userData.animParts = { slats };
  } else if (conn.type === 'zipline') {
    // Tyrolienne (Obstacle) : 2 portiques + câble tendu + nacelle mobile
    const towerH = 1.05;
    const cA = hexToWorld(tA.q, tA.r);
    const cB = hexToWorld(tB.q, tB.r);
    const topA = new THREE.Vector3(cA.x, trackY(hA) + towerH, cA.z);
    const topB = new THREE.Vector3(cB.x, trackY(hB) + towerH, cB.z);

    const buildGantry = (cx, yBottom, cz, colorMat) => {
      const g = new THREE.Group();
      g.position.set(cx, yBottom, cz);
      g.rotation.y = -conn.fromPort * (Math.PI / 3);
      const postGeo = new THREE.BoxGeometry(0.08, towerH + 0.12, 0.08);
      const pL = new THREE.Mesh(postGeo, colorMat);
      pL.position.set(0, (towerH + 0.12) * 0.5, 0.42);
      const pR = pL.clone();
      pR.position.z = -0.42;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.94), MATS.tileWhite);
      bar.position.set(0, towerH + 0.08, 0);
      g.add(pL, pR, bar);
      return g;
    };

    group.add(buildGantry(cA.x, trackY(hA) - 0.1, cA.z, MATS.accentGreen));
    group.add(buildGantry(cB.x, trackY(hB) - 0.1, cB.z, MATS.ziplineCyan));

    // Câble tendu
    const cableVec = new THREE.Vector3().subVectors(topB, topA);
    const cableLen = cableVec.length();
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, cableLen, 8), MATS.cable);
    cable.position.copy(topA).add(topB).multiplyScalar(0.5);
    cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), cableVec.clone().normalize());
    group.add(cable);

    // Nacelle suspendue mobile
    const carriage = new THREE.Group();
    const pulley = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.18), MATS.ziplineCyan);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, towerH - 0.12, 6), MATS.railSilver);
    stem.position.y = -(towerH - 0.12) * 0.5;
    const cradle = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.035, 8, 16), MATS.accentGreen);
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

// Bille métallique brillante
export function buildMarbleMesh(colorHex) {
  const geo = new THREE.SphereGeometry(BALL_R, 20, 16);
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.16,
    metalness: 0.85
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;

  // Bande subtile pour rendre la rotation de la bille visible !
  const stripe = new THREE.Mesh(
    new THREE.TorusGeometry(BALL_R * 0.98, 0.012, 6, 18),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 })
  );
  mesh.add(stripe);
  return mesh;
}
