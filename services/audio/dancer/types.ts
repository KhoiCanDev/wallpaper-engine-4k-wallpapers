export type MoveCategory =
  | 'groove'
  | 'disco'
  | 'travel'
  | 'poplock'
  | 'hiphop'
  | 'toprock'
  | 'floor'
  | 'party'
  | 'chill'
  | 'lyrical';

export type PaceTier = 'chill' | 'lyrical' | 'slow' | 'medium' | 'fast';

export type SongPace = PaceTier;

export type SongSection =
  | 'intro_wave'
  | 'intro_warmup'
  | 'main'
  | 'outro_finale'
  | 'outro_bow';

export interface MoveDef {
  readonly family: MoveCategory;
  readonly v: number;
  readonly tier: PaceTier;
  readonly travelSpeed: number;
  readonly spinEvery: number;
}

export interface DancerMotionParams {
  target: Float64Array;
  groovePhase: number;
  beatPulse: number;
  spinAngle: number;
  stageDir: number;
  activeEnergy: number;
  midEnergy: number;
  highEnergy: number;
  bounce: number;
  hop: number;
  armAmp: number;
}
