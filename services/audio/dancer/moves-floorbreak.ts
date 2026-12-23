import { writePose } from './pose';

export function applyFloorBreakMove(
  target: Float64Array,
  v: number,
  groovePhase: number,
  beatPulse: number
): void {
  const c1 = Math.cos(groovePhase);
  const s1 = Math.sin(groovePhase);
  const absC1 = Math.abs(c1);

  let hipX = 0;
  let hipY = -0.21;
  let torsoTilt = 0;
  let torsoPitch = 0.22;
  let yaw = 0;
  let headTilt = 0;
  let lHandX = -0.18;
  let lHandY = 0.43;
  let lHandZ = 0.08;
  let rHandX = 0.24;
  let rHandY = 0.16;
  let rHandZ = 0.16;
  let lFootX = -0.12;
  let lFootY = 0;
  let lFootZ = 0.06;
  let rFootX = 0.12;
  let rFootY = 0;
  let rFootZ = 0.06;

  if (v === 0 || v === 1) {
    // Floor Six-Step / Reverse Six-Step
    const dir = v === 0 ? 1 : -1;
    hipX = c1 * 0.06 * dir;
    hipY = -0.22 - beatPulse * 0.02;
    torsoTilt = -0.22 * c1 * dir;
    yaw = c1 * 0.55 * dir;
    if (v === 1) {
      rHandX = 0.18; rHandY = 0.43; rHandZ = 0.08;
      lHandX = -0.24; lHandY = 0.16 - absC1 * 0.08; lHandZ = 0.16;
    } else {
      rHandY = 0.16 - absC1 * 0.08;
    }
    lFootX = -0.12 + s1 * 0.14 * dir;
    lFootZ = 0.06 + c1 * 0.16;
    lFootY = Math.max(0, s1 * dir) * 0.05;
    rFootX = 0.12 - s1 * 0.16 * dir;
    rFootZ = 0.06 - c1 * 0.18;
    rFootY = Math.max(0, -s1 * dir) * 0.06;
  } else if (v === 2) {
    // Cossack Squat Kick: grounded deep squat with alternating side-forward kick
    const kickR = Math.max(0, c1);
    const kickL = Math.max(0, -c1);
    hipX = -c1 * 0.055;
    hipY = -0.11 - absC1 * 0.075 - beatPulse * 0.02;
    torsoTilt = -c1 * 0.14;
    torsoPitch = 0.12;
    yaw = -c1 * 0.24;
    headTilt = c1 * 0.1;
    lHandX = -0.16 - kickL * 0.12 + kickR * 0.1;
    rHandX = 0.16 + kickR * 0.12 - kickL * 0.1;
    lHandY = 0.11 - kickL * 0.08;
    rHandY = 0.11 - kickR * 0.08;
    lHandZ = 0.18;
    rHandZ = 0.18;
    lFootX = -0.11 - kickL * 0.21;
    lFootY = kickL * (0.06 + beatPulse * 0.02);
    lFootZ = 0.02 + kickL * 0.13;
    rFootX = 0.11 + kickR * 0.21;
    rFootY = kickR * (0.06 + beatPulse * 0.02);
    rFootZ = 0.02 + kickR * 0.13;
  } else if (v === 3) {
    // Chair Freeze: arched low freeze with crossed legs high
    hipY = -0.21;
    torsoTilt = 0.65;
    torsoPitch = -0.22;
    yaw = -0.45;
    headTilt = -0.25;
    rHandX = 0.06; rHandY = 0.39; rHandZ = -0.08;
    lHandX = -0.22; lHandY = -0.08; lHandZ = 0.18;
    lFootX = -0.16; lFootY = 0.28 + beatPulse * 0.04; lFootZ = 0.16;
    rFootX = -0.04; rFootY = 0.2 + beatPulse * 0.04; rFootZ = 0.2;
  } else {
    // One-Hand Pike Freeze: wide V-split kicked high
    hipY = -0.18;
    torsoTilt = -0.58;
    torsoPitch = 0.32;
    yaw = 0.25;
    lHandX = -0.05; lHandY = 0.38; lHandZ = 0.08;
    rHandX = 0.28; rHandY = 0.08; rHandZ = 0.18;
    lFootX = -0.16; lFootY = 0.36 + beatPulse * 0.04; lFootZ = 0.12;
    rFootX = 0.28; rFootY = 0.34 + beatPulse * 0.04; rFootZ = -0.08;
  }

  writePose(
    target,
    hipX, hipY, torsoTilt, torsoPitch, yaw, 0, headTilt,
    lHandX, lHandY, lHandZ, rHandX, rHandY, rHandZ,
    lFootX, lFootY, lFootZ, rFootX, rFootY, rFootZ
  );
}
