import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, advanceHours, catchUp, HOUR_MS, validateSave, setLife, careerStats, wealth, personalStats, jobOpportunities, personalCoursePreview, startPersonalCourse, changePersonalJob, negotiatePersonalSalary } from '../engine.js';
const near = (a, b) => assert.ok(Math.abs(a - b) < .001, `${a} ≠ ${b}`);
const unchangedAfter = (s, action) => { const before = structuredClone(s); assert.throws(action); assert.deepEqual(s, before); };

test('v6 migration preserves private money, employment, reports and history in every work mode', () => {
  for (const mode of ['full', 'part', 'independent']) {
    const s = createGame(0); setLife(s, 'job', mode); advanceHours(s, 800);
    s.version = 6; delete s.career.development;
    const before = structuredClone(s), restored = validateSave(s);
    assert.deepEqual(s, before); assert.equal(restored.version, 9);
    near(wealth(restored), wealth(s)); assert.equal(restored.jobIncome, s.jobIncome);
    assert.deepEqual(restored.report, s.report); assert.deepEqual(restored.career.incomeHistory, s.career.incomeHistory);
    assert.equal(restored.career.development.salary, 2400); assert.equal(restored.career.development.training, null);
    assert.equal(restored.career.development.experience, 0);
    setLife(restored, 'job', 'full'); assert.equal(restored.jobIncome, 2400);
  }
  const custom = createGame(0); custom.version = 6; custom.jobIncome = 3200; delete custom.career.development;
  assert.equal(validateSave(custom).career.development.salary, 3200);
});
test('personal study spends private money once and unlocks a better job through skills and experience', () => {
  const s = createGame(0), cash = s.entities.private.cash;
  unchangedAfter(s, () => changePersonalJob(s, 'advisor'));
  startPersonalCourse(s, 'communication'); near(s.entities.private.cash, cash - 700); near(s.report.private.costs, 700);
  unchangedAfter(s, () => startPersonalCourse(s, 'expertise'));
  advanceHours(s, 539); assert.ok(s.career.development.training); assert.equal(s.career.development.completed, 0);
  advanceHours(s, 1); assert.equal(s.career.development.training, null); assert.equal(s.career.development.completed, 1);
  assert.equal(s.career.development.skills.communication, 32); assert.equal(s.jobIncome, 2400);
  assert.ok(s.career.milestones.includes('qualification'));
  assert.equal(jobOpportunities(s).find(job => job.id === 'advisor').eligible, false);
  advanceHours(s, 1620); assert.equal(jobOpportunities(s).find(job => job.id === 'advisor').eligible, true);
  const before = s.entities.private.cash; changePersonalJob(s, 'advisor');
  assert.equal(s.jobIncome, 3000); assert.equal(s.entities.private.cash, before);
  assert.ok(s.career.milestones.includes('jobChange')); unchangedAfter(s, () => changePersonalJob(s, 'advisor'));
  unchangedAfter(s, () => changePersonalJob(s, 'director')); validateSave(s);
});
test('new jobs and part-time pay flow hourly into the ledger and remain excluded from independent income', () => {
  const s = createGame(0); startPersonalCourse(s, 'communication'); advanceHours(s, 2160); changePersonalJob(s, 'advisor');
  advanceHours(s, 360); setLife(s, 'job', 'part'); assert.equal(s.jobIncome, 1500);
  advanceHours(s, 360); near(s.lastReport.rows.private.income, 2250); near(s.lastReport.rows.private.tax, 187.5);
  near(careerStats(s).independentIncome, 0);
  setLife(s, 'job', 'independent'); assert.equal(s.jobIncome, 0);
  setLife(s, 'job', 'full'); assert.equal(s.jobIncome, 3000); validateSave(s);
});
test('part-time and career breaks speed study while employment experience reflects actual workload', () => {
  for (const [mode, hours, months] of [['full', 720, 1], ['part', 480, 1 / 3], ['independent', 360, 0]]) {
    const s = createGame(0); setLife(s, 'job', mode);
    assert.equal(personalCoursePreview(s, 'expertise').hours, hours);
    startPersonalCourse(s, 'expertise'); advanceHours(s, hours);
    assert.equal(s.career.development.training, null); near(personalStats(s).experience, months);
    assert.ok(s.career.development.skills.expertise >= 32); validateSave(s);
  }
  const s = createGame(0); startPersonalCourse(s, 'expertise'); advanceHours(s, 360);
  setLife(s, 'job', 'independent'); assert.equal(personalStats(s).trainingHours, 180);
  advanceHours(s, 180); assert.equal(s.career.development.completed, 1);
});
test('salary negotiation requires tenure, keeps its cooldown across work modes and caps salary', () => {
  const s = createGame(0); unchangedAfter(s, () => negotiatePersonalSalary(s));
  advanceHours(s, 2160); assert.ok(personalStats(s).raise > 0); negotiatePersonalSalary(s);
  const salary = s.jobIncome; assert.ok(salary > 2400); assert.ok(s.career.milestones.includes('payRise'));
  unchangedAfter(s, () => negotiatePersonalSalary(s));
  setLife(s, 'job', 'part'); assert.equal(s.jobIncome, salary / 2);
  setLife(s, 'job', 'independent'); unchangedAfter(s, () => negotiatePersonalSalary(s));
  setLife(s, 'job', 'full'); assert.equal(s.jobIncome, salary); unchangedAfter(s, () => negotiatePersonalSalary(s));
  advanceHours(s, 4320); negotiatePersonalSalary(s); assert.ok(s.jobIncome > salary);
  s.career.development.skills.expertise = 100; advanceHours(s, 4320); negotiatePersonalSalary(s);
  assert.equal(s.jobIncome, 3000); advanceHours(s, 4320); unchangedAfter(s, () => negotiatePersonalSalary(s)); validateSave(s);
});
test('a job change resets the negotiation window and declares its own starting salary', () => {
  const s = createGame(0); startPersonalCourse(s, 'communication'); advanceHours(s, 2160); negotiatePersonalSalary(s);
  changePersonalJob(s, 'advisor'); assert.equal(s.jobIncome, 3000);
  unchangedAfter(s, () => negotiatePersonalSalary(s)); advanceHours(s, 2160);
  negotiatePersonalSalary(s); assert.ok(s.jobIncome > 3000);
  setLife(s, 'job', 'independent'); changePersonalJob(s, 'advisor'); assert.equal(s.career.job, 'full');
  assert.ok(s.jobIncome > 3000); validateSave(s);
});
test('unaffordable, unknown, unqualified and fully learned courses cannot mutate a save', () => {
  const s = createGame(0);
  unchangedAfter(s, () => startPersonalCourse(s, 'leadership'));
  unchangedAfter(s, () => startPersonalCourse(s, '__proto__'));
  unchangedAfter(s, () => changePersonalJob(s, 'unknown'));
  s.entities.private.cash = 100; unchangedAfter(s, () => startPersonalCourse(s, 'expertise'));
  s.entities.private.cash = 25000; s.career.development.skills.expertise = 100;
  unchangedAfter(s, () => startPersonalCourse(s, 'expertise'));
  s.career.development.skills.communication = 99; startPersonalCourse(s, 'communication'); advanceHours(s, 540);
  assert.equal(s.career.development.skills.communication, 100); validateSave(s);
});
test('training, pay, experience and milestones are identical online, offline and after reloading mid-course', () => {
  const online = createGame(0); startPersonalCourse(online, 'communication'); const offline = structuredClone(online);
  for (let hour = 1; hour <= 720; hour++) catchUp(online, hour * HOUR_MS);
  catchUp(offline, 270 * HOUR_MS); const restored = validateSave(offline); catchUp(restored, 720 * HOUR_MS);
  assert.deepEqual(online, restored); assert.deepEqual(validateSave(online), online);
  const paused = createGame(0); startPersonalCourse(paused, 'expertise'); paused.paused = true;
  const development = structuredClone(paused.career.development); catchUp(paused, 720 * HOUR_MS);
  assert.deepEqual(paused.career.development, development);
});
test('save validation rejects corrupt personal development and inconsistent salary', () => {
  for (const corrupt of [
    s => { delete s.career.development; }, s => { s.career.development.role = '__proto__'; },
    s => { s.career.development.skills.expertise = NaN; }, s => { s.career.development.skills.communication = 101; },
    s => { s.career.development.salary = -1; }, s => { s.jobIncome = 3000; },
    s => { s.career.development.experience = 10; }, s => { s.career.development.tenure = -1; },
    s => { s.career.development.training = { courseId: 'unknown', remaining: 10 }; },
    s => { s.career.development.training = { courseId: 'expertise', remaining: 0 }; },
    s => { s.career.development.training = { courseId: 'expertise', remaining: 999999 }; },
  ]) { const s = createGame(0); corrupt(s); assert.throws(() => validateSave(s)); }
});
