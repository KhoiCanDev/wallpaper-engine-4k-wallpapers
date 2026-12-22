import { writePose } from './pose';

export function applyHipHopMove(
  target: Float64Array,
  v: number,
  groovePhase: number,
  beatPulse: number,
  stageDir: number,
  activeEnergy: number,
  midEnergy: number,
  bounce: number,
  hop: number,
  armAmp: number
): void {
  const c1 = Math.cos(groovePhase);
  const s1 = Math.sin(groovePhase);
  const c2 = Math.cos(groovePhase * 2);

  let hipX = 0;
  let hipY = -bounce + hop;
  let torsoTilt = 0;
  let torsoPitch = 0.08;
  let yaw = 0;
  const headBob = bounce * 0.4 + beatPulse * 0.03;
  let headTilt = 0;
  let lHandX = -0.2;
  let lHandY = 0.1;
  let lHandZ = 0.12;
  let rHandX = 0.2;
  let rHandY = 0.1;
  let rHandZ = 0.12;
  let lFootX = -0.11;
  let lFootY = 0;
  let lFootZ = 0;
  let rFootX = 0.11;
  let rFootY = 0;
  let rFootZ = 0;

  if (v === 0) {
    // Running Man
    yaw = stageDir * 1.05;
    torsoPitch = 0.12;
    const driveL = Math.max(0, c1);
    const driveR = Math.max(0, -c1);
    lFootX = -0.06;
    rFootX = 0.06;
    lFootZ = c1 * 0.17;
    rFootZ = -c1 * 0.17;
    lFootY = driveL * (0.12 + activeEnergy * 0.05) + hop * 0.5;
    rFootY = driveR * (0.12 + activeEnergy * 0.05) + hop * 0.5;
    lHandX = -0.15;
    rHandX = 0.15;
    lHandY = 0.02 - driveR * 0.1;
    rHandY = 0.02 - driveL * 0.1;
    lHandZ = -c1 * 0.16;
    rHandZ = c1 * 0.16;
  } else if (v === 1) {
    // The Dougie
    const side = Math.cos(groovePhase * 0.5) >= 0 ? 1 : -1;
    hipX = side * (0.09 + midEnergy * 0.04);
    hipY = -0.03 - (0.5 + 0.5 * c2) * 0.06 - beatPulse * 0.03;
    torsoTilt = side * 0.18;
    yaw = -side * 0.25;
    headTilt = -side * 0.14;
    if (side > 0) {
      rHandX = 0.1 + c1 * 0.06; rHandY = -0.16; rHandZ = 0.14;
      lHandX = -0.2; lHandY = 0.22; lHandZ = 0.04;
    } else {
      lHandX = -0.1 + c1 * 0.06; lHandY = -0.16; lHandZ = 0.14;
      rHandX = 0.2; rHandY = 0.22; rHandZ = 0.04;
    }
    lFootX = -0.13; rFootX = 0.13;
    lFootY = hop * 0.25; rFootY = hop * 0.25;
  } else if (v === 2) {
    // Shoot Hop: one-leg hop + rhythmic forward punch
    const side = Math.cos(groovePhase * 0.5) >= 0 ? 1 : -1;
    const punch = 0.5 + 0.5 * c2;
    hipY = -0.02 + punch * 0.06;
    yaw = side * 0.3;
    if (side > 0) {
      rFootY = 0.08 + punch * 0.08; rFootZ = 0.15; lFootY = punch * 0.04;
      rHandX = 0.16; rHandY = -0.02 - punch * 0.08; rHandZ = 0.26;
      lHandX = -0.2; lHandY = 0.12;
    } else {
      lFootY = 0.08 + punch * 0.08; lFootZ = 0.15; rFootY = punch * 0.04;
      lHandX = -0.16; lHandY = -0.02 - punch * 0.08; lHandZ = 0.26;
      rHandX = 0.2; rHandY = 0.12;
    }
  } else if (v === 3) {
    // Dab & Drop
    const side = Math.cos(groovePhase * 0.5) >= 0 ? 1 : -1;
    const drop = (0.5 + 0.5 * c2) * 0.08;
    hipY = -0.05 - drop;
    torsoPitch = 0.18;
    torsoTilt = side * 0.14;
    headTilt = -side * 0.22;
    if (side > 0) {
      lHandX = 0.06; lHandY = -0.1; lHandZ = 0.18;
      rHandX = 0.32; rHandY = -0.22; rHandZ = 0.08;
    } else {
      rHandX = -0.06; rHandY = -0.1; rHandZ = 0.18;
      lHandX = -0.32; lHandY = -0.22; lHandZ = 0.08;
    }
    lFootX = -0.14; rFootX = 0.14;
  } else if (v === 4) {
    // Whip & Nae Nae
    const whip = Math.cos(groovePhase * 0.5) >= 0;
    if (whip) {
      hipY = -0.08 - beatPulse * 0.04;
      torsoPitch = 0.22;
      yaw = -0.38;
      rHandX = 0.12; rHandY = 0.04; rHandZ = 0.28;
      lHandX = -0.2; lHandY = 0.16;
      lFootX = -0.14; rFootX = 0.14;
    } else {
      hipX = c1 * 0.08;
      torsoTilt = -c1 * 0.12;
      yaw = 0.22;
      rHandX = 0.24 + s1 * 0.06; rHandY = -0.24; rHandZ = 0.14;
      lHandX = -0.16; lHandY = 0.2;
    }
  } else if (v === 5) {
    // Milly Rock: circling bent arm around swinging hips
    hipX = c1 * 0.1;
    torsoTilt = -c1 * 0.14;
    yaw = c1 * 0.32;
    lHandX = -0.16 + c1 * 0.12; lHandY = 0.04 + s1 * 0.1; lHandZ = 0.18;
    rHandX = 0.18 + s1 * 0.1; rHandY = 0.04 - c1 * 0.1; rHandZ = 0.18;
    lFootX = -0.13; rFootX = 0.13;
    lFootY = hop * 0.3; rFootY = hop * 0.3;
  } else {
    // Shuffle / Melbourne Step
    const ph2 = groovePhase * 2;
    const step = Math.cos(ph2);
    hipX = step * 0.05;
    lFootX = -0.08 - Math.max(0, step) * 0.12;
    rFootX = 0.08 + Math.max(0, -step) * 0.12;
    lFootZ = Math.sin(ph2) * 0.1;
    rFootZ = -Math.sin(ph2) * 0.1;
    lFootY = Math.max(0, step) * 0.08;
    rFootY = Math.max(0, -step) * 0.08;
    lHandX = -0.2 - Math.abs(step) * 0.05;
    rHandX = 0.2 + Math.abs(step) * 0.05;
    lHandY = 0.06 - step * armAmp * 0.5;
    rHandY = 0.06 + step * armAmp * 0.5;
  }

  writePose(
    target,
    hipX, hipY, torsoTilt, torsoPitch, yaw, headBob, headTilt,
    lHandX, lHandY, lHandZ, rHandX, rHandY, rHandZ,
    lFootX, lFootY, lFootZ, rFootX, rFootY, rFootZ
  );
}
