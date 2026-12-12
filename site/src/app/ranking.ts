import { setStatus, suggestAnalysisSamples, suggestAnalysisIterations, suggestTopK, clamp01, parsePositive } from '../lib/utils';
import { getScoreConfig } from '../lib/scores';
import type { Entry, RankingHistoryEntry, StartOptions, ScoreConfig } from '../lib/types';
import { dom } from './dom';
import { resetState, state } from './state';
import { saveState } from './storage';
import { cancelImport } from './import';
import { updateProgress } from './progress';
import { ensureWasm, applyPriorRanking, applyHistoryEntry, resolvePairPolicy } from './wasm';
import { updateListView } from './list';
import { enterActiveStep } from './mode';

function applyAnalysisDefaults(total: number) {
  const suggestedSamples = suggestAnalysisSamples(total);
  const suggestedTopKVal = suggestTopK(total, state.importMode, state.sliceCount);
  const suggestedIterations = suggestAnalysisIterations(total);
  state.analysisSamples = suggestedSamples;
  state.analysisTopK = suggestedTopKVal;
  state.analysisMaxIter = suggestedIterations;
  if (dom.analysisSamples) dom.analysisSamples.value = suggestedSamples.toString();
  if (dom.analysisTopK) {
    dom.analysisTopK.value = suggestedTopKVal.toString();
    dom.analysisTopK.max = String(total);
  }
  if (dom.analysisMaxIter) dom.analysisMaxIter.value = suggestedIterations.toString();
}

function buildScorePriors(
  list: Entry[],
  config: ScoreConfig,
): RankingHistoryEntry[] {
  const scored = list
    .map((entry, index) => ({ index, score: entry.score }))
    .filter((entry) => entry.score > 0);
  if (scored.length < 2) return [];

  const sorted = [...scored].sort((a, b) => b.score - a.score);
  const priors: RankingHistoryEntry[] = [];
  const maxPriors = Math.min(400, list.length * 4);
  for (let i = 0; i < sorted.length - 1; i += 1) {
    const current = sorted[i];
    const next = sorted[i + 1];
    const a = current.index;
    const b = next.index;

    const diff = current.score - next.score;
    if (diff === 0) continue;

    let weight = 1;
    const normalized = config.max > 0 ? diff / config.max : 0;
    if (normalized >= 0.15) weight += 1;
    if (normalized >= 0.3) weight += 1;

    for (let k = 0; k < weight; k += 1) {
      priors.push({ indices: [a, b] });
      if (priors.length >= maxPriors) return priors;
    }
  }
  return priors;
}

export async function startRanking(options: StartOptions) {
  const cleaned = options.list
    .map((entry) => ({
      title: typeof entry.title === 'string' ? entry.title.trim() : '',
      mediaId: entry.mediaId,
      score: Number.isFinite(entry.score) ? entry.score : 0,
      airedYear: entry.airedYear,
      seasonYear: entry.seasonYear,
      startedAtYear: entry.startedAtYear,
      completedAtYear: entry.completedAtYear,
      updatedAtYear: entry.updatedAtYear,
      coverImage: entry.coverImage,
      coverArt: entry.coverArt,
      format: entry.format,
      episodes: entry.episodes,
      chapters: entry.chapters,
    }))
    .filter((entry) => entry.title.length > 0);

  if (cleaned.length < 2) {
    setStatus(dom.listStatus, 'Moonsorter needs at least two valid titles to make a ranking.');
    return;
  }

  const draft = state.pendingImport;
  const wasmApi = await ensureWasm();
  if (state.pendingImport !== draft) return;
  if (!wasmApi.create_ranker(cleaned.length)) {
    throw new Error('Could not start this ranking. Try another list.');
  }
  cancelImport();
  resetState();
  state.wasm = wasmApi;
  state.listSource = options.source;
  state.currentFilters = options.filters ?? {};
  state.items = cleaned;
  state.comparisons = options.comparisons ? options.comparisons.slice() : [];
  state.priorComparisons = options.priorComparisons
    ? options.priorComparisons.slice()
    : [];
  state.scoreFormat = options.scoreFormat;
  state.preserveRange = options.preserveRange;
  state.includeUnscored = options.includeUnscored;
  state.mediaType = options.mediaType ?? state.mediaType;
  state.importMode = options.importMode ?? state.importMode;
  state.sliceCount = options.sliceCount ?? state.sliceCount;
  state.useScorePrior = options.useScorePrior ?? state.useScorePrior;
  state.explorationEpsilon = clamp01(
    options.explorationEpsilon ?? state.explorationEpsilon,
  );
  state.uncertaintyPrior = parsePositive(
    options.uncertaintyPrior ?? state.uncertaintyPrior,
    state.uncertaintyPrior,
  );
  state.rankGoal = options.rankGoal ?? state.rankGoal;
  state.rankMode = options.rankMode ?? state.rankMode;
  if (state.rankMode === 'pairwise') {
    state.rankPhase = 'pairwise';
  } else if (state.rankMode === 'group') {
    state.rankPhase = 'group';
  } else {
    state.rankPhase = options.rankPhase ?? 'group';
  }
  state.rankObjective = options.rankObjective ?? state.rankObjective;
  state.modeChosen = true;
  applyAnalysisDefaults(state.items.length);
  setStatus(dom.analysisStatus, '');
  setStatus(dom.uploadStatus, '');
  setStatus(dom.compareStatus, '');
  setStatus(dom.sortLive, '');
  setStatus(dom.tierStatus, '');

  const config = getScoreConfig(state.scoreFormat);
  if (state.useScorePrior && state.priorComparisons.length === 0) {
    state.priorComparisons = buildScorePriors(state.items, config);
  }

  wasmApi.set_uncertainty_prior(state.uncertaintyPrior);
  wasmApi.set_pair_policy(resolvePairPolicy());
  for (const entry of state.priorComparisons) applyPriorRanking(wasmApi, entry.indices);
  for (const entry of state.comparisons) applyHistoryEntry(wasmApi, entry);
  saveState();
  updateProgress();
  updateListView();
  enterActiveStep();
}
