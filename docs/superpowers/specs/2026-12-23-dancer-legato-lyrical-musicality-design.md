# Stickman Dancer: Slow, Instrumental & Orchestral Musicality Design

- **Date:** 2026-12-23
- **Status:** Draft for user review
- **Scope:** Automatic 2-axis musicality (`Percussiveness × Macro-Dynamic Swell`), true slow/beatless tempo handling, continuous `legato` motion physics, and 16 new `chill` + `lyrical` moves for the existing Stickman Dancer (`audiomode === 'dancer'`).

---

## 1. Context & Problem Statement

The Stickman Dancer audio visualizer currently feels tailored to upbeat, percussive street and club music (hip-hop, pop, funk, disco, breaking) and looks out of place on slow ballads, solo piano/guitar instrumentals, and orchestral tracks.

Three mechanisms in the current implementation cause this:

1. **Fast peak auto-normalization & `120 BPM` fallback**:
   - `services/audio/visualizer-engine.ts` normalizes raw spectrum samples against a fast-decaying `peak` (`PEAK_DECAY = 0.5`, ~1.4s half-life). Quiet solo piano or gentle orchestral string swells scale up to high normalized energy (`0.45–0.85`).
   - When sharp bass-drum transients are absent, `services/audio/dancer/dancer-state.ts` leaves `beatPeriodSec` at its `0.5s` (`120 BPM`) default, and `updateBeatPredictor` folds any inter-beat interval `> 0.857s` (`< 70 BPM`) in half (doubling BPM).
   - Combined, a loud orchestral crescendo or slow ballad chorus looks like high-energy `120+ BPM` music and routes into `medium` / `fast` street moves.
2. **Street-only move catalog, stiff bounce physics & beat-gated switching**:
   - All 50 moves in `services/audio/dancer/catalog.ts` belong to street/club choreography families (`groove`, `disco`, `travel`, `poplock`, `hiphop`, `toprock`, `floor`, `party`).
   - `pose-solver.ts` and `dancer-state.ts` drive every move with a double-time knee bounce (`cos(groovePhase * 2)`), crisp joint stiffness (`poseBlend` rate `26`), short `0.45s` transitions, and an automatic fast `360°` spin + double-fist-pump jump in `outro_finale`.
   - Move switches only count down on synced vocal lyric lines or sharp bass beats—so beatless instrumentals can stall on a single move indefinitely.
3. **Song profile slow-BPM folding**:
   - `services/audio/dancer/song-profile.ts` clamps `MIN_BPM = 60` and folds `< 84 BPM` histograms to `2x` whenever `avgEnergy >= 0.36`, caching slow ballads and orchestral pieces as `130–168 BPM`.

---

## 2. Goals & Non-Goals

### Goals
- Keep **one unified Stickman Dancer character** (preserving the existing hoodie & headphones look without adding extra `project.json` settings or separate visualizer modes) that adapts automatically in real time.
- Deliver a **dynamic slow/instrumental expression blend**:
  - **Chill headphone vibing** on quiet, intimate passages and slow lo-fi/ballad pockets (hand on headphones, hoodie-pocket sway, slow contemplative walk, gentle chest breathing).
  - **Expressive lyrical & orchestral motion** on sustained emotional swells and orchestral crescendos (subtle maestro air-conducting, sweeping arm arcs, skyward crescendo reaches, waltz glides, graceful slow turns).
- Handle **hybrid tracks** (e.g., piano/orchestral intro dropping into a heavy beat, or an upbeat track entering a drumless bridge) smoothly in real time.
- Preserve all Wallpaper Engine CEF runtime guarantees: **zero per-frame heap allocations**, FPS-limited updates, **zero-CPU idle sleep** when audio stops, and backward-compatible `we4kw.dancerProfiles.v1` `localStorage` records.

### Non-Goals
- No new user-facing properties in `project.json` and no separate visualizer dropdown entries.
- No external network calls, Web Audio microphone capture, or heavy FFT/ML dependencies.
- No visual or behavioral changes to non-dancer visualizer modes (`orb`, `bars`, `wave`, `particles`, etc.).

---

## 3. Architecture & Data Flow

```
audioData[128] (Wallpaper Engine)
        │
        ▼
visualizer-engine.ts
  ├─ levels[128] / monoLevels[64] / bassLevel  (existing fast-peak normalized)
  └─ rawRms                                    (new un-normalized scalar amplitude)
        │
        ▼
dancer-state.ts (2-Axis Musicality Analyzer)
  ├─ refPeak (~25s half-life) ──► swellEnergy (0..1 macro-dynamic swell, volume-independent)
  ├─ onsetFlux + bassCrest + beatConfidence ──► legato (0..1 sustained vs. percussive)
  └─ true slow beat predictor (44..180 BPM) + beatless breathing period (~0.92..1.12s)
        │
        ├──► catalog.ts: 5-tier SongPace ('chill' | 'lyrical' | 'slow' | 'medium' | 'fast')
        │      ├─ 'chill'   ──► moves-chill.ts (8 intimate headphone/sway/stroll moves)
        │      ├─ 'lyrical' ──► moves-lyrical.ts (8 conducting/crescendo/waltz/turn moves)
        │      ├─ 'slow'    ──► moves-chill.ts + smooth 'slow' groove/travel moves
        │      └─ 'medium' / 'fast' ──► existing 50-move street/club repertoire
        │
        ├──► pose-solver.ts: legato-scaled crossfades, joint follow-through, bounce suppression,
        │    slow graceful turns, calm intro & outro
        │
        ├──► dancer-renderer.ts: softened beat strobes + breathing swell stage spotlight
        │
        └──► song-profile.ts: 44..180 BPM histogram + optional 'p' (percussiveness) field
```

### 3.1 Un-normalized Signal Metric (`visualizer-types.ts`, `visualizer-engine.ts`)
- Add one primitive scalar field to `AudioVisualizerRuntime`:
  - `rawRms?: number` — root-mean-square of raw `audioData[0..127]` multiplied by `state.sensitivity` when `receiving` is `true` (`0` otherwise). Optional (`rawRms?: number`) on the interface so existing minimal test mocks remain type-valid while `visualizer-engine.ts` always populates it.
- Computed inline inside the existing `128`-bin loop in `visualizer-engine.ts` with zero array allocations and zero impact on other visualizer modes.

### 3.2 2-Axis Musicality Analyzer (`dancer-state.ts`)

1. **Volume-Independent Macro-Dynamic Swell (`swellEnergy`, `0..1`)**:
   - Track a slow-decaying reference ceiling `refPeak` (initialized to `0.03` on track change, minimum floor `0.03`):
     `refPeak = Math.max(rawRms, refPeak * Math.exp(-0.028 * elapsed), 0.03)` (~25s half-life while `receiving`).
   - Combine broadband spectral fullness `broadband = clamp(bassLevel * 0.24 + midEnergy * 0.50 + highEnergy * 0.26, 0, 1)` with macro-dynamic gain `macroGain = rawRms > 0 ? clamp(Math.sqrt(rawRms / refPeak), 0.35, 1.15) : 1` to obtain `instantSwell = clamp(broadband * macroGain, 0, 1)`, exponentially smoothed into `swellEnergy` (`rise = 4.5/s`, `fall = 1.8/s`).
   - Sparse solo instruments (piano, acoustic guitar) stay low (`0.10–0.30`) even on constant-volume tracks, full orchestral/vocal tuttis reach `0.50–0.95` even at low Windows volume, and quiet adagio bridges right after a loud climax immediately scale down via `macroGain`.
   - When cached replay lookahead is active (`legato >= 0.50 && lookahead.valid`), compute `predictedSwell = swellEnergy * 0.40 + lookahead.lookaheadEnergy * 0.40 + lookahead.currentEnergy * 0.20`; otherwise `predictedSwell = swellEnergy`.

2. **Percussiveness, Beat Confidence & Continuous `legato` (`0..1`)**:
   - Compute frame-to-frame positive onset slopes:
     - `posBassFlux = Math.max(0, bassLevel - prevBass)`
     - `posHighFlux = Math.max(0, highEnergy - prevHigh)`
     - `instantFluxRate = (posBassFlux * 0.7 + posHighFlux * 0.3) / Math.max(0.008, elapsed)`
   - Smooth `instantFluxRate` into `fluxAvg` (`rate = 2.4/s`) and map `transientRatio = clamp((fluxAvg - 0.35) / 1.35, 0, 1)`.
   - Tighten beat detection against slow cello/timpani swells: a beat trigger requires `receiving && beatCooldown <= 0 && bassLevel > 0.16` **plus** a sharp transient slope (`posBassFlux / Math.max(0.008, elapsed) > 1.8` or `bassRise > 0.11`) alongside `bassLevel - bassAvg > 0.085`.
   - Maintain `beatConfidence` (`0..1`):
     - Increases (`+0.24` when the inter-beat interval matches `beatPeriodSec` within `20%`, or `+0.10` on an unaligned crisp onset, clamped to `1`).
     - Decays continuously via `beatConfidence *= Math.exp(-0.32 * elapsed)` when crisp periodic beats are absent.
   - Compute `targetPercussiveness = clamp(beatConfidence * 0.68 + transientRatio * 0.32, 0, 1)` and `targetLegato = 1 - targetPercussiveness`.
   - Smooth `legato` toward `targetLegato` asymmetrically:
     - **Fast groove lock (`rate = 1.6/s`, ~0.7s)** when `targetLegato < legato` so beat drops snap into rhythm promptly.
     - **Gentle legato entry (`rate = 0.45/s`, ~2.2s)** when `targetLegato > legato` so brief 1-bar drum breaks don't drop out of street groove.

3. **True Slow Tempo (`44–180 BPM`) & Beatless Breathing Cadence**:
   - In `updateBeatPredictor`, widen single-beat acceptance before octave folding to `[0.333s, 1.36s]` (`44–180 BPM`).
   - Only fold slow intervals (`ibi > 0.88s`, `< 68 BPM`) in half when `legato < 0.35 && swellEnergy > 0.55` (energetic half-time hip-hop/trap), preserving true `45–90 BPM` ballads, adagios, and lo-fi beats.
   - Define `breathingPeriodSec = 1.12 - swellEnergy * 0.20` (`0.92s..1.12s`, ~54–65 BPM).
   - Advance `groovePhase` using:
     `effectivePeriodSec = beatPeriodSec * (1 - freeTimeBlend) + breathingPeriodSec * freeTimeBlend`
     where `freeTimeBlend = legato * (1 - beatConfidence)`. Beatless piano/orchestra breathes organically at ~54–65 BPM, while slow R&B with clear drums stays locked to its drum pocket.

### 3.3 5-Tier `SongPace` & Move Routing (`types.ts`, `catalog.ts`)
- Extend `PaceTier` and `SongPace` to `'chill' | 'lyrical' | 'slow' | 'medium' | 'fast'`.
- Extend `MoveCategory` with `'chill' | 'lyrical'`.
- Routing in `getSongPace(effectivePeriodSec, predictedEnergy, predictedSwell, legato, beatCount)`:
  1. **Legato / Non-percussive (`legato >= 0.55`)**:
     - `predictedSwell >= 0.44` → `'lyrical'`
     - `predictedSwell < 0.44` → `'chill'`
  2. **Slow Percussive (`legato < 0.55` and (`bpm < 94` or `predictedEnergy < 0.26`))**:
     - `'slow'`
  3. **Medium Percussive (`legato < 0.55`, `94 <= bpm < 126`, `predictedEnergy < 0.48`)**:
     - `'medium'`
  4. **Fast / High-Energy Percussive (`legato < 0.55`, `bpm >= 126` or `predictedEnergy >= 0.48`)**:
     - `'fast'`
- Allowed move tiers in `isMoveAllowedForPace(idx, pace, legato)`:
  - `pace === 'chill'`: `tier === 'chill'`
  - `pace === 'lyrical'`: `tier === 'lyrical'`
  - `pace === 'slow'`: `tier === 'chill'` or (`tier === 'slow'` and (`legato < 0.40` or `family === 'groove' || family === 'travel'`))
  - `pace === 'medium'`: `tier === 'medium' || tier === 'slow'` (existing 50 moves only)
  - `pace === 'fast'`: `tier === 'fast' || tier === 'medium'` (existing 50 moves only)

### 3.4 New Choreography Modules (`moves-chill.ts` & `moves-lyrical.ts`)

All coordinates follow `pose.ts` conventions (normalized to dancer height `H`, hands relative to neck joint `1`, feet relative to floor anchor).

#### `moves-chill.ts` — 8 Intimate & Slow-Pocket Moves (`family: 'chill'`, `tier: 'chill'`)
| `v` | Move Name | Travel / Spin | Pose & Motion Signature |
|-----|-----------|---------------|-------------------------|
| `0` | One-Hand Headphone Hold & Sway | `0` / `0` | Right hand holds right earcup (`x ≈ 0.11, y ≈ -0.11, z ≈ 0.04`), head tilted softly left/back, slow hip & torso sway. |
| `1` | Two-Hand Headphone Immersion | `0` / `0` | Both hands lightly cup earcups (`x ≈ ±0.11, y ≈ -0.11`), eyes-closed upward head pitch, deep slow chest breathing. |
| `2` | Hoodie-Pocket Lean & Nod | `0` / `0` | Both hands tucked into front hoodie kangaroo pocket (`x ≈ ±0.08, y ≈ 0.22, z ≈ 0.10`), relaxed side weight shift & gentle nod. |
| `3` | Soulful Figure-8 Sway | `0` / `0` | Grounded stance (`±0.12`), continuous figure-8 hip/shoulder counter-sway with relaxed low forearms. |
| `4` | Contemplative Stage Stroll | `0.026` / `0` | Unhurried slow walk across stage (`stageDir`), gentle stride foot lift (`0.025`), hands relaxed near pocket/hips, soft yaw into walk. |
| `5` | Heart-Feel Chest Touch | `0` / `0` | Left hand rests over chest/heart (`x ≈ -0.04, y ≈ 0.06, z ≈ 0.16`), right arm relaxed at side, expressive torso roll with melody. |
| `6` | Slow Lo-Fi Pocket Sway | `0` / `0` | Subtle half-time knee flex, mellow head-nod and relaxed wrist swing suited to slow `< 94 BPM` beats. |
| `7` | Gentle Breath & Sky Gaze | `0` / `0` | Slight backward arch (`torsoPitch ≈ -0.09`), head gazing slightly skyward, open palms at sides rising/falling on breath phase. |

#### `moves-lyrical.ts` — 8 Orchestral & Emotional-Swell Moves (`family: 'lyrical'`, `tier: 'lyrical'`)
| `v` | Move Name | Travel / Spin | Pose & Motion Signature |
|-----|-----------|---------------|-------------------------|
| `0` | Maestro Air-Conducting | `0` / `0` | Right hand traces fluid 4-beat figure-8 baton arcs (`x: 0.04..0.28, y: -0.18..0.08, z: 0.24`) while left hand shapes dynamics with `swellEnergy`. |
| `1` | Orchestral Crescendo Rise | `0` / `0` | Both arms sweep smoothly from low crossed front up to wide skyward V-reach (`y → -0.30`) scaled by `swellEnergy`, slight chest lift. |
| `2` | Cross-to-Open Horizon Arc | `0` / `0` | Arms fold gently across chest then unfurl wide to the horizon (`x ≈ ±0.32, z ≈ 0.16`) with expressive counter-yaw. |
| `3` | Lyrical Waltz Glide | `0.036` / `0` | Smooth 3-count waltz rise-and-fall stage glide with trailing ribbon-like arms counter-balancing travel direction. |
| `4` | Alternating Melody Reach | `0` / `0` | Left then right hand reaching forward and upward in `90°` phase-shifted sine arcs driven by `midEnergy` and `highEnergy`. |
| `5` | Graceful Slow Pirouette | `0` / `8` | Poised contemporary curved-arm frame paired with a slow `360°` turn (`~3.6 rad/s`). |
| `6` | Strings Ribbon Flow | `0` / `0` | Continuous legato infinity-wave flowing sequentially from hips → torso → shoulders → wrists. |
| `7` | Soaring Horizon Lean | `0` / `0` | Wide counter-balanced side lunge (`±0.15`) with one arm arcing overhead (`y ≈ -0.28`) and the opposite arm extending outward. |

### 3.5 Time-Phrase Switching, Crescendo Promotion & Beatless Turns (`dancer-state.ts`)
- **Time-phrase fallback (`timeUntilSwitchSec`)**:
  - Sampled uniformly from `7.5..11.5s` whenever `switchToNextDanceMove` runs.
  - During `currentSection === 'main'` while active (`receiving || energy >= 0.01`), if neither active vocal phrase sync (`usePhraseSync && !lyricInstrumentalGap`) nor confident percussive beats (`beatConfidence >= 0.35`) are driving cadence, decrement `timeUntilSwitchSec -= elapsed` and switch moves when `<= 0` (unless `dropArmed`).
- **Responsive mood cross-switching**:
  - Track `activeMovePace: SongPace` when a move is chosen. If `currentPace !== activeMovePace` and the new pace is incompatible with the active move (e.g., `chill → lyrical` on an orchestral swell after `moveHoldSec >= 2.4s`, or `chill/lyrical → medium/fast` on a percussive beat drop after `moveHoldSec >= 1.6s`), trigger `switchToNextDanceMove(currentPace)` immediately.
- **Beatless graceful turn trigger**:
  - If the active move is `lyrical` with `spinEvery > 0` (*Graceful Slow Pirouette*) and `beatConfidence < 0.35`, trigger a single `2π` slow turn once per hold when `moveHoldSec >= 3.0s && spinRemaining === 0 && !lyricalTurnUsed`.

### 3.6 Continuous `legato` Physics & Visual Softening (`dancer-state.ts`, `pose-solver.ts`, `dancer-renderer.ts`)
- **Normalized crossfade progress**:
  - Replace fixed `transitionElapsed / 0.45` with normalized `transitionProgress` (`0..1`), advancing by `elapsed / (0.45 + legato * 0.70)` (`0.45s` street → `1.15s` legato) so mid-transition changes in `legato` remain monotonic and smooth.
- **Fluid joint follow-through**:
  - `poseRate = currentSection === 'outro_bow' ? 8 : 26 - legato * 18.5` (`26` crisp street → `7.5` soft legato weight).
- **Bounce, Hop & Spin scaling**:
  - Scale `bounce` by `(1 - legato * 0.82)` and `hop` by `(1 - legato * 0.95)`.
  - Scale `spinStep` angular speed by `10.5 - legato * 6.9` (`10.5 rad/s` fast street spin → `3.6 rad/s` ~1.75s graceful turn).
  - For `chill` and `lyrical` traveling moves, drive `targetStageVel` with `(0.45 + swellEnergy * 0.65)` so gentle quiet walks glide steadily across the floor.
- **Context-Aware Intro & Outro (`pose-solver.ts`, `dancer-state.ts`)**:
  - When `legato >= 0.5`:
    - `intro_wave` & `intro_warmup`: calm right-hand headphone touch + slow breathing sway instead of rapid `6.5 rad/s` hand-waving.
    - `outro_finale`: skip the automatic `outroSpinTriggered` fast tornado spin and fist-pump `hopF`; perform a slow open-arm crescendo release that settles gracefully into `outro_bow`.
- **Breathing Stage & Visor Glow (`dancer-renderer.ts`)**:
  - Export `getLegato()` and `getSwellEnergy()` from `dancer-state.ts`.
  - Attenuate sharp beat-strobe flashes via `effectivePulse = beatPulse * (1 - legato * 0.75)` on the chest graphic, visor glint, and expanding floor ring, while adding a smooth breathing spotlight term proportional to `swellEnergy * legato` when `state.glow` is enabled.

### 3.7 Song Profile Persistence Upgrade (`song-profile.ts`)
- Lower `MIN_BPM` from `60` to `44` (`ibiHist` sized `180 - 44 + 1 = 137` entries, still pre-allocated once at module load).
- Track running `recPercSum` and `recPercTime` in `recordTrackEnergyFrame(trackPosSec, recordedEnergy, percussiveness, elapsedSec)` where `recordedEnergy = legato >= 0.5 ? swellEnergy : targetEnergy`.
- In `estimateHistogramBpm(avgEnergy, avgPercussiveness)`, only double `< 80 BPM` peaks when `avgPercussiveness >= 0.50 && avgEnergy >= 0.36`.
- Persist optional `p` (`avgPercussiveness`, `0..1`, rounded to 3 decimals) in `StoredProfileRecord` under existing `we4kw.dancerProfiles.v1` key:
  - `SongProfile.percussiveness: number | null` (`null` for pre-existing cached records without `p`).
  - On replay: if `percussiveness !== null`, initialize `legato = 1 - percussiveness` and `swellEnergy = avgEnergy` so frame 1 enters the right mood immediately. If `percussiveness === null` (legacy record), only lock BPM upfront if `bpm >= 92` and let live `legato` detection converge normally.
- Crescendo lookahead: when `legato >= 0.55` and `lookahead.valid && lookahead.lookaheadEnergy >= 0.46 && lookahead.dropDelta > 0.14`, pre-promote from `'chill'` to `'lyrical'` as the orchestral swell arrives (without firing a street spin/jump drop).

---

## 4. Error Handling, Edge Cases & Performance

- **Zero per-frame allocations**: All new analyzer values, timers, and `ibiHist` buffers are module-level primitive scalars or typed arrays.
- **Zero-CPU idle sleep**: When `receiving` becomes `false` and `energy < 0.004`, `updateDancer` still snaps `poseCurrent` to neutral, enters `idleActive`, and schedules `requestWakeup` timers identically to before; `legato` and `refPeak` do not prevent or delay loop stop.
- **Corrupt / legacy `localStorage` data**: Missing or out-of-range `p` or `b` values in `we4kw.dancerProfiles.v1` are clamped or treated as `null` / `0` without throwing or clearing user profiles.
- **Very short or stream-only audio (no media timeline)**: When `trackHasTimeline` is `false` (e.g., YouTube in browser without media session timeline, or desktop game/film score), live `swellEnergy`, `legato`, breathing phase, and `timeUntilSwitchSec` all operate purely from the 128-bin audio stream without requiring timeline metadata.

---

## 5. Verification & Testing Plan

1. **Automated Simulation & Unit Tests (`scripts/run-tests.js` via `esbuild` + `node:test`)**:
   - **Quiet Piano / Ambient**: Sustained low-amplitude mid/high bins without sharp bass spikes → converges to `legato > 0.65`, `pace === 'chill'`, effective period near `~1.05s`, and rotates through multiple `chill` moves via `timeUntilSwitchSec`.
   - **Orchestral Crescendo**: Smooth ramp to high bass + mid + high levels without periodic kick transients → `legato > 0.60`, `swellEnergy > 0.50`, promotes to `pace === 'lyrical'`, never selects street/hip-hop/breaking moves, and suppresses fast `outro_finale` spin/jump.
   - **Slow 72 BPM Lo-Fi / R&B**: Crisp bass pulses every `0.833s` (`72 BPM`) → locks `beatPeriodSec ≈ 0.83s` (no double-time folding to `144 BPM`) and selects `chill` / smooth `slow` groove moves.
   - **128 BPM Hip-Hop & Hybrid Intro→Drop**: Starts with 10s legato strings (`chill`/`lyrical`), then introduces `128 BPM` (`0.468s`) kick spikes → drops `legato < 0.45` within `~1.5s` and switches into `medium` / `fast` street choreography.
   - **Song Profile Compatibility & Idle Sleep**: Verifies `44–180 BPM` histogram preservation for slow ballads, `p` persistence & legacy record fallback, and `updateDancer` returning `false` once silent audio settles.
2. **Build & Type Verification**:
   - `npm run typecheck` (`tsc -p tsconfig.json && tsc -p tsconfig.scrapers.json`) passes with zero errors.
   - `npm run build` (`node build.js`) produces updated `dist/bundle.js` cleanly.
