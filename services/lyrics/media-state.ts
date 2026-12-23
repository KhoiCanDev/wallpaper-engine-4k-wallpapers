import {
  MEDIA_PLAYING,
  MEDIA_STOPPED,
  type MediaEventHandlers,
  type MediaState,
  type MediaTimelineSnapshot
} from './types';

export const mediaState: MediaState = {
  enabled: true,
  title: '',
  artist: '',
  albumTitle: '',
  thumbnail: '',
  playbackState: MEDIA_STOPPED,
  basePositionSec: 0,
  durationSec: 0,
  baseTimestampMs: 0,
  hasTimeline: false
};

let activeTrackKey = '';
let eventHandlers: MediaEventHandlers = {};

const mediaTimelineSnapshot: MediaTimelineSnapshot = {
  playing: false,
  hasTimeline: false,
  positionSec: 0,
  durationSec: 0,
  trackKey: ''
};

export function getActiveTrackKey(): string {
  return activeTrackKey;
}

export function setActiveTrackKey(key: string): void {
  activeTrackKey = key;
}

export function setMediaEventHandlers(handlers: MediaEventHandlers): void {
  eventHandlers = handlers;
}

/** Extrapolate current playback position in seconds from the last timeline anchor. */
export function getCurrentPlaybackPositionSec(): number {
  if (mediaState.playbackState === MEDIA_PLAYING && mediaState.baseTimestampMs > 0) {
    const elapsed = Math.max(0, (performance.now() - mediaState.baseTimestampMs) / 1000);
    const pos = mediaState.basePositionSec + elapsed;
    return mediaState.durationSec > 0 ? Math.min(pos, mediaState.durationSec) : pos;
  }
  return mediaState.basePositionSec;
}

/** Return a reusable snapshot of the active media timeline state (zero allocation). */
export function getMediaTimelineSnapshot(): MediaTimelineSnapshot {
  mediaTimelineSnapshot.playing =
    mediaState.enabled && mediaState.playbackState === MEDIA_PLAYING;
  mediaTimelineSnapshot.hasTimeline = mediaState.hasTimeline;
  mediaTimelineSnapshot.positionSec = mediaState.hasTimeline
    ? getCurrentPlaybackPositionSec()
    : 0;
  mediaTimelineSnapshot.durationSec = mediaState.durationSec;
  mediaTimelineSnapshot.trackKey = activeTrackKey;
  return mediaTimelineSnapshot;
}

// Register Wallpaper Engine Media Integration listeners once at module top level.
if (typeof window !== 'undefined') {
  if (typeof window.wallpaperRegisterMediaStatusListener === 'function') {
    window.wallpaperRegisterMediaStatusListener((event) => {
      mediaState.enabled = Boolean(event && event.enabled);
      eventHandlers.onStatusChange?.(mediaState.enabled);
    });
  }

  if (typeof window.wallpaperRegisterMediaPropertiesListener === 'function') {
    window.wallpaperRegisterMediaPropertiesListener((event) => {
      const nextTitle = event && typeof event.title === 'string' ? event.title.trim() : '';
      const nextArtist = event && typeof event.artist === 'string' ? event.artist.trim() : '';
      const nextAlbum =
        event && typeof event.albumTitle === 'string' ? event.albumTitle.trim() : '';
      const nextKey = nextTitle
        ? `${nextArtist.toLowerCase()}::${nextTitle.toLowerCase()}`
        : '';

      mediaState.title = nextTitle;
      mediaState.artist = nextArtist;
      mediaState.albumTitle = nextAlbum;

      const changed = nextKey !== activeTrackKey;
      if (changed) {
        activeTrackKey = nextKey;
        mediaState.thumbnail = '';
        mediaState.basePositionSec = 0;
        mediaState.durationSec = 0;
        mediaState.hasTimeline = false;
      }
      eventHandlers.onTrackChange?.(changed);
    });
  }

  if (typeof window.wallpaperRegisterMediaPlaybackListener === 'function') {
    window.wallpaperRegisterMediaPlaybackListener((event) => {
      const nextState =
        event && typeof event.state === 'number' ? event.state : MEDIA_STOPPED;
      if (mediaState.playbackState === MEDIA_PLAYING && nextState !== MEDIA_PLAYING) {
        mediaState.basePositionSec = getCurrentPlaybackPositionSec();
      }
      mediaState.playbackState = nextState;
      if (nextState === MEDIA_PLAYING) {
        mediaState.baseTimestampMs = performance.now();
      } else if (nextState === MEDIA_STOPPED) {
        mediaState.thumbnail = '';
        mediaState.basePositionSec = 0;
        mediaState.hasTimeline = false;
      }
      eventHandlers.onPlaybackChange?.(nextState);
    });
  }

  if (typeof window.wallpaperRegisterMediaTimelineListener === 'function') {
    window.wallpaperRegisterMediaTimelineListener((event) => {
      if (!event) return;
      const pos = typeof event.position === 'number' ? Math.max(0, event.position) : 0;
      const dur = typeof event.duration === 'number' ? Math.max(0, event.duration) : 0;
      const nowMs = performance.now();

      if (mediaState.hasTimeline && mediaState.playbackState === MEDIA_PLAYING) {
        const predicted = getCurrentPlaybackPositionSec();
        const diff = pos - predicted;
        // Ignore small backward snaps from whole-second integer truncation or tiny forward jitter
        if ((diff < 0 && diff > -1.25) || (diff >= 0 && diff < 0.35)) {
          mediaState.durationSec = dur;
          eventHandlers.onTimelineMinorTick?.();
          return;
        }
      }

      mediaState.basePositionSec = pos;
      mediaState.durationSec = dur;
      mediaState.baseTimestampMs = nowMs;
      mediaState.hasTimeline = true;
      eventHandlers.onTimelineSeekOrStart?.();
    });
  }

  if (typeof window.wallpaperRegisterMediaThumbnailListener === 'function') {
    window.wallpaperRegisterMediaThumbnailListener((event) => {
      const raw = event && typeof event.thumbnail === 'string' ? event.thumbnail.trim() : '';
      const valid = raw.startsWith('data:image/') && !raw.endsWith(',');
      const nextThumbnail = valid ? raw : '';
      if (mediaState.thumbnail === nextThumbnail) return;
      mediaState.thumbnail = nextThumbnail;
      eventHandlers.onThumbnailChange?.();
    });
  }
}
