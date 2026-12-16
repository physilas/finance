import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { createGame, foundCompany, transfer, buyAsset, hireEmployee, setWorkAreas, setSupervisor, setManagerPolicy, decideTask, advanceHours, assignTask, takeTask, planCampaign, requestRenewal, validateSave, startPersonalCourse, setDistributionPolicy } from '../engine.js';
import { initialiseOffice } from '../operations.js';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const sheetScroll = page => page.locator('dialog').evaluate(el => el.scrollTop);
async function assertSheetScroll(page, expected, message) {
  const { top, max } = await page.locator('dialog').evaluate(el => ({ top: el.scrollTop, max: el.scrollHeight - el.clientHeight }));
  assert.ok(Math.abs(top - Math.min(expected, max)) <= 2, `${message}: expected ${Math.min(expected, max)}, got ${top}`);
}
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
  foundCompany(s, 'bank'); foundCompany(s, 'insurance'); s.insurance.clients = [12, 8, 1]; initialiseOffice(s, 'insurance', true); buyAsset(s, 'holding', 'bund', 10000);
  s.speed = 60; s.hour = 715; // Cross a month boundary at maximum speed during live interaction.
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
  assert.equal(await page.locator('[data-live="insurance-combined"]').textContent(), before, 'Existing signed policies retain their premium');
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

  // Exercise the actual player journey, not just isolated controls.
  const strategyContext = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  strategyContext.setDefaultTimeout(15000);
  const strategyPage = await strategyContext.newPage();
  strategyPage.on('pageerror', error => errors.push(error.message));
  const scenario = createGame(); scenario.entities.private.cash = 250000; scenario.paused = true;
  foundCompany(scenario, 'holding'); transfer(scenario, 'private', 'holding', 100000); foundCompany(scenario, 'bank');
  scenario.board.applications[0].maxRate = .3; scenario.board.applications[0].security = true;
  await strategyPage.addInitScript(snapshot => {
    if (!localStorage.getItem('kapital-save-v1')) {
      snapshot.lastSeen = Date.now(); localStorage.setItem('kapital-save-v1', JSON.stringify(snapshot));
    }
  }, scenario);
  await strategyPage.goto(`http://127.0.0.1:${server.address().port}/`);
  const saved = () => strategyPage.evaluate(() => JSON.parse(localStorage.getItem('kapital-save-v1')));
  const closeSheet = () => strategyPage.locator('dialog [data-action="close"]').click();
  const layouts = async () => {
    for (const width of [320, 390, 430]) {
      await strategyPage.setViewportSize({ width, height: 844 });
      assert.ok(await strategyPage.locator('dialog').evaluate(el => el.scrollWidth <= el.clientWidth), 'Sheet fits mobile width');
    }
  };
  await strategyPage.locator('.clock-main').click();
  await strategyPage.locator('[data-action="speed"][data-value="60"]').click();
  assert.equal((await saved()).speed, 60); assert.equal((await saved()).paused, true);
  assert.ok((await strategyPage.locator('.tempo-option.selected').textContent()).includes('1 Monat / Minute'));
  await layouts(); await closeSheet();
  assert.ok((await strategyPage.locator('.clock-main').textContent()).includes('60×'));
  await strategyPage.locator('.clock-bar [data-action="pause"]').click();
  assert.ok((await strategyPage.locator('.clock-hint').textContent()).includes('1 Monat ≈ 1 Min.'));
  await strategyPage.waitForTimeout(1200);
  await strategyPage.locator('.clock-bar [data-action="pause"]').click();
  assert.ok((await saved()).hour >= 12, '60x advances twelve game hours each second');
  await strategyPage.reload();
  assert.equal((await saved()).speed, 60); assert.equal((await saved()).paused, true);
  await strategyPage.locator('.clock-main').click();
  assert.equal(await strategyPage.locator('.tempo-option.selected').getAttribute('data-value'), '60');
  await closeSheet();
  console.log('PASS: 60x speed selection, one-minute month label, live pacing, pause, reload persistence and mobile speed controls.');
  await strategyPage.locator('.strategy-card[data-action="private"]').click();
  await strategyPage.locator('#life-goal').selectOption('home');
  await strategyPage.locator('#life-job').selectOption('part');
  await strategyPage.locator('#life-style').selectOption('1');
  await strategyPage.locator('#life-salary').fill('2000');
  await strategyPage.locator('#life-form button[type="submit"]').click();
  assert.equal((await saved()).jobIncome, 1200); assert.equal((await saved()).salary, 2000);
  await strategyPage.locator('[data-action="buy-home"]').click();
  assert.equal((await saved()).entities.private.assets[0].offerId, 'home'); await layouts(); await closeSheet();

  await strategyPage.locator('nav [data-view="holding"]').click();
  await strategyPage.locator('main [data-action="team"]').click();
  for (const id of ['lea', 'mara', 'nora']) await strategyPage.locator(`[data-action="hire-executive"][data-id="${id}"]`).click();
  assert.equal((await saved()).management.team.length, 3);
  await strategyPage.locator('#delegate-credit').check();
  await strategyPage.locator('#delegate-dividend').check();
  await strategyPage.locator('#delegate-amount').fill('5000');
  await strategyPage.locator('#delegation-form button[type="submit"]').click();
  assert.equal((await saved()).management.policy.autoCredit, true); await layouts(); await closeSheet();

  await strategyPage.locator('nav [data-view="bank"]').click();
  await strategyPage.locator('main [data-action="product"]').click();
  await strategyPage.locator('#product-name').fill('Mittelstand Plus');
  await strategyPage.locator('#product-segment').selectOption('business');
  await strategyPage.locator('#product-term').selectOption('36');
  await strategyPage.locator('#product-collateral').selectOption('0.4');
  await strategyPage.locator('#product-form button[type="submit"]').click();
  assert.equal((await saved()).board.product.name, 'Mittelstand Plus'); await layouts(); await closeSheet();
  await strategyPage.locator('main [data-action="board"]').click(); await layouts();
  await strategyPage.locator('[data-action="credit-case"]').first().click();
  await strategyPage.locator('[data-action="review-credit"]').click();
  assert.equal((await saved()).board.applications[0].reviewed, true); await layouts();
  if (process.env.UI_SCREENSHOT) await strategyPage.screenshot({ path: process.env.UI_SCREENSHOT });
  await strategyPage.locator('[data-action="decide-credit"][data-mode="secured"]').click();
  assert.equal((await saved()).board.decisions[0].outcome, 'approved');
  assert.equal((await saved()).bank.loans.filter(l => l.borrowerId).length, 1); await closeSheet();

  await strategyPage.locator('nav [data-view="holding"]').click();
  await strategyPage.locator('main [data-action="funding"]').click();
  await strategyPage.locator('#funding-amount').fill('10000');
  await strategyPage.locator('#funding-form button[type="submit"]').click();
  assert.equal((await saved()).entities.holding.debt, 10000); await layouts();
  await strategyPage.locator('[data-action="repay-funding"]').click();
  assert.equal((await saved()).financing.notes.length, 0); await closeSheet();

  await strategyPage.reload();
  assert.equal((await saved()).board.product.name, 'Mittelstand Plus');
  assert.equal((await saved()).management.team.length, 3);
  // Import a deterministic rare-event fixture through the real backup flow.
  const distressed = await saved(); distressed.bank.loans.find(l => l.borrowerId).distressed = true;
  await strategyPage.locator('header [data-action="settings"]').click();
  await strategyPage.locator('#import-file').setInputFiles({ name: 'krisenfall.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(distressed)) });
  await strategyPage.locator('[data-action="confirm-import"]').click();
  await strategyPage.locator('nav [data-view="bank"]').click();
  await strategyPage.locator('main [data-action="board"]').click();
  await strategyPage.locator('[data-action="credit-crisis"]').click(); await layouts();
  await strategyPage.locator('[data-action="resolve-crisis"][data-choice="restructure"]').click();
  assert.equal((await saved()).bank.loans.find(l => l.borrowerId).distressed, false);
  assert.ok((await saved()).report.bank.losses > 0);
  assert.deepEqual(errors, []);
  await strategyContext.close();
  console.log('PASS: personal planning, home ownership, team and delegation, product design, reviewed credit approval, funding/repayment, persistence and crisis resolution; 21 mobile sheet layouts.');

  const governance = createGame(); governance.entities.private.cash = 200000;
  foundCompany(governance, 'holding'); transfer(governance, 'private', 'holding', 150000);
  foundCompany(governance, 'insurance'); foundCompany(governance, 'bank'); transfer(governance, 'holding', 'insurance', 70000);
  const bankOrg = governance.operations.companies.bank, bankApplicant = bankOrg.candidates.find(e => e.rank === 'lead');
  hireEmployee(governance, 'bank', bankApplicant.id);
  const bankLead = bankOrg.staff.find(e => e.id === bankApplicant.id), bankRequest = bankOrg.tasks.find(t => t.kind === 'prospect');
  Object.assign(bankRequest, { kind: 'loan', rate: .08, risk: .08, amount: 5000, term: 60, collateral: .1 });
  takeTask(governance, 'bank', bankRequest.id);
  const org = governance.operations.companies.insurance;
  function addStaff(rank) { const candidate = org.candidates.find(e => e.rank === rank); hireEmployee(governance, 'insurance', candidate.id); return org.staff.find(e => e.id === candidate.id); }
  const clerk = addStaff('employee'), teamLead = addStaff('lead'), ceo = addStaff('director');
  setWorkAreas(governance, 'insurance', clerk.id, ['contracts'], ''); setSupervisor(governance, 'insurance', clerk.id, teamLead.id); setSupervisor(governance, 'insurance', teamLead.id, ceo.id);
  for (const e of [teamLead, ceo]) setManagerPolicy(governance, 'insurance', e.id, { mode: 'delegate', minSolvency: 1.75 });
  const request = org.tasks.find(t => t.kind === 'prospect'); decideTask(governance, 'insurance', request.id, 'approve');
  Object.assign(request, { risk: .95, maxPrice: 2, line: 0 }); governance.entities.insurance.cash = 8500;
  advanceHours(governance, 60); governance.paused = true; governance.speed = 12;
  assert.equal(request.status, 'review'); assert.ok(request.escalated);
  const governanceContext = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  governanceContext.setDefaultTimeout(20000);
  const controlPage = await governanceContext.newPage(); controlPage.on('pageerror', error => errors.push(error.message));
  await controlPage.addInitScript(snapshot => { if (!localStorage.getItem('kapital-save-v1')) { snapshot.lastSeen = Date.now(); localStorage.setItem('kapital-save-v1', JSON.stringify(snapshot)); } }, governance);
  await controlPage.goto(`http://127.0.0.1:${server.address().port}/`);
  const controlSave = () => controlPage.evaluate(() => JSON.parse(localStorage.getItem('kapital-save-v1')));
  const controlClose = () => controlPage.locator('dialog [data-action="close"]').click();
  const governanceLayouts = async () => {
    for (const width of [320, 390, 430]) {
      await controlPage.setViewportSize({ width, height: 844 });
      assert.ok(await controlPage.locator('dialog').evaluate(el => el.scrollWidth <= el.clientWidth));
    }
  };
  await controlPage.locator('nav [data-view="insurance"]').click();
  await controlPage.locator('main [data-action="workforce"]').click();
  await controlPage.locator(`[data-action="work-person"][data-id="${ceo.id}"]`).click();
  await controlPage.locator('[data-action="tariff-example"]').click();
  assert.equal(await controlPage.locator('.tariff-rule').count(), 3);
  assert.ok((await controlPage.locator('.tariff-effective').nth(1).textContent()).includes('115'));
  await controlPage.locator('.tariff-rule').nth(1).locator('[data-rule-field="minSolvency"]').fill('180');
  await controlPage.locator('#manager-investment').fill('15000');
  await controlPage.locator('#ceo-claim-funding').check(); await controlPage.locator('#ceo-auto-reinvest').check();
  await controlPage.locator('#ceo-sale-limit').fill('25000'); await controlPage.locator('#ceo-cash-reserve').fill('2000');
  await governanceLayouts();
  await controlPage.locator('#manager-policy-form button[type="submit"]').scrollIntoViewIfNeeded();
  const policyScroll = await sheetScroll(controlPage); assert.ok(policyScroll > 300);
  await controlPage.locator('#manager-policy-form button[type="submit"]').click();
  assert.equal(await controlPage.locator('#sheet-title').textContent(), ceo.name);
  await assertSheetScroll(controlPage, policyScroll, 'Saving a management policy retains the position in the employee screen');
  let policy = (await controlSave()).operations.companies.insurance.staff.find(e => e.id === ceo.id).policy;
  assert.equal(policy.underwritingRules[1].minSolvency, 1.8); assert.equal(policy.underwritingRules[2].price, 1.3);
  assert.equal(policy.autoClaimFunding, true); assert.equal(policy.autoReinvest, true); assert.equal(policy.repeatInvestments, false);
  assert.equal(policy.liquidityReserve, 2000); await controlClose();

  await controlPage.locator('nav [data-view="bank"]').click();
  await controlPage.locator('main [data-action="workforce"]').first().click();
  await controlPage.locator(`[data-action="work-person"][data-id="${bankLead.id}"]`).click();
  await controlPage.locator('#manager-mode').selectOption('delegate');
  await controlPage.locator('#manager-risk').fill('2');
  await controlPage.locator('#manager-loan-margin').fill('3.25');
  await controlPage.locator('#manager-loan-risk-mode').selectOption('margin');
  await controlPage.locator('#manager-loan-security').selectOption('ifNeeded');
  await controlPage.locator('#manager-loan-outside').selectOption('reject');
  await governanceLayouts();
  await controlPage.locator('#manager-policy-form button[type="submit"]').click();
  policy = (await controlSave()).operations.companies.bank.staff.find(e => e.id === bankLead.id).policy;
  assert.equal(policy.loanMinMargin, .0325); assert.equal(policy.loanRiskMode, 'margin');
  assert.equal(policy.loanSecurity, 'ifNeeded'); assert.equal(policy.loanOutsideRules, 'reject');
  await controlPage.reload();
  await controlPage.locator('nav [data-view="bank"]').click(); await controlPage.locator('main [data-action="workforce"]').first().click();
  await controlPage.locator(`[data-action="work-person"][data-id="${bankLead.id}"]`).click();
  assert.equal(await controlPage.locator('#manager-loan-margin').inputValue(), '3.25');
  assert.equal(await controlPage.locator('#manager-loan-risk-mode').inputValue(), 'margin'); await controlClose();
  await controlPage.locator('main [data-action="workdesk"]').click();
  await controlPage.locator(`[data-action="work-task"][data-id="${bankRequest.id}"]`).click();
  assert.match(await controlPage.locator('#work-quote-preview').textContent(), /2,16 Prozentpunkte/);
  await controlPage.locator('#work-secured').check();
  assert.match(await controlPage.locator('#work-quote-preview').textContent(), /3,83 Prozentpunkte/);
  await governanceLayouts(); await controlClose();
  console.log('PASS: bank credit margin, risk exception, security and rejection rules save and reload; credit previews update with collateral at three mobile widths.');

  await controlPage.locator('nav [data-view="holding"]').click();
  await controlPage.locator('main [data-action="distributions"]').click();
  await controlPage.locator('#distribution-enabled').check(); await controlPage.locator('#distribution-frequency').selectOption('3');
  await controlPage.locator('#distribution-mode').selectOption('profit'); await controlPage.locator('#distribution-value').fill('40');
  await controlPage.locator('#distribution-cash').fill('5000'); await controlPage.locator('#distribution-form button[type="submit"]').click();
  assert.equal((await controlSave()).distributions.holding.everyMonths, 3);
  await controlPage.locator('#distribution-source').selectOption('insurance');
  await controlPage.locator('#distribution-enabled').check(); await controlPage.locator('#distribution-mode').selectOption('fixed');
  await controlPage.locator('#distribution-value').fill('200'); await controlPage.locator('#distribution-solvency').fill('180');
  await governanceLayouts(); await controlPage.locator('#distribution-form button[type="submit"]').click();
  assert.equal((await controlSave()).distributions.insurance.value, 200); await controlClose();

  await controlPage.locator('nav [data-view="insurance"]').click(); await controlPage.locator('main [data-action="workdesk"]').click();
  await controlPage.locator(`[data-action="work-task"][data-id="${request.id}"]`).click();
  await controlPage.locator('[data-action="work-take"]').click();
  assert.equal((await controlSave()).operations.companies.insurance.tasks.find(t => t.id === request.id).ownerHeld, true);
  await controlClose(); await controlPage.locator('nav [data-view="holding"]').click();
  await controlPage.locator('main [data-action="transfer"][data-to="insurance"]').click();
  await controlPage.locator('#transfer-amount').fill('5000'); await controlPage.locator('#transfer-form button[type="submit"]').click();
  await controlPage.locator('.clock-bar [data-action="pause"]').click(); await controlPage.waitForTimeout(1300);
  await controlPage.locator('.clock-bar [data-action="pause"]').click();
  assert.equal((await controlSave()).operations.companies.insurance.contracts.length, 0);
  await controlPage.locator('nav [data-view="insurance"]').click(); await controlPage.locator('main [data-action="workdesk"]').click();
  await controlPage.locator(`[data-action="work-task"][data-id="${request.id}"]`).click();
  await controlPage.locator('[data-action="work-release"]').click(); await controlClose();
  await controlPage.locator('.clock-bar [data-action="pause"]').click();
  await controlPage.locator('main [data-action="workdesk"]').click();
  await controlPage.waitForFunction(id => !document.querySelector(`dialog [data-action="work-task"][data-id="${id}"]`), request.id, { timeout: 20000 });
  await controlClose(); await controlPage.locator('.clock-bar [data-action="pause"]').click();
  const completed = (await controlSave()).operations.companies.insurance.contracts.find(c => c.id === request.id);
  assert.equal(completed.deductible, 500); assert.equal(completed.premium, 828);
  await controlPage.reload();
  policy = (await controlSave()).operations.companies.insurance.staff.find(e => e.id === ceo.id).policy;
  assert.equal(policy.underwritingRules.length, 3); assert.equal((await controlSave()).distributions.holding.value, 40);
  assert.deepEqual(errors, []); await governanceContext.close();
  console.log('PASS: editable tariff tiers and effective premiums, profile solvency, CEO liquidity policy, recurring payout plans, explicit owner custody and automatic resumption after release, persistence and mobile governance layouts.');

  const recruitment = createGame(Date.now(), 91); recruitment.entities.private.cash = 300000; recruitment.paused = true;
  foundCompany(recruitment, 'holding'); transfer(recruitment, 'private', 'holding', 250000);
  foundCompany(recruitment, 'insurance'); foundCompany(recruitment, 'bank'); transfer(recruitment, 'holding', 'insurance', 150000);
  const applicant = recruitment.operations.companies.insurance.candidates.find(e => e.rank === 'employee' && e.career.length);
  const personnelContext = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const personnelPage = await personnelContext.newPage();
  personnelPage.on('pageerror', error => errors.push(error.message));
  await personnelPage.addInitScript(snapshot => {
    if (!localStorage.getItem('kapital-save-v1')) {
      snapshot.lastSeen = Date.now(); localStorage.setItem('kapital-save-v1', JSON.stringify(snapshot));
    }
  }, recruitment);
  await personnelPage.goto(`http://127.0.0.1:${server.address().port}/`);
  const personnelClose = () => personnelPage.locator('dialog [data-action="close"]').click();
  const openPersonnel = async owner => {
    await personnelPage.locator(`nav [data-view="${owner}"]`).click();
    await personnelPage.locator('main [data-action="workforce"]').first().click();
  };
  const personnelLayouts = async () => {
    for (const width of [320, 390, 430]) {
      await personnelPage.setViewportSize({ width, height: 844 });
      assert.ok(await personnelPage.locator('dialog').evaluate(el => el.scrollWidth <= el.clientWidth), 'Personnel sheet fits mobile width');
    }
  };
  const shownAbilities = locator => locator.locator('[data-person-value*=":knowledge:"], [data-person-value*=":skills:"]').evaluateAll(nodes => Object.fromEntries(nodes.map(node => [node.dataset.personValue, node.textContent])));
  await openPersonnel('insurance');
  const applicantCard = personnelPage.locator(`[data-candidate-id="${applicant.id}"]`);
  assert.equal(await applicantCard.locator('[data-person-value*=":knowledge:"]').count(), 7);
  assert.equal(await applicantCard.locator('[data-person-value*=":skills:"]').count(), 3);
  const firstImpression = await shownAbilities(applicantCard), career = await applicantCard.locator('.career-history').textContent();
  assert.ok(Object.values(firstImpression).every(value => /^\d+–\d+\/100$/.test(value)));
  assert.ok(career.includes('Jahr')); await personnelLayouts();
  if (process.env.PERSONNEL_SCREENSHOT) {
    await personnelPage.setViewportSize({ width: 390, height: 844 });
    await applicantCard.screenshot({ path: process.env.PERSONNEL_SCREENSHOT });
  }
  await applicantCard.locator('[data-action="work-hire"]').scrollIntoViewIfNeeded();
  const hiringScroll = await sheetScroll(personnelPage); assert.ok(hiringScroll > 300);
  await applicantCard.locator('[data-action="work-hire"]').click();
  await assertSheetScroll(personnelPage, hiringScroll, 'Hiring retains the position in the personnel list');
  await personnelPage.locator(`[data-action="work-person"][data-id="${applicant.id}"]`).click();
  await assertSheetScroll(personnelPage, 0, 'Opening a new employee starts at the top of its own screen');
  assert.deepEqual(await shownAbilities(personnelPage.locator('dialog')), firstImpression);
  assert.equal(await personnelPage.locator('.career-history').textContent(), career);
  await personnelLayouts(); await personnelClose();
  await openPersonnel('bank');
  assert.equal(await personnelPage.locator('.candidate-card').first().locator('[data-person-value*=":knowledge:"]').count(), 4);
  await personnelLayouts(); await personnelClose();

  const familiar = await personnelPage.evaluate(() => JSON.parse(localStorage.getItem('kapital-save-v1')));
  advanceHours(familiar, 12 * 720 - 12); familiar.speed = 12;
  await personnelPage.addInitScript(snapshot => {
    snapshot.lastSeen = Date.now(); localStorage.setItem('kapital-save-v1', JSON.stringify(snapshot));
  }, familiar);
  await personnelPage.reload(); await openPersonnel('insurance');
  await personnelPage.locator(`[data-action="work-person"][data-id="${applicant.id}"]`).click();
  assert.ok((await personnelPage.locator('.assessment-note').textContent()).includes('Einschätzung wird sicherer'));
  await personnelClose(); await personnelPage.locator('.clock-bar [data-action="pause"]').click();
  await personnelPage.locator('main [data-action="workforce"]').first().click();
  await personnelPage.locator(`[data-action="work-person"][data-id="${applicant.id}"]`).click();
  await personnelPage.locator('input[name="work-area"][value="investments"]').check();
  await personnelPage.locator('input[name="work-area"][value="investments"]').focus();
  await personnelPage.evaluate(() => { window.personnelInput = document.activeElement; });
  await personnelPage.waitForFunction(() => document.querySelector('.assessment-note')?.textContent.includes('Fähigkeiten vollständig bekannt'), undefined, { timeout: 15000 });
  assert.ok(Object.values(await shownAbilities(personnelPage.locator('dialog'))).every(value => /^\d+\/100$/.test(value)));
  assert.ok(await personnelPage.evaluate(() => personnelInput === document.activeElement && personnelInput.isConnected && personnelInput.checked));
  assert.equal(await personnelPage.locator('.career-history').textContent(), career);
  assert.deepEqual(errors, []); await personnelContext.close();
  console.log('PASS: all applicant areas and prior careers, stable first impressions after hiring/reload, both company types, mobile layouts and live twelve-month reveal without losing input focus.');

  {
    const priority = createGame(Date.now(), 91); priority.entities.private.cash = 200000;
    foundCompany(priority, 'holding'); transfer(priority, 'private', 'holding', 160000);
    foundCompany(priority, 'insurance'); transfer(priority, 'holding', 'insurance', 80000);
    const c = priority.operations.companies.insurance, template = c.tasks.find(t => t.kind === 'prospect');
    c.tasks = Array.from({ length: 40 }, (_, index) => ({ ...structuredClone(template), id: priority.serial++, name: `Anfrage ${index + 1}` }));
    const applicant = c.candidates.find(e => e.rank === 'employee'), lead = c.candidates.find(e => e.rank === 'lead');
    hireEmployee(priority, 'insurance', applicant.id); hireEmployee(priority, 'insurance', lead.id);
    const worker = c.staff.find(e => e.id === applicant.id), interrupted = c.tasks[0];
    setWorkAreas(priority, 'insurance', worker.id, ['marketing', 'reinsurance'], ''); worker.knowledge.marketing = 50;
    assignTask(priority, 'insurance', interrupted.id, worker.id); setSupervisor(priority, 'insurance', worker.id, lead.id);
    advanceHours(priority, 1); priority.paused = true; validateSave(priority);
    const renewal = c.tasks.find(t => t.kind === 'reinsurance'); assert.equal(c.tasks.length, 41);
    const priorityContext = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const priorityPage = await priorityContext.newPage(); priorityPage.on('pageerror', error => errors.push(error.message));
    await priorityPage.addInitScript(snapshot => { if (!localStorage.getItem('kapital-save-v1')) { snapshot.lastSeen = Date.now(); localStorage.setItem('kapital-save-v1', JSON.stringify(snapshot)); } }, priority);
    await priorityPage.goto(`http://127.0.0.1:${server.address().port}/`);
    const openPriorityDesk = async () => { await priorityPage.locator('nav [data-view="insurance"]').click(); await priorityPage.locator('main [data-action="workdesk"]').click(); };
    await openPriorityDesk();
    assert.equal(await priorityPage.locator('#workdesk-total').textContent(), '41');
    assert.equal(await priorityPage.locator('#workdesk-tasks .work-task-row').first().getAttribute('data-task-id'), String(renewal.id));
    assert.match(await priorityPage.locator('#workdesk-tasks .work-task-row').first().textContent(), /Höchste Priorität/);
    assert.match(await priorityPage.locator(`[data-task-id="${interrupted.id}"]`).textContent(), /pausiert · noch 24 Spielstunden/);
    for (const width of [320, 390, 430]) {
      await priorityPage.setViewportSize({ width, height: 844 });
      assert.ok(await priorityPage.locator('dialog').evaluate(el => el.scrollWidth <= el.clientWidth));
    }
    await priorityPage.locator('#work-filter-kind').selectOption('reinsurance'); assert.equal(await priorityPage.locator('#workdesk-tasks .work-task-row').count(), 1);
    await priorityPage.reload(); await openPriorityDesk();
    assert.equal(await priorityPage.locator('#workdesk-total').textContent(), '41');
    assert.equal(await priorityPage.locator('#workdesk-tasks .work-task-row').first().getAttribute('data-task-id'), String(renewal.id));
    assert.match(await priorityPage.locator(`[data-task-id="${interrupted.id}"]`).textContent(), /pausiert · noch 24 Spielstunden/);
    assert.deepEqual(errors, []); await priorityContext.close();
    console.log('PASS: full 41-item desk loads and reloads, reinsurance stays first with highest priority, paused progress is visible, filters and three mobile layouts work.');
  }
  {
    const desk = createGame(Date.now(), 91); desk.entities.private.cash = 200000; desk.paused = true; desk.speed = 60;
    foundCompany(desk, 'holding'); transfer(desk, 'private', 'holding', 160000);
    foundCompany(desk, 'bank'); foundCompany(desk, 'insurance'); transfer(desk, 'holding', 'insurance', 80000);
    desk.insurance.clients = [1, 0, 0]; initialiseOffice(desk, 'insurance', true);
    const company = desk.operations.companies.insurance;
    const [pending, working] = company.tasks.filter(task => task.kind === 'prospect');
    for (const task of [pending, working]) decideTask(desk, 'insurance', task.id, 'approve');
    pending.name = 'Änne <Muster> & Partner'; pending.risk = 1.37;
    working.name = 'Berta Beispiel'; working.risk = .85;
    const clerk = company.candidates.find(e => e.rank === 'employee' && e.areas.includes('contracts'));
    hireEmployee(desk, 'insurance', clerk.id); assignTask(desk, 'insurance', working.id, clerk.id); working.remaining = 40;
    const prepared = { ...working, id: desk.serial++, name: 'Vorbereitete Anfrage', status: 'review', remaining: 0 };
    const deferred = { ...prepared, id: desk.serial++, name: 'Zurückgestellte Anfrage', escalated: true, escalationReason: 'Wartet auf deine Entscheidung.' };
    company.tasks.push(prepared, deferred);
    const renewalId = requestRenewal(desk, 'insurance', company.contracts[0].id); takeTask(desk, 'insurance', renewalId);
    planCampaign(desk, 'insurance', { channel: 'local', budget: 100, months: 1, segment: -1 }); validateSave(desk);
    const deskContext = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const deskPage = await deskContext.newPage(); deskPage.on('pageerror', error => errors.push(error.message));
    await deskPage.addInitScript(snapshot => {
      if (!localStorage.getItem('kapital-save-v1')) { snapshot.lastSeen = Date.now(); localStorage.setItem('kapital-save-v1', JSON.stringify(snapshot)); }
    }, desk);
    await deskPage.goto(`http://127.0.0.1:${server.address().port}/`);
    const closeDesk = () => deskPage.locator('dialog [data-action="close"]').click();
    const openDesk = async owner => {
      await deskPage.locator(`nav [data-view="${owner}"]`).click();
      await deskPage.locator('main [data-action="workdesk"]').click();
    };
    const cards = deskPage.locator('#workdesk-tasks .work-task-row');
    const card = id => deskPage.locator(`#workdesk-tasks [data-task-id="${id}"]`);
    const deskSave = () => deskPage.evaluate(() => JSON.parse(localStorage.getItem('kapital-save-v1')));
    await openDesk('insurance'); assert.equal(await cards.count(), 6);
    assert.match(await card(pending.id).locator('.work-risk').textContent(), /137\s*% des Durchschnitts/);
    assert.match(await card(working.id).locator('.work-risk').textContent(), /85\s*% des Durchschnitts/);
    assert.ok((await card(pending.id).locator('.decision-row').innerText()).includes(pending.name));
    assert.equal(await card(working.id).locator('[data-action="work-reject"]').isDisabled(), true);
    assert.equal(await deskPage.locator('#workdesk-tasks button button').count(), 0);
    for (const [status, count] of [['pending', 2], ['working', 1], ['review', 1], ['owner', 1], ['escalated', 1]]) {
      await deskPage.locator('#work-filter-status').selectOption(status); assert.equal(await cards.count(), count);
    }
    await deskPage.locator('#work-filter-status').selectOption('all');
    await deskPage.locator('#work-filter-kind').selectOption('policy'); assert.equal(await cards.count(), 4);
    await deskPage.locator('#work-filter-query').fill('  ÄNNE  '); assert.equal(await cards.count(), 1);
    await card(pending.id).locator('[data-action="work-task"]').scrollIntoViewIfNeeded();
    const deskScroll = await sheetScroll(deskPage); assert.ok(deskScroll > 200);
    await card(pending.id).locator('[data-action="work-task"]').click();
    await assertSheetScroll(deskPage, 0, 'A new task opens at its own start');
    assert.equal(await deskPage.locator('#sheet-title').textContent(), pending.name);
    assert.match(await deskPage.locator('.sheet-body > .sheet-note').first().textContent(), /137\s*% des Durchschnitts/);
    await deskPage.locator('dialog [data-action="workdesk"]').click();
    await assertSheetScroll(deskPage, deskScroll, 'Returning from a task restores the desk position after its list is filled');
    assert.equal(await deskPage.locator('#work-filter-query').inputValue(), '  ÄNNE  ');
    assert.equal(await deskPage.locator('#work-filter-kind').inputValue(), 'policy');
    await deskPage.locator('#work-filter-query').fill('niemand'); assert.equal(await cards.count(), 0);
    assert.match(await deskPage.locator('#workdesk-tasks').textContent(), /Keine Vorgänge passen/);
    await deskPage.locator('#work-filter-query').fill('  ÄNNE  ');
    for (const width of [320, 390, 430]) {
      await deskPage.setViewportSize({ width, height: 844 });
      assert.ok(await deskPage.locator('dialog').evaluate(el => el.scrollWidth <= el.clientWidth), 'Filtered workdesk fits mobile width');
    }
    if (process.env.WORKDESK_SCREENSHOT) {
      await deskPage.locator('#workdesk-filters').evaluate(el => el.scrollIntoView());
      await deskPage.screenshot({ path: process.env.WORKDESK_SCREENSHOT });
    }
    await closeDesk(); await openDesk('bank');
    assert.equal(await deskPage.locator('#work-filter-kind').inputValue(), 'all');
    assert.equal(await deskPage.locator('#work-filter-query').inputValue(), '');
    assert.equal(await deskPage.locator('#work-filter-kind option[value="policy"]').count(), 0);
    await deskPage.locator('#work-filter-kind').selectOption('board_loan'); assert.equal(await cards.count(), 1);
    assert.equal(await deskPage.locator('#workdesk-tasks .work-risk').count(), 0);
    await closeDesk(); await openDesk('insurance');
    assert.equal(await deskPage.locator('#work-filter-kind').inputValue(), 'policy');
    assert.equal(await deskPage.locator('#work-filter-query').inputValue(), '  ÄNNE  ');
    const beforeReject = await deskSave();
    await card(pending.id).locator('[data-action="work-reject"]').scrollIntoViewIfNeeded();
    const rejectionScroll = await sheetScroll(deskPage); assert.ok(rejectionScroll > 200);
    await deskPage.evaluate(() => { window.deskFilters = document.querySelector('#workdesk-filters'); });
    await card(pending.id).locator('[data-action="work-reject"]').click();
    await assertSheetScroll(deskPage, rejectionScroll, 'Direct rejection retains the current desk position');
    assert.ok(await deskPage.evaluate(() => deskFilters === document.querySelector('#workdesk-filters') && deskFilters.isConnected));
    const afterReject = await deskSave();
    assert.equal(afterReject.operations.companies.insurance.tasks.some(t => t.id === pending.id), false);
    assert.equal(afterReject.operations.companies.insurance.tasks.length, company.tasks.length - 1);
    assert.deepEqual(afterReject.operations.companies.insurance.contracts, beforeReject.operations.companies.insurance.contracts);
    assert.equal(afterReject.entities.insurance.cash, beforeReject.entities.insurance.cash); validateSave(afterReject);
    assert.equal(await cards.count(), 0); assert.equal(await deskPage.locator('#work-filter-kind').inputValue(), 'policy');
    await deskPage.locator('[data-action="work-filter-reset"]').click(); assert.equal(await cards.count(), 5);
    await deskPage.locator('#work-filter-status').selectOption('owner'); assert.equal(await cards.count(), 1);
    await card(renewalId).locator('[data-action="work-reject"]').click();
    const afterRenewal = await deskSave();
    assert.equal(afterRenewal.operations.companies.insurance.contracts[0].status, 'closed');
    assert.equal(afterRenewal.insurance.clients[0], 0); validateSave(afterRenewal);
    await deskPage.locator('[data-action="work-filter-reset"]').click();
    await deskPage.locator('#work-filter-kind').selectOption('policy');
    await deskPage.locator('#work-filter-status').selectOption('working'); await deskPage.locator('#work-filter-query').fill('Berta');
    await closeDesk(); await deskPage.locator('.clock-bar [data-action="pause"]').click();
    await deskPage.locator('main [data-action="workdesk"]').click(); assert.equal(await cards.count(), 1);
    await deskPage.locator('#work-filter-query').focus();
    await deskPage.evaluate(() => { window.deskSearch = document.activeElement; });
    await deskPage.waitForFunction(() => document.querySelector('#workdesk-count')?.textContent.startsWith('0 von'), undefined, { timeout: 15000 });
    assert.ok(await deskPage.evaluate(() => deskSearch === document.activeElement && deskSearch.isConnected && deskSearch.value === 'Berta'));
    assert.equal(await deskPage.locator('#work-filter-kind').inputValue(), 'policy');
    assert.equal(await deskPage.locator('#work-filter-status').inputValue(), 'working');
    await deskPage.locator('#work-filter-status').selectOption('escalated'); assert.equal(await cards.count(), 1);
    assert.equal(await card(working.id).locator('[data-action="work-reject"]').isEnabled(), true);
    assert.deepEqual(errors, []); await deskContext.close();
    console.log('PASS: combined workdesk filters and search, per-company navigation, customer risk in previews, direct rejections and renewals, retained scroll positions after actions and navigation, mobile layouts and live filtering without losing focus.');
  }
  {
    const personal = createGame(Date.now()); advanceHours(personal, 1620);
    startPersonalCourse(personal, 'communication'); advanceHours(personal, 504); personal.paused = true; personal.speed = 60;
    const personalContext = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const p = await personalContext.newPage(); p.on('pageerror', error => errors.push(error.message));
    await p.addInitScript(snapshot => {
      if (!localStorage.getItem('kapital-save-v1')) { snapshot.lastSeen = Date.now(); localStorage.setItem('kapital-save-v1', JSON.stringify(snapshot)); }
    }, personal);
    await p.goto(`http://127.0.0.1:${server.address().port}/`);
    const close = () => p.locator('dialog [data-action="close"]').click();
    const save = () => p.evaluate(() => JSON.parse(localStorage.getItem('kapital-save-v1')));
    const openCareer = async () => { await p.locator('main [data-action="private"]').first().click(); await p.locator('dialog [data-action="personal"]').click(); };
    const mobileLayouts = async () => {
      for (const width of [320, 390, 430]) {
        await p.setViewportSize({ width, height: 844 });
        assert.ok(await p.locator('dialog').evaluate(el => el.scrollWidth <= el.clientWidth), 'Personal development fits mobile width');
      }
    };
    await openCareer(); assert.match(await p.locator('#personal-training-status').textContent(), /Gespräche & Verhandlung/);
    assert.equal(await p.locator('[data-action="personal-negotiate"]').isDisabled(), true); await mobileLayouts();
    await p.locator('[data-action="personal-jobs"]').first().click();
    assert.equal(await p.locator('[data-action="personal-job"][data-id="advisor"]').isDisabled(), true);
    assert.equal(await p.locator('[data-personal-job]').count(), 6); await mobileLayouts();
    await p.locator('[data-action="personal-courses"]').first().click();
    assert.equal(await p.locator('[data-personal-course]').count(), 4);
    assert.equal(await p.locator('[data-action="personal-train"][data-id="expertise"]').isDisabled(), true); await mobileLayouts();
    await close(); await p.locator('.clock-bar [data-action="pause"]').click(); await openCareer();
    await p.locator('#personal-mode').focus();
    await p.evaluate(() => { window.personalModeInput = document.activeElement; });
    await p.waitForFunction(() => document.querySelector('#personal-training-status')?.textContent.includes('Aktuell kein Kurs'), undefined, { timeout: 15000 });
    await p.waitForFunction(() => !document.querySelector('[data-action="personal-negotiate"]').disabled);
    assert.ok(await p.evaluate(() => personalModeInput === document.activeElement && personalModeInput.isConnected));
    await close(); await p.locator('.clock-bar [data-action="pause"]').click(); await openCareer();
    await p.locator('[data-action="personal-negotiate"]').click();
    assert.ok((await save()).jobIncome > 2400); assert.equal(await p.locator('[data-action="personal-negotiate"]').isDisabled(), true);
    await p.locator('[data-action="personal-courses"]').first().click(); const before = (await save()).entities.private.cash;
    await p.locator('[data-action="personal-train"][data-id="expertise"]').click();
    assert.equal((await save()).entities.private.cash, before - 900);
    assert.equal((await save()).career.development.training.courseId, 'expertise');
    await p.locator('[data-action="personal-jobs"]').first().click();
    assert.equal(await p.locator('[data-action="personal-job"][data-id="advisor"]').isEnabled(), true);
    await p.locator('[data-action="personal-job"][data-id="advisor"]').click();
    assert.equal((await save()).jobIncome, 3000); assert.equal((await save()).career.development.role, 'advisor');
    await p.locator('[data-action="personal"]').click();
    await p.locator('#personal-mode').selectOption('part'); await p.locator('#personal-mode-form button[type="submit"]').click();
    assert.equal((await save()).jobIncome, 1500); assert.match(await p.locator('#personal-training-status').textContent(), /480 Spielstunden/);
    await mobileLayouts();
    if (process.env.PERSONAL_SCREENSHOT) { await p.setViewportSize({ width: 390, height: 844 }); await p.locator('dialog').evaluate(el => { el.scrollTop = 0; }); await p.screenshot({ path: process.env.PERSONAL_SCREENSHOT }); }
    await p.locator('dialog [data-action="private"]').click();
    assert.match(await p.locator('#life-job option[value="full"]').textContent(), /3\.000/);
    assert.match(await p.locator('#life-job option[value="part"]').textContent(), /1\.500/);
    await p.reload(); await openCareer();
    assert.equal(await p.locator('#personal-mode').inputValue(), 'part');
    assert.match(await p.locator('#personal-training-status').textContent(), /Finanzwissen & Analyse/);
    assert.equal((await save()).career.development.completed, 1); validateSave(await save());
    assert.deepEqual(errors, []); await personalContext.close();
    console.log('PASS: personal career navigation, job requirements, study completion and salary eligibility without losing focus, course payment, job change, part-time pay, mobile layouts and reload persistence.');
  }
  {
    const reportContext = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const p = await reportContext.newPage(); p.on('pageerror', error => errors.push(error.message));
    const snapshot = createGame(); snapshot.entities.private.cash = 1000000;
    foundCompany(snapshot, 'holding'); transfer(snapshot, 'private', 'holding', 800000);
    foundCompany(snapshot, 'bank'); foundCompany(snapshot, 'insurance');
    transfer(snapshot, 'holding', 'bank', 180000); transfer(snapshot, 'holding', 'insurance', 90000);
    for (const [id, value] of [['bank', 10000], ['insurance', 5000], ['holding', 12000]]) setDistributionPolicy(snapshot, id, { enabled: true, mode: 'fixed', value });
    advanceHours(snapshot, 720); transfer(snapshot, 'holding', 'private', 1000); snapshot.paused = true;
    await reportContext.addInitScript(s => {
      if (!localStorage.getItem('kapital-save-v1')) { s.lastSeen = Date.now(); localStorage.setItem('kapital-save-v1', JSON.stringify(s)); }
    }, snapshot);
    await p.goto(`http://127.0.0.1:${server.address().port}/`);
    await p.locator('nav [data-view="holding"]').click(); await p.locator('main [data-action="report"]').click();
    const reportRow = label => p.locator('dialog .data-row').filter({ has: p.getByText(label, { exact: true }) }).locator('strong');
    const checkLayouts = async () => {
      for (const width of [320, 390, 430]) {
        await p.setViewportSize({ width, height: 844 });
        assert.ok(await p.locator('dialog').evaluate(el => el.scrollWidth <= el.clientWidth), `Report fits ${width}px`);
      }
    };
    assert.equal(await p.locator('#sheet-title').textContent(), 'Holding · Bilanz');
    assert.match(await reportRow('Bank → Holding (netto)').textContent(), /9\.800,00/);
    assert.match(await reportRow('Versicherung → Holding (netto)').textContent(), /4\.900,00/);
    assert.match(await reportRow('An Privat ausgeschüttet (netto)').textContent(), /−9\.000,00/);
    assert.match(await reportRow('Ausschüttungssteuer abgeführt').textContent(), /−3\.000,00/);
    assert.match(await p.locator('dialog').textContent(), /Brutto ausgeschüttet:.*12\.000,00/s);
    assert.equal(await p.locator('dialog h2').filter({ hasText: 'Gewinn & Verlust' }).count(), 1);
    assert.equal(await p.locator('dialog h2').filter({ hasText: 'Vermögen & Verbindlichkeiten' }).count(), 1);
    const finalCash = await reportRow('Kasse am Monatsende').textContent();
    await checkLayouts();
    if (process.env.REPORT_SCREENSHOT) { await p.setViewportSize({ width: 390, height: 844 }); await p.locator('dialog').evaluate(el => { el.scrollTop = 0; }); await p.screenshot({ path: process.env.REPORT_SCREENSHOT }); }
    await p.locator('.report-periods [data-period="current"]').click();
    assert.match(await reportRow('An Privat ausgeschüttet (netto)').textContent(), /−750,00/);
    assert.match(await reportRow('Ausschüttungssteuer abgeführt').textContent(), /−250,00/);
    await p.locator('.report-owners [data-owner="private"]').click();
    assert.match(await reportRow('Holding → Privat (netto)').textContent(), /750,00/);
    await checkLayouts();
    await p.locator('.report-periods [data-period="last"]').click();
    assert.match(await reportRow('Holding → Privat (netto)').textContent(), /9\.000,00/);
    for (const owner of ['bank', 'insurance']) { await p.locator(`.report-owners [data-owner="${owner}"]`).click(); await checkLayouts(); }
    await p.reload(); await p.locator('nav [data-view="holding"]').click(); await p.locator('main [data-action="report"]').click();
    assert.equal(await reportRow('Kasse am Monatsende').textContent(), finalCash);
    await p.locator('dialog [data-action="close"]').click(); await p.locator('nav [data-view="overview"]').click();
    await p.locator('.strategy-card[data-action="private"]').click();
    await p.locator('dialog [data-action="report"][data-owner="private"]').click();
    assert.equal(await p.locator('#sheet-title').textContent(), 'Privat · Bilanz');
    await reportContext.close();

    const legacyContext = await browser.newContext({ viewport: { width: 320, height: 844 }, isMobile: true, hasTouch: true });
    const legacy = structuredClone(snapshot); legacy.version = 8; legacy.hour = 800;
    for (const owner of ['private', 'holding', 'bank', 'insurance']) { delete legacy.report[owner].cashFlow; delete legacy.lastReport.rows[owner].cashFlow; delete legacy.lastReport.rows[owner].balance; }
    await legacyContext.addInitScript(s => { s.lastSeen = Date.now(); localStorage.setItem('kapital-save-v1', JSON.stringify(s)); }, legacy);
    const lp = await legacyContext.newPage(); lp.on('pageerror', error => errors.push(error.message));
    await lp.goto(`http://127.0.0.1:${server.address().port}/`);
    await lp.locator('nav [data-view="holding"]').click(); await lp.locator('main [data-action="report"]').click();
    assert.match(await lp.locator('dialog .warning').textContent(), /älteren Abschluss/);
    await lp.locator('.report-periods [data-period="current"]').click();
    assert.match(await lp.locator('dialog .warning').textContent(), /erst ab Übernahme/);
    assert.match(await lp.locator('dialog').textContent(), /noch keine Geldbewegungen/);
    assert.deepEqual(errors, []); await legacyContext.close();
    console.log('PASS: distributions, tax and cash reconciliation in all four reports; current and closed periods, private entry, mobile layouts, frozen month-end balances and honest legacy-save migration.');
  }
} finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
}
