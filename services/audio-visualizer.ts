import { setDancerLyricsTracking } from './lyrics-service';
import { bottomBarModes } from './audio/modes-bars';
import { dancerModes } from './audio/modes-dancer';
import { glowModes } from './audio/modes-glow';
import { orbModes } from './audio/modes-orb';
import { particleModes } from './audio/modes-particles';
import { radialModes } from './audio/modes-radial';
import { bottomWaveModes } from './audio/modes-wave';
import { createVisualizerEngine } from './audio/visualizer-engine';
import { visualizerTheme } from './audio/visualizer-theme';
import type { AudioVisualizerModeRenderer } from './audio/visualizer-types';

const modes: Record<string, AudioVisualizerModeRenderer> = {
  ...bottomBarModes,
  ...bottomWaveModes,
  ...orbModes,
  ...radialModes,
  ...glowModes,
  ...particleModes,
  ...dancerModes
};

const engine = createVisualizerEngine(modes);
const { state } = engine;

export const AudioVisualizer: AudioVisualizerApi = {
  updateConfig(partial: AudioVisualizerConfig): void {
    if (!partial) return;
    if (typeof partial.mode === 'string') {
      if (state.mode !== partial.mode) {
        engine.cancelWakeup();
        modes[state.mode]?.reset?.();
      }
      state.mode = partial.mode;
      setDancerLyricsTracking(state.mode === 'dancer');
      const canvas = engine.getCanvas();
      if (canvas?.style) {
        canvas.style.display = state.mode === 'off' ? 'none' : 'block';
      }
      visualizerTheme.invalidateGradient();
    }
    if (typeof partial.colorMode === 'string') {
      if (partial.colorMode === 'random' && state.colorMode !== 'random') {
        visualizerTheme.initRandomColorImmediate();
        modes.particles?.randomizeColors?.();
      }
      state.colorMode = partial.colorMode;
      visualizerTheme.invalidateGradient();
    }
    if (typeof partial.schemeColor === 'string') {
      state.schemeColor = partial.schemeColor;
      visualizerTheme.invalidateGradient();
    }
    if (typeof partial.customColor === 'string') {
      state.customColor = partial.customColor;
      visualizerTheme.invalidateGradient();
    }
    if (typeof partial.sensitivity === 'number' && !isNaN(partial.sensitivity)) {
      state.sensitivity = partial.sensitivity;
    }
    if (typeof partial.opacity === 'number' && !isNaN(partial.opacity)) {
      state.opacity = Math.min(1, Math.max(0.05, partial.opacity));
    }
    if (typeof partial.heightPct === 'number' && !isNaN(partial.heightPct)) {
      state.heightPct = Math.min(50, Math.max(5, partial.heightPct));
      visualizerTheme.invalidateGradient();
    }
    if (typeof partial.bottomOffsetMode === 'string') {
      state.bottomOffsetMode = partial.bottomOffsetMode === 'manual' ? 'manual' : 'auto';
      visualizerTheme.invalidateGradient();
    }
    if (typeof partial.bottomOffsetPx === 'number' && !isNaN(partial.bottomOffsetPx)) {
      state.bottomOffsetPx = Math.max(0, partial.bottomOffsetPx);
      visualizerTheme.invalidateGradient();
    }
    if (typeof partial.glow === 'boolean') {
      state.glow = partial.glow;
    }
    if (typeof partial.fps === 'number' && partial.fps > 0) {
      state.fps = partial.fps;
    }

    engine.markChanged();
    if (state.mode === 'off') {
      engine.stopLoop();
      engine.clearCanvas();
    } else if (!state.paused) {
      engine.startLoop();
    }
  },

  setPaused(paused: boolean): void {
    state.paused = Boolean(paused);
    if (state.paused) {
      engine.stopLoop();
    } else if (state.mode !== 'off') {
      engine.markChanged();
      engine.startLoop();
    }
  },

  randomizeColor(): void {
    modes.particles?.randomizeColors?.();
    if (state.colorMode === 'random') {
      if (state.mode !== 'particles' && engine.isRunning()) {
        visualizerTheme.startRandomColorFade();
      } else {
        visualizerTheme.initRandomColorImmediate();
        visualizerTheme.invalidateGradient();
      }
      engine.markChanged();
      if (state.mode !== 'off' && !state.paused) {
        engine.startLoop();
      }
    } else {
      visualizerTheme.initRandomColorImmediate();
    }
  },

  // Exposed for local preview/testing outside Wallpaper Engine
  _pushTestAudio(audioArray: number[]): void {
    if (Array.isArray(audioArray) && audioArray.length >= 128) {
      engine.setAudioArray(audioArray);
    }
  }
};

if (typeof window !== 'undefined') {
  window.AudioVisualizer = AudioVisualizer;
}
