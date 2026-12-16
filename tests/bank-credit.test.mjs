import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, foundCompany, transfer, hireEmployee, setWorkAreas, setSupervisor, setManagerPolicy, taskPreview, takeTask, releaseTask, advanceHours, catchUp, HOUR_MS, validateSave, wealth } from '../engine.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-10, `${a} ≠ ${b}`);
function managed(board = false) {
  const s = createGame(0, 91); s.entities.private.cash = 250000;
  foundCompany(s, 'holding'); transfer(s, 'private', 'holding', 200000); foundCompany(s, 'bank'); transfer(s, 'holding', 'bank', 80000);
  const c = s.operations.companies.bank;
  function hire(rank) {
    const applicant = c.candidates.find(e => e.rank === rank);
    hireEmployee(s, 'bank', applicant.id); return c.staff.find(e => e.id === applicant.id);
  }
  const worker = hire('employee'), boss = hire('lead');
  worker.knowledge.contracts = 50;
  setWorkAreas(s, 'bank', worker.id, ['contracts'], ''); setSupervisor(s, 'bank', worker.id, boss.id);
  const task = c.tasks.find(t => t.kind === (board ? 'board_loan' : 'prospect'));
  for (const other of c.tasks) if (other !== task) takeTask(s, 'bank', other.id);
  if (board) Object.assign(s.board.applications[0], { amount: 5000, rate: .08, pd: .08, signal: .08, collateral: .1, reviewed: true, security: true, maxRate: .3 });
  else Object.assign(task, { kind: 'loan', amount: 5000, rate: .08, risk: .08, collateral: .1, term: 60 });
  setManagerPolicy(s, 'bank', boss.id, { mode: 'delegate', riskLimit: .2, loanMinMargin: .03, loanOutsideRules: 'reject', loanSecurity: 'ifNeeded' });
  return { s, c, worker, boss, task, hire };
}
test('credit quotes use the model recovery and include both the lower secured rate and lower default risk', () => {
  const { s, task } = managed();
  const standard = taskPreview(s, 'bank', task.id), secured = taskPreview(s, 'bank', task.id, { secured: true });
  near(standard.expectedLoss, .08 * (1 - (.2 + .1 * .7))); near(standard.margin, .0216);
  near(secured.rate, .076); near(secured.assessedRisk, .068); near(secured.collateral, .35); near(secured.margin, .03826);
  s.macro.stress = .5;
  const stressed = taskPreview(s, 'bank', task.id); near(stressed.assessedRisk, .16); assert.ok(stressed.margin < standard.margin);
});
test('a prepared loan requests extra security only when needed to exceed the minimum margin', () => {
  const { s, c, task } = managed(); advanceHours(s, 26);
  const loan = s.bank.loans.find(l => l.operationId === task.id);
  assert.ok(loan); near(loan.rate, .076); near(loan.collateral, .35); near(loan.pd, .068);
  assert.ok(!c.tasks.includes(task)); validateSave(s);
  const base = managed(); setManagerPolicy(base.s, 'bank', base.boss.id, { loanMinMargin: .02 }); advanceHours(base.s, 26);
  near(base.s.bank.loans.find(l => l.operationId === base.task.id).rate, .08);
});
test('unprofitable loans and risks above a hard limit are automatically rejected, without advancing money', () => {
  for (const rules of [{ loanMinMargin: .05 }, { riskLimit: .05, loanMinMargin: 0 }]) {
    const { s, c, boss, task } = managed(); setManagerPolicy(s, 'bank', boss.id, rules); advanceHours(s, 26);
    assert.ok(!c.tasks.includes(task)); assert.equal(s.bank.loans.length, 0);
    assert.equal(c.contracts.length, 0); assert.match(c.history[0].text, /automatisch abgelehnt/); validateSave(s);
  }
});
test('the configured minimum is strict: an exactly equal margin is rejected', () => {
  const { s, c, boss, task } = managed();
  const { margin } = taskPreview(s, 'bank', task.id);
  setManagerPolicy(s, 'bank', boss.id, { loanMinMargin: margin, loanSecurity: 'never' }); advanceHours(s, 26);
  assert.ok(!c.tasks.includes(task)); assert.equal(s.bank.loans.length, 0); validateSave(s);
});
test('unacceptable risk is rejected even when approving the amount would exceed the mandate', () => {
  const { s, c, boss, task } = managed();
  setManagerPolicy(s, 'bank', boss.id, { riskLimit: .01, loanLimit: 1000 }); advanceHours(s, 26);
  assert.ok(!c.tasks.includes(task)); assert.equal(s.bank.loans.length, 0); validateSave(s);
});
test('a margin exception can permit higher risks, while a hard risk limit still rejects them', () => {
  const { s, boss, task } = managed();
  setManagerPolicy(s, 'bank', boss.id, { riskLimit: .02, loanRiskMode: 'margin' }); advanceHours(s, 26);
  assert.ok(s.bank.loans.some(l => l.operationId === task.id)); validateSave(s);
});
test('security can bring a loan below the hard risk limit without an exception', () => {
  const { s, boss, task } = managed();
  setManagerPolicy(s, 'bank', boss.id, { riskLimit: .07 }); advanceHours(s, 26);
  assert.ok(s.bank.loans.some(l => l.operationId === task.id)); validateSave(s);
});
test('optional owner review keeps completed work and resumes immediately after a mandate change', () => {
  const { s, c, boss, task } = managed();
  setManagerPolicy(s, 'bank', boss.id, { loanOutsideRules: 'review', loanMinMargin: .05 }); advanceHours(s, 26);
  assert.equal(task.status, 'review'); assert.match(task.escalationReason, /Marge/);
  setManagerPolicy(s, 'bank', boss.id, { loanMinMargin: .03 }); advanceHours(s, 1);
  assert.ok(!c.tasks.includes(task)); assert.ok(s.bank.loans.some(l => l.operationId === task.id)); validateSave(s);
});
test('capital, cash and amount constraints wait instead of rejecting an otherwise eligible loan', () => {
  for (const rule of ['cash', 'capital', 'amount']) {
    const { s, c, boss, task } = managed();
    if (rule === 'amount') setManagerPolicy(s, 'bank', boss.id, { loanLimit: 4000 });
    else s.entities.bank.cash = rule === 'cash' ? 4000 : 1000;
    advanceHours(s, 26); assert.ok(c.tasks.includes(task)); assert.equal(task.status, 'review');
    if (rule === 'amount') setManagerPolicy(s, 'bank', boss.id, { loanLimit: 10000 });
    else transfer(s, 'holding', 'bank', 10000);
    advanceHours(s, 1); assert.ok(!c.tasks.includes(task)); assert.ok(s.bank.loans.some(l => l.operationId === task.id)); validateSave(s);
  }
});
test('explicit owner custody prevents an automatic rejection until the owner releases the loan', () => {
  const { s, c, boss, task } = managed(); setManagerPolicy(s, 'bank', boss.id, { loanMinMargin: .1 }); takeTask(s, 'bank', task.id);
  advanceHours(s, 26); assert.ok(c.tasks.includes(task)); assert.equal(task.ownerHeld, true);
  releaseTask(s, 'bank', task.id); advanceHours(s, 26); assert.ok(!c.tasks.includes(task)); assert.equal(s.bank.loans.length, 0); validateSave(s);
});
test('every manager must allow a risk exception and all affected managers must authorise a rejection', () => {
  const { s, c, boss, task, hire } = managed(), ceo = hire('director');
  setSupervisor(s, 'bank', boss.id, ceo.id);
  setManagerPolicy(s, 'bank', boss.id, { riskLimit: .02, loanRiskMode: 'margin' });
  setManagerPolicy(s, 'bank', ceo.id, { mode: 'delegate', riskLimit: .02, loanOutsideRules: 'review' });
  advanceHours(s, 26); assert.ok(c.tasks.includes(task)); assert.match(task.escalationReason, /Ausfallrisiko/);
  setManagerPolicy(s, 'bank', ceo.id, { loanOutsideRules: 'reject' }); advanceHours(s, 1);
  assert.ok(!c.tasks.includes(task)); assert.equal(s.bank.loans.length, 0); validateSave(s);
});
test('corporate credit uses the current conservative assessment and executes the same secured approval or rejection', () => {
  for (const reject of [false, true]) {
    const { s, c, boss, task } = managed(true), application = s.board.applications[0];
    if (reject) setManagerPolicy(s, 'bank', boss.id, { loanMinMargin: .1 });
    const quote = taskPreview(s, 'bank', task.id, { secured: true });
    near(quote.assessedRisk, .084 * .85);
    advanceHours(s, 26); assert.ok(!c.tasks.includes(task)); assert.equal(s.board.applications.length, 0);
    assert.equal(s.board.decisions[0].outcome, reject ? 'rejected' : 'approved');
    const loan = s.bank.loans.find(l => l.caseId === application.id);
    if (!reject) { assert.ok(loan); near(loan.rate, .076); near(loan.collateral, .35); }
    else assert.equal(loan, undefined);
    validateSave(s);
  }
});
test('mandatory extra security rejects corporate borrowers without security; optional security can still approve the base offer', () => {
  for (const mandatory of [true, false]) {
    const { s, boss } = managed(true); s.board.applications[0].security = false;
    setManagerPolicy(s, 'bank', boss.id, { loanMinMargin: .01, loanSecurity: mandatory ? 'always' : 'ifNeeded' });
    advanceHours(s, 26); assert.equal(s.board.decisions[0].outcome, mandatory ? 'rejected' : 'approved'); validateSave(s);
  }
});
test('migration preserves balances, work, personal development and existing mandates with no automatic rejections', () => {
  const { s, boss } = managed(); s.version = 7; s.operations.version = 3;
  for (const c of Object.values(s.operations.companies)) for (const e of c.staff) for (const key of ['loanMinMargin', 'loanRiskMode', 'loanSecurity', 'loanOutsideRules']) delete e.policy[key];
  const before = structuredClone(s), restored = validateSave(s), p = restored.operations.companies.bank.staff.find(e => e.id === boss.id).policy;
  assert.deepEqual(s, before); near(wealth(restored), wealth(s)); assert.deepEqual(restored.career, s.career);
  assert.deepEqual(restored.operations.companies.bank.tasks, s.operations.companies.bank.tasks);
  assert.equal(p.loanOutsideRules, 'review'); assert.equal(p.loanMinMargin, null); assert.equal(p.loanSecurity, 'never'); validateSave(restored);
});
test('invalid credit settings and corrupt saved credit fields are rejected atomically', () => {
  const { s, boss } = managed();
  for (const settings of [{ loanMinMargin: -1 }, { loanMinMargin: Infinity }, { loanMinMargin: .01, loanRiskMode: 'invalid' }, { loanMinMargin: null, loanRiskMode: 'margin' }, { loanSecurity: 'invalid' }, { loanOutsideRules: 'invalid' }]) {
    const before = structuredClone(s); assert.throws(() => setManagerPolicy(s, 'bank', boss.id, settings)); assert.deepEqual(s, before);
  }
  const bad = structuredClone(s); delete bad.operations.companies.bank.staff[0].policy.loanOutsideRules; assert.throws(() => validateSave(bad));
});
test('offline and hourly credit decisions including secured approvals and rejections are identical', () => {
  for (const reject of [false, true]) {
    const { s, boss } = managed(); if (reject) setManagerPolicy(s, 'bank', boss.id, { loanMinMargin: .1 });
    const offline = structuredClone(s);
    for (let hour = 1; hour <= 100; hour++) catchUp(s, hour * HOUR_MS);
    catchUp(offline, 100 * HOUR_MS); assert.deepEqual(s, offline); validateSave(s);
  }
});
