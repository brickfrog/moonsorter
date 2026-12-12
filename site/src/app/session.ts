import { setStatus } from '../lib/utils';
import { dom } from './dom';
import { state, resetState } from './state';
import { loadState, clearStoredState, buildSavedState } from './storage';
import { showView, activeCompareView } from './views';
import { openModal } from './modal';
import { updateProgress } from './progress';
import { updateListView } from './list';
import { startRanking } from './ranking';
import { cancelImport } from './import';
import { sessionStartOptions, downloadSession } from './export';
import type { SavedState } from '../lib/types';

export function continueRanking() {
  cancelImport();
  updateListView();
  showView(activeCompareView());
}

function hasActiveSession() {
  return state.items.length > 0 && state.listSource !== 'demo list';
}

export function saveSessionFile() {
  const session = hasActiveSession() ? buildSavedState() : loadState();
  if (session) downloadSession(session);
}

export async function resumeSession(saved?: SavedState) {
  if (!saved && hasActiveSession()) return continueRanking();
  const session = saved ?? loadState();
  if (!session) {
    setStatus(dom.listStatus, 'No saved ranking found.');
    return;
  }
  try {
    await startRanking(sessionStartOptions(session));
  } catch {
    setStatus(dom.listStatus, 'Could not restore this ranking. Try another session file.');
  }
}

let clearSaved = false;

export function clearSession(saved = false) {
  clearSaved = saved;
  setStatus(dom.clearTitle, saved ? 'Clear the saved ranking?' : 'Clear this ranking?');
  if (dom.startOverModal) openModal(dom.startOverModal);
}

export function performClearSession() {
  if (clearSaved || state.listSource !== 'demo list') clearStoredState();
  if (!clearSaved || hasActiveSession()) {
    const draft = state.pendingImport;
    resetState();
    if (clearSaved) state.pendingImport = draft;
    updateProgress();
  }
  setStatus(dom.listStatus, '');
  updateListView();
  showView('list');
}
