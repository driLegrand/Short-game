import * as THREE from 'three';
import {
  HEX_R, HEX_APOTHEM, HALF_LEVEL_H, BOARD_TOP_Y, TILE_DECK_Y, BALL_R, PIECE_BY_ID
} from './config.js';
import {
  hexToWorld, halfToY, trackY, dirAngle, localToWorldDir, getPortWorldPos, sampleSpiralLocalPoints
} from './hex.js';
import {
  VORTEX_R_HOLE, VORTEX_R_ENTRY, VORTEX_R_RIM, vortexSurfaceYOffset
} from './meshes.js';

const UP = new THREE.Vector3(0, 1, 0);

// Transformation locale d'une tuile -> monde (identique à group.rotation.y = -rot * π/3)
function makeLocalToWorld(cx, yBase, cz, rot) {
  const rotRad = -rot * (Math.PI / 3);
  const cosR = Math.cos(rotRad);
  const sinR = Math.sin(rotRad);
  return (lx, ly, lz) => new THREE.Vector3(
    cx + lx * cosR + lz * sinR,
    yBase + ly,
    cz - lx * sinR + lz * cosR
  );
}

function sampleQuadBezierLocal(p0, p1, p2, n = 16) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const mt = 1 - t;
    pts.push(new THREE.Vector3(
      mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x,
      mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y,
      mt * mt * p0.z + 2 * mt * t * p1.z + t * t * p2.z
    ));
  }
  return pts;
}

function sampleLineLocal(a, b, n = 8) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    pts.push(new THREE.Vector3().lerpVectors(a, b, i / n));
  }
  return pts;
}

// Coupe une polyligne pour s'arrêter `trim` unités avant le début ou la fin
function trimPolyline(pts, trimStart = 0, trimEnd = 0) {
  if (trimStart <= 0 && trimEnd <= 0) return pts;
  const cum = [0];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    total += pts[i].distanceTo(pts[i - 1]);
    cum.push(total);
  }
  const s0 = Math.min(total * 0.45, Math.max(0, trimStart));
  const s1 = Math.max(s0 + 0.05, total - Math.max(0, trimEnd));
  const sample = (s) => {
    for (let i = 0; i < pts.length - 1; i++) {
      if (cum[i + 1] >= s || i === pts.length - 2) {
        const span = Math.max(1e-6, cum[i + 1] - cum[i]);
        const t = Math.max(0, Math.min(1, (s - cum[i]) / span));
        return new THREE.Vector3().lerpVectors(pts[i], pts[i + 1], t);
      }
    }
    return pts[pts.length - 1].clone();
  };
  const out = [sample(s0)];
  for (let i = 1; i < pts.length - 1; i++) {
    if (cum[i] > s0 + 0.01 && cum[i] < s1 - 0.01) out.push(pts[i].clone());
  }
  out.push(sample(s1));
  return out;
}

// Constructeur de maillage triangulaire 3D unifié (normales orientées vers l'extérieur / le haut)
export class TriMeshBuilder {
  constructor() {
    this.vertices = [];
    this.indices = [];
  }

  addVertex(x, y, z) {
    const idx = this.vertices.length / 3;
    this.vertices.push(x, y, z);
    return idx;
  }

  addVec(v) {
    return this.addVertex(v.x, v.y, v.z);
  }

  // Normale de (a,b,c,d) = (b - a) × (c - a)
  addQuad(a, b, c, d) {
    this.indices.push(a, b, c, a, c, d);
  }

  addTri(a, b, c) {
    this.indices.push(a, b, c);
  }

  // Extrude un profil concave de gouttière en U/V le long de worldPts (normales orientées UP & INWARD)
  addSweptGroove(worldPts, opts = {}) {
    if (worldPts.length < 2) return;
    if (worldPts[0].distanceTo(worldPts[worldPts.length - 1]) < 1e-4 && worldPts.every(p => p.distanceTo(worldPts[0]) < 1e-4)) return;
    const leftWallH = opts.leftWallH ?? opts.wallH ?? 0.115;
    const rightWallH = opts.rightWallH ?? opts.wallH ?? 0.115;
    const halfFlat = opts.halfFlat ?? 0.028;
    const halfMid = opts.halfMid ?? 0.070;
    const halfRim = opts.halfRim ?? 0.135;
    const halfOuter = opts.halfOuter ?? 0.168;
    const openLeft = opts.openLeft ?? false;
    const openRight = opts.openRight ?? false;

    const profile = [];
    if (!openLeft) {
      profile.push([-halfOuter, leftWallH]);
      profile.push([-halfRim, Math.min(leftWallH, 0.048)]);
      profile.push([-halfMid, Math.min(leftWallH, 0.010)]);
    } else {
      profile.push([-halfMid, 0.000]);
    }
    profile.push([-halfFlat, 0.000]);
    profile.push([halfFlat, 0.000]);
    if (!openRight) {
      profile.push([halfMid, Math.min(rightWallH, 0.010)]);
      profile.push([halfRim, Math.min(rightWallH, 0.048)]);
      profile.push([halfOuter, rightWallH]);
    } else {
      profile.push([halfMid, 0.000]);
    }

    const pLen = profile.length;
    const rows = [];
    const n = worldPts.length;
    const tan = new THREE.Vector3();
    const right = new THREE.Vector3();

    for (let i = 0; i < n; i++) {
      const pPrev = worldPts[Math.max(0, i - 1)];
      const pNext = worldPts[Math.min(n - 1, i + 1)];
      tan.subVectors(pNext, pPrev);
      // Projection horizontale : le fond de rainure reste toujours de niveau transversalement
      tan.y = 0;
      if (tan.lengthSq() < 1e-10) {
        // Repli si segment purement vertical
        tan.set(1, 0, 0);
      } else {
        tan.normalize();
      }
      // right = tan × UP (à droite quand on avance le long de tan)
      right.crossVectors(tan, UP).normalize();

      const pt = worldPts[i];
      const row = [];
      for (let j = 0; j < pLen; j++) {
        const [u, v] = profile[j];
        row.push(this.addVertex(
          pt.x + right.x * u,
          pt.y + v,
          pt.z + right.z * u
        ));
      }
      rows.push(row);
    }

    for (let i = 0; i < n - 1; i++) {
      for (let j = 0; j < pLen - 1; j++) {
        // (P(i,j+1)-P(i,j)) × (P(i+1,j)-P(i,j)) = right × tan = +UP
        this.addQuad(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]);
      }
    }
  }

  // Ajoute une boîte orientée autour de Y (6 faces orientées vers l'extérieur)
  addBox(cx, cy, cz, hx, hy, hz, rotY = 0) {
    const c = Math.cos(rotY);
    const s = Math.sin(rotY);
    const pt = (lx, ly, lz) => this.addVertex(
      cx + lx * c + lz * s,
      cy + ly,
      cz - lx * s + lz * c
    );
    const p000 = pt(-hx, -hy, -hz);
    const p100 = pt( hx, -hy, -hz);
    const p110 = pt( hx,  hy, -hz);
    const p010 = pt(-hx,  hy, -hz);
    const p001 = pt(-hx, -hy,  hz);
    const p101 = pt( hx, -hy,  hz);
    const p111 = pt( hx,  hy,  hz);
    const p011 = pt(-hx,  hy,  hz);
    // +Y top, -Y bottom, +Z front, -Z back, +X right, -X left
    this.addQuad(p011, p111, p110, p010);
    this.addQuad(p000, p100, p101, p001);
    this.addQuad(p001, p101, p111, p011);
    this.addQuad(p100, p000, p010, p110);
    this.addQuad(p101, p100, p110, p111);
    this.addQuad(p000, p001, p011, p010);
  }

  // Prisme hexagonal plein (sommets alignés sur la grille pointy-top : angle = π/6 + i*π/3)
  addHexPrism(cx, yBot, yTop, cz, outerR) {
    const topCenter = this.addVertex(cx, yTop, cz);
    const botCenter = this.addVertex(cx, yBot, cz);
    const top = [];
    const bot = [];
    for (let i = 0; i < 6; i++) {
      const th = i * (Math.PI / 3);
      const vx = cx + Math.sin(th) * outerR;
      const vz = cz + Math.cos(th) * outerR;
      top.push(this.addVertex(vx, yTop, vz));
      bot.push(this.addVertex(vx, yBot, vz));
    }
    for (let i = 0; i < 6; i++) {
      const n = (i + 1) % 6;
      // Top (+Y): (sin(a), cos(a)) -> dTheta = (cos, -sin), radial = (sin, cos) -> rad × dTheta = -Y, donc dTheta × rad = +Y
      this.addTri(topCenter, top[i], top[n]);
      // Bottom (-Y)
      this.addTri(botCenter, bot[n], bot[i]);
      // Side (outward): (bot[n]-bot[i]) × (top[i]-bot[i]) = dTheta × UP = outward
      this.addQuad(bot[i], bot[n], top[n], top[i]);
    }
  }

  // Anneau hexagonal avec trou circulaire ouvert réel (top, bottom, paroi interne cylindrique, paroi externe hex)
  addHexRingWithHole(cx, yBot, yTop, cz, outerR, innerR, segs = 24) {
    const topIn = [], topOut = [], botIn = [], botOut = [];
    for (let i = 0; i < segs; i++) {
      const th = (i / segs) * Math.PI * 2;
      const sector = Math.floor(((th + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 3));
      const a0 = sector * (Math.PI / 3);
      const a1 = (sector + 1) * (Math.PI / 3);
      const x0 = Math.sin(a0) * outerR, z0 = Math.cos(a0) * outerR;
      const x1 = Math.sin(a1) * outerR, z1 = Math.cos(a1) * outerR;
      const frac = (((th % (Math.PI / 3)) + Math.PI / 3) % (Math.PI / 3)) / (Math.PI / 3);
      const ox = cx + x0 + (x1 - x0) * frac;
      const oz = cz + z0 + (z1 - z0) * frac;
      const ix = cx + Math.sin(th) * innerR;
      const iz = cz + Math.cos(th) * innerR;

      topIn.push(this.addVertex(ix, yTop, iz));
      topOut.push(this.addVertex(ox, yTop, oz));
      botIn.push(this.addVertex(ix, yBot, iz));
      botOut.push(this.addVertex(ox, yBot, oz));
    }
    for (let i = 0; i < segs; i++) {
      const n = (i + 1) % segs;
      // Top (+Y): radial × dTheta = +k × +i = +j
      this.addQuad(topIn[i], topOut[i], topOut[n], topIn[n]);
      // Bottom (-Y): dTheta × radial = +i × +k = -j
      this.addQuad(botIn[i], botIn[n], botOut[n], botOut[i]);
      // Inner wall (pointe vers le centre du trou): UP × dTheta = +j × +i = -k
      this.addQuad(botIn[i], topIn[i], topIn[n], botIn[n]);
      // Outer wall (pointe vers l'extérieur): dTheta × UP = +i × +j = +k
      this.addQuad(botOut[i], botOut[n], topOut[n], topOut[i]);
    }
  }

  // Cylindre creux vertical (manchon de col du Vortex ou pilier central)
  addCylinderShell(cx, yBot, yTop, cz, radius, segs = 28, inward = true) {
    const bot = [], top = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const vx = cx + Math.cos(a) * radius;
      const vz = cz + Math.sin(a) * radius;
      bot.push(this.addVertex(vx, yBot, vz));
      top.push(this.addVertex(vx, yTop, vz));
    }
    for (let i = 0; i < segs; i++) {
      const n = (i + 1) % segs;
      // (cos,sin): dA = +k, UP = +j -> dA × UP = -i (inward), UP × dA = +i (outward)
      if (inward) this.addQuad(bot[i], bot[n], top[n], top[i]);
      else this.addQuad(bot[i], top[i], top[n], bot[n]);
    }
  }

  // Cylindre plein fermé (noyau central de Spirale)
  addSolidCylinder(cx, yBot, yTop, cz, radius, segs = 16) {
    this.addCylinderShell(cx, yBot, yTop, cz, radius, segs, false);
    const tc = this.addVertex(cx, yTop, cz);
    const bc = this.addVertex(cx, yBot, cz);
    const t = [], b = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const vx = cx + Math.cos(a) * radius;
      const vz = cz + Math.sin(a) * radius;
      t.push(this.addVertex(vx, yTop, vz));
      b.push(this.addVertex(vx, yBot, vz));
    }
    for (let i = 0; i < segs; i++) {
      const n = (i + 1) % segs;
      this.addTri(tc, t[n], t[i]);
      this.addTri(bc, b[i], b[n]);
    }
  }

  // Murets de bordure extérieure sur les faces fermées d'une tuile
  addOuterRimWalls(cx, yBase, cz, rot, openLocalPorts = []) {
    const openSet = new Set(openLocalPorts);
    const rimH = HALF_LEVEL_H - TILE_DECK_Y;
    const rimY = yBase + TILE_DECK_Y + rimH * 0.5;
    for (let d = 0; d < 6; d++) {
      if (openSet.has(d)) continue;
      const wd = localToWorldDir(d, rot);
      const a = dirAngle(wd);
      this.addBox(
        cx + Math.cos(a) * (HEX_APOTHEM - 0.07),
        rimY,
        cz + Math.sin(a) * (HEX_APOTHEM - 0.07),
        0.045,
        rimH * 0.52,
        0.34,
        -a
      );
    }
  }

  // Ajoute une paroi mince suivant une polyligne 3D (déflecteurs Vortex / Merge)
  addRibbonWall(worldPts, height = 0.085, baseOffset = 0.0) {
    const n = worldPts.length;
    if (n < 2) return;
    const bot = [], top = [];
    for (let i = 0; i < n; i++) {
      const p = worldPts[i];
      bot.push(this.addVertex(p.x, p.y + baseOffset, p.z));
      top.push(this.addVertex(p.x, p.y + baseOffset + height, p.z));
    }
    for (let i = 0; i < n - 1; i++) {
      this.addQuad(bot[i], bot[i + 1], top[i + 1], top[i]);
    }
  }

  // Ajoute une paroi épaisse fermée (boîtes orientées) le long d'une polyligne 3D (aucun passage arrière !)
  addThickWall(worldPts, height = 0.16, halfThick = 0.024) {
    for (let i = 0; i < worldPts.length - 1; i++) {
      const a = worldPts[i];
      const b = worldPts[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const segLen = Math.hypot(dx, dz);
      if (segLen < 1e-4) continue;
      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5 + height * 0.5;
      const mz = (a.z + b.z) * 0.5;
      const rotY = -Math.atan2(dz, dx);
      this.addBox(mx, my, mz, segLen * 0.5 + halfThick * 0.5, height * 0.5, halfThick, rotY);
    }
  }

  toTypedArrays() {
    return {
      vertices: new Float32Array(this.vertices),
      indices: new Uint32Array(this.indices)
    };
  }
}

// Construit toute la spécification physique d'un World (trimesh statique + pièces dynamiques)
export function buildWorldPhysicsSpec(world) {
  const staticMesh = new TriMeshBuilder();
  const starts = [];
  const finishes = [];
  const switches = [];
  const transfers = [];
  const bridges = [];
  const ziplines = [];
  const trampolines = [];
  const cannons = [];
  const splashes = [];
  const vortices = [];

  // Repère les ports raccourcis sur les rails très courts (dist = 1 avec dénivelé) pour éviter tout plafond
  const trimmedPorts = new Map();
  for (const conn of world.connectors.values()) {
    if (conn.type !== 'rail') continue;
    const tA = world.items.get(conn.fromTileId);
    const tB = world.items.get(conn.toTileId);
    if (!tA || !tB) continue;
    const hA = world.getPortBaseHalf(tA, conn.fromPort);
    const hB = world.getPortBaseHalf(tB, conn.toPort);
    if (conn.dist === 1 && hA !== hB) {
      trimmedPorts.set(`${tA.id}:${conn.fromPort}`, 0.18);
      trimmedPorts.set(`${tB.id}:${conn.toPort}`, 0.18);
    }
  }

  const getTrim = (tileId, worldPort) => trimmedPorts.get(`${tileId}:${worldPort}`) ?? 0;

  // 1. Emprise horizontale dynamique du sol infini (géré par un grand collider plat dans physics.js)
  let hasItems = false;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;

  // 2. Tous les items (blocs, plateaux transparents, tuiles statiques et mécanismes dynamiques)
  for (const item of world.items.values()) {
    const { x: cx, z: cz } = hexToWorld(item.q, item.r);
    hasItems = true;
    if (cx < minX) minX = cx;
    if (cx > maxX) maxX = cx;
    if (cz < minZ) minZ = cz;
    if (cz > maxZ) maxZ = cz;
    const yBase = halfToY(item.baseHalf);
    const h = item.heightHalf * HALF_LEVEL_H;
    const toWorld = makeLocalToWorld(cx, yBase, cz, item.rot);
    const yFloor = TILE_DECK_Y;

    const localPortFloor = (localDir, inset = 0) => {
      const a = dirAngle(localDir);
      const dist = HEX_APOTHEM - inset;
      return new THREE.Vector3(Math.cos(a) * dist, yFloor, Math.sin(a) * dist);
    };
    const worldPortFloor = (localDir, inset = 0) => {
      const wd = localToWorldDir(localDir, item.rot);
      const p = getPortWorldPos(item.q, item.r, world.getPortBaseHalf(item, wd), wd, inset);
      p.y -= BALL_R;
      return p;
    };

    if (item.kind === 'block') {
      if (item.isPillar) {
        // Pilier ajouré : anneaux creux + 6 fines colonnettes aux coins
        const seamH = 0.036;
        staticMesh.addHexRingWithHole(cx, yBase, yBase + seamH, cz, HEX_R * 0.94, 0.72, 18);
        staticMesh.addHexRingWithHole(cx, yBase + h - seamH, yBase + h, cz, HEX_R * 0.94, 0.72, 18);
        for (let i = 0; i < 6; i++) {
          const th = i * (Math.PI / 3);
          staticMesh.addSolidCylinder(
            cx + Math.sin(th) * HEX_R * 0.84,
            yBase + seamH,
            yBase + h - seamH,
            cz + Math.cos(th) * HEX_R * 0.84,
            0.068,
            8
          );
        }
      } else {
        // Bloc plein : empêche réellement les billes de Vortex / Chute libre de traverser !
        staticMesh.addHexPrism(cx, yBase, yBase + h, cz, HEX_R * 0.945);
      }
      continue;
    }

    if (item.kind === 'platform') {
      // Dalle transparente avec VRAI trou central r = 0.35 (les billes tombent au travers !)
      const deckTop = yBase + h;
      const deckBot = deckTop - 0.075;
      staticMesh.addHexRingWithHole(cx, deckBot, deckTop, cz, HEX_R * 0.97, 0.35, 24);
      continue;
    }

    switch (item.type) {
      case 'start': {
        staticMesh.addHexPrism(cx, yBase, yBase + yFloor - 0.002, cz, HEX_R * 0.95);
        staticMesh.addOuterRimWalls(cx, yBase, cz, item.rot, [0, 2, 4]);
        for (const ld of [0, 2, 4]) {
          const wd = localToWorldDir(ld, item.rot);
          const a = dirAngle(ld);
          const p0 = toWorld(Math.cos(a) * 0.24, yFloor + 0.032, Math.sin(a) * 0.24);
          const p1 = worldPortFloor(ld, getTrim(item.id, wd));
          staticMesh.addSweptGroove(sampleLineLocal(p0, p1, 8), { wallH: 0.11 });
        }
        // Détermine les baies connectées (identique à la logique d'origine)
        const allBays = [0, 2, 4];
        const connectedBays = allBays.filter(ld => {
          const wd = localToWorldDir(ld, item.rot);
          return !!(world.findConnectorAt(item.id, wd) || world.findAdjacentTileAt(item, wd));
        });
        const requested = item.meta?.ballCount;
        let baysToLoad;
        if (!requested || requested === 'auto') {
          baysToLoad = connectedBays.length > 0 ? connectedBays : allBays;
        } else {
          const pool = connectedBays.length >= requested ? connectedBays : allBays;
          baysToLoad = pool.slice(0, Math.min(3, requested));
        }
        starts.push({
          tile: item,
          cx, yBase, cz,
          rotRad: -item.rot * (Math.PI / 3),
          baysToLoad
        });
        break;
      }

      case 'finish': {
        // Arène concave douce qui ralentit et rassemble les billes arrivées
        const segs = 24;
        const rimR = 0.72;
        const dip = 0.030;
        const center = staticMesh.addVertex(cx, yBase + yFloor - dip, cz);
        const midRing = [];
        const outRing = [];
        for (let i = 0; i < segs; i++) {
          const a = (i / segs) * Math.PI * 2;
          const ca = Math.cos(a), sa = Math.sin(a);
          midRing.push(staticMesh.addVertex(cx + ca * 0.42, yBase + yFloor - dip * 0.45, cz + sa * 0.42));
          outRing.push(staticMesh.addVertex(cx + ca * rimR, yBase + yFloor, cz + sa * rimR));
        }
        for (let i = 0; i < segs; i++) {
          const n = (i + 1) % segs;
          staticMesh.addTri(center, midRing[n], midRing[i]);
          staticMesh.addQuad(midRing[i], midRing[n], outRing[n], outRing[i]);
        }
        // Petites rampes plates d'accès aux 6 ports pour capter les rails sans marche
        for (let d = 0; d < 6; d++) {
          const wd = localToWorldDir(d, item.rot);
          const a = dirAngle(wd);
          const pIn = worldPortFloor(d, getTrim(item.id, wd));
          const pDish = new THREE.Vector3(cx + Math.cos(a) * 0.52, yBase + yFloor - dip * 0.25, cz + Math.sin(a) * 0.52);
          staticMesh.addSweptGroove(sampleLineLocal(pIn, pDish, 4), { wallH: 0.095 });
        }
        // 6 piliers d'angle pour retenir les billes qui arrivent vite
        for (let i = 0; i < 6; i++) {
          const th = i * (Math.PI / 3);
          staticMesh.addSolidCylinder(
            cx + Math.sin(th) * HEX_R * 0.84,
            yBase + yFloor,
            yBase + yFloor + 0.22,
            cz + Math.cos(th) * HEX_R * 0.84,
            0.09,
            8
          );
        }
        finishes.push({ tile: item, cx, yBase, cz, floorY: yBase + yFloor });
        break;
      }

      case 'straight':
      case 'curve_60':
      case 'curve_120': {
        const def = PIECE_BY_ID[item.type];
        const openPorts = item.type === 'straight' ? [0, 3] : (item.type === 'curve_60' ? [1, 3] : [2, 3]);
        staticMesh.addOuterRimWalls(cx, yBase, cz, item.rot, openPorts);

        // Détecte une tuile réceptrice (1 seule sortie reliée sous un Vortex / Chute libre) -> rampe inclinée réelle !
        const hasDropAbove = world.getTilesInColumn(item.q, item.r).some(
          other => other.baseHalf > item.baseHalf && (other.type === 'freefall' || other.type === 'vortex')
        );
        let catcherExitLocal = null;
        if (hasDropAbove) {
          const connected = def.ports.filter(lp => {
            const wd = localToWorldDir(lp, item.rot);
            return !!(world.findConnectorAt(item.id, wd) || world.findAdjacentTileAt(item, wd));
          });
          if (connected.length === 1) catcherExitLocal = connected[0];
        }

        let pts;
        let opts = { wallH: item.type === 'curve_60' ? 0.125 : 0.115 };
        if (item.type === 'straight') {
          const pA = catcherExitLocal === 0 ? localPortFloor(3) : localPortFloor(0);
          const pB = catcherExitLocal === 0 ? localPortFloor(0) : localPortFloor(3);
          pts = sampleLineLocal(pA, pB, 10).map(p => toWorld(p.x, p.y, p.z));
          const trimStart = catcherExitLocal !== null ? 0 : getTrim(item.id, localToWorldDir(catcherExitLocal === 0 ? 3 : 0, item.rot));
          const trimEnd = getTrim(item.id, localToWorldDir(catcherExitLocal === 0 ? 0 : 3, item.rot));
          pts = trimPolyline(pts, trimStart, trimEnd);
        } else if (item.type === 'curve_60') {
          const startL = catcherExitLocal === 1 ? 3 : (catcherExitLocal === 3 ? 1 : 3);
          const endL = startL === 3 ? 1 : 3;
          pts = sampleQuadBezierLocal(
            localPortFloor(startL),
            new THREE.Vector3(0, yFloor, 0),
            localPortFloor(endL),
            18
          ).map(p => toWorld(p.x, p.y, p.z));
          const trimStart = catcherExitLocal !== null ? 0 : getTrim(item.id, localToWorldDir(startL, item.rot));
          const trimEnd = getTrim(item.id, localToWorldDir(endL, item.rot));
          pts = trimPolyline(pts, trimStart, trimEnd);
        } else {
          const startL = catcherExitLocal === 2 ? 3 : (catcherExitLocal === 3 ? 2 : 3);
          const endL = startL === 3 ? 2 : 3;
          const pA = localPortFloor(startL);
          const pB = localPortFloor(endL);
          const mid = new THREE.Vector3().addVectors(pA, pB).multiplyScalar(0.5);
          const ctrl = new THREE.Vector3().lerpVectors(new THREE.Vector3(0, yFloor, 0), mid, 0.35);
          pts = sampleQuadBezierLocal(pA, ctrl, pB, 18).map(p => toWorld(p.x, p.y, p.z));
          const trimStart = catcherExitLocal !== null ? 0 : getTrim(item.id, localToWorldDir(startL, item.rot));
          const trimEnd = getTrim(item.id, localToWorldDir(endL, item.rot));
          pts = trimPolyline(pts, trimStart, trimEnd);
          if (catcherExitLocal === null) opts = { leftWallH: 0.088, rightWallH: 0.115 };
        }

        if (catcherExitLocal !== null) {
          // Élève progressivement le fond arrière (+0.20) vers la sortie unique (0.0) + rebord arrière anti-rebond
          const n = pts.length;
          for (let i = 0; i < n; i++) {
            const u = 1 - i / (n - 1);
            pts[i].y += 0.22 * u * u + 0.04 * u;
          }
          opts = { wallH: 0.24, halfFlat: 0.05, halfMid: 0.14, halfRim: 0.26, halfOuter: 0.30 };
          staticMesh.addSweptGroove(pts, opts);
          const backPt = pts[0];
          const nextPt = pts[1];
          const rotBack = -Math.atan2(nextPt.z - backPt.z, nextPt.x - backPt.x);
          staticMesh.addBox(backPt.x, backPt.y + 0.14, backPt.z, 0.03, 0.16, 0.30, rotBack);
          // Fond de protection sous la zone de chute pour capter même les billes légèrement décentrées
          staticMesh.addHexPrism(cx, yBase, yBase + yFloor - 0.005, cz, HEX_R * 0.94);
        } else {
          staticMesh.addSweptGroove(pts, opts);
        }
        break;
      }

      case 'curve_double': {
        staticMesh.addOuterRimWalls(cx, yBase, cz, item.rot, [0, 2, 3, 5]);
        const c = new THREE.Vector3(0, yFloor, 0);
        for (const [dA, dB] of [[0, 2], [3, 5]]) {
          const pA = localPortFloor(dA);
          const pB = localPortFloor(dB);
          const mid = new THREE.Vector3().addVectors(pA, pB).multiplyScalar(0.5);
          const ctrl = new THREE.Vector3().lerpVectors(c, mid, 0.42);
          let pts = sampleQuadBezierLocal(pA, ctrl, pB, 16).map(p => toWorld(p.x, p.y, p.z));
          pts = trimPolyline(pts, getTrim(item.id, localToWorldDir(dA, item.rot)), getTrim(item.id, localToWorldDir(dB, item.rot)));
          staticMesh.addSweptGroove(pts, { wallH: 0.12 });
        }
        break;
      }

      case 'cross': {
        staticMesh.addHexPrism(cx, yBase, yBase + yFloor, cz, HEX_R * 0.94);
        for (let d = 0; d < 6; d++) {
          const wd = localToWorldDir(d, item.rot);
          const pOut = worldPortFloor(d, getTrim(item.id, wd));
          const pMid = toWorld(Math.cos(dirAngle(d)) * 0.40, yFloor, Math.sin(dirAngle(d)) * 0.40);
          staticMesh.addSweptGroove(sampleLineLocal(pMid, pOut, 4), { wallH: 0.105 });
        }
        for (let i = 0; i < 6; i++) {
          const a = Math.PI / 6 + i * (Math.PI / 3);
          const wp = toWorld(Math.cos(a) * 0.56, yFloor + 0.055, Math.sin(a) * 0.56);
          staticMesh.addSolidCylinder(wp.x, yBase + yFloor, yBase + yFloor + 0.11, wp.z, 0.105, 6);
        }
        break;
      }

      case 'merge': {
        staticMesh.addHexPrism(cx, yBase, yBase + yFloor, cz, HEX_R * 0.94);
        staticMesh.addOuterRimWalls(cx, yBase, cz, item.rot, [0, 2, 3, 4]);
        for (const d of [0, 2, 3, 4]) {
          const wd = localToWorldDir(d, item.rot);
          const pOut = worldPortFloor(d, getTrim(item.id, wd));
          const pMid = toWorld(Math.cos(dirAngle(d)) * 0.48, yFloor, Math.sin(dirAngle(d)) * 0.48);
          staticMesh.addSweptGroove(sampleLineLocal(pMid, pOut, 4), { wallH: 0.135, openLeft: false, openRight: false });
        }
        // Parois intérieures épaisses (port 2/4 -> port 0) largement dégagées des entrées (>= 0.19 >> BALL_R)
        for (const sgn of [-1, 1]) {
          const innerWall = sampleQuadBezierLocal(
            new THREE.Vector3(-0.20, yFloor, sgn * 0.84),
            new THREE.Vector3(0.08, yFloor, sgn * 0.36),
            new THREE.Vector3(HEX_APOTHEM - 0.02, yFloor, sgn * 0.185),
            12
          ).map(p => toWorld(p.x, p.y, p.z));
          staticMesh.addThickWall(innerWall, 0.18, 0.024);

          // Déflecteur extérieur incurvé guidant les entrées 2 et 4 vers +X sans obstruer l'entrée centrale 3 (z=0)
          const outerGuide = sampleQuadBezierLocal(
            new THREE.Vector3(-0.62, yFloor, sgn * 0.65),
            new THREE.Vector3(-0.44, yFloor, sgn * 0.38),
            new THREE.Vector3(-0.24, yFloor, sgn * 0.24),
            8
          ).map(p => toWorld(p.x, p.y, p.z));
          staticMesh.addThickWall(outerGuide, 0.16, 0.022);
        }
        break;
      }

      case 'switch': {
        staticMesh.addHexPrism(cx, yBase, yBase + yFloor, cz, HEX_R * 0.94);
        staticMesh.addOuterRimWalls(cx, yBase, cz, item.rot, [1, 3, 5]);
        for (const d of [1, 3, 5]) {
          const wd = localToWorldDir(d, item.rot);
          const pOut = worldPortFloor(d, getTrim(item.id, wd));
          const pMid = toWorld(Math.cos(dirAngle(d)) * 0.40, yFloor, Math.sin(dirAngle(d)) * 0.40);
          staticMesh.addSweptGroove(sampleLineLocal(pMid, pOut, 4), { wallH: 0.12 });
        }
        // Murets épais fermés de guidage des 2 sorties (1 et 5)
        for (const sgn of [-1, 1]) {
          const wPts = sampleQuadBezierLocal(
            new THREE.Vector3(-HEX_APOTHEM + 0.04, yFloor, sgn * 0.16),
            new THREE.Vector3(-0.08, yFloor, sgn * 0.24),
            new THREE.Vector3(0.28, yFloor, sgn * 0.72),
            10
          ).map(p => toWorld(p.x, p.y, p.z));
          staticMesh.addThickWall(wPts, 0.16, 0.024);
        }
        switches.push({
          tile: item,
          cx, yBase, cz,
          rotRad: -item.rot * (Math.PI / 3),
          yFloor
        });
        break;
      }

      case 'freefall': {
        // Anneau avec VRAI trou cylindrique ouvert r = 0.34
        staticMesh.addHexRingWithHole(cx, yBase, yBase + yFloor, cz, HEX_R * 0.95, 0.34, 24);
        staticMesh.addOuterRimWalls(cx, yBase, cz, item.rot, [0, 3]);
        for (const d of [0, 3]) {
          const wd = localToWorldDir(d, item.rot);
          const pIn = worldPortFloor(d, getTrim(item.id, wd));
          const pRim = toWorld(Math.cos(dirAngle(d)) * 0.34, yFloor, Math.sin(dirAngle(d)) * 0.34);
          staticMesh.addSweptGroove(sampleLineLocal(pIn, pRim, 5), { wallH: 0.115 });
        }
        break;
      }

      case 'vortex': {
        // Boîtier extérieur avec ouverture circulaire 0.72 (zéro obstruction)
        staticMesh.addHexRingWithHole(cx, yBase, yBase + yFloor, cz, HEX_R * 0.95, 0.72, 24);
        staticMesh.addOuterRimWalls(cx, yBase, cz, item.rot, [0, 3]);

        // Bol concave exact correspondant à VORTEX_BOWL_GEO (r ∈ [0.21, 0.68], normales UP & INWARD)
        const aSteps = 48;
        const rSteps = 22;
        const grid = [];
        for (let i = 0; i <= aSteps; i++) {
          const a = (i / aSteps) * Math.PI * 2;
          const ca = Math.cos(a);
          const sa = Math.sin(a);
          const row = [];
          for (let j = 0; j <= rSteps; j++) {
            const r = VORTEX_R_HOLE + (VORTEX_R_ENTRY - VORTEX_R_HOLE) * (j / rSteps);
            const ly = yFloor + vortexSurfaceYOffset(r);
            const wp = toWorld(ca * r, ly, sa * r);
            row.push(staticMesh.addVec(wp));
          }
          grid.push(row);
        }
        for (let i = 0; i < aSteps; i++) {
          for (let j = 0; j < rSteps; j++) {
            staticMesh.addQuad(grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]);
          }
        }
        // Court manchon cylindrique vertical au col (guide la chute verticalement comme le vrai Vortex !)
        staticMesh.addCylinderShell(cx, yBase - 0.14, yBase - 0.075, cz, VORTEX_R_HOLE, 28, true);

        // Deux arcs de paroi courbe haute (retient même les billes sortant du Canon magnétique !)
        for (const [aStart, aEnd] of [[0.22, Math.PI - 0.22], [Math.PI + 0.22, Math.PI * 2 - 0.22]]) {
          const segs = 24;
          const rimProfile = [
            [VORTEX_R_ENTRY, yFloor],
            [0.710, yFloor + 0.025],
            [0.735, yFloor + 0.110],
            [0.748, yFloor + 0.280],
            [0.715, yFloor + 0.480]
          ];
          const pRows = [];
          for (let i = 0; i <= segs; i++) {
            const a = aStart + ((aEnd - aStart) * i) / segs;
            const ca = Math.cos(a), sa = Math.sin(a);
            const rRow = [];
            for (const [rr, yy] of rimProfile) {
              rRow.push(staticMesh.addVec(toWorld(ca * rr, yy, sa * rr)));
            }
            pRows.push(rRow);
          }
          for (let i = 0; i < segs; i++) {
            for (let j = 0; j < rimProfile.length - 1; j++) {
              staticMesh.addQuad(pRows[i][j], pRows[i + 1][j], pRows[i + 1][j + 1], pRows[i][j + 1]);
            }
          }
        }

        // Deux goulottes tangentielles d'entrée (0 et 3) avec déflecteur extérieur haut (0.25)
        for (const sgn of [-1, 1]) {
          const ld = sgn === -1 ? 3 : 0;
          const wd = localToWorldDir(ld, item.rot);
          const p0 = new THREE.Vector3(sgn * HEX_APOTHEM, yFloor, 0);
          const p1 = new THREE.Vector3(sgn * 0.745, yFloor, 0);
          const p2 = new THREE.Vector3(sgn * 0.655, yFloor - 0.012, -sgn * 0.205);
          let pts = sampleQuadBezierLocal(p0, p1, p2, 10).map(p => toWorld(p.x, p.y, p.z));
          pts = trimPolyline(pts, getTrim(item.id, wd), 0);
          staticMesh.addSweptGroove(pts, {
            leftWallH: 0.25,
            rightWallH: 0.005,
            openRight: true,
            halfRim: 0.115
          });
        }
        vortices.push({ tile: item, cx, yBase, cz, yFloor });
        break;
      }

      case 'spiral': {
        const yTopFloor = yFloor + HALF_LEVEL_H * 4;
        staticMesh.addHexPrism(cx, yBase, yBase + yFloor - 0.002, cz, HEX_R * 0.95);
        staticMesh.addSolidCylinder(cx, yBase + yFloor, yBase + h + 0.04, cz, 0.21, 16);
        let pts = sampleSpiralLocalPoints(yTopFloor, yFloor, 0.52, 84).map(p => toWorld(p.x, p.y, p.z));
        pts = trimPolyline(pts, getTrim(item.id, localToWorldDir(3, item.rot)), getTrim(item.id, localToWorldDir(0, item.rot)));
        // Paroi extérieure rehaussée (0.145) pour contenir la bille à grande vitesse dans les 2 tours
        staticMesh.addSweptGroove(pts, { leftWallH: 0.115, rightWallH: 0.145 });
        break;
      }

      case 'trampoline': {
        staticMesh.addHexRingWithHole(cx, yBase, yBase + yFloor, cz, HEX_R * 0.95, 0.49, 20);
        staticMesh.addOuterRimWalls(cx, yBase, cz, item.rot, [0, 3]);
        const p3 = worldPortFloor(3, getTrim(item.id, localToWorldDir(3, item.rot)));
        const pEdge = toWorld(-0.46, yFloor, 0);
        staticMesh.addSweptGroove(sampleLineLocal(p3, pEdge, 5), { wallH: 0.115 });
        trampolines.push({
          tile: item,
          cx, yBase, cz,
          rotRad: -item.rot * (Math.PI / 3),
          yFloor
        });
        break;
      }

      case 'cannon': {
        staticMesh.addOuterRimWalls(cx, yBase, cz, item.rot, [0, 3]);
        const p3 = worldPortFloor(3, getTrim(item.id, localToWorldDir(3, item.rot)));
        const p0 = worldPortFloor(0, getTrim(item.id, localToWorldDir(0, item.rot)));
        staticMesh.addSweptGroove(sampleLineLocal(p3, p0, 12), { wallH: 0.125 });
        cannons.push({
          tile: item,
          cx, yBase, cz,
          rotRad: -item.rot * (Math.PI / 3),
          yFloor
        });
        break;
      }

      case 'splash': {
        staticMesh.addHexPrism(cx, yBase, yBase + yFloor, cz, HEX_R * 0.94);
        staticMesh.addOuterRimWalls(cx, yBase, cz, item.rot, [0, 2, 4]);
        for (const d of [0, 2, 4]) {
          const wd = localToWorldDir(d, item.rot);
          const a = dirAngle(d);
          const p0 = toWorld(Math.cos(a) * 0.24, yFloor + 0.015, Math.sin(a) * 0.24);
          const p1 = worldPortFloor(d, getTrim(item.id, wd));
          staticMesh.addSweptGroove(sampleLineLocal(p0, p1, 6), { wallH: 0.11 });
        }
        splashes.push({
          tile: item,
          cx, yBase, cz,
          rotRad: -item.rot * (Math.PI / 3),
          yFloor
        });
        break;
      }

      case 'transfer': {
        staticMesh.addHexPrism(cx, yBase, yBase + yFloor - 0.01, cz, HEX_R * 0.94);
        staticMesh.addOuterRimWalls(cx, yBase, cz, item.rot, [0, 3]);
        // Courtes lèvres d'entrée/sortie alignées au ras du berceau mobile (-0.72..+0.72)
        const p3In = worldPortFloor(3, getTrim(item.id, localToWorldDir(3, item.rot)));
        const p3Lip = toWorld(-0.74, yFloor, 0);
        staticMesh.addSweptGroove(sampleLineLocal(p3In, p3Lip, 3), { wallH: 0.115 });
        const p0Lip = toWorld(0.74, yFloor - 0.003, 0);
        const p0Out = worldPortFloor(0, getTrim(item.id, localToWorldDir(0, item.rot)));
        staticMesh.addSweptGroove(sampleLineLocal(p0Lip, p0Out, 3), { wallH: 0.115 });
        transfers.push({
          tile: item,
          cx, yBase, cz,
          rotRad: -item.rot * (Math.PI / 3),
          yFloor
        });
        break;
      }

      case 'bridge': {
        staticMesh.addHexPrism(cx, yBase, yBase + yFloor - 0.005, cz, HEX_R * 0.94);
        staticMesh.addOuterRimWalls(cx, yBase, cz, item.rot, [0, 3]);
        const rampLocal = [
          new THREE.Vector3(-HEX_APOTHEM, yFloor, 0),
          new THREE.Vector3(0.0, yFloor + 0.004, 0),
          new THREE.Vector3(0.35, yFloor + 0.008, 0),
          new THREE.Vector3(0.58, yFloor + 0.006, 0)
        ];
        const curve = new THREE.CatmullRomCurve3(rampLocal);
        let pts = curve.getPoints(12).map(p => toWorld(p.x, p.y, p.z));
        pts = trimPolyline(pts, getTrim(item.id, localToWorldDir(3, item.rot)), 0);
        staticMesh.addSweptGroove(pts, { wallH: 0.115 });

        const targetInfo = world.resolveBridgeTarget(item);
        const totalLen = Math.hypot(targetInfo.dx, targetInfo.dy);
        const segLen = totalLen / targetInfo.segCount;
        const slopeAngle = Math.atan2(targetInfo.dy, targetInfo.dx);
        const restAngles = [];
        for (let i = 0; i < targetInfo.segCount; i++) {
          restAngles.push(i === 0 ? 1.62 : (i % 2 === 1 ? 2.96 : -2.96));
        }
        bridges.push({
          tile: item,
          cx, yBase, cz,
          rotRad: -item.rot * (Math.PI / 3),
          hingeX: targetInfo.hingeLocalX,
          hingeY: yFloor + 0.006,
          segCount: targetInfo.segCount,
          segLen,
          slopeAngle,
          restAngles,
          targetInfo
        });
        break;
      }
    }
  }

  // 3. Connecteurs (Rails auto avec raccord C¹ lisse + Tyroliennes)
  for (const conn of world.connectors.values()) {
    const tA = world.items.get(conn.fromTileId);
    const tB = world.items.get(conn.toTileId);
    if (!tA || !tB) continue;
    const hA = world.getPortBaseHalf(tA, conn.fromPort);
    const hB = world.getPortBaseHalf(tB, conn.toPort);

    if (conn.type === 'rail') {
      const isSteepShort = conn.dist === 1 && hA !== hB;
      const inset = isSteepShort ? 0.18 : 0.0;
      const pA = getPortWorldPos(tA.q, tA.r, hA, conn.fromPort, inset);
      const pB = getPortWorldPos(tB.q, tB.r, hB, conn.toPort, inset);
      pA.y -= BALL_R;
      pB.y -= BALL_R;
      if (pA.distanceTo(pB) < 0.02) continue;

      const dy = pB.y - pA.y;
      const steps = isSteepShort ? 14 : (Math.abs(dy) > 0.05 ? 24 : 8);
      const pts = [];
      const f = 0.14;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const p = new THREE.Vector3().lerpVectors(pA, pB, t);
        if (!isSteepShort && Math.abs(dy) > 0.02) {
          // Congé quadratique C¹ aux extrémités : pente nulle au raccord des tuiles (zéro rebond en bas de descente !)
          let s;
          if (t < f) {
            s = (t * t) / (2 * f * (1 - f));
          } else if (t <= 1 - f) {
            s = (t - f * 0.5) / (1 - f);
          } else {
            const u = 1 - t;
            s = 1 - (u * u) / (2 * f * (1 - f));
          }
          p.y = pA.y + dy * s;
        }
        pts.push(p);
      }
      staticMesh.addSweptGroove(pts, { wallH: 0.118 });
    } else if (conn.type === 'zipline') {
      const pA = getPortWorldPos(tA.q, tA.r, hA, conn.fromPort, 0.0);
      const pB = getPortWorldPos(tB.q, tB.r, hB, conn.toPort, 0.0);
      const towerH = 1.02;
      const topA = new THREE.Vector3(pA.x, pA.y + towerH, pA.z);
      const topB = new THREE.Vector3(pB.x, pB.y + towerH, pB.z);
      const cableVec = new THREE.Vector3().subVectors(topB, topA);
      const cableLen = Math.max(0.1, cableVec.length());
      const cableDir = cableVec.clone().normalize();
      ziplines.push({
        conn,
        pA, pB, topA, topB, towerH, cableLen, cableDir,
        fromPort: conn.fromPort
      });
    }
  }

  const groundBounds = {
    cx: hasItems ? (minX + maxX) * 0.5 : 0,
    cz: hasItems ? (minZ + maxZ) * 0.5 : 0,
    hx: Math.max(2000, hasItems ? (maxX - minX) * 0.5 + 500 : 2000),
    hz: Math.max(2000, hasItems ? (maxZ - minZ) * 0.5 + 500 : 2000)
  };

  return {
    staticMesh: staticMesh.toTypedArrays(),
    groundBounds,
    starts,
    finishes,
    switches,
    transfers,
    bridges,
    ziplines,
    trampolines,
    cannons,
    splashes,
    vortices
  };
}
