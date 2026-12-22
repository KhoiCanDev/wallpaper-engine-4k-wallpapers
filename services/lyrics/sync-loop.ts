import { updateHeaderTimeDisplay } from './lyrics-layout';
import { shouldUseWordSyncAnimation, updateKaraokeWordProgress } from './lyrics-renderer';
import { getCurrentPlaybackPositionSec, mediaState } from './media-state';
import {
  LYRICS_LOOKAHEAD_SEC,
  LYRICS_SYNC_INTERVAL_MS,
  MEDIA_PLAYING,
  type SyncLoopContext
} from './types';

export interface SyncLoopController {
  updateLyricsSyncLoop: () => void;
  stopLyricsSyncLoop: () => void;
}

/** Create controller managing interval timers and FPS-throttled karaoke RAF loop. */
export function createSyncLoopController(getContext: () => SyncLoopContext): SyncLoopController {
  let lyricsSyncInterval: ReturnType<typeof setInterval> | null = null;
  let headerTimeInterval: ReturnType<typeof setInterval> | null = null;
  let karaokeRafId: number | null = null;
  let lastKaraokeFrameMs = 0;

  function updateHeaderTime(): void {
    updateHeaderTimeDisplay(
      mediaState.hasTimeline,
      getCurrentPlaybackPositionSec(),
      mediaState.durationSec
    );
  }

  function stopLyricsSyncLoop(): void {
    if (lyricsSyncInterval) {
      clearInterval(lyricsSyncInterval);
      lyricsSyncInterval = null;
    }
    if (headerTimeInterval) {
      clearInterval(headerTimeInterval);
      headerTimeInterval = null;
    }
    if (karaokeRafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(karaokeRafId);
      karaokeRafId = null;
    }
  }

  function onLyricsSyncTick(): void {
    getContext().refresh();
    updateHeaderTime();
  }

  function runKaraokeFrame(): void {
    const ctx = getContext();
    const shouldTick =
      ctx.lyricsModeActive &&
      !ctx.lyricsPaused &&
      mediaState.enabled &&
      mediaState.playbackState === MEDIA_PLAYING &&
      mediaState.hasTimeline &&
      shouldUseWordSyncAnimation(ctx.lyricsEffect, ctx.currentLyrics) &&
      Boolean(ctx.currentLyrics && ctx.currentLyrics.syncedLines.length > 0);

    if (!shouldTick) {
      karaokeRafId = null;
      return;
    }

    karaokeRafId = requestAnimationFrame(runKaraokeFrame);

    const nowMs = performance.now();
    const minIntervalMs = 1000 / Math.max(1, ctx.lyricsFps);
    if (nowMs - lastKaraokeFrameMs < minIntervalMs) return;
    lastKaraokeFrameMs = nowMs;

    ctx.refresh();
    updateHeaderTime();
    const syncPosSec = Math.max(0, getCurrentPlaybackPositionSec() + ctx.effectiveOffsetSec);
    updateKaraokeWordProgress(syncPosSec + LYRICS_LOOKAHEAD_SEC, ctx.lyricsEffect);
  }

  function updateLyricsSyncLoop(): void {
    const ctx = getContext();
    const canTick =
      ctx.lyricsModeActive &&
      !ctx.lyricsPaused &&
      mediaState.enabled &&
      mediaState.playbackState === MEDIA_PLAYING &&
      mediaState.hasTimeline;

    if (!canTick) {
      stopLyricsSyncLoop();
      return;
    }

    const hasSynced = Boolean(ctx.currentLyrics && ctx.currentLyrics.syncedLines.length > 0);
    if (!hasSynced) {
      if (lyricsSyncInterval) {
        clearInterval(lyricsSyncInterval);
        lyricsSyncInterval = null;
      }
      if (karaokeRafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(karaokeRafId);
        karaokeRafId = null;
      }
      if (!headerTimeInterval) {
        headerTimeInterval = setInterval(updateHeaderTime, 1000);
      }
      return;
    }

    if (headerTimeInterval) {
      clearInterval(headerTimeInterval);
      headerTimeInterval = null;
    }

    if (
      shouldUseWordSyncAnimation(ctx.lyricsEffect, ctx.currentLyrics) &&
      typeof requestAnimationFrame === 'function'
    ) {
      if (lyricsSyncInterval) {
        clearInterval(lyricsSyncInterval);
        lyricsSyncInterval = null;
      }
      if (karaokeRafId === null) {
        lastKaraokeFrameMs = 0;
        karaokeRafId = requestAnimationFrame(runKaraokeFrame);
      }
    } else {
      if (karaokeRafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(karaokeRafId);
        karaokeRafId = null;
      }
      if (!lyricsSyncInterval) {
        lyricsSyncInterval = setInterval(onLyricsSyncTick, LYRICS_SYNC_INTERVAL_MS);
      }
    }
  }

  return { updateLyricsSyncLoop, stopLyricsSyncLoop };
}
