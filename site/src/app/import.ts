import { setStatus } from '../lib/utils';
import { fetchMediaList } from '../lib/anilist';
import { getToken } from '../lib/auth';
import { parseCsvEntries } from '../lib/csv';
import { inferScoreFormat } from '../lib/scores';
import { demoItems } from '../lib/demo';
import type { PendingImport } from '../lib/types';
import { dom } from './dom';
import { state } from './state';
import { showView } from './views';
import { updateListView } from './list';
import { readMediaType, updateScoreFormatLabel } from './config';

let request = 0;

export function cancelImport() {
  request++;
  state.pendingImport = null;
  updateScoreFormatLabel();
  setStatus(dom.listStatus, '');
}

function stage(draft: PendingImport) {
  cancelImport();
  state.pendingImport = draft;
  updateScoreFormatLabel(draft.scoreFormat);
  updateListView();
  showView('list');
}

export function useDemo() {
  stage({ source: 'demo list', entries: demoItems, scoreFormat: 'POINT_10', mediaType: 'ANIME' });
}

export async function handleImport() {
  const token = getToken();
  if (!token) {
    setStatus(dom.listStatus, 'Connect to AniList first.');
    return;
  }
  cancelImport();
  updateListView();
  const id = request;
  const mediaType = readMediaType();
  setStatus(dom.listStatus, 'Importing from AniList…');
  try {
    const { entries, scoreFormat } = await fetchMediaList(token, mediaType);
    if (id !== request || token !== getToken() || mediaType !== readMediaType()) return;
    stage({ source: 'AniList', entries, mediaType, scoreFormat: scoreFormat ?? inferScoreFormat(entries) });
  } catch (error) {
    if (id === request) setStatus(dom.listStatus,
      error instanceof Error ? error.message : 'Could not import your list. Try again.');
  }
}

export async function handleCsvImport() {
  const input = dom.csvFile;
  const file = input?.files?.[0];
  if (!input || !file) return;
  input.value = '';
  cancelImport();
  updateListView();
  const id = request;
  try {
    const entries = parseCsvEntries(await file.text());
    if (id !== request) return;
    if (entries.length < 2) {
      setStatus(dom.listStatus, 'Choose a CSV with a title column and at least two titles.');
      return;
    }
    stage({ source: 'CSV', entries, mediaType: readMediaType(), scoreFormat: inferScoreFormat(entries) });
  } catch {
    if (id === request) setStatus(dom.listStatus, 'Could not read this CSV. Choose another file.');
  }
}
