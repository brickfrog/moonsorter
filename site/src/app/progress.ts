import type { RankMode, RankingHistoryEntry } from '../lib/types';
import { dom } from './dom';
import { state, invalidateResults } from './state';
import { updateChrome, activeCompareView } from './views';
import { saveState } from './storage';

export function estimateGroups(total: number) {
  return total < 2 ? 0 : Math.ceil((2 * total) / Math.min(5, total));
}

export function decisionCounts(history: RankingHistoryEntry[], mode: RankMode) {
  // Old session files only tell us the size of each group.
  const groups = history.filter(entry =>
    entry.group ?? (entry.indices.length > 2 || mode === 'group')
  ).length;
  return { groups, pairs: history.length - groups };
}

export function countsLabel() {
  const { groups, pairs } = decisionCounts(state.comparisons, state.rankMode);
  const parts = [];
  if (groups || state.rankMode !== 'pairwise') parts.push(`${groups} ${groups === 1 ? 'group' : 'groups'}`);
  if (pairs || state.rankPhase === 'pairwise') parts.push(`${pairs} ${pairs === 1 ? 'pair' : 'pairs'}`);
  return parts.join(' · ');
}

export function updateGroupCoverage() {
  if (!dom.groupCoverage) return;
  const { groups } = decisionCounts(state.comparisons, state.rankMode);
  const touched = new Set(state.comparisons.flatMap(entry => entry.indices));
  dom.groupCoverage.textContent =
    `${touched.size} of ${state.items.length} titles ranked · ${groups} ${groups === 1 ? 'group' : 'groups'} sorted`;
}

export function recordChange() {
  invalidateResults();
  if (dom.analysisStatus) dom.analysisStatus.textContent = '';
  if (dom.uploadStatus) dom.uploadStatus.textContent = '';
  saveState();
  updateProgress();
  updateChrome(activeCompareView());
}

export function updateProgress() {
  if (dom.undoButton) dom.undoButton.disabled = !state.comparisons.length;
  if (dom.redoButton) dom.redoButton.disabled = !state.redoStack.length;
  if (!dom.progressCount || !dom.progressFill) return;
  const completed = state.wasm?.get_progress_completed() ?? 0;
  const estimated = state.wasm?.get_progress_estimated() ?? 0;
  const mixed = state.rankMode !== 'pairwise';
  // There is no fixed target for the optional pairs after group sorting.
  dom.progressTrack?.classList.toggle('hidden', mixed);
  const pct = estimated > 0 ? Math.min(100, Math.round((completed / estimated) * 100)) : 0;
  dom.progressFill.style.width = `${pct}%`;
  dom.progressTrack?.setAttribute('aria-valuenow', String(pct));
  dom.progressTrack?.setAttribute('aria-valuetext', `${completed} of about ${estimated} comparisons`);
  dom.progressCount.textContent = mixed ? countsLabel() : `${completed} of ~${estimated} answered`;
}
