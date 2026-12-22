import { writePose } from './pose';

export function applyPopLockMove(
  target: Float64Array,
  v: number,
  groovePhase: number,
  beatPulse: number,
  midEnergy: number,
  bounce: number,
  hop: number,
  armAmp: number
): void {
  const c1 = Math.cos(groovePhase);
  const s1 = Math.sin(groovePhase);

  let hipX = 0;
  let hipY = -bounce * 0.5 + hop * 0.3;
  let torsoTilt = 0;
  let torsoPitch = 0.04;
  let yaw = 0;
  const headBob = 0;
  let headTilt = 0;
  let lHandX = -0.22;
  let lHandY = 0.08;
  let lHandZ = 0.12;
  let rHandX = 0.22;
  let rHandY = 0.08;
  let rHandZ = 0.12;
  const lFootX = -0.12;
  const rFootX = 0.12;
  let lFootY = 0;
  let rFootY = 0;

  if (v === 0) {
    // The Robot
    const q = Math.floor(groovePhase / Math.PI) % 4;
    hipY = -beatPulse * 0.025;
    torsoTilt = q === 1 ? 0.12 : q === 3 ? -0.12 : 0;
    yaw = q === 0 ? -0.35 : q === 2 ? 0.35 : 0;
    headTilt = q === 1 ? -0.22 : q === 3 ? 0.22 : 0;
    if (q === 0) {
      lHandX = -0.28; lHandY = -0.04; lHandZ = 0.16;
      rHandX = 0.24; rHandY = 0.18; rHandZ = 0.02;
    } else if (q === 1) {
      lHandX = -0.24; lHandY = 0.18; lHandZ = 0.02;
      rHandX = 0.28; rHandY = -0.16; rHandZ = 0.18;
    } else if (q === 2) {
      lHandX = -0.26; lHandY = -0.2; lHandZ = 0.12;
      rHandX = 0.26; rHandY = -0.2; rHandZ = 0.12;
    } else {
      lHandX = -0.12; lHandY = 0.02; lHandZ = 0.24;
      rHandX = 0.12; rHandY = 0.02; rHandZ = 0.24;
    }
  } else if (v === 1) {
    // Slow-Mo Matrix
    const lean = 0.5 + 0.5 * Math.cos(groovePhase * 0.5);
    torsoPitch = -0.28 * lean;
    hipY = -0.06 * lean;
    yaw = s1 * 0.2;
    lHandX = -0.26;
    rHandX = 0.26;
    lHandY = -0.1 * lean;
    rHandY = -0.1 * lean;
    lHandZ = 0.2;
    rHandZ = 0.2;
  } else if (v === 2 || v === 3) {
    // Body Wave / Reverse Body Wave
    const dir = v === 2 ? 1 : -1;
    const wL = Math.cos(groovePhase - 0.9 * dir);
    const wC = c1;
    const wR = Math.cos(groovePhase + 0.9 * dir);
    yaw = wC * 0.22 * dir;
    hipX = wC * (0.07 + midEnergy * 0.05) * dir;
    torsoTilt = -wC * 0.12 * dir;
    torsoPitch = 0.08 + wC * 0.06;
    lHandX = -0.27 - Math.abs(wL) * 0.05;
    lHandY = -0.02 - wL * (0.14 + armAmp * 0.4);
    lHandZ = 0.08 + wL * 0.1;
    rHandX = 0.27 + Math.abs(wR) * 0.05;
    rHandY = -0.02 - wR * (0.14 + armAmp * 0.4);
    rHandZ = 0.08 + wR * 0.1;
  } else if (v === 4) {
    // Arm Wave Isolation
    lHandX = -0.3;
    rHandX = 0.3;
    lHandY = -0.02 - Math.cos(groovePhase - 1.1) * 0.16;
    rHandY = -0.02 - Math.cos(groovePhase + 1.1) * 0.16;
    lHandZ = 0.12 + Math.sin(groovePhase - 0.5) * 0.12;
    rHandZ = 0.12 + Math.sin(groovePhase + 0.5) * 0.12;
    hipY = -0.02;
  } else if (v === 5) {
    // Wrist Twirl & Lock (twirl up into sharp overhead point)
    const q = Math.floor(groovePhase / Math.PI) % 2;
    yaw = q === 0 ? -0.3 : 0.3;
    torsoTilt = q === 0 ? -0.1 : 0.1;
    if (q === 0) {
      rHandX = 0.24; rHandY = -0.3; rHandZ = 0.18;
      lHandX = -0.16; lHandY = 0.14;
    } else {
      lHandX = -0.24; lHandY = -0.3; lHandZ = 0.18;
      rHandX = 0.16; rHandY = 0.14;
    }
  } else {
    // Marionette Pop
    const snap = Math.cos(groovePhase * 2);
    lHandX = -0.24;
    rHandX = 0.24;
    lHandY = -0.06 + snap * 0.14;
    rHandY = -0.06 - snap * 0.14;
    headTilt = snap * 0.18;
    lFootY = Math.max(0, snap) * 0.05;
    rFootY = Math.max(0, -snap) * 0.05;
  }

  writePose(
    target,
    hipX, hipY, torsoTilt, torsoPitch, yaw, headBob, headTilt,
    lHandX, lHandY, lHandZ, rHandX, rHandY, rHandZ,
    lFootX, lFootY, 0, rFootX, rFootY, 0
  );
}
