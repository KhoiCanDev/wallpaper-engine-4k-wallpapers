import { getFormattedTime } from './clock-service';
import { clampAllElementPositions, clampElementPosition } from './drag-service';
import { updateLyricsBoxWidth } from './lyrics-service';

export const fontMapping: Readonly<Record<string, string>> = {
  sharetechmono: "'Share Tech Mono', monospace",
  firacode: "'Fira Code', monospace",
  jetbrainsmono: "'JetBrains Mono', monospace",
  robotomono: "'Roboto Mono', monospace",
  sourcecodepro: "'Source Code Pro', monospace",
  inconsolata: "'Inconsolata', monospace",
  ibmplexmono: "'IBM Plex Mono', monospace",
  courierprime: "'Courier Prime', monospace",
  vt323: "'VT323', monospace",
  spacemono: "'Space Mono', monospace",
  monospace: 'monospace'
};

let currentBgType = 'panel';
let currentPanelColor = 'rgba(10, 10, 10, 0.6)';
let lastClockText = '';
let clockInterval: ReturnType<typeof setInterval> | null = null;

export function setBgType(bgType: string): void {
  currentBgType = bgType;
}

export function setPanelColor(rgbaColor: string): void {
  currentPanelColor = rgbaColor;
}

export function applyFontSetting(
  elementId: string,
  fontKey: string,
  refreshLyrics = false
): void {
  const el = document.getElementById(elementId);
  const fontFamily = fontMapping[fontKey];
  if (el && fontFamily) {
    el.style.fontFamily = fontFamily;
    if (refreshLyrics) {
      updateLyricsBoxWidth();
    }
    clampElementPosition(elementId);
  }
}

export function applyStyleConfiguration(): void {
  const elements = [
    { id: 'clock', pad: '0.5rem 1rem' },
    { id: 'typing', pad: '1rem' },
    { id: 'countdown', pad: '0.5rem 1rem' }
  ];

  elements.forEach((item) => {
    const el = document.getElementById(item.id);
    if (!el) return;

    if (currentBgType === 'panel') {
      el.style.backgroundColor = currentPanelColor;
      el.style.textShadow = '2px 2px 4px rgba(0, 0, 0, 0.7), -1px -1px 3px rgba(0, 0, 0, 0.5)';
      el.style.padding = item.pad;
      el.style.borderRadius = '0.5rem';
    } else {
      el.style.backgroundColor = 'transparent';
      el.style.textShadow = `2px 2px 6px ${currentPanelColor}, -1px -1px 4px ${currentPanelColor}`;
      el.style.padding = '0';
      el.style.borderRadius = '0';
    }
  });

  clampAllElementPositions();
  updateLyricsBoxWidth();
}

export function parseColorRgb(value: string): [number, number, number] {
  const parts = value.split(' ').map((c) => Math.ceil(Number(c) * 255));
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

export function updateClockOnce(): void {
  const clockEl = document.getElementById('clock');
  if (!clockEl) return;
  const formattedTime = getFormattedTime();
  if (formattedTime !== lastClockText) {
    clockEl.innerText = formattedTime;
    lastClockText = formattedTime;
  }
}

export function startClockLoop(): void {
  stopClockLoop();
  updateClockOnce();
  clockInterval = setInterval(updateClockOnce, 1000);
}

export function stopClockLoop(): void {
  if (clockInterval !== null) {
    clearInterval(clockInterval);
    clockInterval = null;
  }
}
