import { writePose } from './pose';

export function applyPartyMove(
  target: Float64Array,
  v: number,
  groovePhase: number,
  beatPulse: number,
  activeEnergy: number,
  midEnergy: number,
  highEnergy: number,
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
  let torsoPitch = 0.06;
  let yaw = 0;
  const headBob = bounce * 0.4 + beatPulse * 0.03;
  const headTilt = -c1 * 0.06;
  let lHandX = -0.22;
  let lHandY = 0.02;
  let lHandZ = 0.14;
  let rHandX = 0.22;
  let rHandY = 0.02;
  let rHandZ = 0.14;
  let lFootX = -0.11;
  let lFootY = hop;
  let lFootZ = 0;
  let rFootX = 0.11;
  let rFootY = hop;
  let rFootZ = 0;

  if (v === 0) {
    // Salsa Hip Twist
    const twist = c1;
    yaw = twist * 0.55;
    hipX = twist * (0.1 + midEnergy * 0.06);
    torsoTilt = -twist * 0.14;
    lFootX = -0.1 - Math.max(0, twist) * 0.11;
    rFootX = 0.1 + Math.max(0, -twist) * 0.11;
    lFootZ = twist * 0.07;
    rFootZ = -twist * 0.07;
    lFootY = Math.max(0, s1) * 0.04 + hop * 0.35;
    rFootY = Math.max(0, -s1) * 0.04 + hop * 0.35;
    lHandX = -0.18 + twist * 0.12;
    rHandX = 0.18 + twist * 0.12;
    lHandY = 0.02 - Math.max(0, -twist) * 0.14;
    rHandY = 0.02 - Math.max(0, twist) * 0.14;
    lHandZ = 0.14 - twist * 0.1;
    rHandZ = 0.14 + twist * 0.1;
  } else if (v === 1) {
    // Cross Kick / Charleston
    const kick = c1;
    yaw = -kick * 0.35;
    hipX = -kick * 0.04;
    torsoTilt = -kick * 0.1;
    const kickL = Math.max(0, kick);
    const kickR = Math.max(0, -kick);
    lFootX = -0.08 + kickL * 0.08;
    rFootX = 0.08 - kickR * 0.08;
    lFootY = kickL * (0.12 + activeEnergy * 0.08) + hop * 0.4;
    rFootY = kickR * (0.12 + activeEnergy * 0.08) + hop * 0.4;
    lFootZ = kickL * 0.22 - kickR * 0.04;
    rFootZ = kickR * 0.22 - kickL * 0.04;
    lHandX = -0.22 + kick * 0.12;
    rHandX = 0.22 + kick * 0.12;
    lHandY = 0.02 - kickR * (0.14 + armAmp * 0.4);
    rHandY = 0.02 - kickL * (0.14 + armAmp * 0.4);
    lHandZ = kickR * 0.18;
    rHandZ = kickL * 0.18;
  } else if (v === 2) {
    // Clap & Jump
    const clap = 0.5 + 0.5 * c2;
    const spread = 1 - clap;
    yaw = c1 * 0.14;
    torsoPitch = 0.04 + clap * 0.08;
    lHandX = -0.04 - spread * (0.24 + highEnergy * 0.08);
    rHandX = 0.04 + spread * (0.24 + highEnergy * 0.08);
    lHandY = 0.04 - clap * (0.34 + armAmp * 0.35);
    rHandY = 0.04 - clap * (0.34 + armAmp * 0.35);
    lHandZ = 0.14 + clap * 0.1;
    rHandZ = 0.14 + clap * 0.1;
    lFootX = -0.11 - spread * 0.06;
    rFootX = 0.11 + spread * 0.06;
    lFootY = hop * 1.25;
    rFootY = hop * 1.25;
  } else {
    // Victory Fist-Pump Jump
    const pump = c1;
    hipY = -bounce * 0.6 + hop * 1.4;
    yaw = pump * 0.24;
    lHandX = -0.2;
    rHandX = 0.2;
    lHandY = -0.18 - Math.max(0, pump) * 0.16;
    rHandY = -0.18 - Math.max(0, -pump) * 0.16;
    lHandZ = 0.14;
    rHandZ = 0.14;
    lFootX = -0.12;
    rFootX = 0.12;
    lFootY = hop * 1.4;
    rFootY = hop * 1.4;
  }

  writePose(
    target,
    hipX, hipY, torsoTilt, torsoPitch, yaw, headBob, headTilt,
    lHandX, lHandY, lHandZ, rHandX, rHandY, rHandZ,
    lFootX, lFootY, lFootZ, rFootX, rFootY, rFootZ
  );
}
