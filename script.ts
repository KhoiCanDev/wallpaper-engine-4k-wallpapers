import './services/lyrics-service';
import './services/audio-visualizer';

import { initDraggableElements } from './services/drag-service';
import { createWallpaperPropertyListener } from './services/property-handler';
import {
  generateText,
  getHasStartedInitialRender,
  initRandomizeButton,
  setHasStartedInitialRender
} from './services/quote-renderer';
import { startClockLoop } from './services/style-config';

let initialStartTimer: ReturnType<typeof setTimeout> | null = null;

function cancelInitialStartTimer(): void {
  if (initialStartTimer !== null) {
    clearTimeout(initialStartTimer);
    initialStartTimer = null;
  }
}

window.wallpaperPropertyListener = createWallpaperPropertyListener(cancelInitialStartTimer);

document.addEventListener('DOMContentLoaded', () => {
  initDraggableElements();
  startClockLoop();

  // Defer slightly so Wallpaper Engine's initial applyUserProperties arrives before first fetch
  initialStartTimer = setTimeout(() => {
    initialStartTimer = null;
    if (!getHasStartedInitialRender()) {
      setHasStartedInitialRender(true);
      void generateText();
    }
  }, 100);

  initRandomizeButton();
});
