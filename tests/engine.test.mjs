import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame as newGame, foundCompany, advanceHours, catchUp, equity, wealth, available, bankStats, insuranceStats, transfer, buyAsset, sellAsset, quotes, assetValue, setPolicy, validateSave, expectedReturn, stressTest, HOUR_MS, MAX_OFFLINE_MS } from '../engine.js';
const near = (a, b, tol = .01) => assert.ok(Math.abs(a - b) < tol, `${a} ≠ ${b}`);
// A mature group fixture exercises large portfolios as well as the new small start.
function createGame(...args) {
  const s = newGame(...args);
  for (const id of ['private', 'holding', 'bank', 'insurance']) s.entities[id].founded = true;
  [s.entities.private.cash, s.entities.holding.cash, s.entities.bank.cash, s.entities.insurance.cash] = [600000, 1400000, 3800000, 2200000];
  s.bank.deposits = 8000000; s.bank.clients = 1600; s.bank.policy.marketing = 6000;
  s.bank.loans = [{ amount: 6600000, rate: .068, pd: .022, weight: .75, remaining: 84 * 720, vintage: -1 }];
  s.insurance.clients = [1800, 1000, 100]; s.insurance.reserves = 600000; s.insurance.policy.marketing = 4000;
  s.salary = 2000; s.jobIncome = 0; s.career.job = 'independent'; s.history = [{ month: 0, wealth: 6000000 }];
  return s;
}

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
  a.remaining = 1;
  const control = structuredClone(s); control.entities.holding.assets = [];
  advanceHours(s, 1); advanceHours(control, 1);
  assert.equal(s.entities.holding.assets.length, 0);
  near(s.entities.holding.cash - control.entities.holding.cash, 100000 + 100000 * a.coupon / 8640);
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
test('60x runs one game month per minute identically online and offline and survives save reload', () => {
  const online = createGame(0); online.speed = 60;
  const offline = structuredClone(online);
  for (let second = 1; second <= 60; second++) catchUp(online, second * 1000);
  catchUp(offline, 60000);
  assert.equal(online.hour, 720); assert.deepEqual(online, offline);
  const restored = validateSave(JSON.parse(JSON.stringify(offline)));
  assert.equal(restored.speed, 60); assert.deepEqual(restored, offline);
  restored.paused = true; catchUp(restored, 120000); assert.equal(restored.hour, 720);
});
test('offline catch-up is bounded and does not repeat on reload', () => {
  for (const speed of [1, 60]) {
    const s = createGame(0); s.speed = speed;
    const r = catchUp(s, MAX_OFFLINE_MS * 3);
    assert.equal(r.capped, true); assert.equal(s.hour, 120960);
    const h = s.hour; catchUp(s, MAX_OFFLINE_MS * 3); assert.equal(s.hour, h);
    validateSave(s);
  }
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
test('model returns account for expected defaults, fees and project capital consumption', () => {
  const s = createGame(0), offers = quotes(s);
  for (const q of offers) assert.ok(Number.isFinite(expectedReturn(s, q)));
  const safe = offers.find(q => q.id === 'bund'), risky = offers.find(q => q.id === 'nova'), solar = offers.find(q => q.id === 'solar');
  assert.ok(expectedReturn(s, safe) < safe.yield);
  assert.ok(expectedReturn(s, risky) < risky.yield - .01);
  assert.ok(expectedReturn(s, solar) < solar.yield);
});
test('stress testing reduces capital and never changes the actual save', () => {
  const s = createGame(0), before = structuredClone(s), result = stressTest(s);
  assert.ok(result.delta < 0); assert.ok(result.bank.capitalRatio < bankStats(s).capitalRatio);
  assert.ok(result.insurance.solvency < insuranceStats(s).solvency); assert.deepEqual(s, before);
});
test('new players start small without pre-existing companies', () => {
  const s = newGame(0); near(wealth(s), 25000);
  for (const id of ['holding', 'bank', 'insurance']) { assert.equal(s.entities[id].founded, false); near(equity(s, id), 0); }
  advanceHours(s, 720); near(s.entities.private.cash, 25675);
  for (const id of ['holding', 'bank', 'insurance']) { assert.equal(s.entities[id].closed, false); near(equity(s, id), 0); }
  validateSave(s);
});
test('founding and capitalizing a small bank conserves money after formation fees', () => {
  const s = newGame(0);
  assert.throws(() => foundCompany(s, 'bank'));
  assert.throws(() => transfer(s, 'private', 'holding', 20000));
  foundCompany(s, 'holding'); near(wealth(s), 24500);
  transfer(s, 'private', 'holding', 20000); advanceHours(s, 1);
  near(s.entities.holding.cash, 20000); // An empty holding has no operating overhead.
  const before = wealth(s); foundCompany(s, 'bank'); near(wealth(s), before);
  near(equity(s, 'bank'), 20000); assert.equal(s.bank.clients, 0);
  assert.throws(() => foundCompany(s, 'bank')); validateSave(s);
});
test('small insurance starts with adequate capital and operates over time', () => {
  const s = newGame(0); foundCompany(s, 'holding'); transfer(s, 'private', 'holding', 10000); foundCompany(s, 'insurance');
  near(wealth(s), 24500); assert.ok(insuranceStats(s).solvency >= 1.5);
  advanceHours(s, 8640); validateSave(s); assert.ok(Number.isFinite(wealth(s)));
});
test('old saves migrate without deleting progress or adding job income', () => {
  const s = createGame(0); s.version = 1; delete s.jobIncome;
  for (const e of Object.values(s.entities)) delete e.founded;
  const migrated = validateSave(s);
  assert.equal(migrated.version, 9); assert.equal(migrated.jobIncome, 0); near(wealth(migrated), 6000000);
  assert.ok(Object.values(migrated.entities).every(e => e.founded));
});
