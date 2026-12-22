import {
  getActiveColorComponents,
  initRandomColorImmediate,
  pickVibrantRandomCss,
  pickVibrantRandomRgb,
  startRandomColorFade,
  updateRandomColorTransition
} from './theme-color';
import {
  getBottomOffsetPx,
  getOrbRadialGradient,
  getSymmetricGradient,
  getVerticalGradient,
  getVignetteGradients,
  invalidateGradient
} from './theme-gradients';
import type { AudioVisualizerTheme } from './visualizer-types';

initRandomColorImmediate();

export const visualizerTheme: AudioVisualizerTheme = {
  pickVibrantRandomRgb,
  pickVibrantRandomCss,
  initRandomColorImmediate,
  startRandomColorFade,
  updateRandomColorTransition,
  getActiveColorComponents,
  invalidateGradient,
  getBottomOffsetPx,
  getOrbRadialGradient,
  getVerticalGradient,
  getSymmetricGradient,
  getVignetteGradients
};
