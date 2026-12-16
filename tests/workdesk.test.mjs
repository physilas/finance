import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, foundCompany, transfer, hireEmployee, setWorkAreas, setSupervisor, setManagerPolicy, assignTask, decideTask, takeTask, releaseTask, planReinsurance, planCampaign, advanceHours, catchUp, validateSave, reinsuranceCover, HOUR_MS } from '../engine.js';

const MONTH = 720, YEAR = 8640;
function business() {
  const s = createGame(0, 91); s.entities.private.cash = 300000;
  foundCompany(s, 'holding'); transfer(s, 'private', 'holding', 250000); foundCompany(s, 'insurance'); transfer(s, 'holding', 'insurance', 100000);
  const c = s.operations.companies.insurance;
  function hire(rank = 'employee') {
    const candidate = c.candidates.find(e => e.rank === rank);
    hireEmployee(s, 'insurance', candidate.id); return c.staff.find(e => e.id === candidate.id);
  }
  return { s, c, hire };
}
function fullDesk(fixture, protectedCases = false) {
  const { s, c } = fixture, template = c.tasks.find(t => t.kind === 'prospect');
  c.tasks = Array.from({ length: 40 }, (_, index) => ({ ...structuredClone(template), id: s.serial++, name: `Anfrage ${index + 1}` }));
  if (protectedCases) for (const task of c.tasks) takeTask(s, 'insurance', task.id);
}
function busyTeam() {
  const fixture = business(), { s, c, hire } = fixture;
  const insurance = c.tasks.find(t => t.kind === 'reinsurance'); decideTask(s, 'insurance', insurance.id, 'approve', { share: .4 });
  const worker = hire(), boss = hire('lead');
  setWorkAreas(s, 'insurance', worker.id, ['contracts', 'marketing', 'reinsurance'], '');
  worker.knowledge.marketing = 50; worker.knowledge.reinsurance = 50;
  const task = c.tasks.find(t => t.kind === 'prospect'); assignTask(s, 'insurance', task.id, worker.id);
  setSupervisor(s, 'insurance', worker.id, boss.id);
  setManagerPolicy(s, 'insurance', boss.id, { mode: 'delegate', renewReinsurance: true, reinsuranceShare: .4, price: .8, minSolvency: 1.25 });
  c.reinsurance.expires = MONTH; return { ...fixture, worker, boss, task };
}
test('a full desk immediately adds its reserved reinsurance slot and retains every pending or owner-held request', () => {
  for (const protectedCases of [false, true]) {
    const f = business(); fullDesk(f, protectedCases);
    const before = structuredClone(f.c.tasks); advanceHours(f.s, 1);
    assert.equal(f.c.tasks.length, 41); assert.deepEqual(f.c.tasks.filter(t => t.kind !== 'reinsurance'), before);
    assert.equal(f.c.tasks.filter(t => t.kind === 'reinsurance').length, 1);
    assert.deepEqual(validateSave(f.s), f.s);
    advanceHours(f.s, 50); assert.equal(f.c.tasks.length, 41); validateSave(f.s);
  }
});
test('manual reinsurance also uses the extra slot, rejects duplicates and keeps the ordinary desk bounded', () => {
  const f = business(); fullDesk(f);
  const id = planReinsurance(f.s, 'insurance', .6); assert.equal(f.c.tasks.length, 41);
  assert.ok(f.c.tasks.some(t => t.id === id && t.kind === 'reinsurance'));
  const before = structuredClone(f.s);
  assert.throws(() => planReinsurance(f.s, 'insurance', .5)); assert.deepEqual(f.s, before);
  assert.throws(() => planCampaign(f.s, 'insurance', { channel: 'local', budget: 100, months: 1, segment: -1 })); assert.deepEqual(f.s, before);
  validateSave(f.s);
});
test('reinsurance is generated on the first due hour rather than waiting for the next day', () => {
  const { s, c } = business();
  decideTask(s, 'insurance', c.tasks.find(t => t.kind === 'reinsurance').id, 'approve');
  c.reinsurance.expires = MONTH + 2;
  advanceHours(s, 1); assert.ok(!c.tasks.some(t => t.kind === 'reinsurance'));
  advanceHours(s, 1); assert.equal(c.tasks.filter(t => t.kind === 'reinsurance').length, 1); validateSave(s);
});
test('urgent reinsurance pauses a busy eligible worker and preserves progress and quality through save/reload and resumption', () => {
  const { s, c, worker, task } = busyTeam();
  const remaining = task.remaining, quality = task.quality;
  advanceHours(s, 1);
  const insurance = c.tasks.find(t => t.kind === 'reinsurance');
  assert.equal(insurance.status, 'working'); assert.equal(insurance.assignee, worker.id);
  assert.equal(task.status, 'pending'); assert.equal(task.assignee, null); assert.equal(task.remaining, remaining); assert.equal(task.quality, quality);
  const restored = validateSave(s); assert.deepEqual(restored, s);
  advanceHours(s, 24); advanceHours(restored, 24); assert.deepEqual(restored, s);
  assert.ok(!c.tasks.includes(insurance)); assert.equal(task.status, 'working'); assert.equal(task.remaining, remaining); assert.equal(task.quality, quality);
  advanceHours(s, 1); assert.equal(task.remaining, remaining - 1); assert.equal(reinsuranceCover(s), .4); validateSave(s);
});
test('a free eligible colleague takes reinsurance without interrupting other ongoing work', () => {
  const { s, c, hire, boss, task } = busyTeam(), free = hire();
  setWorkAreas(s, 'insurance', free.id, ['reinsurance'], ''); setSupervisor(s, 'insurance', free.id, boss.id);
  const remaining = task.remaining; advanceHours(s, 1);
  assert.equal(task.status, 'working'); assert.equal(task.remaining, remaining - 1);
  assert.equal(c.tasks.find(t => t.kind === 'reinsurance').assignee, free.id); validateSave(s);
});
test('owner custody and missing employee capabilities are respected when prioritising reinsurance', () => {
  for (const ownerHeld of [true, false]) {
    const { s, c, worker, task } = busyTeam();
    const id = planReinsurance(s, 'insurance', .4);
    if (ownerHeld) takeTask(s, 'insurance', id);
    else setWorkAreas(s, 'insurance', worker.id, ['contracts', 'marketing'], '');
    const remaining = task.remaining; advanceHours(s, 1);
    assert.equal(task.status, 'working'); assert.equal(task.remaining, remaining - 1);
    assert.equal(c.tasks.find(t => t.id === id).status, 'pending');
    if (ownerHeld) { releaseTask(s, 'insurance', id); advanceHours(s, 1); assert.equal(task.status, 'pending'); }
    validateSave(s);
  }
});
test('an idle worker starts reinsurance before older customer requests', () => {
  const { s, c, hire } = business(), worker = hire(), boss = hire('lead');
  setWorkAreas(s, 'insurance', worker.id, ['marketing', 'reinsurance'], ''); setSupervisor(s, 'insurance', worker.id, boss.id);
  advanceHours(s, 1);
  assert.equal(c.tasks.find(t => t.status === 'working').kind, 'reinsurance'); validateSave(s);
});
test('prepared reinsurance is approved before other prepared work in the same hour', () => {
  const { s, c, hire } = business(), worker = hire(), boss = hire('lead');
  setWorkAreas(s, 'insurance', worker.id, ['contracts', 'reinsurance'], ''); setSupervisor(s, 'insurance', worker.id, boss.id);
  setManagerPolicy(s, 'insurance', boss.id, { mode: 'delegate', minSolvency: 1.25, price: .8 });
  const request = c.tasks.find(t => t.kind === 'prospect'); decideTask(s, 'insurance', request.id, 'approve');
  request.name = 'Vorbereiteter Kundenvertrag'; request.maxPrice = 2;
  const insurance = c.tasks.find(t => t.kind === 'reinsurance');
  for (const task of [request, insurance]) Object.assign(task, { status: 'review', assignee: worker.id, remaining: 0 });
  advanceHours(s, 1);
  const approval = c.history.findIndex(h => h.text.includes('Vorbereiteter Kundenvertrag: Vertrag abgeschlossen'));
  const renewal = c.history.findIndex(h => h.text.includes('Rückversicherung verhandeln:') && h.text.includes('abgeschlossen'));
  assert.ok(approval >= 0 && renewal > approval, 'History is newest first, so the reinsurance approval must be older'); validateSave(s);
});
test('a permanently full desk renews cover repeatedly and identically online and offline', () => {
  const f = business(); fullDesk(f, true);
  const { s, c, hire } = f, worker = hire(), boss = hire('lead');
  setWorkAreas(s, 'insurance', worker.id, ['reinsurance'], ''); setSupervisor(s, 'insurance', worker.id, boss.id);
  setManagerPolicy(s, 'insurance', boss.id, { mode: 'delegate', renewReinsurance: true, reinsuranceShare: .4 });
  const offline = structuredClone(s);
  for (let hour = 1; hour <= YEAR * 2; hour++) {
    catchUp(s, hour * HOUR_MS);
    if (hour > 40) assert.equal(reinsuranceCover(s), .4);
    assert.ok(c.tasks.length <= 41);
  }
  catchUp(offline, YEAR * 2 * HOUR_MS); assert.deepEqual(offline, s);
  assert.ok(c.reinsurance.expires > YEAR * 2); assert.equal(c.tasks.filter(t => t.ownerHeld).length, 40); validateSave(s);
});
test('save validation permits only one reserved reinsurance slot, not arbitrary extra tasks or duplicate renewals', () => {
  const f = business(); fullDesk(f); planReinsurance(f.s, 'insurance', .4); validateSave(f.s);
  const duplicate = structuredClone(f.s), d = duplicate.operations.companies.insurance;
  d.tasks.push({ ...d.tasks.at(-1), id: duplicate.serial++ }); assert.throws(() => validateSave(duplicate));
  const overflow = structuredClone(f.s), c = overflow.operations.companies.insurance;
  c.tasks[c.tasks.length - 1] = { ...c.tasks[0], id: overflow.serial++ }; assert.throws(() => validateSave(overflow));
});
