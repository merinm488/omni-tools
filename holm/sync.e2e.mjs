import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';

// Run only against a disposable loopback Holm with dev login enabled.
const [base, appId] = process.argv.slice(2);
const origin = new URL(base);
if (
  origin.protocol !== 'http:' ||
  !origin.hostname.endsWith('.localhost') ||
  !/^holm_app_[a-zA-Z0-9]+$/.test(appId)
) {
  throw new Error(
    'Usage: node holm/sync.e2e.mjs http://<app>.holm.localhost:<port> <app-id>'
  );
}
const marker = randomUUID().slice(0, 12);
const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHANNEL || undefined
});
const accountMenu = (page) =>
  page.getByRole('button', { name: 'Holm account' });
const item = (page, name) => page.getByRole('menuitem', { name, exact: true });
const bookmark = (page) =>
  page.locator('button.MuiIconButton-root:not(header button)').first();
const go = (page, path = '/') =>
  page.goto(new URL(path, origin).href, { waitUntil: 'domcontentloaded' });

async function signIn(page, account) {
  await go(page, `/auth/dev/login?redirect=/&app=${appId}`);
  await page.locator('#dev-first-name').fill('Omni');
  await page.locator('#dev-last-name').fill('Sync');
  await page
    .locator('#dev-email')
    .fill(`omni-sync-${marker}-${account}@example.test`);
  const accountLoaded = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/favorites') &&
      response.request().method() === 'GET'
  );
  await Promise.all([
    page.waitForURL(origin.href, { waitUntil: 'domcontentloaded' }),
    page.locator('.dev-login-form button[type="submit"]').click()
  ]);
  assert(
    (await accountLoaded).ok(),
    'The account list should load automatically'
  );
  const response = await page.request.get('/api/me');
  assert.equal(response.status(), 200);
  const session = await response.json();
  assert(session.accountId, 'Expected a signed-in Holm member');
  return session.accountId;
}

async function api(page, id, status = 200) {
  const response = await page.request.get('/api/favorites', {
    headers: { 'X-Omni-Account': id }
  });
  assert.equal(response.status(), status, await response.text());
  return (await response.json()).paths;
}

async function toggle(page, path) {
  await go(page, '/' + path);
  const result = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/favorites') &&
      response.request().method() === 'POST'
  );
  await bookmark(page).click();
  const response = await result;
  assert(response.ok(), await response.text());
  return (await response.json()).paths;
}

try {
  const a = await browser.newPage({ baseURL: origin.href });
  const b = await browser.newPage({ baseURL: origin.href });
  a.setDefaultTimeout(8000);
  b.setDefaultTimeout(8000);
  assert.notEqual(a.context(), b.context());
  const requests = [];
  a.on('request', (request) => {
    if (request.url().endsWith('/api/favorites')) requests.push(request);
  });
  await go(a, '/string/join');
  await bookmark(a).click();
  await a.waitForFunction(
    () => localStorage.getItem('bookmarkedTools') === 'string/join'
  );
  await go(a);
  await a.getByText('Join Text', { exact: true }).waitFor();
  await accountMenu(a).click();
  await item(a, 'Sign in to sync favorites').waitFor();
  assert.equal(
    requests.length,
    0,
    'Signed-out browsing must not contact the favorites API'
  );
  const first = await signIn(a, 'one');
  assert.deepEqual(await api(a, first), []);
  assert(
    requests.every((request) => request.method() === 'GET'),
    'Signing in must not write any favorites'
  );
  await a.getByText('Prettify JSON', { exact: true }).waitFor();
  assert.equal(await a.getByText('Join Text', { exact: true }).count(), 0);
  await accountMenu(a).click();
  await item(a, 'Sign out').waitFor();
  assert.equal(await a.getByRole('menuitem').count(), 1);
  await a.keyboard.press('Escape');
  assert.deepEqual(await toggle(a, 'list/duplicate'), ['list/duplicate']);
  assert.equal(
    await a.evaluate(() => localStorage.getItem('bookmarkedTools')),
    'string/join'
  );

  await go(b);
  await b.evaluate(() =>
    localStorage.setItem('bookmarkedTools', 'json/minify')
  );
  assert.equal(await signIn(b, 'one'), first);
  await b.getByText('Duplicate', { exact: true }).waitFor();
  assert.deepEqual(await toggle(b, 'json/stringify'), [
    'json/stringify',
    'list/duplicate'
  ]);
  await go(a);
  await a.getByText('Duplicate', { exact: true }).waitFor();
  assert.deepEqual(await toggle(b, 'list/duplicate'), ['json/stringify']);
  await a.bringToFront();
  await a
    .getByText('Duplicate', { exact: true })
    .waitFor({ state: 'hidden', timeout: 20000 });
  assert.deepEqual(await api(a, first), ['json/stringify']);
  assert.equal(
    await b.evaluate(() => localStorage.getItem('bookmarkedTools')),
    'json/minify'
  );

  await go(a);
  await accountMenu(a).click();
  await Promise.all([
    a.waitForEvent('domcontentloaded'),
    item(a, 'Sign out').click()
  ]);
  await a.getByText('Join Text', { exact: true }).waitFor();
  assert.equal(
    await a.evaluate(() => localStorage.getItem('bookmarkedTools')),
    'string/join'
  );
  assert.equal(await api(a, first, 401), undefined);

  const second = await signIn(a, 'two');
  assert.notEqual(second, first);
  assert.equal(await api(a, first, 403), undefined);
  assert.deepEqual(await api(a, second), []);
  await a.getByText('Prettify JSON', { exact: true }).waitFor();
  assert.equal(await a.getByText('Join Text', { exact: true }).count(), 0);
  assert.deepEqual(await api(b, first), ['json/stringify']);
  assert.equal(
    await a.evaluate(() => localStorage.getItem('bookmarkedTools')),
    'string/join'
  );
  console.log(
    'Holm sync passed: automatic account favorites, no upload on sign-in, two-browser add/remove, sign-out, and account isolation.'
  );
} finally {
  await browser.close();
}
