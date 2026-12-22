import {
  DRAGGABLE_IDS, SavedPositionsMap, applySavedPositionToElement, clampAllElementPositions,
  clampNumber, clearPersistedPositions, loadSavedPositions, persistSavedPositions
} from './drag/position-store';

export { clampAllElementPositions, clampElementPosition } from './drag/position-store';

interface ActiveDragState {
  el: HTMLElement;
  id: string;
  startX: number;
  startY: number;
  originLeft: number;
  originTop: number;
  maxLeft: number;
  maxTop: number;
  dx: number;
  dy: number;
}

let isPositionLocked = false;
let activeDrag: ActiveDragState | null = null;
let savedPositions: SavedPositionsMap = {};
let dragInitialized = false;

function updateUnlockedClasses(): void {
  DRAGGABLE_IDS.forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.classList.toggle('draggable-unlocked', !isPositionLocked);
  });
}

export function finishActiveDrag(): void {
  if (!activeDrag) return;
  const { el, id, originLeft, originTop, dx, dy } = activeDrag;
  activeDrag = null;

  el.classList.remove('dragging');
  el.style.transform = '';

  const finalLeft = originLeft + dx;
  const finalTop = originTop + dy;
  el.style.left = `${finalLeft}px`;
  el.style.top = `${finalTop}px`;
  el.style.right = 'auto';
  el.style.bottom = 'auto';

  if (window.innerWidth > 0 && window.innerHeight > 0) {
    savedPositions[id] = {
      leftPct: (finalLeft / window.innerWidth) * 100,
      topPct: (finalTop / window.innerHeight) * 100
    };
    persistSavedPositions(savedPositions);
  }
}

function onDraggableMouseDown(event: MouseEvent): void {
  if (isPositionLocked || event.button !== 0) return;
  const target = event.target as Element | null;
  if (target && typeof target.closest === 'function' && target.closest('button')) return;
  const el = event.currentTarget as HTMLElement | null;
  if (!el) return;

  if (activeDrag) finishActiveDrag();
  event.preventDefault();

  const rect = el.getBoundingClientRect();
  el.style.left = `${rect.left}px`;
  el.style.top = `${rect.top}px`;
  el.style.right = 'auto';
  el.style.bottom = 'auto';
  el.style.transform = 'translate3d(0px, 0px, 0)';
  el.classList.add('dragging');

  activeDrag = {
    el, id: el.id, startX: event.clientX, startY: event.clientY,
    originLeft: rect.left, originTop: rect.top,
    maxLeft: Math.max(0, window.innerWidth - rect.width),
    maxTop: Math.max(0, window.innerHeight - rect.height),
    dx: 0, dy: 0
  };
}

function onWindowMouseMove(event: MouseEvent): void {
  if (!activeDrag) return;
  const clampedLeft = clampNumber(activeDrag.originLeft + (event.clientX - activeDrag.startX), 0, activeDrag.maxLeft);
  const clampedTop = clampNumber(activeDrag.originTop + (event.clientY - activeDrag.startY), 0, activeDrag.maxTop);
  activeDrag.dx = clampedLeft - activeDrag.originLeft;
  activeDrag.dy = clampedTop - activeDrag.originTop;
  activeDrag.el.style.transform = `translate3d(${activeDrag.dx}px, ${activeDrag.dy}px, 0)`;
}

function onWindowMouseUp(): void { finishActiveDrag(); }
function onDraggableDragStart(event: DragEvent): void { event.preventDefault(); }
function onWindowBlur(): void { finishActiveDrag(); }

function onWindowResize(): void {
  if (activeDrag) finishActiveDrag();
  clampAllElementPositions();
}

export function initDraggableElements(): void {
  savedPositions = loadSavedPositions();

  DRAGGABLE_IDS.forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    applySavedPositionToElement(el, savedPositions);
    if (!dragInitialized) {
      el.addEventListener('mousedown', onDraggableMouseDown);
      el.addEventListener('dragstart', onDraggableDragStart);
    }
  });

  updateUnlockedClasses();

  if (!dragInitialized) {
    dragInitialized = true;
    window.addEventListener('mousemove', onWindowMouseMove);
    window.addEventListener('mouseup', onWindowMouseUp);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('resize', onWindowResize);
  }
}

export function setPositionsLocked(locked: boolean): void {
  isPositionLocked = Boolean(locked);
  if (isPositionLocked) finishActiveDrag();
  updateUnlockedClasses();
}

export function resetElementPositions(): void {
  if (activeDrag) {
    activeDrag.el.classList.remove('dragging');
    activeDrag = null;
  }
  savedPositions = {};
  clearPersistedPositions();

  DRAGGABLE_IDS.forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.style.left = '';
    el.style.top = '';
    el.style.right = '';
    el.style.bottom = '';
    el.style.transform = '';
  });
}
