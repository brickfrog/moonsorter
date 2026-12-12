import type { WasmExports } from '../lib/wasm';
import type {
  Entry,
  RankingHistoryEntry,
  RankGoal,
  RankMode,
  RankPhase,
  RankObjective,
  YearFilters,
  ResultsPayload,
} from '../lib/types';
import type { MediaType, ScoreFormat } from '../lib/anilist';
import type { PendingImport, StartOptions } from '../lib/types';

export const STATE_KEY = 'moonsorter-state';

export type AppState = {
  wasm: WasmExports | null;
  currentPair: [number, number] | null;
  focusPair: [number, number] | null;
  currentGroup: number[] | null;
  items: Entry[];
  comparisons: RankingHistoryEntry[];
  redoStack: RankingHistoryEntry[];
  priorComparisons: RankingHistoryEntry[];
  includeUnscored: boolean;
  preserveRange: boolean;
  scoreFormat: ScoreFormat;
  mediaType: MediaType;
  importMode: string;
  sortColumn: string | null;
  sortDirection: 'asc' | 'desc';
  sliceCount: number;
  useScorePrior: boolean;
  explorationEpsilon: number;
  uncertaintyPrior: number;
  currentFilters: YearFilters;
  lastResults: ResultsPayload | null;
  selectedIndices: Set<number>;
  /** Distinguishes "nothing selected yet" from "user deselected everything". */
  selectionInitialized: boolean;
  analysisSamples: number;
  analysisTopK: number;
  analysisMaxIter: number;
  analysisComputedAt: string | null;
  rankGoal: RankGoal;
  rankMode: RankMode;
  rankPhase: RankPhase;
  rankObjective: RankObjective;
  modeChosen: boolean;
  pendingImport: PendingImport | null;
  upload: AbortController | null;
  uploadedIndices: Set<number>;
  /** Human-readable provenance for the top-bar session label. */
  listSource: StartOptions['source'] | null;
  earlyFinishWarned: boolean;
};

function initialState(): AppState {
  return {
    wasm: null,
    currentPair: null,
    focusPair: null,
    currentGroup: null,
    items: [],
    comparisons: [],
    redoStack: [],
    priorComparisons: [],
    includeUnscored: false,
    preserveRange: true,
    scoreFormat: 'POINT_10',
    mediaType: 'ANIME',
    importMode: 'all',
    sortColumn: null,
    sortDirection: 'asc',
    sliceCount: 20,
    useScorePrior: true,
    explorationEpsilon: 0.1,
    uncertaintyPrior: 1.0,
    currentFilters: {},
    lastResults: null,
    selectedIndices: new Set(),
    selectionInitialized: false,
    analysisSamples: 200,
    analysisTopK: 10,
    analysisMaxIter: 40,
    analysisComputedAt: null,
    rankGoal: 'rescore',
    rankMode: 'pairwise',
    rankPhase: 'pairwise',
    rankObjective: 'full',
    modeChosen: false,
    pendingImport: null,
    upload: null,
    uploadedIndices: new Set(),
    listSource: null,
    earlyFinishWarned: false,
  };
}

export const state = initialState();

export function invalidateResults() {
  state.upload?.abort();
  state.upload = null;
  state.uploadedIndices.clear();
  state.lastResults = null;
  state.analysisComputedAt = null;
  if (state.sortColumn === 'rankCI') state.sortColumn = null;
}

export function resetState() {
  state.upload?.abort();
  Object.assign(state, initialState());
}
