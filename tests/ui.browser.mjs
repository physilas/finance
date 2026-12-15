import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { createGame, foundCompany, transfer, buyAsset } from '../engine.js';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = resolve(import.meta.dirname, '..');
const server = http.createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const file = resolve(root, '.' + pathname + (pathname.endsWith('/') ? 'index.html' : ''));
    if (!file.startsWith(root + sep)) throw new Error('Invalid path');
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' }[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  context.setDefaultTimeout(15000);
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const s = createGame(); s.entities.private.cash = 60000;
  foundCompany(s, 'holding'); transfer(s, 'private', 'holding', 45000);
  foundCompany(s, 'bank'); foundCompany(s, 'insurance'); buyAsset(s, 'holding', 'bund', 10000);
  s.speed = 12; s.hour = 715; // Cross a month boundary during live interaction.
  await page.addInitScript(snapshot => {
    snapshot.lastSeen = Date.now(); localStorage.setItem('kapital-save-v1', JSON.stringify(snapshot));
  }, s);
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.locator('nav [data-view="insurance"]').click();
  await page.evaluate(() => {
    window.originalMain = document.querySelector('main');
    window.originalControls = document.querySelector('.controls');
    window.originalPrice = document.querySelector('#insurance-price');
    window.appReplacements = 0;
    new MutationObserver(records => { window.appReplacements += records.filter(record => record.target.id === 'app').length; }).observe(document.querySelector('#app'), { childList: true, subtree: true });
    window.longTasks = [];
    if (PerformanceObserver.supportedEntryTypes.includes('longtask')) new PerformanceObserver(list => window.longTasks.push(...list.getEntries().map(entry => entry.duration))).observe({ type: 'longtask' });
  });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });

  const before = await page.locator('[data-live="insurance-combined"]').textContent();
  await page.evaluate(() => {
    const slider = document.querySelector('#insurance-price'); slider.focus(); slider.value = '1.2';
    slider.dispatchEvent(new Event('input', { bubbles: true })); // No change/release event.
  });
  await page.waitForFunction(old => document.querySelector('[data-live="insurance-combined"]').textContent !== old, before);
  assert.ok(await page.evaluate(() => originalPrice === document.activeElement && originalPrice.isConnected));
  await page.waitForFunction(() => document.querySelector('output[for="insurance-price"]').textContent.includes('120'));
  await page.evaluate(() => { const e = document.querySelector('#insurance-price'); e.value = '1.1'; e.dispatchEvent(new Event('input', { bubbles: true })); });

  const marketing = page.locator('#insurance-marketing');
  assert.equal(await marketing.getAttribute('step'), '1');
  assert.equal(await page.locator('#insurance-reinsurance').getAttribute('step'), '0.01');
  await marketing.scrollIntoViewIfNeeded(); await page.waitForTimeout(250);
  const box = await marketing.boundingBox();
  const startX = box.x + 12 + (box.width - 24) * .1;
  await page.mouse.move(startX, box.y + box.height / 2); await page.mouse.down();
  for (let step = 1; step <= 20; step++) {
    await page.mouse.move(startX + (box.width - 30) * .65 * step / 20, box.y + box.height / 2);
    await page.waitForTimeout(65);
  }
  await page.evaluate(() => { const input = document.querySelector('#insurance-marketing'); input.value = '123'; input.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.waitForTimeout(150);
  const heldValue = await marketing.inputValue();
  const cashBefore = await page.locator('[data-live="entity-cash"]').textContent();
  await page.waitForTimeout(1600); // Several simulation ticks while pointer capture remains active.
  assert.equal(await marketing.inputValue(), heldValue);
  assert.ok(await page.evaluate(() => originalMain === document.querySelector('main') && originalControls === document.querySelector('.controls') && originalPrice.isConnected));
  assert.notEqual(await page.locator('[data-live="entity-cash"]').textContent(), cashBefore);
  await page.mouse.up();

  const forecast = await page.locator('[data-live="insurance-growth"]').textContent();
  await page.evaluate(() => {
    const input = document.querySelector('#insurance-marketing'); input.value = '231';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForFunction(old => document.querySelector('[data-live="insurance-growth"]').textContent !== old, forecast);
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('kapital-save-v1')).insurance.policy.marketing === 231);
  assert.equal(await marketing.inputValue(), '231');

  // Repeated scrolling under live simulation must retain the scroll container and controls.
  for (let n = 0; n < 20; n++) { await page.mouse.wheel(0, n % 2 ? -80 : 150); await page.waitForTimeout(80); }
  const top = await page.locator('main').evaluate(el => el.scrollTop);
  await page.waitForTimeout(1500);
  assert.ok(Math.abs(await page.locator('main').evaluate(el => el.scrollTop) - top) < 2);
  assert.equal(await page.evaluate(() => appReplacements), 0);
  assert.ok(await page.evaluate(() => originalMain.isConnected && originalControls.isConnected && originalPrice.isConnected));
  const worst = await page.evaluate(() => Math.max(0, ...longTasks));
  assert.ok(worst < 200, `No long blocking update during interaction (worst ${worst.toFixed(1)} ms with 6× CPU slowdown)`);
  console.log(`PASS: input previews before release; persistent DOM/focus/pointer capture; 1 € and 1 pp precision; scrolling and live cash updates; worst long task ${worst.toFixed(1)} ms at 6× CPU slowdown.`);

  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await page.locator('nav [data-view="bank"]').click();
  const margin = await page.locator('[data-live="bank-margin"]').textContent();
  await page.evaluate(() => { const e = document.querySelector('#bank-depositRate'); e.value = '0.0333'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.waitForFunction(old => document.querySelector('[data-live="bank-margin"]').textContent !== old, margin);
  assert.equal(await page.locator('#bank-depositRate').inputValue(), '0.0333');
  for (const view of ['overview', 'holding', 'bank', 'insurance', 'market']) {
    await page.locator(`nav [data-view="${view}"]`).click();
    for (const width of [320, 390, 430]) {
      await page.setViewportSize({ width, height: 844 });
      assert.ok(await page.evaluate(() => document.querySelector('main').scrollWidth <= document.querySelector('main').clientWidth));
    }
  }
  assert.deepEqual(errors, []);
  console.log('PASS: immediate bank margin preview and 15 mobile view layouts.');
} finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
}
