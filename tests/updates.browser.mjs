// Optional integration test: PLAYWRIGHT_MODULE and CHROME_PATH can select a local installation.
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';

const { chromium, webkit } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = resolve(import.meta.dirname, '..');
let release = 1, brokenRelease = false, checks = 0, originUnavailable = false;
const server = http.createServer(async (req, res) => {
  try {
    if (originUnavailable) { req.socket.destroy(); return; }
    const url = new URL(req.url, 'http://localhost');
    if (!url.pathname.startsWith('/finance/')) { res.writeHead(404); return res.end(); }
    const pathname = url.pathname.slice('/finance'.length);
    const file = resolve(root, '.' + pathname + (pathname.endsWith('/') ? 'index.html' : ''));
    if (!file.startsWith(root + sep)) throw new Error('Invalid path');
    if (brokenRelease && pathname === '/app.js') { res.writeHead(503); return res.end('Simulated incomplete deployment'); }
    let data = await readFile(file);
    if (pathname === '/sw.js') {
      checks++;
      data = data.toString().replace(/const CACHE = PREFIX \+ '[^']+';/, `const CACHE = PREFIX + 'test-${release}';`);
      if (release === 10) data = data.replace('const cache = await caches.open(CACHE);', 'const cache = await Promise.reject(new Error("Simulated Cache Storage failure"));');
    }
    if (pathname === '/app.js') data = `if (localStorage.getItem('kapital-test-freeze') === '${release}') await new Promise(() => {});\n` + data.toString().replace(/KAPITAL · v[\d.]+ ·/, `KAPITAL · test-${release} ·`);
    if (pathname === '/startup.js' && release === 8) data = 'throw new Error("Simulated broken startup module");';
    const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' }[extname(file)];
    // Long asset caching proves that the new worker really fetches fresh app files.
    res.writeHead(200, { 'Content-Type': type || 'application/octet-stream', 'Cache-Control': pathname === '/sw.js' ? 'no-cache' : 'public,max-age=3600' });
    res.end(data);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const address = `http://127.0.0.1:${server.address().port}/finance/`;
let browser;
try {
  const type = process.env.TEST_WEBKIT ? webkit : chromium;
  browser = await type.launch({ headless: true, ...(!process.env.TEST_WEBKIT && process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  context.setDefaultTimeout(15000);
  if (process.env.TEST_WEBKIT) await context.addInitScript(() => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: localStorage.getItem('kapital-test-offline') !== 'yes' });
  });
  let page = await context.newPage();
  // Playwright WebKit's setOffline rejects even literal SW responses (#42775).
  // Test real origin failure instead, and separately deliver the connectivity
  // state/events that the app receives when a device loses its connection.
  const setOffline = async offline => {
    if (!process.env.TEST_WEBKIT) return context.setOffline(offline);
    originUnavailable = offline;
    await page.evaluate(offline => {
      localStorage.setItem('kapital-test-offline', offline ? 'yes' : 'no');
      Object.defineProperty(navigator, 'onLine', { configurable: true, value: !offline });
      window.dispatchEvent(new Event(offline ? 'offline' : 'online'));
    }, offline);
  };
  const errors = [];
  const observe = p => p.on('pageerror', e => errors.push(e.message));
  observe(page);
  const settings = () => page.locator('header [data-action="settings"]').click();
  const close = () => page.locator('dialog [data-action="close"]').click();
  const status = async text => {
    try { await page.waitForFunction(value => document.querySelector('#update-button')?.textContent.includes(value), text); }
    catch (error) {
      console.error('Update state:', await page.evaluate(() => ({ button: document.querySelector('#update-button')?.textContent, boot: document.querySelector('#boot')?.hidden, status: document.querySelector('#boot-status')?.textContent, sheet: document.querySelector('#sheet-title')?.textContent })));
      throw error;
    }
  };
  const snapshot = () => page.evaluate(() => JSON.parse(localStorage.getItem('kapital-save-v1')));
  const apply = async expected => {
    try { await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), page.locator('#update-button').click()]); }
    catch (error) {
      console.error('Apply state:', await page.evaluate(() => ({ url: location.href, button: document.querySelector('#update-button')?.textContent, status: document.querySelector('#boot-status')?.textContent, body: document.body.innerText.slice(0, 700) })).catch(() => null));
      throw error;
    }
    await page.waitForSelector('.hero-value'); await settings();
    assert.ok((await page.locator('.version').textContent()).includes(`test-${expected}`));
  };

  await page.goto(address);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await settings(); await status('Aktuell');
  console.log('PASS: initial install and startup check');
  assert.ok(checks > 0, 'startup checks the network');
  await close(); await page.locator('.clock-bar [data-action="pause"]').click();
  await settings(); await page.locator('[data-action="slots"]').click();
  await page.locator('[data-action="slot-save"][data-slot="1"]').click();
  const original = await snapshot();
  const originalSlot = await page.evaluate(() => localStorage.getItem('kapital-slot-1'));
  await close(); await settings();

  await setOffline(true); await status('Offline');
  const beforeOffline = checks;
  await page.locator('#update-button').click();
  assert.equal(checks, beforeOffline, 'offline clicks do not start network checks');
  assert.ok((await page.locator('#toast').textContent()).includes('Offline'));

  release = 2;
  await setOffline(false); await status('Spielstand bleibt');
  console.log('PASS: automatic reconnect check');
  assert.ok((await page.locator('.version').textContent()).includes('test-1'), 'update waits for the player');
  await setOffline(true);
  await apply(2); // A completely cached update can be installed without Internet.
  console.log('PASS: cached update installed offline');
  let restored = await snapshot();
  assert.deepEqual(restored.entities, original.entities); assert.equal(restored.hour, original.hour); assert.equal(restored.paused, true);
  assert.equal(await page.evaluate(() => localStorage.getItem('kapital-slot-1')), originalSlot);

  // A new launch must discover an update even though navigation uses the old cached shell.
  await setOffline(false); await page.close(); release = 3;
  const beforeStartup = checks;
  page = await context.newPage(); observe(page);
  await page.goto(address); await settings(); await status('Spielstand bleibt');
  assert.ok(checks > beforeStartup); await apply(3); await status('Aktuell');

  const beforeManual = checks;
  await page.locator('#update-button').click(); await status('Aktuell');
  assert.ok(checks > beforeManual, 'manual check bypasses the foreground throttle');

  // A failed precache must leave the previous version and saved game playable.
  release = 4; brokenRelease = true;
  await page.locator('#update-button').click(); await status('Erneut versuchen');
  assert.ok((await page.locator('.version').textContent()).includes('test-3'));
  await setOffline(true); await page.reload(); await page.waitForSelector('.hero-value');
  restored = await snapshot(); assert.deepEqual(restored.entities, original.entities);
  brokenRelease = false; await settings(); await setOffline(false); await status('Spielstand bleibt');
  await apply(4);
  // Resume after the one-minute throttle, without waiting a real minute in the test.
  release = 5; const beforeResume = checks;
  await page.evaluate(() => {
    const now = Date.now; Date.now = () => now() + 61000;
    document.dispatchEvent(new Event('visibilitychange'));
    Date.now = now;
  });
  await status('Spielstand bleibt'); assert.ok(checks > beforeResume, 'foreground resume checks for updates');
  await apply(5);
  assert.equal(await page.evaluate(() => localStorage.getItem('kapital-slot-1')), originalSlot);

  await status('Aktuell');
  await page.evaluate(() => {
    window.originalUpdate = ServiceWorkerRegistration.prototype.update;
    ServiceWorkerRegistration.prototype.update = () => new Promise(() => {});
    window.originalTimeout = window.setTimeout;
    window.setTimeout = (fn, ms, ...args) => window.originalTimeout(fn, ms === 25000 ? 50 : ms, ...args);
  });
  await page.locator('#update-button').click(); await status('Erneut versuchen');
  assert.equal(await page.locator('#update-button').isDisabled(), false);
  await page.evaluate(() => {
    ServiceWorkerRegistration.prototype.update = window.originalUpdate;
    window.setTimeout = window.originalTimeout;
  });
  await page.locator('#update-button').click(); await status('Aktuell');
  console.log('PASS: a stalled network update times out, restores the button and permits another check.');

  release = 6;
  await page.evaluate(() => navigator.serviceWorker.addEventListener('controllerchange', event => {
    localStorage.setItem('kapital-test-controller-blocked', 'yes');
    event.stopImmediatePropagation();
  }, { capture: true }));
  await page.locator('#update-button').click(); await status('Spielstand bleibt');
  await page.evaluate(() => {
    window.originalReload = window.kapitalReload;
    window.kapitalReload = () => { window.reloadAttempted = true; };
    window.originalReloadTimeout = window.setTimeout;
    window.setTimeout = (fn, ms, ...args) => window.originalReloadTimeout(fn, ms === 10000 ? 50 : ms, ...args);
  });
  await page.locator('#update-button').click();
  await page.waitForFunction(() => window.reloadAttempted);
  await status('Spielstand bleibt');
  assert.equal(await page.locator('#update-button').isDisabled(), false);
  await page.evaluate(() => {
    window.kapitalReload = window.originalReload;
    window.setTimeout = window.originalReloadTimeout;
  });
  await apply(6);
  assert.equal(await page.evaluate(() => localStorage.getItem('kapital-test-controller-blocked')), 'yes');
  console.log('PASS: installation works without controllerchange; a stalled browser navigation restores the button and can be retried.');

  // Freeze the cached game before its first line of normal startup code. The
  // independent HTML bootstrap must still find and install a healthy release.
  await page.addInitScript(() => {
    const original = window.setTimeout;
    window.setTimeout = (fn, ms, ...args) => original(fn, ms === 10000 ? 30 : ms, ...args);
  });
  await page.evaluate(() => localStorage.setItem('kapital-test-freeze', '6'));
  release = 7;
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#boot-recovery:not([hidden])');
  assert.equal(await page.locator('.hero-value').count(), 0);
  assert.deepEqual((await snapshot()).entities, original.entities);
  await page.evaluate(() => navigator.serviceWorker.addEventListener('controllerchange', event => event.stopImmediatePropagation(), { capture: true }));
  await Promise.all([page.waitForNavigation(), page.locator('#boot-update').click()]);
  await page.waitForSelector('.hero-value'); await settings();
  assert.match(await page.locator('.version').textContent(), /test-7/);
  assert.equal(await page.evaluate(() => localStorage.getItem('kapital-slot-1')), originalSlot);
  console.log('PASS: a frozen cached game can update and recover before game initialization, without changing saves or slots.');

  release = 8;
  await page.locator('#update-button').click(); await status('Spielstand bleibt');
  await Promise.all([page.waitForNavigation(), page.locator('#update-button').click()]);
  await page.waitForSelector('#boot-recovery:not([hidden])');
  assert.equal(await page.locator('.hero-value').count(), 0);
  release = 9;
  await Promise.all([page.waitForNavigation(), page.locator('#boot-update').click()]);
  await page.waitForSelector('.hero-value'); await settings();
  assert.match(await page.locator('.version').textContent(), /test-9/);
  assert.deepEqual((await snapshot()).entities, original.entities);
  assert.equal(await page.evaluate(() => localStorage.getItem('kapital-slot-1')), originalSlot);
  console.log('PASS: a broken startup module can install a healthy update using only the HTML recovery controls.');

  // Partial eviction must rebuild the whole shell, including the missing module.
  await page.evaluate(async () => {
    const name = (await caches.keys()).find(name => name.endsWith('test-9'));
    await (await caches.open(name)).delete(new URL('./engine.js', location.href));
  });
  await page.reload(); await page.waitForSelector('.hero-value');
  assert.equal(await page.evaluate(async () => {
    const name = (await caches.keys()).find(name => name.endsWith('test-9'));
    return !!await (await caches.open(name)).match(new URL('./engine.js', location.href));
  }), true);
  console.log('PASS: partial cache eviction restores missing modules before the game starts.');

  // iOS may evict the shell without removing the active service worker or saves.
  await page.evaluate(async () => {
    for (const name of await caches.keys()) await caches.delete(name);
  });
  await setOffline(true); await page.reload();
  assert.match(await page.locator('body').textContent(), /Offline-Dateien fehlen/);
  assert.equal(await page.evaluate(() => localStorage.getItem('kapital-slot-1')), originalSlot);
  await setOffline(false); await page.getByRole('button', { name: 'Erneut laden' }).click();
  await page.waitForSelector('.hero-value');
  restored = await snapshot(); assert.deepEqual(restored.entities, original.entities);
  assert.equal(await page.evaluate(() => localStorage.getItem('kapital-slot-1')), originalSlot);
  await setOffline(true); await page.reload(); await page.waitForSelector('.hero-value');
  restored = await snapshot(); assert.deepEqual(restored.entities, original.entities);
  assert.equal(await page.evaluate(() => localStorage.getItem('kapital-slot-1')), originalSlot);
  console.log('PASS: evicted shell shows offline recovery, restores the full cache online and starts offline again without changing saves.');

  // Cache API failures must not prevent network loading, or create a white page offline.
  release = 10;
  await setOffline(false);
  await settings(); await status('Spielstand bleibt'); await apply(10);
  assert.deepEqual((await snapshot()).entities, original.entities);
  await setOffline(true); await page.reload();
  assert.match(await page.locator('body').textContent(), /Offline-Dateien fehlen/);
  assert.equal(await page.evaluate(() => localStorage.getItem('kapital-slot-1')), originalSlot);
  console.log('PASS: unavailable Cache Storage falls back to the network online and shows recovery offline.');
  assert.deepEqual(errors, ['Simulated broken startup module']);
  console.log('PASS: startup, resume, manual and reconnect checks; HTTP-cache bypass; opt-in activation; offline installation; saved game and slots preserved; failed update recovery.');
} finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
}
