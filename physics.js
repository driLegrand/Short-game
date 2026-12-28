import * as THREE from 'three';
import {
  BALL_R, BOARD_TOP_Y, GRAVITY, ROLL_INERTIA, C_RR, MU_CURVE, AIR_DRAG, JOINT_KEEP, START_LAUNCH_SPEED,
  MARBLE_COLORS, HEX_APOTHEM, PIECE_BY_ID
} from './config.js';
import {
  hexToWorld, worldToHex, trackY, dirAngle, localToWorldDir
} from './hex.js';
import {
  buildMarbleMesh, VORTEX_R_HOLE, VORTEX_R_ENTRY, vortexSurfaceYOffset, vortexSurfaceSlope
} from './meshes.js';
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
        item.runtime.secondFired = false;
        item.runtime.flashTimer = 0;
        item.runtime.waitingMarbles = [];
        // Pré-charge 2 billes en acier alignées exactement devant l'aimant (s = 1.10 et 1.37)
        const seg = this.world.buildTileSegment(item, localToWorldDir(3, item.rot));
        if (seg) {
          for (const sPos of [1.10, 1.37]) {
            const p = new THREE.Vector3();
            seg.sampleAt(sPos, p);
            const mb = this._createMarble(p, 0xe2e8f0, 'waiting');
            mb.ownerTileId = item.id;
            mb.cannonS = sPos;
            item.runtime.waitingMarbles.push(mb);
          }
        }
      } else if (item.type === 'splash') {
        item.runtime.triggered = false;
        item.runtime.splashAnim = 0;
        item.runtime.waitingMarbles = [];
        // Pré-charge 3 billes à distance exacte r = 0.38 sur les 3 branches (0, 2, 4) -> zéro téléportation au départ !
        const dirs = [0, 2, 4];
        const colors = [0xe11d48, 0x2563eb, 0xf59e0b];
        dirs.forEach((ld, idx) => {
          const wd = localToWorldDir(ld, item.rot);
          const { x, z } = hexToWorld(item.q, item.r);
          const a = dirAngle(wd);
          const p = new THREE.Vector3(x + Math.cos(a) * 0.38, trackY(item.baseHalf), z + Math.sin(a) * 0.38);
          const mb = this._createMarble(p, colors[idx], 'waiting');
          mb.ownerTileId = item.id;
          mb.splashLocalDir = ld;
          mb.splashStartS = 0.38;
          item.runtime.waitingMarbles.push(mb);
        });
      } else if (item.type === 'trampoline') {
        item.runtime.bounceAnim = 0;
      } else if (item.type === 'transfer') {
        item.runtime.cradleAngle = 0.48;
        item.runtime.activeMarbleId = null;
        const m = this.itemMeshes.get(item.id);
        if (m?.userData.animParts?.cradlePivot) {
          m.userData.animParts.cradlePivot.rotation.z = 0.48;
        }
      } else if (item.type === 'finish') {
        item.runtime.finishedCount = 0;
      } else if (item.type === 'start') {
        item.runtime.launched = false;
        item.runtime.waitingMarbles = [];
        const m = this.itemMeshes.get(item.id);
        if (m?.userData.animParts?.plunger) {
          m.userData.animParts.plunger.position.y = m.userData.animParts.restY;
        }

        // Détermine les emplacements (0, 2, 4) connectés à une piste ou tuile adjacente
        const allBays = [0, 2, 4];
        const connectedBays = allBays.filter(ld => {
          const wd = localToWorldDir(ld, item.rot);
          return !!(this.world.findConnectorAt(item.id, wd) || this.world.findAdjacentTileAt(item, wd));
        });

        // Mode Auto (par défaut) : charge toutes les sorties connectées (ou les 3 si rien n'est encore relié)
        let baysToLoad;
        const requested = item.meta.ballCount;
        if (!requested || requested === 'auto') {
          baysToLoad = connectedBays.length > 0 ? connectedBays : allBays;
        } else {
          const pool = connectedBays.length >= requested ? connectedBays : allBays;
          baysToLoad = pool.slice(0, Math.min(3, requested));
        }

        // Place visiblement les billes dans leurs 3 alvéoles du bloc Départ (prêtes à partir en même temps !)
        const startColors = [0xd8dee9, 0xe11d48, 0x2563eb];
        baysToLoad.forEach((ld, idx) => {
          const seg = this.world.buildTileSegment(item, localToWorldDir(3, item.rot), ld);
          if (!seg) return;
          const p = new THREE.Vector3();
          seg.sampleAt(0.40, p);
          const mb = this._createMarble(p, startColors[idx % startColors.length], 'waiting');
          mb.ownerTileId = item.id;
          mb.startLocalDir = ld;
          item.runtime.waitingMarbles.push(mb);
        });

        this.spawnQueue.push({ time: 0.0, tileId: item.id });
        this.totalLaunched += item.runtime.waitingMarbles.length;
      }
    }

    // Réarme tous les connecteurs (ponts et tyroliennes)
    for (const conn of this.world.connectors.values()) {
      conn.runtime = {
        fired: false,
        emptyRelease: false,
        emptyS: 0,
        emptySpeed: 0,
        deployed: false,
        deployProgress: 0,
        maxDeployed: 0,
        ballProgress: -1
      };
      const cm = this.connectorMeshes.get(conn.id);
      if (conn.type === 'bridge' && cm?.userData.animParts?.slats) {
        for (const slat of cm.userData.animParts.slats) {
          slat.position.y = slat.userData.restY;
          slat.rotation.x = slat.userData.restRx ?? 0;
          if (slat.userData.trussPivot) {
            slat.userData.trussPivot.rotation.x = slat.userData.trussRestRx ?? 0;
          }
        }
        const trig = cm.userData.animParts.triggerPivot || cm.userData.animParts.triggerFlap;
        if (trig) {
          trig.rotation.x = 0;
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
      // États spéciaux physiques
      vortexTileId: null,
      vortexR: 0,
      vortexAng: 0,
      vortexVr: 0,
      vortexVTheta: 0,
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
      this._stepEmptyZiplines(subDt);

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
        if (!tile || tile.runtime.launched) continue;
        tile.runtime.launched = true;

        // Libération SIMULTANÉE de toutes les billes posées dans le bloc Départ (zéro téléportation)
        const waiting = tile.runtime.waitingMarbles || [];
        for (const mb of waiting) {
          const seg = this.world.buildTileSegment(tile, localToWorldDir(3, tile.rot), mb.startLocalDir);
          if (!seg) continue;
          mb.state = 'track';
          mb.segment = seg;
          mb.s = 0.40;
          seg.sampleAt(mb.s, mb.pos, TMP_TAN);
          mb.speed = START_LAUNCH_SPEED;
          mb.vel.copy(TMP_TAN).multiplyScalar(START_LAUNCH_SPEED);
          mb.flippedThisSeg = false;
        }
        sound.place();
        this._emitStats();
      }
    }
  }

  // Si une bille trop rapide bouscule une nacelle de tyrolienne sans s'y accrocher, la nacelle glisse seule
  _stepEmptyZiplines(dt) {
    for (const conn of this.world.connectors.values()) {
      if (conn.type !== 'zipline' || !conn.runtime.emptyRelease) continue;
      const cm = this.connectorMeshes.get(conn.id);
      if (!cm?.userData.animParts) continue;
      const { carriage, topA, topB } = cm.userData.animParts;
      const cableVec = new THREE.Vector3().subVectors(topB, topA);
      const cableLen = Math.max(0.1, cableVec.length());
      const slopeSin = Math.max(0.05, -cableVec.y / cableLen);

      conn.runtime.emptySpeed += (GRAVITY * slopeSin * 0.72 - 0.14 * conn.runtime.emptySpeed) * dt;
      conn.runtime.emptyS += conn.runtime.emptySpeed * dt;
      const frac = Math.min(1, conn.runtime.emptyS / cableLen);
      carriage.position.lerpVectors(topA, topB, frac);
      if (frac >= 1) conn.runtime.emptyRelease = false;
    }
  }

  _stepTrack(m, dt) {
    const seg = m.segment;
    if (!seg) { m.state = 'free'; return; }

    seg.sampleAt(m.s, TMP_POS, TMP_TAN);

    // Physique réelle issue de la littérature :
    // - Résistance au roulement acier/ABS en rainure : (5/7) · C_rr · g · cos(θ)
    // - Frottement contre paroi courbe/spirale (Rod Cross, 2025) : (5/7) · μ_curve · (v²·κ)
    // - Traînée aérodynamique sphère acier (Cd ≈ 0,47) : AIR_DRAG · v²
    const kappaLocal = (m.s > 0.08 && m.s < seg.length - 0.08) ? seg.curvatureAt(m.s) : 0;
    const aLatLocal = m.speed * m.speed * kappaLocal;
    const aGrav = -GRAVITY * TMP_TAN.y * ROLL_INERTIA;
    const horizFactor = Math.sqrt(Math.max(0, 1 - TMP_TAN.y * TMP_TAN.y));
    const aStaticRoll = ROLL_INERTIA * C_RR * GRAVITY * horizFactor;
    let acc = aGrav;
    if (Math.abs(m.speed) > 0.015) {
      const aFric = ROLL_INERTIA * (C_RR * GRAVITY * horizFactor + MU_CURVE * aLatLocal) + AIR_DRAG * m.speed * m.speed;
      acc = aGrav - Math.sign(m.speed) * aFric;
    } else if (Math.abs(aGrav) <= aStaticRoll) {
      m.speed = 0;
      acc = 0;
    }

    // Physique réelle du Canon magnétique :
    // Boîtier aimant centré à s = 0.786 (s ∈ [0.606, 0.966]).
    // Zone arrière (s < 0.62) : arrivée des billes. Zone avant (s >= 0.95) : billes propulsées librement vers l'avant !
    if (seg.meta.tileType === 'cannon') {
      const tile = this.world.items.get(seg.meta.tileId);
      if (tile) {
        if (seg.meta.isCannonForward && m.speed >= 0 && m.s < 0.62) {
          if (!tile.runtime.fired) {
            if (m.s > 0.12 && m.s < 0.48) {
              const dist = Math.max(0.06, 0.54 - m.s);
              acc += Math.min(58.0, 1.4 / (dist * dist + 0.04));
            }
            if (m.s >= 0.48) {
              this._fireCannon(tile, seg, m);
              return;
            }
          } else if (!tile.runtime.secondFired) {
            // 2e bille arrivant derrière la 1re bille collée (s = 0.48) : contact à s = 0.21 -> pendule de Newton !
            if (m.s >= 0.21) {
              this._fireCannonSecondary(tile, seg, m);
              return;
            }
          } else if (m.s >= 0.08) {
            // Canon déjà vidé (2 billes collées à l'arrière) : rebond élastique
            m.s = 0.08;
            m.speed = -Math.abs(m.speed) * 0.70;
            sound.collide();
          }
        } else if (!seg.meta.isCannonForward && m.speed > 0 && m.s < 0.85) {
          // Entrée à contresens par l'avant du canon : rebond sur les billes ou l'aimant
          const frontOccupiedS = !tile.runtime.fired ? 1.37 : (!tile.runtime.secondFired ? 1.10 : 0.96);
          const barrierS = Math.max(0.10, seg.length - frontOccupiedS - BALL_R * 1.8);
          if (m.s >= barrierS) {
            m.s = barrierS;
            m.speed = -Math.abs(m.speed) * 0.75;
            sound.collide();
          }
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

    // Déraillement réaliste par force centrifuge (Virage 120°, Spirale, etc.)
    if (m.s > 0.14 && m.s < seg.length - 0.14) {
      if (aLatLocal > seg.maxLateralAcc) {
        seg.sampleAt(m.s, m.pos, TMP_TAN);
        m.vel.copy(TMP_TAN).multiplyScalar(m.speed);
        m.vel.y += 1.1;
        m.state = 'free';
        m.segment = null;
        m.ignoreTileId = seg.meta.tileId ?? null;
        m.ignoreTimer = 0.24;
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

    if (m.s >= seg.length) {
      this._handleSegmentExitForward(m, seg);
      return;
    }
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

    const vIn = Math.abs(incomingMarble.speed);
    // La bille entrante s'arrête exactement contre la face arrière de l'aimant (s = 0.48)
    seg.sampleAt(0.48, incomingMarble.pos);
    incomingMarble.s = 0.48;
    incomingMarble.state = 'locked';
    incomingMarble.speed = 0;
    incomingMarble.segment = null;

    // Éjecte la bille de tête depuis sa position exacte devant l'aimant (s = 1.37) vers l'avant (+X) !
    const waiting = tile.runtime.waitingMarbles || [];
    const front = waiting.pop();
    if (front) {
      const vMag = 8.6;
      const vOut = Math.sqrt(vIn * vIn + vMag * vMag);
      front.state = 'track';
      front.segment = seg;
      front.s = front.cannonS ?? 1.37;
      seg.sampleAt(front.s, front.pos, TMP_TAN);
      front.speed = vOut;
      front.vel.copy(TMP_TAN).multiplyScalar(vOut);
      front.flippedThisSeg = false;
      this._spawnSparks(front.pos, 0xfef08a, 10);
      this._emitStats();
    }
  }

  _fireCannonSecondary(tile, seg, incomingMarble) {
    tile.runtime.secondFired = true;
    sound.collide();

    const vIn = Math.abs(incomingMarble.speed);
    seg.sampleAt(0.21, incomingMarble.pos);
    incomingMarble.s = 0.21;
    incomingMarble.state = 'locked';
    incomingMarble.speed = 0;
    incomingMarble.segment = null;

    // Pendule de Newton : transfère la vitesse réelle de la 2e bille à la bille restante devant l'aimant (s = 1.10) !
    const waiting = tile.runtime.waitingMarbles || [];
    const nextBall = waiting.pop();
    if (nextBall) {
      const vOut = vIn * 0.92;
      nextBall.state = 'track';
      nextBall.segment = seg;
      nextBall.s = nextBall.cannonS ?? 1.10;
      seg.sampleAt(nextBall.s, nextBall.pos, TMP_TAN);
      nextBall.speed = vOut;
      nextBall.vel.copy(TMP_TAN).multiplyScalar(vOut);
      nextBall.flippedThisSeg = false;
      this._emitStats();
    }
  }

  _triggerSplash(tile, incomingMarble, impactSpeed = 3.5) {
    if (tile.runtime.triggered) {
      // Déjà déclenché : rebondit légèrement au lieu de se téléporter
      incomingMarble.vel.y = Math.abs(incomingMarble.vel.y) * 0.35;
      incomingMarble.vel.x *= 0.5;
      incomingMarble.vel.z *= 0.5;
      return;
    }
    tile.runtime.triggered = true;
    tile.runtime.splashAnim = 1.0;
    sound.splash();

    // La bille entrante reste dans le puits central (sans téléportation si elle y est déjà)
    const { x, z } = hexToWorld(tile.q, tile.r);
    incomingMarble.pos.lerp(new THREE.Vector3(x, trackY(tile.baseHalf) + 0.04, z), 0.35);
    incomingMarble.state = 'locked';
    incomingMarble.speed = 0;
    incomingMarble.vel.set(0, 0, 0);
    incomingMarble.segment = null;
    this._spawnSparks(incomingMarble.pos, 0x6dc21d, 12);

    // Vitesse de libération proportionnelle à l'énergie réelle d'impact + déclenchement mécanique
    const launchSpeed = Math.max(2.2, Math.min(5.2, 1.8 + 0.42 * impactSpeed));
    const waiting = tile.runtime.waitingMarbles || [];
    for (const wm of waiting) {
      const seg = this.world.buildTileSegment(tile, localToWorldDir(3, tile.rot), wm.splashLocalDir);
      if (seg) {
        wm.state = 'track';
        wm.segment = seg;
        // Départ à sa position exacte de repos (0.38) -> zéro téléportation !
        wm.s = Math.min(seg.length - 0.02, wm.splashStartS ?? 0.38);
        seg.sampleAt(wm.s, wm.pos, TMP_TAN);
        wm.speed = launchSpeed;
        wm.vel.copy(TMP_TAN).multiplyScalar(launchSpeed);
        wm.flippedThisSeg = false;
        this.totalLaunched += 1;
      }
    }
    this.totalLaunched = Math.max(this.totalFinished, this.totalLaunched - 1);
    this._emitStats();
  }

  _triggerTrampolineFromTrack(tile, marble) {
    const vIn = Math.abs(marble.speed);
    // Si la bille arrive quasiment à l'arrêt, elle roule mollement sur la toile sans s'envoler !
    if (vIn < 0.35) {
      marble.state = 'free';
      marble.segment = null;
      marble.vel.multiplyScalar(0.5);
      marble.ignoreTileId = tile.id;
      marble.ignoreTimer = 0.25;
      return;
    }

    sound.trampoline();
    tile.runtime.bounceAnim = Math.min(1.0, 0.35 + vIn * 0.14);

    // Départ depuis la position EXACTE de la bille (zéro téléportation)
    const wd = localToWorldDir(0, tile.rot);
    const a = dirAngle(wd);

    // Rebond proportionnel à la vitesse réelle : trop lent -> trop court, trop rapide -> dépasse largement la cible !
    const vh = 0.65 * vIn + 1.75;
    const vy = Math.min(8.6, 4.0 + 0.65 * vIn);

    marble.vel.set(Math.cos(a) * vh, vy, Math.sin(a) * vh);
    marble.state = 'free';
    marble.segment = null;
    marble.ignoreTileId = tile.id;
    marble.ignoreTimer = 0.26;
    this._spawnSparks(marble.pos, 0x22c55e, 8);
  }

  _triggerTrampolineFromAir(tile, marble) {
    sound.trampoline();
    tile.runtime.bounceAnim = Math.min(1.0, 0.3 + marble.vel.length() * 0.12);

    // Vraie réflexion élastique 3D sur la membrane inclinée à 14° (zéro téléportation, vitesse conservée !)
    const wd = localToWorldDir(0, tile.rot);
    const a = dirAngle(wd);
    const tilt = 0.24; // ~14° vers l'avant
    const normal = new THREE.Vector3(Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)).normalize();

    const vn = marble.vel.dot(normal);
    if (vn < 0) {
      const restitution = 0.88;
      marble.vel.addScaledVector(normal, -(1 + restitution) * vn);
      // Légère énergie élastique de la membrane tendue
      marble.vel.addScaledVector(normal, 0.85);
    }
    marble.pos.y = Math.max(marble.pos.y, trackY(tile.baseHalf) + 0.04);
    marble.ignoreTileId = tile.id;
    marble.ignoreTimer = 0.24;
    this._spawnSparks(marble.pos, 0x22c55e, 8);
  }

  // Transition physique entre deux segments : projection exacte sur la nouvelle tangente (v·cos Δθ) + micro-perte de raccord (1,5 %)
  _enterSegmentWithProjection(m, nextSeg, outSpeed, outTan) {
    const nextTan = new THREE.Vector3();
    nextSeg.sampleAt(0.001, TMP_POS, nextTan);
    const dot = Math.max(0, outTan.dot(nextTan));
    m.segment = nextSeg;
    m.s = 0.001;
    m.speed = outSpeed * dot * JOINT_KEEP;
    m.flippedThisSeg = false;
  }

  _handleSegmentExitForward(m, seg) {
    seg.sampleAt(seg.length, m.pos, TMP_TAN);
    m.vel.copy(TMP_TAN).multiplyScalar(m.speed);

    if (seg.meta.finishesAtEnd) {
      // Si la bille déboule beaucoup trop vite dans l'arrivée sans ralentir, elle peut rebondir / sauter dehors !
      if (Math.abs(m.speed) > 10.5) {
        m.state = 'free';
        m.segment = null;
        m.vel.y += 1.6;
        m.ignoreTileId = seg.meta.tileId;
        m.ignoreTimer = 0.25;
        sound.bounce();
        return;
      }
      this._finishMarble(m, this.world.items.get(seg.meta.tileId));
      return;
    }

    if (seg.meta.bouncesBackAtEnd) {
      m.s = seg.length - 0.01;
      m.speed = -Math.abs(m.speed) * 0.55;
      sound.collide();
      return;
    }

    if (seg.meta.dropsAtEnd) {
      // Chute libre : quitte le bord du trou (r=0.34) avec sa VRAIE vitesse (zéro téléportation !).
      // À vitesse normale elle tombe dans le trou ; à très haute vitesse elle saute PAR-DESSUS le trou !
      m.state = 'free';
      m.segment = null;
      // On n'ignore PAS la tuile freefall afin que la paroi cylindrique du trou guide la chute !
      m.ignoreTileId = null;
      m.ignoreTimer = 0;
      return;
    }

    if (seg.meta.entersVortex) {
      const tile = this.world.items.get(seg.meta.tileId);
      const { x, z } = hexToWorld(tile.q, tile.r);
      const vIn = Math.abs(m.speed);

      // Seule une survitesse véritablement extrême (> 12.2 u/s) éjecte la bille par-dessus le rebord du bol !
      if (vIn > 12.2) {
        m.state = 'free';
        m.segment = null;
        m.vel.copy(TMP_TAN).multiplyScalar(vIn);
        m.vel.y += 1.5;
        m.ignoreTileId = tile.id;
        m.ignoreTimer = 0.28;
        sound.bounce();
        return;
      }

      // Déviation tangentielle douce sur la paroi courbe du bol (1,5 à 4+ tours selon la vitesse d'entrée)
      m.state = 'vortex';
      m.segment = null;
      m.vortexTileId = tile.id;
      const r0 = Math.hypot(m.pos.x - x, m.pos.z - z);
      m.vortexR = Math.max(VORTEX_R_HOLE + 0.04, Math.min(VORTEX_R_ENTRY, r0));
      m.vortexAng = Math.atan2(m.pos.z - z, m.pos.x - x);
      m.vortexVTheta = Math.max(1.85, vIn * 0.90);
      m.vortexVr = -Math.min(0.45, vIn * 0.06);
      return;
    }

    if (seg.meta.triggersSplash) {
      const tile = this.world.items.get(seg.meta.tileId);
      this._triggerSplash(tile, m, Math.abs(m.speed));
      return;
    }

    if (seg.meta.triggersTrampoline) {
      const tile = this.world.items.get(seg.meta.tileId);
      this._triggerTrampolineFromTrack(tile, m);
      return;
    }

    if (seg.meta.entersTransfer) {
      const vIn = Math.abs(m.speed);
      // Si la bille arrive trop vite (> 6.4 u/s), le 1er bras basculant ne peut pas la capter -> envol libre !
      if (vIn > 6.4) {
        m.state = 'free';
        m.segment = null;
        m.vel.copy(TMP_TAN).multiplyScalar(vIn * 0.95);
        m.vel.y += 1.5 + 0.12 * vIn;
        m.ignoreTileId = seg.meta.tileId;
        m.ignoreTimer = 0.28;
        sound.bounce();
        return;
      }
      // Si elle arrive quasiment arrêtée, elle ne bascule pas le bras
      if (vIn < 0.25) {
        m.speed = 0;
        m.s = seg.length - 0.005;
        return;
      }
      // Entrée continue exactement au 1er bras (lx = -0.54 -> zéro téléportation !)
      m.state = 'transfer';
      m.segment = null;
      m.transferTileId = seg.meta.tileId;
      m.transferT = 0;
      m.savedSpeed = vIn;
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
      const nextTile = this.world.items.get(seg.meta.exitTileId);
      if (nextTile) {
        const nextSeg = this.world.buildTileSegment(nextTile, seg.meta.exitPort);
        if (nextSeg) {
          this._enterSegmentWithProjection(m, nextSeg, m.speed, TMP_TAN);
          return;
        }
      }
    }

    // Extrémité ouverte : bascule en trajectoire balistique 3D libre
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
          this._enterSegmentWithProjection(m, nextSeg, backSpeed, TMP_TAN.clone().negate());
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
    // 1. Connecteur attaché exactement à ce port (Rail, Pont ou Tyrolienne)
    const connHit = this.world.findConnectorAt(tile.id, exitPort);
    if (connHit) {
      const { conn, forward } = connHit;
      if (conn.type === 'zipline') {
        if (forward && !conn.runtime.fired) {
          // Si la bille arrive trop vite (> 7.8 u/s), elle passe à travers / saute hors de la nacelle !
          if (outSpeed > 7.8) {
            conn.runtime.fired = true;
            conn.runtime.emptyRelease = true;
            conn.runtime.emptyS = 0;
            conn.runtime.emptySpeed = 2.0;
            m.state = 'free';
            m.segment = null;
            m.vel.copy(outTan).multiplyScalar(outSpeed * 0.92);
            m.vel.y += 1.0;
            m.ignoreTileId = tile.id;
            m.ignoreTimer = 0.22;
            sound.bounce();
            return true;
          }
          // Couplage continu sur la nacelle située exactement au port pA (zéro téléportation !)
          // Conservation de la quantité de mouvement : m_b / (m_b + m_nacelle) ≈ 0.65
          m.state = 'zipline';
          m.segment = null;
          m.zipConnId = conn.id;
          m.zipS = 0;
          m.zipSpeed = outSpeed * 0.65;
          conn.runtime.fired = true;
          sound.zipline();
          return true;
        }
      } else if (conn.type === 'bridge') {
        if (!conn.runtime.deployed) {
          if (forward) {
            // Arrivée côté déclencheur (fromTile) sur pont replié :
            // Vitesse trop faible (< 0.45) -> rebondit/bute doucement contre le levier vert
            if (outSpeed < 0.45) {
              if (m.segment) {
                if (m.s >= m.segment.length * 0.5) {
                  m.s = Math.max(0.01, m.segment.length - 0.02);
                  m.speed = -Math.max(0.12, outSpeed * 0.42);
                } else {
                  m.s = Math.min(m.segment.length - 0.01, 0.02);
                  m.speed = Math.max(0.12, outSpeed * 0.42);
                }
              }
              sound.collide();
              return true;
            }
            // Déclenche le déploiement mécanique du pont + claquement + léger coût énergétique réaliste
            conn.runtime.deployed = true;
            conn.runtime.deployProgress = 0.06;
            conn.runtime.maxDeployed = 0.06;
            conn.runtime.ballProgress = 0;
            sound.bridgeLatch();

            const nextSeg = this.world.buildConnectorSegment(conn, true);
            if (nextSeg) {
              const deploySpeed = Math.max(0.42, outSpeed * 0.90);
              this._enterSegmentWithProjection(m, nextSeg, deploySpeed, outTan);
              return true;
            }
          } else {
            // Arrivée par l'arrière (toTile) alors que le pont est encore replié : tombe dans le vide !
            m.vel.copy(outTan).multiplyScalar(outSpeed);
            m.state = 'free';
            m.segment = null;
            m.ignoreTileId = tile.id;
            m.ignoreTimer = 0.18;
            return true;
          }
        } else {
          // Pont déjà déployé et verrouillé à plat : passage libre dans les deux sens sans perte supplémentaire
          const nextSeg = this.world.buildConnectorSegment(conn, forward);
          if (nextSeg) {
            this._enterSegmentWithProjection(m, nextSeg, outSpeed, outTan);
            return true;
          }
        }
      } else {
        const nextSeg = this.world.buildConnectorSegment(conn, forward);
        if (nextSeg) {
          this._enterSegmentWithProjection(m, nextSeg, outSpeed, outTan);
          return true;
        }
      }
    }

    // 2. Tuile directement adjacente au même niveau
    const adj = this.world.findAdjacentTileAt(tile, exitPort);
    if (adj) {
      const nextSeg = this.world.buildTileSegment(adj.tile, adj.enterPort);
      if (nextSeg) {
        this._enterSegmentWithProjection(m, nextSeg, outSpeed, outTan);
        return true;
      }
    }

    return false;
  }

  // Physique réelle en coordonnées polaires dans l'entonnoir Vortex (conservation du moment cinétique L = r·v_theta)
  _stepVortex(m, dt) {
    const tile = this.world.items.get(m.vortexTileId);
    if (!tile) { m.state = 'free'; return; }
    const { x, z } = hexToWorld(tile.q, tile.r);

    // Seule une vitesse tangentielle extrême contre le rebord extérieur éjecte la bille par-dessus le bord !
    if (m.vortexVTheta > 12.2 && m.vortexR >= 0.76) {
      const cosA = Math.cos(m.vortexAng);
      const sinA = Math.sin(m.vortexAng);
      m.vel.set(
        -sinA * m.vortexVTheta + cosA * Math.max(0.5, m.vortexVr),
        1.5,
        cosA * m.vortexVTheta + sinA * Math.max(0.5, m.vortexVr)
      );
      m.state = 'free';
      m.ignoreTileId = tile.id;
      m.ignoreTimer = 0.28;
      sound.bounce();
      return;
    }

    // Pente exacte issue du profil géométrique 3D du bol Vortex
    const slope = vortexSurfaceSlope(m.vortexR);
    const phi = Math.atan(slope * 2.8);
    const aIn = GRAVITY * Math.sin(phi) * Math.cos(phi) * ROLL_INERTIA * 2.5;
    const aCent = (m.vortexVTheta * m.vortexVTheta) / Math.max(0.18, m.vortexR);

    // Conservation du moment cinétique L = r * vTheta avec légère résistance au roulement (+ frottement de paroi au rebord)
    let L = m.vortexR * m.vortexVTheta;
    let fric = 0.65 + 0.16 * m.vortexVTheta;
    const wallR = VORTEX_R_ENTRY; // 0.76

    const aR = aCent - aIn - 1.9 * m.vortexVr;
    m.vortexVr += aR * dt;
    m.vortexR += m.vortexVr * dt;

    if (m.vortexR >= wallR) {
      m.vortexR = wallR;
      if (m.vortexVr > 0) m.vortexVr = 0;
      fric += 0.18 * Math.max(0, aCent - aIn);
    }

    L = Math.max(0.12, L - m.vortexR * fric * dt);
    m.vortexVTheta = Math.max(0.40, L / Math.max(0.20, m.vortexR));

    // La vitesse angulaire omega = vTheta / r accélère visiblement en spirale vers le centre !
    const omega = m.vortexVTheta / Math.max(0.20, m.vortexR);
    m.vortexAng += omega * dt;

    // Position verticale exacte sur la courbe LatheGeometry du bol (zéro flottement, zéro clipping !)
    const y = trackY(tile.baseHalf) + vortexSurfaceYOffset(m.vortexR);
    const cosA = Math.cos(m.vortexAng);
    const sinA = Math.sin(m.vortexAng);
    m.pos.set(x + cosA * m.vortexR, y, z + sinA * m.vortexR);

    // Rotation visuelle de la bille sur la paroi
    const ds = m.vortexVTheta * dt;
    TMP_TAN.set(-sinA, 0, cosA);
    TMP_AXIS.crossVectors(UP, TMP_TAN);
    if (TMP_AXIS.lengthSq() > 1e-6) {
      TMP_AXIS.normalize();
      TMP_QUAT.setFromAxisAngle(TMP_AXIS, ds / BALL_R);
      m.mesh.quaternion.premultiply(TMP_QUAT);
    }

    // Col central (r <= 0.24) : fort amortissement horizontal (effet entonnoir) pour tomber quasi verticalement dans le trou
    if (m.vortexR <= VORTEX_R_HOLE) {
      const damp = 0.14;
      m.vel.set(
        (-sinA * m.vortexVTheta + cosA * m.vortexVr) * damp - cosA * 0.26,
        -1.35 - Math.abs(m.vortexVr) * 0.35,
        (cosA * m.vortexVTheta + sinA * m.vortexVr) * damp - sinA * 0.26
      );
      m.state = 'free';
      m.ignoreTileId = tile.id;
      m.ignoreTimer = 0.26;
    }
  }

  // Vrai Transfert GraviTrax : le grand berceau bascule de +0.48 rad à -0.48 rad en portant la bille en arc continu !
  _stepTransfer(m, dt) {
    const tile = this.world.items.get(m.transferTileId);
    if (!tile) { m.state = 'free'; return; }

    tile.runtime.activeMarbleId = m.id;
    const rate = 1.25 + Math.min(0.65, m.savedSpeed * 0.14);
    m.transferT += dt * rate;

    const { x: cx, z: cz } = hexToWorld(tile.q, tile.r);
    const yBase = trackY(tile.baseHalf);
    const rotRad = -tile.rot * (Math.PI / 3);
    const cosR = Math.cos(rotRad);
    const sinR = Math.sin(rotRad);

    const t = Math.min(1, m.transferT);
    // Bascule lissée (smoothstep) du berceau de +0.48 rad (attente arrière) -> -0.48 rad (versement avant)
    const smooth = t * t * (3 - 2 * t);
    tile.runtime.cradleAngle = 0.48 - smooth * 0.96;

    // Trajectoire courbe continue exacte de -0.66 (fin entrée) à +0.66 (début sortie), épousant le berceau !
    const lx = -0.66 + t * 1.32;
    const arcLift = Math.sin(t * Math.PI) * 0.24;
    const ly = yBase + arcLift;

    m.pos.set(cx + lx * cosR, ly, cz - lx * sinR);

    if (m.transferT >= 1.0) {
      tile.runtime.activeMarbleId = null;
      const exitSpeed = Math.max(2.6, Math.min(4.6, m.savedSpeed * 0.55 + 1.45));
      const exitSeg = this.world.buildTileSegment(tile, localToWorldDir(3, tile.rot), 0);
      if (exitSeg) {
        m.state = 'track';
        m.segment = exitSeg;
        m.s = 0.001;
        m.speed = exitSpeed;
        m.flippedThisSeg = false;
      } else {
        const a = dirAngle(localToWorldDir(0, tile.rot));
        m.state = 'free';
        m.vel.set(Math.cos(a) * exitSpeed, 0, Math.sin(a) * exitSpeed);
        m.ignoreTileId = tile.id;
        m.ignoreTimer = 0.16;
      }
    }
  }

  // Tyrolienne continue port-à-port (pA -> pB) avec vraie gravité sur câble et zéro téléportation !
  _stepZipline(m, dt) {
    const conn = this.world.connectors.get(m.zipConnId);
    const cm = this.connectorMeshes.get(m.zipConnId);
    if (!conn || !cm?.userData.animParts) { m.state = 'free'; return; }

    const { carriage, topA, topB, towerH } = cm.userData.animParts;
    const cableVec = new THREE.Vector3().subVectors(topB, topA);
    const cableLen = Math.max(0.1, cableVec.length());
    const cableDir = cableVec.clone().normalize();

    const slopeSin = Math.max(0.05, -cableDir.y);
    m.zipSpeed += (GRAVITY * slopeSin * 0.72 - 0.14 * m.zipSpeed) * dt;
    m.zipSpeed = Math.max(0.2, m.zipSpeed);
    m.zipS += m.zipSpeed * dt;

    const frac = Math.min(1, m.zipS / cableLen);
    carriage.position.lerpVectors(topA, topB, frac);
    m.pos.copy(carriage.position);
    m.pos.y -= towerH; // Exactement aligné sur pA -> pB !

    if (frac >= 1.0) {
      const toTile = this.world.items.get(conn.toTileId);
      // Conserve la vraie vitesse de glisse (aucun plancher artificiel !)
      const outSpeed = m.zipSpeed * 0.94;
      if (toTile) {
        const nextSeg = this.world.buildTileSegment(toTile, conn.toPort);
        if (nextSeg) {
          m.state = 'track';
          m.segment = nextSeg;
          m.s = 0.001;
          m.speed = outSpeed;
          m.flippedThisSeg = false;
          sound.place();
          return;
        }
        if (toTile.type === 'trampoline') {
          m.speed = outSpeed;
          this._triggerTrampolineFromTrack(toTile, m);
          return;
        }
        if (toTile.type === 'finish') {
          this._finishMarble(m, toTile);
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

    const { q, r } = worldToHex(m.pos.x, m.pos.z);
    const tiles = this.world.getTilesInColumn(q, r);
    const { x: hx, z: hz } = hexToWorld(q, r);
    const dx = m.pos.x - hx;
    const dz = m.pos.z - hz;
    const horizDist = Math.hypot(dx, dz);

    // Parcourt les tuiles de la colonne du haut vers le bas
    for (let i = tiles.length - 1; i >= 0; i--) {
      const tile = tiles[i];
      if (tile.id === m.ignoreTileId) continue;
      const ty = trackY(tile.baseHalf);

      // Physique dédiée au cylindre du trou de Chute libre (rebond sur la paroi intérieure si la bille tombe dedans,
      // mais franchissement libre si elle va suffisamment vite !)
      if (tile.type === 'freefall' && horizDist < 0.36 && m.pos.y <= ty + 0.06 && m.pos.y >= ty - 0.28) {
        const maxInnerR = 0.34 - BALL_R; // 0.205
        if (horizDist > maxInnerR) {
          const nx = dx / horizDist;
          const nz = dz / horizDist;
          const vRad = m.vel.x * nx + m.vel.z * nz;
          if (vRad > 0) {
            if (m.pos.y < ty - 0.055) {
              // La bille est bien descendue dans le trou : rebond amorti contre la paroi cylindrique vers le bas !
              m.pos.x = hx + nx * maxInnerR;
              m.pos.z = hz + nz * maxInnerR;
              m.vel.x -= 1.32 * vRad * nx;
              m.vel.z -= 1.32 * vRad * nz;
              sound.bounce();
            } else {
              // La bille arrive trop vite et frôle le bord supérieur opposé : elle franchit le trou !
              m.vel.y = Math.max(m.vel.y, 0.35 * vRad);
              m.ignoreTileId = tile.id;
              m.ignoreTimer = 0.14;
            }
          }
        }
        continue;
      }

      if (horizDist < HEX_APOTHEM * 0.90 && m.vel.y <= 0.6 && m.pos.y <= ty + 0.22 && m.pos.y >= ty - 0.20) {
        if (this._catchMarbleOnTile(m, tile, horizDist)) return;
      }
    }

    // Collision dessus ET dessous avec les plateaux transparents (passe librement par le trou central r < 0.35 !)
    const platforms = this.world.getPlatformsInColumn(q, r);
    for (let i = platforms.length - 1; i >= 0; i--) {
      const plat = platforms[i];
      const deckTopY = (plat.baseHalf + plat.heightHalf) * 0.24 + BOARD_TOP_Y;
      const deckBotY = deckTopY - 0.075;
      if (horizDist >= 0.35 && horizDist < HEX_APOTHEM * 0.96) {
        if (m.vel.y <= 0.1 && m.pos.y <= deckTopY + BALL_R && m.pos.y >= deckTopY - 0.12) {
          m.pos.y = deckTopY + BALL_R;
          if (m.vel.y < -0.9) {
            m.vel.y = -m.vel.y * 0.42;
            sound.bounce();
          } else {
            m.vel.y = 0;
          }
          const damp = Math.max(0, 1 - 1.6 * dt);
          m.vel.x *= damp;
          m.vel.z *= damp;
          break;
        } else if (m.vel.y > 0.1 && m.pos.y >= deckBotY - BALL_R && m.pos.y <= deckTopY) {
          // Collision contre la face inférieure du plateau transparent
          m.pos.y = deckBotY - BALL_R;
          m.vel.y = -m.vel.y * 0.48;
          sound.bounce();
          break;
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
      const damp = Math.max(0, 1 - 1.9 * dt);
      m.vel.x *= damp;
      m.vel.z *= damp;
    }

    if (m.pos.y < -10) {
      m.state = 'lost';
      m.mesh.visible = false;
      this._emitStats();
    }
  }

  // Capture physique réaliste depuis le vol libre (zéro téléportation, vitesse conservée, rebond si trop rapide !)
  _catchMarbleOnTile(m, tile, horizDist) {
    const ty = trackY(tile.baseHalf);
    const hSpeed = Math.hypot(m.vel.x, m.vel.z);

    if (tile.type === 'freefall' && horizDist < 0.35) {
      return false;
    }

    if (tile.type === 'trampoline') {
      if (horizDist <= 0.52) {
        this._triggerTrampolineFromAir(tile, m);
        return true;
      }
      // En dehors de la membrane élastique : simple rebond sur le plastique
      m.pos.y = ty + 0.04;
      m.vel.y = Math.abs(m.vel.y) * 0.42;
      sound.bounce();
      return true;
    }

    if (tile.type === 'splash') {
      // Doit frapper le déclencheur central (r < 0.40) sans filer à l'horizontale trop vite
      if (horizDist <= 0.40 && hSpeed < 6.0) {
        this._triggerSplash(tile, m, m.vel.length());
        return true;
      }
      m.pos.y = ty + 0.04;
      m.vel.y = Math.abs(m.vel.y) * 0.45;
      sound.bounce();
      return true;
    }

    if (tile.type === 'finish') {
      // Si la bille survole l'arrivée beaucoup trop vite horizontalement, elle rebondit au lieu de se figer !
      if (hSpeed > 7.4 || horizDist > 0.65) {
        m.pos.y = ty + 0.04;
        m.vel.y = Math.max(0.8, Math.abs(m.vel.y) * 0.42);
        m.vel.x *= 0.82;
        m.vel.z *= 0.82;
        m.ignoreTileId = tile.id;
        m.ignoreTimer = 0.22;
        sound.bounce();
        return true;
      }
      this._finishMarble(m, tile);
      return true;
    }

    if (tile.type === 'vortex') {
      if (hSpeed > 12.0) {
        // Survitesse extrême : rebondit sur le rebord du vortex !
        m.pos.y = ty + 0.08;
        m.vel.y = Math.max(1.2, Math.abs(m.vel.y) * 0.5);
        m.ignoreTileId = tile.id;
        m.ignoreTimer = 0.22;
        sound.bounce();
        return true;
      }
      const { x, z } = hexToWorld(tile.q, tile.r);
      const r = Math.max(VORTEX_R_HOLE + 0.02, Math.min(VORTEX_R_ENTRY, horizDist));
      const ang = Math.atan2(m.pos.z - z, m.pos.x - x);
      const cosA = Math.cos(ang), sinA = Math.sin(ang);
      const vR = m.vel.x * cosA + m.vel.z * sinA;
      const vTh = -m.vel.x * sinA + m.vel.z * cosA;
      m.state = 'vortex';
      m.vortexTileId = tile.id;
      m.vortexR = r;
      m.vortexAng = ang;
      m.vortexVr = vR * 0.35 - 0.35;
      m.vortexVTheta = Math.max(1.2, Math.abs(vTh) + Math.abs(m.vel.y) * 0.22);
      return true;
    }

    // Capture sur une piste standard : projection EXACTE sur la gouttière (zéro téléportation !)
    const def = PIECE_BY_ID[tile.type];
    if (!def || !def.ports || def.ports.length === 0) return false;

    // Cherche le segment de la tuile le plus proche de la position actuelle et le mieux aligné avec la vitesse
    let bestSeg = null;
    let bestProj = null;
    let bestScore = Infinity;

    let bestHasOut = false;
    for (const lp of def.ports) {
      const wp = localToWorldDir(lp, tile.rot);
      const seg = this.world.buildTileSegment(tile, wp);
      if (!seg) continue;
      const proj = seg.closestPoint(m.pos);
      if (proj.dist > 0.34) continue;

      seg.sampleAt(proj.s, TMP_POS, TMP_TAN);
      const vt = m.vel.x * TMP_TAN.x + m.vel.z * TMP_TAN.z;
      const xp = seg.meta.exitPort;
      const hasOut = xp !== null && xp !== undefined &&
        !!(this.world.findConnectorAt(tile.id, xp) || this.world.findAdjacentTileAt(tile, xp));
      // Pour une chute quasi-verticale (depuis Chute libre / Vortex), privilégie la sortie connectée (comme le récepteur GraviTrax)
      const dirPenalty = hSpeed < 1.2 ? (hasOut ? 0 : 0.5) : (vt >= 0 ? 0 : 0.4);
      const score = proj.dist + dirPenalty;
      if (score < bestScore) {
        bestScore = score;
        bestSeg = seg;
        bestProj = proj;
        bestHasOut = hasOut;
      }
    }

    if (!bestSeg || !bestProj) {
      // Hors gouttière : rebond réaliste sur le plastique de la tuile
      m.pos.y = ty + 0.02;
      m.vel.y = Math.abs(m.vel.y) * 0.42;
      sound.bounce();
      return true;
    }

    bestSeg.sampleAt(bestProj.s, TMP_POS, TMP_TAN);
    const vt = m.vel.x * TMP_TAN.x + m.vel.z * TMP_TAN.z;
    const vxPerp = m.vel.x - vt * TMP_TAN.x;
    const vzPerp = m.vel.z - vt * TMP_TAN.z;
    const vPerp = Math.hypot(vxPerp, vzPerp);

    // Si la bille arrive trop vite en travers de la piste ou trop violemment -> elle rebondit hors de la gouttière !
    if (vPerp > 3.4 || hSpeed > 9.5 || m.vel.y < -10.5) {
      m.pos.y = ty + 0.03;
      m.vel.y = Math.max(0.6, Math.abs(m.vel.y) * 0.45);
      m.vel.x *= 0.85;
      m.vel.z *= 0.85;
      m.ignoreTileId = tile.id;
      m.ignoreTimer = 0.16;
      sound.bounce();
      return true;
    }

    // Capture propre à l'abscisse exacte bestProj.s (zéro téléportation !) en conservant la vraie vitesse tangentielle !
    m.state = 'track';
    m.segment = bestSeg;
    m.s = bestProj.s;
    if (hSpeed < 1.2 && bestHasOut) {
      m.speed = Math.min(3.4, Math.max(1.6, Math.abs(vt) + Math.abs(m.vel.y) * 0.30));
    } else if (Math.abs(vt) > 0.45) {
      m.speed = vt;
    } else {
      m.speed = Math.min(3.4, Math.abs(vt) + Math.abs(m.vel.y) * 0.28);
    }
    m.flippedThisSeg = false;
    sound.place();
    return true;
  }

  _finishMarble(m, finishTile = null) {
    m.state = 'finished';
    m.speed = 0;
    m.vel.set(0, 0, 0);
    m.segment = null;

    // Arrange proprement toutes les billes arrivées dans l'Arène d'arrivée unique (sans les empiler !)
    if (finishTile) {
      const slot = finishTile.runtime.finishedCount ?? 0;
      finishTile.runtime.finishedCount = slot + 1;
      const { x: fx, z: fz } = hexToWorld(finishTile.q, finishTile.r);
      const fy = trackY(finishTile.baseHalf);
      if (slot === 0) {
        m.pos.set(fx, fy, fz);
      } else {
        const ringAng = ((slot - 1) % 6) * (Math.PI / 3);
        const ringR = slot <= 6 ? 0.30 : 0.44;
        m.pos.set(fx + Math.cos(ringAng) * ringR, fy, fz + Math.sin(ringAng) * ringR);
      }
    }

    this.totalFinished += 1;
    sound.finish();
    this._spawnSparks(m.pos, 0x6dc21d, 20);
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
      p.mesh.scale.setScalar(Math.max(0.01, p.life));
    }
  }

  _updateVisualAnimations(dt) {
    for (const item of this.world.items.values()) {
      const mesh = this.itemMeshes.get(item.id);
      const parts = mesh?.userData.animParts;
      if (!parts) continue;

      if (item.type === 'start' && parts.plunger) {
        const targetY = item.runtime.launched ? parts.pressedY : parts.restY;
        parts.plunger.position.y += (targetY - parts.plunger.position.y) * Math.min(1, dt * 18);
      }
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
      if (item.type === 'transfer' && parts.cradlePivot) {
        // Quand aucune bille n'est dedans, le contrepoids vert ramène doucement le berceau à +0.48 rad
        if (!item.runtime.activeMarbleId) {
          const cur = item.runtime.cradleAngle ?? 0.48;
          item.runtime.cradleAngle = cur + (0.48 - cur) * Math.min(1, dt * 4.5);
        }
        const targetZ = item.runtime.cradleAngle ?? 0.48;
        parts.cradlePivot.rotation.z += (targetZ - parts.cradlePivot.rotation.z) * Math.min(1, dt * 18);
      }
    }

    for (const conn of this.world.connectors.values()) {
      if (conn.type !== 'bridge') continue;
      const cm = this.connectorMeshes.get(conn.id);
      const parts = cm?.userData.animParts;
      if (!parts?.slats) continue;

      const isDeployed = !!conn.runtime.deployed;
      if (isDeployed) {
        const cur = conn.runtime.deployProgress ?? 0;
        const ballAhead = Math.min(1, (conn.runtime.ballProgress ?? 0) + 0.30);
        conn.runtime.deployProgress = Math.min(1, Math.max(cur + dt * 3.6, ballAhead));
      } else {
        conn.runtime.deployProgress = 0;
      }

      const dep = conn.runtime.deployProgress ?? 0;
      const trig = parts.triggerPivot || parts.triggerFlap;
      if (trig) {
        const targetFlap = isDeployed ? 1.42 : 0;
        trig.rotation.x += (targetFlap - trig.rotation.x) * Math.min(1, dt * 20);
      }

      for (const slat of parts.slats) {
        // Vague mécanique fluide devant la bille : chaque maillon se lève, se met à plat et verrouille son treillis dessous
        const raw = isDeployed ? Math.max(0, Math.min(1, (dep * 1.32 - slat.userData.t * 0.68) / 0.32)) : 0;
        const smooth = raw * raw * (3 - 2 * raw);
        const targetY = slat.userData.restY + (slat.userData.flatY - slat.userData.restY) * smooth;
        const targetRx = (slat.userData.restRx ?? 0) * (1 - smooth);
        slat.position.y += (targetY - slat.position.y) * Math.min(1, dt * 20);
        slat.rotation.x += (targetRx - slat.rotation.x) * Math.min(1, dt * 20);
        if (slat.userData.trussPivot) {
          const targetTrussRx = (slat.userData.trussRestRx ?? 0) * (1 - smooth);
          slat.userData.trussPivot.rotation.x += (targetTrussRx - slat.userData.trussPivot.rotation.x) * Math.min(1, dt * 20);
        }
      }
    }
  }
}
