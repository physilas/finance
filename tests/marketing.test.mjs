import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, foundCompany, transfer, insuranceStats, bankStats, advanceHours, equity, validateSave } from '../engine.js';
function start(id) {
  const s = createGame(0); foundCompany(s, 'holding');
  transfer(s, 'private', 'holding', id === 'bank' ? 20000 : 10000); foundCompany(s, id);
  // Regression fixture for the legacy aggregate demand model; new companies use manual operations.
  s.operations.companies[id].manual = false; s.operations.companies[id].contracts = []; s.operations.companies[id].tasks = [];
  if (id === 'insurance') s.insurance.clients = [12, 8, 1];
  else {
    s.bank.clients = 18; s.bank.deposits = 90000; s.entities.bank.cash = 40000;
    s.bank.loans = [{ amount: 70000, rate: .068, pd: .022, weight: .75, remaining: 60 * 720, vintage: -1 }];
  }
  return s;
}
test('a small insurance campaign acquires meaningful business with diminishing returns', () => {
  const s = start('insurance'), results = [];
  for (const budget of [0, 50, 100, 200, 500]) { s.insurance.policy.marketing = budget; results.push(insuranceStats(s).growth); }
  assert.equal(results[0].paid, 0);
  assert.ok(results[1].paid > .4, '50 € should acquire roughly half a policy per month');
  assert.ok(results[2].net > .9, '100 € should deliver roughly one net policy per month');
  assert.ok(results.every((x, idx) => !idx || x.paid > results[idx - 1].paid));
  assert.ok((results[3].paid - results[2].paid) / 100 < (results[2].paid - results[1].paid) / 50);
  assert.ok(results[4].paid / 500 < results[1].paid / 50);
});
test('insurance marketing responds to price, target segment and saturation', () => {
  const s = start('insurance');
  s.insurance.policy.price = 1; const cheap = insuranceStats(s).growth.paid;
  s.insurance.policy.price = 1.3; assert.ok(insuranceStats(s).growth.paid < cheap);
  s.insurance.policy.mix = 0; const retail = insuranceStats(s).growth.lines[2];
  s.insurance.policy.mix = 2; assert.ok(insuranceStats(s).growth.lines[2] > retail);
  s.insurance.policy.marketing = 0; s.insurance.policy.price = 1.6;
  const cancellations = insuranceStats(s).growth.lines;
  s.insurance.policy.mix = 0; assert.deepEqual(insuranceStats(s).growth.lines, cancellations, 'switching targets cannot hide cancellations');
});
test('insufficient capital blocks acquisition despite a large marketing budget', () => {
  const s = start('insurance'); s.entities.insurance.cash = 1000; s.insurance.policy.marketing = 500;
  const before = insuranceStats(s);
  assert.equal(before.growth.blocked, true); assert.equal(before.growth.paid, 0);
  advanceHours(s, 1);
  assert.ok(insuranceStats(s).clients < before.clients); assert.ok(s.report.insurance.costs >= 500 / 720);
});
test('the displayed insurance acquisition forecast matches the simulation', () => {
  const s = start('insurance'); s.insurance.policy.marketing = 123;
  const before = insuranceStats(s); advanceHours(s, 1);
  assert.ok(Math.abs((insuranceStats(s).clients - before.clients) * 720 - before.growth.net) < 1e-8);
  validateSave(s);
});
test('small bank campaigns acquire accounts but deposits are not profit', () => {
  const quiet = start('bank'), campaign = structuredClone(quiet);
  quiet.bank.policy.marketing = 0; campaign.bank.policy.marketing = 100;
  assert.ok(bankStats(campaign).growth.paid > 1);
  const capital = equity(campaign, 'bank'); advanceHours(quiet, 1); advanceHours(campaign, 1);
  assert.ok(campaign.bank.clients > quiet.bank.clients);
  assert.ok(campaign.bank.loans.reduce((n, loan) => n + loan.amount, 0) > quiet.bank.loans.reduce((n, loan) => n + loan.amount, 0));
  assert.ok(equity(campaign, 'bank') - capital < (campaign.bank.deposits - 90000) * .1);
  validateSave(campaign);
});
test('overspending is still visible in the insurance operating margin', () => {
  const s = start('insurance'); s.insurance.policy.marketing = 50;
  const modest = insuranceStats(s); s.insurance.policy.marketing = 500; const aggressive = insuranceStats(s);
  assert.ok(aggressive.growth.net > modest.growth.net); assert.ok(aggressive.combined > modest.combined);
  assert.ok(aggressive.combined > 1, 'a small firm must not get free profit from maximum marketing');
});
