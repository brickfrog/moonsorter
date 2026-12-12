// Run against the actual Astro build and committed ranker, with no server
// or outbound requests. The same tests cover the GitHub Pages base path.
import assert from 'node:assert/strict';
import { test, before, after } from 'node:test';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const html = await readFile('dist/index.html', 'utf8');
const base = 'https://moonsorter.test' + html.match(/data-base-url="([^"]+)"/)[1];
let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

async function open(t, { connected = false, width = 1280 } = {}) {
  const page = await browser.newPage({ viewport: { width, height: 800 } });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  await page.route('**/*', async route => {
    const url = route.request().url();
    if (!url.startsWith(base)) return route.abort();
    const file = url.slice(base.length).split('?')[0] || 'index.html';
    if (file === 'missing.png') return route.fulfill({ status: 404 });
    return route.fulfill({ path: 'dist/' + file });
  });
  await page.goto(base + (connected ? '#access_token=test-only' : ''));
  const get = selector => page.locator(selector);
  const action = name => get(`[data-action="${name}"]:visible`);
  const click = name => action(name).click();
  const nav = target => get(`[data-view-target="${target}"]`).click();
  const csv = async text => {
    const chooser = page.waitForEvent('filechooser');
    await click('csv');
    await (await chooser).setFiles({ name: 'list.csv', mimeType: 'text/csv', buffer: Buffer.from(text) });
  };
  const finish = async (viaNav = false) => {
    if (viaNav) await nav('results');
    else await click('finish');
    if (await action('confirm-finish').isVisible()) await click('confirm-finish');
    await get('[data-results-headline]').waitFor();
  };
  const download = async name => {
    const event = page.waitForEvent('download');
    await click(name);
    return readFile(await (await event).path(), 'utf8');
  };
  await get('[data-view="list"]').waitFor();
  return { page, get, action, click, nav, csv, finish, download };
}

test('the displayed list, both exports and a retried upload agree after changing lists', async t => {
  const { page, get, action, click, nav, csv, finish, download } = await open(t, { connected: true });
  const requests = [];
  await page.route('https://graphql.anilist.co/**', route => {
    const { query, variables } = route.request().postDataJSON();
    assert.match(query, /SaveMediaListEntry/);
    requests.push(variables);
    return route.fulfill(requests.length === 2 ? { status: 500 } : { json: { data: {} } });
  });
  await csv('title,score,media_id\nNorth,10,101\nSouth,9,102\nEast,8,103\nWest,7,104');
  await click('start');
  await get('[data-choice=A]').click();
  await finish();
  await click('select-none');
  await click('run-analysis');
  await nav('compare');
  await click('undo');
  await nav('list');
  await csv('title,score,media_id\nWinter,10,201\nSpring,8,202\nSummer,7,203');
  await get('.list-title').filter({ hasText: 'Winter' }).waitFor();
  assert.equal(await get('.list-title').count(), 3);
  assert.equal(await get('[data-view-target=results]').isDisabled(), true);
  await click('start');
  assert.equal(await action('redo').isDisabled(), true);
  await get('[data-choice=B]').click();
  await finish(true);
  assert.equal(await get('.rank-axis').count(), 0);
  assert.equal(await get('[data-rankings-body] input:checked').count(), 3);
  const { rows } = JSON.parse(await download('download-results'));
  assert.deepEqual(rows.map(row => row.title), await get('.rank-title').allTextContents());
  assert.deepEqual(rows.map(row => row.mediaId).sort(), [201, 202, 203]);
  const csvRows = (await download('download-csv')).trim().split('\n').slice(1);
  assert.deepEqual(csvRows.map(line => line.split(',')[1]), rows.map(row => row.title));
  await page.getByRole('checkbox', { name: 'Update Winter on AniList' }).uncheck();
  await get('[data-sort=title]').click();
  assert.equal(await action('upload').innerText(), 'Update 2 scores on AniList');
  await click('upload');
  await get('[data-upload-status]').filter({ hasText: 'failed after 1' }).waitFor();
  assert.equal(await action('upload').innerText(), 'Update 1 score on AniList');
  await click('upload');
  await get('[data-upload-status]').filter({ hasText: 'Updated 1 of 1' }).waitFor();
  const expected = rows.filter(row => row.title !== 'Winter')
    .map(row => ({ mediaId: row.mediaId, score: row.newScore }));
  assert.deepEqual(requests, [...expected, expected[1]]);
  assert.equal(await action('upload').isDisabled(), true);
  await nav('compare');
  await get('[data-choice=A]').click();
  await finish(true);
  assert.match(await get('[data-results-headline]').innerText(), /2 pairs/);
  assert.equal(await get('[data-upload-status]').innerText(), '');
});

test('demo and clear actions protect the saved session, including after a reload', async t => {
  const { page, get, action, click, csv, finish, download } = await open(t);
  assert.equal(await action('resume').count(), 0);
  assert.equal(await action('clear').count(), 0);
  await csv('title,score\nA,0\nB,0\nC,0');
  await action('include-excluded').waitFor();
  assert.equal(await action('start').count(), 0);
  await click('include-excluded');
  await get('#preserve-range').uncheck();
  await click('start');
  assert.equal(await action('undo').isDisabled(), true);
  await get('[data-choice=A]').click();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('t');
  await finish();
  const saved = JSON.parse(await download('download-session'));
  assert.equal(saved.items.length, 3);
  assert.equal(saved.includeUnscored, true);
  assert.equal(saved.preserveRange, false);
  assert.deepEqual(saved.comparisons.map(row => !!row.tie), [false, true, false, true]);
  await page.goto(base + '?demo=1');
  await get('[data-choice=B]').click();
  await finish();
  await click('restart');
  await click('cancel-start-over');
  assert.equal(await get('[data-view=results]').isVisible(), true);
  await click('restart');
  await click('confirm-start-over');
  await page.goto(base);
  assert.match(await action('resume').innerText(), /3 titles · 4 answers/);
  assert.deepEqual(JSON.parse(await download('save-session')), saved);
  await click('demo');
  await click('start');
  await get('[data-choice=B]').click();
  await page.reload();
  await click('resume');
  await get('[data-view=compare]').waitFor();
  assert.match(await get('[data-progress-count]').innerText(), /^4 of/);
  await finish();
  assert.deepEqual(JSON.parse(await download('download-session')).comparisons, saved.comparisons);
});

for (const method of ['group', 'group-pairwise']) {
  test(`${method} can finish, resume and count groups separately`, async t => {
    const { get, click, nav, finish, download } = await open(t);
    await click('demo');
    await get(`[data-rank-mode="${method}"]`).check();
    assert.match(await get('[data-list-headline]').innerText(), /4 groups/);
    await click('start');
    await click('submit-sort');
    await click('submit-sort');
    assert.match(await get('[data-group-coverage]').innerText(), /2 groups sorted/);
    await click('finish');
    assert.equal(await get('[data-view=results]').isVisible(), true);
    assert.match(await get('[data-results-headline]').innerText(), /2 groups$/);
    await nav('compare');
    if (method === 'group-pairwise') {
      await click('switch-to-pairwise');
      await get('[data-choice=A]').click();
    } else {
      await click('submit-sort');
    }
    await finish(true);
    const expected = method === 'group' ? /3 groups$/ : /2 groups · 1 pair$/;
    assert.match(await get('[data-results-headline]').innerText(), expected);
    const session = await download('download-session');
    await nav('list');
    await get('[data-session-file]').setInputFiles({
      name: 'saved.session', mimeType: 'application/json', buffer: Buffer.from(session),
    });
    await finish();
    assert.match(await get('[data-results-headline]').innerText(), expected);
  });
}

test('narrow layouts keep titles readable and only show calculated ranges', async t => {
  const { page, get, action, click, csv, finish } = await open(t, { width: 390 });
  const titles = Array.from({ length: 100 }, (_, i) => `The same long title with a different ending ${i}`);
  await csv('title,score\n' + titles.map(title => title + ',7').join('\n'));
  await action('start').waitFor();
  assert.ok((await get('[data-list-settings]').boundingBox()).y < (await get('[data-list-body]').boundingBox()).y);
  await click('start');
  await get('[data-choice=A]').click();
  await finish();
  assert.equal(await get('[data-range-info]:visible').count(), 0);
  assert.equal(await get('[data-upload-controls]').isVisible(), false);
  assert.ok((await action('run-analysis').boundingBox()).y < (await get('[data-rankings-body]').boundingBox()).y);
  for (const width of [390, 360, 320]) {
    await page.setViewportSize({ width, height: 800 });
    if (width === 360) await click('run-analysis');
    assert.equal(await page.evaluate(() => document.body.scrollWidth), width);
    assert.equal(await get('.rank-title').count(), 100);
    assert.ok(await get('.rank-title').evaluateAll(nodes => nodes.every(node =>
      node.offsetWidth > 100 && node.scrollWidth <= node.clientWidth && node.scrollHeight <= node.clientHeight)));
  }
  assert.equal(await get('.rank-axis').count(), 100);
  assert.equal(await get('.rank-axis-bar.is-wide').count(), await get('.compare-title').count());
  assert.equal(await get('[data-stat-topk]').isVisible(), true);
});

test('a failed cover hides both posters, and a full-list cutoff shows no confidence claim', async t => {
  const { get, click, csv, finish } = await open(t, { connected: true, width: 360 });
  await csv(`title,score,cover\nA,8,${base}rabbit.png\nB,7,${base}missing.png`);
  await click('start');
  await get('[data-arena][data-art=text]').waitFor();
  assert.equal(await get('.panel-poster:visible').count(), 0);
  await get('[data-choice=B]').click();
  await finish();
  await click('run-analysis');
  assert.equal(await get('[data-stat-topk]').isVisible(), false);
  assert.equal(await get('[data-uncertain-callout]').isVisible(), false);
  assert.equal(await get('[data-upload-controls]').isVisible(), false);
});

test('AniList year filters and score settings update the preview before starting', async t => {
  const { page, click, get, finish, download } = await open(t, { connected: true });
  const entries = ['First', 'Second', 'Third', 'Fourth'].map((english, i) => ({
    score: i === 3 ? 0 : 8,
    media: { id: i + 1, title: { english }, startDate: { year: 2020 + i } },
  }));
  await page.route('https://graphql.anilist.co/**', route => {
    const data = route.request().postDataJSON().query.includes('Viewer')
      ? { Viewer: { id: 1, mediaListOptions: { scoreFormat: 'POINT_10' } } }
      : { MediaListCollection: { lists: [{ entries }] } };
    return route.fulfill({ json: { data } });
  });
  await click('import');
  await get('.list-title').first().waitFor();
  await get('[data-list-settings] summary').first().click();
  await get('#filter-aired-from').fill('2021');
  await get('#filter-aired-from').blur();
  assert.deepEqual(await get('.list-title').allTextContents(), ['Second', 'Third']);
  await get('#include-unscored').check();
  await get('#use-score-prior').uncheck();
  await get('#preserve-range').uncheck();
  assert.deepEqual(await get('.list-title').allTextContents(), ['Second', 'Third', 'Fourth']);
  await click('start');
  await get('[data-choice=A]').click();
  await finish();
  const result = JSON.parse(await download('download-results'));
  assert.equal(result.includeUnscored, true);
  assert.equal(result.useScorePrior, false);
  assert.equal(result.preserveRange, false);
  assert.equal(result.filters.aired.min, 2021);
  assert.deepEqual(result.rows.map(row => row.mediaId).sort(), [2, 3, 4]);
});

test('posters leave room for long titles and drop out in a short viewport', async t => {
  const { page, click, get, csv } = await open(t, { width: 360 });
  const title = 'An unusually long movie title with a very long subtitle';
  await csv(`title,score,cover\n${title} A,9,${base}rabbit.png\n${title} B,8,${base}rabbit2.png`);
  await click('start');
  await get('[data-arena][data-art=art]').waitFor();
  for (const side of ['A', 'B']) {
    const poster = await get(`[data-choice-cover=${side}]`).boundingBox();
    const label = await get(`[data-choice-title=${side}]`).boundingBox();
    assert.ok(poster.y + poster.height <= label.y);
  }
  await page.setViewportSize({ width: 320, height: 480 });
  await get('[data-arena][data-art=compact]').waitFor();
  assert.equal(await get('.panel-poster:visible').count(), 0);
});
