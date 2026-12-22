export interface ElementPosition {
  leftPct: number;
  topPct: number;
}

export type SavedPositionsMap = Record<string, ElementPosition>;

const STORAGE_KEY_POSITIONS = 'we4kw.elementPositions';
export const DRAGGABLE_IDS = ['typing', 'clock', 'countdown'] as const;

let activePositions: SavedPositionsMap = {};

export function clampNumber(val: number, min: number, max: number): number {
  return Math.min(Math.max(val, min), max);
}

export function loadSavedPositions(): SavedPositionsMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_POSITIONS);
    if (!raw) {
      activePositions = {};
      return activePositions;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      activePositions = {};
      return activePositions;
    }
    const result: SavedPositionsMap = {};
    for (const [key, val] of Object.entries(parsed)) {
      if (val && typeof val === 'object' && 'leftPct' in val && 'topPct' in val) {
        const entry = val as { leftPct?: unknown; topPct?: unknown };
        if (typeof entry.leftPct === 'number' && typeof entry.topPct === 'number') {
          result[key] = { leftPct: entry.leftPct, topPct: entry.topPct };
        }
      }
    }
    activePositions = result;
    return activePositions;
  } catch {
    activePositions = {};
    return activePositions;
  }
}

export function persistSavedPositions(positions: SavedPositionsMap): void {
  activePositions = positions;
  try {
    localStorage.setItem(STORAGE_KEY_POSITIONS, JSON.stringify(positions));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearPersistedPositions(): void {
  activePositions = {};
  try {
    localStorage.removeItem(STORAGE_KEY_POSITIONS);
  } catch {
    // Ignore storage errors
  }
}

export function applySavedPositionToElement(
  el: HTMLElement | null,
  savedPositions: SavedPositionsMap
): void {
  if (!el) return;
  const pos = savedPositions[el.id];
  if (
    !pos ||
    typeof pos.leftPct !== 'number' ||
    typeof pos.topPct !== 'number' ||
    !Number.isFinite(pos.leftPct) ||
    !Number.isFinite(pos.topPct)
  ) {
    return;
  }

  el.style.right = 'auto';
  el.style.bottom = 'auto';

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  if (el.offsetWidth > 0 && el.offsetHeight > 0 && vw > 0 && vh > 0) {
    const maxLeft = Math.max(0, vw - el.offsetWidth);
    const maxTop = Math.max(0, vh - el.offsetHeight);
    const left = clampNumber((pos.leftPct / 100) * vw, 0, maxLeft);
    const top = clampNumber((pos.topPct / 100) * vh, 0, maxTop);
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
  } else {
    el.style.left = `${clampNumber(pos.leftPct, 0, 95)}%`;
    el.style.top = `${clampNumber(pos.topPct, 0, 95)}%`;
  }
}

export function clampElementPosition(id: string): void {
  const el = document.getElementById(id);
  if (!el || !activePositions[id]) return;
  applySavedPositionToElement(el, activePositions);
}

export function clampAllElementPositions(): void {
  DRAGGABLE_IDS.forEach((id) => {
    clampElementPosition(id);
  });
}
