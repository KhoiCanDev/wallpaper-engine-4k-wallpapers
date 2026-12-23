import { writePose } from './pose';

/** 8 expressive air-conducting, orchestral-crescendo, waltz, and lyrical contemporary moves. */
export function applyLyricalMove(
  target: Float64Array,
  v: number,
  groovePhase: number,
  spinAngle: number,
  stageDir: number,
  swellEnergy: number,
  midEnergy: number,
  highEnergy: number
): void {
  const s1 = Math.sin(groovePhase);
  const c1 = Math.cos(groovePhase);
  const sHalf = Math.sin(groovePhase * 0.5);
  const cHalf = Math.cos(groovePhase * 0.5);
  const swell = 0.35 + swellEnergy * 0.65;

  let hipX = sHalf * 0.05;
  let hipY = -0.015 + s1 * 0.014;
  let torsoTilt = -sHalf * 0.09;
  let torsoPitch = -0.03;
  let yaw = sHalf * 0.28 + spinAngle;
  let headBob = -s1 * 0.012;
  let headTilt = sHalf * 0.1;

  let lHandX = -0.24;
  let lHandY = 0.04;
  let lHandZ = 0.16;
  let rHandX = 0.24;
  let rHandY = 0.04;
  let rHandZ = 0.16;

  let lFootX = -0.11;
  let lFootY = 0;
  let lFootZ = 0.02;
  let rFootX = 0.11;
  let rFootY = 0;
  let rFootZ = -0.02;

  if (v === 0) {
    // Maestro Air-Conducting: right hand sweeps figure-8 baton arcs while left hand shapes dynamics
    const fig8X = Math.sin(groovePhase);
    const fig8Y = Math.sin(groovePhase * 2) * 0.5;
    torsoPitch = 0.03 - swellEnergy * 0.06;
    torsoTilt = fig8X * 0.075;
    yaw = fig8X * 0.22 + spinAngle;
    headTilt = fig8X * 0.08;
    rHandX = 0.15 + fig8X * (0.11 + swell * 0.06);
    rHandY = -0.05 - fig8Y * (0.1 + swell * 0.07) - swellEnergy * 0.06;
    rHandZ = 0.23 + c1 * 0.04;
    lHandX = -0.14 - (0.5 + 0.5 * cHalf) * (0.08 + swellEnergy * 0.08);
    lHandY = 0.06 - (0.5 + 0.5 * sHalf) * (0.12 + swellEnergy * 0.1);
    lHandZ = 0.19 + sHalf * 0.04;
  } else if (v === 1) {
    // Orchestral Crescendo Rise: arms sweep from low crossed front up to wide skyward V-reach
    const rise = (0.5 - 0.5 * cHalf) * (0.55 + swellEnergy * 0.45);
    hipY = -0.02 + rise * 0.032;
    torsoPitch = 0.05 - rise * 0.18;
    torsoTilt = s1 * 0.04;
    yaw = sHalf * 0.18 + spinAngle;
    headBob = -rise * 0.016;
    lHandX = -0.04 - rise * 0.24;
    rHandX = 0.04 + rise * 0.24;
    lHandY = 0.18 - rise * 0.48;
    rHandY = 0.18 - rise * 0.48;
    lHandZ = 0.14 + Math.sin(rise * Math.PI) * 0.1;
    rHandZ = 0.14 + Math.sin(rise * Math.PI) * 0.1;
    lFootX = -0.11 - rise * 0.02;
    rFootX = 0.11 + rise * 0.02;
  } else if (v === 2) {
    // Cross-to-Open Horizon Arc: fold gently over chest then unfurl wide to the horizon
    const open = 0.5 + 0.5 * sHalf;
    hipX = cHalf * 0.045;
    torsoPitch = 0.04 - open * 0.11;
    torsoTilt = -cHalf * 0.08;
    yaw = cHalf * 0.3 + spinAngle;
    headTilt = cHalf * 0.11;
    lHandX = 0.04 - open * (0.31 + midEnergy * 0.05);
    rHandX = -0.04 + open * (0.31 + midEnergy * 0.05);
    lHandY = 0.06 - open * 0.12;
    rHandY = 0.08 - open * 0.12;
    lHandZ = 0.17 + (1 - Math.abs(open - 0.5) * 2) * 0.08;
    rHandZ = 0.15 + (1 - Math.abs(open - 0.5) * 2) * 0.08;
  } else if (v === 3) {
    // Lyrical Waltz Glide: smooth 3-feel rise-and-fall stage glide with trailing ribbon arms
    const waltzRise = Math.max(0, s1);
    hipY = -0.022 + waltzRise * 0.034;
    hipX = stageDir * 0.03;
    torsoTilt = -stageDir * 0.08 + c1 * 0.04;
    torsoPitch = -0.04;
    yaw = stageDir * 0.38 + sHalf * 0.16 + spinAngle;
    headTilt = -stageDir * 0.09;
    const leadArmUp = -0.08 - waltzRise * 0.12;
    const trailArmY = 0.06 - c1 * 0.06;
    if (stageDir >= 0) {
      rHandX = 0.27; rHandY = leadArmUp; rHandZ = 0.18;
      lHandX = -0.28; lHandY = trailArmY; lHandZ = 0.08;
    } else {
      lHandX = -0.27; lHandY = leadArmUp; lHandZ = 0.18;
      rHandX = 0.28; rHandY = trailArmY; rHandZ = 0.08;
    }
    lFootX = -0.09;
    rFootX = 0.09;
    lFootY = Math.max(0, s1) * 0.032;
    rFootY = Math.max(0, -s1) * 0.032;
    lFootZ = s1 * 0.09;
    rFootZ = -s1 * 0.09;
  } else if (v === 4) {
    // Alternating Melody Reach: left then right hand extending forward/skyward in overlapping arcs
    const reachL = 0.5 + 0.5 * s1;
    const reachR = 0.5 - 0.5 * s1;
    const lift = 0.18 + midEnergy * 0.1 + highEnergy * 0.08;
    yaw = (reachL - reachR) * 0.26 + spinAngle;
    torsoTilt = (reachR - reachL) * 0.07;
    torsoPitch = -0.04 * swell;
    lHandX = -0.15 - reachL * 0.08;
    lHandY = 0.14 - reachL * (0.22 + lift);
    lHandZ = 0.1 + reachL * 0.18;
    rHandX = 0.15 + reachR * 0.08;
    rHandY = 0.14 - reachR * (0.22 + lift);
    rHandZ = 0.1 + reachR * 0.18;
  } else if (v === 5) {
    // Graceful Slow Pirouette: poised contemporary curved-arm frame built for slow 360 turns
    const crown = 0.5 + 0.5 * sHalf;
    hipY = -0.01 + crown * 0.022;
    torsoPitch = -0.05;
    torsoTilt = s1 * 0.05;
    yaw = spinAngle + sHalf * 0.2;
    headTilt = sHalf * 0.09;
    rHandX = 0.16;
    rHandY = -0.22 - crown * 0.07;
    rHandZ = 0.12;
    lHandX = -0.25;
    lHandY = 0.02 - (1 - crown) * 0.08;
    lHandZ = 0.16;
    lFootX = -0.08;
    rFootX = 0.08;
    rFootZ = 0.04;
  } else if (v === 6) {
    // Strings Ribbon Flow: continuous phase-delayed infinity wave from hips through wrists
    const wHip = Math.sin(groovePhase);
    const wTorso = Math.sin(groovePhase - 0.65);
    const wArmL = Math.sin(groovePhase - 1.25);
    const wArmR = Math.sin(groovePhase - 1.85);
    hipX = wHip * 0.065;
    torsoTilt = -wTorso * 0.11;
    torsoPitch = -0.02 + Math.cos(groovePhase - 0.65) * 0.05;
    yaw = wTorso * 0.25 + spinAngle;
    headTilt = wTorso * 0.1;
    lHandX = -0.25 - Math.abs(wArmL) * 0.06;
    lHandY = 0.02 - wArmL * (0.15 + swell * 0.07);
    lHandZ = 0.13 + Math.cos(groovePhase - 1.25) * 0.08;
    rHandX = 0.25 + Math.abs(wArmR) * 0.06;
    rHandY = 0.02 + wArmR * (0.15 + swell * 0.07);
    rHandZ = 0.13 + Math.cos(groovePhase - 1.85) * 0.08;
    lFootX = -0.12;
    rFootX = 0.12;
  } else {
    // Soaring Horizon Lean: wide counter-balanced side lunge with one arm arcing overhead
    const side = sHalf;
    hipX = side * 0.08;
    hipY = -0.035 - Math.abs(side) * 0.02;
    torsoTilt = side * 0.13;
    torsoPitch = -0.05;
    yaw = side * 0.28 + spinAngle;
    headTilt = side * 0.1;
    const leftArc = Math.max(0, side);
    const rightArc = Math.max(0, -side);
    lHandX = -0.24 + leftArc * 0.3;
    lHandY = 0.08 - leftArc * 0.36;
    lHandZ = 0.14;
    rHandX = 0.24 - rightArc * 0.3;
    rHandY = 0.08 - rightArc * 0.36;
    rHandZ = 0.14;
    lFootX = -0.15;
    rFootX = 0.15;
  }

  writePose(
    target,
    hipX, hipY, torsoTilt, torsoPitch, yaw, headBob, headTilt,
    lHandX, lHandY, lHandZ, rHandX, rHandY, rHandZ,
    lFootX, lFootY, lFootZ, rFootX, rFootY, rFootZ
  );
}
