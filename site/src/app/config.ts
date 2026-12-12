import type { MediaType, ScoreFormat } from '../lib/anilist';
import { resolveScoreFormat, getScoreConfig } from '../lib/scores';
import { getYearRange } from '../lib/filters';
import { clamp01, parsePositive } from '../lib/utils';
import type { PendingImport, RankMode, StartOptions } from '../lib/types';
import { dom } from './dom';

export function readMediaType(): MediaType {
  return dom.mediaType?.value === 'MANGA' ? 'MANGA' : 'ANIME';
}

export function readMethod(): RankMode {
  const radio = dom.methodRadios.find(input => input.checked);
  return (radio?.dataset.rankMode as RankMode) ?? 'pairwise';
}

export function updateScoreFormatLabel(format?: ScoreFormat) {
  const auto = dom.scoreFormat?.querySelector('option[value="AUTO"]');
  if (auto) auto.textContent = format ? `Auto (${getScoreConfig(format).label})` : 'Auto';
}

// Preview settings must never change a ranking already open in Compare.
export function readImportOptions(draft: PendingImport): StartOptions {
  const rankMode = readMethod();
  const useScorePrior = dom.useScorePrior?.checked ?? true;
  const anilist = draft.source === 'AniList';
  return {
    source: draft.source,
    list: draft.entries,
    mediaType: draft.mediaType,
    importMode: anilist ? dom.importMode?.value : 'all',
    sliceCount: anilist ? Number(dom.importCount?.value) || 20 : draft.entries.length,
    includeUnscored: dom.includeUnscored?.checked ?? false,
    useScorePrior,
    preserveRange: dom.preserveRange?.checked ?? true,
    scoreFormat: resolveScoreFormat(dom.scoreFormat?.value, draft.scoreFormat),
    explorationEpsilon: clamp01(Number(dom.exploration?.value ?? 0.1)),
    uncertaintyPrior: parsePositive(Number(dom.uncertaintyPrior?.value), 1),
    rankMode,
    rankGoal: useScorePrior ? 'rescore' : 'scratch',
    rankObjective: !useScorePrior && dom.scratchGoal?.value === 'top-k' ? 'top-k' : 'full',
    rankPhase: rankMode === 'pairwise' ? 'pairwise' : 'group',
    modeChosen: true,
    filters: anilist ? {
      aired: getYearRange(dom.airedFrom?.value, dom.airedTo?.value),
      started: getYearRange(dom.startedFrom?.value, dom.startedTo?.value),
      completed: getYearRange(dom.completedFrom?.value, dom.completedTo?.value),
      updated: getYearRange(dom.updatedFrom?.value, dom.updatedTo?.value),
    } : {},
  };
}
