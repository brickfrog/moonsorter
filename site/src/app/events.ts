import { login, logout, getToken } from '../lib/auth';
import { updateScores } from '../lib/anilist';
import { setStatus } from '../lib/utils';
import { dom } from './dom';
import { state } from './state';
import { showView, activeCompareView } from './views';
import { handleChoice, undoLast, redoLast, fitPosters } from './comparison';
import { showResults, renderResultsTable, selectRows } from './results';
import { renderTierList, downloadTierListImage } from './tier-list';
import { submitSort, startGroupSort } from './group';
import { enterActiveStep, updateAuthUi } from './mode';
import { handleImport, handleCsvImport, useDemo, cancelImport } from './import';
import { updateListView, previewImport } from './list';
import {
  resumeSession, clearSession, performClearSession, continueRanking, saveSessionFile,
} from './session';
import {
  buildUploadPayload, downloadSession, downloadResults, downloadCsv, loadSessionFile,
} from './export';
import { runAnalysis, handleFinish } from './analysis';
import { startRanking } from './ranking';
import { closeModal, isAnyModalOpen } from './modal';
import { saveState } from './storage';

function onAction(name: string, run: () => void) {
  document.querySelectorAll(`[data-action="${name}"]`).forEach(button => {
    button.addEventListener('click', run);
  });
}

async function uploadScores() {
  const token = getToken();
  const payload = state.lastResults;
  if (!token || !payload || state.upload) return;
  const updates = buildUploadPayload();
  if (!updates.length) return;
  const controller = new AbortController();
  state.upload = controller;
  renderResultsTable(payload);
  setStatus(dom.uploadStatus, `Updating 0 of ${updates.length}…`);
  // Record successes as they arrive so retries skip the completed portion.
  try {
    await updateScores(token, updates, {
      signal: controller.signal,
      onProgress(done, total) {
        if (controller.signal.aborted) return;
        const row = updates[done - 1];
        state.uploadedIndices.add(row.index);
        state.selectedIndices.delete(row.index);
        setStatus(dom.uploadStatus, `Updated ${done} of ${total} scores.`);
      },
    });
  } catch (error) {
    if (!controller.signal.aborted) {
      setStatus(dom.uploadStatus, error instanceof Error ? error.message : 'Could not update AniList.');
    }
  } finally {
    if (state.upload === controller) {
      state.upload = null;
      if (state.lastResults) renderResultsTable(state.lastResults);
    }
  }
}

function setupComparisonKeys() {
  dom.choiceButtons.forEach(button => {
    button.addEventListener('click', event => {
      // A pointer click leaves the panel focused as its title changes.
      // Return focus to the arena so Space means tie on the next pair.
      if (event.detail > 0) dom.views.compare?.focus({ preventScroll: true });
      handleChoice(button.dataset.choice === 'A' ? 1 : button.dataset.choice === 'B' ? 3 : 2);
    });
  });

  document.addEventListener('keydown', event => {
    if (dom.views.compare?.classList.contains('hidden') || isAnyModalOpen() ||
        event.altKey || event.metaKey || event.repeat) return;
    if (event.target instanceof HTMLElement &&
        event.target.closest('input, select, textarea, [contenteditable]')) return;
    const key = event.key.toLowerCase();
    if (event.ctrlKey) {
      if (key !== 'y' || !state.redoStack.length) return;
      redoLast();
    } else if (key === 'a' || key === 'arrowleft') handleChoice(1);
    else if (key === 'b' || key === 'arrowright') handleChoice(3);
    else if (key === 'u' && state.comparisons.length) undoLast();
    else if (key === 't') handleChoice(2);
    else if (key === ' ') {
      if (event.target instanceof HTMLElement && event.target.closest('button, a')) return;
      handleChoice(2);
    } else return;
    event.preventDefault();
  });
  window.addEventListener('resize', fitPosters);
  document.fonts.ready.then(fitPosters);
}

export function setupEvents() {
  setupComparisonKeys();
  dom.navButtons.forEach(button => {
    button.addEventListener('click', () => {
      switch (button.dataset.viewTarget) {
        case 'compare': showView(activeCompareView()); fitPosters(); break;
        case 'results': state.lastResults ? showResults() : handleFinish(); break;
        case 'list': updateListView(); showView('list'); break;
      }
    });
  });

  onAction('start', async () => {
    const draft = previewImport();
    if (!draft || draft.options.list.length < 2 || !dom.startButton) return;
    dom.startButton.disabled = true;
    try {
      await startRanking(draft.options);
    } catch {
      setStatus(dom.listStatus, 'Could not start the ranking. Reload the page and try again.');
    } finally {
      dom.startButton.disabled = false;
    }
  });
  onAction('connect', () => {
    try {
      login();
    } catch (error) {
      console.warn(error);
      setStatus(dom.listStatus, 'AniList is unavailable. You can still import a CSV.');
    }
  });
  onAction('logout', () => {
    logout();
    state.upload?.abort();
    updateAuthUi();
    setStatus(dom.listStatus, 'Disconnected from AniList.');
  });
  onAction('csv', () => dom.csvFile?.click());
  dom.csvFile?.addEventListener('change', handleCsvImport);
  onAction('demo', useDemo);
  onAction('import', handleImport);
  onAction('include-excluded', () => {
    if (dom.includeUnscored) dom.includeUnscored.checked = true;
    updateListView();
  });
  dom.views.list?.querySelectorAll('input:not([type=file]), select').forEach(input => {
    input.addEventListener('change', () => {
      if (input === dom.mediaType && state.pendingImport?.source === 'AniList') cancelImport();
      updateListView();
    });
  });
  onAction('resume', () => resumeSession());
  onAction('continue-demo', continueRanking);
  onAction('save-session', saveSessionFile);
  onAction('clear', () => clearSession(true));
  onAction('restart', () => clearSession());
  onAction('undo', undoLast);
  onAction('redo', redoLast);
  onAction('finish', handleFinish);
  onAction('cancel-finish', () => {
    if (dom.earlyFinishModal) closeModal(dom.earlyFinishModal);
  });
  onAction('confirm-finish', () => {
    if (dom.earlyFinishModal) closeModal(dom.earlyFinishModal);
    state.earlyFinishWarned = true;
    showResults();
  });
  onAction('cancel-start-over', () => {
    if (dom.startOverModal) closeModal(dom.startOverModal);
  });
  onAction('confirm-start-over', () => {
    if (dom.startOverModal) closeModal(dom.startOverModal);
    performClearSession();
  });

  onAction('upload', uploadScores);
  onAction('download-results', downloadResults);
  onAction('download-csv', downloadCsv);
  onAction('download-session', () => downloadSession());
  const sessionFile = dom.sessionFile;
  sessionFile?.addEventListener('change', async () => {
    const file = sessionFile.files?.[0];
    if (!file) return;
    sessionFile.value = '';
    const saved = loadSessionFile(await file.text().catch(() => ''));
    if (saved) await resumeSession(saved);
    else setStatus(dom.listStatus, 'Choose a valid session file.');
  });
  onAction('select-all', () => selectRows(true));
  onAction('select-none', () => selectRows(false));
  document.querySelectorAll<HTMLElement>('[data-sort]').forEach(header => {
    header.addEventListener('click', () => {
      const column = header.dataset.sort;
      if (!column || !state.lastResults) return;
      state.sortDirection = state.sortColumn === column && state.sortDirection === 'asc' ? 'desc' : 'asc';
      state.sortColumn = column;
      renderResultsTable(state.lastResults);
    });
  });

  onAction('run-analysis', runAnalysis);
  onAction('resume-comparisons', () => showView(activeCompareView()));
  onAction('download-tierlist', downloadTierListImage);
  dom.tierKValue?.addEventListener('change', () => {
    if (state.lastResults) renderTierList(state.lastResults);
  });
  onAction('submit-sort', submitSort);
  onAction('skip-sort', startGroupSort);
  onAction('switch-to-pairwise', () => {
    state.rankPhase = 'pairwise';
    saveState();
    enterActiveStep();
  });
}
