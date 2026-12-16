import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, foundCompany, transfer, hireEmployee, advanceHours, catchUp, validateSave, wealth, assessEmployee, workAreas, HOUR_MS } from '../engine.js';

function company(owner = 'insurance') {
  const s = createGame(0, 91); s.entities.private.cash = 300000;
  foundCompany(s, 'holding'); transfer(s, 'private', 'holding', 250000);
  foundCompany(s, owner); transfer(s, 'holding', owner, 150000);
  return s;
}
const office = (s, owner = 'insurance') => s.operations.companies[owner];
function hire(s, owner = 'insurance') {
  const candidate = office(s, owner).candidates[0];
  hireEmployee(s, owner, candidate.id); return office(s, owner).staff[0];
}
const width = range => range.high - range.low;
function containsScore(range, score) {
  assert.ok(range.low <= Math.round(score) && range.high >= Math.round(score), `${score} outside ${range.low}–${range.high}`);
  assert.ok(range.low >= 0 && range.high <= 100);
}

test('applicant assessments cover every company area, stay stable and never alter simulation state', () => {
  for (const owner of ['bank', 'insurance']) {
    const s = company(owner), before = structuredClone(s);
    for (const person of office(s, owner).candidates) {
      const assessment = assessEmployee(s, owner, person);
      assert.deepEqual(Object.keys(assessment.knowledge), workAreas(owner));
      for (const key of workAreas(owner)) {
        containsScore(assessment.knowledge[key], person.knowledge[key]);
        assert.ok(width(assessment.knowledge[key]) > 0);
      }
      for (const [key, score] of Object.entries(person.skills)) containsScore(assessment.skills[key], score);
      for (let visit = 0; visit < 10; visit++) assert.deepEqual(assessEmployee(s, owner, person), assessment);
      assert.ok(person.career.every(entry => Number.isInteger(entry.years) && entry.years > 0));
    }
    assert.deepEqual(s, before);
  }
});

test('hiring and save reload preserve the first impression and prior career', () => {
  const s = company(), applicant = office(s).candidates[0];
  const firstImpression = assessEmployee(s, 'insurance', applicant), career = structuredClone(applicant.career);
  const person = hire(s), restored = validateSave(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(person.career, career);
  assert.deepEqual(assessEmployee(s, 'insurance', person), firstImpression);
  assert.deepEqual(assessEmployee(restored, 'insurance', office(restored).staff[0]), firstImpression);
});

test('relevant prior experience reduces uncertainty without changing actual abilities', () => {
  const s = company(), person = office(s).candidates[0];
  person.career = [];
  const junior = assessEmployee(s, 'insurance', person), abilities = structuredClone(person.knowledge);
  person.career = [{ sector: 'investments', years: 12 }];
  const specialist = assessEmployee(s, 'insurance', person);
  assert.ok(width(specialist.knowledge.investments) < width(junior.knowledge.investments));
  assert.deepEqual(specialist.knowledge.marketing, junior.knowledge.marketing);
  assert.deepEqual(person.knowledge, abilities);
});

test('every estimate converges over twelve months, including unused areas and boundary scores', () => {
  const s = company(), person = hire(s);
  Object.assign(person.knowledge, { contracts: 0, marketing: 100, investments: 53.4 });
  let previous;
  for (const months of [0, 1, 3, 6, 9, 11, 12]) {
    s.hour = person.joinedHour + months * 720;
    const assessment = assessEmployee(s, 'insurance', person);
    for (const kind of ['skills', 'knowledge']) for (const [key, range] of Object.entries(assessment[kind])) {
      containsScore(range, person[kind][key]);
      if (previous) assert.ok(width(range) <= width(previous[kind][key]));
      if (months === 12) assert.deepEqual(range, { low: Math.round(person[kind][key]), high: Math.round(person[kind][key]) });
    }
    previous = assessment;
  }
  validateSave(s);
});

test('knowing an employee takes twelve full months from hiring, even across calendar boundaries', () => {
  const s = company(); advanceHours(s, 719);
  const person = hire(s), joinedHour = s.hour;
  advanceHours(s, 1);
  assert.equal(person.experience, 1);
  assert.equal(assessEmployee(s, 'insurance', person).months, 1 / 720);
  advanceHours(s, 12 * 720 - 2);
  assert.ok(assessEmployee(s, 'insurance', person).familiarity < 1);
  advanceHours(s, 1);
  assert.equal(s.hour - joinedHour, 12 * 720);
  assert.equal(assessEmployee(s, 'insurance', person).familiarity, 1);
  validateSave(s);
});

test('offline work and online work reveal the same growing abilities and keep the prior career', () => {
  const online = company(), person = hire(online), career = structuredClone(person.career);
  const offline = structuredClone(online);
  for (let month = 1; month <= 12; month++) catchUp(online, HOUR_MS * 720 * month);
  catchUp(offline, HOUR_MS * 720 * 12);
  assert.deepEqual(offline, online);
  assert.deepEqual(office(online).staff[0].career, career);
  const assessment = assessEmployee(online, 'insurance', person);
  assert.equal(assessment.familiarity, 1);
  assert.equal(assessment.knowledge.contracts.low, Math.round(person.knowledge.contracts));
  validateSave(online);
});

test('v1.6 migration preserves the company and known tenure while adding stable prior careers', () => {
  const s = company(), person = hire(s); advanceHours(s, 6 * 720);
  const before = wealth(s), skills = structuredClone(person.skills), knowledge = structuredClone(person.knowledge);
  s.version = 5; s.operations.version = 2;
  for (const owner of ['bank', 'insurance']) {
    for (const p of [...office(s, owner).staff, ...office(s, owner).candidates]) { delete p.career; delete p.joinedHour; }
  }
  const original = structuredClone(s), restored = validateSave(s), restoredPerson = office(restored).staff[0];
  assert.deepEqual(s, original);
  assert.equal(wealth(restored), before);
  assert.deepEqual(restoredPerson.skills, skills); assert.deepEqual(restoredPerson.knowledge, knowledge);
  assert.equal(assessEmployee(restored, 'insurance', restoredPerson).months, 6);
  assert.deepEqual(restored.operations, validateSave(original).operations);
  assert.deepEqual(validateSave(restored), restored);
});

test('save validation rejects invalid careers and impossible hiring dates', () => {
  for (const corrupt of [
    person => { person.career = [{ sector: 'unknown', years: 5 }]; },
    person => { person.career = [{ sector: 'bank', years: -2 }]; },
    person => { person.career = [{ sector: 'bank', years: 1.5 }]; },
    person => { person.career = [{ sector: 'bank', years: 5 }, { sector: 'bank', years: 2 }]; },
    person => { person.career = [{ sector: 'bank', years: 30 }, { sector: 'insurance', years: 30 }]; },
    person => { person.joinedHour = 1; },
    person => { person.joinedHour = -.5; },
    person => { delete person.joinedHour; },
  ]) {
    const s = company(), person = hire(s); corrupt(person);
    assert.throws(() => validateSave(s));
  }
});
