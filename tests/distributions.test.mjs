import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, foundCompany, transfer, advanceHours, catchUp, wealth, validateSave, setDistributionPolicy, insuranceStats, distributionStats, HOUR_MS } from '../engine.js';
const near = (a, b, tolerance = .01) => assert.ok(Math.abs(a - b) < tolerance, `${a} ≠ ${b}`);
function group() {
  const s = createGame(0); s.entities.private.cash = 1000000; foundCompany(s, 'holding'); transfer(s, 'private', 'holding', 900000);
  foundCompany(s, 'bank'); foundCompany(s, 'insurance'); transfer(s, 'holding', 'bank', 180000); transfer(s, 'holding', 'insurance', 90000); return s;
}
test('same-close payments run subsidiaries first, then private, with dividend tax counted exactly once', () => {
  const s = group(), control = structuredClone(s); s.hour = control.hour = 719;
  setDistributionPolicy(s, 'bank', { enabled: true, mode: 'fixed', value: 10000 });
  setDistributionPolicy(s, 'insurance', { enabled: true, mode: 'fixed', value: 5000 });
  setDistributionPolicy(s, 'holding', { enabled: true, mode: 'fixed', value: 12000 });
  advanceHours(s, 1); advanceHours(control, 1);
  near(s.entities.bank.cash, control.entities.bank.cash - 10000);
  near(s.entities.insurance.cash, control.entities.insurance.cash - 5000);
  near(s.entities.holding.cash, control.entities.holding.cash + 14700 - 12000);
  near(s.entities.private.cash, control.entities.private.cash + 9000); near(wealth(s), wealth(control) - 3300);
  near(s.lastReport.rows.bank.tax - control.lastReport.rows.bank.tax, 200);
  near(s.lastReport.rows.insurance.tax - control.lastReport.rows.insurance.tax, 100);
  near(s.lastReport.rows.holding.tax - control.lastReport.rows.holding.tax, 3000); validateSave(s);
});
test('holding percentage-of-profit includes incoming net subsidiary distributions', () => {
  const s = group(), control = structuredClone(s); s.hour = control.hour = 719;
  setDistributionPolicy(s, 'bank', { enabled: true, mode: 'fixed', value: 10000 });
  setDistributionPolicy(s, 'holding', { enabled: true, mode: 'profit', value: 50 });
  advanceHours(s, 1); advanceHours(control, 1);
  const gross = Math.floor(Math.max(0, control.lastReport.rows.holding.profit + 9800) * .5);
  assert.equal(s.distributions.holding.lastPaid, gross); near(s.entities.private.cash - control.entities.private.cash, gross * .75); validateSave(s);
});
test('quarterly profit share accumulates after-tax results and pays only at its scheduled close', () => {
  const s = group(), control = structuredClone(s); let earnings = 0;
  setDistributionPolicy(s, 'bank', { enabled: true, mode: 'profit', value: 50, everyMonths: 3 });
  for (let month = 1; month <= 3; month++) {
    advanceHours(control, 720); earnings += control.lastReport.rows.bank.profit; advanceHours(s, 720);
    if (month < 3) { assert.equal(s.distributions.bank.lastPaid, 0); assert.equal(distributionStats(s, 'bank').remainingMonths, 3 - month); }
  }
  assert.equal(s.distributions.bank.lastPaid, Math.floor(earnings * .5)); assert.equal(s.distributions.bank.elapsed, 0); validateSave(s);
});
test('percentage of cash respects minimum cash and insurance distributions retain solvency', () => {
  const s = group();
  setDistributionPolicy(s, 'bank', { enabled: true, mode: 'cash', value: 100, minCash: 50000 });
  setDistributionPolicy(s, 'insurance', { enabled: true, mode: 'fixed', value: 1e9, minSolvency: 2 });
  advanceHours(s, 720); assert.ok(s.entities.bank.cash >= 50000 && s.entities.bank.cash < 50001);
  assert.ok(insuranceStats(s).solvency >= 2); assert.ok(s.distributions.insurance.lastPaid > 0); validateSave(s);
});
test('editing or disabling a plan restarts its period and replaces the old bank dividend switch', () => {
  const s = group();
  s.management.policy.autoDividend = false;
  setDistributionPolicy(s, 'bank', { enabled: true, mode: 'fixed', value: 1000, everyMonths: 3 }); advanceHours(s, 720);
  assert.equal(s.distributions.bank.elapsed, 1);
  setDistributionPolicy(s, 'bank', { enabled: false }); assert.equal(s.distributions.bank.elapsed, 0); assert.equal(s.distributions.bank.periodProfit, 0);
  const before = s.distributions.bank.lastPaid; advanceHours(s, 3 * 720); assert.equal(s.distributions.bank.lastPaid, before); validateSave(s);
});
test('invalid recurring payments never change a saved plan', () => {
  const s = group();
  for (const settings of [{ mode: 'cash', value: 101 }, { everyMonths: 2 }, { value: NaN }, { minSolvency: 1 }, { minCapital: .01 }]) {
    const before = structuredClone(s); assert.throws(() => setDistributionPolicy(s, 'insurance', settings)); assert.deepEqual(s, before);
  }
  s.distributions.bank.value = NaN; assert.throws(() => validateSave(s));
});
test('recurring transfers and taxes agree online and offline', () => {
  const a = group();
  setDistributionPolicy(a, 'bank', { enabled: true, mode: 'profit', value: 60 });
  setDistributionPolicy(a, 'insurance', { enabled: true, mode: 'cash', value: 5, everyMonths: 3 });
  setDistributionPolicy(a, 'holding', { enabled: true, mode: 'fixed', value: 3000, minCash: 10000 });
  const b = structuredClone(a);
  for (let hour = 1; hour <= 2160; hour++) catchUp(a, hour * HOUR_MS);
  catchUp(b, 2160 * HOUR_MS); assert.deepEqual(a, b); validateSave(a);
});
