import { getToken } from '../lib/auth';
import type { ResultRow, ResultsPayload, ScoreConfig } from '../lib/types';
import {
  getScoreConfig,
  getScoreRange,
  roundToStep,
  formatScore,
  mapRankToScore,
} from '../lib/scores';
import { dom } from './dom';
import { state } from './state';
import { showView } from './views';
import { saveState } from './storage';
import { renderPair } from './comparison';
import { canUpload } from './export';
import { countsLabel } from './progress';

function shouldPreserveScoreSlots(): boolean {
  return state.preserveRange && state.useScorePrior;
}

function buildScoreSlots(entries: { score: number }[], config: ScoreConfig): number[] {
  return entries
    .map((entry) => entry.score)
    .filter((score) => score > 0)
    .sort((a, b) => b - a)
    .map((score) => roundToStep(score, config.step));
}

function assignScoresByRank(
  entries: Array<{ index: number; rank: number; originalScore: number }>,
  scoreSlots: number[],
): Map<number, number> {
  const scoredEntries = entries
    .filter((entry) => entry.originalScore > 0)
    .sort((a, b) => a.rank - b.rank);
  const limit = Math.min(scoredEntries.length, scoreSlots.length);
  const map = new Map<number, number>();
  for (let i = 0; i < limit; i += 1) {
    map.set(scoredEntries[i].index, scoreSlots[i]);
  }
  return map;
}

export function buildResultsPayload(): ResultsPayload | null {
  if (!state.wasm) return null;
  const analysisReady = state.wasm.get_uncertainty_ready();
  const analysisMeta = analysisReady
    ? {
        samples: state.wasm.get_uncertainty_samples(),
        topK: state.wasm.get_uncertainty_top_k(),
        maxIter: state.analysisMaxIter,
        computedAt: state.analysisComputedAt ?? new Date().toISOString(),
      }
    : undefined;
  const entries = state.items
    .map((item, index) => ({
      index,
      title: item.title,
      originalScore: item.score,
      rank: state.wasm!.get_rank_for(index),
      mediaId: item.mediaId,
      coverImage: item.coverImage,
    }))
    .filter((entry) => entry.rank > 0)
    .sort((a, b) => a.rank - b.rank);

  const config = getScoreConfig(state.scoreFormat);
  const range = state.preserveRange ? getScoreRange(state.items) : null;
  const total = entries.length;
  const scoreSlots = shouldPreserveScoreSlots()
    ? buildScoreSlots(state.items, config)
    : [];
  const slotMap =
    scoreSlots.length > 1 ? assignScoresByRank(entries, scoreSlots) : null;

  const rows: ResultRow[] = entries.map((entry) => {
    const newScore =
      slotMap?.get(entry.index) ??
      mapRankToScore(entry.rank, total, config, range);
    const rankLow = analysisReady ? state.wasm!.get_rank_ci_low(entry.index) : -1;
    const rankHigh = analysisReady ? state.wasm!.get_rank_ci_high(entry.index) : -1;
    const rankMean = analysisReady ? state.wasm!.get_rank_mean(entry.index) : -1;
    const topKConfidence = analysisReady
      ? state.wasm!.get_topk_confidence(entry.index)
      : -1;
    return {
      index: entry.index,
      mediaId: entry.mediaId,
      title: entry.title,
      originalScore: entry.originalScore,
      rank: entry.rank,
      newScore,
      coverImage: entry.coverImage,
      rankLow: rankLow > 0 ? rankLow : undefined,
      rankHigh: rankHigh > 0 ? rankHigh : undefined,
      rankMean: rankMean >= 0 ? rankMean : undefined,
      topKConfidence: topKConfidence >= 0 ? topKConfidence : undefined,
    };
  });

  return {
    generatedAt: new Date().toISOString(),
    scoreFormat: state.scoreFormat,
    preserveRange: state.preserveRange,
    includeUnscored: state.includeUnscored,
    mediaType: state.mediaType,
    importMode: state.importMode,
    sliceCount: state.sliceCount,
    useScorePrior: state.useScorePrior,
    filters: state.currentFilters,
    analysis: analysisMeta,
    rows,
  };
}

/**
 * Send the user back to the comparison step with `row` paired against its
 * least-certain rank neighbour.
 */
function focusComparisonFor(row: ResultRow, rows: ResultRow[]) {
  if (!state.wasm) return;
  const rowByRank = new Map(rows.map((r) => [r.rank, r]));
  const prev = rowByRank.get(row.rank - 1);
  const next = rowByRank.get(row.rank + 1);
  let neighbor: ResultRow | undefined;
  if (prev && next) {
    neighbor =
      state.wasm.get_uncertainty_width_for(prev.index) >=
      state.wasm.get_uncertainty_width_for(next.index)
        ? prev
        : next;
  } else {
    neighbor = prev ?? next;
  }
  if (!neighbor) return;
  state.rankPhase = 'pairwise';
  saveState();
  state.focusPair = [row.index, neighbor.index];
  showView('compare');
  renderPair();
}

function availableRows(payload: ResultsPayload) {
  return getToken() ? payload.rows.filter(row => canUpload(row, payload)) : [];
}

export function selectRows(all: boolean) {
  const payload = state.lastResults;
  if (!payload || state.upload) return;
  const rows = all ? availableRows(payload) : [];
  state.selectedIndices = new Set(rows.filter(row => !state.uploadedIndices.has(row.index))
    .map(row => row.index));
  renderResultsTable(payload);
}

function updateSelectionStatus() {
  if (!dom.uploadButton) return;
  const count = state.selectedIndices.size;
  dom.uploadButton.textContent = count
    ? `Update ${count} ${count === 1 ? 'score' : 'scores'} on AniList`
    : 'Update scores on AniList';
  dom.uploadButton.disabled = count === 0 || !!state.upload;
}

function needsComparison(row: ResultRow) {
  return row.rankHigh != null && row.rankLow != null && !!state.wasm &&
    row.rankHigh - row.rankLow > state.wasm.get_uncertainty_width_target();
}

export function renderResultsTable(payload: ResultsPayload) {
  if (!dom.rankingsBody) return;
  dom.rankingsBody.replaceChildren();
  const eligible = new Set(availableRows(payload).map(row => row.index));
  const selecting = eligible.size > 0;
  dom.uploadControls?.classList.toggle('hidden', !selecting);
  dom.rankTable?.classList.toggle('has-selection', selecting);
  dom.rankTable?.classList.toggle('has-ranges', !!payload.analysis);
  dom.rangeInfo.forEach(el => el.classList.toggle('hidden', !payload.analysis));
  if (selecting && !state.selectionInitialized) {
    state.selectedIndices = eligible;
    state.selectionInitialized = true;
  }
  const config = getScoreConfig(payload.scoreFormat);
  // Every interval is drawn against ranks 1..n, not against its own row, so
  // the bars share one axis and overlaps are legible down the column.
  const total = payload.rows.length;

  // Sort rows if a column is selected. payload.rows arrives in rank order, and
  // Array.prototype.sort is stable, so equal keys keep rank as the tie-break.
  const sortKeys: Record<string, (row: ResultRow) => number | string> = {
    rank: (row) => row.rank,
    title: (row) => row.title.toLowerCase(),
    newScore: (row) => row.newScore,
    // The cell renders a bar proportional to interval WIDTH, so order by
    // width. Ordering by the lower bound just reproduces rank order and reads
    // as a broken sort.
    rankCI: (row) =>
      row.rankLow != null && row.rankHigh != null
        ? row.rankHigh - row.rankLow
        : -1,
  };
  const sortedRows = [...payload.rows];
  const sortKey = state.sortColumn ? sortKeys[state.sortColumn] : undefined;
  if (sortKey) {
    const direction = state.sortDirection === 'asc' ? 1 : -1;
    sortedRows.sort((a, b) => {
      const aVal = sortKey(a);
      const bVal = sortKey(b);
      if (aVal < bVal) return -direction;
      if (aVal > bVal) return direction;
      return 0;
    });
  }

  // Update sort indicators. The arrow glyph lives in the button's indicator
  // span; aria-sort belongs on the owning columnheader, which is what AT
  // announces.
  document.querySelectorAll('[data-sort-indicator]').forEach((el) => {
    el.textContent = '';
    el.closest('[role="columnheader"]')?.setAttribute('aria-sort', 'none');
  });
  if (state.sortColumn) {
    const indicator = document.querySelector(`[data-sort-indicator="${state.sortColumn}"]`);
    if (indicator) {
      indicator.textContent = state.sortDirection === 'asc' ? ' \u25B2' : ' \u25BC';
      indicator
        .closest('[role="columnheader"]')
        ?.setAttribute(
          'aria-sort',
          state.sortDirection === 'asc' ? 'ascending' : 'descending',
        );
    }
  }

  sortedRows.forEach((row) => {
    const rowEl = document.createElement('div');
    rowEl.className = 'rank-row';
    rowEl.setAttribute('role', 'row');
    rowEl.dataset.index = row.index.toString();
    const uncertain = needsComparison(row);
    if (selecting) {
      const selectCell = document.createElement('span');
      selectCell.setAttribute('role', 'cell');
      if (eligible.has(row.index)) {
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.setAttribute('aria-label', `Update ${row.title} on AniList`);
        checkbox.disabled = !!state.upload || state.uploadedIndices.has(row.index);
        checkbox.checked = state.selectedIndices.has(row.index);
        checkbox.addEventListener('change', () => {
          if (checkbox.checked) state.selectedIndices.add(row.index);
          else state.selectedIndices.delete(row.index);
          updateSelectionStatus();
        });
        selectCell.appendChild(checkbox);
      }
      rowEl.appendChild(selectCell);
    }

    const ordinalCell = document.createElement('span');
    ordinalCell.className = 'rank-ordinal';
    ordinalCell.setAttribute('role', 'cell');
    ordinalCell.textContent = row.rank.toString();

    const titleCell = document.createElement('span');
    titleCell.className = 'rank-title-cell';
    titleCell.setAttribute('role', 'cell');
    const titleText = document.createElement('span');
    titleText.className = 'rank-title';
    titleText.textContent = row.title;
    titleCell.appendChild(titleText);
    if (uncertain && state.rankMode !== 'group') {
      const compare = document.createElement('button');
      compare.type = 'button';
      compare.className = 'compare-title';
      compare.textContent = 'Compare';
      compare.setAttribute('aria-label', `Compare ${row.title} again`);
      compare.addEventListener('click', () => focusComparisonFor(row, payload.rows));
      titleCell.appendChild(compare);
    }

    const scoreCell = document.createElement('span');
    scoreCell.setAttribute('role', 'cell');
    scoreCell.className = 'rank-score';
    scoreCell.textContent = row.newScore > 0 ? formatScore(row.newScore, config) : '—';
    if (row.originalScore > 0 && Math.abs(row.newScore - row.originalScore) > 0.001) {
      const delta = row.newScore - row.originalScore;
      const deltaEl = document.createElement('span');
      deltaEl.className =
        'rank-delta ' +
        (delta > 0 ? 'is-up' : 'is-down');
      // U+2212, not a hyphen: at 12px a hyphen reads as a separator. The
      // colour carries the direction, so there is no arrow glyph either.
      const sign = delta > 0 ? '+' : '\u2212';
      deltaEl.textContent = `${sign}${formatScore(Math.abs(delta), config)}`;
      deltaEl.title = `Original score ${formatScore(row.originalScore, config)}`;
      scoreCell.append(' ', deltaEl);
    }

    rowEl.append(ordinalCell, titleCell);
    if (row.rankLow && row.rankHigh) {
      const axisCell = document.createElement('span');
      axisCell.className = 'rank-axis';
      const base = document.createElement('span');
      base.className = 'rank-axis-base';
      const span = row.rankHigh - row.rankLow + 1;
      const left = ((row.rankLow - 1) / total) * 100;
      const bar = document.createElement('span');
      bar.className = uncertain ? 'rank-axis-bar is-wide' : 'rank-axis-bar';
      bar.style.left = `${left}%`;
      bar.style.width = `${(span / total) * 100}%`;
      const label = document.createElement('span');
      label.className = 'rank-axis-label';
      label.textContent = `${row.rankLow}\u2013${row.rankHigh}`;
      const track = document.createElement('span');
      track.className = 'rank-track';
      track.append(base, bar);
      axisCell.append(track, label);
      axisCell.setAttribute('role', 'cell');
      rowEl.appendChild(axisCell);
    }
    rowEl.appendChild(scoreCell);
    dom.rankingsBody!.appendChild(rowEl);
  });
  updateSelectionStatus();
  if (dom.resultsHeadline) dom.resultsHeadline.textContent = `Ranking · ${countsLabel()}`;
}

function renderAnalysisSummary(payload: ResultsPayload) {
  const { analysis, rows } = payload;
  dom.uncertainCallout?.classList.add('hidden');
  if (!analysis || !state.wasm) return;
  const width = state.wasm.get_uncertainty_median_width();
  if (dom.statMedian) dom.statMedian.textContent = `${width} ${width === 1 ? 'rank' : 'ranks'}`;
  if (dom.statSamples) dom.statSamples.textContent = String(analysis.samples);
  const top = analysis.topK;
  dom.statTopK?.parentElement?.classList.toggle('hidden', top >= rows.length);
  if (top < rows.length && dom.statTopK && dom.statTopLabel) {
    dom.statTopLabel.textContent = `In the top ${top} in at least 80% of samples`;
    dom.statTopK.textContent = `${state.wasm.get_topk_stable_count(0.8)} of ${top}`;
  }
  const count = rows.filter(needsComparison).length;
  if (count > 0 && dom.uncertainBody) {
    dom.uncertainBody.textContent = `${count} ${count === 1 ? 'title has a wide range' : 'titles have wide ranges'}.`;
    dom.uncertainCallout?.classList.remove('hidden');
  }
}

// Forward declaration for tier list rendering
let renderTierListCallback: ((payload: ResultsPayload) => void) | null = null;

export function setRenderTierListCallback(fn: (payload: ResultsPayload) => void) {
  renderTierListCallback = fn;
}

export function showResults() {
  const payload = state.lastResults ?? buildResultsPayload();
  if (!payload) return;
  state.lastResults = payload;
  renderResultsTable(payload);
  renderAnalysisSummary(payload);
  if (renderTierListCallback) renderTierListCallback(payload);

  if (dom.runAnalysisButton) {
    dom.runAnalysisButton.disabled = !state.comparisons.length && !state.priorComparisons.length;
    dom.runAnalysisButton.textContent = payload.analysis ? 'Recalculate rank ranges' : 'Calculate rank ranges';
  }
  showView('results');
}
