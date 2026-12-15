import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, foundCompany, transfer, advanceHours, catchUp, wealth, insuranceStats, validateSave, hireEmployee, setWorkAreas, setSupervisor, setManagerPolicy, assignTask, decideTask, trainEmployee, promoteEmployee, dismissEmployee, planCampaign, planInvestment, reinsuranceCover, HOUR_MS } from '../engine.js';
import { registerClaim } from '../operations.js';
const near = (a, b, tolerance = .01) => assert.ok(Math.abs(a - b) < tolerance, `${a} ≠ ${b}`);
function business(owner = 'insurance', seed = 91) {
  const s = createGame(0, seed); s.entities.private.cash = 200000;
  foundCompany(s, 'holding'); transfer(s, 'private', 'holding', 160000); foundCompany(s, owner);
  transfer(s, 'holding', owner, 80000); return s;
}
const office = (s, owner = 'insurance') => s.operations.companies[owner];
function hire(s, rank = 'employee', owner = 'insurance') {
  const person = office(s, owner).candidates.find(e => e.rank === rank);
  hireEmployee(s, owner, person.id); return office(s, owner).staff.find(e => e.id === person.id);
}
function claim(s, amount = 1000) { s.insurance.reserves += amount; s.report.insurance.losses += amount; registerClaim(s, amount); return office(s).claims.at(-1); }
function qualified(s) {
  const task = office(s).tasks.find(t => t.kind === 'prospect'); decideTask(s, 'insurance', task.id, 'approve'); return task;
}
test('new companies have no customers or employees and acquire no contracts or advertising expense by themselves', () => {
  for (const owner of ['bank', 'insurance']) {
    const s = business(owner), control = structuredClone(s);
    s[owner].policy.marketing = 5000; control[owner].policy.marketing = 0;
    const loans = s.bank.loans.length; advanceHours(s, 720); advanceHours(control, 720);
    assert.equal(office(s, owner).staff.length, 0); assert.equal(office(s, owner).contracts.length, 0);
    assert.equal(s.bank.clients, 0); assert.equal(s.insurance.clients.reduce((a, b) => a + b, 0), 0);
    assert.equal(s.bank.loans.length, loans); near(s.entities[owner].cash, control.entities[owner].cash);
    assert.ok(office(s, owner).tasks.length > 0); validateSave(s);
  }
});
test('winning a customer and signing a policy are distinct decisions with a locked annual premium', () => {
  const s = business(), task = qualified(s);
  assert.equal(task.kind, 'policy'); assert.equal(s.insurance.clients.reduce((a, b) => a + b, 0), 0);
  decideTask(s, 'insurance', task.id, 'approve', { price: 1, deductible: 500 });
  assert.equal(s.insurance.clients[task.line], 1); const premium = insuranceStats(s).premium;
  s.insurance.policy.price = 1.6; near(insuranceStats(s).premium, premium);
  const snapshot = structuredClone(s); assert.throws(() => decideTask(s, 'insurance', task.id, 'approve')); assert.deepEqual(s, snapshot); validateSave(s);
});
test('campaign plans cost nothing until started, cost once, and produce prospects instead of contracts', () => {
  const s = business(), before = wealth(s);
  const id = planCampaign(s, 'insurance', { channel: 'local', budget: 500, months: 1, segment: 0 }); near(wealth(s), before);
  decideTask(s, 'insurance', id, 'approve'); near(wealth(s), before - 500);
  const snapshot = structuredClone(s); assert.throws(() => decideTask(s, 'insurance', id, 'approve')); assert.deepEqual(s, snapshot);
  advanceHours(s, 720); assert.equal(office(s).contracts.length, 0);
  assert.ok(office(s).tasks.filter(t => t.kind === 'prospect' && t.line === 0).length > 1); validateSave(s);
});
test('an individual employee only works on the assigned case and returns the decision to the owner', () => {
  const s = business(), e = hire(s), task = qualified(s);
  assignTask(s, 'insurance', task.id, e.id); advanceHours(s, 60);
  assert.equal(task.status, 'review'); assert.equal(office(s).contracts.length, 0);
  assert.ok(office(s).tasks.filter(t => t.kind === 'prospect').every(t => t.status === 'pending'));
  decideTask(s, 'insurance', task.id, 'approve', { price: .8 }); assert.equal(office(s).contracts.length, 1); validateSave(s);
});
test('a mixed team can become specialist teams under a shared manager, with enforced scope and no cycles', () => {
  const s = business(), worker = hire(s), lead = hire(s, 'lead'), director = hire(s, 'director');
  setWorkAreas(s, 'insurance', worker.id, ['claims', 'payouts'], '');
  setSupervisor(s, 'insurance', worker.id, lead.id); setSupervisor(s, 'insurance', lead.id, director.id);
  setWorkAreas(s, 'insurance', lead.id, ['claims', 'payouts'], 'Schadenteam');
  const snapshot = structuredClone(s);
  assert.throws(() => setSupervisor(s, 'insurance', director.id, worker.id));
  assert.throws(() => setWorkAreas(s, 'insurance', lead.id, ['contracts'], 'Vertragsteam'));
  assert.deepEqual(s, snapshot); assert.equal(worker.parentId, lead.id); assert.equal(lead.parentId, director.id); validateSave(s);
});
test('every management layer must delegate and the owner cannot bypass a managed employee assignment', () => {
  const s = business(), task = qualified(s), worker = hire(s), lead = hire(s, 'lead'), director = hire(s, 'director');
  setWorkAreas(s, 'insurance', worker.id, ['contracts'], '');
  setSupervisor(s, 'insurance', worker.id, lead.id); setSupervisor(s, 'insurance', lead.id, director.id);
  setManagerPolicy(s, 'insurance', lead.id, { mode: 'delegate', price: .8 });
  assert.throws(() => assignTask(s, 'insurance', task.id, worker.id)); advanceHours(s, 60);
  assert.equal(task.status, 'review'); assert.equal(office(s).contracts.length, 0); validateSave(s);
  const auto = business(), a = qualified(auto), e = hire(auto), boss = hire(auto, 'lead');
  setWorkAreas(auto, 'insurance', e.id, ['contracts'], ''); setSupervisor(auto, 'insurance', e.id, boss.id);
  setManagerPolicy(auto, 'insurance', boss.id, { mode: 'delegate', price: .8 }); advanceHours(auto, 60);
  assert.ok(!office(auto).tasks.includes(a)); assert.equal(office(auto).contracts.length, 1); validateSave(auto);
});
test('training costs the employer, pauses work, improves assigned domain skills and permanently raises salary', () => {
  const s = business(), e = hire(s), task = qualified(s);
  setWorkAreas(s, 'insurance', e.id, ['contracts'], ''); assignTask(s, 'insurance', task.id, e.id);
  const before = wealth(s), salary = e.salary, knowledge = e.knowledge.contracts;
  trainEmployee(s, 'insurance', e.id, 'expertise'); near(wealth(s), before - 180);
  assert.equal(task.status, 'pending'); advanceHours(s, 95); assert.ok(e.training);
  assert.equal(task.status, 'pending'); advanceHours(s, 1); assert.equal(e.training, null);
  assert.ok(e.knowledge.contracts >= knowledge + 15); assert.ok(e.salary > salary); validateSave(s);
});
test('employees can be promoted through both management levels with higher pay and responsibilities', () => {
  const s = business(), e = hire(s), salary = e.salary;
  trainEmployee(s, 'insurance', e.id, 'leadership'); advanceHours(s, 120);
  promoteEmployee(s, 'insurance', e.id); assert.equal(e.rank, 'lead'); assert.ok(e.salary > salary);
  while (e.skills.leadership < 65) { trainEmployee(s, 'insurance', e.id, 'leadership'); advanceHours(s, 120); }
  promoteEmployee(s, 'insurance', e.id); assert.equal(e.rank, 'director'); assert.equal(e.department, 'all'); validateSave(s);
});
test('claim assessment never pays cash and claim payment never books the incurred loss twice', () => {
  const s = business(), loss = claim(s), initialCash = s.entities.insurance.cash;
  advanceHours(s, 24); near(s.insurance.reserves, 1000); assert.equal(loss.status, 'unreviewed');
  const review = office(s).tasks.find(t => t.kind === 'claim_review'), beforeReview = s.entities.insurance.cash;
  decideTask(s, 'insurance', review.id, 'approve', { verify: true }); near(s.entities.insurance.cash, beforeReview);
  assert.equal(loss.status, 'approved'); near(s.insurance.reserves, loss.amount);
  const payment = office(s).tasks.find(t => t.kind === 'claim_pay'), beforePayment = wealth(s), expense = s.report.insurance.losses;
  decideTask(s, 'insurance', payment.id, 'approve'); near(s.entities.insurance.cash, beforeReview - loss.amount);
  near(wealth(s), beforePayment); near(s.report.insurance.losses, expense); near(s.insurance.reserves, 0);
  assert.equal(loss.status, 'paid'); assert.ok(initialCash > s.entities.insurance.cash); validateSave(s);
});
test('requesting documents hands the case to support without releasing claim liabilities', () => {
  const s = business(), loss = claim(s), review = office(s).tasks.find(t => t.kind === 'claim_review');
  decideTask(s, 'insurance', review.id, 'reject'); near(s.insurance.reserves, 1000); assert.equal(loss.status, 'documents');
  const support = office(s).tasks.find(t => t.kind === 'support' && t.claimId === loss.id);
  decideTask(s, 'insurance', support.id, 'approve'); assert.equal(loss.status, 'unreviewed');
  assert.ok(office(s).tasks.some(t => t.kind === 'claim_review')); validateSave(s);
});
test('claims, payouts and investments respect individual worker capabilities and manager limits', () => {
  const s = business(), loss = claim(s), e = hire(s), boss = hire(s, 'lead');
  setWorkAreas(s, 'insurance', e.id, ['claims', 'payouts'], ''); setSupervisor(s, 'insurance', e.id, boss.id);
  setManagerPolicy(s, 'insurance', boss.id, { mode: 'delegate', claimLimit: 100 }); advanceHours(s, 60);
  assert.equal(loss.status, 'unreviewed'); assert.ok(office(s).tasks.find(t => t.kind === 'claim_review').escalated);
  validateSave(s);
});
test('investment requests buy real assets, not abstract skill bonuses', () => {
  const s = business(), before = wealth(s), id = planInvestment(s, 'insurance', 'bund', 10000);
  near(wealth(s), before); assert.equal(s.entities.insurance.assets.length, 0);
  decideTask(s, 'insurance', id, 'approve'); assert.equal(s.entities.insurance.assets.length, 1);
  assert.ok(wealth(s) < before); assert.ok(before - wealth(s) < 100); validateSave(s);
});
test('reinsurance requires a signed contract, locks the share and expires with a renewal case', () => {
  const s = business(); assert.equal(reinsuranceCover(s), 0);
  const task = office(s).tasks.find(t => t.kind === 'reinsurance'); decideTask(s, 'insurance', task.id, 'approve', { share: .6 });
  assert.equal(reinsuranceCover(s), .6); s.insurance.policy.reinsurance = .1; assert.equal(reinsuranceCover(s), .6);
  advanceHours(s, 8640); assert.equal(reinsuranceCover(s), 0);
  assert.equal(office(s).tasks.filter(t => t.kind === 'reinsurance').length, 1); validateSave(s);
});
test('large bank cases use the same staff workflow and cannot be funded twice through the two views', () => {
  const s = business('bank'), task = office(s, 'bank').tasks.find(t => t.kind === 'board_loan');
  s.board.applications[0].maxRate = .3;
  decideTask(s, 'bank', task.id, 'approve'); assert.equal(s.board.applications.length, 0);
  assert.equal(s.bank.loans.length, 1); assert.ok(!office(s, 'bank').tasks.includes(task));
  const snapshot = structuredClone(s); assert.throws(() => decideTask(s, 'bank', task.id, 'approve')); assert.deepEqual(s, snapshot); validateSave(s);
});
test('v1.4 migration preserves every balance, existing contract count, reserves and reinsurance', () => {
  const s = business(); s.version = 3; delete s.operations;
  s.insurance.clients = [12, 8, 1]; s.insurance.reserves = 2000;
  const before = wealth(s), restored = validateSave(s);
  near(wealth(restored), before); assert.deepEqual(restored.insurance.clients, [12, 8, 1]);
  assert.equal(office(restored).contracts.length, 21); near(restored.insurance.reserves, 2000);
  assert.equal(office(restored).staff.length, 0); assert.equal(reinsuranceCover(restored), .4);
  assert.equal(office(restored).claims.length, 1); validateSave(restored);
});
test('online and offline execution agree with mixed teams, delegated marketing, claims and wages', () => {
  const a = business(), e = hire(a), boss = hire(a, 'lead');
  setWorkAreas(a, 'insurance', e.id, ['contracts', 'marketing', 'claims', 'payouts', 'investments', 'reinsurance', 'support'], '');
  setSupervisor(a, 'insurance', e.id, boss.id); setManagerPolicy(a, 'insurance', boss.id, { mode: 'delegate', price: .8, repeatMarketing: true }); claim(a, 500);
  const b = structuredClone(a);
  for (let hour = 1; hour <= 1440; hour++) catchUp(a, HOUR_MS * hour);
  catchUp(b, HOUR_MS * 1440); assert.deepEqual(a, b); validateSave(a);
});
test('organisation validation rejects cross-company reports, fake claims and duplicate work', () => {
  for (const corrupt of [
    s => { const e = hire(s); e.parentId = e.id; },
    s => { claim(s); s.insurance.reserves = 0; },
    s => { const e = hire(s); e.areas = ['made-up-area']; },
    s => { claim(s); const task = office(s).tasks.find(t => t.kind === 'claim_review'); office(s).tasks.push({ ...task, id: s.serial++ }); },
  ]) { const s = business(); corrupt(s); assert.throws(() => validateSave(s)); }
});
