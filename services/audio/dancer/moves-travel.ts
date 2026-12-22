import { writePose } from './pose';

export function applyTravelMove(
  target: Float64Array,
  v: number,
  groovePhase: number,
  stageDir: number,
  activeEnergy: number,
  bounce: number,
  hop: number
): void {
  const isMoonwalk = v === 1 || v === 5;
  const ph = v === 5 ? groovePhase * 1.5 : groovePhase;
  const c1 = Math.cos(ph);
  const s1 = Math.sin(ph);

  const yaw = isMoonwalk ? -stageDir * 1.24 : v === 2 ? stageDir * 0.25 : stageDir * 1.18;
  let hipX = 0;
  let hipY = -bounce + hop * 0.5;
  let torsoTilt = 0;
  const torsoPitch = isMoonwalk ? -0.1 : v === 4 ? 0.14 : 0.08;
  const headBob = bounce * 0.35;
  let headTilt = 0;

  const strideZ = c1 * (0.16 + activeEnergy * 0.06);
  let lFootX = -0.065;
  let rFootX = 0.065;
  let lFootZ = isMoonwalk ? strideZ : -strideZ;
  let rFootZ = isMoonwalk ? -strideZ : strideZ;
  let lFootY = Math.max(0, isMoonwalk ? -s1 : s1) * (0.065 + activeEnergy * 0.04) + hop * 0.35;
  let rFootY = Math.max(0, isMoonwalk ? s1 : -s1) * (0.065 + activeEnergy * 0.04) + hop * 0.35;

  let lHandX = -0.14;
  let rHandX = 0.14;
  let lHandY = 0.12 - Math.abs(c1) * 0.07;
  let rHandY = 0.12 - Math.abs(c1) * 0.07;
  let lHandZ = isMoonwalk ? -strideZ * 0.85 : strideZ * 1.15;
  let rHandZ = isMoonwalk ? strideZ * 0.85 : -strideZ * 1.15;

  if (isMoonwalk) {
    hipY = -0.03 - bounce * 0.35;
    lHandY = -0.16;
    rHandY = 0.14;
    lHandZ = 0.12;
  } else if (v === 2) {
    // Smooth Sidewalk Glide (front-facing lateral slide)
    hipX = c1 * 0.07;
    torsoTilt = -c1 * 0.06;
    lFootX = -0.12 + c1 * 0.09;
    rFootX = 0.12 + c1 * 0.09;
    lFootZ = 0;
    rFootZ = 0;
    lFootY = Math.max(0, -s1) * 0.04;
    rFootY = Math.max(0, s1) * 0.04;
    lHandX = -0.22;
    rHandX = 0.22;
    lHandY = 0.08;
    rHandY = 0.08;
    lHandZ = 0.1;
    rHandZ = 0.1;
  } else if (v === 3) {
    // Happy Skip & Hop
    const skip = Math.abs(s1) * 0.12 + hop;
    hipY = -0.01 + skip * 0.65;
    lFootY = Math.max(0, s1) * 0.13 + skip * 0.5;
    rFootY = Math.max(0, -s1) * 0.13 + skip * 0.5;
    lHandY = -0.06 - Math.max(0, -c1) * 0.18;
    rHandY = -0.06 - Math.max(0, c1) * 0.18;
  } else if (v === 4) {
    // Swagger Walk
    const dip = Math.max(0, c1) * 0.08;
    hipY = -0.05 - dip;
    torsoTilt = stageDir * 0.1 + c1 * 0.08;
    headTilt = -0.08;
    lHandY = 0.16;
    rHandY = 0.16;
  }

  writePose(
    target,
    hipX, hipY, torsoTilt, torsoPitch, yaw, headBob, headTilt,
    lHandX, lHandY, lHandZ, rHandX, rHandY, rHandZ,
    lFootX, lFootY, lFootZ, rFootX, rFootY, rFootZ
  );
}
