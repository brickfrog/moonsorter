import { formatEntryMeta, setStatus } from '../lib/utils';
import { dom } from './dom';
import { state } from './state';
import { recordChange } from './progress';
import { applyHistoryEntry } from './wasm';

type Side = 'A' | 'B';

function paintSide(side: Side, item: typeof state.items[number] | undefined) {
  const title = document.querySelector(`[data-choice-title="${side}"]`);
  const meta = document.querySelector(`[data-choice-meta="${side}"]`);
  const cover = document.querySelector<HTMLImageElement>(
    `[data-choice-cover="${side}"]`,
  );

  if (title) title.textContent = item?.title ?? 'Unknown';
  if (meta) meta.textContent = item ? formatEntryMeta(item) : '';

  if (!cover) return;
  cover.onerror = () => {
    if (dom.arena) dom.arena.dataset.art = 'text';
  };
  if (item?.coverArt) cover.src = item.coverArt;
  else cover.removeAttribute('src');
}

export function fitPosters() {
  const arena = dom.arena;
  if (!arena || arena.dataset.art === 'text' || !arena.clientHeight) return;
  // Measure the free space after both titles have wrapped.
  arena.dataset.art = 'art';
  const posters = Array.from(arena.querySelectorAll<HTMLElement>('.panel-poster'));
  if (posters.some(poster => poster.clientHeight < 96)) arena.dataset.art = 'compact';
}

function paintPair(leftIndex: number, rightIndex: number) {
  const left = state.items[leftIndex];
  const right = state.items[rightIndex];
  if (dom.arena) dom.arena.dataset.art = left?.coverArt && right?.coverArt ? 'art' : 'text';
  paintSide('A', left);
  paintSide('B', right);
  fitPosters();
}

// Forward declaration - will be set by results module
let showResultsCallback: (() => void) | null = null;

export function setShowResultsCallback(fn: () => void) {
  showResultsCallback = fn;
}

export function renderPair() {
  if (!state.wasm || !dom.leftTitle || !dom.rightTitle) return;

  if (state.focusPair) {
    const [leftIndex, rightIndex] = state.focusPair;
    state.focusPair = null;
    if (
      leftIndex >= 0 &&
      rightIndex >= 0 &&
      leftIndex < state.items.length &&
      rightIndex < state.items.length &&
      leftIndex !== rightIndex
    ) {
      state.currentPair = [leftIndex, rightIndex];
      paintPair(leftIndex, rightIndex);
      return;
    }
  }
  const encoded = state.wasm.get_next_pair_encoded(
    state.explorationEpsilon,
    Math.random(),
  );
  if (encoded < 0) {
    if (showResultsCallback) showResultsCallback();
    return;
  }
  const leftIndex = Math.floor(encoded / state.items.length);
  const rightIndex = encoded % state.items.length;
  if (leftIndex < 0 || rightIndex < 0) {
    console.warn('[rank] invalid pair encoded', encoded);
    return;
  }
  state.currentPair = [leftIndex, rightIndex];
  paintPair(leftIndex, rightIndex);
}

export function handleChoice(result: number) {
  if (!state.wasm || !state.currentPair) return;
  setStatus(dom.compareStatus, '');
  const [left, right] = state.currentPair;

  // result: 1=A wins, 2=Tie, 3=B wins — the same encoding `add_comparison`
  // takes. Routing the tie through it keeps both orderings in the model while
  // still costing one comparison and one undo step.
  const ok = state.wasm.add_comparison(left, right, result);
  if (!ok) {
    setStatus(dom.compareStatus, 'Could not record this choice. Try again.');
    return;
  }
  state.redoStack = [];
  state.comparisons.push(
    result === 2
      ? { indices: [left, right], tie: true }
      : { indices: result === 3 ? [right, left] : [left, right] },
  );
  recordChange();
  renderPair();
}

export function undoLast() {
  if (!state.wasm) return;
  if (state.comparisons.length === 0) {
    setStatus(dom.compareStatus, 'There are no comparisons to undo.');
    return;
  }
  const ok = state.wasm.undo_last();
  if (!ok) {
    setStatus(dom.compareStatus, 'The undo operation failed. Try again.');
    return;
  }
  const undone = state.comparisons.pop();
  if (undone) {
    state.redoStack.push(undone);
  }
  recordChange();
  renderPair();
}

export function redoLast() {
  if (!state.wasm) return;
  if (state.redoStack.length === 0) {
    setStatus(dom.compareStatus, 'There are no comparisons to redo.');
    return;
  }
  const toRedo = state.redoStack.pop();
  if (!toRedo) return;

  const ok = applyHistoryEntry(state.wasm, toRedo);
  if (!ok) {
    setStatus(dom.compareStatus, 'The redo operation failed. Try again.');
    state.redoStack.push(toRedo); // put it back
    return;
  }
  state.comparisons.push(toRedo);
  recordChange();
  renderPair();
}
