import { dom, type ViewKey } from './dom';
import { state } from './state';

export function activeCompareView(): 'compare' | 'sort' {
  return state.rankPhase === 'pairwise' ? 'compare' : 'sort';
}

export function updateChrome(active: ViewKey) {
  const ready = !!state.wasm && state.items.length > 1 && !state.pendingImport;
  if (dom.sessionLabel) {
    dom.sessionLabel.textContent = active === 'list' || !ready ? ''
      : `· ${state.listSource}, ${state.items.length} titles`;
  }
  dom.navButtons.forEach(button => {
    const target = button.dataset.viewTarget;
    button.disabled = target !== 'list' && (!ready ||
      (target === 'results' && !state.lastResults && !state.comparisons.length));
    if (target === (active === 'sort' ? 'compare' : active)) {
      button.setAttribute('aria-current', 'page');
    } else {
      button.removeAttribute('aria-current');
    }
  });
}

export function showView(name: ViewKey) {
  dom.loading?.classList.add('hidden');
  const changed = dom.views[name]?.classList.contains('hidden');
  for (const [key, view] of Object.entries(dom.views)) {
    view?.classList.toggle('hidden', key !== name);
  }
  updateChrome(name);
  if (changed) {
    window.scrollTo(0, 0);
    dom.views[name]?.focus({ preventScroll: true });
  }
}
