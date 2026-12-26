import * as THREE from 'three';
import { PIECE_BY_ID, HEX_APOTHEM, HALF_LEVEL_H } from './config.js';
import {
  HEX_DIRS, dirAngle, oppositeDir, localToWorldDir, worldToLocalDir,
  hexToWorld, hexKey, isInsideBoard, getPortWorldPos, getAlignedDirection,
  trackY
} from './hex.js';

// Courbe 3D paramétrée par longueur d'arc pour la physique analytique sans accrochage
export class TrackSegment {
  constructor(points, meta = {}) {
    this.points = points;
    this.meta = meta;
    this.cumLen = [0];
    let total = 0;
    for (let i = 1; i < points.length; i++) {
      total += points[i].distanceTo(points[i - 1]);
      this.cumLen.push(total);
    }
    this.length = Math.max(total, 0.0001);
    this.maxLateralAcc = meta.maxLateralAcc ?? 220.0;
  }

  sampleAt(s, outPos = new THREE.Vector3(), outTan = new THREE.Vector3()) {
    const clamped = Math.max(0, Math.min(this.length, s));
    const n = this.points.length;
    let lo = 0, hi = n - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (this.cumLen[mid] <= clamped) lo = mid;
      else hi = mid;
    }
    const segLen = Math.max(1e-6, this.cumLen[hi] - this.cumLen[lo]);
    const t = (clamped - this.cumLen[lo]) / segLen;
    outPos.lerpVectors(this.points[lo], this.points[hi], t);

    // Tangente lissée par différences centrées
    const ds = Math.min(0.06, this.length * 0.15);
    const pA = this._rawPos(Math.max(0, clamped - ds));
    const pB = this._rawPos(Math.min(this.length, clamped + ds));
    outTan.subVectors(pB, pA);
    if (outTan.lengthSq() < 1e-10) {
      outTan.subVectors(this.points[hi], this.points[lo]);
    }
    outTan.normalize();
    return { pos: outPos, tan: outTan };
  }

  _rawPos(s) {
    const clamped = Math.max(0, Math.min(this.length, s));
    const n = this.points.length;
    let lo = 0, hi = n - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (this.cumLen[mid] <= clamped) lo = mid;
      else hi = mid;
    }
    const segLen = Math.max(1e-6, this.cumLen[hi] - this.cumLen[lo]);
    const t = (clamped - this.cumLen[lo]) / segLen;
    return new THREE.Vector3().lerpVectors(this.points[lo], this.points[hi], t);
  }


  // Projette une position 3D sur le point le plus proche du segment (zéro téléportation)
  closestPoint(pos) {
    let bestDistSq = Infinity;
    let bestS = 0;
    const ab = new THREE.Vector3();
    const ap = new THREE.Vector3();
    const proj = new THREE.Vector3();

    for (let i = 0; i < this.points.length - 1; i++) {
      const a = this.points[i];
      const b = this.points[i + 1];
      ab.subVectors(b, a);
      const lenSq = ab.lengthSq();
      let t = 0;
      if (lenSq > 1e-10) {
        ap.subVectors(pos, a);
        t = Math.max(0, Math.min(1, ap.dot(ab) / lenSq));
      }
      proj.copy(a).addScaledVector(ab, t);
      const dSq = proj.distanceToSquared(pos);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestS = this.cumLen[i] + t * (this.cumLen[i + 1] - this.cumLen[i]);
      }
    }
    return { s: bestS, dist: Math.sqrt(bestDistSq) };
  }

  curvatureAt(s) {
    const ds = 0.09;
    if (this.length < 0.2) return 0;
    const t1 = new THREE.Vector3();
    const t2 = new THREE.Vector3();
    this.sampleAt(Math.max(0, s - ds), new THREE.Vector3(), t1);
    this.sampleAt(Math.min(this.length, s + ds), new THREE.Vector3(), t2);
    // Courbure horizontale (XZ) responsable de la force centrifuge dans les virages
    const dx = t2.x - t1.x;
    const dz = t2.z - t1.z;
    const span = Math.min(this.length, s + ds) - Math.max(0, s - ds);
    return span > 1e-4 ? Math.hypot(dx, dz) / span : 0;
  }
}

function sampleQuadBezier(p0, p1, p2, steps = 28) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    pts.push(new THREE.Vector3(
      mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x,
      mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y,
      mt * mt * p0.z + 2 * mt * t * p1.z + t * t * p2.z
    ));
  }
  return pts;
}

function sampleLine(p0, p1, steps = 12) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    pts.push(new THREE.Vector3().lerpVectors(p0, p1, i / steps));
  }
  return pts;
}

export class World {
  constructor() {
    this.nextId = 1;
    this.items = new Map();       // id -> item (block ou tile)
    this.columns = new Map();     // "q,r" -> array d'items triés par baseHalf croissant
    this.connectors = new Map();  // id -> connector (rail, bridge, zipline)
    this.onChange = null;
  }

  clear() {
    this.items.clear();
    this.columns.clear();
    this.connectors.clear();
    this.nextId = 1;
    if (this.onChange) this.onChange();
  }

  getColumn(q, r) {
    return this.columns.get(hexKey(q, r)) || [];
  }

  getTopHalf(q, r) {
    const col = this.getColumn(q, r);
    if (col.length === 0) return 0;
    const top = col[col.length - 1];
    return top.baseHalf + top.heightHalf;
  }

  getTopItem(q, r) {
    const col = this.getColumn(q, r);
    return col.length ? col[col.length - 1] : null;
  }

  getTilesInColumn(q, r) {
    return this.getColumn(q, r).filter(it => it.kind === 'tile');
  }

  hasTileBelow(q, r, baseHalf) {
    return this.getColumn(q, r).some(it => it.kind === 'tile' && it.baseHalf < baseHalf);
  }

  getPortBaseHalf(tile, worldDir) {
    const def = PIECE_BY_ID[tile.type];
    const localDir = worldToLocalDir(worldDir, tile.rot);
    const extra = def?.portHeightHalf?.[localDir] ?? 0;
    return tile.baseHalf + extra;
  }

  tileHasPort(tile, worldDir) {
    const def = PIECE_BY_ID[tile.type];
    if (!def || !def.ports) return false;
    const localDir = worldToLocalDir(worldDir, tile.rot);
    return def.ports.includes(localDir);
  }

  addItem(type, q, r, rot = 0, meta = {}) {
    if (!isInsideBoard(q, r)) return null;
    const def = PIECE_BY_ID[type];
    if (!def || (def.kind !== 'tile' && def.kind !== 'block')) return null;

    const col = this.getColumn(q, r);
    const topItem = col.length ? col[col.length - 1] : null;

    // Empêche de poser une tuile directement sur une tuile sans bloc entretoise entre les deux
    if (def.kind === 'tile' && topItem && topItem.kind === 'tile') {
      return { error: 'Ajoutez d\'abord un Grand bloc sur cette tuile pour créer un étage.' };
    }

    const baseHalf = this.getTopHalf(q, r);
    if (baseHalf + def.heightHalf > 20) {
      return { error: 'Hauteur maximale atteinte sur cet hexagone.' };
    }

    const item = {
      id: this.nextId++,
      type,
      kind: def.kind,
      q,
      r,
      baseHalf,
      heightHalf: def.heightHalf,
      rot: ((rot % 6) + 6) % 6,
      isPillar: def.kind === 'block' && this.hasTileBelow(q, r, baseHalf),
      meta: {
        ballCount: type === 'start' ? (meta.ballCount ?? 1) : undefined,
        ...meta
      },
      // État dynamique de simulation (réinitialisé à chaque Reset)
      runtime: {}
    };

    const key = hexKey(q, r);
    if (!this.columns.has(key)) this.columns.set(key, []);
    this.columns.get(key).push(item);
    this.items.set(item.id, item);

    if (this.onChange) this.onChange();
    return item;
  }

  rotateItem(id, delta = 1) {
    const item = this.items.get(id);
    if (!item || item.kind !== 'tile') return false;
    item.rot = (((item.rot + delta) % 6) + 6) % 6;
    // Supprime les connecteurs devenus incompatibles si le port n'existe plus
    for (const [cid, conn] of Array.from(this.connectors.entries())) {
      if (conn.fromTileId === id && !this.tileHasPort(item, conn.fromPort)) {
        this.connectors.delete(cid);
      } else if (conn.toTileId === id && !this.tileHasPort(item, conn.toPort)) {
        this.connectors.delete(cid);
      }
    }
    if (this.onChange) this.onChange();
    return true;
  }

  removeItem(id) {
    const item = this.items.get(id);
    if (!item) return false;
    const key = hexKey(item.q, item.r);
    const col = this.columns.get(key);
    if (!col) return false;

    // Retire l'item et tout ce qui reposait dessus
    const idx = col.findIndex(it => it.id === id);
    if (idx === -1) return false;
    const removed = col.splice(idx);
    const removedIds = new Set(removed.map(it => it.id));
    for (const rId of removedIds) {
      this.items.delete(rId);
    }
    if (col.length === 0) this.columns.delete(key);

    // Retire les connecteurs attachés
    for (const [cid, conn] of Array.from(this.connectors.entries())) {
      if (removedIds.has(conn.fromTileId) || removedIds.has(conn.toTileId)) {
        this.connectors.delete(cid);
      }
    }

    if (this.onChange) this.onChange();
    return true;
  }

  addConnector(type, fromTileId, toTileId) {
    const def = PIECE_BY_ID[type];
    if (!def || def.kind !== 'connector') return { error: 'Connecteur invalide.' };
    if (fromTileId === toTileId) return { error: 'Sélectionnez deux tuiles différentes.' };

    const tA = this.items.get(fromTileId);
    const tB = this.items.get(toTileId);
    if (!tA || !tB || tA.kind !== 'tile' || tB.kind !== 'tile') {
      return { error: 'Les deux extrémités doivent être des tuiles.' };
    }

    const align = getAlignedDirection(tA.q, tA.r, tB.q, tB.r);
    if (!align) {
      return { error: 'Les deux tuiles doivent être alignées sur un axe hexagonal.' };
    }
    if (align.dist < def.minDist || align.dist > def.maxDist) {
      return { error: `Distance autorisée : ${def.minDist} à ${def.maxDist} hexagones (ici ${align.dist}).` };
    }

    const fromPort = align.dir;
    const toPort = oppositeDir(align.dir);

    // Vérifie la compatibilité des ports (plus souple pour tyrolienne qui s'ancre sur la tuile)
    if (type !== 'zipline') {
      if (!this.tileHasPort(tA, fromPort)) {
        return { error: 'La tuile de départ n\'a pas de sortie face à cette direction (tournez-la).' };
      }
      if (!this.tileHasPort(tB, toPort)) {
        return { error: 'La tuile d\'arrivée n\'a pas d\'entrée face à cette direction (tournez-la).' };
      }
    } else {
      const hA = this.getPortBaseHalf(tA, fromPort);
      const hB = this.getPortBaseHalf(tB, toPort);
      if (hA <= hB) {
        return { error: 'La tyrolienne doit partir d\'une tuile plus haute vers une tuile plus basse.' };
      }
    }

    // Évite les doublons sur les mêmes ports
    for (const c of this.connectors.values()) {
      const sameForward = (c.fromTileId === fromTileId && c.fromPort === fromPort && c.toTileId === toTileId);
      const sameBack = (c.fromTileId === toTileId && c.fromPort === toPort && c.toTileId === fromTileId);
      if (sameForward || sameBack) {
        return { error: 'Une connexion existe déjà entre ces deux tuiles.' };
      }
    }

    const conn = {
      id: this.nextId++,
      type,
      fromTileId,
      fromPort,
      toTileId,
      toPort,
      dist: align.dist,
      runtime: {}
    };
    this.connectors.set(conn.id, conn);
    if (this.onChange) this.onChange();
    return conn;
  }

  removeConnector(id) {
    if (!this.connectors.has(id)) return false;
    this.connectors.delete(id);
    if (this.onChange) this.onChange();
    return true;
  }

  // Trouve un connecteur attaché à (tileId, worldPort)
  findConnectorAt(tileId, worldPort) {
    for (const conn of this.connectors.values()) {
      if (conn.fromTileId === tileId && conn.fromPort === worldPort) {
        return { conn, forward: true };
      }
      if (conn.toTileId === tileId && conn.toPort === worldPort) {
        return { conn, forward: false };
      }
    }
    return null;
  }

  // Trouve une tuile adjacente directement connectée au port (même niveau)
  findAdjacentTileAt(tile, worldPort) {
    const v = HEX_DIRS[worldPort];
    const nq = tile.q + v.q;
    const nr = tile.r + v.r;
    const myHalf = this.getPortBaseHalf(tile, worldPort);
    const enterPort = oppositeDir(worldPort);

    for (const candidate of this.getTilesInColumn(nq, nr)) {
      if (!this.tileHasPort(candidate, enterPort)) continue;
      const candHalf = this.getPortBaseHalf(candidate, enterPort);
      if (Math.abs(candHalf - myHalf) <= 0.5) {
        return { tile: candidate, enterPort };
      }
    }
    return null;
  }

  // Construit le segment 3D exact d'un connecteur (rail ou pont)
  buildConnectorSegment(conn, forward = true) {
    const tA = this.items.get(conn.fromTileId);
    const tB = this.items.get(conn.toTileId);
    if (!tA || !tB) return null;

    const hA = this.getPortBaseHalf(tA, conn.fromPort);
    const hB = this.getPortBaseHalf(tB, conn.toPort);
    const inset = conn.dist === 1 ? 0.16 : 0.0;
    const pA = getPortWorldPos(tA.q, tA.r, hA, conn.fromPort, inset);
    const pB = getPortWorldPos(tB.q, tB.r, hB, conn.toPort, inset);

    const pts = forward ? sampleLine(pA, pB, 16) : sampleLine(pB, pA, 16);
    return new TrackSegment(pts, {
      kind: conn.type,
      connectorId: conn.id,
      entryTileId: forward ? conn.fromTileId : conn.toTileId,
      entryPort: forward ? conn.fromPort : conn.toPort,
      exitTileId: forward ? conn.toTileId : conn.fromTileId,
      exitPort: forward ? conn.toPort : conn.fromPort,
      forward,
      maxLateralAcc: 999
    });
  }

  // Construit le segment interne d'une tuile lorsqu'une bille entre par worldEnterPort
  buildTileSegment(tile, worldEnterPort, preferredLocalExit = null) {
    const localEnter = worldToLocalDir(worldEnterPort, tile.rot);
    const { x: cx, z: cz } = hexToWorld(tile.q, tile.r);
    const y = trackY(tile.baseHalf);
    const center = new THREE.Vector3(cx, y, cz);

    const portPos = (localDir) => {
      const wd = localToWorldDir(localDir, tile.rot);
      const bh = this.getPortBaseHalf(tile, wd);
      return getPortWorldPos(tile.q, tile.r, bh, wd);
    };

    const makeSeg = (pts, localExit, extra = {}) => {
      const worldExit = localExit !== null ? localToWorldDir(localExit, tile.rot) : null;
      return new TrackSegment(pts, {
        kind: 'tile',
        tileId: tile.id,
        tileType: tile.type,
        entryPort: worldEnterPort,
        exitPort: worldExit,
        ...extra
      });
    };

    switch (tile.type) {
      case 'start': {
        const pOut = portPos(0);
        return makeSeg(sampleLine(center, pOut, 10), 0);
      }
      case 'finish': {
        const pIn = portPos(localEnter);
        return makeSeg(sampleLine(pIn, center, 10), null, { finishesAtEnd: true });
      }
      case 'straight': {
        if (localEnter !== 0 && localEnter !== 3) return null;
        const localExit = localEnter === 3 ? 0 : 3;
        return makeSeg(sampleLine(portPos(localEnter), portPos(localExit), 10), localExit);
      }
      case 'cannon': {
        if (localEnter !== 0 && localEnter !== 3) return null;
        const localExit = localEnter === 3 ? 0 : 3;
        return makeSeg(sampleLine(portPos(localEnter), portPos(localExit), 14), localExit, {
          isCannonForward: localEnter === 3
        });
      }
      case 'curve_60': {
        if (localEnter !== 3 && localEnter !== 1) return null;
        const localExit = localEnter === 3 ? 1 : 3;
        return makeSeg(
          sampleQuadBezier(portPos(localEnter), center, portPos(localExit), 24),
          localExit,
          { maxLateralAcc: 220.0 }
        );
      }
      case 'curve_120': {
        if (localEnter !== 3 && localEnter !== 2) return null;
        const localExit = localEnter === 3 ? 2 : 3;
        // Point de contrôle décalé vers le coin intérieur pour un vrai virage serré 120°
        const pIn = portPos(localEnter);
        const pOut = portPos(localExit);
        const mid = new THREE.Vector3().addVectors(pIn, pOut).multiplyScalar(0.5);
        const ctrl = new THREE.Vector3().lerpVectors(center, mid, 0.35);
        return makeSeg(sampleQuadBezier(pIn, ctrl, pOut, 24), localExit, {
          maxLateralAcc: 125.0 // Déraillement réaliste à haute vitesse !
        });
      }
      case 'curve_double': {
        const pairs = { 0: 2, 2: 0, 3: 5, 5: 3 };
        if (pairs[localEnter] === undefined) return null;
        const localExit = pairs[localEnter];
        const pIn = portPos(localEnter);
        const pOut = portPos(localExit);
        const mid = new THREE.Vector3().addVectors(pIn, pOut).multiplyScalar(0.5);
        const ctrl = new THREE.Vector3().lerpVectors(center, mid, 0.42);
        return makeSeg(sampleQuadBezier(pIn, ctrl, pOut, 24), localExit, {
          maxLateralAcc: 200.0
        });
      }
      case 'cross': {
        const localExit = (localEnter + 3) % 6;
        return makeSeg(sampleLine(portPos(localEnter), portPos(localExit), 12), localExit);
      }
      case 'merge': {
        if (localEnter === 0) {
          return makeSeg(sampleLine(portPos(0), portPos(3), 12), 3);
        }
        if (localEnter === 2 || localEnter === 3 || localEnter === 4) {
          const pts = localEnter === 3
            ? sampleLine(portPos(3), portPos(0), 12)
            : sampleQuadBezier(portPos(localEnter), center, portPos(0), 22);
          return makeSeg(pts, 0, { maxLateralAcc: 220.0 });
        }
        return null;
      }
      case 'switch': {
        if (localEnter === 3) {
          const state = tile.runtime.switchState ?? 0;
          const localExit = preferredLocalExit ?? (state === 0 ? 1 : 5);
          return makeSeg(
            sampleQuadBezier(portPos(3), center, portPos(localExit), 22),
            localExit,
            { flipsSwitch: true, maxLateralAcc: 220.0 }
          );
        }
        if (localEnter === 1 || localEnter === 5) {
          return makeSeg(
            sampleQuadBezier(portPos(localEnter), center, portPos(3), 22),
            3,
            { maxLateralAcc: 220.0 }
          );
        }
        return null;
      }
      case 'freefall': {
        const pIn = portPos(localEnter);
        const rimDir = new THREE.Vector3().subVectors(pIn, center).normalize();
        const holeRim = center.clone().addScaledVector(rimDir, 0.34);
        return makeSeg(sampleLine(pIn, holeRim, 8), null, { dropsAtEnd: true });
      }
      case 'vortex': {
        const pIn = portPos(localEnter);
        const rimDir = new THREE.Vector3().subVectors(pIn, center).normalize();
        const rimPt = center.clone().addScaledVector(rimDir, 0.76);
        return makeSeg(sampleLine(pIn, rimPt, 5), null, { entersVortex: true });
      }
      case 'splash': {
        if (preferredLocalExit !== null) {
          return makeSeg(sampleLine(center, portPos(preferredLocalExit), 10), preferredLocalExit);
        }
        const pIn = portPos(localEnter);
        return makeSeg(sampleLine(pIn, center, 10), null, { triggersSplash: true });
      }
      case 'trampoline': {
        const pIn = portPos(localEnter);
        return makeSeg(sampleLine(pIn, center, 10), null, { triggersTrampoline: true });
      }
      case 'transfer': {
        const rotRad = -tile.rot * (Math.PI / 3);
        const cosR = Math.cos(rotRad);
        const sinR = Math.sin(rotRad);
        const cupStart = new THREE.Vector3(cx - 0.54 * cosR, y, cz + 0.54 * sinR);
        const cupEnd = new THREE.Vector3(cx + 0.54 * cosR, y, cz - 0.54 * sinR);
        if (preferredLocalExit === 0) {
          // Segment de sortie continue depuis le 3e bras (+0.54) jusqu'au port 0 (+0.866)
          return makeSeg(sampleLine(cupEnd, portPos(0), 6), 0);
        }
        if (localEnter === 3) {
          // Segment d'entrée continue du port 3 (-0.866) jusqu'au 1er bras (-0.54)
          return makeSeg(sampleLine(portPos(3), cupStart, 6), 0, { entersTransfer: true });
        }
        if (localEnter === 0) {
          // Entrée à contresens : bute physiquement contre le 3e bras et rebondit
          return makeSeg(sampleLine(portPos(0), cupEnd, 6), null, { bouncesBackAtEnd: true });
        }
        return null;
      }
      case 'spiral': {
        if (localEnter !== 3) return null;
        return this._buildSpiralSegment(tile, worldEnterPort);
      }
      default:
        return null;
    }
  }

  _buildSpiralSegment(tile, worldEnterPort) {
    const { x: cx, z: cz } = hexToWorld(tile.q, tile.r);
    const yTop = trackY(tile.baseHalf + 4);
    const yBot = trackY(tile.baseHalf);
    const rotRad = -tile.rot * (Math.PI / 3);
    const cosR = Math.cos(rotRad);
    const sinR = Math.sin(rotRad);

    const toWorld = (lx, ly, lz) => new THREE.Vector3(
      cx + lx * cosR + lz * sinR,
      ly,
      cz - lx * sinR + lz * cosR
    );

    const pts = [];
    const rHelix = 0.56;
    // Entrée depuis port 3 (-HEX_APOTHEM, yTop, 0) vers le début de l'hélice (-rHelix, yTop, 0)
    pts.push(toWorld(-HEX_APOTHEM, yTop, 0));
    pts.push(toWorld(-0.70, yTop - 0.01, 0.02));

    // 1.5 tours complets (angle de PI à 4*PI = 0 mod 2PI)
    const steps = 64;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const ang = Math.PI + t * Math.PI * 3;
      const lx = Math.cos(ang) * rHelix;
      const lz = Math.sin(ang) * rHelix;
      const ly = yTop + (yBot - yTop) * t;
      pts.push(toWorld(lx, ly, lz));
    }

    // Sortie vers port 0 (+HEX_APOTHEM, yBot, 0)
    pts.push(toWorld(0.70, yBot, 0));
    pts.push(toWorld(HEX_APOTHEM, yBot, 0));

    return new TrackSegment(pts, {
      kind: 'tile',
      tileId: tile.id,
      tileType: 'spiral',
      entryPort: worldEnterPort,
      exitPort: localToWorldDir(0, tile.rot),
      maxLateralAcc: 95.0
    });
  }
}
