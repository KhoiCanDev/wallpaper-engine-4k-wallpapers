const STORAGE_KEY_POSITIONS = 'we4kw.elementPositions';
const DRAGGABLE_IDS = ['typing', 'clock', 'countdown'];

let isPositionLocked = false;
let activeDrag = null;
let savedPositions = {};
let dragInitialized = false;

function clampNumber(val, min, max) {
  return Math.min(Math.max(val, min), max);
}

function loadSavedPositions() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_POSITIONS);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed;
  } catch (err) {
    return {};
  }
}

function persistSavedPositions(positions) {
  try {
    localStorage.setItem(STORAGE_KEY_POSITIONS, JSON.stringify(positions));
  } catch (err) {
    // Ignore storage quota errors
  }
}

function clearPersistedPositions() {
  try {
    localStorage.removeItem(STORAGE_KEY_POSITIONS);
  } catch (err) {
    // Ignore storage errors
  }
}

function applySavedPositionToElement(el) {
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

function clampElementPosition(id) {
  const el = document.getElementById(id);
  if (!el || !savedPositions[id]) return;
  applySavedPositionToElement(el);
}

function clampAllElementPositions() {
  DRAGGABLE_IDS.forEach((id) => {
    clampElementPosition(id);
  });
}

function updateUnlockedClasses() {
  DRAGGABLE_IDS.forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (isPositionLocked) {
      el.classList.remove('draggable-unlocked');
    } else {
      el.classList.add('draggable-unlocked');
    }
  });
}

function finishActiveDrag() {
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

function onDraggableMouseDown(event) {
  if (isPositionLocked || event.button !== 0) return;
  if (
    event.target &&
    typeof event.target.closest === 'function' &&
    event.target.closest('button')
  ) {
    return;
  }
  const el = event.currentTarget;
  if (!el) return;

  if (activeDrag) {
    finishActiveDrag();
  }

  event.preventDefault();

  const rect = el.getBoundingClientRect();
  el.style.left = `${rect.left}px`;
  el.style.top = `${rect.top}px`;
  el.style.right = 'auto';
  el.style.bottom = 'auto';
  el.style.transform = 'translate3d(0px, 0px, 0)';
  el.classList.add('dragging');

  activeDrag = {
    el,
    id: el.id,
    startX: event.clientX,
    startY: event.clientY,
    originLeft: rect.left,
    originTop: rect.top,
    maxLeft: Math.max(0, window.innerWidth - rect.width),
    maxTop: Math.max(0, window.innerHeight - rect.height),
    dx: 0,
    dy: 0
  };
}

function onWindowMouseMove(event) {
  if (!activeDrag) return;

  const rawLeft = activeDrag.originLeft + (event.clientX - activeDrag.startX);
  const rawTop = activeDrag.originTop + (event.clientY - activeDrag.startY);
  const clampedLeft = clampNumber(rawLeft, 0, activeDrag.maxLeft);
  const clampedTop = clampNumber(rawTop, 0, activeDrag.maxTop);

  activeDrag.dx = clampedLeft - activeDrag.originLeft;
  activeDrag.dy = clampedTop - activeDrag.originTop;
  activeDrag.el.style.transform = `translate3d(${activeDrag.dx}px, ${activeDrag.dy}px, 0)`;
}

function onWindowMouseUp() {
  finishActiveDrag();
}

function onDraggableDragStart(event) {
  event.preventDefault();
}

function onWindowBlur() {
  finishActiveDrag();
}

function onWindowResize() {
  if (activeDrag) {
    finishActiveDrag();
  }
  clampAllElementPositions();
}

function initDraggableElements() {
  savedPositions = loadSavedPositions();

  DRAGGABLE_IDS.forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    applySavedPositionToElement(el);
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

function setPositionsLocked(locked) {
  isPositionLocked = Boolean(locked);
  if (isPositionLocked) {
    finishActiveDrag();
  }
  updateUnlockedClasses();
}

function resetElementPositions() {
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
