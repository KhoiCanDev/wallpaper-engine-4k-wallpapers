// Pose vector indices (normalized to dancer height H):
// 0: hipX, 1: hipY, 2: torsoTilt, 3: torsoPitch, 4: yaw,
// 5: headBob, 6: headTilt,
// 7..9: lHand (x,y,z), 10..12: rHand (x,y,z),
// 13..15: lFoot (x,y,z), 16..18: rFoot (x,y,z)
export const POSE_FIELDS = 19;

export const poseCurrent = new Float64Array(POSE_FIELDS);
export const poseTargetBuf = new Float64Array(POSE_FIELDS);
export const posePrevBuf = new Float64Array(POSE_FIELDS);

// Scratch output [jx, jy, jz, ex, ey, ez] for 3D 2-bone IK solver
export const ikOut = new Float64Array(6);

export function wrapAngle(rad: number): number {
  let a = rad % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  else if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function clamp(val: number, min: number, max: number): number {
  return val < min ? min : val > max ? max : val;
}

export function writePose(
  target: Float64Array,
  hipX: number,
  hipY: number,
  torsoTilt: number,
  torsoPitch: number,
  yaw: number,
  headBob: number,
  headTilt: number,
  lHandX: number,
  lHandY: number,
  lHandZ: number,
  rHandX: number,
  rHandY: number,
  rHandZ: number,
  lFootX: number,
  lFootY: number,
  lFootZ: number,
  rFootX: number,
  rFootY: number,
  rFootZ: number
): void {
  target[0] = hipX;
  target[1] = hipY;
  target[2] = torsoTilt;
  target[3] = torsoPitch;
  target[4] = yaw;
  target[5] = headBob;
  target[6] = headTilt;
  target[7] = lHandX;
  target[8] = lHandY;
  target[9] = lHandZ;
  target[10] = rHandX;
  target[11] = rHandY;
  target[12] = rHandZ;
  target[13] = lFootX;
  target[14] = lFootY;
  target[15] = lFootZ;
  target[16] = rFootX;
  target[17] = rFootY;
  target[18] = rFootZ;
}

export function solveTwoBone3D(
  ax: number,
  ay: number,
  az: number,
  tx: number,
  ty: number,
  tz: number,
  len1: number,
  len2: number,
  poleX: number,
  poleY: number,
  poleZ: number
): void {
  let dx = tx - ax;
  let dy = ty - ay;
  let dz = tz - az;
  let dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (dist < 1e-4) {
    dx = 0;
    dy = 1;
    dz = 0;
    dist = 1e-4;
  }

  const maxReach = len1 + len2 - 0.004;
  const minReach = Math.abs(len1 - len2) + 0.004;
  const clampedDist = clamp(dist, minReach, maxReach);
  const ux = dx / dist;
  const uy = dy / dist;
  const uz = dz / dist;

  let cosA = (len1 * len1 + clampedDist * clampedDist - len2 * len2) / (2 * len1 * clampedDist);
  cosA = clamp(cosA, -1, 1);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

  const dotPU = poleX * ux + poleY * uy + poleZ * uz;
  let px = poleX - dotPU * ux;
  let py = poleY - dotPU * uy;
  let pz = poleZ - dotPU * uz;
  let pLen = Math.sqrt(px * px + py * py + pz * pz);
  if (pLen < 1e-4) {
    px = Math.abs(ux) < 0.8 ? 1 : 0;
    py = 0;
    pz = Math.abs(ux) < 0.8 ? 0 : 1;
    const d2 = px * ux + py * uy + pz * uz;
    px -= d2 * ux;
    py -= d2 * uy;
    pz -= d2 * uz;
    pLen = Math.sqrt(px * px + py * py + pz * pz) || 1;
  }
  px /= pLen;
  py /= pLen;
  pz /= pLen;

  ikOut[0] = ax + (ux * cosA + px * sinA) * len1;
  ikOut[1] = ay + (uy * cosA + py * sinA) * len1;
  ikOut[2] = az + (uz * cosA + pz * sinA) * len1;
  ikOut[3] = ax + ux * clampedDist;
  ikOut[4] = ay + uy * clampedDist;
  ikOut[5] = az + uz * clampedDist;
}
