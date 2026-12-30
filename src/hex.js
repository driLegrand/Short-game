import * as THREE from 'three';
import { BOARD_RADIUS, HEX_R, HEX_APOTHEM, HALF_LEVEL_H, BOARD_TOP_Y, TRACK_OFFSET_Y, BALL_R } from './config.js';

// 6 directions axiales (pointy-top hex) correspondant aux angles 0°, 60°, 120°, 180°, 240°, 300° dans le plan (X, Z)
export const HEX_DIRS = [
  { q:  1, r:  0 }, // 0 : +X (0°)
  { q:  0, r:  1 }, // 1 : 60°
  { q: -1, r:  1 }, // 2 : 120°
  { q: -1, r:  0 }, // 3 : -X (180°)
  { q:  0, r: -1 }, // 4 : 240°
  { q:  1, r: -1 }  // 5 : 300°
];

export function dirAngle(dir) {
  return (((dir % 6) + 6) % 6) * (Math.PI / 3);
}

export function dirVector2(dir) {
  const a = dirAngle(dir);
  return { x: Math.cos(a), z: Math.sin(a) };
}

export function oppositeDir(dir) {
  return (dir + 3) % 6;
}

export function localToWorldDir(localDir, rot) {
  return (((localDir + rot) % 6) + 6) % 6;
}

export function worldToLocalDir(worldDir, rot) {
  return (((worldDir - rot) % 6) + 6) % 6;
}

// Conversion coordonnées axiales (q, r) -> monde (x, z)
export function hexToWorld(q, r) {
  const x = HEX_R * Math.sqrt(3) * (q + r * 0.5);
  const z = HEX_R * 1.5 * r;
  return { x, z };
}

// Conversion monde (x, z) -> coordonnées axiales arrondies (q, r)
export function worldToHex(x, z) {
  const qf = (Math.sqrt(3) / 3 * x - (1 / 3) * z) / HEX_R;
  const rf = ((2 / 3) * z) / HEX_R;
  return axialRound(qf, rf);
}

export function axialRound(qf, rf) {
  const sf = -qf - rf;
  let q = Math.round(qf);
  let r = Math.round(rf);
  let s = Math.round(sf);

  const qDiff = Math.abs(q - qf);
  const rDiff = Math.abs(r - rf);
  const sDiff = Math.abs(s - sf);

  if (qDiff > rDiff && qDiff > sDiff) {
    q = -r - s;
  } else if (rDiff > sDiff) {
    r = -q - s;
  }
  return { q, r };
}

export function hexDistance(q1, r1, q2, r2) {
  const dq = q2 - q1;
  const dr = r2 - r1;
  return (Math.abs(dq) + Math.abs(dq + dr) + Math.abs(dr)) / 2;
}

export function isInsideBoard(q, r) {
  return Number.isFinite(q) && Number.isFinite(r);
}

export function hexKey(q, r) {
  return `${q},${r}`;
}

export function halfToY(baseHalf) {
  return BOARD_TOP_Y + baseHalf * HALF_LEVEL_H;
}

export function trackY(baseHalf) {
  return halfToY(baseHalf) + TRACK_OFFSET_Y;
}

// Position 3D exacte d'un port en bordure d'hexagone
export function getPortWorldPos(q, r, portBaseHalf, worldDir, inset = 0.0) {
  const { x, z } = hexToWorld(q, r);
  const a = dirAngle(worldDir);
  const dist = HEX_APOTHEM - inset;
  return new THREE.Vector3(
    x + Math.cos(a) * dist,
    trackY(portBaseHalf),
    z + Math.sin(a) * dist
  );
}

// Vérifie si deux hexagones sont alignés sur l'un des 6 axes. Retourne { dir, dist } ou null.
export function getAlignedDirection(q1, r1, q2, r2) {
  const dq = q2 - q1;
  const dr = r2 - r1;
  if (dq === 0 && dr === 0) return null;

  for (let d = 0; d < 6; d++) {
    const v = HEX_DIRS[d];
    // Vérifie si (dq, dr) = k * (v.q, v.r) pour un entier k > 0
    let k = 0;
    if (v.q !== 0) {
      if (dq % v.q !== 0) continue;
      k = dq / v.q;
      if (k > 0 && k * v.r === dr) return { dir: d, dist: k };
    } else if (v.r !== 0) {
      if (dr % v.r !== 0) continue;
      k = dr / v.r;
      if (k > 0 && k * v.q === dq) return { dir: d, dist: k };
    }
  }
  return null;
}

export function allBoardHexes() {
  const list = [];
  for (let q = -BOARD_RADIUS; q <= BOARD_RADIUS; q++) {
    const r1 = Math.max(-BOARD_RADIUS, -q - BOARD_RADIUS);
    const r2 = Math.min(BOARD_RADIUS, -q + BOARD_RADIUS);
    for (let r = r1; r <= r2; r++) {
      list.push({ q, r });
    }
  }
  return list;
}

// Génère les points locaux 3D de la Spirale avec entrée ET sortie parfaitement tangentes (zéro angle vif !)
// Utilisé à l'identique par la physique (world.js) et par le maillage 3D (meshes.js).
export function sampleSpiralLocalPoints(yTop, yBot, rHelix = 0.52) {
  const pts = [];
  const dyIn = 0.08;
  const dyOut = 0.08;
  const yHTop = yTop - dyIn;
  const yHBot = yBot + dyOut;

  const sampleCubic = (p0, p1, p2, p3, steps, skipFirst = false) => {
    for (let i = skipFirst ? 1 : 0; i <= steps; i++) {
      const t = i / steps;
      const mt = 1 - t;
      pts.push(new THREE.Vector3(
        mt * mt * mt * p0.x + 3 * mt * mt * t * p1.x + 3 * mt * t * t * p2.x + t * t * t * p3.x,
        mt * mt * mt * p0.y + 3 * mt * mt * t * p1.y + 3 * mt * t * t * p2.y + t * t * t * p3.y,
        mt * mt * mt * p0.z + 3 * mt * mt * t * p1.z + 3 * mt * t * t * p2.z + t * t * t * p3.z
      ));
    }
  };

  // 1. Rampe d'entrée courbe : port 3 (-HEX_APOTHEM, yTop, 0) tangente (+X) -> début hélice (0, yHTop, -rHelix) tangente (+X)
  sampleCubic(
    new THREE.Vector3(-HEX_APOTHEM, yTop, 0),
    new THREE.Vector3(-HEX_APOTHEM * 0.48, yTop - dyIn * 0.25, 0),
    new THREE.Vector3(-HEX_APOTHEM * 0.48, yTop - dyIn * 0.75, -rHelix),
    new THREE.Vector3(0, yHTop, -rHelix),
    22,
    false
  );

  // 2. Hélice descendante : 2 tours complets (angle -PI/2 -> +3.5*PI, tangente (+X) aux deux extrémités !)
  const helixSteps = 96;
  for (let i = 1; i <= helixSteps; i++) {
    const t = i / helixSteps;
    const ang = -Math.PI / 2 + t * Math.PI * 4;
    pts.push(new THREE.Vector3(
      Math.cos(ang) * rHelix,
      yHTop + (yHBot - yHTop) * t,
      Math.sin(ang) * rHelix
    ));
  }

  // 3. Rampe de sortie courbe : fin hélice (0, yHBot, -rHelix) tangente (+X) -> port 0 (+HEX_APOTHEM, yBot, 0) tangente (+X)
  sampleCubic(
    new THREE.Vector3(0, yHBot, -rHelix),
    new THREE.Vector3(HEX_APOTHEM * 0.48, yHBot - dyOut * 0.25, -rHelix),
    new THREE.Vector3(HEX_APOTHEM * 0.48, yHBot - dyOut * 0.75, 0),
    new THREE.Vector3(HEX_APOTHEM, yBot, 0),
    22,
    true
  );

  return pts;
}

// Échantillonne une courbe de Bézier cubique 3D
export function sampleCubicBezier(p0, p1, p2, p3, steps = 20) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    pts.push(new THREE.Vector3(
      mt * mt * mt * p0.x + 3 * mt * mt * t * p1.x + 3 * mt * t * t * p2.x + t * t * t * p3.x,
      mt * mt * mt * p0.y + 3 * mt * mt * t * p1.y + 3 * mt * t * t * p2.y + t * t * t * p3.y,
      mt * mt * mt * p0.z + 3 * mt * mt * t * p1.z + 3 * mt * t * t * p2.z + t * t * t * p3.z
    ));
  }
  return pts;
}

// Courbe locale C¹ strictement tangente aux ports pour Virage 120° (zéro cassure angulaire à l'entrée)
export function sampleCurve120LocalPoints(yFloor, startL = 3, endL = 2, steps = 20, handle = 0.50) {
  const a0 = dirAngle(startL);
  const a1 = dirAngle(endL);
  const c0 = Math.cos(a0), s0 = Math.sin(a0);
  const c1 = Math.cos(a1), s1 = Math.sin(a1);
  const p0 = new THREE.Vector3(c0 * HEX_APOTHEM, yFloor, s0 * HEX_APOTHEM);
  const p1 = new THREE.Vector3(p0.x - c0 * handle, yFloor, p0.z - s0 * handle);
  const p3 = new THREE.Vector3(c1 * HEX_APOTHEM, yFloor, s1 * HEX_APOTHEM);
  const p2 = new THREE.Vector3(p3.x - c1 * handle, yFloor, p3.z - s1 * handle);
  return sampleCubicBezier(p0, p1, p2, p3, steps);
}

// Courbe locale C¹ strictement tangente aux ports pour Double virage (séparation centrale sans chevauchement)
export function sampleCurveDoubleLocalPoints(yFloor, dA, dB, steps = 18, handle = 0.48) {
  const a0 = dirAngle(dA);
  const a1 = dirAngle(dB);
  const c0 = Math.cos(a0), s0 = Math.sin(a0);
  const c1 = Math.cos(a1), s1 = Math.sin(a1);
  const p0 = new THREE.Vector3(c0 * HEX_APOTHEM, yFloor, s0 * HEX_APOTHEM);
  const p1 = new THREE.Vector3(p0.x - c0 * handle, yFloor, p0.z - s0 * handle);
  const p3 = new THREE.Vector3(c1 * HEX_APOTHEM, yFloor, s1 * HEX_APOTHEM);
  const p2 = new THREE.Vector3(p3.x - c1 * handle, yFloor, p3.z - s1 * handle);
  return sampleCubicBezier(p0, p1, p2, p3, steps);
}

// Polyligne 3D au niveau du plancher de piste (trackY - BALL_R) partagée entre collider et mesh de rail
export function sampleRailFloorPoints(tA, tB, hA, hB, fromPort, toPort, dist, opts = {}) {
  const isSteepShort = dist === 1 && hA !== hB;
  const inset = isSteepShort ? 0.18 : (opts.flatAdjacentInset && dist === 1 ? 0.16 : 0.0);
  const pA = getPortWorldPos(tA.q, tA.r, hA, fromPort, inset);
  const pB = getPortWorldPos(tB.q, tB.r, hB, toPort, inset);
  pA.y -= BALL_R;
  pB.y -= BALL_R;
  if (pA.distanceTo(pB) < 0.02) return [];

  const dy = pB.y - pA.y;
  const steps = Math.abs(dy) > 0.02 ? (isSteepShort ? 16 : 24) : 8;
  const pts = [];
  const f = 0.20;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const p = new THREE.Vector3().lerpVectors(pA, pB, t);
    if (Math.abs(dy) > 0.02) {
      let s;
      if (t < f) s = (t * t) / (2 * f * (1 - f));
      else if (t <= 1 - f) s = (t - f * 0.5) / (1 - f);
      else {
        const u = 1 - t;
        s = 1 - (u * u) / (2 * f * (1 - f));
      }
      p.y = pA.y + dy * s;
    }
    pts.push(p);
  }
  return pts;
}
