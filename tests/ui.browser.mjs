import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { createGame, foundCompany, transfer, buyAsset, hireEmployee, setWorkAreas, setSupervisor, setManagerPolicy, decideTask, advanceHours } from '../engine.js';
import { initialiseOffice } from '../operations.js';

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
  await controlPage.locator('#manager-policy-form button[type="submit"]').click();
  let policy = (await controlSave()).operations.companies.insurance.staff.find(e => e.id === ceo.id).policy;
  assert.equal(policy.underwritingRules[1].minSolvency, 1.8); assert.equal(policy.underwritingRules[2].price, 1.3);
  assert.equal(policy.autoClaimFunding, true); assert.equal(policy.autoReinvest, true); assert.equal(policy.repeatInvestments, false);
  assert.equal(policy.liquidityReserve, 2000); await controlClose();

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
  await applicantCard.locator('[data-action="work-hire"]').click();
  await personnelPage.locator(`[data-action="work-person"][data-id="${applicant.id}"]`).click();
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
} finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
}
