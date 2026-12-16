import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { createGame, foundCompany, transfer } from '../engine.js';

const { chromium, webkit } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = resolve(import.meta.dirname, '..');
const server = http.createServer(async (req, res) => {
  try {
    const path = new URL(req.url, 'http://localhost').pathname.replace(/^\/finance\//, '/');
    const file = resolve(root, '.' + path + (path.endsWith('/') ? 'index.html' : ''));
    if (!file.startsWith(root + sep)) throw new Error('Invalid path');
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' }[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const address = `http://127.0.0.1:${server.address().port}/finance/`;
let browser;
try {
  const type = process.env.STARTUP_WEBKIT ? webkit : chromium;
  browser = await type.launch({ headless: true, ...(!process.env.STARTUP_WEBKIT && process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  const snapshot = createGame(1000); snapshot.speed = 60; snapshot.entities.private.cash = 200000;
  foundCompany(snapshot, 'holding'); transfer(snapshot, 'private', 'holding', 160000);
  foundCompany(snapshot, 'bank'); foundCompany(snapshot, 'insurance');
  const now = 4 * 3600000;
  const raw = JSON.stringify(snapshot), slot = JSON.stringify({ created: 1000, snapshot });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, acceptDownloads: true });
  await context.addInitScript(({ raw, slot, now }) => {
    localStorage.setItem('kapital-save-v1', raw); localStorage.setItem('kapital-slot-1', slot);
    Date.now = () => now;
  }, { raw, slot, now });
  const page = await context.newPage(), errors = [];
  // Compare within the same JS engine: Math.exp can differ by one ULP between
  // JavaScriptCore and V8, while cooperative and direct execution must be exact.
  const simulate = (snapshot, now) => page.evaluate(async ({ snapshot, now }) => {
    const { catchUp } = await import('./engine.js');
    const expected = structuredClone(snapshot); catchUp(expected, now); return expected;
  }, { snapshot, now });
  page.on('pageerror', error => errors.push(error.message));
  if (!process.env.STARTUP_WEBKIT) {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  }
  // Observe and interrupt before the first simulation slice. Page-hide must not
  // persist a working copy; progress must paint while the game is catching up.
  await page.addInitScript(() => {
    window.startupFrames = 0;
    const observer = new MutationObserver(() => {
      const progress = document.querySelector('#boot-progress');
      if (!progress?.hasAttribute('value') || Number(progress.value) === 0 || window.originalDuringCatchUp) return;
      window.originalDuringCatchUp = localStorage.getItem('kapital-save-v1');
      window.dispatchEvent(new Event('pagehide'));
      window.savedAfterPageHide = localStorage.getItem('kapital-save-v1');
    });
    observer.observe(document, { subtree: true, attributes: true, attributeFilter: ['value'] });
    const frame = () => { if (document.querySelector('#boot')?.hidden) return; window.startupFrames++; requestAnimationFrame(frame); };
    requestAnimationFrame(frame);
  });
  await page.goto(address);
  await page.waitForSelector('#boot[hidden]', { state: 'attached' });
  const expected = await simulate(snapshot, now);
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('kapital-save-v1'))), expected);
  assert.equal(await page.evaluate(() => window.originalDuringCatchUp), raw);
  assert.equal(await page.evaluate(() => window.savedAfterPageHide), raw);
  assert.ok(await page.evaluate(() => window.startupFrames > 1), 'the loading screen paints during catch-up');
  assert.equal(await page.evaluate(() => localStorage.getItem('kapital-slot-1')), slot);
  assert.deepEqual(errors, []);
  console.log('PASS: 60× startup catches up 14 years while painting; page-hide preserves the original save and slots.');

  const resumed = await simulate(expected, now + 60000);
  await page.evaluate(now => {
    Date.now = () => now;
    document.dispatchEvent(new Event('visibilitychange'));
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
  }, now + 60000);
  await page.waitForSelector('#boot[hidden]', { state: 'attached' });
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('kapital-save-v1'))), resumed);
  console.log('PASS: concurrent foreground events resume exactly once.');

  await page.locator('header [data-action="settings"]').click();
  await page.locator('[data-action="slots"]').click();
  await page.locator('[data-action="slot-load"][data-slot="1"]').click();
  await page.locator('[data-action="confirm-import"]').click();
  await page.waitForSelector('#boot[hidden]', { state: 'attached' });
  const imported = await simulate(snapshot, now + 60000);
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('kapital-save-v1'))), imported);
  assert.equal(await page.evaluate(() => localStorage.getItem('kapital-slot-1')), slot);
  console.log('PASS: loading a running manual save uses the same cooperative catch-up and preserves its slot.');

  await page.locator('header [data-action="settings"]').click();
  const resumedAgain = await simulate(imported, now + 120000);
  await page.evaluate(now => { Date.now = () => now; document.dispatchEvent(new Event('visibilitychange')); }, now + 120000);
  await page.waitForSelector('#boot[hidden]', { state: 'attached' });
  assert.equal(await page.locator('#sheet').evaluate(sheet => sheet.open), true);
  assert.equal(await page.locator('#sheet-title').textContent(), 'Dein Spiel');
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('kapital-save-v1'))), resumedAgain);
  console.log('PASS: foreground catch-up restores an open settings sheet after showing progress.');

  const beforeError = await page.evaluate(() => localStorage.getItem('kapital-save-v1'));
  await page.evaluate(() => setTimeout(() => { throw new Error('Simulated runtime failure'); }, 0));
  await page.waitForSelector('#boot-recovery:not([hidden])');
  assert.equal(await page.locator('#sheet').evaluate(sheet => sheet.open), false);
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  assert.equal(await page.evaluate(() => localStorage.getItem('kapital-save-v1')), beforeError);
  assert.deepEqual(errors, ['Simulated runtime failure']);
  console.log('PASS: runtime errors show recovery above open sheets and stop further saves.');

  // Reproduce a missing/broken game module independently of the game itself.
  const brokenContext = await browser.newContext({ viewport: { width: 320, height: 568 }, acceptDownloads: true, serviceWorkers: 'block' });
  await brokenContext.addInitScript(raw => localStorage.setItem('kapital-save-v1', raw), raw);
  await brokenContext.route('**/app.js', route => route.abort());
  const broken = await brokenContext.newPage();
  await broken.goto(address);
  await broken.waitForSelector('#boot-recovery:not([hidden])');
  assert.match(await broken.locator('#boot-status').textContent(), /konnte nicht geöffnet/);
  const [download] = await Promise.all([broken.waitForEvent('download'), broken.locator('#boot-export').click()]);
  assert.equal(await readFile(await download.path(), 'utf8'), raw);
  assert.equal(await broken.evaluate(() => localStorage.getItem('kapital-save-v1')), raw);
  console.log('PASS: failed module loading shows recovery and exports the exact saved data.');

  const missingContext = await browser.newContext({ acceptDownloads: true, serviceWorkers: 'block' });
  await missingContext.addInitScript(raw => localStorage.setItem('kapital-save-v1', raw), raw);
  await missingContext.route('**/startup.js', route => route.abort());
  const missing = await missingContext.newPage(); await missing.goto(address);
  await missing.waitForSelector('#boot-recovery:not([hidden])');
  const [rescue] = await Promise.all([missing.waitForEvent('download'), missing.locator('#boot-export').click()]);
  assert.equal(await readFile(await rescue.path(), 'utf8'), raw);
  console.log('PASS: recovery and raw export also work when the startup module itself is missing.');

  // A player can leave an expensive calculation with no partially simulated state.
  const pausedContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await pausedContext.addInitScript(({ raw, now }) => {
    localStorage.setItem('kapital-save-v1', raw); Date.now = () => now;
    const observe = new MutationObserver(() => {
      const progress = document.querySelector('#boot-progress');
      if (progress?.hasAttribute('value') && !window.cancelledStartup) {
        window.cancelledStartup = true;
        document.querySelector('#boot-paused').click();
      }
    });
    observe.observe(document, { subtree: true, attributes: true, attributeFilter: ['value'] });
  }, { raw, now });
  const pausedPage = await pausedContext.newPage(); await pausedPage.goto(address);
  await pausedPage.waitForSelector('#boot[hidden]', { state: 'attached' });
  const pausedSave = await pausedPage.evaluate(() => JSON.parse(localStorage.getItem('kapital-save-v1')));
  assert.deepEqual(pausedSave, { ...snapshot, paused: true, lastSeen: now });
  console.log('PASS: opening paused discards only offline time, preserving all original game data.');
} finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
}
