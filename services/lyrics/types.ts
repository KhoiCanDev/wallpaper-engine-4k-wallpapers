export const STORAGE_KEY_LYRICS = 'we4kw.lyricsCache.v2';
export const LEGACY_STORAGE_KEY_LYRICS = 'we4kw.lyricsCache';
export const STORAGE_KEY_PANEL_OFFSET = 'we4kw.lyricsPanelOffset';
export const LYRICS_OFFSET_STEP_SEC = 0.2;
export const MAX_MEMORY_LYRICS_CACHE = 30;
export const MAX_STORAGE_LYRICS_CACHE = 10;
export const LYRICS_SYNC_INTERVAL_MS = 250;
export const LYRICS_LOOKAHEAD_SEC = 0.15;

const weMedia =
  typeof window !== 'undefined' ? window.wallpaperMediaIntegration : undefined;

export const MEDIA_STOPPED: number = weMedia?.PLAYBACK_STOPPED ?? 0;
export const MEDIA_PLAYING: number = weMedia?.PLAYBACK_PLAYING ?? 1;
export const MEDIA_PAUSED: number = weMedia?.PLAYBACK_PAUSED ?? 2;

export type LyricsEffect =
  | 'sweep'
  | 'pop'
  | 'glow'
  | 'fade'
  | 'typewriter'
  | 'line';

export const VALID_LYRICS_EFFECTS: ReadonlySet<LyricsEffect> = new Set<LyricsEffect>([
  'sweep',
  'pop',
  'glow',
  'fade',
  'typewriter',
  'line'
]);

export interface LyricWord {
  text: string;
  startSec: number;
  endSec: number;
}

export interface LyricLine {
  timeSec: number;
  endSec: number;
  text: string;
  words: LyricWord[];
}

export interface LyricsData {
  syncedLines: LyricLine[];
  plainLines: string[];
  instrumental: boolean;
  hasWordSync: boolean;
  notFound: boolean;
}

export interface RawLyricsPayload {
  lyricsfile?: string;
  syncedLyrics?: string;
  plainLyrics?: string;
  instrumental?: boolean;
  trackName?: string;
  name?: string;
  artistName?: string;
  duration?: number;
}

export interface MediaState {
  enabled: boolean;
  title: string;
  artist: string;
  albumTitle: string;
  thumbnail: string;
  playbackState: number;
  basePositionSec: number;
  durationSec: number;
  baseTimestampMs: number;
  hasTimeline: boolean;
}

export interface MediaTimelineSnapshot {
  playing: boolean;
  hasTimeline: boolean;
  positionSec: number;
  durationSec: number;
  trackKey: string;
}

export interface LyricsRuntimeConfig {
  lyricsModeActive: boolean;
  lyricsPaused: boolean;
  lyricsFps: number;
  lyricsEffect: LyricsEffect;
  lyricsOffsetSec: number;
  panelOffsetSec: number;
  isFetchingLyrics: boolean;
  currentLyrics: LyricsData | null;
}

export interface MediaEventHandlers {
  onStatusChange?: (enabled: boolean) => void;
  onTrackChange?: (changed: boolean) => void;
  onPlaybackChange?: (playbackState: number) => void;
  onThumbnailChange?: () => void;
  onTimelineMinorTick?: () => void;
  onTimelineSeekOrStart?: () => void;
}

export interface HeaderCreateOptions {
  headerText: string;
  thumbnail: string;
  effectiveOffsetSec: number;
  hasTimeline: boolean;
  positionSec: number;
  durationSec: number;
  onNudgeOffset: (deltaSec: number) => void;
  onResetOffset: () => void;
}

export interface LyricsBoxWidthOptions {
  active: boolean;
  enabled: boolean;
  playbackState: number;
  artist: string;
  title: string;
  thumbnail: string;
  effectiveOffsetSec: number;
  hasTimeline: boolean;
  positionSec: number;
  durationSec: number;
  currentLyrics: LyricsData | null;
}

export interface LyricsRenderContext {
  lyricsModeActive: boolean;
  lyricsEffect: LyricsEffect;
  effectiveOffsetSec: number;
  activeTrackKey: string;
  isFetchingLyrics: boolean;
  currentLyrics: LyricsData | null;
  mediaState: MediaState;
  positionSec: number;
  onNudgeOffset: (deltaSec: number) => void;
  onResetOffset: () => void;
}

export interface WordNodeRef {
  el: HTMLElement;
  startSec: number;
  endSec: number;
  lastPct: number;
}

export interface SyncLoopContext {
  lyricsModeActive: boolean;
  lyricsPaused: boolean;
  lyricsFps: number;
  lyricsEffect: LyricsEffect;
  effectiveOffsetSec: number;
  currentLyrics: LyricsData | null;
  refresh: () => void;
}
