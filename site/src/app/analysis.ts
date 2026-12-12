import { setStatus } from '../lib/utils';
import { openModal } from './modal';
import { dom } from './dom';
import { state } from './state';
import { estimateGroups, decisionCounts } from './progress';
import { showResults } from './results';

function parseIntInput(
  value: string | null | undefined,
  fallback: number,
  min: number,
): number {
  if (!value) return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  const asInt = Math.floor(parsed);
  return asInt < min ? min : asInt;
}

export function runAnalysis() {
  if (!state.wasm) {
    setStatus(dom.analysisStatus, 'Start a ranking first.');
    return;
  }
  state.analysisSamples = parseIntInput(dom.analysisSamples?.value, state.analysisSamples, 50);
  state.analysisTopK = Math.min(state.items.length,
    parseIntInput(dom.analysisTopK?.value, state.analysisTopK, 1));
  if (dom.analysisTopK) dom.analysisTopK.value = String(state.analysisTopK);
  state.analysisMaxIter = parseIntInput(dom.analysisMaxIter?.value, state.analysisMaxIter, 5);
  if (dom.analysisStatus) {
    dom.analysisStatus.textContent = 'Calculating rank ranges…';
  }
  state.wasm.set_sampling_seed(Date.now());
  const ok = state.wasm.compute_uncertainty(
    state.analysisSamples,
    state.analysisMaxIter,
    state.analysisTopK,
  );
  if (!ok) {
    if (dom.analysisStatus) {
      dom.analysisStatus.textContent = 'Compare some titles before calculating rank ranges.';
    }
    return;
  }
  state.lastResults = null;
  state.analysisComputedAt = new Date().toISOString();
  if (dom.analysisStatus) {
    dom.analysisStatus.textContent = '';
  }
  showResults();
}

export function handleFinish() {
  if (!state.wasm) return;
  const { groups, pairs } = decisionCounts(state.comparisons, state.rankMode);
  const useGroups = state.rankMode !== 'pairwise';
  const completed = useGroups ? groups : pairs;
  const estimated = useGroups ? estimateGroups(state.items.length) : state.wasm.get_progress_estimated();
  const fraction = completed / Math.max(estimated, 1) +
    (useGroups ? pairs / Math.max(1, state.wasm.get_progress_estimated()) : 0);
  if (fraction < 0.3 && !state.earlyFinishWarned && dom.earlyFinishModal) {
    const unit = useGroups ? 'groups' : 'pairs';
    setStatus(dom.earlyFinishMessage,
      `You’ve ranked ${completed} of about ${estimated} ${unit}. More answers can change the order.`);
    openModal(dom.earlyFinishModal);
    return;
  }
  showResults();
}
