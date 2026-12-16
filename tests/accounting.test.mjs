import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, OWNERS, VERSION, HOUR_MS, foundCompany, transfer, advanceHours, catchUp, validateSave, balanceSheet, equity, buyAsset, sellAsset, buyHome, drawFunding, repayFunding, decideApplication, decideTask, resolveCreditCrisis, setDistributionPolicy, hireExecutive, setDelegation, setLife } from '../engine.js';
import { cashFlowTotal } from '../accounting.js';
import { registerClaim } from '../operations.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < .00001, `${a} ≠ ${b}`);
function group() {
  const s = createGame(0); s.entities.private.cash = 1000000;
  foundCompany(s, 'holding'); transfer(s, 'private', 'holding', 800000);
  foundCompany(s, 'bank'); foundCompany(s, 'insurance');
  transfer(s, 'holding', 'bank', 180000); transfer(s, 'holding', 'insurance', 90000);
  return s;
}
function reconcile(s, report = s.report) {
  for (const id of OWNERS) {
    const r = report[id], b = r.balance || balanceSheet(s, id), flow = r.cashFlow;
    near((flow.openingCash ?? b.cash) + cashFlowTotal(flow), b.cash);
    near(b.assets - b.liabilities, b.equity);
    if (report === s.report) near(b.equity, equity(s, id));
  }
}

test('capital transfers, founding and manual distributions reconcile every account without double counting tax', () => {
  const s = group();
  transfer(s, 'bank', 'holding', 10000);
  transfer(s, 'insurance', 'holding', 5000);
  transfer(s, 'holding', 'private', 12000);
  assert.equal(s.report.bank.cashFlow.entries.distributionToHolding, -9800);
  assert.equal(s.report.bank.cashFlow.entries.distributionTax, -200);
  assert.equal(s.report.insurance.cashFlow.entries.distributionToHolding, -4900);
  assert.equal(s.report.holding.cashFlow.entries.distributionFromBank, 9800);
  assert.equal(s.report.holding.cashFlow.entries.distributionFromInsurance, 4900);
  assert.equal(s.report.holding.cashFlow.entries.distributionToPrivate, -9000);
  assert.equal(s.report.holding.cashFlow.entries.distributionTax, -3000);
  assert.equal(s.report.private.cashFlow.entries.distributionFromHolding, 9000);
  assert.equal(s.report.holding.income, 0); assert.equal(s.report.private.income, 0);
  near(OWNERS.reduce((total, id) => total + cashFlowTotal(s.report[id].cashFlow), 0), -500 - 3300);
  reconcile(s); assert.deepEqual(validateSave(s), s);
});

test('same-close recurring distributions and taxes belong to the saved month and new movements stay separate', () => {
  const s = group();
  for (const [id, value] of [['bank', 10000], ['insurance', 5000], ['holding', 12000]]) setDistributionPolicy(s, id, { enabled: true, mode: 'fixed', value });
  advanceHours(s, 720);
  const closed = structuredClone(s.lastReport);
  reconcile(s, closed.rows);
  assert.equal(closed.rows.holding.cashFlow.entries.distributionFromBank, 9800);
  assert.equal(closed.rows.private.cashFlow.entries.distributionFromHolding, 9000);
  assert.equal(closed.rows.holding.cashFlow.entries.distributionTax, -3000);
  for (const id of OWNERS) { assert.equal(s.report[id].cashFlow.sinceHour, 720); assert.equal(s.report[id].cashFlow.openingCash, null); }
  transfer(s, 'holding', 'private', 1000); advanceHours(s, 1);
  assert.deepEqual(s.lastReport, closed); reconcile(s);
  near(s.report.private.cashFlow.openingCash, closed.rows.private.balance.cash);
  assert.deepEqual(validateSave(s), s);
});

test('asset purchases, sale proceeds and fees are separate from realized gains', () => {
  const s = group(), a = buyAsset(s, 'holding', 'bund', 10000);
  near(s.report.holding.cashFlow.entries.assetPurchases, -a.cost);
  near(s.report.holding.cashFlow.entries.costs, -a.cost * .002);
  s.macro.rate += .01;
  const proceeds = sellAsset(s, 'holding', a.id), r = s.report.holding;
  near(r.cashFlow.entries.assetSales * .998, proceeds);
  near(r.investment, r.cashFlow.entries.assetSales - a.cost);
  buyHome(s); near(s.report.private.cashFlow.entries.assetPurchases, -120000);
  reconcile(s); validateSave(s);
});

test('the treasury executive distribution closes in the same month and can fund a private payout', () => {
  const s = group(); hireExecutive(s, 'nora'); setDelegation(s, { autoDividend: true });
  setDistributionPolicy(s, 'holding', { enabled: true, mode: 'profit', value: 50 });
  advanceHours(s, 720);
  const rows = s.lastReport.rows, paid = -rows.bank.cashFlow.entries.distributionToHolding;
  assert.ok(paid > 0); near(rows.holding.cashFlow.entries.distributionFromBank, paid);
  near(rows.bank.cashFlow.entries.distributionTax, -paid / .98 * .02);
  assert.equal(s.report.bank.cashFlow.entries.distributionToHolding, undefined);
  near(rows.bank.profit, rows.bank.income + rows.bank.investment - rows.bank.costs - rows.bank.interest - rows.bank.losses - rows.bank.tax);
  reconcile(s, rows); validateSave(s);
});

test('legacy deposit outflows, emergency funding and liquidation remain visible and reconcile', () => {
  const s = createGame(0); s.entities.bank.founded = true; s.entities.bank.cash = 20000;
  s.bank.deposits = 1000000; s.bank.clients = 200; s.bank.policy.depositRate = 0;
  advanceHours(s, 24);
  assert.ok(s.entities.bank.closed);
  assert.ok(s.report.bank.cashFlow.entries.depositsOut < 0);
  assert.ok(s.report.bank.cashFlow.entries.borrowing > 0);
  assert.ok(s.report.bank.cashFlow.entries.closure < 0);
  reconcile(s); validateSave(s);
});

test('bond maturity and project end payments return capital without treating it all as income', () => {
  const s = group(), a = buyAsset(s, 'holding', 'bund', 10000);
  a.remaining = 1;
  s.entities.holding.assets.push({ id: s.serial++, type: 'project', offerId: 'test', name: 'Abschlussprojekt', cost: 1000, bought: 0, term: 1, build: 0, yield: .1, delayed: true });
  s.hour = 719; advanceHours(s, 1);
  const r = s.lastReport.rows.holding;
  near(r.cashFlow.entries.assetRedemptions, 10200);
  assert.ok(r.cashFlow.entries.investmentIncome > 0);
  assert.ok(r.investment < 0); reconcile(s, s.lastReport.rows); validateSave(s);
});

test('borrowing, regular repayments and early settlement do not become operating income or expenses', () => {
  const s = group(); drawFunding(s, 20000, 'fixed');
  assert.equal(s.report.holding.cashFlow.entries.borrowing, 20000);
  assert.equal(s.report.holding.income, 0);
  const note = s.financing.notes[0]; advanceHours(s, 1);
  assert.ok(s.report.holding.cashFlow.entries.debtRepayment < 0);
  near(s.report.holding.cashFlow.entries.interest, -s.report.holding.interest);
  repayFunding(s, note.id); near(s.report.holding.cashFlow.entries.debtRepayment, -20000);
  reconcile(s); validateSave(s);
});

test('accounts and individual loans record customer deposits, disbursements, fees and repayments', () => {
  const s = group(), office = s.operations.companies.bank;
  const prospect = office.tasks.find(t => t.kind === 'prospect');
  Object.assign(prospect, { target: 'account', amount: 5000, rate: .02 });
  decideTask(s, 'bank', prospect.id, 'approve');
  const account = office.tasks.find(t => t.kind === 'account');
  const deposit = account.amount; decideTask(s, 'bank', account.id, 'approve');
  near(s.report.bank.cashFlow.entries.depositsIn, deposit);
  const individual = office.tasks.find(t => t.kind === 'prospect');
  Object.assign(individual, { target: 'loan', amount: 3000, risk: .02, rate: .07, term: 36, collateral: .4 });
  decideTask(s, 'bank', individual.id, 'approve'); decideTask(s, 'bank', individual.id, 'approve');
  const a = s.board.applications[0]; a.maxRate = .3;
  decideApplication(s, a.id, 'standard');
  near(s.report.bank.cashFlow.entries.loansIssued, -a.amount - 3000);
  near(s.report.bank.cashFlow.entries.operatingIncome, (a.amount + 3000) * .006);
  advanceHours(s, 1); assert.ok(s.report.bank.cashFlow.entries.loanRepayments > 0);
  reconcile(s); validateSave(s);
});

test('credit restructuring has no cash flow and liquidation records recovery rather than the loss', () => {
  for (const choice of ['liquidate', 'restructure', 'rescue']) {
    const s = group(), a = s.board.applications[0]; a.maxRate = .3;
    decideApplication(s, a.id, 'standard'); const loan = s.bank.loans[0]; loan.distressed = true;
    const before = cashFlowTotal(s.report.bank.cashFlow), amount = loan.amount;
    const recovery = amount * Math.min(.85, .2 + loan.collateral * .7);
    resolveCreditCrisis(s, loan.caseId, choice);
    near(cashFlowTotal(s.report.bank.cashFlow) - before, choice === 'liquidate' ? recovery : choice === 'rescue' ? -amount * .2 : 0);
    reconcile(s); validateSave(s);
  }
});

test('claim reserves do not pay cash until the separate payout decision', () => {
  const s = group(); s.insurance.reserves += 1000; s.report.insurance.losses += 1000; registerClaim(s, 1000);
  const office = s.operations.companies.insurance, before = cashFlowTotal(s.report.insurance.cashFlow);
  decideTask(s, 'insurance', office.tasks.find(t => t.kind === 'claim_review').id, 'approve');
  near(cashFlowTotal(s.report.insurance.cashFlow), before);
  const claim = office.claims.at(-1), loss = s.report.insurance.losses;
  decideTask(s, 'insurance', office.tasks.find(t => t.kind === 'claim_pay').id, 'approve');
  near(s.report.insurance.cashFlow.entries.claimsPaid, -claim.amount);
  near(s.report.insurance.losses, loss); reconcile(s); validateSave(s);
});

test('job income and paid holding salary stay distinct from unpaid accrued executive wages', () => {
  const s = group(); hireExecutive(s, 'lea'); setLife(s, 'salary', 1000); advanceHours(s, 1);
  near(s.report.private.cashFlow.entries.jobIncome, 2400 / 720);
  near(s.report.private.cashFlow.entries.salaryIncome, 1000 / 720);
  near(s.report.holding.cashFlow.entries.salaryPaid, -1000 / 720);
  reconcile(s);
  const empty = createGame(0); foundCompany(empty, 'holding'); transfer(empty, 'private', 'holding', 360); hireExecutive(empty, 'lea');
  transfer(empty, 'holding', 'private', 360); advanceHours(empty, 1);
  near(empty.report.holding.costs, 120 / 720);
  assert.equal(empty.report.holding.cashFlow.entries.costs, undefined);
  assert.ok(empty.entities.holding.debt > 0);
  reconcile(empty); validateSave(empty);
});

test('v8 migration preserves existing reports and balances while marking missing history honestly', () => {
  const s = group(); advanceHours(s, 800); s.version = 8;
  for (const id of OWNERS) { delete s.report[id].cashFlow; delete s.lastReport.rows[id].cashFlow; delete s.lastReport.rows[id].balance; }
  const before = structuredClone(s), restored = validateSave(s);
  assert.deepEqual(s, before); assert.equal(restored.version, VERSION);
  assert.deepEqual(restored.entities, s.entities);
  for (const id of OWNERS) {
    assert.equal(restored.report[id].cashFlow.sinceHour, 800);
    assert.equal(restored.lastReport.rows[id].cashFlow, null);
    assert.equal(restored.lastReport.rows[id].balance, null);
    for (const key of Object.keys(s.report[id])) assert.equal(restored.report[id][key], s.report[id][key]);
  }
  advanceHours(restored, 640); reconcile(restored, restored.lastReport.rows); validateSave(restored);
  advanceHours(restored, 720); assert.equal(restored.lastReport.rows.holding.cashFlow.sinceHour, 1440);
});

test('cash flows and balance snapshots agree online, offline and after save/reload', () => {
  const a = group(); buyAsset(a, 'holding', 'netz', 10000); drawFunding(a, 10000, 'floating');
  setDistributionPolicy(a, 'bank', { enabled: true, mode: 'fixed', value: 1000 });
  setDistributionPolicy(a, 'holding', { enabled: true, mode: 'fixed', value: 500 });
  let b = validateSave(a);
  for (let hour = 1; hour <= 2160; hour++) {
    catchUp(a, hour * HOUR_MS);
    if (hour % 720 === 0) reconcile(a, a.lastReport.rows);
  }
  catchUp(b, 800 * HOUR_MS); b = validateSave(b); catchUp(b, 2160 * HOUR_MS);
  assert.deepEqual(a, b); reconcile(a); validateSave(a);
});

test('invalid accounting fields are rejected instead of silently losing money history', () => {
  const s = group(); advanceHours(s, 720);
  for (const mutate of [
    x => { delete x.report.bank.cashFlow; },
    x => { x.report.bank.cashFlow.entries.unknown = 100; },
    x => { x.report.bank.cashFlow.openingCash = Infinity; },
    x => { x.lastReport.rows.holding.cashFlow.entries.tax = NaN; },
    x => { x.lastReport.rows.holding.balance.cash = '1000'; },
    x => { x.lastReport.rows.holding.balance = null; },
  ]) { const invalid = structuredClone(s); mutate(invalid); assert.throws(() => validateSave(invalid)); }
});
