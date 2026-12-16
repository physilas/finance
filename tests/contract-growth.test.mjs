import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, foundCompany, transfer, decideTask, taskPreview, hireEmployee, setWorkAreas, assignTask, setSupervisor, setManagerPolicy, advanceHours, insuranceStats, requestRenewal, validateSave } from '../engine.js';

function portfolio(owner, count) {
  const s = createGame(0, 91); s.entities.private.cash = 20000000;
  foundCompany(s, 'holding'); transfer(s, 'private', 'holding', 15000000); foundCompany(s, owner); transfer(s, 'holding', owner, 10000000);
  const c = s.operations.companies[owner];
  c.contracts = Array.from({ length: count }, (_, index) => ({
    id: s.serial++, name: `Bestandskunde ${index + 1}`, status: 'active', created: 0,
    ...(owner === 'insurance' ? { kind: 'policy', line: 0, risk: 1, premium: 720, deductible: 0, nextRenewal: 8640 } : { kind: 'account', amount: 5000, rate: .02 }),
  }));
  if (owner === 'insurance') s.insurance.clients = [count, 0, 0];
  else { s.bank.deposits = count * 5000; s.bank.clients = count; s.entities.bank.cash += s.bank.deposits; }
  return { s, c };
}
function application(s, c, kind) {
  const task = c.tasks.find(t => t.kind === 'prospect');
  Object.assign(task, kind === 'policy' ? { kind, line: 0, risk: .9, price: 1.1, maxPrice: 2 } : kind === 'account' ? { kind, amount: 5000, rate: .02 } : { kind, amount: 5000, rate: .08, risk: .02, collateral: .4, term: 60 });
  return task;
}
test('new policies, accounts and loans can all be signed beyond 500 active individual contracts', () => {
  for (const kind of ['policy', 'account', 'loan']) {
    const owner = kind === 'policy' ? 'insurance' : 'bank', { s, c } = portfolio(owner, 500), task = application(s, c, kind);
    assert.equal(taskPreview(s, owner, task.id).blocked, '');
    decideTask(s, owner, task.id, 'approve');
    assert.equal(c.contracts.filter(t => t.status === 'active').length, 501);
    assert.ok(c.contracts.some(t => t.id === task.id && t.kind === kind)); validateSave(s);
  }
});
test('prepared bank and insurance contracts resume immediately above 500 without repeating the work', () => {
  for (const owner of ['insurance', 'bank']) {
    const { s, c } = portfolio(owner, 500), task = application(s, c, owner === 'insurance' ? 'policy' : 'loan');
    const applicant = c.candidates.find(e => e.rank === 'employee'), manager = c.candidates.find(e => e.rank === 'lead');
    hireEmployee(s, owner, applicant.id); hireEmployee(s, owner, manager.id);
    const worker = c.staff.find(e => e.id === applicant.id); worker.knowledge.contracts = 50;
    setWorkAreas(s, owner, worker.id, ['contracts'], ''); assignTask(s, owner, task.id, worker.id);
    advanceHours(s, 26); assert.equal(task.status, 'review'); assert.equal(task.remaining, 0);
    setSupervisor(s, owner, worker.id, manager.id); setManagerPolicy(s, owner, manager.id, { mode: 'delegate', minSolvency: 1.25 });
    advanceHours(s, 1);
    assert.ok(!c.tasks.includes(task)); assert.ok(c.contracts.some(t => t.id === task.id));
    assert.equal(c.contracts.filter(t => t.status === 'active').length, 501); validateSave(s);
  }
});
test('portfolios beyond the former save limit retain every contract and financial value when reloaded', () => {
  for (const owner of ['insurance', 'bank']) {
    const { s, c } = portfolio(owner, 1200), restored = validateSave(JSON.parse(JSON.stringify(s)));
    assert.equal(restored.operations.companies[owner].contracts.length, 1200);
    assert.deepEqual(restored, s);
    if (owner === 'insurance') assert.ok(Math.abs(insuranceStats(restored).premium - 1200 * 720) < .01);
    else assert.equal(restored.bank.deposits, 1200 * 5000);
    const corrupt = structuredClone(s); corrupt.operations.companies[owner].contracts[1100].id = c.contracts[0].id;
    assert.throws(() => validateSave(corrupt), 'Validation must still inspect every contract after the former limit');
  }
});
test('large insurance portfolios keep all active contracts during daily cleanup and renew their existing policies', () => {
  const { s, c } = portfolio('insurance', 1200), original = c.contracts[1100];
  advanceHours(s, 24); assert.equal(c.contracts.filter(t => t.status === 'active').length, 1200);
  const id = requestRenewal(s, 'insurance', original.id);
  decideTask(s, 'insurance', id, 'approve', { price: 1.1 });
  assert.equal(c.contracts.filter(t => t.status === 'active').length, 1200);
  assert.equal(c.contracts.find(t => t.id === original.id).premium, 792);
  assert.ok(c.contracts.find(t => t.id === original.id).nextRenewal > original.nextRenewal);
  validateSave(s);
});
