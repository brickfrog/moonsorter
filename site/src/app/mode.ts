import { getToken } from '../lib/auth';
import { dom } from './dom';
import { state } from './state';
import { showView } from './views';
import { updatePairPolicy } from './wasm';
import { updateModeUI, startGroupSort } from './group';
import { renderPair } from './comparison';

export function updateAuthUi() {
  const connected = Boolean(getToken());
  dom.authGated.forEach(el => {
    el.classList.toggle('hidden', (el.dataset.requires === 'connected') !== connected);
  });
  dom.anilistOnly.forEach(el => {
    el.classList.toggle('hidden', !connected || state.pendingImport?.source === 'CSV' ||
      state.pendingImport?.source === 'demo list');
  });
}

export function enterActiveStep() {
  updatePairPolicy();
  if (state.rankPhase === 'pairwise') {
    updateModeUI();
    showView('compare');
    renderPair();
  } else {
    startGroupSort();
  }
}
