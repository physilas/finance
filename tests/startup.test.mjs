import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, catchUp, catchUpAsync, foundCompany, transfer, HOUR_MS, MAX_OFFLINE_MS, validateSave } from '../engine.js';

function business() {
  const s = createGame(1000);
  s.entities.private.cash = 200000;
  foundCompany(s, 'holding'); transfer(s, 'private', 'holding', 160000);
  foundCompany(s, 'bank'); foundCompany(s, 'insurance');
  s.speed = 60; s.remainder = 1234;
  return s;
}
test('cooperative offline simulation preserves every result, cap, remainder and random decision', async () => {
  for (const elapsed of [0, 60000, MAX_OFFLINE_MS * 2]) {
    const expected = business(), actual = structuredClone(expected);
    const result = catchUp(expected, expected.lastSeen + elapsed);
    const updates = [];
    let yields = 0;
    const asyncResult = await catchUpAsync(actual, actual.lastSeen + elapsed, {
      onProgress: (done, total) => updates.push([done, total]),
      yieldControl: async () => { yields++; },
    });
    assert.deepEqual(actual, expected); assert.deepEqual(asyncResult, result);
    assert.deepEqual(updates[0], [0, result.hours]);
    if (result.hours) assert.deepEqual(updates.at(-1), [result.hours, result.hours]);
    if (elapsed > MAX_OFFLINE_MS) assert.ok(yields > 1, 'long runs yield between short tasks');
    validateSave(actual);
  }
});
test('cooperative catch-up preserves paused games and clock rollback', async () => {
  for (const paused of [true, false]) {
    const expected = business(); expected.paused = paused;
    const actual = structuredClone(expected);
    assert.deepEqual(await catchUpAsync(actual, 0), catchUp(expected, 0));
    assert.deepEqual(actual, expected);
    assert.deepEqual(await catchUpAsync(actual, HOUR_MS * 720), catchUp(expected, HOUR_MS * 720));
    assert.deepEqual(actual, expected);
  }
});
test('cancelling a working copy leaves the original save and timestamp untouched', async () => {
  const original = business(), before = structuredClone(original), working = structuredClone(original);
  const controller = new AbortController();
  await assert.rejects(catchUpAsync(working, MAX_OFFLINE_MS, {
    signal: controller.signal,
    onProgress: done => { if (done > 0) controller.abort(); },
    yieldControl: async () => {},
  }), { name: 'AbortError' });
  assert.deepEqual(original, before);
  assert.equal(working.lastSeen, original.lastSeen);
});
