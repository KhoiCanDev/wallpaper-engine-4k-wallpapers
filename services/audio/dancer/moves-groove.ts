import { writePose } from './pose';

export function applyGrooveMove(
  target: Float64Array,
  v: number,
  groovePhase: number,
  beatPulse: number,
  activeEnergy: number,
  midEnergy: number,
  bounce: number,
  hop: number,
  armAmp: number
): void {
  const ph = v === 2 ? groovePhase * 2 : groovePhase;
  const c1 = Math.cos(ph);
  const s1 = Math.sin(ph);
  const c2 = Math.cos(ph * 2);
  const absC1 = Math.abs(c1);

  let hipX = c1 * (0.04 + midEnergy * 0.045);
  let hipY = -bounce + hop;
  let torsoTilt = c1 * (0.07 + midEnergy * 0.1);
  let torsoPitch = 0.05 + activeEnergy * 0.08 + beatPulse * 0.05;
  let yaw = c1 * 0.34;
  const headBob = bounce * 0.4 + beatPulse * 0.03;
  let headTilt = -c1 * 0.08 + s1 * 0.05;

  let lHandX = -0.21 - absC1 * 0.05;
  let lHandY = 0.05 - c1 * armAmp;
  let lHandZ = 0.12 - c1 * 0.16;
  let rHandX = 0.21 + absC1 * 0.05;
  let rHandY = 0.05 + c1 * armAmp;
  let rHandZ = 0.12 + c1 * 0.16;
  let lFootX = -0.1;
  let rFootX = 0.1;
  const lFootY = Math.max(0, s1) * (0.03 + activeEnergy * 0.04) + hop;
  const rFootY = Math.max(0, -s1) * (0.03 + activeEnergy * 0.04) + hop;
  const lFootZ = c1 * 0.05;
  const rFootZ = -c1 * 0.05;

  if (v === 1) {
    // Deep Pocket Bounce
    hipY = -0.09 - bounce * 1.1 + hop * 0.4;
    torsoPitch = 0.16;
    lHandY = 0.14 - c1 * (armAmp * 0.5);
    rHandY = 0.14 + c1 * (armAmp * 0.5);
    lFootX = -0.14;
    rFootX = 0.14;
  } else if (v === 2) {
    // Double-Time Bounce
    hipY = -0.02 - (0.5 + 0.5 * c2) * 0.06;
    lHandY = -0.03 - c1 * armAmp;
    rHandY = -0.03 + c1 * armAmp;
  } else if (v === 3) {
    // Cross-Body Chest Pump
    lHandX = -0.06 + c1 * 0.16;
    rHandX = 0.06 + c1 * 0.16;
    lHandY = 0.04 - Math.max(0, c1) * 0.1;
    rHandY = 0.04 - Math.max(0, -c1) * 0.1;
    lHandZ = 0.22;
    rHandZ = 0.22;
  } else if (v === 4) {
    // Open-Close Clap Groove
    const open = 0.5 - 0.5 * c2;
    lHandX = -0.05 - open * 0.24;
    rHandX = 0.05 + open * 0.24;
    lHandY = 0.04;
    rHandY = 0.04;
    lHandZ = 0.18;
    rHandZ = 0.18;
    lFootX = -0.11 - open * 0.04;
    rFootX = 0.11 + open * 0.04;
  } else if (v === 5) {
    // Swag Lean Back
    torsoPitch = -0.11;
    yaw = c1 * 0.24;
    lHandX = -0.22;
    rHandX = 0.22;
    lHandY = 0.16 + c1 * 0.05;
    rHandY = 0.16 - c1 * 0.05;
    lHandZ = 0.04;
    rHandZ = 0.04;
  } else if (v === 6) {
    // Shoulder Pop & Nod
    const pop = c1 >= 0 ? 1 : -1;
    hipX = pop * 0.04;
    torsoTilt = pop * 0.14;
    headTilt = -pop * 0.16;
    lHandX = -0.19;
    rHandX = 0.19;
    lHandY = pop > 0 ? -0.02 : 0.18;
    rHandY = pop < 0 ? -0.02 : 0.18;
  } else if (v === 7) {
    // Criss-Cross Arm Swing
    const cross = c1;
    lHandX = cross * 0.22 - 0.04;
    rHandX = -cross * 0.22 + 0.04;
    lHandY = 0.08 - absC1 * 0.08;
    rHandY = 0.08 - absC1 * 0.08;
    lHandZ = 0.2;
    rHandZ = 0.14;
  }

  writePose(
    target,
    hipX, hipY, torsoTilt, torsoPitch, yaw, headBob, headTilt,
    lHandX, lHandY, lHandZ, rHandX, rHandY, rHandZ,
    lFootX, lFootY, lFootZ, rFootX, rFootY, rFootZ
  );
}
