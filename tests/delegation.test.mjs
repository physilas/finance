import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, foundCompany, transfer, advanceHours, catchUp, wealth, validateSave, insuranceStats, hireEmployee, dismissEmployee, setWorkAreas, setSupervisor, setManagerPolicy, decideTask, takeTask, releaseTask, buyAsset, taskPreview, effectivePremium, HOUR_MS } from '../engine.js';
import { registerClaim } from '../operations.js';
const near = (a, b, tolerance = .01) => assert.ok(Math.abs(a - b) < tolerance, `${a} ≠ ${b}`);
const rules = () => [{ maxRisk: .85, price: 1.25, deductible: 0 }, { maxRisk: .99, price: 1.25, deductible: 500 }, { maxRisk: 1.09, price: 1.3, deductible: 500 }];
const company = s => s.operations.companies.insurance;
function business() {
  const s = createGame(0, 91); s.entities.private.cash = 300000;
  foundCompany(s, 'holding'); transfer(s, 'private', 'holding', 250000); foundCompany(s, 'insurance'); transfer(s, 'holding', 'insurance', 80000);
  return s;
}
function hire(s, rank = 'employee') {
  const applicant = company(s).candidates.find(e => e.rank === rank);
  hireEmployee(s, 'insurance', applicant.id); return company(s).staff.find(e => e.id === applicant.id);
}
function managed(risk = .9, ceo = false) {
  const s = business(), worker = hire(s), boss = hire(s, ceo ? 'director' : 'lead');
  setWorkAreas(s, 'insurance', worker.id, ['contracts'], ''); setSupervisor(s, 'insurance', worker.id, boss.id);
  setManagerPolicy(s, 'insurance', boss.id, { mode: 'delegate', underwritingRules: rules(), minSolvency: 1.75 });
  const task = company(s).tasks.find(t => t.kind === 'prospect'); decideTask(s, 'insurance', task.id, 'approve');
  Object.assign(task, { risk, line: 0, maxPrice: 2 }); return { s, worker, boss, task };
}
test('tier boundaries select the exact requested premium and deductible, including percentage-point discount', () => {
  for (const [risk, premium, deductible] of [[.85, 900, 0], [.86, 828, 500], [.99, 828, 500], [1, 864, 500], [1.09, 864, 500]]) {
    const { s, task } = managed(risk); advanceHours(s, 60);
    const contract = company(s).contracts.find(c => c.id === task.id);
    assert.ok(contract, `Profile ${risk} should be accepted`); near(contract.premium, premium); assert.equal(contract.deductible, deductible); validateSave(s);
  }
  near(effectivePremium(1.25, 500), 1.15); near(effectivePremium(1.3, 500), 1.2);
});
test('over-limit profiles wait for the owner and resume immediately after widening authority', () => {
  const { s, boss, task } = managed(1.1); advanceHours(s, 60);
  assert.equal(task.status, 'review'); assert.ok(task.escalated); assert.match(task.escalationReason, /Schadensprofil/);
  const completedWork = task.quality;
  const updated = rules(); updated.at(-1).maxRisk = 1.2; setManagerPolicy(s, 'insurance', boss.id, { underwritingRules: updated });
  advanceHours(s, 1); assert.ok(!company(s).tasks.includes(task)); assert.equal(company(s).contracts[0].risk, 1.1);
  assert.equal(task.quality, completedWork); validateSave(s);
});
test('prepared policy resumes without rework when solvency recovers above 175 percent', () => {
  const { s, task } = managed(.9); s.entities.insurance.cash = 8500; advanceHours(s, 60);
  assert.equal(task.status, 'review'); assert.equal(task.remaining, 0); assert.match(task.escalationReason, /175/);
  transfer(s, 'holding', 'insurance', 2000); advanceHours(s, 1);
  assert.ok(company(s).contracts.some(c => c.id === task.id)); assert.ok(insuranceStats(s).solvency >= 1.75); validateSave(s);
});
test('explicit owner custody survives recovery until the owner returns the task', () => {
  const { s, task } = managed(.9); s.entities.insurance.cash = 8500; advanceHours(s, 60);
  takeTask(s, 'insurance', task.id); transfer(s, 'holding', 'insurance', 5000); advanceHours(s, 100);
  assert.equal(task.ownerHeld, true); assert.equal(task.status, 'pending'); assert.equal(company(s).contracts.length, 0);
  releaseTask(s, 'insurance', task.id); advanceHours(s, 60);
  assert.ok(company(s).contracts.some(c => c.id === task.id)); validateSave(s);
});
test('a CEO can require different solvency for different risk profiles', () => {
  for (const [risk, allowed] of [[.8, true], [.9, false]]) {
    const { s, boss, task } = managed(risk, true);
    const tiers = rules(); tiers[0].minSolvency = 1.5; tiers[1].minSolvency = 1.9;
    setManagerPolicy(s, 'insurance', boss.id, { underwritingRules: tiers, minSolvency: 1.5 });
    s.entities.insurance.cash = 8500; advanceHours(s, 60);
    assert.equal(company(s).contracts.some(c => c.id === task.id), allowed); validateSave(s);
  }
});
test('the hierarchy applies the stricter configured premium, deductible and matching solvency', () => {
  const { s, boss, worker, task } = managed(.9), ceo = hire(s, 'director');
  setSupervisor(s, 'insurance', boss.id, ceo.id);
  setManagerPolicy(s, 'insurance', ceo.id, { mode: 'delegate', minSolvency: 1.5, underwritingRules: [{ maxRisk: 1, price: 1.3, deductible: 500 }] });
  advanceHours(s, 60); const contract = company(s).contracts.find(c => c.id === task.id);
  near(contract.premium, 864); assert.equal(contract.deductible, 500); assert.equal(worker.parentId, boss.id); validateSave(s);
});
function fundedClaim(autoReinvest = false) {
  const s = business(), payer = hire(s), broker = hire(s), lead = hire(s, 'lead'), ceo = hire(s, 'director');
  setWorkAreas(s, 'insurance', payer.id, ['payouts'], ''); setWorkAreas(s, 'insurance', broker.id, ['investments'], '');
  setSupervisor(s, 'insurance', payer.id, lead.id); setSupervisor(s, 'insurance', broker.id, lead.id); setSupervisor(s, 'insurance', lead.id, ceo.id);
  setManagerPolicy(s, 'insurance', lead.id, { mode: 'delegate', minSolvency: 1.25, investmentBudget: 15000 });
  setManagerPolicy(s, 'insurance', ceo.id, { mode: 'delegate', minSolvency: 1.25, autoClaimFunding: true, claimSaleLimit: 25000, liquidityReserve: 1000, investmentBudget: 15000, autoReinvest });
  buyAsset(s, 'insurance', 'bund', 20000);
  s.insurance.reserves += 5000; s.report.insurance.losses += 5000; registerClaim(s, 5000);
  const claim = company(s).claims[0], review = company(s).tasks.find(t => t.kind === 'claim_review');
  decideTask(s, 'insurance', review.id, 'approve', { verify: false }); s.entities.insurance.cash = 1000;
  return { s, ceo, claim };
}
test('a CEO commissions a real asset sale before the payment resumes', () => {
  const { s, claim } = fundedClaim(); advanceHours(s, 160);
  assert.equal(claim.status, 'paid'); near(claim.assetSales, 20000); assert.equal(s.entities.insurance.assets.length, 0);
  near(s.insurance.reserves, 0); assert.ok(s.entities.insurance.cash >= 1000); validateSave(s);
});
test('surplus is reinvested after payment while preserving the configured cash reserve', () => {
  const { s, claim } = fundedClaim(true); transfer(s, 'holding', 'insurance', 3000); advanceHours(s, 220);
  assert.equal(claim.status, 'paid'); assert.equal(s.entities.insurance.assets.length, 1);
  assert.equal(s.entities.insurance.assets[0].face, 10000); assert.ok(s.entities.insurance.cash >= 1000); validateSave(s);
});
test('taking personal custody of a payout also pauses its delegated asset-sale instructions', () => {
  const { s, claim } = fundedClaim(); advanceHours(s, 34);
  const payment = company(s).tasks.find(t => t.kind === 'claim_pay'); takeTask(s, 'insurance', payment.id);
  advanceHours(s, 65); assert.equal(claim.status, 'approved'); assert.equal(s.entities.insurance.assets.length, 1);
  releaseTask(s, 'insurance', payment.id); advanceHours(s, 65);
  assert.equal(claim.status, 'paid'); validateSave(s);
});
test('asset-sale limits stop the workflow and increasing the limit resumes it automatically', () => {
  const { s, claim, ceo } = fundedClaim(); setManagerPolicy(s, 'insurance', ceo.id, { claimSaleLimit: 10000 });
  advanceHours(s, 100); assert.equal(claim.status, 'approved'); assert.equal(s.entities.insurance.assets.length, 1);
  assert.ok(!company(s).tasks.some(t => t.kind === 'asset_sale'));
  setManagerPolicy(s, 'insurance', ceo.id, { claimSaleLimit: 25000 }); advanceHours(s, 100);
  assert.equal(claim.status, 'paid'); validateSave(s);
});
test('pending claim funding can be reauthorised by a replacement CEO without becoming owner custody', () => {
  const { s, ceo, claim } = fundedClaim(); advanceHours(s, 34);
  const c = company(s), lead = c.staff.find(e => e.rank === 'lead');
  const applicant = { ...structuredClone(ceo), id: s.serial++, name: 'Neue Geschäftsleitung' };
  dismissEmployee(s, 'insurance', ceo.id); c.candidates.push(applicant);
  const sale = c.tasks.find(task => task.kind === 'asset_sale'); assert.equal(sale.ownerHeld, false); validateSave(s);
  transfer(s, 'holding', 'insurance', 2500);
  hireEmployee(s, 'insurance', applicant.id); setSupervisor(s, 'insurance', lead.id, applicant.id);
  setManagerPolicy(s, 'insurance', applicant.id, { mode: 'delegate', autoClaimFunding: true, claimSaleLimit: 25000, liquidityReserve: 1000 });
  advanceHours(s, 120); assert.equal(claim.status, 'paid'); validateSave(s);
});
test('migration of v1.5 preserves people, individual contracts and work while adding disabled CEO automation', () => {
  const { s, boss, task } = managed(.9); advanceHours(s, 60);
  const premium = company(s).contracts[0].premium;
  const pending = company(s).tasks.find(t => t.status === 'pending'); takeTask(s, 'insurance', pending.id);
  s.version = 4; s.operations.version = 1; delete s.distributions;
  for (const owner of ['bank', 'insurance']) {
    for (const e of s.operations.companies[owner].staff) for (const key of ['underwritingRules', 'autoClaimFunding', 'claimSaleLimit', 'saleScope', 'liquidityReserve', 'autoReinvest']) delete e.policy[key];
    for (const t of s.operations.companies[owner].tasks) { delete t.ownerHeld; delete t.escalationReason; }
    for (const c of s.operations.companies[owner].claims) delete c.assetSales;
  }
  const before = wealth(s), restored = validateSave(s);
  near(wealth(restored), before); assert.equal(company(restored).contracts[0].premium, premium);
  assert.equal(company(restored).staff.find(e => e.id === boss.id).policy.autoClaimFunding, false);
  assert.equal(company(restored).tasks.find(t => t.id === pending.id).ownerHeld, true);
  assert.ok(company(restored).contracts.some(c => c.id === task.id)); validateSave(restored);
});
test('invalid tariff order, invalid CEO authority and malformed save fields are rejected atomically', () => {
  const { s, boss } = managed();
  for (const settings of [{ underwritingRules: [{ maxRisk: 1, price: 1.2, deductible: 0 }, { maxRisk: .8, price: 1.3, deductible: 500 }] }, { underwritingRules: [{ maxRisk: 1, price: 9, deductible: 0 }] }, { autoClaimFunding: true }]) {
    const before = structuredClone(s); assert.throws(() => setManagerPolicy(s, 'insurance', boss.id, settings)); assert.deepEqual(s, before);
  }
  const bad = structuredClone(s); company(bad).staff[0].policy.underwritingRules = [];
  assert.throws(() => validateSave(bad));
});
test('online and offline recovery, asset sales, reinvestment and ownership produce identical state', () => {
  const { s: a } = fundedClaim(true), b = structuredClone(a);
  for (let hour = 1; hour <= 240; hour++) catchUp(a, hour * HOUR_MS);
  catchUp(b, 240 * HOUR_MS); assert.deepEqual(a, b); validateSave(a);
});
