import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, foundCompany, transfer, advanceHours, catchUp, wealth, equity, available, validateSave, bankStats, setLife, careerStats, privateCosts, buyHome, sellAsset, hireExecutive, dismissExecutive, payroll, configureProduct, setDelegation, applicationPreview, applicationAssessment, decideApplication, reviewApplication, resolveCreditCrisis, drawFunding, repayFunding, fundingStats, HOUR_MS } from '../engine.js';
const near = (a, b, tolerance = .01) => assert.ok(Math.abs(a - b) < tolerance, `${a} ≠ ${b}`);
function group(seed = 193781) {
  const s = createGame(0, seed); s.entities.private.cash = 100000;
  foundCompany(s, 'holding'); transfer(s, 'private', 'holding', 75000); foundCompany(s, 'bank');
  return s;
}
function willingApplication(s) {
  const a = s.board.applications[0]; a.maxRate = .3; a.security = true; return a;
}
test('v2 migration preserves balances and does not impose payroll or financing', () => {
  const s = group(); s.version = 2;
  delete s.career; delete s.management; delete s.financing; delete s.board;
  const before = structuredClone(s), restored = validateSave(s);
  assert.deepEqual(s, before); near(wealth(restored), wealth(before));
  assert.equal(restored.version, 6); assert.equal(restored.board.applications.length, 1);
  assert.equal(payroll(restored), 0); assert.equal(restored.financing.notes.length, 0);
  assert.equal(restored.jobIncome, 2400); assert.equal(restored.management.policy.autoCredit, false);
});
test('independence excludes job income and needs six funded months plus private reserves', () => {
  const employed = createGame(0); advanceHours(employed, 6 * 720);
  near(careerStats(employed).independentIncome, 0); assert.equal(careerStats(employed).freedom, false);
  const s = group(); setLife(s, 'job', 'independent'); setLife(s, 'salary', 3000);
  advanceHours(s, 5 * 720); assert.equal(careerStats(s).freedom, false);
  advanceHours(s, 720); assert.equal(careerStats(s).freedom, true); assert.ok(s.career.milestones.includes('freedom'));
  s.entities.private.cash = 100; assert.equal(careerStats(s).freedom, false);
  setLife(s, 'job', 'part'); assert.equal(s.jobIncome, 1200);
});
test('a home is a single non-rental asset with real fees and ongoing commitments', () => {
  const s = createGame(0); s.entities.private.cash = 200000;
  const before = wealth(s); buyHome(s); near(wealth(s), before - 3000);
  assert.equal(privateCosts(s), 1750); assert.equal(s.entities.private.assets[0].rent, 0);
  const snapshot = structuredClone(s); assert.throws(() => buyHome(s)); assert.deepEqual(s, snapshot);
  sellAsset(s, 'private', s.entities.private.assets[0].id); assert.equal(privateCosts(s), 1500);
});
test('leadership has one person per role, reserve requirements, and explicit delegation ownership', () => {
  const s = group(); hireExecutive(s, 'lea'); hireExecutive(s, 'mara'); hireExecutive(s, 'nora');
  assert.equal(payroll(s), 360); setDelegation(s, { autoCredit: true, autoDividend: true });
  hireExecutive(s, 'cem'); assert.equal(s.management.team.length, 3); assert.equal(payroll(s), 620);
  dismissExecutive(s, 'cem'); assert.equal(s.management.policy.autoCredit, false);
  dismissExecutive(s, 'nora'); assert.equal(s.management.policy.autoDividend, false);
  assert.throws(() => setDelegation(s, { autoCredit: true }));
  s.entities.holding.cash = 0; const before = structuredClone(s);
  assert.throws(() => hireExecutive(s, 'lea')); assert.deepEqual(s, before);
});
test('unpaid wages are liabilities and expenses, and remain owed after resignation', () => {
  const s = group(); hireExecutive(s, 'lea'); s.entities.holding.cash = 0;
  const before = equity(s, 'holding'); advanceHours(s, 1);
  near(s.management.arrears, 120 / 720); near(s.entities.holding.debt, s.management.arrears);
  near(equity(s, 'holding'), before - 120 / 720); near(s.report.holding.costs, 120 / 720);
  advanceHours(s, 4 * 720); assert.equal(s.management.team.length, 0); assert.ok(s.management.arrears > 0);
  const owed = s.management.arrears; transfer(s, 'private', 'holding', 2000); advanceHours(s, 720);
  assert.ok(s.management.arrears < owed); validateSave(s);
});
test('credit approval creates a real amortizing loan and conserves wealth except for earned fees', () => {
  const s = group(), a = willingApplication(s), before = wealth(s), cash = s.entities.bank.cash;
  const preview = applicationPreview(s, a.id); assert.equal(decideApplication(s, a.id, 'standard'), 'approved');
  near(s.entities.bank.cash, cash - a.amount + a.amount * .006); near(wealth(s), before + a.amount * .006);
  const loan = s.bank.loans.find(l => l.caseId === a.id), rate = loan.rate; advanceHours(s, 1);
  assert.ok(loan.amount < a.amount); assert.equal(loan.rate, rate);
  assert.ok(preview.capitalRatio >= .145 && preview.liquidity >= 1);
  assert.equal(s.board.relationships[a.borrowerId], 1); validateSave(s);
});
test('unaffordable credit and duplicate decisions cannot mutate balances', () => {
  const s = group(), a = willingApplication(s); s.entities.bank.cash = 1000;
  const before = structuredClone(s); assert.throws(() => decideApplication(s, a.id, 'standard')); assert.deepEqual(s, before);
  decideApplication(s, a.id, 'reject'); const rejected = structuredClone(s);
  assert.throws(() => decideApplication(s, a.id, 'standard')); assert.deepEqual(s, rejected);
});
test('collateral trades price for risk; losing a counteroffer changes only relationships and the rival', () => {
  const s = group(), a = willingApplication(s);
  const standard = applicationPreview(s, a.id), secured = applicationPreview(s, a.id, 'secured');
  assert.ok(secured.pd < standard.pd && secured.weight < standard.weight && secured.rate < standard.rate);
  a.maxRate = a.rate; const before = wealth(s); assert.equal(decideApplication(s, a.id, 'premium'), 'lost');
  near(wealth(s), before); assert.equal(s.board.rivals.find(r => r.id === a.rivalId).won, 1);
  assert.equal(s.board.relationships[a.borrowerId], -1);
});
test('paid diligence narrows uncertainty and cannot be charged twice', () => {
  const s = group(), a = willingApplication(s), first = applicationAssessment(s, a.id), before = wealth(s);
  reviewApplication(s, a.id); const reviewed = applicationAssessment(s, a.id);
  assert.ok(reviewed.high - reviewed.low < first.high - first.low); near(wealth(s), before - first.reviewCost);
  const snapshot = structuredClone(s); assert.throws(() => reviewApplication(s, a.id)); assert.deepEqual(s, snapshot);
});
test('manual cases remain available offline while delegation honors amount and risk limits', () => {
  const s = group(), firstId = s.board.applications[0].id; advanceHours(s, 12 * 720);
  assert.equal(s.board.applications.length, 3); assert.ok(s.board.applications.some(a => a.id === firstId));
  const delegated = group(); hireExecutive(delegated, 'lea');
  setDelegation(delegated, { autoCredit: true, maxLoan: 0, maxPd: .2 }); advanceHours(delegated, 720);
  assert.equal(delegated.board.decisions.length, 0);
  for (const a of delegated.board.applications) { a.pd = .005; a.signal = .005; a.maxRate = .3; }
  setDelegation(delegated, { maxLoan: 20000, maxPd: .1, minCapital: .145, minLiquidity: 1 }); advanceHours(delegated, 720);
  assert.ok(delegated.board.decisions.some(d => d.outcome === 'approved')); validateSave(delegated); validateSave(s);
});
test('product choices and risk staff affect future standard cohorts without repricing the old book', () => {
  const s = group(); s.operations.companies.bank.manual = false; s.operations.companies.bank.contracts = []; s.operations.companies.bank.tasks = []; advanceHours(s, 1); const old = s.bank.loans.at(-1), oldRate = old.rate, oldPd = old.pd;
  hireExecutive(s, 'mara'); configureProduct(s, { name: 'Sicheres Wohnen', segment: 'property', term: 120, collateral: .7 });
  advanceHours(s, 1); const loan = s.bank.loans.at(-1);
  assert.equal(old.rate, oldRate); assert.equal(old.pd, oldPd); assert.equal(loan.productName, 'Sicheres Wohnen');
  assert.equal(loan.initialTerm, 120); assert.ok(loan.pd < oldPd); validateSave(s);
});
test('crises pause payments; liquidation, restructuring and rescue recognize the correct economic costs', () => {
  for (const choice of ['liquidate', 'restructure', 'rescue']) {
    const s = group(), a = willingApplication(s); decideApplication(s, a.id, 'standard');
    const l = s.bank.loans.find(l => l.caseId === a.id); l.distressed = true;
    const principal = l.amount, term = l.remaining; advanceHours(s, 12); near(l.amount, principal); assert.equal(l.remaining, term);
    const before = wealth(s), recovery = principal * Math.min(.85, .2 + l.collateral * .7);
    resolveCreditCrisis(s, l.caseId, choice);
    near(wealth(s), before - (choice === 'liquidate' ? principal - recovery : choice === 'restructure' ? principal * .15 : 0));
    if (choice === 'liquidate') assert.ok(!s.bank.loans.includes(l)); else assert.ok(l.rescued && !l.distressed);
    validateSave(s);
  }
});
test('funding creates matching debt and cash; only fees and interest reduce wealth', () => {
  const s = group(), before = wealth(s); drawFunding(s, 20000, 'fixed');
  near(wealth(s), before - 200); near(s.entities.holding.debt, 20000);
  const note = s.financing.notes[0], interest = note.balance * note.rate / 8640;
  advanceHours(s, 1); near(s.report.holding.interest, interest); assert.ok(note.balance < 20000);
  near(s.entities.holding.debt, note.balance); near(fundingStats(s).reserve, fundingStats(s).monthly * 3);
  const snapshot = structuredClone(s); assert.throws(() => transfer(s, 'holding', 'private', available(s, 'holding') + 1)); assert.deepEqual(s, snapshot);
  const capital = wealth(s); repayFunding(s, note.id); near(wealth(s), capital); near(s.entities.holding.debt, 0); validateSave(s);
});
test('variable funding reprices and overdue maturity remains bounded until cash arrives', () => {
  const fixed = group(), variable = group(); drawFunding(fixed, 10000, 'fixed'); drawFunding(variable, 10000, 'floating');
  const payment = fundingStats(fixed).monthly, floatPayment = fundingStats(variable).monthly;
  fixed.macro.rate += .02; variable.macro.rate += .02;
  near(fundingStats(fixed).monthly, payment); assert.ok(fundingStats(variable).monthly > floatPayment);
  fixed.entities.holding.cash = 0; fixed.financing.notes[0].remaining = 1; advanceHours(fixed, 48);
  assert.equal(fundingStats(fixed).overdue, true); assert.equal(available(fixed, 'holding'), 0);
  assert.ok(fixed.financing.notes[0].arrears <= fixed.financing.notes[0].balance); validateSave(fixed);
  transfer(fixed, 'private', 'holding', 12000); advanceHours(fixed, 1);
  assert.equal(fixed.financing.notes.length, 0); near(fixed.entities.holding.debt, 0);
});
test('holding liabilities remain counted after borrowed cash is invested in a subsidiary', () => {
  const s = group(); drawFunding(s, 20000, 'fixed'); const before = wealth(s);
  transfer(s, 'holding', 'bank', 60000);
  assert.ok(equity(s, 'holding') < 0); near(wealth(s), before);
  near(fundingStats(s).capital, equity(s, 'holding') + equity(s, 'bank'));
  near(fundingStats(s).limit, fundingStats(s).capital * .6 - s.entities.holding.debt); validateSave(s);
});
test('online and offline strategies are identical including payroll, debt and automatic decisions', () => {
  const a = group(); hireExecutive(a, 'lea'); hireExecutive(a, 'mara'); hireExecutive(a, 'nora');
  drawFunding(a, 10000, 'floating'); setLife(a, 'job', 'independent'); setLife(a, 'salary', 1700);
  setDelegation(a, { autoCredit: true, autoDividend: true, maxLoan: 10000, maxPd: .08 }); const b = structuredClone(a);
  for (let hour = 1; hour <= 1440; hour++) catchUp(a, HOUR_MS * hour);
  catchUp(b, HOUR_MS * 1440); assert.deepEqual(a, b); validateSave(a);
});
test('save validation rejects broken strategic state and duplicated commitments', () => {
  for (const corrupt of [
    s => { s.career.lifestyle = 99; },
    s => { s.board.applications[0].pd = NaN; },
    s => { s.board.applications.push(structuredClone(s.board.applications[0])); },
    s => { s.management.policy.autoCredit = true; },
    s => { s.management.team = [{ id: 'unknown', joined: 0, experience: 0 }]; },
    s => { drawFunding(s, 10000, 'fixed'); s.entities.holding.debt = 0; },
  ]) { const s = group(); corrupt(s); assert.throws(() => validateSave(s)); }
});
