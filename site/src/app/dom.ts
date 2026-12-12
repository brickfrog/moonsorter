export type ViewKey = 'list' | 'compare' | 'sort' | 'results';

export type Views = Record<ViewKey, HTMLElement | null>;

function query<T extends HTMLElement = HTMLElement>(selector: string): T | null {
  return document.querySelector(selector) as T | null;
}

function queryAll<T extends HTMLElement = HTMLElement>(selector: string): T[] {
  return Array.from(document.querySelectorAll(selector)) as T[];
}

function byId<T extends HTMLElement = HTMLElement>(id: string): T | null {
  return document.getElementById(id) as T | null;
}

export const dom = {
  // Shell
  views: {
    list: query('[data-view="list"]'),
    compare: query('[data-view="compare"]'),
    sort: query('[data-view="sort"]'),
    results: query('[data-view="results"]'),
  } as Views,
  navButtons: queryAll<HTMLButtonElement>('[data-view-target]'),
  sessionLabel: query('[data-session-label]'),
  loading: query('[data-loading]'),

  // List view
  listStatus: query('[data-list-status]'),
  listHeadline: query('[data-list-headline]'),
  listBody: query('[data-list-body]'),
  listIntro: query('[data-list-intro]'),
  listPreview: query('[data-list-preview]'),
  listSettings: query('[data-list-settings]'),
  listStart: query('[data-list-start]'),
  savedActions: query('[data-saved-actions]'),
  resumeSaved: query('[data-action="resume"]'),
  continueDemo: query('[data-action="continue-demo"]'),
  includeExcluded: query('[data-action="include-excluded"]'),
  csvButton: query('[data-action="csv"]'),
  methodRadios: queryAll<HTMLInputElement>('[data-rank-mode]'),
  anilistOnly: queryAll('[data-anilist-only]'),
  authGated: queryAll('[data-requires]'),
  startButton: query<HTMLButtonElement>('[data-action="start"]'),
  demoButton: query('[data-action="demo"]'),
  sessionFile: query<HTMLInputElement>('[data-session-file]'),

  // Compare view
  arena: query('[data-arena]'),
  choiceButtons: queryAll('[data-choice]'),
  leftTitle: query('[data-choice-title="A"]'),
  rightTitle: query('[data-choice-title="B"]'),
  progressCount: query('[data-progress-count]'),
  progressTrack: query('[data-progress-track]'),
  progressFill: query<HTMLDivElement>('[data-progress-fill]'),
  compareStatus: query('[data-compare-status]'),
  undoButton: query<HTMLButtonElement>('[data-action="undo"]'),
  redoButton: query<HTMLButtonElement>('[data-action="redo"]'),

  // Sort view
  sortableList: query('[data-sortable-list]'),
  sortLive: query('[data-sort-group-live]'),
  groupCoverage: query('[data-group-coverage]'),
  switchToPairwise: query('[data-action="switch-to-pairwise"]'),

  // Results view
  resultsHeadline: query('[data-results-headline]'),
  rankingsBody: query('[data-rankings-body]'),
  uploadButton: query<HTMLButtonElement>('[data-action="upload"]'),
  uploadStatus: query('[data-upload-status]'),

  // Results sidebar — stability
  statMedian: query('[data-stat-median]'),
  statTopK: query('[data-stat-topk]'),
  statSamples: query('[data-stat-samples]'),
  rangeInfo: queryAll('[data-range-info]'),
  rankTable: query('[data-rank-table]'),
  uploadControls: query('[data-upload-controls]'),
  statTopLabel: query('[data-stat-top-label]'),
  analysisStatus: query('[data-analysis-status]'),
  runAnalysisButton: query<HTMLButtonElement>('[data-action="run-analysis"]'),

  // Results sidebar — undecided callout
  uncertainCallout: query('[data-uncertain-callout]'),
  uncertainBody: query('[data-uncertain-body]'),

  // Results sidebar — tiers
  tierBlock: query('[data-tier-block]'),
  tierLines: query('[data-tier-lines]'),
  tierExport: query('[data-tier-export]'),
  tierStatus: query('[data-tierlist-status]'),
  tierTemplate: byId<HTMLTemplateElement>('tier-row-template'),

  // Import form inputs
  mediaType: byId<HTMLSelectElement>('media-type'),
  importMode: byId<HTMLSelectElement>('import-mode'),
  importCount: byId<HTMLInputElement>('import-count'),
  csvFile: byId<HTMLInputElement>('csv-file'),
  includeUnscored: byId<HTMLInputElement>('include-unscored'),
  useScorePrior: byId<HTMLInputElement>('use-score-prior'),
  preserveRange: byId<HTMLInputElement>('preserve-range'),
  scoreFormat: byId<HTMLSelectElement>('score-format'),
  exploration: byId<HTMLInputElement>('exploration-epsilon'),
  uncertaintyPrior: byId<HTMLInputElement>('uncertainty-prior'),
  scratchGoal: byId<HTMLSelectElement>('scratch-goal'),

  // Date filters
  airedFrom: byId<HTMLInputElement>('filter-aired-from'),
  airedTo: byId<HTMLInputElement>('filter-aired-to'),
  startedFrom: byId<HTMLInputElement>('filter-started-from'),
  startedTo: byId<HTMLInputElement>('filter-started-to'),
  completedFrom: byId<HTMLInputElement>('filter-completed-from'),
  completedTo: byId<HTMLInputElement>('filter-completed-to'),
  updatedFrom: byId<HTMLInputElement>('filter-updated-from'),
  updatedTo: byId<HTMLInputElement>('filter-updated-to'),

  // Analysis inputs
  analysisSamples: byId<HTMLInputElement>('analysis-samples'),
  analysisTopK: byId<HTMLInputElement>('analysis-topk'),
  analysisMaxIter: byId<HTMLInputElement>('analysis-max-iter'),
  tierKValue: byId<HTMLInputElement>('tier-k-value'),

  // Modals
  earlyFinishModal: query('[data-early-finish-modal]'),
  earlyFinishMessage: query('[data-early-finish-message]'),
  clearTitle: byId('start-over-title'),
  startOverModal: query('[data-start-over-modal]'),
};
