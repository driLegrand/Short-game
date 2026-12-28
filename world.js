import * as THREE from 'three';
import { PIECE_BY_ID, HEX_APOTHEM, HALF_LEVEL_H } from './config.js';
import {
  HEX_DIRS, dirAngle, oppositeDir, localToWorldDir, worldToLocalDir,
  hexToWorld, hexKey, isInsideBoard, getPortWorldPos, getAlignedDirection,
  trackY, sampleSpiralLocalPoints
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

  // Vérifie si un bloc posé à baseHalf repose sur une tuile de la même pile contiguë
  // (s'arrête s'il y a un espace vide ou un plateau transparent entre les deux)
  hasTileBelow(q, r, baseHalf) {
    const col = this.getColumn(q, r);
    let cursor = baseHalf;
    for (let i = col.length - 1; i >= 0; i--) {
      const it = col[i];
      const top = it.baseHalf + it.heightHalf;
      if (top > cursor) continue;
      if (top < cursor) break; // Espace libre : nouvelle pile au-dessus
      if (it.kind === 'platform') return false; // Repose sur un plateau transparent
      if (it.kind === 'tile') return true;
      cursor = it.baseHalf;
    }
    return false;
  }

  hasOverlap(q, r, baseHalf, heightHalf) {
    const endHalf = baseHalf + heightHalf;
    for (const it of this.getColumn(q, r)) {
      const itEnd = it.baseHalf + it.heightHalf;
      if (baseHalf < itEnd && endHalf > it.baseHalf) return true;
    }
    return false;
  }

  // Trouve l'item directement sous baseHalf (top === baseHalf)
  getSupportItemAt(q, r, baseHalf) {
    for (const it of this.getColumn(q, r)) {
      if (it.baseHalf + it.heightHalf === baseHalf) return it;
    }
    return null;
  }

  // Hauteur libre la plus basse sur un hexagone (utile pour construire SOUS un plateau transparent flottant)
  getLowerFloorTopHalf(q, r) {
    const col = this.getColumn(q, r);
    let top = 0;
    for (const it of col) {
      if (it.baseHalf === top) {
        if (it.kind === 'platform') break;
        top = it.baseHalf + it.heightHalf;
      } else {
        break;
      }
    }
    return top;
  }

  getPlatformsInColumn(q, r) {
    return this.getColumn(q, r).filter(it => it.kind === 'platform');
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

  // Retourne les hexagones valides d'un plateau transparent (1 hex ou 7 hex)
  getPlatformFootprint(type, q, r) {
    const cells = [{ q, r }];
    if (type === 'platform_large') {
      for (const d of HEX_DIRS) {
        const nq = q + d.q;
        const nr = r + d.r;
        if (isInsideBoard(nq, nr)) cells.push({ q: nq, r: nr });
      }
    }
    return cells;
  }

  // Calcule la hauteur cible d'un plateau transparent (Auto ou hauteur manuelle)
  resolvePlatformBaseHalf(type, q, r, manualHalf = null) {
    if (manualHalf !== null && manualHalf !== undefined) {
      return Math.max(2, Math.min(18, manualHalf));
    }
    const top = this.getTopHalf(q, r);
    // En mode Auto : s'accroche au sommet de la colonne si >= 1 bloc (2 demi-niveaux), sinon flotte à Niv. 2 (4 demi-niveaux)
    return top >= 2 ? top : 4;
  }

  addItem(type, q, r, rot = 0, meta = {}) {
    if (!isInsideBoard(q, r)) return null;
    const def = PIECE_BY_ID[type];
    if (!def || !['tile', 'block', 'platform'].includes(def.kind)) return null;

    // Comme dans le vrai GraviTrax : un seul bloc Départ (3 billes au même endroit uniquement)
    if (type === 'start') {
      for (const existing of this.items.values()) {
        if (existing.type === 'start') {
          return { error: 'Un seul bloc Départ par circuit : supprimez l\'existant pour le déplacer.' };
        }
      }
    }

    // Cas spécial : Plateau transparent multi-hexagones (7 hex)
    if (type === 'platform_large' && !meta._singleCell) {
      const targetHalf = meta.forcedBaseHalf ?? this.resolvePlatformBaseHalf(type, q, r, meta.manualHalf);
      if (targetHalf + def.heightHalf > 20) {
        return { error: 'Hauteur maximale atteinte pour ce plateau.' };
      }
      const cells = this.getPlatformFootprint(type, q, r);
      for (const c of cells) {
        if (this.hasOverlap(c.q, c.r, targetHalf, def.heightHalf)) {
          return { error: 'Une pièce occupe déjà cet étage sur l\'un des 7 hexagones.' };
        }
      }
      const groupId = this.nextId++;
      const created = [];
      for (let i = 0; i < cells.length; i++) {
        const c = cells[i];
        const cellItem = this._insertItemRaw({
          type,
          kind: 'platform',
          q: c.q,
          r: c.r,
          baseHalf: targetHalf,
          heightHalf: def.heightHalf,
          rot: 0,
          isPillar: false,
          platformGroupId: groupId,
          isPlatformCenter: i === 0,
          meta: { ...meta }
        });
        created.push(cellItem);
      }
      if (this.onChange) this.onChange();
      return created[0];
    }

    // Calcul de baseHalf selon l'endroit cliqué (dessus de colonne, sous un plateau flottant, ou hauteur forcée)
    let baseHalf;
    if (meta.forcedBaseHalf !== undefined) {
      baseHalf = meta.forcedBaseHalf;
    } else if (def.kind === 'platform') {
      baseHalf = this.resolvePlatformBaseHalf(type, q, r, meta.manualHalf);
    } else if (meta.preferLowerFloor) {
      baseHalf = this.getLowerFloorTopHalf(q, r);
    } else {
      baseHalf = this.getTopHalf(q, r);
    }

    if (baseHalf + def.heightHalf > 20) {
      return { error: 'Hauteur maximale atteinte sur cet hexagone.' };
    }
    if (this.hasOverlap(q, r, baseHalf, def.heightHalf)) {
      return { error: 'Un plateau ou une pièce bloque cet emplacement à cette hauteur.' };
    }

    const support = this.getSupportItemAt(q, r, baseHalf);
    if (def.kind === 'tile' && support && support.kind === 'tile') {
      return { error: 'Ajoutez d\'abord un Grand bloc ou un Plateau transparent pour créer un étage.' };
    }

    const item = this._insertItemRaw({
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
      }
    });

    if (this.onChange) this.onChange();
    return item;
  }

  _insertItemRaw(spec) {
    const item = {
      id: this.nextId++,
      runtime: {},
      ...spec
    };
    const key = hexKey(item.q, item.r);
    if (!this.columns.has(key)) this.columns.set(key, []);
    const col = this.columns.get(key);
    col.push(item);
    col.sort((a, b) => a.baseHalf - b.baseHalf);
    this.items.set(item.id, item);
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

    // Si c'est un plateau transparent 7 hex, on retire toutes ses dalles liées
    const seedItems = item.platformGroupId
      ? Array.from(this.items.values()).filter(it => it.platformGroupId === item.platformGroupId)
      : [item];

    const removedIds = new Set();
    for (const seed of seedItems) {
      const key = hexKey(seed.q, seed.r);
      const col = this.columns.get(key);
      if (!col) continue;
      const idx = col.findIndex(it => it.id === seed.id);
      if (idx === -1) continue;

      // Ne retire que la pile contiguë posée directement dessus (laisse intact un plateau flottant au-dessus !)
      let topCursor = col[idx].baseHalf + col[idx].heightHalf;
      let endIdx = idx + 1;
      while (endIdx < col.length && col[endIdx].baseHalf === topCursor) {
        topCursor = col[endIdx].baseHalf + col[endIdx].heightHalf;
        endIdx++;
      }
      const removed = col.splice(idx, endIdx - idx);
      for (const r of removed) {
        removedIds.add(r.id);
        this.items.delete(r.id);
      }
      if (col.length === 0) this.columns.delete(key);
    }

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
        const localExit = (preferredLocalExit !== null && preferredLocalExit !== undefined) ? preferredLocalExit : 0;
        const pOut = portPos(localExit);
        return makeSeg(sampleLine(center, pOut, 10), localExit);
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
        const cupStart = new THREE.Vector3(cx - 0.66 * cosR, y, cz + 0.66 * sinR);
        const cupEnd = new THREE.Vector3(cx + 0.66 * cosR, y, cz - 0.66 * sinR);
        if (preferredLocalExit === 0) {
          // Sortie continue depuis la lèvre avant du berceau (+0.66) jusqu'au port 0 (+0.866)
          return makeSeg(sampleLine(cupEnd, portPos(0), 5), 0);
        }
        if (localEnter === 3) {
          // Entrée continue du port 3 (-0.866) jusqu'à la lèvre arrière du berceau basculant (-0.66)
          return makeSeg(sampleLine(portPos(3), cupStart, 5), 0, { entersTransfer: true });
        }
        if (localEnter === 0) {
          // Entrée à contresens : bute physiquement contre le 3e bras et rebondit
          return makeSeg(sampleLine(portPos(0), cupEnd, 6), null, { bouncesBackAtEnd: true });
        }
        return null;
      }
      case 'spiral': {
        if (localEnter === 3) return this._buildSpiralSegment(tile, worldEnterPort, false);
        if (localEnter === 0) return this._buildSpiralSegment(tile, worldEnterPort, true);
        return null;
      }
      default:
        return null;
    }
  }

  _buildSpiralSegment(tile, worldEnterPort, reversed = false) {
    const { x: cx, z: cz } = hexToWorld(tile.q, tile.r);
    const yTop = trackY(tile.baseHalf + 4);
    const yBot = trackY(tile.baseHalf);
    const rotRad = -tile.rot * (Math.PI / 3);
    const cosR = Math.cos(rotRad);
    const sinR = Math.sin(rotRad);

    const localPts = sampleSpiralLocalPoints(yTop, yBot, 0.52);
    if (reversed) localPts.reverse();

    const pts = localPts.map(p => new THREE.Vector3(
      cx + p.x * cosR + p.z * sinR,
      p.y,
      cz - p.x * sinR + p.z * cosR
    ));

    return new TrackSegment(pts, {
      kind: 'tile',
      tileId: tile.id,
      tileType: 'spiral',
      entryPort: worldEnterPort,
      exitPort: localToWorldDir(reversed ? 3 : 0, tile.rot),
      maxLateralAcc: 95.0
    });
  }
}
