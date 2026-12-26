import * as THREE from 'three';
import {
  BALL_R, BOARD_TOP_Y, GRAVITY, ROLL_INERTIA, ROLL_FRICTION, AIR_DRAG,
  MARBLE_COLORS, HEX_APOTHEM, PIECE_BY_ID
} from './config.js';
import {
  hexToWorld, worldToHex, trackY, dirAngle, localToWorldDir,
  worldToLocalDir, oppositeDir, getPortWorldPos
} from './hex.js';
import { buildMarbleMesh } from './meshes.js';
import { sound } from './audio.js';

const UP = new THREE.Vector3(0, 1, 0);
const TMP_POS = new THREE.Vector3();
const TMP_TAN = new THREE.Vector3();
const TMP_AXIS = new THREE.Vector3();
const TMP_QUAT = new THREE.Quaternion();

export class PhysicsEngine {
  constructor(world, scene, itemMeshes, connectorMeshes) {
    this.world = world;
    this.scene = scene;
    this.itemMeshes = itemMeshes;
    this.connectorMeshes = connectorMeshes;

    this.marbles = [];
    this.spawnQueue = [];
    this.particles = [];
    this.marbleGroup = new THREE.Group();
    this.particleGroup = new THREE.Group();
    this.scene.add(this.marbleGroup);
    this.scene.add(this.particleGroup);

    this.running = false;
    this.elapsed = 0;
    this.totalLaunched = 0;
    this.totalFinished = 0;
    this.nextMarbleId = 1;
    this.onStatsChange = null;
  }

  reset() {
    this.running = false;
    this.elapsed = 0;
    this.totalLaunched = 0;
    this.totalFinished = 0;
    this.spawnQueue = [];

    // Supprime les billes et particules existantes
    while (this.marbleGroup.children.length) {
      this.marbleGroup.remove(this.marbleGroup.children[0]);
    }
    while (this.particleGroup.children.length) {
      this.particleGroup.remove(this.particleGroup.children[0]);
    }
    this.marbles = [];
    this.particles = [];

    // Réarme toutes les tuiles
    for (const item of this.world.items.values()) {
      item.runtime = {};
      if (item.type === 'switch') {
        item.runtime.switchState = 0;
        const m = this.itemMeshes.get(item.id);
        if (m?.userData.animParts?.paddlePivot) {
          m.userData.animParts.paddlePivot.rotation.y = 0.45;
        }
      } else if (item.type === 'cannon') {
        item.runtime.fired = false;
        item.runtime.flashTimer = 0;
        item.runtime.waitingMarbles = [];
        // Pré-charge 2 billes chromées devant l'aimant
        const seg = this.world.buildTileSegment(item, localToWorldDir(3, item.rot));
        if (seg) {
          for (const frac of [0.64, 0.80]) {
            const p = new THREE.Vector3();
            seg.sampleAt(seg.length * frac, p);
            const mb = this._createMarble(p, 0xe2e8f0, 'waiting');
            mb.ownerTileId = item.id;
            item.runtime.waitingMarbles.push(mb);
          }
        }
      } else if (item.type === 'splash') {
        item.runtime.triggered = false;
        item.runtime.splashAnim = 0;
        item.runtime.waitingMarbles = [];
        // Pré-charge 3 billes sur les 3 branches de sortie (0, 2, 4)
        const dirs = [0, 2, 4];
        const colors = [0xe11d48, 0x2563eb, 0xf59e0b];
        dirs.forEach((ld, idx) => {
          const wd = localToWorldDir(ld, item.rot);
          const { x, z } = hexToWorld(item.q, item.r);
          const a = dirAngle(wd);
          const p = new THREE.Vector3(x + Math.cos(a) * 0.42, trackY(item.baseHalf), z + Math.sin(a) * 0.42);
          const mb = this._createMarble(p, colors[idx], 'waiting');
          mb.ownerTileId = item.id;
          mb.splashLocalDir = ld;
          item.runtime.waitingMarbles.push(mb);
        });
      } else if (item.type === 'trampoline') {
        item.runtime.bounceAnim = 0;
      } else if (item.type === 'transfer') {
        item.runtime.armPhase = 0;
        const m = this.itemMeshes.get(item.id);
        if (m?.userData.animParts?.arms) {
          m.userData.animParts.arms.forEach(arm => { arm.rotation.z = 0.42; });
        }
      } else if (item.type === 'start') {
        const count = item.meta.ballCount ?? 1;
        for (let i = 0; i < count; i++) {
          this.spawnQueue.push({
            time: i * 0.55,
            tileId: item.id,
            color: MARBLE_COLORS[(this.totalLaunched + i) % MARBLE_COLORS.length]
          });
        }
        this.totalLaunched += count;
      }
    }

    // Réarme tous les connecteurs (ponts et tyroliennes)
    for (const conn of this.world.connectors.values()) {
      conn.runtime = { fired: false, maxDeployed: 0, ballProgress: -1 };
      const cm = this.connectorMeshes.get(conn.id);
      if (conn.type === 'bridge' && cm?.userData.animParts?.slats) {
        for (const slat of cm.userData.animParts.slats) {
          slat.position.y = slat.userData.restY;
          slat.rotation.x = Math.sin(slat.userData.t * Math.PI) * 0.35;
        }
      } else if (conn.type === 'zipline' && cm?.userData.animParts?.carriage) {
        cm.userData.animParts.carriage.position.copy(cm.userData.animParts.topA);
      }
    }

    this._emitStats();
  }

  start() {
    if (this.elapsed === 0 && this.marbles.filter(m => m.state !== 'waiting').length === 0) {
      this.reset();
    }
    this.running = true;
  }

  pause() {
    this.running = false;
  }

  _createMarble(pos, color, state = 'track') {
    const mesh = buildMarbleMesh(color);
    mesh.position.copy(pos);
    this.marbleGroup.add(mesh);
    const marble = {
      id: this.nextMarbleId++,
      color,
      state,
      pos: pos.clone(),
      vel: new THREE.Vector3(),
      mesh,
      segment: null,
      s: 0,
      speed: 0,
      flippedThisSeg: false,
      ignoreTileId: null,
      ignoreTimer: 0,
      // États spéciaux
      vortexTileId: null,
      vortexR: 0,
      vortexAng: 0,
      vortexOmega: 0,
      transferTileId: null,
      transferT: 0,
      savedSpeed: 0,
      zipConnId: null,
      zipS: 0,
      zipSpeed: 0
    };
    this.marbles.push(marble);
    return marble;
  }

  _emitStats() {
    if (this.onStatsChange) {
      this.onStatsChange({
        finished: this.totalFinished,
        total: this.totalLaunched,
        active: this.marbles.filter(m => ['track', 'free', 'vortex', 'transfer', 'zipline'].includes(m.state)).length
      });
    }
  }

  getActiveMarbles() {
    return this.marbles.filter(m => ['track', 'free', 'vortex', 'transfer', 'zipline'].includes(m.state));
  }

  update(rawDt) {
    const dt = Math.min(rawDt, 0.05);
    this._updateVisualAnimations(dt);
    this._updateParticles(dt);

    if (!this.running) return;

    const subSteps = 4;
    const subDt = dt / subSteps;

    for (let step = 0; step < subSteps; step++) {
      this.elapsed += subDt;
      this._processSpawnQueue();

      for (const m of this.marbles) {
        if (m.ignoreTimer > 0) {
          m.ignoreTimer -= subDt;
          if (m.ignoreTimer <= 0) m.ignoreTileId = null;
        }
        switch (m.state) {
          case 'track': this._stepTrack(m, subDt); break;
          case 'free': this._stepFree(m, subDt); break;
          case 'vortex': this._stepVortex(m, subDt); break;
          case 'transfer': this._stepTransfer(m, subDt); break;
          case 'zipline': this._stepZipline(m, subDt); break;
        }
      }

      this._resolveCollisions();
    }

    // Synchronise les meshes 3D
    for (const m of this.marbles) {
      m.mesh.position.copy(m.pos);
    }
  }

  _processSpawnQueue() {
    for (let i = this.spawnQueue.length - 1; i >= 0; i--) {
      const ev = this.spawnQueue[i];
      if (this.elapsed >= ev.time) {
        this.spawnQueue.splice(i, 1);
        const tile = this.world.items.get(ev.tileId);
        if (!tile) continue;
        const seg = this.world.buildTileSegment(tile, localToWorldDir(3, tile.rot));
        if (!seg) continue;
        const p = new THREE.Vector3();
        seg.sampleAt(0, p);
        const mb = this._createMarble(p, ev.color, 'track');
        mb.segment = seg;
        mb.s = 0;
        mb.speed = 2.1; // Impulsion initiale du bouton de départ
        sound.place();
        this._emitStats();
      }
    }
  }

  _stepTrack(m, dt) {
    const seg = m.segment;
    if (!seg) { m.state = 'free'; return; }

    seg.sampleAt(m.s, TMP_POS, TMP_TAN);

    // Accélération physique réelle sur la pente + frottement de roulement
    let acc = -GRAVITY * TMP_TAN.y * ROLL_INERTIA;
    const horizFactor = Math.sqrt(Math.max(0, 1 - TMP_TAN.y * TMP_TAN.y));
    if (Math.abs(m.speed) > 0.005) {
      acc -= Math.sign(m.speed) * (ROLL_FRICTION * horizFactor + AIR_DRAG * m.speed * m.speed);
    } else if (Math.abs(acc) < ROLL_FRICTION * 0.6) {
      m.speed = 0;
      acc = 0;
    }

    // Attraction magnétique dans le Canon
    if (seg.meta.isCannonForward) {
      const tile = this.world.items.get(seg.meta.tileId);
      if (tile && !tile.runtime.fired && m.speed >= 0) {
        if (m.s > seg.length * 0.15 && m.s < seg.length * 0.55) {
          acc += 32.0; // Force d'attraction magnétique croissante
        }
        if (m.s >= seg.length * 0.42) {
          this._fireCannon(tile, seg, m);
          return;
        }
      }
    }

    m.speed += acc * dt;
    const ds = m.speed * dt;
    m.s += ds;

    // Aiguillage : bascule la palette une fois le centre franchi
    if (seg.meta.flipsSwitch && !m.flippedThisSeg && m.s > seg.length * 0.55) {
      const tile = this.world.items.get(seg.meta.tileId);
      if (tile) {
        tile.runtime.switchState = 1 - (tile.runtime.switchState ?? 0);
        m.flippedThisSeg = true;
        sound.switchClick();
      }
    }

    // Pont articulé : déploie les lamelles au passage
    if (seg.meta.kind === 'bridge') {
      const conn = this.world.connectors.get(seg.meta.connectorId);
      if (conn) {
        const prog = seg.meta.forward ? (m.s / seg.length) : (1 - m.s / seg.length);
        conn.runtime.ballProgress = prog;
        conn.runtime.maxDeployed = Math.max(conn.runtime.maxDeployed ?? 0, prog);
      }
    }

    // Vérification de déraillement par force centrifuge dans les virages serrés
    if (m.s > 0.14 && m.s < seg.length - 0.14) {
      const kappa = seg.curvatureAt(m.s);
      const aLat = m.speed * m.speed * kappa;
      if (aLat > seg.maxLateralAcc) {
        seg.sampleAt(m.s, m.pos, TMP_TAN);
        m.vel.copy(TMP_TAN).multiplyScalar(m.speed);
        m.vel.y += 1.2; // Petit saut réaliste par-dessus la bordure
        m.state = 'free';
        m.segment = null;
        m.ignoreTileId = seg.meta.tileId ?? null;
        m.ignoreTimer = 0.22;
        sound.bounce();
        return;
      }
    }

    // Rotation visuelle réaliste de la bille
    if (Math.abs(ds) > 1e-5) {
      TMP_AXIS.crossVectors(UP, TMP_TAN);
      if (TMP_AXIS.lengthSq() > 1e-6) {
        TMP_AXIS.normalize();
        TMP_QUAT.setFromAxisAngle(TMP_AXIS, ds / BALL_R);
        m.mesh.quaternion.premultiply(TMP_QUAT);
      }
    }

    // Fin de segment vers l'avant
    if (m.s >= seg.length) {
      this._handleSegmentExitForward(m, seg);
      return;
    }

    // Retour en arrière (bille n'ayant pas assez d'élan sur une montée)
    if (m.s < 0 && m.speed < 0) {
      this._handleSegmentExitBackward(m, seg);
      return;
    }

    seg.sampleAt(m.s, m.pos, TMP_TAN);
    m.vel.copy(TMP_TAN).multiplyScalar(m.speed);
  }

  _fireCannon(tile, seg, incomingMarble) {
    tile.runtime.fired = true;
    tile.runtime.flashTimer = 0.35;
    sound.cannon();

    // La bille entrante reste collée derrière l'aimant
    seg.sampleAt(seg.length * 0.36, incomingMarble.pos);
    incomingMarble.state = 'locked';
    incomingMarble.speed = 0;
    incomingMarble.segment = null;

    // Éjecte la bille de tête à grande vitesse !
    const waiting = tile.runtime.waitingMarbles || [];
    const front = waiting[waiting.length - 1];
    if (front) {
      front.state = 'track';
      front.segment = seg;
      front.s = seg.length * 0.80;
      front.speed = 11.4;
      front.flippedThisSeg = false;
      this.totalLaunched += 0; // Déjà compté dans la logique globale ou bille bonus
      this._spawnSparks(front.pos, 0xfef08a, 10);
      this._emitStats();
    }
  }

  _triggerSplash(tile, incomingMarble) {
    if (tile.runtime.triggered) {
      incomingMarble.state = 'locked';
      return;
    }
    tile.runtime.triggered = true;
    tile.runtime.splashAnim = 1.0;
    sound.splash();

    const { x, z } = hexToWorld(tile.q, tile.r);
    incomingMarble.pos.set(x, trackY(tile.baseHalf) + 0.05, z);
    incomingMarble.state = 'locked';
    incomingMarble.segment = null;
    this._spawnSparks(incomingMarble.pos, 0x6dc21d, 14);

    // Libère les 3 billes dans les 3 directions (0, 2, 4)
    const waiting = tile.runtime.waitingMarbles || [];
    for (const wm of waiting) {
      const seg = this.world.buildTileSegment(tile, localToWorldDir(3, tile.rot), wm.splashLocalDir);
      if (seg) {
        wm.state = 'track';
        wm.segment = seg;
        wm.s = seg.length * 0.45;
        wm.speed = 4.2;
        wm.flippedThisSeg = false;
        this.totalLaunched += 1;
      }
    }
    // Compense la bille entrante qui reste dans le hub du Splash
    this.totalLaunched = Math.max(this.totalFinished, this.totalLaunched - 1);
    this._emitStats();
  }

  _triggerTrampoline(tile, marble) {
    sound.trampoline();
    tile.runtime.bounceAnim = 1.0;
    const { x, z } = hexToWorld(tile.q, tile.r);
    const y0 = trackY(tile.baseHalf) + 0.06;
    const wd = localToWorldDir(0, tile.rot);
    const a = dirAngle(wd);

    // Vitesse calibrée pour franchir 1 hexagone vide et retomber sur la tuile à 2 hexagones
    const inSpeed = Math.min(8, Math.hypot(marble.vel.x, marble.vel.z) || Math.abs(marble.speed));
    const vh = 3.85 + Math.min(0.45, inSpeed * 0.04);
    const vy = 6.35 + Math.min(0.45, inSpeed * 0.03);

    marble.pos.set(x, y0, z);
    marble.vel.set(Math.cos(a) * vh, vy, Math.sin(a) * vh);
    marble.state = 'free';
    marble.segment = null;
    marble.ignoreTileId = tile.id;
    marble.ignoreTimer = 0.25;
    this._spawnSparks(marble.pos, 0x22c55e, 8);
  }

  _handleSegmentExitForward(m, seg) {
    seg.sampleAt(seg.length, m.pos, TMP_TAN);

    // Événements spéciaux en bout de segment interne d'une tuile
    if (seg.meta.finishesAtEnd) {
      this._finishMarble(m);
      return;
    }
    if (seg.meta.dropsAtEnd) {
      const tile = this.world.items.get(seg.meta.tileId);
      const { x, z } = hexToWorld(tile.q, tile.r);
      m.pos.set(x, trackY(tile.baseHalf) - 0.08, z);
      m.vel.set(0, -1.0, 0);
      m.state = 'free';
      m.segment = null;
      m.ignoreTileId = tile.id;
      m.ignoreTimer = 0.22;
      return;
    }
    if (seg.meta.entersVortex) {
      const tile = this.world.items.get(seg.meta.tileId);
      const { x, z } = hexToWorld(tile.q, tile.r);
      m.state = 'vortex';
      m.segment = null;
      m.vortexTileId = tile.id;
      m.vortexR = Math.max(0.55, Math.hypot(m.pos.x - x, m.pos.z - z));
      m.vortexAng = Math.atan2(m.pos.z - z, m.pos.x - x);
      m.vortexOmega = Math.max(5.5, Math.min(11, Math.abs(m.speed) / m.vortexR + 2.5));
      return;
    }
    if (seg.meta.triggersSplash) {
      const tile = this.world.items.get(seg.meta.tileId);
      this._triggerSplash(tile, m);
      return;
    }
    if (seg.meta.triggersTrampoline) {
      const tile = this.world.items.get(seg.meta.tileId);
      this._triggerTrampoline(tile, m);
      return;
    }
    if (seg.meta.entersTransfer) {
      m.state = 'transfer';
      m.segment = null;
      m.transferTileId = seg.meta.tileId;
      m.transferT = 0;
      m.savedSpeed = Math.abs(m.speed);
      sound.transfer();
      return;
    }

    // Transition vers la pièce suivante
    if (seg.meta.kind === 'tile') {
      const tile = this.world.items.get(seg.meta.tileId);
      const exitPort = seg.meta.exitPort;
      if (tile && exitPort !== null && exitPort !== undefined) {
        if (this._tryEnterNextFromTilePort(m, tile, exitPort, m.speed, TMP_TAN)) return;
      }
    } else {
      // Sortie d'un connecteur (rail / pont) vers la tuile cible
      const nextTile = this.world.items.get(seg.meta.exitTileId);
      if (nextTile) {
        // Si une tyrolienne part de cette tuile dans la même direction, vérifier si on traverse d'abord
        const nextSeg = this.world.buildTileSegment(nextTile, seg.meta.exitPort);
        if (nextSeg) {
          m.segment = nextSeg;
          m.s = 0.001;
          m.flippedThisSeg = false;
          return;
        }
      }
    }

    // Extrémité ouverte : bascule en trajectoire balistique 3D libre !
    m.vel.copy(TMP_TAN).multiplyScalar(m.speed);
    m.state = 'free';
    m.segment = null;
    m.ignoreTileId = seg.meta.tileId ?? null;
    m.ignoreTimer = 0.16;
  }

  _handleSegmentExitBackward(m, seg) {
    seg.sampleAt(0, m.pos, TMP_TAN);
    const backSpeed = Math.abs(m.speed);

    if (seg.meta.kind === 'tile') {
      const tile = this.world.items.get(seg.meta.tileId);
      const entryPort = seg.meta.entryPort;
      if (tile && entryPort !== null && entryPort !== undefined) {
        if (this._tryEnterNextFromTilePort(m, tile, entryPort, backSpeed, TMP_TAN.clone().negate())) return;
      }
    } else {
      const prevTile = this.world.items.get(seg.meta.entryTileId);
      if (prevTile) {
        const nextSeg = this.world.buildTileSegment(prevTile, seg.meta.entryPort);
        if (nextSeg) {
          m.segment = nextSeg;
          m.s = 0.001;
          m.speed = backSpeed;
          m.flippedThisSeg = false;
          return;
        }
      }
    }

    m.vel.copy(TMP_TAN).multiplyScalar(m.speed);
    m.state = 'free';
    m.segment = null;
    m.ignoreTileId = seg.meta.tileId ?? null;
    m.ignoreTimer = 0.16;
  }

  _tryEnterNextFromTilePort(m, tile, exitPort, outSpeed, outTan) {
    // 1. Connecteur attaché au port (Rail, Pont ou Tyrolienne)
    const connHit = this.world.findConnectorAt(tile.id, exitPort);
    if (connHit) {
      const { conn, forward } = connHit;
      if (conn.type === 'zipline') {
        if (forward && !conn.runtime.fired) {
          m.state = 'zipline';
          m.segment = null;
          m.zipConnId = conn.id;
          m.zipS = 0;
          m.zipSpeed = Math.max(1.8, outSpeed * 0.55);
          conn.runtime.fired = true;
          sound.zipline();
          return true;
        }
      } else {
        const nextSeg = this.world.buildConnectorSegment(conn, forward);
        if (nextSeg) {
          m.segment = nextSeg;
          m.s = 0.001;
          m.speed = outSpeed;
          m.flippedThisSeg = false;
          return true;
        }
      }
    }

    // 2. Tuile directement adjacente au même niveau
    const adj = this.world.findAdjacentTileAt(tile, exitPort);
    if (adj) {
      const nextSeg = this.world.buildTileSegment(adj.tile, adj.enterPort);
      if (nextSeg) {
        m.segment = nextSeg;
        m.s = 0.001;
        m.speed = outSpeed;
        m.flippedThisSeg = false;
        return true;
      }
    }

    // 3. Vérifier s'il y a une tyrolienne ancrée sur cette tuile dans un autre port (cas d'arrivée directe)
    for (const conn of this.world.connectors.values()) {
      if (conn.type === 'zipline' && conn.fromTileId === tile.id && !conn.runtime.fired) {
        m.state = 'zipline';
        m.segment = null;
        m.zipConnId = conn.id;
        m.zipS = 0;
        m.zipSpeed = Math.max(1.8, outSpeed * 0.55);
        conn.runtime.fired = true;
        sound.zipline();
        return true;
      }
    }

    return false;
  }

  _stepVortex(m, dt) {
    const tile = this.world.items.get(m.vortexTileId);
    if (!tile) { m.state = 'free'; return; }
    const { x, z } = hexToWorld(tile.q, tile.r);

    m.vortexR -= 0.44 * dt;
    m.vortexOmega = Math.min(18, 3.6 / Math.max(0.18, m.vortexR));
    m.vortexAng += m.vortexOmega * dt;

    const y = trackY(tile.baseHalf) + Math.max(0, (m.vortexR - 0.22)) * 0.26;
    m.pos.set(
      x + Math.cos(m.vortexAng) * Math.max(0, m.vortexR),
      y,
      z + Math.sin(m.vortexAng) * Math.max(0, m.vortexR)
    );

    // Chute centrale au fond du tourbillon
    if (m.vortexR <= 0.20) {
      m.pos.set(x, trackY(tile.baseHalf) - 0.1, z);
      m.vel.set(0, -1.3, 0);
      m.state = 'free';
      m.ignoreTileId = tile.id;
      m.ignoreTimer = 0.24;
    }
  }

  _stepTransfer(m, dt) {
    const tile = this.world.items.get(m.transferTileId);
    if (!tile) { m.state = 'free'; return; }

    m.transferT += dt * 1.12;
    tile.runtime.armPhase = m.transferT;

    const { x: cx, z: cz } = hexToWorld(tile.q, tile.r);
    const yBase = trackY(tile.baseHalf);
    const rotRad = -tile.rot * (Math.PI / 3);
    const cosR = Math.cos(rotRad);
    const sinR = Math.sin(rotRad);

    // Trajectoire en 3 petits bonds portés par les 3 bras basculants
    const t = Math.min(1, m.transferT);
    const lx = -HEX_APOTHEM + t * (2 * HEX_APOTHEM);
    const hop = Math.abs(Math.sin(t * Math.PI * 3)) * 0.26;
    const ly = yBase + 0.08 + hop;

    m.pos.set(cx + lx * cosR, ly, cz - lx * sinR);

    if (m.transferT >= 1.0) {
      tile.runtime.armPhase = 0;
      const exitPort = localToWorldDir(0, tile.rot);
      const exitSpeed = Math.max(m.savedSpeed, 3.6);
      const a = dirAngle(exitPort);
      const outTan = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      m.state = 'track';
      if (!this._tryEnterNextFromTilePort(m, tile, exitPort, exitSpeed, outTan)) {
        m.state = 'free';
        m.vel.copy(outTan).multiplyScalar(exitSpeed);
        m.ignoreTileId = tile.id;
        m.ignoreTimer = 0.16;
      }
    }
  }

  _stepZipline(m, dt) {
    const conn = this.world.connectors.get(m.zipConnId);
    const cm = this.connectorMeshes.get(m.zipConnId);
    if (!conn || !cm?.userData.animParts) { m.state = 'free'; return; }

    const { carriage, topA, topB, towerH } = cm.userData.animParts;
    const cableVec = new THREE.Vector3().subVectors(topB, topA);
    const cableLen = Math.max(0.1, cableVec.length());
    const cableDir = cableVec.clone().normalize();

    const slopeSin = Math.max(0.2, -cableDir.y);
    m.zipSpeed += (GRAVITY * slopeSin * 0.68 - 0.18 * m.zipSpeed) * dt;
    m.zipS += m.zipSpeed * dt;

    const frac = Math.min(1, m.zipS / cableLen);
    carriage.position.lerpVectors(topA, topB, frac);
    m.pos.copy(carriage.position);
    m.pos.y -= (towerH - 0.04);

    if (frac >= 1.0) {
      const toTile = this.world.items.get(conn.toTileId);
      const outSpeed = Math.max(3.8, m.zipSpeed * 0.95);
      if (toTile) {
        const nextSeg = this.world.buildTileSegment(toTile, conn.toPort);
        if (nextSeg) {
          m.state = 'track';
          m.segment = nextSeg;
          m.s = 0.01;
          m.speed = outSpeed;
          m.flippedThisSeg = false;
          sound.place();
          return;
        }
        // Si la tuile d'arrivée est un trampoline / arrivée / splash etc.
        if (toTile.type === 'trampoline') {
          this._triggerTrampoline(toTile, m);
          return;
        }
        if (toTile.type === 'finish') {
          this._finishMarble(m);
          return;
        }
      }
      const a = dirAngle(conn.fromPort);
      m.state = 'free';
      m.vel.set(Math.cos(a) * outSpeed, 0, Math.sin(a) * outSpeed);
    }
  }

  _stepFree(m, dt) {
    m.vel.y -= GRAVITY * dt;
    m.pos.addScaledVector(m.vel, dt);

    // Vérifie si la bille retombe sur une tuile
    const { q, r } = worldToHex(m.pos.x, m.pos.z);
    const tiles = this.world.getTilesInColumn(q, r);
    const { x: hx, z: hz } = hexToWorld(q, r);
    const horizDist = Math.hypot(m.pos.x - hx, m.pos.z - hz);

    if (horizDist < HEX_APOTHEM * 0.92 && m.vel.y <= 0.8) {
      // Parcourt du haut vers le bas
      for (let i = tiles.length - 1; i >= 0; i--) {
        const tile = tiles[i];
        if (tile.id === m.ignoreTileId) continue;
        const ty = trackY(tile.baseHalf);
        if (m.pos.y <= ty + 0.28 && m.pos.y >= ty - 0.24) {
          if (this._catchMarbleOnTile(m, tile, horizDist)) return;
        }
      }
    }

    // Rebond sur le plateau de base
    const distFromOrigin = Math.hypot(m.pos.x, m.pos.z);
    if (distFromOrigin < 12.6 && m.pos.y <= BOARD_TOP_Y + BALL_R && m.pos.y > BOARD_TOP_Y - 0.4) {
      m.pos.y = BOARD_TOP_Y + BALL_R;
      if (m.vel.y < -1.1) {
        m.vel.y = -m.vel.y * 0.44;
        sound.bounce();
      } else {
        m.vel.y = 0;
      }
      // Frottement sur le plateau plat
      const damp = Math.max(0, 1 - 1.9 * dt);
      m.vel.x *= damp;
      m.vel.z *= damp;
    }

    // Hors du monde
    if (m.pos.y < -10) {
      m.state = 'lost';
      m.mesh.visible = false;
      this._emitStats();
    }
  }

  _catchMarbleOnTile(m, tile, horizDist) {
    if (tile.type === 'freefall' && horizDist < 0.34) {
      return false; // Passe directement par le trou central
    }
    if (tile.type === 'trampoline') {
      this._triggerTrampoline(tile, m);
      return true;
    }
    if (tile.type === 'splash') {
      this._triggerSplash(tile, m);
      return true;
    }
    if (tile.type === 'finish') {
      this._finishMarble(m);
      return true;
    }
    if (tile.type === 'vortex') {
      const { x, z } = hexToWorld(tile.q, tile.r);
      m.state = 'vortex';
      m.vortexTileId = tile.id;
      m.vortexR = Math.max(0.38, Math.min(0.75, horizDist));
      m.vortexAng = Math.atan2(m.pos.z - z, m.pos.x - x);
      m.vortexOmega = 6.5;
      return true;
    }

    // Capture intelligente sur une piste standard (ex: réception de trampoline ou chute libre)
    const def = PIECE_BY_ID[tile.type];
    if (!def || !def.ports || def.ports.length === 0) return false;

    const hSpeed = Math.hypot(m.vel.x, m.vel.z);
    const energySpeed = Math.max(2.6, Math.min(7.5, hSpeed * 0.85 + Math.abs(m.vel.y) * 0.32));

    // Choisit le port d'entrée le mieux aligné avec la direction d'arrivée
    let bestPort = localToWorldDir(def.ports[0], tile.rot);
    if (hSpeed > 0.35) {
      let bestDot = -Infinity;
      const inDirX = -m.vel.x / hSpeed;
      const inDirZ = -m.vel.z / hSpeed;
      for (const lp of def.ports) {
        const wp = localToWorldDir(lp, tile.rot);
        const a = dirAngle(wp);
        const dot = Math.cos(a) * inDirX + Math.sin(a) * inDirZ;
        if (dot > bestDot) {
          bestDot = dot;
          bestPort = wp;
        }
      }
    } else if (def.ports.includes(3)) {
      bestPort = localToWorldDir(3, tile.rot);
    }

    const seg = this.world.buildTileSegment(tile, bestPort);
    if (!seg) return false;

    m.state = 'track';
    m.segment = seg;
    m.s = seg.length * 0.45;
    m.speed = energySpeed;
    m.flippedThisSeg = false;
    sound.place();
    return true;
  }

  _finishMarble(m) {
    m.state = 'finished';
    m.speed = 0;
    m.segment = null;
    this.totalFinished += 1;
    sound.finish();
    this._spawnSparks(m.pos, 0x6dc21d, 22);
    this._emitStats();
  }

  _resolveCollisions() {
    const active = this.marbles.filter(m => m.state === 'track' || m.state === 'free');
    const minDist = BALL_R * 2;
    const minDistSq = minDist * minDist;

    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        const a = active[i];
        const b = active[j];
        const dSq = a.pos.distanceToSquared(b.pos);
        if (dSq >= minDistSq || dSq < 1e-8) continue;

        // Collision élastique 1D sur le même segment
        if (a.state === 'track' && b.state === 'track' &&
            a.segment?.meta.tileId === b.segment?.meta.tileId &&
            a.segment?.meta.connectorId === b.segment?.meta.connectorId) {
          const diff = b.s - a.s;
          const relV = b.speed - a.speed;
          if (diff * relV < 0) {
            const e = 0.85;
            const avg = (a.speed + b.speed) * 0.5;
            const halfDiff = (a.speed - b.speed) * 0.5 * e;
            a.speed = avg - halfDiff;
            b.speed = avg + halfDiff;
            sound.collide();
          }
          const push = (minDist - Math.abs(diff)) * 0.5;
          if (diff >= 0) { a.s -= push; b.s += push; }
          else { a.s += push; b.s -= push; }
        } else if (a.state === 'free' && b.state === 'free') {
          // Collision élastique 3D libre
          const dist = Math.sqrt(dSq);
          const n = new THREE.Vector3().subVectors(b.pos, a.pos).divideScalar(dist);
          const relVel = new THREE.Vector3().subVectors(b.vel, a.vel).dot(n);
          if (relVel < 0) {
            const imp = -(1 + 0.8) * relVel * 0.5;
            a.vel.addScaledVector(n, -imp);
            b.vel.addScaledVector(n, imp);
            sound.collide();
          }
          const pen = (minDist - dist) * 0.5;
          a.pos.addScaledVector(n, -pen);
          b.pos.addScaledVector(n, pen);
        }
      }
    }
  }

  _spawnSparks(origin, colorHex, count = 12) {
    const geo = new THREE.BoxGeometry(0.06, 0.06, 0.06);
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(origin);
      this.particleGroup.add(mesh);
      const a = Math.random() * Math.PI * 2;
      const spd = 1.2 + Math.random() * 2.8;
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(a) * spd, 2.2 + Math.random() * 3.0, Math.sin(a) * spd),
        life: 0.55 + Math.random() * 0.4
      });
    }
  }

  _updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particleGroup.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= GRAVITY * 0.6 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += 6 * dt;
      p.mesh.rotation.y += 5 * dt;
      const sc = Math.max(0.01, p.life);
      p.mesh.scale.setScalar(sc);
    }
  }

  _updateVisualAnimations(dt) {
    for (const item of this.world.items.values()) {
      const mesh = this.itemMeshes.get(item.id);
      const parts = mesh?.userData.animParts;
      if (!parts) continue;

      if (item.type === 'switch' && parts.paddlePivot) {
        const target = (item.runtime.switchState ?? 0) === 0 ? 0.45 : -0.45;
        parts.paddlePivot.rotation.y += (target - parts.paddlePivot.rotation.y) * Math.min(1, dt * 16);
      }
      if (item.type === 'cannon' && parts.flash) {
        if ((item.runtime.flashTimer ?? 0) > 0) {
          item.runtime.flashTimer -= dt;
          const k = Math.max(0, item.runtime.flashTimer / 0.35);
          parts.flash.material.opacity = k;
          parts.flash.scale.setScalar(1 + (1 - k) * 1.4);
        } else {
          parts.flash.material.opacity = 0;
        }
      }
      if (item.type === 'trampoline' && parts.net) {
        if ((item.runtime.bounceAnim ?? 0) > 0) {
          item.runtime.bounceAnim = Math.max(0, item.runtime.bounceAnim - dt * 3.2);
          const osc = Math.sin(item.runtime.bounceAnim * Math.PI * 4) * item.runtime.bounceAnim * 0.14;
          parts.net.position.y = -osc;
        } else {
          parts.net.position.y = 0;
        }
      }
      if (item.type === 'transfer' && parts.arms) {
        const p = item.runtime.armPhase ?? 0;
        parts.arms.forEach((arm, idx) => {
          const local = Math.max(0, Math.min(1, (p * 3) - idx));
          const targetZ = p > 0 ? (0.42 - local * 0.95) : 0.42;
          arm.rotation.z += (targetZ - arm.rotation.z) * Math.min(1, dt * 14);
        });
      }
    }

    // Déploiement des lamelles du Pont (Obstacle)
    for (const conn of this.world.connectors.values()) {
      if (conn.type !== 'bridge') continue;
      const cm = this.connectorMeshes.get(conn.id);
      const slats = cm?.userData.animParts?.slats;
      if (!slats) continue;
      const maxDep = conn.runtime.maxDeployed ?? 0;
      for (const slat of slats) {
        const active = maxDep >= slat.userData.t - 0.12;
        const targetY = active ? slat.userData.flatY : slat.userData.restY;
        const targetRx = active ? 0 : Math.sin(slat.userData.t * Math.PI) * 0.35;
        slat.position.y += (targetY - slat.position.y) * Math.min(1, dt * 15);
        slat.rotation.x += (targetRx - slat.rotation.x) * Math.min(1, dt * 15);
      }
    }
  }
}
