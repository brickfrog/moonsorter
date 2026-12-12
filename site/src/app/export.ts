import { setStatus } from '../lib/utils';
import { escapeCsv } from '../lib/csv';
import type { ResultRow, ResultsPayload, SavedState, StartOptions } from '../lib/types';
import { dom } from './dom';
import { state } from './state';
import { buildSavedState, normalizeSavedState, isSavedState } from './storage';

export function canUpload(row: ResultRow, payload: ResultsPayload) {
  return row.mediaId != null && Number.isSafeInteger(row.mediaId) && row.mediaId > 0 &&
    (payload.includeUnscored || row.originalScore > 0);
}

// Only the snapshot used to render the table is eligible for upload. Every
// edit invalidates it, including undo, redo and switching to a different list.
export function buildUploadPayload() {
  const payload = state.lastResults;
  if (!payload) return [];
  return payload.rows
    .filter(row => canUpload(row, payload) && state.selectedIndices.has(row.index) &&
      !state.uploadedIndices.has(row.index))
    .map(row => ({ index: row.index, mediaId: row.mediaId!, score: row.newScore }));
}

export function downloadSession(payload = buildSavedState()) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'moonsorter.session';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function loadSessionFile(text: string): SavedState | null {
  try {
    const parsed: unknown = JSON.parse(text);
    if (!isSavedState(parsed) || parsed.items.length < 2) return null;
    return normalizeSavedState({ ...parsed, priorComparisons: parsed.priorComparisons ?? [] });
  } catch {
    return null;
  }
}

/**
 * Maps a restored session onto the ranker's start arguments. `SavedState` and
 * `StartOptions` are deliberately different shapes (`items` vs `list`), so the
 * translation lives in one place.
 */
export function sessionStartOptions(saved: SavedState): StartOptions {
  return {
    source: 'saved session',
    list: saved.items,
    comparisons: saved.comparisons,
    priorComparisons: saved.priorComparisons,
    scoreFormat: saved.scoreFormat,
    preserveRange: saved.preserveRange,
    includeUnscored: saved.includeUnscored,
    mediaType: saved.mediaType,
    useScorePrior: saved.useScorePrior,
    importMode: saved.importMode,
    sliceCount: saved.sliceCount,
    explorationEpsilon: saved.explorationEpsilon,
    uncertaintyPrior: saved.uncertaintyPrior,
    rankGoal: saved.rankGoal,
    rankMode: saved.rankMode,
    rankPhase: saved.rankPhase,
    rankObjective: saved.rankObjective,
    modeChosen: saved.modeChosen ?? true,
  };
}

export function downloadResults() {
  if (!state.lastResults) {
    setStatus(dom.listStatus, 'There are no results to export.');
    return;
  }
  const blob = new Blob([JSON.stringify(state.lastResults, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'moonsorter-results.json';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function downloadCsv() {
  if (!state.lastResults) {
    setStatus(dom.listStatus, 'There are no results to export.');
    return;
  }
  const lines = [
    [
      'rank',
      'title',
      'original_score',
      'new_score',
      'media_id',
      'rank_ci_low',
      'rank_ci_high',
      'rank_mean',
      'topk_confidence',
    ].join(','),
  ];
  state.lastResults.rows.forEach((row) => {
    lines.push(
      [
        row.rank.toString(),
        escapeCsv(row.title),
        row.originalScore.toString(),
        row.newScore.toString(),
        row.mediaId != null ? row.mediaId.toString() : '',
        row.rankLow?.toString() ?? '',
        row.rankHigh?.toString() ?? '',
        row.rankMean != null ? row.rankMean.toFixed(2) : '',
        row.topKConfidence != null
          ? row.topKConfidence.toFixed(4)
          : '',
      ].join(','),
    );
  });
  const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'moonsorter-results.csv';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
