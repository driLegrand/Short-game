import * as THREE from 'three';
import { BOARD_RADIUS, HEX_R, HEX_APOTHEM, HALF_LEVEL_H, BOARD_TOP_Y, TRACK_OFFSET_Y } from './config.js';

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
  return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) <= BOARD_RADIUS;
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
