import type { Entry, StartOptions } from '../lib/types';
import { estimateTotalComparisons, setStatus } from '../lib/utils';
import { withinYearRange, applyImportMode } from '../lib/filters';
import { dom } from './dom';
import { state } from './state';
import { readImportOptions } from './config';
import { loadState } from './storage';
import { updateAuthUi } from './mode';
import { estimateGroups } from './progress';

export function previewImport() {
  if (!state.pendingImport) return null;
  const options = readImportOptions(state.pendingImport);
  const filters = options.filters ?? {};
  const matching = options.list.filter(entry =>
    withinYearRange(entry.airedYear ?? entry.seasonYear, filters.aired) &&
    withinYearRange(entry.startedAtYear, filters.started) &&
    withinYearRange(entry.completedAtYear, filters.completed) &&
    withinYearRange(entry.updatedAtYear, filters.updated)
  );
  const included = options.includeUnscored ? matching : matching.filter(entry => entry.score > 0);
  options.list = applyImportMode(included, options.importMode ?? 'all', options.sliceCount ?? 20);
  return { options, excluded: matching.length - included.length };
}

function headline(count: number, mode: StartOptions['rankMode']) {
  if (count < 2) return 'Rank your list';
  if (mode === 'pairwise') return `${count} titles · ~${estimateTotalComparisons(count)} pairs`;
  const groups = estimateGroups(count);
  return `${count} titles · ~${groups} groups${mode === 'group-pairwise' ? ', then pairs' : ''}`;
}

function listRow(entry: Entry, index: number): HTMLElement {
  const row = document.createElement('div');
  row.className = 'list-row';

  const main = document.createElement('span');
  main.className = 'list-row-main';

  const ordinal = document.createElement('span');
  ordinal.className = 'list-index';
  ordinal.textContent = String(index + 1);

  const title = document.createElement('span');
  title.className = 'list-title';
  title.textContent = entry.title;

  main.append(ordinal, title);

  const seed = document.createElement('span');
  seed.className = 'list-seed';
  // An em dash, not `0`: an unscored title has no seed, and a zero would read
  // as the worst score on the scale rather than the absence of one.
  seed.textContent = entry.score > 0 ? String(entry.score) : '—';

  row.append(main, seed);
  return row;
}

export function updateSavedActions() {
  const active = state.items.length > 0 && state.listSource !== 'demo list';
  const saved = active ? state : loadState();
  dom.savedActions?.classList.toggle('hidden', !saved);
  if (saved && dom.resumeSaved) {
    const count = saved.comparisons.length;
    dom.resumeSaved.textContent =
      `Resume ${saved.items.length} titles · ${count} ${count === 1 ? 'answer' : 'answers'}`;
  }
}

export function updateListView() {
  const draft = previewImport();
  const entries = draft?.options.list ?? state.items;
  const count = entries.length;
  const active = !draft && state.items.length > 0;
  updateSavedActions();
  updateAuthUi();
  if (dom.listHeadline) {
    dom.listHeadline.textContent = active ? `${count} titles` : headline(count, draft?.options.rankMode);
  }
  dom.listIntro?.classList.toggle('hidden', Boolean(draft || active));
  dom.listPreview?.classList.toggle('hidden', count === 0);
  dom.listSettings?.classList.toggle('hidden', active);
  dom.listStart?.classList.toggle('hidden', !draft || count < 2);
  dom.includeExcluded?.classList.toggle('hidden', !draft?.excluded);
  dom.continueDemo?.classList.toggle('hidden', state.listSource !== 'demo list');
  dom.demoButton?.classList.toggle('hidden', state.listSource === 'demo list');
  if (dom.scratchGoal) dom.scratchGoal.disabled = !!dom.useScorePrior?.checked;
  if (dom.importCount) dom.importCount.disabled = dom.importMode?.value === 'all';
  if (draft) {
    if (dom.includeExcluded) {
      dom.includeExcluded.textContent = `Include ${draft.excluded} unscored ${draft.excluded === 1 ? 'title' : 'titles'}`;
    }
    setStatus(dom.listStatus, count < 2
      ? 'You need at least two titles. Adjust the filters or choose another list.' : '');
    if (dom.startButton) {
      dom.startButton.textContent = draft.options.rankMode === 'pairwise' ? 'Start comparing' : 'Start sorting';
    }
  }
  dom.listBody?.replaceChildren(...entries.map(listRow));
}
