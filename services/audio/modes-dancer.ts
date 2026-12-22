import type { AudioVisualizerModeRenderer } from './visualizer-types';
import { drawDancer } from './dancer/dancer-renderer';
import { resetDancer, updateDancer } from './dancer/dancer-state';

export const dancerModes: Record<'dancer', AudioVisualizerModeRenderer> = {
  dancer: {
    update: updateDancer,
    draw: drawDancer,
    reset: resetDancer
  }
};
