import { writePose } from './pose';

/** 8 intimate headphone-vibing, pocket-sway, and contemplative stroll moves for quiet/slow passages. */
export function applyChillMove(
  target: Float64Array,
  v: number,
  groovePhase: number,
  stageDir: number,
  swellEnergy: number,
  midEnergy: number
): void {
  const s1 = Math.sin(groovePhase);
  const c1 = Math.cos(groovePhase);
  const sHalf = Math.sin(groovePhase * 0.5);
  const cHalf = Math.cos(groovePhase * 0.5);
  const breath = 0.5 + 0.5 * s1;

  let hipX = sHalf * 0.04;
  let hipY = -0.012 - breath * 0.014;
  let torsoTilt = -sHalf * 0.065;
  let torsoPitch = 0.02;
  let yaw = sHalf * 0.18;
  let headBob = breath * 0.014;
  let headTilt = sHalf * 0.08;

  let lHandX = -0.17;
  let lHandY = 0.26;
  let lHandZ = 0.04;
  let rHandX = 0.17;
  let rHandY = 0.26;
  let rHandZ = 0.04;

  let lFootX = -0.1;
  let lFootY = 0;
  let lFootZ = 0.01;
  let rFootX = 0.1;
  let rFootY = 0;
  let rFootZ = -0.01;

  if (v === 0) {
    // One-Hand Headphone Hold & Sway: right hand holds right earcup, head tilted into the music
    torsoPitch = -0.04 + s1 * 0.03;
    headTilt = -0.12 + sHalf * 0.06;
    yaw = 0.14 + sHalf * 0.2;
    rHandX = 0.11;
    rHandY = -0.11 + headBob * 0.5;
    rHandZ = 0.04;
    lHandX = -0.18 + sHalf * 0.03;
    lHandY = 0.25 - breath * 0.03;
    lHandZ = 0.06;
  } else if (v === 1) {
    // Two-Hand Headphone Immersion: both hands cup headphones, eyes-closed upward drift
    hipX = sHalf * 0.03;
    torsoPitch = -0.07 + s1 * 0.035;
    torsoTilt = sHalf * 0.055;
    yaw = sHalf * 0.24;
    headBob = -0.008 + breath * 0.012;
    headTilt = sHalf * 0.1;
    lHandX = -0.11;
    lHandY = -0.11 + headBob * 0.4;
    lHandZ = 0.04;
    rHandX = 0.11;
    rHandY = -0.11 + headBob * 0.4;
    rHandZ = 0.04;
  } else if (v === 2) {
    // Hoodie-Pocket Lean & Nod: hands tucked into front hoodie pocket with mellow nod
    hipX = cHalf * 0.05;
    torsoTilt = -cHalf * 0.075;
    torsoPitch = 0.05 + breath * 0.025;
    yaw = cHalf * 0.16;
    headBob = (0.5 + 0.5 * c1) * 0.024;
    headTilt = -cHalf * 0.07;
    lHandX = -0.08;
    lHandY = 0.22;
    lHandZ = 0.11;
    rHandX = 0.08;
    rHandY = 0.22;
    rHandZ = 0.11;
    lFootX = -0.11;
    rFootX = 0.11;
  } else if (v === 3) {
    // Soulful Figure-8 Sway: grounded wide stance with continuous figure-8 hip/shoulder counter-wave
    hipX = s1 * (0.055 + midEnergy * 0.025);
    hipY = -0.018 - Math.abs(c1) * 0.018;
    torsoTilt = -c1 * 0.085;
    torsoPitch = 0.03 + sHalf * 0.04;
    yaw = s1 * 0.22;
    headTilt = c1 * 0.09;
    lHandX = -0.2 - Math.max(0, -s1) * 0.04;
    lHandY = 0.2 - (0.5 + 0.5 * c1) * 0.06;
    lHandZ = 0.09 + s1 * 0.05;
    rHandX = 0.2 + Math.max(0, s1) * 0.04;
    rHandY = 0.2 - (0.5 - 0.5 * c1) * 0.06;
    rHandZ = 0.09 - s1 * 0.05;
    lFootX = -0.125;
    rFootX = 0.125;
  } else if (v === 4) {
    // Contemplative Stage Stroll: unhurried walk across stage with relaxed pocket/side arms
    const stride = s1;
    const liftL = Math.max(0, stride) * 0.026;
    const liftR = Math.max(0, -stride) * 0.026;
    yaw = stageDir * 0.48 + cHalf * 0.08;
    hipX = c1 * 0.02;
    hipY = -0.01 - Math.abs(c1) * 0.012;
    torsoPitch = 0.04;
    torsoTilt = stageDir * 0.025;
    headBob = Math.abs(c1) * 0.012;
    lHandX = -0.14;
    lHandY = 0.24;
    lHandZ = 0.07 - stride * 0.045;
    rHandX = 0.09;
    rHandY = 0.22;
    rHandZ = 0.1;
    lFootX = -0.085;
    rFootX = 0.085;
    lFootY = liftL;
    rFootY = liftR;
    lFootZ = stride * 0.085;
    rFootZ = -stride * 0.085;
  } else if (v === 5) {
    // Heart-Feel Chest Touch: left hand over heart, right arm relaxed, feeling the vocal/melody
    torsoPitch = -0.02 + s1 * 0.045;
    torsoTilt = sHalf * 0.07;
    yaw = -0.12 + sHalf * 0.22;
    headTilt = -0.08 + sHalf * 0.09;
    lHandX = -0.035;
    lHandY = 0.055 - breath * 0.015;
    lHandZ = 0.16;
    rHandX = 0.19 + breath * 0.03;
    rHandY = 0.23 - breath * 0.04;
    rHandZ = 0.07;
  } else if (v === 6) {
    // Slow Lo-Fi Pocket Sway: soft single-time knee flex and mellow head-nod for slow <94 BPM drums
    const pulse = 0.5 + 0.5 * c1;
    hipX = sHalf * 0.045;
    hipY = -0.016 - pulse * (0.024 + swellEnergy * 0.02);
    torsoPitch = 0.06 + pulse * 0.03;
    torsoTilt = sHalf * 0.07;
    yaw = sHalf * 0.25;
    headBob = pulse * 0.028;
    headTilt = -sHalf * 0.08;
    lHandX = -0.19;
    rHandX = 0.19;
    lHandY = 0.2 - s1 * 0.045;
    rHandY = 0.2 + s1 * 0.045;
    lHandZ = 0.09 + s1 * 0.05;
    rHandZ = 0.09 - s1 * 0.05;
    lFootX = -0.115;
    rFootX = 0.115;
  } else {
    // Gentle Breath & Sky Gaze: slight arch gazing upward with open palms rising on deep breath
    torsoPitch = -0.085 - breath * 0.04;
    hipY = -0.008 + breath * 0.01;
    torsoTilt = sHalf * 0.05;
    yaw = sHalf * 0.2;
    headBob = -0.012 * breath;
    headTilt = sHalf * 0.07;
    lHandX = -0.21 - breath * 0.045;
    rHandX = 0.21 + breath * 0.045;
    lHandY = 0.24 - breath * 0.09;
    rHandY = 0.24 - breath * 0.09;
    lHandZ = 0.08 + breath * 0.06;
    rHandZ = 0.08 + breath * 0.06;
  }

  writePose(
    target,
    hipX, hipY, torsoTilt, torsoPitch, yaw, headBob, headTilt,
    lHandX, lHandY, lHandZ, rHandX, rHandY, rHandZ,
    lFootX, lFootY, lFootZ, rFootX, rFootY, rFootZ
  );
}
