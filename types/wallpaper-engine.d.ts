interface QuoteEntry {
  quote: string;
  author: string;
}

interface OnThisDayEntry {
  year: number;
  text: string;
}

declare const GOODREADS_QUOTES_POOL_GZ: string;
declare const ON_THIS_DAY_POOL_GZ: string;

interface WallpaperPropertyValue<T> {
  value: T;
}

interface WallpaperUserProperties {
  schemecolor?: WallpaperPropertyValue<string>;
  wallpapersource?: WallpaperPropertyValue<string>;
  rotationtime?: WallpaperPropertyValue<string>;
  maincontentmode?: WallpaperPropertyValue<string>;
  lyricseffect?: WallpaperPropertyValue<string>;
  lyricsoffset?: WallpaperPropertyValue<number>;
  audiomode?: WallpaperPropertyValue<string>;
  clockfont?: WallpaperPropertyValue<string>;
  bottomleftmode?: WallpaperPropertyValue<string>;
  weatherlocation?: WallpaperPropertyValue<string>;
  countdownfont?: WallpaperPropertyValue<string>;
  bgtype?: WallpaperPropertyValue<string>;
  panelcolor?: WallpaperPropertyValue<string>;
  quotefont?: WallpaperPropertyValue<string>;
  audiocolormode?: WallpaperPropertyValue<string>;
  audiocolor?: WallpaperPropertyValue<string>;
  audiosensitivity?: WallpaperPropertyValue<number>;
  audioopacity?: WallpaperPropertyValue<number>;
  audioheight?: WallpaperPropertyValue<number>;
  audiobottomoffsetmode?: WallpaperPropertyValue<string>;
  audiobottomoffset?: WallpaperPropertyValue<number>;
  audioglow?: WallpaperPropertyValue<boolean>;
  lockpositions?: WallpaperPropertyValue<boolean>;
  resetpositions?: WallpaperPropertyValue<boolean>;
}

interface WallpaperGeneralProperties {
  fps?: number;
}

interface WallpaperPropertyListener {
  applyUserProperties?(properties: WallpaperUserProperties): void;
  applyGeneralProperties?(properties: WallpaperGeneralProperties): void;
  setPaused?(isPaused: boolean): void;
}

interface WallpaperMediaIntegrationConstants {
  PLAYBACK_STOPPED: number;
  PLAYBACK_PLAYING: number;
  PLAYBACK_PAUSED: number;
}

interface WallpaperMediaStatusEvent {
  enabled?: boolean;
}

interface WallpaperMediaPropertiesEvent {
  title?: string;
  artist?: string;
  subTitle?: string;
  albumTitle?: string;
  albumArtist?: string;
  genres?: string;
  contentType?: string;
}

interface WallpaperMediaPlaybackEvent {
  state?: number;
}

interface WallpaperMediaTimelineEvent {
  position?: number;
  duration?: number;
}

interface WallpaperMediaThumbnailEvent {
  thumbnail?: string;
  primaryColor?: string;
  secondaryColor?: string;
  tertiaryColor?: string;
  textColor?: string;
  highContrastColor?: string;
}

interface AudioVisualizerConfig {
  mode?: string;
  colorMode?: string;
  schemeColor?: string;
  customColor?: string;
  sensitivity?: number;
  opacity?: number;
  heightPct?: number;
  bottomOffsetMode?: string;
  bottomOffsetPx?: number;
  glow?: boolean;
  fps?: number;
}

interface AudioVisualizerApi {
  updateConfig(partial: AudioVisualizerConfig): void;
  setPaused(paused: boolean): void;
  randomizeColor(): void;
  _pushTestAudio(audioArray: number[]): void;
}

interface Window {
  wallpaperPropertyListener?: WallpaperPropertyListener;
  wallpaperRegisterAudioListener?: (callback: (audioArray: number[]) => void) => void;
  wallpaperRegisterMediaStatusListener?: (callback: (event: WallpaperMediaStatusEvent) => void) => void;
  wallpaperRegisterMediaPropertiesListener?: (
    callback: (event: WallpaperMediaPropertiesEvent) => void
  ) => void;
  wallpaperRegisterMediaPlaybackListener?: (callback: (event: WallpaperMediaPlaybackEvent) => void) => void;
  wallpaperRegisterMediaTimelineListener?: (callback: (event: WallpaperMediaTimelineEvent) => void) => void;
  wallpaperRegisterMediaThumbnailListener?: (callback: (event: WallpaperMediaThumbnailEvent) => void) => void;
  wallpaperMediaIntegration?: WallpaperMediaIntegrationConstants;
  wallpaperGetUtilities?: () => { isScreensaver(): boolean };
  AudioVisualizer?: AudioVisualizerApi;
}
