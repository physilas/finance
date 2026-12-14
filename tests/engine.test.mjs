import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, advanceHours, catchUp, equity, wealth, available, bankStats, insuranceStats, transfer, buyAsset, sellAsset, quotes, assetValue, setPolicy, validateSave, HOUR_MS, MAX_OFFLINE_MS } from '../engine.js';
const near = (a, b, tol = .01) => assert.ok(Math.abs(a - b) < tol, `${a} ≠ ${b}`);

test('opening balance sheets exclude customer money and avoid double counting', () => {
  const s = createGame(0);
  near(equity(s, 'private'), 600000); near(equity(s, 'holding'), 1400000);
  near(equity(s, 'bank'), 2400000); near(equity(s, 'insurance'), 1600000); near(wealth(s), 6000000);
});
test('capital contributions conserve consolidated wealth', () => {
  const s = createGame(0), w = wealth(s);
  transfer(s, 'private', 'holding', 100000); transfer(s, 'holding', 'bank', 200000); transfer(s, 'holding', 'insurance', 200000);
  near(wealth(s), w);
});
test('dividend taxes leave the group exactly once', () => {
  const s = createGame(0);
  transfer(s, 'bank', 'holding', 100000); near(wealth(s), 5998000);
  transfer(s, 'holding', 'private', 100000); near(wealth(s), 5973000);
  assert.throws(() => transfer(s, 'bank', 'private', 1));
});
test('capital and cash buffers limit distributions', () => {
  const s = createGame(0), before = JSON.stringify(s);
  assert.throws(() => transfer(s, 'insurance', 'holding', available(s, 'insurance') + 1));
  assert.equal(JSON.stringify(s), before);
  transfer(s, 'insurance', 'holding', available(s, 'insurance'));
  assert.ok(insuranceStats(s).solvency >= 1.5 - 1e-8);
});
test('invalid inputs never mutate capital', () => {
  for (const bad of [NaN, Infinity, -1, 0]) {
    const s = createGame(0), before = JSON.stringify(s);
    assert.throws(() => transfer(s, 'holding', 'bank', bad));
    assert.throws(() => buyAsset(s, 'holding', 'bund', bad));
    assert.equal(JSON.stringify(s), before);
  }
});
test('purchases replace cash with assets and charge actual fees', () => {
  const s = createGame(0), w = wealth(s), q = quotes(s).find(x => x.id === 'bund');
  const a = buyAsset(s, 'holding', 'bund', 100000);
  near(wealth(s), w - 100000 * q.price * .002);
  near(assetValue(s, a), 100000 * q.price);
  const proceeds = sellAsset(s, 'holding', a.id);
  near(proceeds, 100000 * q.price * .998);
  assert.equal(s.entities.holding.assets.length, 0);
});
test('bond prices fall when market yields rise', () => {
  const s = createGame(0), a = buyAsset(s, 'holding', 'netz', 100000), before = assetValue(s, a);
  s.macro.rate += .02;
  assert.ok(assetValue(s, a) < before);
  assert.equal(quotes(s)[0].ratings.length, 3);
});
test('maturity redeems principal and removes the position', () => {
  const s = createGame(0), a = buyAsset(s, 'holding', 'bund', 100000);
  a.remaining = 1; const before = s.entities.holding.cash;
  advanceHours(s, 1);
  assert.equal(s.entities.holding.assets.length, 0);
  near(s.entities.holding.cash - before, 100000 + 100000 * a.coupon / 8640 - 2600 / 720);
});
test('new lending does not reprice existing fixed-rate loans', () => {
  const s = createGame(0), rate = s.bank.loans[0].rate;
  setPolicy(s, 'bank', 'spread', .08); advanceHours(s, 1);
  assert.equal(s.bank.loans[0].rate, rate);
  assert.ok(s.bank.loans[1].rate > rate);
});
test('reserve settlement reduces cash and reserves without a new expense', () => {
  const s = createGame(0), reserve = s.insurance.reserves;
  advanceHours(s, 1);
  assert.ok(s.insurance.reserves < reserve);
  assert.equal(s.report.insurance.losses, 0);
  assert.ok(s.report.insurance.income > 0);
});
test('incremental online ticks equal one offline catch-up', () => {
  const a = createGame(0), b = createGame(0);
  for (let t = 1000; t <= HOUR_MS * 720; t += 1000) catchUp(a, t);
  catchUp(b, HOUR_MS * 720);
  assert.deepEqual(a, b);
});
test('pause, pacing and clock rollback behave predictably', () => {
  const s = createGame(1000); s.paused = true; catchUp(s, 61000); assert.equal(s.hour, 0);
  s.paused = false; s.speed = 4; catchUp(s, 66000); assert.equal(s.hour, 4);
  catchUp(s, 0); assert.equal(s.hour, 4); assert.equal(s.lastSeen, 66000);
});
test('offline catch-up is bounded and does not repeat on reload', () => {
  const s = createGame(0), r = catchUp(s, MAX_OFFLINE_MS * 3);
  assert.equal(r.capped, true); assert.equal(s.hour, 120960);
  const h = s.hour; catchUp(s, MAX_OFFLINE_MS * 3); assert.equal(s.hour, h);
  validateSave(s);
});
test('save validation catches broken assets and corrupted policy data', () => {
  const s = createGame(0); assert.deepEqual(validateSave(s), s);
  s.entities.bank.cash = null; assert.throws(() => validateSave(s));
  const t = createGame(0); t.insurance.policy.mix = .5; assert.throws(() => validateSave(t));
  const u = createGame(0); buyAsset(u, 'holding', 'bund', 10000); u.entities.holding.assets[0].offerId = 'unknown'; assert.throws(() => validateSave(u));
});
test('multiple economic paths remain finite and valid over a game year', () => {
  for (const seed of [1, 91, 12345, 193781]) {
    const s = createGame(0, seed); advanceHours(s, 8640); validateSave(s);
    assert.ok(Number.isFinite(wealth(s))); assert.ok(bankStats(s).loans >= 0); assert.ok(insuranceStats(s).scr > 0);
  }
});
