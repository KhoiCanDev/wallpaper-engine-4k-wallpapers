import { ikOut, poseCurrent, solveTwoBone3D } from './pose';

// Pre-allocated 3D joints & projected 2D coordinates (15 joints)
export const JOINT_COUNT = 15;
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

export function sortPartsByDepth(): void {
  partDepth[0] = (jz[9] + jz[10] + jz[11]) / 3;
  partDepth[1] = (jz[12] + jz[13] + jz[14]) / 3;
  partDepth[2] = (jz[0] + jz[1]) * 0.5;
  partDepth[3] = (jz[3] + jz[4] + jz[5]) / 3;
  partDepth[4] = (jz[6] + jz[7] + jz[8]) / 3;
  partDepth[5] = jz[2];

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

export function projectSkeleton25D(
  H: number,
  anchorX: number,
  anchorZ: number,
  baselineY: number
): number {
  const headR = H * 0.095;
  const torsoLen = H * 0.29;
  const shoulderHalfW = H * 0.115;
  const hipHalfW = H * 0.07;
  const upperArmLen = H * 0.185;
  const foreArmLen = H * 0.175;
  const thighLen = H * 0.22;
  const shinLen = H * 0.22;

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

  const headOffsetX = Math.sin(tilt + poseCurrent[6]) * (headR * 1.48);
  const headOffsetY = -Math.cos(tilt + poseCurrent[6]) * (headR * 1.48) + poseCurrent[5] * H;
  const headOffsetZ = Math.sin(pitch) * headR * 0.8;
  setJoint(
    2,
    neckX + headOffsetX * cosY + headOffsetZ * sinY,
    neckY + headOffsetY,
    neckZ - headOffsetX * sinY + headOffsetZ * cosY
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

  const focal = H * 2.8;
  for (let i = 0; i < JOINT_COUNT; i++) {
    const pScale = focal / Math.max(H * 0.8, focal - jz[i]);
    sScale[i] = pScale;
    sx[i] = anchorX + jx[i] * pScale;
    sy[i] = baselineY + jy[i] * pScale;
  }

  sortPartsByDepth();
  return focal / Math.max(H * 0.8, focal - anchorZ);
}
