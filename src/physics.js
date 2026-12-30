import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {
  BALL_R, BOARD_TOP_Y, GRAVITY, HEX_APOTHEM, TILE_DECK_Y, START_LAUNCH_SPEED
} from './config.js';
import { hexToWorld, trackY, dirAngle, localToWorldDir } from './hex.js';
import { buildMarbleMesh, VORTEX_R_HOLE } from './meshes.js';
import { buildWorldPhysicsSpec } from './colliders.js';
import { sound } from './audio.js';

// Groupes de collision (bits 16..31 = membership, bits 0..15 = filter)
const G_MARBLE = 1;
const G_STATIC = 2;
const G_BRIDGE = 4;
const G_MECH = 8;

const makeGroups = (member, filter) => ((member & 0xffff) << 16) | (filter & 0xffff);
const GROUPS_MARBLE = makeGroups(G_MARBLE, G_MARBLE | G_STATIC | G_BRIDGE | G_MECH);
const GROUPS_STATIC = makeGroups(G_STATIC, G_MARBLE | G_MECH);
const GROUPS_BRIDGE = makeGroups(G_BRIDGE, G_MARBLE);
const GROUPS_MECH = makeGroups(G_MECH, G_MARBLE);

const SUBSTEP_DT = 1 / 240;
const MAX_SUBSTEPS = 10;
const MARBLE_MASS = 0.10;
const MIN_SFX_INTERVAL = 0.06;

let rapierInitPromise = null;

function quatFromY(angle) {
  return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle);
}

function quatFromZ(angle) {
  return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), angle);
}

function toRapierQuat(q) {
  return { x: q.x, y: q.y, z: q.z, w: q.w };
}

function toThreeQuat(q) {
  return new THREE.Quaternion(q.x, q.y, q.z, q.w);
}

function signedRelAngle(qParent, qChild, axis) {
  const rel = qParent.clone().invert().multiply(qChild);
  const comp = axis === 'y' ? rel.y : (axis === 'x' ? rel.x : rel.z);
  let a = 2 * Math.atan2(comp, rel.w);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export class PhysicsEngine {
  static async init() {
    if (!rapierInitPromise) {
      rapierInitPromise = RAPIER.init();
    }
    await rapierInitPromise;
  }

  constructor(world, scene, itemMeshes, connectorMeshes) {
    this.world = world;
    this.scene = scene;
    this.itemMeshes = itemMeshes;
    this.connectorMeshes = connectorMeshes;

    this.rapierWorld = null;
    this.eventQueue = null;
    this.staticBody = null;
    this.colliderMeta = new Map(); // collider.handle -> meta

    this.marbles = [];
    this.marbleByCollider = new Map();
    this.particles = [];
    this.marbleGroup = new THREE.Group();
    this.particleGroup = new THREE.Group();
    this.scene.add(this.marbleGroup);
    this.scene.add(this.particleGroup);

    // Mécanismes dynamiques articulés dans le même monde Rapier3D
    this.starts = [];
    this.finishes = [];
    this.switches = [];
    this.transfers = [];
    this.bridges = [];
    this.ziplines = [];
    this.trampolines = [];
    this.cannons = [];
    this.splashes = [];
    this.vortices = [];

    this.running = false;
    this.elapsed = 0;
    this.accumulator = 0;
    this.totalLaunched = 0;
    this.totalFinished = 0;
    this.nextMarbleId = 1;
    this.onStatsChange = null;
    this.lastSfxTime = 0;
  }

  _disposeRapierWorld() {
    if (this.eventQueue) {
      this.eventQueue.free();
      this.eventQueue = null;
    }
    if (this.rapierWorld) {
      this.rapierWorld.free();
      this.rapierWorld = null;
    }
    this.staticBody = null;
    this.colliderMeta.clear();
    this.marbleByCollider.clear();
  }

  reset() {
    this.running = false;
    this.elapsed = 0;
    this.accumulator = 0;
    this.totalLaunched = 0;
    this.totalFinished = 0;
    this.lastSfxTime = -1;

    while (this.marbleGroup.children.length) {
      this.marbleGroup.remove(this.marbleGroup.children[0]);
    }
    while (this.particleGroup.children.length) {
      this.particleGroup.remove(this.particleGroup.children[0]);
    }
    this.marbles = [];
    this.particles = [];
    this.starts = [];
    this.finishes = [];
    this.switches = [];
    this.transfers = [];
    this.bridges = [];
    this.ziplines = [];
    this.trampolines = [];
    this.cannons = [];
    this.splashes = [];
    this.vortices = [];

    this._disposeRapierWorld();

    const rw = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
    rw.timestep = SUBSTEP_DT;
    rw.numSolverIterations = 12;
    this.rapierWorld = rw;
    this.eventQueue = new RAPIER.EventQueue(true);

    // Construit toute la géométrie physique 3D unifiée
    const spec = buildWorldPhysicsSpec(this.world);
    this.vortices = spec.vortices;

    // Corps fixe unique contenant le grand sol plat infini + le trimesh statique (blocs, dalles, gouttières, Vortex, Spirale, rails...)
    this.staticBody = rw.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const gb = spec.groundBounds;
    const groundDesc = RAPIER.ColliderDesc.cuboid(gb.hx, 1.0, gb.hz)
      .setTranslation(gb.cx, BOARD_TOP_Y - 1.0, gb.cz)
      .setFriction(0.18)
      .setRestitution(0.24)
      .setCollisionGroups(GROUPS_STATIC);
    const groundCol = rw.createCollider(groundDesc, this.staticBody);
    this.colliderMeta.set(groundCol.handle, { kind: 'static' });

    if (spec.staticMesh.indices.length > 0) {
      const flags = RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES | RAPIER.TriMeshFlags.MERGE_DUPLICATE_VERTICES;
      const staticDesc = RAPIER.ColliderDesc.trimesh(spec.staticMesh.vertices, spec.staticMesh.indices, flags)
        .setFriction(0.18)
        .setRestitution(0.24)
        .setCollisionGroups(GROUPS_STATIC);
      const staticCol = rw.createCollider(staticDesc, this.staticBody);
      this.colliderMeta.set(staticCol.handle, { kind: 'static' });
    }

    // Réinitialise l'état runtime de chaque item/connecteur
    for (const item of this.world.items.values()) {
      item.runtime = {};
    }
    for (const conn of this.world.connectors.values()) {
      conn.runtime = {};
    }

    // 1. Départs (poussoir cinématique + billes dynamiques pré-placées dans les alvéoles)
    for (const s of spec.starts) {
      this._buildStart(s);
    }

    // 2. Arrivées (zone capteur d'amortissement et comptage)
    for (const f of spec.finishes) {
      f.tile.runtime.finishedCount = 0;
      this.finishes.push(f);
    }

    // 3. Aiguillages (palette dynamique sur RevoluteJoint Y bistable)
    for (const sw of spec.switches) {
      this._buildSwitch(sw);
    }

    // 4. Transferts (berceau en C dynamique sur RevoluteJoint Z avec vrai contrepoids gravitaire)
    for (const tr of spec.transfers) {
      this._buildTransfer(tr);
    }

    // 5. Ponts articulés (chaîne de N maillons dynamiques sur RevoluteJoints Z + butées de verrouillage)
    for (const br of spec.bridges) {
      this._buildBridge(br);
    }

    // 6. Tyroliennes (nacelle dynamique sur PrismaticJoint le long du câble)
    for (const zp of spec.ziplines) {
      this._buildZipline(zp);
    }

    // 7. Trampolines (membrane élastique inclinée avec capteur de contact)
    for (const tp of spec.trampolines) {
      this._buildTrampoline(tp);
    }

    // 8. Canons magnétiques (boîtier aimant + 2 billes acier dynamiques + champ magnétique réel)
    for (const cn of spec.cannons) {
      this._buildCannon(cn);
    }

    // 9. Splash (capteur d'impact central + 3 billes dynamiques en attente)
    for (const sp of spec.splashes) {
      this._buildSplash(sp);
    }

    this._emitStats();
  }

  _buildStart(s) {
    const { tile, cx, yBase, cz, rotRad, baysToLoad } = s;
    const rw = this.rapierWorld;
    tile.runtime.launched = false;
    const restY = yBase + TILE_DECK_Y + 0.145;
    const pressedY = yBase + TILE_DECK_Y - 0.12;

    const qTile = quatFromY(rotRad);
    const plungerBody = rw.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased()
        .setTranslation(cx, restY, cz)
        .setRotation(toRapierQuat(qTile))
    );
    for (const ld of [0, 2, 4]) {
      const a = dirAngle(ld);
      const qGate = quatFromY(-a);
      const cd = RAPIER.ColliderDesc.cuboid(0.025, 0.08, 0.13)
        .setTranslation(Math.cos(a) * 0.56, -0.02, Math.sin(a) * 0.56)
        .setRotation(toRapierQuat(qGate))
        .setFriction(0.15)
        .setRestitution(0.1)
        .setCollisionGroups(GROUPS_MECH);
      rw.createCollider(cd, plungerBody);
    }

    const startColors = [0xd8dee9, 0xe11d48, 0x2563eb];
    const cosR = Math.cos(rotRad);
    const sinR = Math.sin(rotRad);
    const waitingMarbles = [];
    baysToLoad.forEach((ld, idx) => {
      const a = dirAngle(ld);
      const lx = Math.cos(a) * 0.38;
      const lz = Math.sin(a) * 0.38;
      const wx = cx + lx * cosR + lz * sinR;
      const wz = cz - lx * sinR + lz * cosR;
      const wy = yBase + TILE_DECK_Y + 0.022 + BALL_R;
      const mb = this._createMarble(new THREE.Vector3(wx, wy, wz), startColors[idx % startColors.length], 'waiting');
      mb.ownerTileId = tile.id;
      mb.startDir = localToWorldDir(ld, tile.rot);
      waitingMarbles.push(mb);
    });

    tile.runtime.waitingMarbles = waitingMarbles;
    this.totalLaunched += waitingMarbles.length;

    const m = this.itemMeshes.get(tile.id);
    if (m?.userData.animParts?.plunger) {
      m.userData.animParts.plunger.position.y = m.userData.animParts.restY;
    }

    this.starts.push({
      tile,
      plungerBody,
      cx, cz,
      restY,
      pressedY,
      waitingMarbles,
      released: false
    });
  }

  _buildSwitch(sw) {
    const { tile, cx, yBase, cz, rotRad, yFloor } = sw;
    const rw = this.rapierWorld;
    tile.runtime.switchState = 0;

    const qTile = quatFromY(rotRad);
    const cosR = Math.cos(rotRad);
    const sinR = Math.sin(rotRad);
    const pivotLx = 0.20;
    const pivotLy = yFloor + 0.085;
    const px = cx + pivotLx * cosR;
    const pz = cz - pivotLx * sinR;
    const py = yBase + pivotLy;

    const anchor = rw.createRigidBody(
      RAPIER.RigidBodyDesc.fixed()
        .setTranslation(px, py, pz)
        .setRotation(toRapierQuat(qTile))
    );

    const qInit = qTile.clone().multiply(quatFromY(0.45));
    const paddleBody = rw.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(px, py, pz)
        .setRotation(toRapierQuat(qInit))
        .setAngularDamping(2.8)
        .setCanSleep(false)
    );
    const paddleColDesc = RAPIER.ColliderDesc.cuboid(0.24, 0.075, 0.032)
      .setTranslation(-0.22, 0, 0)
      .setFriction(0.08)
      .setRestitution(0.15)
      .setDensity(0)
      .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS)
      .setCollisionGroups(GROUPS_MECH);
    const paddleCol = rw.createCollider(paddleColDesc, paddleBody);
    this.colliderMeta.set(paddleCol.handle, { kind: 'switch_paddle', tileId: tile.id });
    paddleBody.setAdditionalMassProperties(
      0.045,
      { x: -0.20, y: 0, z: 0 },
      { x: 0.002, y: 0.0025, z: 0.002 },
      { x: 0, y: 0, z: 0, w: 1 },
      true
    );

    const joint = rw.createImpulseJoint(
      RAPIER.JointData.revolute({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }),
      anchor,
      paddleBody,
      true
    );
    joint.setLimits(-0.46, 0.46);
    joint.setContactsEnabled(false);

    const m = this.itemMeshes.get(tile.id);
    if (m?.userData.animParts?.paddlePivot) {
      m.userData.animParts.paddlePivot.rotation.y = 0.45;
    }

    this.switches.push({
      tile,
      qTile,
      paddleBody,
      joint,
      targetSign: 1,
      pendingFlipAt: null,
      lastFlipTime: -10
    });
  }

  _buildTransfer(tr) {
    const { tile, cx, yBase, cz, rotRad, yFloor } = tr;
    const rw = this.rapierWorld;

    const qTile = quatFromY(rotRad);
    const py = yBase + yFloor + 0.108;
    const restAngle = 0.028;

    const anchor = rw.createRigidBody(
      RAPIER.RigidBodyDesc.fixed()
        .setTranslation(cx, py, cz)
        .setRotation(toRapierQuat(qTile))
    );

    const qInit = qTile.clone().multiply(quatFromZ(restAngle));
    const cradleBody = rw.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(cx, py, cz)
        .setRotation(toRapierQuat(qInit))
        .setAngularDamping(0.08)
        .setCanSleep(false)
    );

    // Plancher rigide continu (zéro arête interne !) strictement affleurant aux lèvres d'entrée/sortie à ±0.032 rad
    const floorDesc = RAPIER.ColliderDesc.cuboid(0.735, 0.018, 0.135)
      .setTranslation(0, -0.084 - 0.018, 0)
      .setFriction(0.015)
      .setRestitution(0.03)
      .setDensity(0)
      .setCollisionGroups(GROUPS_MECH);
    rw.createCollider(floorDesc, cradleBody);

    // Deux parois latérales continues de guidage
    for (const sz of [-0.175, 0.175]) {
      const wallDesc = RAPIER.ColliderDesc.cuboid(0.735, 0.068, 0.022)
        .setTranslation(0, -0.084 + 0.055, sz)
        .setFriction(0.015)
        .setRestitution(0.08)
        .setDensity(0)
        .setCollisionGroups(GROUPS_MECH);
      rw.createCollider(wallDesc, cradleBody);
    }

    // Masse + vrai centre de gravité décentré (contrepoids arrière qui ramène le berceau à +0.028 rad par gravité !)
    cradleBody.setAdditionalMassProperties(
      0.024,
      { x: -0.005, y: -0.055, z: 0 },
      { x: 0.0012, y: 0.0012, z: 0.0018 },
      { x: 0, y: 0, z: 0, w: 1 },
      true
    );

    const joint = rw.createImpulseJoint(
      RAPIER.JointData.revolute({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }),
      anchor,
      cradleBody,
      true
    );
    joint.setLimits(-0.032, 0.032);
    joint.setContactsEnabled(false);

    const m = this.itemMeshes.get(tile.id);
    if (m?.userData.animParts?.cradlePivot) {
      m.userData.animParts.cradlePivot.rotation.z = restAngle;
    }

    tile.runtime.cradleAngle = restAngle;
    this.transfers.push({
      tile,
      qTile,
      cradleBody,
      joint,
      restAngle
    });
  }

  _buildBridge(br) {
    const { tile, cx, yBase, cz, rotRad, hingeX, hingeY, segCount, segLen, slopeAngle, restAngles, targetInfo } = br;
    const rw = this.rapierWorld;

    const qTile = quatFromY(rotRad);
    const localToWorld = (lx, ly, lz) => new THREE.Vector3(lx, ly, lz).applyQuaternion(qTile).add(new THREE.Vector3(cx, yBase, cz));
    const hingePos = localToWorld(hingeX, hingeY, 0);

    const anchor = rw.createRigidBody(
      RAPIER.RigidBodyDesc.fixed()
        .setTranslation(hingePos.x, hingePos.y, hingePos.z)
        .setRotation(toRapierQuat(qTile))
    );

    const links = [];
    const joints = [];
    const latched = [];
    let parentBody = anchor;
    let curWorldPos = hingePos.clone();
    let cumAngle = 0;

    for (let i = 0; i < segCount; i++) {
      const prevAngle = cumAngle;
      cumAngle += restAngles[i];
      if (i > 0) {
        const dir = new THREE.Vector3(segLen, 0, 0).applyQuaternion(qTile.clone().multiply(quatFromZ(prevAngle)));
        curWorldPos = curWorldPos.clone().add(dir);
      }

      const qLink = qTile.clone().multiply(quatFromZ(cumAngle));
      const body = rw.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(curWorldPos.x, curWorldPos.y, curWorldPos.z)
          .setRotation(toRapierQuat(qLink))
          .setAngularDamping(0.28)
          .setLinearDamping(0.08)
          .setCanSleep(false)
      );

      // Plancher plat du maillon + 2 joues latérales vertes (aucun vide à la charnière)
      const floorStart = 0.0;
      const floorLen = (segLen - floorStart) * 0.49;
      const floorCenter = floorStart + floorLen;
      const floorCol = rw.createCollider(
        RAPIER.ColliderDesc.cuboid(floorLen, 0.018, 0.14)
          .setTranslation(floorCenter, -0.018, 0)
          .setFriction(0.10)
          .setRestitution(0.06)
          .setDensity(0)
          .setCollisionGroups(GROUPS_BRIDGE),
        body
      );
      this.colliderMeta.set(floorCol.handle, { kind: 'bridge', tileId: tile.id, linkIdx: i });

      for (const sz of [-0.165, 0.165]) {
        const wCol = rw.createCollider(
          RAPIER.ColliderDesc.cuboid(segLen * 0.49, 0.058, 0.020)
            .setTranslation(segLen * 0.5, 0.048, sz)
            .setFriction(0.06)
            .setRestitution(0.10)
            .setDensity(0)
            .setCollisionGroups(GROUPS_BRIDGE),
          body
        );
        this.colliderMeta.set(wCol.handle, { kind: 'bridge', tileId: tile.id, linkIdx: i });
      }

      const linkMass = 0.0035;
      body.setAdditionalMassProperties(
        linkMass,
        { x: segLen * 0.5, y: 0, z: 0 },
        { x: 0.00025, y: 0.00025, z: 0.00035 },
        { x: 0, y: 0, z: 0, w: 1 },
        true
      );

      const anchor1 = i === 0 ? { x: 0, y: 0, z: 0 } : { x: segLen, y: 0, z: 0 };
      const joint = rw.createImpulseJoint(
        RAPIER.JointData.revolute(anchor1, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }),
        parentBody,
        body,
        true
      );
      joint.setContactsEnabled(false);

      if (i === 0) {
        joint.setLimits(slopeAngle - 0.015, restAngles[0] + 0.03);
      } else {
        // Maintient les maillons pliés bien groupés derrière la charnière tant que le pont n'est pas déclenché
        joint.setLimits(restAngles[i] - 0.02, restAngles[i] + 0.02);
      }

      links.push({ body, parentBody, qTile, restAngle: restAngles[i] });
      joints.push(joint);
      latched.push(false);
      parentBody = body;
    }

    tile.runtime.deployed = false;
    tile.runtime.deployProgress = 0;
    tile.runtime.latchedSoundPlayed = false;

    const m = this.itemMeshes.get(tile.id);
    const parts = m?.userData.animParts;
    if (parts?.bridgePivots && parts?.restAngles) {
      for (let i = 0; i < parts.bridgePivots.length; i++) {
        parts.bridgePivots[i].rotation.z = parts.restAngles[i];
      }
    }

    this.bridges.push({
      tile,
      qTile,
      anchor,
      hingePos,
      segLen,
      links,
      joints,
      latched,
      slopeAngle,
      targetInfo,
      tipped: false,
      baseLatched: false,
      fullyLocked: false,
      soundPlayed: false
    });
  }

  _buildZipline(zp) {
    const { conn, pA, pB, topA, topB, towerH, cableLen, cableDir, fromPort } = zp;
    const rw = this.rapierWorld;

    // Décale la nacelle de +0.22 devant la sortie de tA pour que son plancher soit affleurant (zéro marche !)
    const startOffset = 0.22;
    const pStart = pA.clone().addScaledVector(cableDir, startOffset);
    const travelLen = Math.max(0.1, cableLen - startOffset);

    const qPort = quatFromY(-fromPort * (Math.PI / 3));
    const anchor = rw.createRigidBody(
      RAPIER.RigidBodyDesc.fixed()
        .setTranslation(pStart.x, pStart.y, pStart.z)
        .setRotation(toRapierQuat(qPort))
    );

    const carriageBody = rw.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(pStart.x, pStart.y, pStart.z)
        .setRotation(toRapierQuat(qPort))
        .setLinearDamping(0.10)
        .setCanSleep(false)
    );
    carriageBody.setAdditionalMassProperties(
      0.20,
      { x: 0, y: 0, z: 0 },
      { x: 0.05, y: 0.05, z: 0.05 },
      { x: 0, y: 0, z: 0, w: 1 },
      true
    );

    // Berceau inférieur affleurant (écartement intérieur 0.326 >> diamètre bille 0.270 !)
    const floorCol = rw.createCollider(
      RAPIER.ColliderDesc.cuboid(0.22, 0.018, 0.19)
        .setTranslation(0, -BALL_R - 0.022, 0)
        .setFriction(0.14)
        .setRestitution(0.05)
        .setDensity(0)
        .setCollisionGroups(GROUPS_MECH),
      carriageBody
    );
    this.colliderMeta.set(floorCol.handle, { kind: 'zipline_cradle', connId: conn.id });

    for (const sz of [-0.185, 0.185]) {
      const sideCol = rw.createCollider(
        RAPIER.ColliderDesc.cuboid(0.22, 0.09, 0.022)
          .setTranslation(0, -0.02, sz)
          .setFriction(0.05)
          .setDensity(0)
          .setCollisionGroups(GROUPS_MECH),
        carriageBody
      );
      this.colliderMeta.set(sideCol.handle, { kind: 'zipline_cradle', connId: conn.id });
    }
    const backCol = rw.createCollider(
      RAPIER.ColliderDesc.cuboid(0.025, 0.10, 0.19)
        .setTranslation(-0.22, -0.01, 0)
        .setDensity(0)
        .setSensor(true) // Ouverte à l'entrée ; se referme dès que la bille est dans la nacelle !
        .setCollisionGroups(GROUPS_MECH),
      carriageBody
    );

    const frontGateCol = rw.createCollider(
      RAPIER.ColliderDesc.cuboid(0.025, 0.095, 0.19)
        .setTranslation(0.20, -0.02, 0)
        .setDensity(0)
        .setRestitution(0.05)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS)
        .setCollisionGroups(GROUPS_MECH),
      carriageBody
    );
    this.colliderMeta.set(frontGateCol.handle, { kind: 'zipline_gate', connId: conn.id });

    // Axe local du joint prismatique exprimé dans le repère de l'ancre (tournée de qPort)
    const localAxis = cableDir.clone().applyQuaternion(qPort.clone().invert()).normalize();
    const joint = rw.createImpulseJoint(
      RAPIER.JointData.prismatic({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: localAxis.x, y: localAxis.y, z: localAxis.z }),
      anchor,
      carriageBody,
      true
    );
    joint.setLimits(0, 0.005); // Loquet de départ jusqu'à l'arrivée d'une bille !
    joint.setContactsEnabled(false);

    const cm = this.connectorMeshes.get(conn.id);
    if (cm?.userData.animParts?.carriage) {
      cm.userData.animParts.carriage.position.set(pStart.x, pStart.y + towerH, pStart.z);
    }

    conn.runtime.fired = false;
    this.ziplines.push({
      conn,
      pA: pStart, pB, topA, topB, towerH, cableLen: travelLen, cableDir,
      qPort,
      carriageBody,
      backCol,
      frontGateCol,
      joint,
      released: false,
      backClosed: false,
      gateOpened: false
    });
  }

  _buildTrampoline(tp) {
    const { tile, cx, yBase, cz, rotRad, yFloor } = tp;
    const rw = this.rapierWorld;
    tile.runtime.bounceAnim = 0;

    // Membrane quasi-affleurante au port d'entrée pour que la bille roule sans obstacle sur la toile
    const tilt = 0.06;
    const qTile = quatFromY(rotRad);
    const qTilt = qTile.clone().multiply(quatFromZ(-tilt));
    const normal = new THREE.Vector3(0, 1, 0).applyQuaternion(qTilt).normalize();

    const body = rw.createRigidBody(
      RAPIER.RigidBodyDesc.fixed()
        .setTranslation(cx, yBase + yFloor - 0.020, cz)
        .setRotation(toRapierQuat(qTilt))
    );
    const col = rw.createCollider(
      RAPIER.ColliderDesc.cylinder(0.015, 0.48)
        .setFriction(0.06)
        .setRestitution(0.35)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS)
        .setCollisionGroups(GROUPS_STATIC),
      body
    );
    this.colliderMeta.set(col.handle, { kind: 'trampoline', tileId: tile.id });

    this.trampolines.push({
      tile,
      normal,
      forwardDir: new THREE.Vector3(1, 0, 0).applyQuaternion(qTile).normalize(),
      lastBounceByMarble: new Map()
    });
  }

  _buildCannon(cn) {
    const { tile, cx, yBase, cz, rotRad, yFloor } = cn;
    const rw = this.rapierWorld;
    tile.runtime.fired = false;
    tile.runtime.secondFired = false;
    tile.runtime.flashTimer = 0;

    const qTile = quatFromY(rotRad);
    const localToWorld = (lx, ly, lz) => new THREE.Vector3(lx, ly, lz).applyQuaternion(qTile).add(new THREE.Vector3(cx, yBase, cz));
    const fwdDir = new THREE.Vector3(1, 0, 0).applyQuaternion(qTile).normalize();

    const magnetCenter = localToWorld(-0.08, yFloor + 0.13, 0);
    const magnetBody = rw.createRigidBody(
      RAPIER.RigidBodyDesc.fixed()
        .setTranslation(magnetCenter.x, magnetCenter.y, magnetCenter.z)
        .setRotation(toRapierQuat(qTile))
    );
    const magnetCol = rw.createCollider(
      RAPIER.ColliderDesc.cuboid(0.18, 0.14, 0.19)
        .setFriction(0.15)
        .setRestitution(0.25)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS)
        .setCollisionGroups(GROUPS_STATIC),
      magnetBody
    );
    this.colliderMeta.set(magnetCol.handle, { kind: 'cannon_magnet', tileId: tile.id });

    // Deux vraies billes acier dynamiques alignées devant l'aimant (+0.235 et +0.505)
    const waitingMarbles = [];
    for (const lx of [0.235, 0.505]) {
      const p = localToWorld(lx, yFloor + BALL_R + 0.002, 0);
      const mb = this._createMarble(p, 0xe2e8f0, 'cannon_waiting');
      mb.ownerTileId = tile.id;
      mb.body.setLinearDamping(0.35);
      waitingMarbles.push(mb);
    }
    tile.runtime.waitingMarbles = waitingMarbles;

    this.cannons.push({
      tile,
      magnetCenter,
      backFace: localToWorld(-0.26, yFloor + BALL_R, 0),
      fwdDir,
      waitingMarbles,
      fired: false,
      secondFired: false
    });
  }

  _buildSplash(sp) {
    const { tile, cx, yBase, cz, rotRad, yFloor } = sp;
    const rw = this.rapierWorld;
    tile.runtime.triggered = false;
    tile.runtime.splashAnim = 0;

    const qTile = quatFromY(rotRad);
    const localToWorld = (lx, ly, lz) => new THREE.Vector3(lx, ly, lz).applyQuaternion(qTile).add(new THREE.Vector3(cx, yBase, cz));

    const hubBody = rw.createRigidBody(
      RAPIER.RigidBodyDesc.fixed()
        .setTranslation(cx, yBase + yFloor + 0.09, cz)
    );
    const hubCol = rw.createCollider(
      RAPIER.ColliderDesc.cylinder(0.09, 0.24)
        .setRestitution(0.25)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS)
        .setCollisionGroups(GROUPS_STATIC),
      hubBody
    );
    this.colliderMeta.set(hubCol.handle, { kind: 'splash_hub', tileId: tile.id });

    const dirs = [0, 2, 4];
    const colors = [0xe11d48, 0x2563eb, 0xf59e0b];
    const waitingMarbles = [];
    dirs.forEach((ld, idx) => {
      const a = dirAngle(ld);
      const p = localToWorld(Math.cos(a) * 0.39, yFloor + BALL_R + 0.015, Math.sin(a) * 0.39);
      const mb = this._createMarble(p, colors[idx], 'waiting');
      mb.ownerTileId = tile.id;
      mb.splashDir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).applyQuaternion(qTile).normalize();
      mb.body.lockTranslations(true, true);
      mb.body.lockRotations(true, true);
      waitingMarbles.push(mb);
    });
    tile.runtime.waitingMarbles = waitingMarbles;

    this.splashes.push({
      tile,
      center: new THREE.Vector3(cx, yBase + yFloor + 0.09, cz),
      waitingMarbles,
      triggered: false
    });
  }

  _createMarble(pos, color, state = 'active') {
    const mesh = buildMarbleMesh(color);
    mesh.position.copy(pos);
    this.marbleGroup.add(mesh);

    const rb = this.rapierWorld.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(pos.x, pos.y, pos.z)
        .setLinearDamping(0.018)
        .setAngularDamping(0.085)
        .setCcdEnabled(true)
        .setCanSleep(false)
    );
    const col = this.rapierWorld.createCollider(
      RAPIER.ColliderDesc.ball(BALL_R)
        .setMass(MARBLE_MASS)
        .setFriction(0.18)
        .setRestitution(0.24)
        .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Average)
        .setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Average)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS)
        .setCollisionGroups(GROUPS_MARBLE),
      rb
    );

    const marble = {
      id: this.nextMarbleId++,
      color,
      state,
      finished: false,
      finishZone: null,
      pos: pos.clone(),
      vel: new THREE.Vector3(),
      mesh,
      body: rb,
      collider: col
    };
    this.marbles.push(marble);
    this.marbleByCollider.set(col.handle, marble);
    this.colliderMeta.set(col.handle, { kind: 'marble', marbleId: marble.id });
    return marble;
  }

  start() {
    if (!this.rapierWorld) this.reset();
    if (this.elapsed === 0) {
      this._releaseStarts();
    }
    this.running = true;
  }

  pause() {
    this.running = false;
  }

  _releaseStarts() {
    let releasedAny = false;
    for (const s of this.starts) {
      if (s.released) continue;
      s.released = true;
      s.tile.runtime.launched = true;
      s.plungerBody.setNextKinematicTranslation({ x: s.cx, y: s.pressedY, z: s.cz });
      for (const mb of s.waitingMarbles) {
        if (mb.state === 'waiting') {
          mb.state = 'active';
          const a = dirAngle(mb.startDir);
          mb.body.setLinvel({
            x: Math.cos(a) * START_LAUNCH_SPEED,
            y: 0,
            z: Math.sin(a) * START_LAUNCH_SPEED
          }, true);
        }
      }
      releasedAny = true;
    }
    if (releasedAny) {
      sound.place();
      this._emitStats();
    }
  }

  _emitStats() {
    if (this.onStatsChange) {
      this.onStatsChange({
        finished: this.totalFinished,
        total: this.totalLaunched,
        active: this.getActiveMarbles().length
      });
    }
  }

  getActiveMarbles() {
    return this.marbles.filter(m => m.state === 'active' && !m.finished);
  }

  _playThrottledSfx(fn) {
    if (this.elapsed - this.lastSfxTime >= MIN_SFX_INTERVAL) {
      this.lastSfxTime = this.elapsed;
      fn();
    }
  }

  update(rawDt) {
    const dt = Math.min(rawDt, 0.05);
    this._updateParticles(dt);

    if (!this.running || !this.rapierWorld) {
      this._syncVisuals(dt);
      return;
    }

    if (this.elapsed === 0) {
      this._releaseStarts();
    }

    this.accumulator += dt;
    let steps = 0;
    while (this.accumulator >= SUBSTEP_DT && steps < MAX_SUBSTEPS) {
      this._stepPhysicsSubstep(SUBSTEP_DT);
      this.accumulator -= SUBSTEP_DT;
      this.elapsed += SUBSTEP_DT;
      steps++;
    }
    if (steps === MAX_SUBSTEPS) {
      this.accumulator = 0;
    }

    this._syncVisuals(dt);
  }

  _stepPhysicsSubstep(subDt) {
    const rw = this.rapierWorld;

    // 1. Champ magnétique local des canons (seule force non gravitaire ajoutée au canon)
    for (const cn of this.cannons) {
      if (cn.fired && cn.secondFired) continue;
      for (const m of this.marbles) {
        if (m.state !== 'active' || m.finished || m.ownerTileId === cn.tile.id) continue;
        const p = m.body.translation();
        const dx = cn.backFace.x - p.x;
        const dy = cn.backFace.y - p.y;
        const dz = cn.backFace.z - p.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist > 0.08 && dist < 0.72) {
          // Attire uniquement les billes venant de l'arrière du canon
          const along = (p.x - cn.magnetCenter.x) * cn.fwdDir.x + (p.z - cn.magnetCenter.z) * cn.fwdDir.z;
          if (along < -0.10) {
            const fMag = Math.min(2.8, 0.16 / (dist * dist + 0.03));
            m.body.addForce({
              x: (dx / dist) * fMag,
              y: 0,
              z: (dz / dist) * fMag
            }, true);
          }
        }
      }
    }

    // 2. Aiguillages : léger ressort bistable + bascule mécanique déclenchée par le passage d'une bille
    for (const sw of this.switches) {
      if (sw.pendingFlipAt !== null && this.elapsed >= sw.pendingFlipAt) {
        sw.targetSign = -sw.targetSign;
        sw.tile.runtime.switchState = sw.targetSign > 0 ? 0 : 1;
        sw.pendingFlipAt = null;
        sw.lastFlipTime = this.elapsed;
        sound.switchClick();
      }
      const ang = signedRelAngle(sw.qTile, toThreeQuat(sw.paddleBody.rotation()), 'y');
      const target = sw.targetSign * 0.45;
      const err = target - ang;
      sw.paddleBody.addTorque({ x: 0, y: err * 0.055, z: 0 }, true);
    }

    // 3. Ponts articulés : moteurs de rappel à l'ouverture une fois basculés au-delà de la verticale + verrouillage mécanique
    for (const br of this.bridges) {
      if (br.fullyLocked) continue;
      const baseAng = signedRelAngle(br.qTile, toThreeQuat(br.links[0].body.rotation()), 'z');
      if (!br.tipped && baseAng < 1.56) {
        br.tipped = true;
        br.tile.runtime.deployed = true;
        br.joints[0].configureMotorPosition(br.slopeAngle, 32.0, 3.0);
        for (let i = 1; i < br.links.length; i++) {
          const ra = br.links[i].restAngle;
          if (ra < 0) br.joints[i].setLimits(ra - 0.05, 0.015);
          else br.joints[i].setLimits(-0.015, ra + 0.05);
          br.joints[i].configureMotorPosition(0, 52.0, 4.4);
        }
        sound.bridgeLatch();
      }
      if (br.tipped) {
        for (let i = 1; i < br.links.length; i++) {
          if (br.latched[i]) continue;
          const qP = toThreeQuat(br.links[i].parentBody.rotation());
          const qC = toThreeQuat(br.links[i].body.rotation());
          const rel = signedRelAngle(qP, qC, 'z');
          if (Math.abs(rel) < 0.10) {
            br.joints[i].setLimits(-0.015, 0.015);
            br.latched[i] = true;
          }
        }
        if (!br.baseLatched && baseAng <= br.slopeAngle + 0.12) {
          br.joints[0].setLimits(br.slopeAngle - 0.015, br.slopeAngle + 0.015);
          br.baseLatched = true;
          if (br.targetInfo?.connected && !br.soundPlayed) {
            br.soundPlayed = true;
            sound.place();
          }
        }
        if (!br.fullyLocked && br.baseLatched && br.latched.slice(1).every(Boolean)) {
          br.fullyLocked = true;
          const qFlat = br.qTile.clone().multiply(quatFromZ(br.slopeAngle));
          const stepVec = new THREE.Vector3(br.segLen, 0, 0).applyQuaternion(qFlat);
          const rqFlat = toRapierQuat(qFlat);
          for (let i = 0; i < br.links.length; i++) {
            const pos = br.hingePos.clone().addScaledVector(stepVec, i);
            br.links[i].body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
            br.links[i].body.setTranslation({ x: pos.x, y: pos.y, z: pos.z }, true);
            br.links[i].body.setRotation(rqFlat, true);
          }
          br.tile.runtime.deployProgress = 1;
        } else {
          const progress = Math.max(0, Math.min(1, (1.62 - baseAng) / Math.max(0.1, 1.62 - br.slopeAngle)));
          br.tile.runtime.deployProgress = progress;
        }
      }
    }

    // Résistance au roulement réaliste dans les bols Vortex (le solveur sphère rigide n'a pas de rayon de contact)
    for (const v of this.vortices) {
      for (const m of this.marbles) {
        if (m.state !== 'active' || m.finished) continue;
        const p = m.body.translation();
        if (p.y < v.yBase + v.yFloor - 0.25 || p.y > v.yBase + v.yFloor + 0.38) continue;
        const rH = Math.hypot(p.x - v.cx, p.z - v.cz);
        if (rH > VORTEX_R_HOLE * 0.90 && rH < 0.78) {
          const k = Math.max(0, 1 - 0.75 * subDt);
          const lv = m.body.linvel();
          const av = m.body.angvel();
          m.body.setLinvel({ x: lv.x * k, y: lv.y, z: lv.z * k }, true);
          m.body.setAngvel({ x: av.x * k, y: av.y * k, z: av.z * k }, true);
        }
      }
    }

    // 4. Tyroliennes : fermeture paroi arrière dès qu'une bille entre + ouverture avant en bas du câble
    for (const zp of this.ziplines) {
      const cp = zp.carriageBody.translation();
      if (!zp.backClosed) {
        const invQ = zp.qPort.clone().invert();
        for (const m of this.marbles) {
          if (m.state !== 'active') continue;
          const mp = m.body.translation();
          const rel = new THREE.Vector3(mp.x - cp.x, mp.y - cp.y, mp.z - cp.z).applyQuaternion(invQ);
          if (rel.x > -0.04 && rel.x < 0.22 && Math.abs(rel.z) < 0.18 && Math.abs(rel.y) < 0.22) {
            zp.backClosed = true;
            zp.backCol.setSensor(false);
            if (!zp.released) {
              zp.released = true;
              zp.conn.runtime.fired = true;
              zp.joint.setLimits(0, zp.cableLen);
              sound.zipline();
            }
            break;
          }
        }
      }
      if (!zp.released) continue;
      const dist = Math.hypot(cp.x - zp.pA.x, cp.y - zp.pA.y, cp.z - zp.pA.z);
      if (!zp.gateOpened && dist >= zp.cableLen - 0.20) {
        zp.gateOpened = true;
        zp.frontGateCol.setSensor(true);
      }
    }

    // 5. Amortissement doux et détection des billes dans l'Arène d'arrivée
    for (const m of this.marbles) {
      if (m.state === 'waiting') continue;
      const p = m.body.translation();
      if (p.y < -10) {
        m.state = 'lost';
        m.mesh.visible = false;
        this._emitStats();
        continue;
      }
      if (m.finished) {
        const f = m.finishZone;
        const v = m.body.linvel();
        const av = m.body.angvel();
        const k = Math.max(0, 1 - 6.5 * subDt);
        const kA = Math.max(0, 1 - 5.5 * subDt);
        let vx = v.x * k;
        let vy = (f && v.y > 0.55 && p.y < f.floorY + 0.45) ? v.y * Math.max(0, 1 - 10 * subDt) : v.y;
        let vz = v.z * k;
        if (f && p.y >= f.floorY - 0.14 && p.y <= f.floorY + 0.45) {
          const dx = p.x - f.cx;
          const dz = p.z - f.cz;
          const dH = Math.hypot(dx, dz);
          if (dH > 0.48) {
            const nx = dx / dH;
            const nz = dz / dH;
            const vRad = vx * nx + vz * nz;
            if (vRad > 0) {
              vx -= nx * 1.25 * vRad;
              vz -= nz * 1.25 * vRad;
            }
            const pull = Math.min(2.5, (dH - 0.48) * 14.0) * subDt;
            vx -= nx * pull;
            vz -= nz * pull;
          }
        }
        m.body.setLinvel({ x: vx, y: vy, z: vz }, true);
        m.body.setAngvel({ x: av.x * kA, y: av.y * kA, z: av.z * kA }, true);
        continue;
      }
      for (const f of this.finishes) {
        const dH = Math.hypot(p.x - f.cx, p.z - f.cz);
        if (dH < 0.66 && p.y >= f.floorY - 0.14 && p.y <= f.floorY + 0.45) {
          this._finishMarble(m, f.tile, f);
          break;
        }
      }
    }

    // 6. Avance le monde physique unifié d'un sous-pas fixe
    rw.step(this.eventQueue);

    // Remet à zéro les forces externes manuelles pour le prochain sous-pas
    for (const m of this.marbles) m.body.resetForces(true);
    for (const sw of this.switches) sw.paddleBody.resetTorques(true);

    // 7. Traitement des événements de contact (Trampoline, Canon, Splash, Tyrolienne, Aiguillage)
    this.eventQueue.drainCollisionEvents((h1, h2, started) => {
      if (!started) return;
      const meta1 = this.colliderMeta.get(h1);
      const meta2 = this.colliderMeta.get(h2);
      if (!meta1 || !meta2) return;

      const pair = (a, b) => {
        if (a.kind === 'marble') return { marble: this.marbleByCollider.get(h1), other: b };
        if (b.kind === 'marble') return { marble: this.marbleByCollider.get(h2), other: a };
        return null;
      };
      const hit = pair(meta1, meta2);
      if (!hit || !hit.marble) return;
      const { marble, other } = hit;

      if (other.kind === 'trampoline') {
        const tp = this.trampolines.find(t => t.tile.id === other.tileId);
        if (tp) this._onTrampolineHit(tp, marble);
      } else if (other.kind === 'cannon_magnet') {
        const cn = this.cannons.find(c => c.tile.id === other.tileId);
        if (cn) this._onCannonHit(cn, marble);
      } else if (other.kind === 'splash_hub') {
        const sp = this.splashes.find(s => s.tile.id === other.tileId);
        if (sp) this._onSplashHit(sp, marble);
      } else if (other.kind === 'switch_paddle') {
        const sw = this.switches.find(s => s.tile.id === other.tileId);
        if (sw && sw.pendingFlipAt === null && this.elapsed - sw.lastFlipTime > 0.35) {
          sw.pendingFlipAt = this.elapsed + 0.16;
        }
      } else if (other.kind === 'zipline_gate') {
        const zp = this.ziplines.find(z => z.conn.id === other.connId);
        if (zp && !zp.released) {
          zp.released = true;
          zp.backClosed = true;
          zp.backCol.setSensor(false);
          zp.conn.runtime.fired = true;
          zp.joint.setLimits(0, zp.cableLen);
          sound.zipline();
        }
      } else if (other.kind === 'marble') {
        const otherMarble = this.marbles.find(m => m.id === other.marbleId);
        if (otherMarble) {
          const dv = marble.vel.distanceTo(otherMarble.vel);
          if (dv > 1.2) this._playThrottledSfx(() => sound.collide());
        }
      }
    });
  }

  _onTrampolineHit(tp, marble) {
    const last = tp.lastBounceByMarble.get(marble.id) ?? -10;
    if (this.elapsed - last < 0.22) return;
    const v = marble.body.linvel();
    const speed = Math.hypot(v.x, v.y, v.z);
    if (speed < 0.40) return;

    tp.lastBounceByMarble.set(marble.id, this.elapsed);
    tp.tile.runtime.bounceAnim = Math.min(1.0, 0.35 + speed * 0.14);
    sound.trampoline();

    // Impulsion élastique calibrée sur la membrane inclinée à 14°
    const hSpeed = Math.max(0.8, Math.hypot(v.x, v.z));
    const vh = Math.min(5.4, 0.30 * hSpeed + 3.30);
    const vy = Math.min(7.6, 4.90 + 0.28 * speed);
    marble.body.setLinvel({
      x: tp.forwardDir.x * vh,
      y: vy,
      z: tp.forwardDir.z * vh
    }, true);
    this._spawnSparks(new THREE.Vector3(marble.pos.x, marble.pos.y, marble.pos.z), 0x22c55e, 8);
  }

  _onCannonHit(cn, marble) {
    if (marble.ownerTileId === cn.tile.id) return;
    const v = marble.body.linvel();
    const vIn = Math.hypot(v.x, v.z);

    if (!cn.fired) {
      cn.fired = true;
      cn.tile.runtime.fired = true;
      cn.tile.runtime.flashTimer = 0.35;
      sound.cannon();

      // Maintient la bille entrante aimantée derrière le boîtier
      marble.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      marble.body.setLinearDamping(4.0);
      marble.state = 'locked';

      const front = cn.waitingMarbles.pop();
      if (front) {
        front.state = 'active';
        front.body.setLinearDamping(0.018);
        const vMag = 6.6;
        const vOut = Math.sqrt(vIn * vIn + vMag * vMag);
        front.body.setLinvel({
          x: cn.fwdDir.x * vOut,
          y: 0.08,
          z: cn.fwdDir.z * vOut
        }, true);
        this._spawnSparks(front.pos.clone(), 0xfef08a, 10);
        this._emitStats();
      }
    } else if (!cn.secondFired) {
      cn.secondFired = true;
      cn.tile.runtime.secondFired = true;
      sound.collide();
      const nextBall = cn.waitingMarbles.pop();
      if (nextBall) {
        nextBall.state = 'active';
        nextBall.body.setLinearDamping(0.018);
        const vOut = Math.max(1.2, vIn * 0.90);
        nextBall.body.setLinvel({
          x: cn.fwdDir.x * vOut,
          y: 0,
          z: cn.fwdDir.z * vOut
        }, true);
        this._emitStats();
      }
    }
  }

  _onSplashHit(sp, marble) {
    if (sp.triggered) return;
    const v = marble.body.linvel();
    const impact = Math.hypot(v.x, v.y, v.z);
    sp.triggered = true;
    sp.tile.runtime.triggered = true;
    sp.tile.runtime.splashAnim = 1.0;
    sound.splash();

    // La bille déclencheuse reste amortie dans le puits central
    marble.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    marble.body.setLinearDamping(6.0);
    marble.state = 'locked';
    this._spawnSparks(sp.center.clone(), 0x6dc21d, 12);

    const launchSpeed = Math.max(3.8, Math.min(5.0, 3.2 + 0.30 * impact));
    for (const wm of sp.waitingMarbles) {
      wm.state = 'active';
      wm.body.lockTranslations(false, true);
      wm.body.lockRotations(false, true);
      wm.body.setLinvel({
        x: wm.splashDir.x * launchSpeed,
        y: 0,
        z: wm.splashDir.z * launchSpeed
      }, true);
      this.totalLaunched += 1;
    }
    this.totalLaunched = Math.max(this.totalFinished, this.totalLaunched - 1);
    this._emitStats();
  }

  _finishMarble(m, finishTile, finishZone = null) {
    if (m.finished) return;
    m.finished = true;
    m.finishZone = finishZone;
    m.state = 'finished';
    if (finishTile) {
      finishTile.runtime.finishedCount = (finishTile.runtime.finishedCount ?? 0) + 1;
    }
    this.totalFinished += 1;
    sound.finish();
    this._spawnSparks(m.pos.clone(), 0x6dc21d, 18);
    this._emitStats();
  }

  _syncVisuals(dt) {
    // 1. Billes (position + quaternion exacts depuis Rapier3D)
    for (const m of this.marbles) {
      const p = m.body.translation();
      const q = m.body.rotation();
      const v = m.body.linvel();
      m.pos.set(p.x, p.y, p.z);
      m.vel.set(v.x, v.y, v.z);
      m.mesh.position.set(p.x, p.y, p.z);
      m.mesh.quaternion.set(q.x, q.y, q.z, q.w);
    }

    // 2. Boutons-poussoirs Départ
    for (const s of this.starts) {
      const mesh = this.itemMeshes.get(s.tile.id);
      const parts = mesh?.userData.animParts;
      if (parts?.plunger) {
        const targetY = s.released ? parts.pressedY : parts.restY;
        parts.plunger.position.y += (targetY - parts.plunger.position.y) * Math.min(1, dt * 18);
      }
    }

    // 3. Aiguillages
    for (const sw of this.switches) {
      const mesh = this.itemMeshes.get(sw.tile.id);
      const parts = mesh?.userData.animParts;
      if (parts?.paddlePivot) {
        parts.paddlePivot.rotation.y = signedRelAngle(sw.qTile, toThreeQuat(sw.paddleBody.rotation()), 'y');
      }
    }

    // 4. Transferts (rotation exacte du berceau physique)
    for (const tr of this.transfers) {
      const mesh = this.itemMeshes.get(tr.tile.id);
      const parts = mesh?.userData.animParts;
      if (parts?.cradlePivot) {
        const ang = signedRelAngle(tr.qTile, toThreeQuat(tr.cradleBody.rotation()), 'z');
        tr.tile.runtime.cradleAngle = ang;
        parts.cradlePivot.rotation.z = ang;
      }
    }

    // 5. Ponts articulés (angles relatifs exacts de chaque maillon Rapier3D !)
    for (const br of this.bridges) {
      const mesh = this.itemMeshes.get(br.tile.id);
      const parts = mesh?.userData.animParts;
      if (!parts?.bridgePivots) continue;
      for (let i = 0; i < br.links.length; i++) {
        const link = br.links[i];
        const qP = i === 0 ? br.qTile : toThreeQuat(link.parentBody.rotation());
        const qC = toThreeQuat(link.body.rotation());
        if (parts.bridgePivots[i]) {
          parts.bridgePivots[i].rotation.z = signedRelAngle(qP, qC, 'z');
        }
      }
    }

    // 6. Tyroliennes (nacelle glissant le long du câble)
    for (const zp of this.ziplines) {
      const cm = this.connectorMeshes.get(zp.conn.id);
      const parts = cm?.userData.animParts;
      if (parts?.carriage) {
        const cp = zp.carriageBody.translation();
        parts.carriage.position.set(cp.x, cp.y + parts.towerH, cp.z);
      }
    }

    // 7. Effets visuels rapides (flash canon & vibration membrane trampoline)
    for (const cn of this.cannons) {
      const mesh = this.itemMeshes.get(cn.tile.id);
      const flash = mesh?.userData.animParts?.flash;
      if (!flash) continue;
      if ((cn.tile.runtime.flashTimer ?? 0) > 0) {
        cn.tile.runtime.flashTimer -= dt;
        const k = Math.max(0, cn.tile.runtime.flashTimer / 0.35);
        flash.material.opacity = k;
        flash.scale.setScalar(1 + (1 - k) * 1.4);
      } else {
        flash.material.opacity = 0;
      }
    }

    for (const tp of this.trampolines) {
      const mesh = this.itemMeshes.get(tp.tile.id);
      const net = mesh?.userData.animParts?.net;
      if (!net) continue;
      if ((tp.tile.runtime.bounceAnim ?? 0) > 0) {
        tp.tile.runtime.bounceAnim = Math.max(0, tp.tile.runtime.bounceAnim - dt * 3.2);
        const osc = Math.sin(tp.tile.runtime.bounceAnim * Math.PI * 4) * tp.tile.runtime.bounceAnim * 0.14;
        net.position.y = -osc;
      } else {
        net.position.y = 0;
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
}
