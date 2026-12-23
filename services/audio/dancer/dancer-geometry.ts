import { ikOut, poseCurrent, solveTwoBone3D } from './pose';

// Pre-allocated 3D joints & projected 2D coordinates:
// 0: pelvis, 1: neck, 2: head, 3..5: L arm, 6..8: R arm, 9..11: L leg, 12..14: R leg,
// 15: L toe, 16: R toe, 17: L earcup, 18: R earcup, 19: visor L, 20: visor R, 21: head crown
export const JOINT_COUNT = 22;
export const jx = new Float64Array(JOINT_COUNT);
export const jy = new Float64Array(JOINT_COUNT);
export const jz = new Float64Array(JOINT_COUNT);
export const sx = new Float64Array(JOINT_COUNT);
export const sy = new Float64Array(JOINT_COUNT);
export const sScale = new Float64Array(JOINT_COUNT);

// Depth-sort buckets for 6 volumetric parts
export const PART_COUNT = 6;
export const partOrder: number[] = [0, 1, 2, 3, 4, 5];
export const partDepth = new Float64Array(PART_COUNT);

export function setJoint(idx: number, x: number, y: number, z: number): void {
  jx[idx] = x;
  jy[idx] = y;
  jz[idx] = z;
}

export function sortPartsByDepth(H: number): void {
  partDepth[0] = (jz[9] + jz[10] + jz[11]) / 3;
  partDepth[1] = (jz[12] + jz[13] + jz[14]) / 3;
  // Hoodie torso drapes over neutral hip sockets while forward kicks/arms still layer in front
  partDepth[2] = (jz[0] + jz[1]) * 0.5 + H * 0.055;
  partDepth[3] = (jz[3] + jz[4] + jz[5]) / 3;
  partDepth[4] = (jz[6] + jz[7] + jz[8]) / 3;
  partDepth[5] = jz[2] + H * 0.075;

  for (let i = 0; i < PART_COUNT; i++) {
    partOrder[i] = i;
  }
  for (let i = 1; i < PART_COUNT; i++) {
    const keyPart = partOrder[i];
    const keyDepth = partDepth[keyPart];
    let j = i - 1;
    while (j >= 0 && partDepth[partOrder[j]] > keyDepth) {
      partOrder[j + 1] = partOrder[j];
      j--;
    }
    partOrder[j + 1] = keyPart;
  }
}

function projectToeJoint(
  outIdx: number,
  kneeIdx: number,
  ankleIdx: number,
  localOutX: number,
  shoeLen: number,
  cosY: number,
  sinY: number,
  H: number
): void {
  const ax = jx[ankleIdx];
  const ay = jy[ankleIdx];
  const az = jz[ankleIdx];
  let sxv = ax - jx[kneeIdx];
  let syv = ay - jy[kneeIdx];
  let szv = az - jz[kneeIdx];
  const sLen = Math.sqrt(sxv * sxv + syv * syv + szv * szv) || 1;
  sxv /= sLen;
  syv /= sLen;
  szv /= sLen;

  // Local foot forward vector (slight outward splay + +Z forward) rotated by yaw
  const fx = localOutX * cosY + 0.975 * sinY;
  const fz = -localOutX * sinY + 0.975 * cosY;

  // Orthogonalize against shin direction so kicks and freezes tilt the shoe naturally
  const dot = fx * sxv + fz * szv;
  let tx = fx - dot * sxv;
  let ty = -dot * syv;
  let tz = fz - dot * szv;
  const tLen = Math.sqrt(tx * tx + ty * ty + tz * tz);
  if (tLen > 1e-4) {
    tx /= tLen;
    ty /= tLen;
    tz /= tLen;
  } else {
    tx = sinY;
    ty = 0;
    tz = cosY;
  }

  // Blend between flat floor-planted shoe (near ground) and shin-orthogonal shoe (kicks/freezes)
  const airBlend = ay < -H * 0.03 ? Math.min(1, (-ay - H * 0.03) / (H * 0.12)) : 0;
  const toeY = ay + ty * shoeLen * airBlend;
  setJoint(outIdx, ax + tx * shoeLen, toeY, az + tz * shoeLen);
}

export function projectSkeleton25D(
  H: number,
  anchorX: number,
  anchorZ: number,
  baselineY: number
): number {
  const headR = H * 0.076;
  const neckReach = H * 0.124;
  const torsoLen = H * 0.29;
  const shoulderHalfW = H * 0.118;
  const hipHalfW = H * 0.07;
  const upperArmLen = H * 0.185;
  const foreArmLen = H * 0.175;
  const thighLen = H * 0.22;
  const shinLen = H * 0.22;
  const shoeLen = H * 0.068;

  const yaw = poseCurrent[4];
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const tilt = poseCurrent[2];
  const pitch = poseCurrent[3];
  const sinT = Math.sin(tilt);
  const cosT = Math.cos(tilt);

  const pelX = poseCurrent[0] * H;
  const pelY = -H * 0.43 - poseCurrent[1] * H;
  const pelZ = anchorZ;
  setJoint(0, pelX, pelY, pelZ);

  const spineLocalX = sinT * torsoLen;
  const spineLocalY = -cosT * torsoLen;
  const spineLocalZ = Math.sin(pitch) * torsoLen * 0.6;
  const neckX = pelX + spineLocalX * cosY + spineLocalZ * sinY;
  const neckY = pelY + spineLocalY;
  const neckZ = pelZ - spineLocalX * sinY + spineLocalZ * cosY;
  setJoint(1, neckX, neckY, neckZ);

  const headTiltTotal = tilt + poseCurrent[6];
  const sinHT = Math.sin(headTiltTotal);
  const cosHT = Math.cos(headTiltTotal);
  const headOffsetX = sinHT * neckReach;
  const headOffsetY = -cosHT * neckReach + poseCurrent[5] * H;
  const headOffsetZ = Math.sin(pitch) * headR * 0.9;
  const headX = neckX + headOffsetX * cosY + headOffsetZ * sinY;
  const headY = neckY + headOffsetY;
  const headZ = neckZ - headOffsetX * sinY + headOffsetZ * cosY;
  setJoint(2, headX, headY, headZ);

  // Head-local basis vectors rotated by headTiltTotal and yaw for 3D accessories
  const hRightX = cosHT * cosY;
  const hRightY = sinHT;
  const hRightZ = -cosHT * sinY;
  const hUpX = sinHT * cosY;
  const hUpY = -cosHT;
  const hUpZ = -sinHT * sinY;
  const hFwdX = sinY;
  const hFwdY = Math.sin(pitch) * 0.35;
  const hFwdZ = cosY;

  setJoint(17, headX - hRightX * headR * 1.03, headY - hRightY * headR * 1.03, headZ - hRightZ * headR * 1.03);
  setJoint(18, headX + hRightX * headR * 1.03, headY + hRightY * headR * 1.03, headZ + hRightZ * headR * 1.03);
  const vCenterX = headX + hFwdX * headR * 0.74 + hUpX * headR * 0.06;
  const vCenterY = headY + hFwdY * headR * 0.74 + hUpY * headR * 0.06;
  const vCenterZ = headZ + hFwdZ * headR * 0.74 + hUpZ * headR * 0.06;
  setJoint(19, vCenterX - hRightX * headR * 0.56, vCenterY - hRightY * headR * 0.56, vCenterZ - hRightZ * headR * 0.56);
  setJoint(20, vCenterX + hRightX * headR * 0.56, vCenterY + hRightY * headR * 0.56, vCenterZ + hRightZ * headR * 0.56);
  setJoint(
    21,
    headX + hUpX * headR * 1.13 - hFwdX * headR * 0.04,
    headY + hUpY * headR * 1.13 - hFwdY * headR * 0.04,
    headZ + hUpZ * headR * 1.13 - hFwdZ * headR * 0.04
  );

  setJoint(3, neckX - shoulderHalfW * cosY, neckY - sinT * shoulderHalfW, neckZ + shoulderHalfW * sinY);
  setJoint(6, neckX + shoulderHalfW * cosY, neckY + sinT * shoulderHalfW, neckZ - shoulderHalfW * sinY);
  setJoint(9, pelX - hipHalfW * cosY, pelY - sinT * hipHalfW * 0.5, pelZ + hipHalfW * sinY);
  setJoint(12, pelX + hipHalfW * cosY, pelY + sinT * hipHalfW * 0.5, pelZ - hipHalfW * sinY);

  const lHandWorldX = neckX + poseCurrent[7] * H * cosY + poseCurrent[9] * H * sinY;
  const lHandWorldY = neckY + poseCurrent[8] * H;
  const lHandWorldZ = neckZ - poseCurrent[7] * H * sinY + poseCurrent[9] * H * cosY;

  const rHandWorldX = neckX + poseCurrent[10] * H * cosY + poseCurrent[12] * H * sinY;
  const rHandWorldY = neckY + poseCurrent[11] * H;
  const rHandWorldZ = neckZ - poseCurrent[10] * H * sinY + poseCurrent[12] * H * cosY;

  const lFootWorldX = poseCurrent[13] * H * cosY + poseCurrent[15] * H * sinY;
  const lFootWorldY = -poseCurrent[14] * H;
  const lFootWorldZ = anchorZ - poseCurrent[13] * H * sinY + poseCurrent[15] * H * cosY;

  const rFootWorldX = poseCurrent[16] * H * cosY + poseCurrent[18] * H * sinY;
  const rFootWorldY = -poseCurrent[17] * H;
  const rFootWorldZ = anchorZ - poseCurrent[16] * H * sinY + poseCurrent[18] * H * cosY;

  const lElPoleX = -0.45 * cosY - 0.85 * sinY;
  const lElPoleZ = 0.45 * sinY - 0.85 * cosY;
  solveTwoBone3D(jx[3], jy[3], jz[3], lHandWorldX, lHandWorldY, lHandWorldZ, upperArmLen, foreArmLen, lElPoleX, 0.1, lElPoleZ);
  setJoint(4, ikOut[0], ikOut[1], ikOut[2]);
  setJoint(5, ikOut[3], ikOut[4], ikOut[5]);

  const rElPoleX = 0.45 * cosY - 0.85 * sinY;
  const rElPoleZ = -0.45 * sinY - 0.85 * cosY;
  solveTwoBone3D(jx[6], jy[6], jz[6], rHandWorldX, rHandWorldY, rHandWorldZ, upperArmLen, foreArmLen, rElPoleX, 0.1, rElPoleZ);
  setJoint(7, ikOut[0], ikOut[1], ikOut[2]);
  setJoint(8, ikOut[3], ikOut[4], ikOut[5]);

  const lKneePoleX = -0.35 * cosY + 0.95 * sinY;
  const lKneePoleZ = 0.35 * sinY + 0.95 * cosY;
  solveTwoBone3D(jx[9], jy[9], jz[9], lFootWorldX, lFootWorldY, lFootWorldZ, thighLen, shinLen, lKneePoleX, 0, lKneePoleZ);
  setJoint(10, ikOut[0], ikOut[1], ikOut[2]);
  setJoint(11, ikOut[3], ikOut[4], ikOut[5]);

  const rKneePoleX = 0.35 * cosY + 0.95 * sinY;
  const rKneePoleZ = -0.35 * sinY + 0.95 * cosY;
  solveTwoBone3D(jx[12], jy[12], jz[12], rFootWorldX, rFootWorldY, rFootWorldZ, thighLen, shinLen, rKneePoleX, 0, rKneePoleZ);
  setJoint(13, ikOut[0], ikOut[1], ikOut[2]);
  setJoint(14, ikOut[3], ikOut[4], ikOut[5]);

  projectToeJoint(15, 10, 11, -0.34, shoeLen, cosY, sinY, H);
  projectToeJoint(16, 13, 14, 0.34, shoeLen, cosY, sinY, H);

  const focal = H * 2.8;
  for (let i = 0; i < JOINT_COUNT; i++) {
    const pScale = focal / Math.max(H * 0.8, focal - jz[i]);
    sScale[i] = pScale;
    sx[i] = anchorX + jx[i] * pScale;
    sy[i] = baselineY + jy[i] * pScale;
  }

  sortPartsByDepth(H);
  return focal / Math.max(H * 0.8, focal - anchorZ);
}
