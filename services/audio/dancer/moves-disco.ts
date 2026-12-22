import { writePose } from './pose';

export function applyDiscoMove(
  target: Float64Array,
  v: number,
  groovePhase: number,
  beatPulse: number,
  midEnergy: number,
  highEnergy: number,
  bounce: number,
  hop: number,
  armAmp: number
): void {
  const c1 = Math.cos(groovePhase);
  const s1 = Math.sin(groovePhase);
  const c2 = Math.cos(groovePhase * 2);

  let hipX = c1 * 0.05;
  let hipY = -bounce + hop;
  let torsoTilt = c1 * 0.08;
  let torsoPitch = 0.05;
  let yaw = c1 * 0.25;
  const headBob = bounce * 0.35;
  const headTilt = -c1 * 0.07;

  let lHandX = -0.22;
  let lHandY = 0.1;
  let lHandZ = 0.08;
  let rHandX = 0.22;
  let rHandY = 0.1;
  let rHandZ = 0.08;
  let lFootX = -0.12;
  let lFootY = hop;
  let lFootZ = 0;
  let rFootX = 0.12;
  let rFootY = hop;
  let rFootZ = 0;

  if (v === 0 || v === 1) {
    // Disco Point / Saturday Night Double-Point
    const side = Math.cos(groovePhase * 0.5) >= 0 ? 1 : -1;
    yaw = side * -0.42;
    torsoTilt = side * -(0.12 + midEnergy * 0.06);
    if (side > 0) {
      rHandX = 0.25 + highEnergy * 0.08;
      rHandY = -0.28 - beatPulse * 0.1;
      rHandZ = 0.18;
      lHandX = v === 1 ? -0.24 : -0.16;
      lHandY = v === 1 ? -0.22 : 0.22 + s1 * 0.04;
      lHandZ = v === 1 ? 0.14 : -0.04;
    } else {
      lHandX = -0.25 - highEnergy * 0.08;
      lHandY = -0.28 - beatPulse * 0.1;
      lHandZ = 0.18;
      rHandX = v === 1 ? 0.24 : 0.16;
      rHandY = v === 1 ? -0.22 : 0.22 + s1 * 0.04;
      rHandZ = v === 1 ? 0.14 : -0.04;
    }
    lFootZ = side * 0.05;
    rFootZ = side * -0.05;
  } else if (v === 2) {
    // Classic YMCA
    const beatPose = Math.floor(groovePhase / Math.PI) % 4;
    yaw = c1 * 0.18;
    torsoTilt = -c1 * 0.06;
    if (beatPose === 0) {
      lHandX = -0.28; rHandX = 0.28; lHandY = -0.26; rHandY = -0.26;
    } else if (beatPose === 1) {
      lHandX = -0.1; rHandX = 0.1; lHandY = -0.16; rHandY = -0.16;
    } else if (beatPose === 2) {
      lHandX = -0.02; rHandX = 0.24; lHandY = -0.26; rHandY = 0.06;
    } else {
      lHandX = -0.05; rHandX = 0.05; lHandY = -0.34; rHandY = -0.34;
    }
    lHandZ = 0.12;
    rHandZ = 0.12;
  } else if (v === 3) {
    // Hustle Reach & Pull
    const pull = 0.5 + 0.5 * c1;
    torsoPitch = 0.12 - pull * 0.14;
    lHandX = -0.18 - (1 - pull) * 0.08;
    rHandX = 0.18 + (1 - pull) * 0.08;
    lHandY = -0.22 + pull * 0.3;
    rHandY = -0.22 + pull * 0.3;
    lHandZ = 0.24 - pull * 0.14;
    rHandZ = 0.24 - pull * 0.14;
  } else if (v === 4) {
    // Twist & Shout
    yaw = c1 * 0.72;
    hipX = -c1 * 0.06;
    hipY = -0.06 - (0.5 + 0.5 * c2) * 0.04;
    torsoTilt = c1 * 0.08;
    lHandX = -0.22; rHandX = 0.22; lHandY = 0.06; rHandY = 0.06; lHandZ = 0.18; rHandZ = 0.18;
    lFootZ = -c1 * 0.07;
    rFootZ = c1 * 0.07;
  } else if (v === 5) {
    // Funky Chicken: flapping high bent elbows
    const flap = 0.5 + 0.5 * c2;
    torsoPitch = 0.1;
    lHandX = -0.14; rHandX = 0.14;
    lHandY = 0.02 - flap * 0.14;
    rHandY = 0.02 - flap * 0.14;
    lHandZ = 0.12; rHandZ = 0.12;
    lFootY = Math.max(0, s1) * 0.05;
    rFootY = Math.max(0, -s1) * 0.05;
  } else {
    // Travolta Sway
    hipX = c1 * 0.12;
    torsoTilt = -c1 * 0.15;
    yaw = c1 * 0.4;
    lHandX = -0.26 + c1 * 0.12;
    rHandX = 0.26 + c1 * 0.12;
    lHandY = 0.1 - armAmp * 0.3;
    rHandY = 0.1 - armAmp * 0.3;
    lFootX = -0.14;
    rFootX = 0.14;
  }

  writePose(
    target,
    hipX, hipY, torsoTilt, torsoPitch, yaw, headBob, headTilt,
    lHandX, lHandY, lHandZ, rHandX, rHandY, rHandZ,
    lFootX, lFootY, lFootZ, rFootX, rFootY, rFootZ
  );
}
