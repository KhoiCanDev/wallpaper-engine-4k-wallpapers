(function (AV) {
  AV.modes = AV.modes || {};

  // Pose vector indices (normalized to dancer height H):
  // 0: hipX, 1: hipY, 2: torsoTilt, 3: torsoPitch, 4: yaw,
  // 5: headBob, 6: headTilt,
  // 7..9: lHand (x,y,z), 10..12: rHand (x,y,z),
  // 13..15: lFoot (x,y,z), 16..18: rFoot (x,y,z)
  const POSE_FIELDS = 19;
  const poseCurrent = new Float64Array(POSE_FIELDS);
  const poseTargetBuf = new Float64Array(POSE_FIELDS);
  const posePrevBuf = new Float64Array(POSE_FIELDS);
  let poseTarget = poseTargetBuf;

  const TRANSITION_DURATION_SEC = 0.45;

  // 50-move catalog grouped into 8 choreography families
  // travelSpeed > 0 roams horizontally; spinEvery > 0 triggers 360 spins on beat cadence
  const MOVES = [
    // 0..7: Groove & Bounce
    { family: 'groove', v: 0, tier: 'slow', travelSpeed: 0, spinEvery: 0 }, // 0: Groove Bounce
    { family: 'groove', v: 1, tier: 'slow', travelSpeed: 0, spinEvery: 0 }, // 1: Deep Pocket Bounce
    { family: 'groove', v: 2, tier: 'fast', travelSpeed: 0, spinEvery: 0 }, // 2: Double-Time Bounce
    { family: 'groove', v: 3, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 3: Cross-Body Chest Pump
    { family: 'groove', v: 4, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 4: Open-Close Clap Groove
    { family: 'groove', v: 5, tier: 'slow', travelSpeed: 0, spinEvery: 0 }, // 5: Swag Lean Back
    { family: 'groove', v: 6, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 6: Shoulder Pop & Nod
    { family: 'groove', v: 7, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 7: Criss-Cross Arm Swing
    // 8..14: Disco, Funk & Retro
    { family: 'disco', v: 0, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 8: Disco Point
    { family: 'disco', v: 1, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 9: Saturday Night Double-Point
    { family: 'disco', v: 2, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 10: Classic YMCA
    { family: 'disco', v: 3, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 11: Hustle Reach & Pull
    { family: 'disco', v: 4, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 12: Twist & Shout
    { family: 'disco', v: 5, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 13: Funky Chicken
    { family: 'disco', v: 6, tier: 'slow', travelSpeed: 0, spinEvery: 0 }, // 14: Travolta Sway
    // 15..20: Traveling Stage Moves
    { family: 'travel', v: 0, tier: 'medium', travelSpeed: 0.068, spinEvery: 0 }, // 15: Stage Strut
    { family: 'travel', v: 1, tier: 'slow', travelSpeed: 0.052, spinEvery: 0 }, // 16: Classic Moonwalk
    { family: 'travel', v: 2, tier: 'slow', travelSpeed: 0.055, spinEvery: 0 }, // 17: Sidewalk Glide
    { family: 'travel', v: 3, tier: 'fast', travelSpeed: 0.072, spinEvery: 0 }, // 18: Happy Skip & Hop
    { family: 'travel', v: 4, tier: 'medium', travelSpeed: 0.058, spinEvery: 0 }, // 19: Swagger Walk
    { family: 'travel', v: 5, tier: 'fast', travelSpeed: 0.078, spinEvery: 0 }, // 20: Fast Reverse Moonwalk
    // 21..27: Popping, Locking & Robot
    { family: 'poplock', v: 0, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 21: The Robot
    { family: 'poplock', v: 1, tier: 'slow', travelSpeed: 0, spinEvery: 0 }, // 22: Slow-Mo Matrix
    { family: 'poplock', v: 2, tier: 'slow', travelSpeed: 0, spinEvery: 0 }, // 23: Body Wave
    { family: 'poplock', v: 3, tier: 'slow', travelSpeed: 0, spinEvery: 0 }, // 24: Reverse Body Wave
    { family: 'poplock', v: 4, tier: 'slow', travelSpeed: 0, spinEvery: 0 }, // 25: Arm Wave Isolation
    { family: 'poplock', v: 5, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 26: Wrist Twirl & Lock
    { family: 'poplock', v: 6, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 27: Marionette Pop
    // 28..34: Hip Hop & Club Classics
    { family: 'hiphop', v: 0, tier: 'fast', travelSpeed: 0, spinEvery: 0 }, // 28: Running Man
    { family: 'hiphop', v: 1, tier: 'slow', travelSpeed: 0, spinEvery: 0 }, // 29: The Dougie
    { family: 'hiphop', v: 2, tier: 'fast', travelSpeed: 0, spinEvery: 0 }, // 30: Shoot Hop
    { family: 'hiphop', v: 3, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 31: Dab & Drop
    { family: 'hiphop', v: 4, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 32: Whip & Nae Nae
    { family: 'hiphop', v: 5, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 33: Milly Rock
    { family: 'hiphop', v: 6, tier: 'fast', travelSpeed: 0, spinEvery: 0 }, // 34: Shuffle Step
    // 35..40: Breaking Toprock & Spins
    { family: 'toprock', v: 0, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 35: Toprock Indian Step
    { family: 'toprock', v: 1, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 36: Toprock Salsa Step
    { family: 'toprock', v: 2, tier: 'fast', travelSpeed: 0, spinEvery: 0 }, // 37: Toprock Kick & Pose
    { family: 'toprock', v: 3, tier: 'fast', travelSpeed: 0, spinEvery: 4 }, // 38: Spin & Hype Pump
    { family: 'toprock', v: 4, tier: 'fast', travelSpeed: 0, spinEvery: 2 }, // 39: Tornado 360 Spin
    { family: 'toprock', v: 5, tier: 'fast', travelSpeed: 0, spinEvery: 2 }, // 40: Corkscrew Drop Spin
    // 41..45: Breaking Floor & Freezes
    { family: 'floor', v: 0, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 41: Floor Six-Step
    { family: 'floor', v: 1, tier: 'medium', travelSpeed: 0, spinEvery: 0 }, // 42: Reverse Six-Step
    { family: 'floor', v: 2, tier: 'fast', travelSpeed: 0, spinEvery: 0 }, // 43: Baby Freeze
    { family: 'floor', v: 3, tier: 'fast', travelSpeed: 0, spinEvery: 0 }, // 44: Chair Freeze
    { family: 'floor', v: 4, tier: 'fast', travelSpeed: 0, spinEvery: 0 }, // 45: One-Hand Pike Freeze
    // 46..49: Latin & Finale Energy
    { family: 'party', v: 0, tier: 'slow', travelSpeed: 0, spinEvery: 0 }, // 46: Salsa Hip Twist
    { family: 'party', v: 1, tier: 'fast', travelSpeed: 0, spinEvery: 0 }, // 47: Cross Kick / Charleston
    { family: 'party', v: 2, tier: 'fast', travelSpeed: 0, spinEvery: 0 }, // 48: Clap & Jump
    { family: 'party', v: 3, tier: 'fast', travelSpeed: 0, spinEvery: 0 }  // 49: Victory Fist-Pump Jump
  ];
  const MOVE_COUNT = MOVES.length;
  const moveDeck = new Int32Array(MOVE_COUNT);
  for (let i = 0; i < MOVE_COUNT; i++) moveDeck[i] = i;
  let moveDeckPos = MOVE_COUNT;

  let groovePhase = 0;
  let energy = 0;
  let songAvgEnergy = 0.25;
  let prevBass = 0;
  let bassAvg = 0;
  let beatPulse = 0;
  let beatCooldown = 0;
  let beatCount = 0;
  let moveIndex = 0;
  let idleActive = false;

  // Beat-period (BPM) predictor state
  let songClockSec = 0;
  let lastBeatTimeSec = -1;
  let beatPeriodSec = 0.5;
  let prevCandidateIbi = 0;

  // Stage roaming & 3D depth sway
  let stageX = 0.5;
  let stageZ = 0;
  let stageDir = 1;
  let stageVel = 0;
  let spinAngle = 0;
  let spinRemaining = 0;

  // Song intro/outro phase tracking & move cross-fade
  let currentSection = 'main';
  let prevSection = 'main';
  let prevMoveIndex = 0;
  let transitionElapsed = TRANSITION_DURATION_SEC;
  let sectionClockSec = 0;
  let lastSeenTrackKey = '';
  let outroSpinTriggered = false;

  // Pre-allocated 3D joints & projected 2D coordinates (15 joints)
  const JOINT_COUNT = 15;
  const jx = new Float64Array(JOINT_COUNT);
  const jy = new Float64Array(JOINT_COUNT);
  const jz = new Float64Array(JOINT_COUNT);
  const sx = new Float64Array(JOINT_COUNT);
  const sy = new Float64Array(JOINT_COUNT);
  const sScale = new Float64Array(JOINT_COUNT);

  // Depth-sort buckets for 6 volumetric parts
  const PART_COUNT = 6;
  const partOrder = [0, 1, 2, 3, 4, 5];
  const partDepth = new Float64Array(PART_COUNT);

  // Scratch output [jx, jy, jz, ex, ey, ez] for 3D 2-bone IK solver
  const ikOut = new Float64Array(6);

  function shuffleMoveDeck(avoidMove) {
    for (let i = MOVE_COUNT - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = moveDeck[i];
      moveDeck[i] = moveDeck[j];
      moveDeck[j] = tmp;
    }
    if (MOVE_COUNT > 1 && moveDeck[0] === avoidMove) {
      const swapIdx = 1 + Math.floor(Math.random() * (MOVE_COUNT - 1));
      const tmp = moveDeck[0];
      moveDeck[0] = moveDeck[swapIdx];
      moveDeck[swapIdx] = tmp;
    }
    moveDeckPos = 0;
  }

  function getSongPace() {
    const bpm = 60 / Math.max(0.25, beatPeriodSec);
    if (songAvgEnergy < 0.28 || (beatCount >= 3 && bpm < 96 && songAvgEnergy < 0.45)) {
      return 'slow';
    }
    if (songAvgEnergy >= 0.48 || (beatCount >= 3 && bpm >= 126 && songAvgEnergy >= 0.34)) {
      return 'fast';
    }
    return 'medium';
  }

  function isMoveAllowedForPace(idx, pace) {
    const tier = MOVES[idx].tier;
    if (pace === 'slow') return tier === 'slow';
    if (pace === 'medium') return tier === 'medium' || tier === 'slow';
    return tier === 'fast' || tier === 'medium';
  }

  function drawNextMove(pace) {
    for (let pass = 0; pass < 2; pass++) {
      for (let i = moveDeckPos; i < MOVE_COUNT; i++) {
        const candidate = moveDeck[i];
        if (candidate !== moveIndex && isMoveAllowedForPace(candidate, pace)) {
          moveDeck[i] = moveDeck[moveDeckPos];
          moveDeck[moveDeckPos] = candidate;
          moveDeckPos++;
          return candidate;
        }
      }
      shuffleMoveDeck(moveIndex);
    }
    return 0;
  }

  function wrapAngle(rad) {
    let a = rad % (Math.PI * 2);
    if (a > Math.PI) a -= Math.PI * 2;
    else if (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function clamp(val, min, max) {
    return val < min ? min : val > max ? max : val;
  }

  function solveTwoBone3D(ax, ay, az, tx, ty, tz, len1, len2, poleX, poleY, poleZ) {
    let dx = tx - ax;
    let dy = ty - ay;
    let dz = tz - az;
    let dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist < 1e-4) {
      dx = 0;
      dy = 1;
      dz = 0;
      dist = 1e-4;
    }

    const maxReach = len1 + len2 - 0.004;
    const minReach = Math.abs(len1 - len2) + 0.004;
    const clampedDist = clamp(dist, minReach, maxReach);
    const ux = dx / dist;
    const uy = dy / dist;
    const uz = dz / dist;

    let cosA = (len1 * len1 + clampedDist * clampedDist - len2 * len2) / (2 * len1 * clampedDist);
    cosA = clamp(cosA, -1, 1);
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

    const dotPU = poleX * ux + poleY * uy + poleZ * uz;
    let px = poleX - dotPU * ux;
    let py = poleY - dotPU * uy;
    let pz = poleZ - dotPU * uz;
    let pLen = Math.sqrt(px * px + py * py + pz * pz);
    if (pLen < 1e-4) {
      px = Math.abs(ux) < 0.8 ? 1 : 0;
      py = 0;
      pz = Math.abs(ux) < 0.8 ? 0 : 1;
      const d2 = px * ux + py * uy + pz * uz;
      px -= d2 * ux;
      py -= d2 * uy;
      pz -= d2 * uz;
      pLen = Math.sqrt(px * px + py * py + pz * pz) || 1;
    }
    px /= pLen;
    py /= pLen;
    pz /= pLen;

    ikOut[0] = ax + (ux * cosA + px * sinA) * len1;
    ikOut[1] = ay + (uy * cosA + py * sinA) * len1;
    ikOut[2] = az + (uz * cosA + pz * sinA) * len1;
    ikOut[3] = ax + ux * clampedDist;
    ikOut[4] = ay + uy * clampedDist;
    ikOut[5] = az + uz * clampedDist;
  }

  function getSongSection(rt) {
    if (!rt.trackPlaying || !rt.trackHasTimeline || !rt.trackDurSec || rt.trackDurSec <= 15) {
      return 'main';
    }
    const pos = rt.trackPosSec || 0;
    const dur = rt.trackDurSec;
    if (pos < 2.5) return 'intro_wave';
    if (pos < 5.5) return 'intro_warmup';
    if (pos >= dur - 2.5) return 'outro_bow';
    if (pos >= dur - 6.0) return 'outro_finale';
    return 'main';
  }

  function writePose(
    hipX,
    hipY,
    torsoTilt,
    torsoPitch,
    yaw,
    headBob,
    headTilt,
    lHandX,
    lHandY,
    lHandZ,
    rHandX,
    rHandY,
    rHandZ,
    lFootX,
    lFootY,
    lFootZ,
    rFootX,
    rFootY,
    rFootZ
  ) {
    poseTarget[0] = hipX;
    poseTarget[1] = hipY;
    poseTarget[2] = torsoTilt;
    poseTarget[3] = torsoPitch;
    poseTarget[4] = yaw;
    poseTarget[5] = headBob;
    poseTarget[6] = headTilt;
    poseTarget[7] = lHandX;
    poseTarget[8] = lHandY;
    poseTarget[9] = lHandZ;
    poseTarget[10] = rHandX;
    poseTarget[11] = rHandY;
    poseTarget[12] = rHandZ;
    poseTarget[13] = lFootX;
    poseTarget[14] = lFootY;
    poseTarget[15] = lFootZ;
    poseTarget[16] = rFootX;
    poseTarget[17] = rFootY;
    poseTarget[18] = rFootZ;
  }

  function applyGrooveMove(v, activeEnergy, midEnergy, highEnergy, bounce, hop, armAmp) {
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
    let lFootY = Math.max(0, s1) * (0.03 + activeEnergy * 0.04) + hop;
    let rFootY = Math.max(0, -s1) * (0.03 + activeEnergy * 0.04) + hop;
    let lFootZ = c1 * 0.05;
    let rFootZ = -c1 * 0.05;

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
      hipX,
      hipY,
      torsoTilt,
      torsoPitch,
      yaw,
      headBob,
      headTilt,
      lHandX,
      lHandY,
      lHandZ,
      rHandX,
      rHandY,
      rHandZ,
      lFootX,
      lFootY,
      lFootZ,
      rFootX,
      rFootY,
      rFootZ
    );
  }

  function applyDiscoMove(v, activeEnergy, midEnergy, highEnergy, bounce, hop, armAmp) {
    const c1 = Math.cos(groovePhase);
    const s1 = Math.sin(groovePhase);
    const c2 = Math.cos(groovePhase * 2);

    let hipX = c1 * 0.05;
    let hipY = -bounce + hop;
    let torsoTilt = c1 * 0.08;
    let torsoPitch = 0.05;
    let yaw = c1 * 0.25;
    const headBob = bounce * 0.35;
    let headTilt = -c1 * 0.07;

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
        lHandX = -0.28;
        rHandX = 0.28;
        lHandY = -0.26;
        rHandY = -0.26;
      } else if (beatPose === 1) {
        lHandX = -0.1;
        rHandX = 0.1;
        lHandY = -0.16;
        rHandY = -0.16;
      } else if (beatPose === 2) {
        lHandX = -0.02;
        rHandX = 0.24;
        lHandY = -0.26;
        rHandY = 0.06;
      } else {
        lHandX = -0.05;
        rHandX = 0.05;
        lHandY = -0.34;
        rHandY = -0.34;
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
      lHandX = -0.22;
      rHandX = 0.22;
      lHandY = 0.06;
      rHandY = 0.06;
      lHandZ = 0.18;
      rHandZ = 0.18;
      lFootZ = -c1 * 0.07;
      rFootZ = c1 * 0.07;
    } else if (v === 5) {
      // Funky Chicken: flapping high bent elbows
      const flap = 0.5 + 0.5 * c2;
      torsoPitch = 0.1;
      lHandX = -0.14;
      rHandX = 0.14;
      lHandY = 0.02 - flap * 0.14;
      rHandY = 0.02 - flap * 0.14;
      lHandZ = 0.12;
      rHandZ = 0.12;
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
      hipX,
      hipY,
      torsoTilt,
      torsoPitch,
      yaw,
      headBob,
      headTilt,
      lHandX,
      lHandY,
      lHandZ,
      rHandX,
      rHandY,
      rHandZ,
      lFootX,
      lFootY,
      lFootZ,
      rFootX,
      rFootY,
      rFootZ
    );
  }

  function applyTravelMove(v, activeEnergy, midEnergy, bounce, hop) {
    const isMoonwalk = v === 1 || v === 5;
    const ph = v === 5 ? groovePhase * 1.5 : groovePhase;
    const c1 = Math.cos(ph);
    const s1 = Math.sin(ph);

    let yaw = isMoonwalk ? -stageDir * 1.24 : v === 2 ? stageDir * 0.25 : stageDir * 1.18;
    let hipX = 0;
    let hipY = -bounce + hop * 0.5;
    let torsoTilt = 0;
    let torsoPitch = isMoonwalk ? -0.1 : v === 4 ? 0.14 : 0.08;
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
      hipX,
      hipY,
      torsoTilt,
      torsoPitch,
      yaw,
      headBob,
      headTilt,
      lHandX,
      lHandY,
      lHandZ,
      rHandX,
      rHandY,
      rHandZ,
      lFootX,
      lFootY,
      lFootZ,
      rFootX,
      rFootY,
      rFootZ
    );
  }

  function applyPopLockMove(v, activeEnergy, midEnergy, bounce, hop, armAmp) {
    const c1 = Math.cos(groovePhase);
    const s1 = Math.sin(groovePhase);

    let hipX = 0;
    let hipY = -bounce * 0.5 + hop * 0.3;
    let torsoTilt = 0;
    let torsoPitch = 0.04;
    let yaw = 0;
    let headBob = 0;
    let headTilt = 0;
    let lHandX = -0.22;
    let lHandY = 0.08;
    let lHandZ = 0.12;
    let rHandX = 0.22;
    let rHandY = 0.08;
    let rHandZ = 0.12;
    let lFootX = -0.12;
    let rFootX = 0.12;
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
        lHandX = -0.28;
        lHandY = -0.04;
        lHandZ = 0.16;
        rHandX = 0.24;
        rHandY = 0.18;
        rHandZ = 0.02;
      } else if (q === 1) {
        lHandX = -0.24;
        lHandY = 0.18;
        lHandZ = 0.02;
        rHandX = 0.28;
        rHandY = -0.16;
        rHandZ = 0.18;
      } else if (q === 2) {
        lHandX = -0.26;
        lHandY = -0.2;
        lHandZ = 0.12;
        rHandX = 0.26;
        rHandY = -0.2;
        rHandZ = 0.12;
      } else {
        lHandX = -0.12;
        lHandY = 0.02;
        lHandZ = 0.24;
        rHandX = 0.12;
        rHandY = 0.02;
        rHandZ = 0.24;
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
        rHandX = 0.24;
        rHandY = -0.3;
        rHandZ = 0.18;
        lHandX = -0.16;
        lHandY = 0.14;
      } else {
        lHandX = -0.24;
        lHandY = -0.3;
        lHandZ = 0.18;
        rHandX = 0.16;
        rHandY = 0.14;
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
      hipX,
      hipY,
      torsoTilt,
      torsoPitch,
      yaw,
      headBob,
      headTilt,
      lHandX,
      lHandY,
      lHandZ,
      rHandX,
      rHandY,
      rHandZ,
      lFootX,
      lFootY,
      0,
      rFootX,
      rFootY,
      0
    );
  }

  function applyHipHopMove(v, activeEnergy, midEnergy, highEnergy, bounce, hop, armAmp) {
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
        rHandX = 0.1 + c1 * 0.06;
        rHandY = -0.16;
        rHandZ = 0.14;
        lHandX = -0.2;
        lHandY = 0.22;
        lHandZ = 0.04;
      } else {
        lHandX = -0.1 + c1 * 0.06;
        lHandY = -0.16;
        lHandZ = 0.14;
        rHandX = 0.2;
        rHandY = 0.22;
        rHandZ = 0.04;
      }
      lFootX = -0.13;
      rFootX = 0.13;
      lFootY = hop * 0.25;
      rFootY = hop * 0.25;
    } else if (v === 2) {
      // Shoot Hop: one-leg hop + rhythmic forward punch
      const side = Math.cos(groovePhase * 0.5) >= 0 ? 1 : -1;
      const punch = 0.5 + 0.5 * c2;
      hipY = -0.02 + punch * 0.06;
      yaw = side * 0.3;
      if (side > 0) {
        rFootY = 0.08 + punch * 0.08;
        rFootZ = 0.15;
        lFootY = punch * 0.04;
        rHandX = 0.16;
        rHandY = -0.02 - punch * 0.08;
        rHandZ = 0.26;
        lHandX = -0.2;
        lHandY = 0.12;
      } else {
        lFootY = 0.08 + punch * 0.08;
        lFootZ = 0.15;
        rFootY = punch * 0.04;
        lHandX = -0.16;
        lHandY = -0.02 - punch * 0.08;
        lHandZ = 0.26;
        rHandX = 0.2;
        rHandY = 0.12;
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
        lHandX = 0.06;
        lHandY = -0.1;
        lHandZ = 0.18;
        rHandX = 0.32;
        rHandY = -0.22;
        rHandZ = 0.08;
      } else {
        rHandX = -0.06;
        rHandY = -0.1;
        rHandZ = 0.18;
        lHandX = -0.32;
        lHandY = -0.22;
        lHandZ = 0.08;
      }
      lFootX = -0.14;
      rFootX = 0.14;
    } else if (v === 4) {
      // Whip & Nae Nae
      const whip = Math.cos(groovePhase * 0.5) >= 0;
      if (whip) {
        hipY = -0.08 - beatPulse * 0.04;
        torsoPitch = 0.22;
        yaw = -0.38;
        rHandX = 0.12;
        rHandY = 0.04;
        rHandZ = 0.28;
        lHandX = -0.2;
        lHandY = 0.16;
        lFootX = -0.14;
        rFootX = 0.14;
      } else {
        hipX = c1 * 0.08;
        torsoTilt = -c1 * 0.12;
        yaw = 0.22;
        rHandX = 0.24 + s1 * 0.06;
        rHandY = -0.24;
        rHandZ = 0.14;
        lHandX = -0.16;
        lHandY = 0.2;
      }
    } else if (v === 5) {
      // Milly Rock: circling bent arm around swinging hips
      hipX = c1 * 0.1;
      torsoTilt = -c1 * 0.14;
      yaw = c1 * 0.32;
      lHandX = -0.16 + c1 * 0.12;
      lHandY = 0.04 + s1 * 0.1;
      lHandZ = 0.18;
      rHandX = 0.18 + s1 * 0.1;
      rHandY = 0.04 - c1 * 0.1;
      rHandZ = 0.18;
      lFootX = -0.13;
      rFootX = 0.13;
      lFootY = hop * 0.3;
      rFootY = hop * 0.3;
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
      hipX,
      hipY,
      torsoTilt,
      torsoPitch,
      yaw,
      headBob,
      headTilt,
      lHandX,
      lHandY,
      lHandZ,
      rHandX,
      rHandY,
      rHandZ,
      lFootX,
      lFootY,
      lFootZ,
      rFootX,
      rFootY,
      rFootZ
    );
  }

  function applyToprockSpinMove(v, activeEnergy, midEnergy, bounce, hop, armAmp) {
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
        lFootZ = 0.22;
        lFootY = 0.14;
        lHandX = -0.28;
        rHandX = 0.24;
        rHandY = -0.16;
      } else {
        rFootZ = 0.22;
        rFootY = 0.14;
        rHandX = 0.28;
        lHandX = -0.24;
        lHandY = -0.16;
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
      lHandX = -0.13;
      rHandX = 0.13;
      lHandY = 0.04;
      rHandY = 0.04;
      lHandZ = 0.16;
      rHandZ = 0.16;
      lFootX = -0.07;
      rFootX = 0.07;
    } else {
      // Corkscrew Drop Spin
      yaw = spinAngle;
      const crouch = 0.5 + 0.5 * c1;
      hipY = -0.04 - crouch * 0.14;
      torsoPitch = 0.18 * crouch;
      lHandX = -0.24;
      rHandX = 0.24;
      lHandY = 0.12;
      rHandY = 0.12;
    }

    writePose(
      hipX,
      hipY,
      torsoTilt,
      torsoPitch,
      yaw,
      headBob,
      headTilt,
      lHandX,
      lHandY,
      lHandZ,
      rHandX,
      rHandY,
      rHandZ,
      lFootX,
      lFootY,
      lFootZ,
      rFootX,
      rFootY,
      rFootZ
    );
  }

  function applyFloorBreakMove(v) {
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
        rHandX = 0.18;
        rHandY = 0.43;
        rHandZ = 0.08;
        lHandX = -0.24;
        lHandY = 0.16 - absC1 * 0.08;
        lHandZ = 0.16;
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
      // Baby Freeze
      const flip = Math.cos(groovePhase * 0.25) >= 0 ? 1 : -1;
      hipY = -0.2;
      torsoTilt = -0.82 * flip;
      torsoPitch = 0.26;
      yaw = 0.35 * flip;
      headTilt = 0.35 * flip;
      if (flip > 0) {
        lHandX = -0.06;
        lHandY = 0.39;
        lHandZ = 0.1;
        rHandX = 0.26;
        rHandY = 0.18;
        rHandZ = 0.18;
      } else {
        rHandX = 0.06;
        rHandY = 0.39;
        rHandZ = 0.1;
        lHandX = -0.26;
        lHandY = 0.18;
        lHandZ = 0.18;
      }
      lFootX = 0.14 * flip;
      lFootY = 0.22 + beatPulse * 0.04;
      lFootZ = 0.14;
      rFootX = 0.24 * flip;
      rFootY = 0.34 + beatPulse * 0.05;
      rFootZ = -0.06;
    } else if (v === 3) {
      // Chair Freeze: arched low freeze with crossed legs high
      hipY = -0.21;
      torsoTilt = 0.65;
      torsoPitch = -0.22;
      yaw = -0.45;
      headTilt = -0.25;
      rHandX = 0.06;
      rHandY = 0.39;
      rHandZ = -0.08;
      lHandX = -0.22;
      lHandY = -0.08;
      lHandZ = 0.18;
      lFootX = -0.16;
      lFootY = 0.28 + beatPulse * 0.04;
      lFootZ = 0.16;
      rFootX = -0.04;
      rFootY = 0.2 + beatPulse * 0.04;
      rFootZ = 0.2;
    } else {
      // One-Hand Pike Freeze: wide V-split kicked high
      hipY = -0.18;
      torsoTilt = -0.58;
      torsoPitch = 0.32;
      yaw = 0.25;
      lHandX = -0.05;
      lHandY = 0.38;
      lHandZ = 0.08;
      rHandX = 0.28;
      rHandY = 0.08;
      rHandZ = 0.18;
      lFootX = -0.16;
      lFootY = 0.36 + beatPulse * 0.04;
      lFootZ = 0.12;
      rFootX = 0.28;
      rFootY = 0.34 + beatPulse * 0.04;
      rFootZ = -0.08;
    }

    writePose(
      hipX,
      hipY,
      torsoTilt,
      torsoPitch,
      yaw,
      0,
      headTilt,
      lHandX,
      lHandY,
      lHandZ,
      rHandX,
      rHandY,
      rHandZ,
      lFootX,
      lFootY,
      lFootZ,
      rFootX,
      rFootY,
      rFootZ
    );
  }

  function applyPartyMove(v, activeEnergy, midEnergy, highEnergy, bounce, hop, armAmp) {
    const c1 = Math.cos(groovePhase);
    const s1 = Math.sin(groovePhase);
    const c2 = Math.cos(groovePhase * 2);

    let hipX = 0;
    let hipY = -bounce + hop;
    let torsoTilt = 0;
    let torsoPitch = 0.06;
    let yaw = 0;
    const headBob = bounce * 0.4 + beatPulse * 0.03;
    let headTilt = -c1 * 0.06;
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
      hipX,
      hipY,
      torsoTilt,
      torsoPitch,
      yaw,
      headBob,
      headTilt,
      lHandX,
      lHandY,
      lHandZ,
      rHandX,
      rHandY,
      rHandZ,
      lFootX,
      lFootY,
      lFootZ,
      rFootX,
      rFootY,
      rFootZ
    );
  }

  function computeTargetPose(activeEnergy, midEnergy, highEnergy, section, moveIdx) {
    if (section === 'intro_wave') {
      const wave = Math.sin(sectionClockSec * 6.5);
      writePose(
        0,
        -0.02 - Math.abs(Math.sin(sectionClockSec * 3.2)) * 0.02,
        -0.05,
        0.04,
        0,
        0,
        0.08 + wave * 0.05,
        -0.17,
        0.23,
        0.05,
        0.24 + wave * 0.09,
        -0.26 - Math.abs(wave) * 0.04,
        0.12,
        -0.09,
        0,
        0,
        0.09,
        0,
        0
      );
      return;
    }

    if (section === 'intro_warmup') {
      const warm = Math.cos(groovePhase);
      const warm2 = Math.cos(groovePhase * 2);
      writePose(
        warm * 0.04,
        -0.025 * (0.5 + 0.5 * warm2) - activeEnergy * 0.02,
        -warm * 0.06,
        0.06,
        warm * 0.22,
        0.015 * (0.5 + 0.5 * warm2),
        -warm * 0.06,
        -0.2,
        0.12 - warm * 0.08,
        0.08 - warm * 0.06,
        0.2,
        0.12 + warm * 0.08,
        0.08 + warm * 0.06,
        -0.11,
        0,
        0,
        0.11,
        0,
        0
      );
      return;
    }

    if (section === 'outro_finale') {
      const c2 = Math.cos(groovePhase * 2);
      const c1 = Math.cos(groovePhase);
      const bounceF = (0.03 + activeEnergy * 0.05) * (0.5 + 0.5 * c2) + beatPulse * 0.035;
      const hopF = beatPulse > 0.25 ? (beatPulse - 0.25) * 0.085 : 0;
      writePose(
        c1 * 0.04,
        -bounceF + hopF,
        c1 * 0.06,
        0.04,
        spinAngle,
        bounceF * 0.4,
        -c1 * 0.06,
        -0.26,
        -0.27 - (0.5 + 0.5 * c2) * 0.07,
        0.12,
        0.26,
        -0.27 - (0.5 + 0.5 * c2) * 0.07,
        0.12,
        -0.12,
        hopF,
        0,
        0.12,
        hopF,
        0
      );
      return;
    }

    if (section === 'outro_bow') {
      writePose(
        0,
        -0.02,
        0.02,
        0.42,
        0,
        0.03,
        0.08,
        0.05,
        0.11,
        0.18,
        0.29,
        0.19,
        -0.04,
        -0.08,
        0,
        0.02,
        0.08,
        0,
        -0.05
      );
      return;
    }

    if (activeEnergy < 0.005) {
      writePose(
        0,
        0,
        0,
        0,
        0,
        0,
        0,
        -0.17,
        0.27,
        0.03,
        0.17,
        0.27,
        0.03,
        -0.09,
        0,
        0.01,
        0.09,
        0,
        -0.01
      );
      return;
    }

    const pace = getSongPace();
    const c2 = Math.cos(groovePhase * 2);
    const bounce =
      ((0.025 + activeEnergy * 0.06) * (0.5 + 0.5 * c2) + beatPulse * 0.035) *
      (pace === 'slow' ? 0.65 : 1);
    const hop =
      (beatPulse > 0.3 ? (beatPulse - 0.3) * 0.085 : 0) *
      (pace === 'slow' ? 0.25 : pace === 'medium' ? 0.85 : 1);
    const armAmp = (0.1 + highEnergy * 0.17 + beatPulse * 0.06) * (pace === 'slow' ? 0.72 : 1);

    const moveDef = MOVES[moveIdx] || MOVES[0];
    if (moveDef.family === 'groove') {
      applyGrooveMove(moveDef.v, activeEnergy, midEnergy, highEnergy, bounce, hop, armAmp);
    } else if (moveDef.family === 'disco') {
      applyDiscoMove(moveDef.v, activeEnergy, midEnergy, highEnergy, bounce, hop, armAmp);
    } else if (moveDef.family === 'travel') {
      applyTravelMove(moveDef.v, activeEnergy, midEnergy, bounce, hop);
    } else if (moveDef.family === 'poplock') {
      applyPopLockMove(moveDef.v, activeEnergy, midEnergy, bounce, hop, armAmp);
    } else if (moveDef.family === 'hiphop') {
      applyHipHopMove(moveDef.v, activeEnergy, midEnergy, highEnergy, bounce, hop, armAmp);
    } else if (moveDef.family === 'toprock') {
      applyToprockSpinMove(moveDef.v, activeEnergy, midEnergy, bounce, hop, armAmp);
    } else if (moveDef.family === 'floor') {
      applyFloorBreakMove(moveDef.v);
    } else {
      applyPartyMove(moveDef.v, activeEnergy, midEnergy, highEnergy, bounce, hop, armAmp);
    }
  }

  function updateBeatPredictor(beatTimeSec) {
    if (lastBeatTimeSec < 0) {
      lastBeatTimeSec = beatTimeSec;
      return;
    }

    let ibi = beatTimeSec - lastBeatTimeSec;
    lastBeatTimeSec = beatTimeSec;

    if (ibi < 0.22 || ibi > 1.5) {
      prevCandidateIbi = 0;
      return;
    }

    while (ibi < 0.333) ibi *= 2;
    while (ibi > 0.857) ibi *= 0.5;

    if (Math.abs(ibi - beatPeriodSec) / beatPeriodSec < 0.16) {
      beatPeriodSec += (ibi - beatPeriodSec) * 0.38;
      prevCandidateIbi = ibi;
    } else if (prevCandidateIbi > 0 && Math.abs(ibi - prevCandidateIbi) < 0.09) {
      beatPeriodSec = (ibi + prevCandidateIbi) * 0.5;
      prevCandidateIbi = ibi;
    } else {
      prevCandidateIbi = ibi;
    }

    const nearestBeat = Math.round(groovePhase / Math.PI) * Math.PI;
    groovePhase += (nearestBeat - groovePhase) * 0.45;
  }

  function updateDancer(rt) {
    const { monoLevels, bassLevel, elapsed, receiving } = rt;

    const prevSectionSnapshot = currentSection;
    const prevMoveSnapshot = moveIndex;

    const incomingTrackKey = typeof rt.trackKey === 'string' ? rt.trackKey : '';
    if (incomingTrackKey !== lastSeenTrackKey) {
      lastSeenTrackKey = incomingTrackKey;
      moveIndex = 0;
      shuffleMoveDeck(0);
      songAvgEnergy = 0.25;
      beatCount = 0;
      outroSpinTriggered = false;
      sectionClockSec = 0;
    }

    const nextSection = getSongSection(rt);
    if (nextSection !== currentSection) {
      currentSection = nextSection;
      sectionClockSec = 0;
      if (currentSection === 'outro_finale' && !outroSpinTriggered) {
        outroSpinTriggered = true;
        spinRemaining = Math.PI * 2;
      }
    } else {
      sectionClockSec += elapsed;
    }

    let midSum = 0;
    for (let i = 8; i < 28; i++) midSum += monoLevels[i];
    const midEnergy = midSum / 20;

    let highSum = 0;
    for (let i = 28; i < 56; i++) highSum += monoLevels[i];
    const highEnergy = highSum / 28;

    const targetEnergy = receiving ? Math.min(1, bassLevel * 0.72 + midEnergy * 0.28) : 0;
    const smoothRate = 1 - Math.exp(-(targetEnergy > energy ? 36 : 9) * elapsed);
    energy += (targetEnergy - energy) * smoothRate;

    const avgRate = 1 - Math.exp(-3.5 * elapsed);
    bassAvg += ((receiving ? bassLevel : 0) - bassAvg) * avgRate;

    if (receiving) {
      songAvgEnergy += (targetEnergy - songAvgEnergy) * (1 - Math.exp(-0.8 * elapsed));
    }

    if (receiving) {
      songClockSec += elapsed;
    } else if (energy < 0.01) {
      lastBeatTimeSec = -1;
      prevCandidateIbi = 0;
    }

    if (beatCooldown > 0) {
      beatCooldown = Math.max(0, beatCooldown - elapsed);
    }

    const bassRise = bassLevel - prevBass;
    prevBass = bassLevel;
    if (
      receiving &&
      beatCooldown <= 0 &&
      bassLevel > 0.16 &&
      (bassLevel - bassAvg > 0.08 || bassRise > 0.09)
    ) {
      beatPulse = 1;
      beatCooldown = 0.22;
      beatCount++;
      updateBeatPredictor(songClockSec);
      if (currentSection === 'main') {
        const activeMoveDef = MOVES[moveIndex] || MOVES[0];
        if (
          activeMoveDef.spinEvery > 0 &&
          beatCount % activeMoveDef.spinEvery === 0 &&
          spinRemaining <= 0.05
        ) {
          spinRemaining = Math.PI * 2;
        }
        if (beatCount % 8 === 0) {
          moveIndex = drawNextMove(getSongPace());
        }
      }
    } else {
      beatPulse *= Math.exp(-7 * elapsed);
    }

    if (spinRemaining > 0.001) {
      const spinStep = Math.min(spinRemaining, elapsed * 10.5);
      spinAngle += spinStep;
      spinRemaining -= spinStep;
      if (spinRemaining <= 0.001) {
        spinRemaining = 0;
        spinAngle %= Math.PI * 2;
      }
    }

    if (energy > 0.005 || currentSection === 'intro_warmup' || currentSection === 'outro_finale') {
      groovePhase += elapsed * (Math.PI / beatPeriodSec);
      if (groovePhase > Math.PI * 100) {
        groovePhase -= Math.PI * 100;
      }
      idleActive = false;
    }

    if (currentSection !== prevSectionSnapshot || moveIndex !== prevMoveSnapshot) {
      prevSection = prevSectionSnapshot;
      prevMoveIndex = prevMoveSnapshot;
      transitionElapsed = 0;
    }

    if (transitionElapsed < TRANSITION_DURATION_SEC) {
      transitionElapsed = Math.min(TRANSITION_DURATION_SEC, transitionElapsed + elapsed);
      const rawT = transitionElapsed / TRANSITION_DURATION_SEC;
      const alpha = rawT * rawT * (3 - 2 * rawT);

      poseTarget = posePrevBuf;
      computeTargetPose(energy, midEnergy, highEnergy, prevSection, prevMoveIndex);
      poseTarget = poseTargetBuf;
      computeTargetPose(energy, midEnergy, highEnergy, currentSection, moveIndex);

      for (let i = 0; i < POSE_FIELDS; i++) {
        if (i === 4) {
          poseTargetBuf[4] = posePrevBuf[4] + wrapAngle(poseTargetBuf[4] - posePrevBuf[4]) * alpha;
        } else {
          poseTargetBuf[i] = posePrevBuf[i] + (poseTargetBuf[i] - posePrevBuf[i]) * alpha;
        }
      }
    } else {
      poseTarget = poseTargetBuf;
      computeTargetPose(energy, midEnergy, highEnergy, currentSection, moveIndex);
    }

    const activeDef = MOVES[moveIndex] || MOVES[0];
    const isTravelingMove = currentSection === 'main' && activeDef.travelSpeed > 0;
    const targetStageVel =
      energy > 0.015 && isTravelingMove
        ? stageDir * activeDef.travelSpeed * (0.5 + energy * 0.8)
        : 0;
    stageVel += (targetStageVel - stageVel) * (1 - Math.exp(-(isTravelingMove ? 5 : 10) * elapsed));
    stageX += stageVel * elapsed;
    if (stageX >= 0.82) {
      stageX = 0.82;
      stageDir = -1;
    } else if (stageX <= 0.18) {
      stageX = 0.18;
      stageDir = 1;
    }

    const targetStageZ = energy > 0.01 && isTravelingMove ? Math.sin(groovePhase * 0.25) * 0.1 : 0;
    stageZ += (targetStageZ - stageZ) * (1 - Math.exp(-3 * elapsed));

    const poseBlend = 1 - Math.exp(-(currentSection === 'outro_bow' ? 10 : 26) * elapsed);
    let maxDelta =
      Math.abs(stageVel) * elapsed +
      Math.abs(targetStageZ - stageZ) * 0.1 +
      (TRANSITION_DURATION_SEC - transitionElapsed);
    for (let i = 0; i < POSE_FIELDS; i++) {
      const diff =
        i === 4 ? wrapAngle(poseTargetBuf[4] - poseCurrent[4]) : poseTargetBuf[i] - poseCurrent[i];
      if (Math.abs(diff) > maxDelta) {
        maxDelta = Math.abs(diff);
      }
      poseCurrent[i] += diff * poseBlend;
    }

    const isAnimatedSection =
      currentSection === 'intro_wave' ||
      currentSection === 'intro_warmup' ||
      currentSection === 'outro_finale';

    if (
      !isAnimatedSection &&
      !receiving &&
      energy < 0.004 &&
      beatPulse < 0.004 &&
      spinRemaining === 0 &&
      transitionElapsed >= TRANSITION_DURATION_SEC &&
      maxDelta < 0.0015
    ) {
      for (let i = 0; i < POSE_FIELDS; i++) {
        poseCurrent[i] = poseTargetBuf[i];
      }
      energy = 0;
      beatPulse = 0;
      if (idleActive) {
        return false;
      }
      idleActive = true;
      return true;
    }

    idleActive = false;
    return true;
  }

  function setJoint(idx, x, y, z) {
    jx[idx] = x;
    jy[idx] = y;
    jz[idx] = z;
  }

  function drawTaperedCapsule(ctx, x1, y1, r1, x2, y2, r2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 0.5) {
      ctx.beginPath();
      ctx.arc(x1, y1, Math.max(r1, r2), 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    const nx = -dy / len;
    const ny = dx / len;
    ctx.beginPath();
    ctx.moveTo(x1 + nx * r1, y1 + ny * r1);
    ctx.lineTo(x2 + nx * r2, y2 + ny * r2);
    ctx.arc(x2, y2, r2, Math.atan2(ny, nx), Math.atan2(-ny, -nx), true);
    ctx.lineTo(x1 - nx * r1, y1 - ny * r1);
    ctx.arc(x1, y1, r1, Math.atan2(-ny, -nx), Math.atan2(ny, nx), true);
    ctx.closePath();
    ctx.fill();
  }

  function drawTorsoVolumetric(ctx, lSh, rSh, rHp, lHp, H, outlinePad) {
    const padSh = sScale[1] * (H * 0.036 + outlinePad);
    const padHp = sScale[0] * (H * 0.03 + outlinePad);

    drawTaperedCapsule(ctx, sx[1], sy[1], padSh, sx[0], sy[0], padHp);
    ctx.beginPath();
    ctx.moveTo(sx[lSh], sy[lSh] - outlinePad * 0.5);
    ctx.lineTo(sx[rSh], sy[rSh] - outlinePad * 0.5);
    ctx.lineTo(sx[rHp], sy[rHp] + outlinePad * 0.5);
    ctx.lineTo(sx[lHp], sy[lHp] + outlinePad * 0.5);
    ctx.closePath();
    ctx.fill();
  }

  function sortPartsByDepth() {
    partDepth[0] = (jz[9] + jz[10] + jz[11]) / 3;
    partDepth[1] = (jz[12] + jz[13] + jz[14]) / 3;
    partDepth[2] = (jz[0] + jz[1]) * 0.5;
    partDepth[3] = (jz[3] + jz[4] + jz[5]) / 3;
    partDepth[4] = (jz[6] + jz[7] + jz[8]) / 3;
    partDepth[5] = jz[2];

    for (let i = 0; i < PART_COUNT; i++) {
      partOrder[i] = i;
    }
    for (let i = 1; i < PART_COUNT; i++) {
      const keyPart = partOrder[i];
      const keyDepth = partDepth[keyPart];
      let j = i - 1;
      while (j >= 0 && partDepth[partOrder[j]] > keyDepth) {
        partOrder[j + 1] = partOrder[j];
        j--;
      }
      partOrder[j + 1] = keyPart;
    }
  }

  function drawPart(ctx, partId, H, baseR, gR, gG, gB, isOutlinePass, prevAlpha) {
    const shade = isOutlinePass
      ? 1
      : clamp(0.78 + (partDepth[partId] / (0.28 * H)) * 0.24, 0.62, 1.05);
    if (!isOutlinePass) {
      const cr = Math.min(255, Math.round(gR * shade));
      const cg = Math.min(255, Math.round(gG * shade));
      const cb = Math.min(255, Math.round(gB * shade));
      ctx.fillStyle = `rgb(${cr}, ${cg}, ${cb})`;
      ctx.globalAlpha = prevAlpha * 0.96;
    }

    const pad = isOutlinePass ? Math.max(1.5, baseR * 0.35) : 0;

    if (partId === 0 || partId === 1) {
      const hip = partId === 0 ? 9 : 12;
      const knee = partId === 0 ? 10 : 13;
      const foot = partId === 0 ? 11 : 14;
      drawTaperedCapsule(
        ctx,
        sx[hip],
        sy[hip],
        baseR * 1.15 * sScale[hip] + pad,
        sx[knee],
        sy[knee],
        baseR * 0.92 * sScale[knee] + pad
      );
      drawTaperedCapsule(
        ctx,
        sx[knee],
        sy[knee],
        baseR * 0.92 * sScale[knee] + pad,
        sx[foot],
        sy[foot],
        baseR * 0.78 * sScale[foot] + pad
      );
    } else if (partId === 3 || partId === 4) {
      const sh = partId === 3 ? 3 : 6;
      const el = partId === 3 ? 4 : 7;
      const hd = partId === 3 ? 5 : 8;
      drawTaperedCapsule(
        ctx,
        sx[sh],
        sy[sh],
        baseR * 0.95 * sScale[sh] + pad,
        sx[el],
        sy[el],
        baseR * 0.78 * sScale[el] + pad
      );
      drawTaperedCapsule(
        ctx,
        sx[el],
        sy[el],
        baseR * 0.78 * sScale[el] + pad,
        sx[hd],
        sy[hd],
        baseR * 0.68 * sScale[hd] + pad
      );
    } else if (partId === 2) {
      drawTorsoVolumetric(ctx, 3, 6, 12, 9, H, pad + baseR * 0.65);
    } else if (partId === 5) {
      const headR = H * 0.095 * sScale[2] + pad;
      ctx.beginPath();
      ctx.arc(sx[2], sy[2], headR, 0, Math.PI * 2);
      ctx.fill();

      if (!isOutlinePass) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.beginPath();
        ctx.arc(sx[2] - headR * 0.28, sy[2] - headR * 0.28, headR * 0.34, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawDancer(rt) {
    const { canvas, ctx, state, maxHeight, bottomOffset, bassLevel } = rt;
    const [r, g, b] = AV.theme.getActiveColorComponents(rt);
    const prevAlpha = ctx.globalAlpha;

    const H = Math.max(56, maxHeight);
    const baseR = Math.max(1.8, H * 0.026);
    const baselineY = canvas.height - bottomOffset - baseR * 1.5;
    const anchorX = canvas.width * stageX;
    const anchorZ = stageZ * H;

    const headR = H * 0.095;
    const torsoLen = H * 0.29;
    const shoulderHalfW = H * 0.115;
    const hipHalfW = H * 0.07;
    const upperArmLen = H * 0.185;
    const foreArmLen = H * 0.175;
    const thighLen = H * 0.22;
    const shinLen = H * 0.22;

    const yaw = poseCurrent[4];
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const tilt = poseCurrent[2];
    const pitch = poseCurrent[3];
    const sinT = Math.sin(tilt);
    const cosT = Math.cos(tilt);

    const pelX = poseCurrent[0] * H;
    const pelY = -H * 0.43 - poseCurrent[1] * H;
    const pelZ = anchorZ;
    setJoint(0, pelX, pelY, pelZ);

    const spineLocalX = sinT * torsoLen;
    const spineLocalY = -cosT * torsoLen;
    const spineLocalZ = Math.sin(pitch) * torsoLen * 0.6;
    const neckX = pelX + spineLocalX * cosY + spineLocalZ * sinY;
    const neckY = pelY + spineLocalY;
    const neckZ = pelZ - spineLocalX * sinY + spineLocalZ * cosY;
    setJoint(1, neckX, neckY, neckZ);

    const headOffsetX = Math.sin(tilt + poseCurrent[6]) * (headR * 1.48);
    const headOffsetY = -Math.cos(tilt + poseCurrent[6]) * (headR * 1.48) + poseCurrent[5] * H;
    const headOffsetZ = Math.sin(pitch) * headR * 0.8;
    setJoint(
      2,
      neckX + headOffsetX * cosY + headOffsetZ * sinY,
      neckY + headOffsetY,
      neckZ - headOffsetX * sinY + headOffsetZ * cosY
    );

    setJoint(3, neckX - shoulderHalfW * cosY, neckY - sinT * shoulderHalfW, neckZ + shoulderHalfW * sinY);
    setJoint(6, neckX + shoulderHalfW * cosY, neckY + sinT * shoulderHalfW, neckZ - shoulderHalfW * sinY);
    setJoint(9, pelX - hipHalfW * cosY, pelY - sinT * hipHalfW * 0.5, pelZ + hipHalfW * sinY);
    setJoint(12, pelX + hipHalfW * cosY, pelY + sinT * hipHalfW * 0.5, pelZ - hipHalfW * sinY);

    const lHandWorldX = neckX + poseCurrent[7] * H * cosY + poseCurrent[9] * H * sinY;
    const lHandWorldY = neckY + poseCurrent[8] * H;
    const lHandWorldZ = neckZ - poseCurrent[7] * H * sinY + poseCurrent[9] * H * cosY;

    const rHandWorldX = neckX + poseCurrent[10] * H * cosY + poseCurrent[12] * H * sinY;
    const rHandWorldY = neckY + poseCurrent[11] * H;
    const rHandWorldZ = neckZ - poseCurrent[10] * H * sinY + poseCurrent[12] * H * cosY;

    const lFootWorldX = poseCurrent[13] * H * cosY + poseCurrent[15] * H * sinY;
    const lFootWorldY = -poseCurrent[14] * H;
    const lFootWorldZ = anchorZ - poseCurrent[13] * H * sinY + poseCurrent[15] * H * cosY;

    const rFootWorldX = poseCurrent[16] * H * cosY + poseCurrent[18] * H * sinY;
    const rFootWorldY = -poseCurrent[17] * H;
    const rFootWorldZ = anchorZ - poseCurrent[16] * H * sinY + poseCurrent[18] * H * cosY;

    const lElPoleX = -0.45 * cosY - 0.85 * sinY;
    const lElPoleZ = 0.45 * sinY - 0.85 * cosY;
    solveTwoBone3D(jx[3], jy[3], jz[3], lHandWorldX, lHandWorldY, lHandWorldZ, upperArmLen, foreArmLen, lElPoleX, 0.1, lElPoleZ);
    setJoint(4, ikOut[0], ikOut[1], ikOut[2]);
    setJoint(5, ikOut[3], ikOut[4], ikOut[5]);

    const rElPoleX = 0.45 * cosY - 0.85 * sinY;
    const rElPoleZ = -0.45 * sinY - 0.85 * cosY;
    solveTwoBone3D(jx[6], jy[6], jz[6], rHandWorldX, rHandWorldY, rHandWorldZ, upperArmLen, foreArmLen, rElPoleX, 0.1, rElPoleZ);
    setJoint(7, ikOut[0], ikOut[1], ikOut[2]);
    setJoint(8, ikOut[3], ikOut[4], ikOut[5]);

    const lKneePoleX = -0.35 * cosY + 0.95 * sinY;
    const lKneePoleZ = 0.35 * sinY + 0.95 * cosY;
    solveTwoBone3D(jx[9], jy[9], jz[9], lFootWorldX, lFootWorldY, lFootWorldZ, thighLen, shinLen, lKneePoleX, 0, lKneePoleZ);
    setJoint(10, ikOut[0], ikOut[1], ikOut[2]);
    setJoint(11, ikOut[3], ikOut[4], ikOut[5]);

    const rKneePoleX = 0.35 * cosY + 0.95 * sinY;
    const rKneePoleZ = -0.35 * sinY + 0.95 * cosY;
    solveTwoBone3D(jx[12], jy[12], jz[12], rFootWorldX, rFootWorldY, rFootWorldZ, thighLen, shinLen, rKneePoleX, 0, rKneePoleZ);
    setJoint(13, ikOut[0], ikOut[1], ikOut[2]);
    setJoint(14, ikOut[3], ikOut[4], ikOut[5]);

    const focal = H * 2.8;
    for (let i = 0; i < JOINT_COUNT; i++) {
      const pScale = focal / Math.max(H * 0.8, focal - jz[i]);
      sScale[i] = pScale;
      sx[i] = anchorX + jx[i] * pScale;
      sy[i] = baselineY + jy[i] * pScale;
    }

    sortPartsByDepth();

    const floorScale = focal / Math.max(H * 0.8, focal - anchorZ);
    const hopFactor = Math.max(0.55, 1 - Math.max(0, poseCurrent[1]) * 3);
    const shadowR = H * 0.19 * floorScale * hopFactor;
    ctx.save();
    ctx.translate(anchorX + pelX * floorScale, baselineY + baseR * 0.8);
    ctx.scale(1, 0.25);
    ctx.globalAlpha = prevAlpha * 0.28 * hopFactor;
    ctx.fillStyle = 'rgb(0, 0, 0)';
    ctx.beginPath();
    ctx.arc(0, 0, shadowR, 0, Math.PI * 2);
    ctx.fill();

    if (state.glow && (energy > 0.01 || beatPulse > 0.01)) {
      const spotR = H * (0.24 + bassLevel * 0.14 + beatPulse * 0.07) * floorScale;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = prevAlpha * (0.2 + beatPulse * 0.25);
      ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
      ctx.beginPath();
      ctx.arc(0, 0, spotR, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    if (state.glow) {
      ctx.globalAlpha = prevAlpha * 0.28;
      ctx.fillStyle = 'rgb(0, 0, 0)';
      for (let i = 0; i < PART_COUNT; i++) {
        drawPart(ctx, partOrder[i], H, baseR, r, g, b, true, prevAlpha);
      }
    }

    for (let i = 0; i < PART_COUNT; i++) {
      drawPart(ctx, partOrder[i], H, baseR, r, g, b, false, prevAlpha);
    }

    ctx.globalAlpha = prevAlpha;
  }

  function resetDancer() {
    poseCurrent.fill(0);
    poseTargetBuf.fill(0);
    posePrevBuf.fill(0);
    poseTarget = poseTargetBuf;
    groovePhase = 0;
    energy = 0;
    songAvgEnergy = 0.25;
    prevBass = 0;
    bassAvg = 0;
    beatPulse = 0;
    beatCooldown = 0;
    beatCount = 0;
    moveIndex = 0;
    shuffleMoveDeck(0);
    idleActive = false;
    stageX = 0.5;
    stageZ = 0;
    stageDir = 1;
    stageVel = 0;
    spinAngle = 0;
    spinRemaining = 0;
    currentSection = 'main';
    prevSection = 'main';
    prevMoveIndex = 0;
    transitionElapsed = TRANSITION_DURATION_SEC;
    sectionClockSec = 0;
    lastSeenTrackKey = '';
    outroSpinTriggered = false;
    songClockSec = 0;
    lastBeatTimeSec = -1;
    beatPeriodSec = 0.5;
    prevCandidateIbi = 0;
  }

  shuffleMoveDeck(0);

  AV.modes.dancer = {
    update: updateDancer,
    draw: drawDancer,
    reset: resetDancer,
    getBeatPeriodSec: () => beatPeriodSec,
    getStageX: () => stageX,
    getMoveIndex: () => moveIndex,
    getMoveCount: () => MOVE_COUNT,
    getMoveTier: (idx) => (MOVES[idx] ? MOVES[idx].tier : null),
    getSongPace,
    getCurrentSection: () => currentSection,
    getTransitionProgress: () => transitionElapsed / TRANSITION_DURATION_SEC,
    getLastPartOrder: () => partOrder.slice()
  };
})((window.AudioVisualizerRegistry = window.AudioVisualizerRegistry || {}));
