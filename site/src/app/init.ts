import { consumeAuthResponse } from '../lib/auth';
import { setStatus } from '../lib/utils';
import { demoItems } from '../lib/demo';
import { dom } from './dom';
import { showView } from './views';
import { startRanking } from './ranking';
import { updateListView } from './list';

export async function initApp() {
  try {
    await consumeAuthResponse();
  } catch {
    setStatus(dom.listStatus, 'Could not connect to AniList. Try again or choose a CSV.');
  }
  const params = new URLSearchParams(window.location.search);
  if (params.get('demo') === '1') {
    try {
      await startRanking({
        source: 'demo list',
        list: demoItems,
        scoreFormat: 'POINT_10',
        preserveRange: true,
        includeUnscored: false,
        useScorePrior: false,
        rankGoal: 'scratch',
        rankMode: 'pairwise',
      });
      return;
    } catch {
      setStatus(dom.listStatus, 'The demo could not start. Reload the page and try again.');
    }
  }
  updateListView();
  showView('list');
  if (params.get('import') === 'csv') dom.csvButton?.focus();
}
