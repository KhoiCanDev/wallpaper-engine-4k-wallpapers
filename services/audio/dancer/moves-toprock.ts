import { writePose } from './pose';

export function applyToprockSpinMove(
  target: Float64Array,
  v: number,
  groovePhase: number,
  spinAngle: number,
  stageDir: number,
  midEnergy: number,
  bounce: number,
  hop: number,
  armAmp: number
): void {
  const c1 = Math.cos(groovePhase);
  const s1 = Math.sin(groovePhase);
  const c2 = Math.cos(groovePhase * 2);
  const absC1 = Math.abs(c1);

  let hipX = 0;
  let hipY = -bounce + hop;
  let torsoTilt = 0;
  let torsoPitch = 0.08;
  let yaw = 0;
  const headBob = bounce * 0.35;
  const headTilt = -c1 * 0.07;
  let lHandX = -0.22;
  let lHandY = 0.06;
  let lHandZ = 0.14;
  let rHandX = 0.22;
  let rHandY = 0.06;
  let rHandZ = 0.14;
  let lFootX = -0.1;
  let lFootY = 0;
  let lFootZ = 0;
  let rFootX = 0.1;
  let rFootY = 0;
  let rFootZ = 0;

  if (v === 0) {
    // Toprock Indian Step (Cross-Step)
    const cross = c1;
    const hopT = Math.max(0, 1 - absC1) * 0.055 + hop;
    yaw = cross * 0.36;
    hipX = cross * 0.05;
    hipY = -0.04 - bounce * 0.45 + hopT;
    torsoTilt = -cross * 0.08;
    torsoPitch = 0.09;
    lFootX = -0.09 + Math.max(0, cross) * 0.19;
    rFootX = 0.09 - Math.max(0, -cross) * 0.19;
    lFootZ = Math.max(0, cross) * 0.18;
    rFootZ = Math.max(0, -cross) * 0.18;
    lFootY = hopT;
    rFootY = hopT;
    lHandX = -0.14 - absC1 * 0.18;
    rHandX = 0.14 + absC1 * 0.18;
    lHandY = 0.08 - absC1 * 0.14;
    rHandY = 0.08 - absC1 * 0.14;
  } else if (v === 1) {
    // Toprock Salsa Step
    yaw = c1 * 0.45;
    hipX = c1 * 0.07;
    lFootZ = Math.max(0, c1) * 0.2;
    rFootZ = Math.max(0, -c1) * 0.2;
    lFootY = Math.max(0, s1) * 0.05;
    rFootY = Math.max(0, -s1) * 0.05;
    lHandX = -0.26;
    rHandX = 0.26;
    lHandY = 0.02;
    rHandY = 0.02;
  } else if (v === 2) {
    // Toprock Kick & Pose
    const q = Math.floor(groovePhase / Math.PI) % 2;
    yaw = q === 0 ? -0.35 : 0.35;
    if (q === 0) {
      lFootZ = 0.22; lFootY = 0.14;
      lHandX = -0.28; rHandX = 0.24; rHandY = -0.16;
    } else {
      rFootZ = 0.22; rFootY = 0.14;
      rHandX = 0.28; lHandX = -0.24; lHandY = -0.16;
    }
  } else if (v === 3) {
    // Spin & Hype Pump
    yaw = stageDir * 0.55 + spinAngle;
    hipX = c1 * (0.08 + midEnergy * 0.05);
    torsoTilt = -c1 * 0.1;
    lHandX = -0.2 - absC1 * 0.05;
    rHandX = 0.2 + absC1 * 0.05;
    lHandY = -0.1 - c2 * (0.13 + armAmp * 0.5);
    rHandY = -0.1 - c2 * (0.13 + armAmp * 0.5);
    lHandZ = 0.14 + c2 * 0.08;
    rHandZ = 0.14 + c2 * 0.08;
    lFootX = -0.11 + c1 * 0.07;
    rFootX = 0.11 + c1 * 0.07;
    lFootY = Math.max(0, -c1) * 0.05 + hop;
    rFootY = Math.max(0, c1) * 0.05 + hop;
  } else if (v === 4) {
    // Tornado 360 Spin
    yaw = spinAngle;
    hipY = -0.04;
    lHandX = -0.13; rHandX = 0.13;
    lHandY = 0.04; rHandY = 0.04;
    lHandZ = 0.16; rHandZ = 0.16;
    lFootX = -0.07; rFootX = 0.07;
  } else {
    // Corkscrew Drop Spin
    yaw = spinAngle;
    const crouch = 0.5 + 0.5 * c1;
    hipY = -0.04 - crouch * 0.14;
    torsoPitch = 0.18 * crouch;
    lHandX = -0.24; rHandX = 0.24;
    lHandY = 0.12; rHandY = 0.12;
  }

  writePose(
    target,
    hipX, hipY, torsoTilt, torsoPitch, yaw, headBob, headTilt,
    lHandX, lHandY, lHandZ, rHandX, rHandY, rHandZ,
    lFootX, lFootY, lFootZ, rFootX, rFootY, rFootZ
  );
}
