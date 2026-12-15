// Company work, individual contracts and a delegatable organisation. No browser dependencies.
export const DEPARTMENTS = { contracts: 'Verträge abschließen', marketing: 'Kunden gewinnen', claims: 'Schadensprüfung', payouts: 'Schadensauszahlung', investments: 'Investments', reinsurance: 'Rückversicherung', support: 'Kundensupport', mixed: 'Gemischtes Team', all: 'Geschäftsführung' };
export const workAreas = owner => owner === 'insurance' ? ['contracts', 'marketing', 'claims', 'payouts', 'investments', 'reinsurance', 'support'] : ['contracts', 'marketing', 'investments', 'support'];
export const LEVELS = { employee: 'Mitarbeiter', lead: 'Teamleitung', director: 'Geschäftsleitung' };
export const SKILLS = { expertise: 'Fachwissen', sales: 'Vertrieb', leadership: 'Führung' };
export const COURSES = {
  expertise: { name: 'Fachseminar', cost: 180, hours: 96, gain: 15, raise: .08 },
  sales: { name: 'Vertrieb & Kampagnen', cost: 150, hours: 72, gain: 15, raise: .08 },
  leadership: { name: 'Personalführung', cost: 240, hours: 120, gain: 20, raise: .12 },
};
const OWNERS = ['bank', 'insurance'];
const MONTH = 720, YEAR = 8640;
const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
const sum = (xs, fn = x => x) => xs.reduce((total, item) => total + fn(item), 0);
const basePremium = [720, 420, 3600];
const names = ['Alina', 'Ben', 'Clara', 'Deniz', 'Emma', 'Finn', 'Greta', 'Hadi', 'Ida', 'Jan', 'Kira', 'Leon', 'Mina', 'Noah', 'Ola', 'Pia'];
const surnames = ['Wagner', 'Richter', 'Koch', 'Becker', 'Schulz', 'Krüger', 'Wolf', 'Neumann', 'Braun', 'Keller', 'Schmidt', 'Yilmaz'];
const policy = () => ({ mode: 'review', loanLimit: 10000, riskLimit: .06, marketingBudget: 100, investmentBudget: 10000, claimLimit: 10000, minCapital: .18, minSolvency: 1.5, price: 1.1, repeatMarketing: false, repeatInvestments: false, renewReinsurance: false, reinsuranceShare: .4 });
const companyState = () => ({ manual: false, staff: [], candidates: [], tasks: [], contracts: [], campaigns: [], claims: [], unprocessedClaims: 0, reinsurance: null, reputation: .65, history: [], arrears: 0, leads: 0 });
export const createOperations = seed => ({ version: 1, seed: (seed ^ 0x3b9aca07) >>> 0, companies: Object.fromEntries(OWNERS.map(owner => [owner, companyState()])) });
function random(s) {
  let value = s.operations.seed += 0x6D2B79F5;
  value = Math.imul(value ^ value >>> 15, value | 1); value ^= value + Math.imul(value ^ value >>> 7, value | 61);
  s.operations.seed >>>= 0;
  return ((value ^ value >>> 14) >>> 0) / 4294967296;
}
function personName(s) { return `${names[Math.floor(random(s) * names.length)]} ${surnames[Math.floor(random(s) * surnames.length)]}`; }
function record(s, owner, text) {
  const history = s.operations.companies[owner].history;
  history.unshift({ hour: s.hour, text }); history.length = Math.min(30, history.length);
}
function office(s, owner) {
  if (!OWNERS.includes(owner) || !s.entities[owner].founded || s.entities[owner].closed) throw new Error('Ein aktives Unternehmen wählen.');
  return s.operations.companies[owner];
}
export function officePayroll(s, owner) { return sum(s.operations.companies[owner].staff, e => e.salary); }
function charge(s, owner, amount, kind = 'costs') { s.entities[owner].cash -= amount; s.report[owner][kind] += amount; }
function candidate(s, owner, department, rank) {
  const expertise = Math.round(35 + random(s) * 35), sales = Math.round(30 + random(s) * 45);
  const leadership = Math.round((rank === 'director' ? 65 : rank === 'lead' ? 40 : 15) + random(s) * 20);
  const areas = department === 'all' || department === 'mixed' && rank === 'lead' ? workAreas(owner) : department === 'mixed' ? ['contracts', 'marketing', 'support'] : [department];
  const knowledge = Object.fromEntries(workAreas(owner).map(area => [area, areas.includes(area) ? (area === 'marketing' ? sales : expertise) : Math.round(15 + random(s) * 15)]));
  return { id: s.serial++, name: personName(s), department, areas, knowledge, rank, salary: Math.round((rank === 'director' ? 650 : rank === 'lead' ? 240 : 70) + (expertise + sales + leadership) * (rank === 'employee' ? .25 : .5)), skills: { expertise, sales, leadership } };
}
export function refreshCandidates(s, owner) {
  const c = s.operations.companies[owner];
  c.candidates = [['mixed', 'employee'], ['contracts', 'employee'], ['marketing', 'employee'], ['support', 'employee'], ['mixed', 'lead'], ['all', 'director']].map(([department, rank]) => candidate(s, owner, department, rank));
}
function newTask(s, owner, kind, fields = {}) {
  const c = s.operations.companies[owner];
  if (c.tasks.length >= 40) return null;
  const task = { id: s.serial++, kind, name: personName(s), status: 'pending', assignee: null, remaining: 0, quality: 50, created: s.hour, escalated: false, ...fields };
  c.tasks.push(task); return task;
}
function lead(s, owner, segment = -1) {
  if (owner === 'insurance') {
    const line = segment < 0 ? Math.floor(random(s) * 3) : segment;
    return newTask(s, owner, 'prospect', { target: 'policy', line, risk: +(.75 + random(s) * .8).toFixed(2), maxPrice: +(1.05 + random(s) * .45).toFixed(2), price: s.insurance.policy.price });
  }
  if (random(s) < .5) return newTask(s, owner, 'prospect', { target: 'account', amount: 5000, rate: s.bank.policy.depositRate });
  const amount = Math.round((2000 + random(s) * 5000) / 500) * 500;
  return newTask(s, owner, 'prospect', { target: 'loan', amount, risk: +(.012 + random(s) * .055).toFixed(3), rate: s.macro.rate + s.bank.policy.spread, term: s.board.product?.term || 60, collateral: s.board.product?.collateral || .4 });
}
export function initialiseOffice(s, owner, preserveCoverage = false) {
  const c = s.operations.companies[owner];
  c.manual = true; c.tasks = []; c.contracts = []; c.campaigns = []; c.claims = []; c.unprocessedClaims = 0; c.leads = 0;
  c.reinsurance = owner === 'insurance' && preserveCoverage ? { share: s.insurance.policy.reinsurance, expires: s.hour + YEAR, loading: 1.24 + s.macro.stress * .3 } : null;
  c.reputation = owner === 'insurance' ? s.insurance.reputation : .65;
  refreshCandidates(s, owner);
  if (owner === 'insurance') {
    let remaining = 250;
    for (let line = 0; line < 3; line++) {
      const count = Math.min(remaining, Math.floor(s.insurance.clients[line])); remaining -= count;
      for (let n = 0; n < count; n++) c.contracts.push({ id: s.serial++, kind: 'policy', name: personName(s), line, premium: basePremium[line] * s.insurance.policy.price, risk: 1, deductible: 0, nextRenewal: s.hour + YEAR, status: 'active', created: s.hour });
    }
  } else {
    const count = Math.min(250, Math.floor(s.bank.deposits / 5000));
    for (let n = 0; n < count; n++) c.contracts.push({ id: s.serial++, kind: 'account', name: personName(s), amount: 5000, rate: s.bank.policy.depositRate, status: 'active', created: s.hour });
  }
  if (owner === 'insurance' && s.insurance.reserves > 0) registerClaim(s, s.insurance.reserves);
  lead(s, owner); lead(s, owner);
  if (owner === 'insurance' && !c.reinsurance) newTask(s, owner, 'reinsurance', { name: 'Rückversicherung verhandeln', share: s.insurance.policy.reinsurance, months: 12 });
  record(s, owner, 'Du führst das operative Geschäft selbst. Mitarbeiter und Führungskräfte werden erst nach deiner Einstellung aktiv.');
}
export function hireEmployee(s, owner, id) {
  const c = office(s, owner), applicant = c.candidates.find(e => e.id === id);
  if (!applicant || c.staff.length >= 60) throw new Error('Bewerbung nicht mehr verfügbar oder 60 Personen im Unternehmen erreicht.');
  if (s.entities[owner].cash < applicant.salary * 3 || c.arrears > .01) throw new Error('Drei Monatsgehälter müssen im Unternehmen bereitliegen; offene Gehälter zuerst ausgleichen.');
  c.staff.push({ ...structuredClone(applicant), parentId: null, teamName: applicant.rank === 'employee' ? '' : `Team ${applicant.name.split(' ').at(-1)}`, experience: 0, training: null, policy: policy() });
  c.candidates = c.candidates.filter(e => e.id !== id);
  record(s, owner, `${applicant.name} eingestellt · ${LEVELS[applicant.rank]} · ${applicant.salary} €/Monat.`);
}
function employee(s, owner, id) {
  const c = office(s, owner), e = c.staff.find(e => e.id === id);
  if (!e) throw new Error('Person ist nicht mehr im Unternehmen.');
  return { c, e };
}
export function dismissEmployee(s, owner, id) {
  const { c, e } = employee(s, owner, id);
  c.staff = c.staff.filter(p => p.id !== id);
  for (const report of c.staff) if (report.parentId === id) report.parentId = null;
  for (const task of c.tasks) if (task.assignee === id) { task.status = 'pending'; task.assignee = null; task.remaining = 0; }
  record(s, owner, `${e.name} verlässt das Unternehmen. Offene Aufgaben sind wieder auf deinem Schreibtisch.`);
}
export function managerCapacity(e) { return 2 + Math.floor(e.skills.leadership / 20); }
export function setSupervisor(s, owner, id, parentId) {
  const { c, e } = employee(s, owner, id);
  if (parentId === null) { e.parentId = null; return; }
  const boss = c.staff.find(p => p.id === parentId);
  const rank = { employee: 0, lead: 1, director: 2 };
  if (!boss || rank[boss.rank] <= rank[e.rank] || !e.areas.every(area => boss.areas.includes(area)) || c.staff.filter(p => p.parentId === parentId && p.id !== id).length >= managerCapacity(boss)) throw new Error('Eine übergeordnete Führungskraft mit passenden Arbeitsbereichen und freier Führungsspanne wählen.');
  e.parentId = parentId;
  record(s, owner, `${e.name} berichtet jetzt an ${boss.name}.`);
}
export function setWorkAreas(s, owner, id, areas, teamName) {
  const { c, e } = employee(s, owner, id);
  if (!Array.isArray(areas) || !areas.length || new Set(areas).size !== areas.length || !areas.every(area => workAreas(owner).includes(area)) || e.rank === 'director' && areas.length !== workAreas(owner).length || typeof teamName !== 'string' || teamName.length > 40 || e.rank !== 'employee' && !teamName.trim()) throw new Error('Mindestens einen passenden Arbeitsbereich und einen Teamnamen bis 40 Zeichen wählen. Die Geschäftsleitung verantwortet alle Bereiche.');
  const boss = c.staff.find(p => p.id === e.parentId);
  if (boss && !areas.every(area => boss.areas.includes(area)) || c.staff.some(p => p.parentId === id && !p.areas.every(area => areas.includes(area)))) throw new Error('Die Arbeitsbereiche müssen zur Führungskraft und zu allen Teammitgliedern passen. Zuerst die Berichtslinien oder Aufgaben anpassen.');
  e.areas = [...areas]; e.department = e.rank === 'director' ? 'all' : areas.length > 1 ? 'mixed' : areas[0]; e.teamName = teamName.trim();
  if (!areas.includes('marketing')) e.policy.repeatMarketing = false;
  if (!areas.includes('investments')) e.policy.repeatInvestments = false;
  if (!areas.includes('reinsurance')) e.policy.renewReinsurance = false;
  for (const task of c.tasks) if (task.assignee === id && !areas.includes(departmentFor(task))) { task.assignee = null; task.status = 'pending'; task.remaining = 0; }
  record(s, owner, `${e.name}: Arbeitsbereiche und Teamzuschnitt aktualisiert.`);
}
export function promoteEmployee(s, owner, id) {
  const { e } = employee(s, owner, id);
  if (e.training) throw new Error('Eine Beförderung ist nach der laufenden Fortbildung möglich.');
  const target = e.rank === 'employee' ? 'lead' : e.rank === 'lead' ? 'director' : null;
  if (!target || e.skills.leadership < (target === 'lead' ? 35 : 65)) throw new Error('Für Teamleitung sind 35, für Geschäftsleitung 65 Führungspunkte nötig.');
  const salary = Math.ceil(e.salary * (target === 'lead' ? 1.65 : 1.8));
  if (s.entities[owner].cash < salary * 3) throw new Error('Für die Beförderung fehlen drei neue Monatsgehälter als Reserve.');
  e.rank = target; e.salary = salary; e.parentId = null;
  if (target === 'director') { e.department = 'all'; e.areas = workAreas(owner); }
  if (!e.teamName) e.teamName = `Team ${e.name.split(' ').at(-1)}`;
  for (const task of s.operations.companies[owner].tasks) if (task.assignee === e.id) { task.assignee = null; task.status = 'pending'; task.remaining = 0; }
  record(s, owner, `${e.name} zur ${LEVELS[target]} befördert · neues Gehalt ${salary} €/Monat.`);
}
export function trainEmployee(s, owner, id, courseId, context) {
  const { c, e } = employee(s, owner, id), course = COURSES[courseId];
  if (!Object.hasOwn(COURSES, courseId) || e.training || e.skills[courseId] >= 100) throw new Error('Eine verfügbare Fortbildung mit ausbaufähiger Fähigkeit wählen.');
  if (context.available(s, owner) < course.cost) throw new Error('Frei verfügbares Unternehmenskapital für die Fortbildung fehlt.');
  charge(s, owner, course.cost);
  e.training = { courseId, remaining: course.hours };
  for (const task of c.tasks) if (task.assignee === id && task.status === 'working') { task.status = 'pending'; task.assignee = null; task.remaining = 0; }
  record(s, owner, `${e.name}: ${course.name} begonnen. Während der Fortbildung fällt die Person im Betrieb aus; danach steigen Fähigkeit und Gehalt.`);
}
export function setManagerPolicy(s, owner, id, settings) {
  const { e } = employee(s, owner, id), p = { ...e.policy, ...settings };
  if (e.rank === 'employee' || !['review', 'delegate'].includes(p.mode) || !Number.isFinite(p.loanLimit) || p.loanLimit < 0 || p.loanLimit > 1e7 || !Number.isFinite(p.riskLimit) || p.riskLimit < .005 || p.riskLimit > .2 || !Number.isFinite(p.marketingBudget) || p.marketingBudget < 0 || p.marketingBudget > 5000 || !Number.isFinite(p.minCapital) || p.minCapital < .145 || p.minCapital > .5 || !Number.isFinite(p.minSolvency) || p.minSolvency < 1.25 || p.minSolvency > 5 || !Number.isFinite(p.price) || p.price < .8 || p.price > 1.6 || typeof p.repeatMarketing !== 'boolean') throw new Error('Führungsauftrag und Entscheidungsgrenzen prüfen.');
  if (!Number.isFinite(p.investmentBudget) || p.investmentBudget < 0 || p.investmentBudget > 1e7 || !Number.isFinite(p.claimLimit) || p.claimLimit < 0 || p.claimLimit > 1e7 || !Number.isFinite(p.reinsuranceShare) || p.reinsuranceShare < 0 || p.reinsuranceShare > .9 || typeof p.repeatInvestments !== 'boolean' || typeof p.renewReinsurance !== 'boolean') throw new Error('Grenzen für Kapitalanlage, Schäden und Rückversicherung prüfen.');
  e.policy = p; record(s, owner, `${e.name}: Führungsauftrag aktualisiert · ${p.mode === 'delegate' ? 'Standardentscheidungen delegiert' : 'Entscheidungen bleiben bei dir'}.`);
}
export function reportingChain(c, e) {
  const chain = [], seen = new Set([e.id]);
  while (e.parentId !== null) {
    const parent = c.staff.find(p => p.id === e.parentId);
    if (!parent || seen.has(parent.id)) break;
    chain.push(parent); seen.add(parent.id); e = parent;
  }
  return chain;
}
export const departmentFor = task => ({ campaign: 'marketing', prospect: 'marketing', claim_review: 'claims', claim_pay: 'payouts', investment: 'investments', reinsurance: 'reinsurance', support: 'support' }[task.kind] || 'contracts');
export function assignTask(s, owner, taskId, staffId) {
  const c = office(s, owner), task = c.tasks.find(t => t.id === taskId), person = c.staff.find(e => e.id === staffId);
  if (!task || task.status === 'working' || !person || person.rank !== 'employee' || person.training || !person.areas.includes(departmentFor(task)) || c.tasks.some(t => t.assignee === staffId && t.status === 'working')) throw new Error('Eine offene Aufgabe und einen freien Mitarbeiter mit passendem Arbeitsbereich wählen.');
  if (person.parentId !== null) throw new Error('Diese Person wird von ihrer Führungskraft eingeteilt. Für direkte Zuweisung zuerst die Berichtslinie ändern.');
  startTask(task, person);
}
function startTask(task, e) {
  task.assignee = e.id; task.status = 'working'; task.escalated = false;
  const skill = e.knowledge[departmentFor(task)];
  task.remaining = Math.max(4, Math.ceil(40 * (1 - skill / 125))); task.quality = skill;
}
export function takeTask(s, owner, id) {
  const c = office(s, owner), task = c.tasks.find(t => t.id === id);
  if (!task) throw new Error('Aufgabe nicht mehr offen.');
  task.status = 'pending'; task.assignee = null; task.remaining = 0; task.escalated = true;
}
export function planCampaign(s, owner, fields) {
  const c = office(s, owner);
  if (!['local', 'search', 'broker'].includes(fields.channel) || !Number.isFinite(fields.budget) || fields.budget < 20 || fields.budget > 5000 || ![1, 3].includes(fields.months) || ![-1, 0, 1, 2].includes(fields.segment) || c.tasks.filter(t => t.kind === 'campaign').length + c.campaigns.filter(t => t.remaining > 0 || t.ready >= 1).length >= 6) throw new Error('Kampagne mit 20–5.000 € Gesamtbudget, ein oder drei Monaten und gültiger Zielgruppe wählen (maximal sechs offen/aktiv).');
  const task = newTask(s, owner, 'campaign', { name: 'Neue Kampagne', channel: fields.channel, budget: fields.budget, months: fields.months, segment: fields.segment });
  if (!task) throw new Error('Der Schreibtisch ist voll. Zuerst offene Aufgaben bearbeiten.');
  return task.id;
}
export function campaignForecast(budget, channel, quality = 50, reputation = .65) {
  return budget / (1 + budget / 1800) / ({ local: 65, search: 80, broker: 115 }[channel]) * (.65 + quality / 100) * ((.5 + reputation) / 1.15);
}
function removeTask(c, task) { c.tasks = c.tasks.filter(t => t !== task); }
function chainAllows(c, task, e) {
  const chain = reportingChain(c, e);
  if (!chain.length || chain.some(boss => boss.training || boss.policy.mode !== 'delegate')) return false;
  return chain.every(boss => task.kind === 'campaign' ? task.budget <= boss.policy.marketingBudget : ['loan', 'board_loan'].includes(task.kind) ? task.amount <= boss.policy.loanLimit && task.risk <= boss.policy.riskLimit : task.kind.startsWith('claim_') ? c.claims.find(claim => claim.id === task.claimId).amount <= boss.policy.claimLimit : task.kind === 'reinsurance' ? task.share <= boss.policy.reinsuranceShare : true);
}
export function syncBoard(s, context) {
  const c = s.operations.companies.bank;
  if (!c.manual || s.entities.bank.closed || !s.entities.bank.founded) return;
  c.tasks = c.tasks.filter(task => task.kind !== 'board_loan' || s.board.applications.some(a => a.id === task.applicationId));
  for (const a of s.board.applications) if (!c.tasks.some(task => task.applicationId === a.id)) newTask(s, 'bank', 'board_loan', { name: context.borrowerName(a.borrowerId), applicationId: a.id, amount: a.amount, term: a.term, risk: context.applicationAssessment(s, a.id).high });
}
export function completeBoardOperation(s, id) { const c = s.operations.companies.bank; c.tasks = c.tasks.filter(task => task.applicationId !== id); }
export function planInvestment(s, owner, offerId, face, context) {
  const c = office(s, owner), quote = context.quotes(s).find(q => q.id === offerId);
  if (!quote || !Number.isFinite(face) || face < 10000 || face % 10000 !== 0 || face > 1e9 || c.tasks.some(t => t.kind === 'investment')) throw new Error('Eine verfügbare Anlage wählen; Anleihen in 10.000-€-Schritten. Maximal ein offener Investmentauftrag.');
  const task = newTask(s, owner, 'investment', { name: quote.name, offerId, face });
  if (!task) throw new Error('Der Schreibtisch ist voll.'); return task.id;
}
export function planReinsurance(s, owner, share) {
  const c = office(s, owner);
  if (owner !== 'insurance' || !Number.isFinite(share) || share < 0 || share > .9 || c.tasks.some(t => t.kind === 'reinsurance')) throw new Error('Rückversicherungsquote zwischen 0 und 90 % wählen; einen vorhandenen Auftrag zuerst bearbeiten.');
  const task = newTask(s, owner, 'reinsurance', { name: 'Rückversicherung verhandeln', share, months: 12 });
  if (!task) throw new Error('Der Schreibtisch ist voll.'); return task.id;
}
export function registerClaim(s, amount) {
  if (amount <= 0) return;
  const c = s.operations.companies.insurance;
  if (c.claims.filter(claim => claim.status !== 'paid').length >= 200) { c.unprocessedClaims += amount; return; }
  const insured = c.contracts.filter(contract => contract.kind === 'policy' && contract.status === 'active');
  const claim = { id: s.serial++, name: insured.length ? insured[Math.floor(random(s) * insured.length)].name : 'Schaden aus dem Altbestand', amount, originalAmount: amount, covered: amount * (.85 + random(s) * .15), status: 'unreviewed', created: s.hour };
  c.claims.push(claim); newTask(s, 'insurance', 'claim_review', { name: claim.name, claimId: claim.id });
  record(s, 'insurance', `${claim.name}: ${Math.round(amount)} € Nettoschaden reserviert. Prüfung und Auszahlung sind getrennte Aufgaben.`);
}
export function heldClaims(s) { const c = s.operations.companies.insurance; return c.manual ? c.unprocessedClaims + sum(c.claims.filter(claim => claim.status !== 'paid'), claim => claim.amount) : 0; }
export function reinsuranceCover(s) {
  const c = s.operations.companies.insurance;
  return c.manual ? c.reinsurance && c.reinsurance.expires > s.hour ? c.reinsurance.share : 0 : s.insurance.policy.reinsurance;
}
export function reinsuranceLoading(s) { return s.operations.companies.insurance.manual && s.operations.companies.insurance.reinsurance ? s.operations.companies.insurance.reinsurance.loading : 1.24 + s.macro.stress * .3; }
export function taskPreview(s, owner, id, values = {}, context) {
  const c = office(s, owner), task = c.tasks.find(t => t.id === id);
  if (!task) throw new Error('Vorgang ist bereits bearbeitet.');
  const result = { blocked: '', premium: 0, rate: 0, capitalRatio: 0, solvency: 0 };
  if (task.kind === 'board_loan') return context.applicationPreview(s, task.applicationId, values.secured ? 'secured' : 'standard');
  if (task.kind === 'campaign') { if (task.budget > context.available(s, owner)) result.blocked = 'Frei verfügbares Kapital für das Gesamtbudget fehlt.'; return result; }
  if (['prospect', 'support', 'claim_review'].includes(task.kind)) return result;
  if (task.kind === 'claim_pay') { result.payment = c.claims.find(claim => claim.id === task.claimId).amount; if (s.entities[owner].cash < result.payment) result.blocked = 'Kasse reicht für die bereits reservierte Auszahlung nicht aus.'; return result; }
  if (task.kind === 'reinsurance') {
    const share = values.share ?? task.share;
    if (!Number.isFinite(share) || share < 0 || share > .9) throw new Error('Rückversicherung zwischen 0 und 90 % wählen.');
    result.share = share; result.premium = share * context.insuranceStats(s).expected * (1.24 + s.macro.stress * .3 - Math.max(0, task.quality - 50) / 1000); return result;
  }
  if (task.kind === 'investment') {
    const copy = structuredClone(s);
    const quote = context.quotes(s).find(q => q.id === task.offerId);
    result.cost = quote.type === 'bond' ? task.face * quote.price * 1.002 : quote.price * (quote.type === 'property' ? 1.025 : 1.01);
    try { context.buyAsset(copy, owner, task.offerId, task.face); if (owner === 'bank') result.capitalRatio = context.bankStats(copy).capitalRatio; else result.solvency = context.insuranceStats(copy).solvency; } catch (error) { result.blocked = error.message; }
    return result;
  }
  if (c.contracts.filter(t => t.status === 'active').length >= 500 && !task.contractId) result.blocked = '500 aktive Einzelverträge erreicht.';
  if (task.kind === 'policy' || task.kind === 'renewal') {
    const price = values.price ?? task.price, deductible = values.deductible ?? 0;
    if (!Number.isFinite(price) || price < .8 || price > 1.6 || ![0, 500].includes(deductible)) throw new Error('Prämienfaktor zwischen 80 und 160 % und Selbstbehalt 0 oder 500 € wählen.');
    result.premium = basePremium[task.line] * price * (deductible ? .9 : 1);
    const projection = { ...s, insurance: { ...s.insurance, clients: [...s.insurance.clients] }, operations: { ...s.operations, companies: { ...s.operations.companies, insurance: { ...c, contracts: c.contracts.filter(x => x.id !== task.contractId) } } } };
    if (!task.contractId) projection.insurance.clients[task.line]++;
    projection.operations.companies.insurance.contracts.push({ kind: 'policy', status: 'active', line: task.line, premium: result.premium, risk: task.risk, deductible });
    result.solvency = context.insuranceStats(projection).solvency;
    if (result.solvency < 1.25) result.blocked = 'Solvenz würde unter 125 % fallen. Mehr Eigenkapital oder Rückversicherung nötig.';
    result.accepted = price * (deductible ? .95 : 1) <= task.maxPrice;
  } else if (task.kind === 'loan') {
    const secured = values.secured || false;
    result.rate = task.rate - (secured ? .004 : 0);
    result.collateral = Math.min(.9, task.collateral + (secured ? .25 : 0));
    result.pd = task.risk * (1 - Math.max(0, task.quality - 50) / 200) * (secured ? .85 : 1);
    result.weight = Math.max(.3, 1 - result.collateral * .55);
    const bank = context.bankStats(s);
    result.capitalRatio = bank.capital / Math.max(1, bank.rwa + task.amount * result.weight);
    if (s.entities.bank.cash - task.amount < s.bank.deposits * .2 || result.capitalRatio < .145) result.blocked = 'Kredit würde den Kassenpuffer von 20 % oder die Kapitalquote von 14,5 % unterschreiten.';
  } else if (task.kind === 'account') {
    result.rate = values.rate ?? task.rate;
    if (!Number.isFinite(result.rate) || result.rate < 0 || result.rate > .08) throw new Error('Einlagenzins zwischen 0 und 8 % wählen.');
  }
  return result;
}
export function decideTask(s, owner, id, choice, values = {}, context, automatic = false) {
  const c = office(s, owner), task = c.tasks.find(t => t.id === id);
  if (!task || !['approve', 'reject'].includes(choice)) throw new Error('Vorgang und Entscheidung prüfen.');
  if (task.status === 'working' && !automatic) throw new Error('Für einen eigenen Eingriff zuerst die Aufgabe zur Chefsache machen.');
  if (choice === 'reject') {
    if (task.kind === 'board_loan') { context.decideApplication(s, task.applicationId, 'reject'); record(s, owner, `${task.name}: Firmenkreditantrag abgelehnt.`); return 'rejected'; }
    if (task.kind.startsWith('claim_')) {
      const claim = c.claims.find(x => x.id === task.claimId);
      if (task.kind === 'claim_review') { claim.status = 'documents'; removeTask(c, task); newTask(s, owner, 'support', { name: claim.name, issue: 'Schadenunterlagen nachfordern', claimId: claim.id }); }
      else { task.status = 'pending'; task.assignee = null; task.remaining = 0; task.escalated = true; }
      record(s, owner, `${claim.name}: Schaden zur Klärung zurückgestellt. Die Reserve bleibt gebunden.`); return 'rejected';
    }
    if (task.kind === 'renewal') {
      const contract = c.contracts.find(x => x.id === task.contractId);
      if (contract?.status === 'active') { contract.status = 'closed'; s.insurance.clients[contract.line] = Math.max(0, s.insurance.clients[contract.line] - 1); }
    }
    if (task.kind === 'support') { c.reputation = Math.max(0, c.reputation - .02); if (owner === 'insurance') s.insurance.reputation = c.reputation; }
    removeTask(c, task); record(s, owner, `${task.name}: ${task.kind === 'campaign' ? 'Kampagnenplan verworfen' : 'Vorgang abgelehnt'}.`); return 'rejected';
  }
  const preview = taskPreview(s, owner, id, values, context);
  if (preview.blocked) throw new Error(preview.blocked);
  if (task.kind === 'board_loan') {
    const outcome = context.decideApplication(s, task.applicationId, values.secured ? 'secured' : 'standard');
    removeTask(c, task); record(s, owner, `${task.name}: Firmenkreditantrag ${outcome === 'approved' ? 'bewilligt' : 'nicht abgeschlossen'}${automatic ? ' · durch das Team' : ''}.`); return outcome;
  }
  if (task.kind === 'prospect') {
    task.kind = task.target; delete task.target; task.status = 'pending'; task.assignee = null; task.remaining = 0; task.escalated = false;
    record(s, owner, `${task.name}: Kunde gewonnen. Der Vertragsabschluss ist ein eigener Vorgang.`); return 'qualified';
  }
  if (task.kind === 'campaign') {
    charge(s, owner, task.budget);
    c.campaigns.push({ id: task.id, channel: task.channel, budget: task.budget, months: task.months, segment: task.segment, remaining: task.months * MONTH, ready: 0, leadsRemaining: campaignForecast(task.budget, task.channel, task.quality, c.reputation), totalLeads: campaignForecast(task.budget, task.channel, task.quality, c.reputation), quality: task.quality });
  } else if (task.kind === 'claim_review') {
    const claim = c.claims.find(x => x.id === task.claimId);
    const settlement = values.verify === false ? claim.amount : Math.min(claim.amount, claim.covered + (claim.originalAmount - claim.covered) * Math.max(0, 1 - task.quality / 100));
    const released = claim.amount - settlement;
    s.insurance.reserves = Math.max(0, s.insurance.reserves - released); s.report.insurance.losses -= released;
    claim.amount = settlement; claim.status = 'approved';
    newTask(s, owner, 'claim_pay', { name: claim.name, claimId: claim.id });
  } else if (task.kind === 'claim_pay') {
    const claim = c.claims.find(x => x.id === task.claimId);
    s.entities.insurance.cash -= claim.amount; s.insurance.reserves = Math.max(0, s.insurance.reserves - claim.amount); claim.status = 'paid';
  } else if (task.kind === 'investment') {
    context.buyAsset(s, owner, task.offerId, task.face);
  } else if (task.kind === 'reinsurance') {
    c.reinsurance = { share: preview.share, expires: s.hour + task.months * MONTH, loading: 1.24 + s.macro.stress * .3 - Math.max(0, task.quality - 50) / 1000 };
  } else if (task.kind === 'support') {
    c.reputation = Math.min(1, c.reputation + .005); if (owner === 'insurance') s.insurance.reputation = c.reputation;
    if (task.claimId) { const claim = c.claims.find(x => x.id === task.claimId); if (claim) { claim.status = 'unreviewed'; newTask(s, owner, 'claim_review', { name: claim.name, claimId: claim.id }); } }
  } else if (task.kind === 'policy' || task.kind === 'renewal') {
    if (!preview.accepted) { removeTask(c, task); record(s, owner, `${task.name}: Das Angebot war zu teuer; kein Abschluss.`); if (task.contractId) { const old = c.contracts.find(x => x.id === task.contractId); if (old?.status === 'active') { old.status = 'closed'; s.insurance.clients[old.line] = Math.max(0, s.insurance.clients[old.line] - 1); } } return 'lost'; }
    const contract = { id: task.contractId || task.id, kind: 'policy', name: task.name, line: task.line, premium: preview.premium, risk: task.risk, deductible: values.deductible || 0, nextRenewal: s.hour + YEAR, status: 'active', created: s.hour };
    if (task.contractId) c.contracts = c.contracts.map(x => x.id === task.contractId ? contract : x);
    else { c.contracts.push(contract); s.insurance.clients[task.line]++; }
  } else if (task.kind === 'account') {
    s.bank.deposits += task.amount; s.entities.bank.cash += task.amount; s.bank.clients = s.bank.deposits / 5000;
    c.contracts.push({ id: task.id, kind: 'account', name: task.name, amount: task.amount, rate: preview.rate, status: 'active', created: s.hour });
  } else if (task.kind === 'loan') {
    s.entities.bank.cash -= task.amount; s.entities.bank.cash += task.amount * .006; s.report.bank.income += task.amount * .006;
    s.bank.loans.push({ amount: task.amount, rate: preview.rate, pd: preview.pd, weight: preview.weight, remaining: task.term * MONTH, vintage: Math.floor(s.hour / MONTH), collateral: preview.collateral, operationId: task.id });
    c.contracts.push({ id: task.id, kind: 'loan', name: task.name, amount: task.amount, rate: preview.rate, status: 'active', created: s.hour });
  }
  const completed = { campaign: 'Kampagne gestartet', renewal: 'Vertrag verlängert', claim_review: 'Schaden geprüft, Auszahlung separat freigegeben', claim_pay: 'Schaden ausgezahlt', investment: 'Investment ausgeführt', reinsurance: 'Rückversicherung für zwölf Monate abgeschlossen', support: 'Kundenanliegen bearbeitet' };
  removeTask(c, task); record(s, owner, `${task.name}: ${completed[task.kind] || 'Vertrag abgeschlossen'}${automatic ? ' · vom Team entschieden' : ' · von dir entschieden'}.`);
  return 'approved';
}
export function requestRenewal(s, owner, id) {
  const c = office(s, owner), contract = c.contracts.find(x => x.id === id && x.status === 'active');
  if (owner !== 'insurance' || !contract || contract.kind !== 'policy' || c.tasks.some(t => t.contractId === id)) throw new Error('Für diesen Vertrag ist bereits ein Vorgang offen oder keine Verlängerung möglich.');
  const task = newTask(s, owner, 'renewal', { name: contract.name, line: contract.line, risk: contract.risk, price: s.insurance.policy.price, maxPrice: 1.15 + random(s) * .4, contractId: id });
  if (!task) throw new Error('Der Schreibtisch ist voll.');
  return task.id;
}
export function insuranceAdjustments(s) {
  const c = s.operations?.companies.insurance;
  if (!c?.manual) return { premium: 0, expected: 0 };
  let premium = 0, expected = 0;
  const severity = [3600, 3800, 27000], frequency = [.13, .065, .09];
  for (const contract of c.contracts) if (contract.status === 'active' && contract.kind === 'policy') {
    premium += contract.premium - basePremium[contract.line] * s.insurance.policy.price;
    expected += frequency[contract.line] * (Math.max(0, severity[contract.line] - contract.deductible) * contract.risk - severity[contract.line]) * (1 + s.macro.inflation * 4);
  }
  return { premium, expected };
}
export function insuredExposure(s, line) {
  const severity = [3600, 3800, 27000][line];
  let exposure = s.insurance.clients[line];
  if (s.operations.companies.insurance.manual) for (const c of s.operations.companies.insurance.contracts) if (c.kind === 'policy' && c.status === 'active' && c.line === line) exposure += c.risk * Math.max(0, 1 - c.deductible / severity) - 1;
  return Math.max(0, exposure);
}
export function depositInterest(s) {
  const c = s.operations.companies.bank;
  let interest = s.bank.deposits * s.bank.policy.depositRate;
  if (c.manual) for (const contract of c.contracts) if (contract.status === 'active' && contract.kind === 'account') interest += contract.amount * (contract.rate - s.bank.policy.depositRate);
  return Math.max(0, interest);
}
export function operationsHour(s, context) {
  syncBoard(s, context);
  for (const owner of OWNERS) {
    if (!s.entities[owner].founded || s.entities[owner].closed) continue;
    const c = s.operations.companies[owner];
    if (!c.manual) continue;
    const wages = officePayroll(s, owner) / MONTH;
    const due = wages + Math.min(c.arrears, Math.max(100, officePayroll(s, owner)) / MONTH);
    const paid = Math.min(Math.max(0, s.entities[owner].cash), due);
    charge(s, owner, paid); s.report[owner].costs += wages - paid;
    s.entities[owner].debt = Math.max(0, s.entities[owner].debt + wages - paid); c.arrears = Math.max(0, c.arrears + wages - paid);
    for (const e of c.staff) if (e.training) {
      e.training.remaining--;
      if (e.training.remaining <= 0) {
        const course = COURSES[e.training.courseId];
        e.skills[e.training.courseId] = Math.min(100, e.skills[e.training.courseId] + course.gain);
        if (e.training.courseId === 'expertise') for (const area of e.areas) e.knowledge[area] = Math.min(100, e.knowledge[area] + course.gain / e.areas.length);
        if (e.training.courseId === 'sales') e.knowledge.marketing = Math.min(100, e.knowledge.marketing + course.gain);
        e.salary = Math.ceil(e.salary * (1 + course.raise)); e.training = null;
        record(s, owner, `${e.name}: Fortbildung abgeschlossen. Neues Gehalt ${e.salary} €/Monat.`);
      }
    }
    for (const task of [...c.tasks]) if (task.status === 'working') {
      const worker = c.staff.find(e => e.id === task.assignee);
      if (!worker || worker.training || reportingChain(c, worker).some(boss => boss.training)) continue;
      task.remaining--;
      if (task.remaining <= 0) {
        task.status = 'review';
        if (chainAllows(c, task, worker)) {
          const chain = reportingChain(c, worker), settings = chain[0].policy;
          const preview = taskPreview(s, owner, task.id, { price: settings.price }, context);
          const safe = !preview.blocked && (!preview.capitalRatio || chain.every(b => preview.capitalRatio >= b.policy.minCapital)) && (!preview.solvency || chain.every(b => preview.solvency >= b.policy.minSolvency)) && (task.kind !== 'investment' || chain.every(b => preview.cost <= b.policy.investmentBudget));
          if (safe) decideTask(s, owner, task.id, 'approve', { price: settings.price }, context, true);
          else { task.escalated = true; record(s, owner, `${task.name}: Entscheidung übersteigt den Führungsauftrag und wartet auf dich.`); }
        } else task.escalated = true;
      }
    }
    for (const worker of c.staff) if (worker.rank === 'employee' && !worker.training && worker.parentId !== null && !c.tasks.some(t => t.assignee === worker.id && t.status === 'working') && !reportingChain(c, worker).some(boss => boss.training)) {
      const task = c.tasks.find(t => t.status === 'pending' && !t.escalated && worker.areas.includes(departmentFor(t)));
      if (task) startTask(task, worker);
    }
    // A monthly budget pays once at launch. Leads are delivered over the campaign's duration.
    for (const campaign of c.campaigns) {
      if (campaign.remaining > 0) {
        const generated = Math.min(campaign.leadsRemaining, campaign.totalLeads / (campaign.months * MONTH));
        campaign.remaining--; campaign.leadsRemaining = Math.max(0, campaign.leadsRemaining - generated); campaign.ready += generated;
        if (campaign.remaining === 0) campaign.ready = Math.floor(campaign.ready) + (random(s) < campaign.ready % 1 ? 1 : 0);
      }
      while (campaign.ready >= 1 && c.tasks.length < 40) { lead(s, owner, campaign.segment); campaign.ready--; }
    }
    c.leads = Math.min(40, c.leads + (owner === 'insurance' ? 1.5 : 2) * (.5 + c.reputation) / MONTH);
    while (c.leads >= 1 && c.tasks.length < 40) { lead(s, owner); c.leads--; }
    if (s.hour % 24 === 0) {
      for (const contract of c.contracts) if (contract.kind === 'loan' && contract.status === 'active' && !s.bank.loans.some(l => l.operationId === contract.id)) contract.status = 'closed';
      for (const contract of c.contracts) if (contract.kind === 'policy' && contract.status === 'active' && contract.nextRenewal <= s.hour && !c.tasks.some(t => t.contractId === contract.id) && c.tasks.length < 40) requestRenewal(s, owner, contract.id);
      c.contracts = [...c.contracts.filter(t => t.status === 'active'), ...c.contracts.filter(t => t.status === 'closed').slice(-30)];
      c.campaigns = [...c.campaigns.filter(t => t.remaining > 0 || t.ready >= 1), ...c.campaigns.filter(t => t.remaining <= 0 && t.ready < 1).slice(-6)];
      c.claims = [...c.claims.filter(t => t.status !== 'paid'), ...c.claims.filter(t => t.status === 'paid').slice(-30)];
      if (owner === 'insurance') {
        if (c.unprocessedClaims > 0 && c.claims.filter(claim => claim.status !== 'paid').length < 200) { const amount = c.unprocessedClaims; c.unprocessedClaims = 0; registerClaim(s, amount); }
        for (const claim of c.claims) if (claim.status !== 'paid' && !c.tasks.some(t => t.claimId === claim.id) && c.tasks.length < 40) newTask(s, owner, claim.status === 'approved' ? 'claim_pay' : claim.status === 'documents' ? 'support' : 'claim_review', { name: claim.name, claimId: claim.id, ...(claim.status === 'documents' ? { issue: 'Schadenunterlagen nachfordern' } : {}) });
        if ((!c.reinsurance || c.reinsurance.expires <= s.hour + MONTH) && !c.tasks.some(t => t.kind === 'reinsurance') && c.tasks.length < 40) {
          const boss = c.staff.find(e => e.rank !== 'employee' && e.policy.renewReinsurance && e.areas.includes('reinsurance'));
          newTask(s, owner, 'reinsurance', { name: 'Rückversicherung verhandeln', share: boss?.policy.reinsuranceShare ?? s.insurance.policy.reinsurance, months: 12 });
        }
      }
      if (s.hour % 168 === 0 && c.tasks.length < 40 && !c.tasks.some(t => t.kind === 'support' && !t.claimId)) newTask(s, owner, 'support', { name: personName(s), issue: 'Frage zu Vertrag und Konditionen' });
      for (const boss of c.staff) if (boss.rank !== 'employee' && !boss.training && boss.policy.repeatMarketing && boss.policy.marketingBudget >= 20 && boss.areas.includes('marketing') && c.staff.some(e => e.rank === 'employee' && e.areas.includes('marketing') && reportingChain(c, e).some(m => m.id === boss.id)) && !c.tasks.some(t => t.kind === 'campaign') && !c.campaigns.some(t => t.remaining > 0 || t.ready >= 1) && c.tasks.length < 40) planCampaign(s, owner, { channel: 'search', budget: boss.policy.marketingBudget, months: 1, segment: -1 });
      if (s.hour % MONTH === 0 && !c.tasks.some(t => t.kind === 'investment') && c.tasks.length < 40) {
        const boss = c.staff.find(e => e.rank !== 'employee' && !e.training && e.policy.repeatInvestments && e.policy.investmentBudget >= 10000 && e.areas.includes('investments'));
        if (boss) planInvestment(s, owner, 'bund', 10000, context);
      }
    }
  }
}
export function operationsMonth(s) {
  for (const owner of OWNERS) {
    const c = s.operations.companies[owner];
    if (s.entities[owner].closed) {
      if (c.staff.length) record(s, owner, 'Unternehmen abgewickelt. Beschäftigung und laufende Aufgaben enden.');
      closeOffice(s, owner); continue;
    }
    for (const e of c.staff) { e.experience = Math.min(1200, e.experience + 1); if (!e.training) { const skill = e.rank !== 'employee' ? 'leadership' : e.department === 'marketing' ? 'sales' : 'expertise'; e.skills[skill] = Math.min(100, e.skills[skill] + .2); for (const area of e.areas) e.knowledge[area] = Math.min(100, e.knowledge[area] + .2 / e.areas.length); } }
    if (c.staff.length && c.arrears > officePayroll(s, owner) * 3) { c.staff = []; for (const task of c.tasks) { task.status = 'pending'; task.assignee = null; task.remaining = 0; } record(s, owner, 'Drei Monatsgehälter offen: Das Team ist zurückgetreten. Gehaltsschulden bleiben bestehen.'); }
    if (s.entities[owner].founded) refreshCandidates(s, owner);
  }
}
export function closeOffice(s, owner) {
  const c = s.operations.companies[owner];
  c.staff = []; c.tasks = []; c.campaigns = []; c.claims = []; c.unprocessedClaims = 0; c.reinsurance = null; c.arrears = 0;
  for (const contract of c.contracts) contract.status = 'closed';
  c.contracts = c.contracts.slice(-30);
}

export function validateOperations(s, sharedIds) {
  const fail = () => { throw new Error('Personal- oder Vertragsdaten im Spielstand sind beschädigt.'); };
  const number = (v, min = 0, max = 1e15) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
  const text = (v, max = 100) => typeof v === 'string' && v.length > 0 && v.length <= max;
  const unique = id => { if (!Number.isInteger(id) || !number(id, 1, s.serial - 1) || sharedIds.has(id)) fail(); sharedIds.add(id); };
  const o = s.operations;
  if (!o || o.version !== 1 || !number(o.seed, 0, 2 ** 32 - 1) || !o.companies) fail();
  for (const owner of OWNERS) {
    const c = o.companies[owner], allowed = workAreas(owner);
    if (!c || typeof c.manual !== 'boolean' || !number(c.reputation, 0, 1) || !number(c.leads, 0, 40.01) || !number(c.arrears) || c.arrears > s.entities[owner].debt + .1 || !number(c.unprocessedClaims) || !Array.isArray(c.claims) || c.claims.length > 300 || !Array.isArray(c.staff) || c.staff.length > 60 || !Array.isArray(c.candidates) || c.candidates.length > 6 || !Array.isArray(c.tasks) || c.tasks.length > 40 || !Array.isArray(c.contracts) || c.contracts.length > 600 || !Array.isArray(c.campaigns) || c.campaigns.length > 12 || !Array.isArray(c.history) || c.history.length > 30 || !c.history.every(h => number(h.hour, 0, s.hour) && text(h.text, 400))) fail();
    if (c.reinsurance !== null && (owner !== 'insurance' || !number(c.reinsurance?.share, 0, .9) || !number(c.reinsurance.expires, 0, s.hour + YEAR) || !number(c.reinsurance.loading, 1, 2))) fail();
    for (const person of [...c.staff, ...c.candidates]) {
      unique(person.id);
      if (!text(person.name) || !Object.hasOwn(DEPARTMENTS, person.department) || !Object.hasOwn(LEVELS, person.rank) || !Array.isArray(person.areas) || !person.areas.length || new Set(person.areas).size !== person.areas.length || !person.areas.every(area => allowed.includes(area)) || !person.knowledge || !allowed.every(area => number(person.knowledge[area], 0, 100)) || (person.rank === 'director' ? person.department !== 'all' || person.areas.length !== allowed.length : person.department !== (person.areas.length > 1 ? 'mixed' : person.areas[0])) || !number(person.salary, 1, 1e6) || !person.skills || !Object.keys(SKILLS).every(k => number(person.skills[k], 0, 100))) fail();
    }
    for (const e of c.staff) {
      const p = e.policy;
      if (!number(e.experience, 0, 1200) || typeof e.teamName !== 'string' || e.teamName.length > 40 || e.rank !== 'employee' && !e.teamName.trim() || !p || !['review', 'delegate'].includes(p.mode) || !number(p.loanLimit, 0, 1e7) || !number(p.riskLimit, .005, .2) || !number(p.marketingBudget, 0, 5000) || !number(p.investmentBudget, 0, 1e7) || !number(p.claimLimit, 0, 1e7) || !number(p.reinsuranceShare, 0, .9) || !number(p.minCapital, .145, .5) || !number(p.minSolvency, 1.25, 5) || !number(p.price, .8, 1.6) || !['repeatMarketing', 'repeatInvestments', 'renewReinsurance'].every(k => typeof p[k] === 'boolean') || (e.training !== null && (!Object.hasOwn(COURSES, e.training?.courseId) || !number(e.training.remaining, 1, COURSES[e.training.courseId].hours)))) fail();
      if (c.staff.filter(child => child.parentId === e.id).length > managerCapacity(e)) fail();
      if (e.parentId !== null) {
        const boss = c.staff.find(person => person.id === e.parentId), ranks = { employee: 0, lead: 1, director: 2 };
        if (!boss || ranks[boss.rank] <= ranks[e.rank] || !e.areas.every(area => boss.areas.includes(area))) fail();
      }
    }
    const activePolicies = [0, 0, 0]; let deposits = 0;
    for (const contract of c.contracts) {
      unique(contract.id);
      if (!text(contract.name) || !['policy', 'account', 'loan'].includes(contract.kind) || !['active', 'closed'].includes(contract.status) || !number(contract.created, 0, s.hour)) fail();
      if (contract.kind === 'policy') {
        if (owner !== 'insurance' || !Number.isInteger(contract.line) || !number(contract.line, 0, 2) || !number(contract.premium, 1, 1e6) || !number(contract.risk, .1, 3) || ![0, 500].includes(contract.deductible) || !number(contract.nextRenewal, 0, s.hour + YEAR)) fail();
        if (contract.status === 'active') activePolicies[contract.line]++;
      } else {
        if (owner !== 'bank' || !number(contract.amount, 1, 1e9) || !number(contract.rate, 0, 1)) fail();
        if (contract.kind === 'account' && contract.status === 'active') deposits += contract.amount;
      }
    }
    if (owner === 'insurance' && activePolicies.some((n, line) => n > s.insurance.clients[line] + .01) || owner === 'bank' && deposits > s.bank.deposits + .01) fail();
    for (const claim of c.claims) {
      unique(claim.id);
      if (owner !== 'insurance' || !text(claim.name) || !number(claim.originalAmount, .000001) || !number(claim.amount, 0, claim.originalAmount) || !number(claim.covered, 0, claim.originalAmount) || !['unreviewed', 'documents', 'approved', 'paid'].includes(claim.status) || !number(claim.created, 0, s.hour)) fail();
    }
    if (owner === 'insurance' && heldClaims(s) > s.insurance.reserves + .1 || owner === 'bank' && (c.claims.length || c.unprocessedClaims)) fail();
    const busy = new Set(), claimTasks = new Set(), renewals = new Set();
    for (const task of c.tasks) {
      unique(task.id);
      if (!text(task.name) || !['prospect', 'policy', 'renewal', 'account', 'loan', 'board_loan', 'campaign', 'claim_review', 'claim_pay', 'investment', 'reinsurance', 'support'].includes(task.kind) || !['pending', 'working', 'review'].includes(task.status) || !number(task.remaining, 0, 40) || !number(task.quality, 0, 100) || !number(task.created, 0, s.hour) || typeof task.escalated !== 'boolean') fail();
      if (task.assignee !== null && !c.staff.some(e => e.id === task.assignee && e.rank === 'employee' && e.areas.includes(departmentFor(task)))) fail();
      if (task.status === 'working') { if (task.assignee === null || task.remaining <= 0 || busy.has(task.assignee)) fail(); busy.add(task.assignee); }
      const kind = task.kind === 'prospect' ? task.target : task.kind;
      if (kind === 'board_loan' && (owner !== 'bank' || !s.board.applications.some(a => a.id === task.applicationId) || !number(task.amount, 1, 1e9) || !number(task.risk, 0, 1) || ![36, 60, 120].includes(task.term))) fail();
      if (task.kind === 'prospect' && !['policy', 'account', 'loan'].includes(task.target)) fail();
      if (kind === 'policy' || kind === 'renewal') {
        if (owner !== 'insurance' || !Number.isInteger(task.line) || !number(task.line, 0, 2) || !number(task.risk, .1, 3) || !number(task.maxPrice, .8, 2) || !number(task.price, .8, 1.6)) fail();
        if (kind === 'renewal') { if (renewals.has(task.contractId) || !c.contracts.some(contract => contract.id === task.contractId && contract.kind === 'policy' && contract.status === 'active')) fail(); renewals.add(task.contractId); }
      }
      if (kind === 'account' && (owner !== 'bank' || !number(task.amount, 1, 1e9) || !number(task.rate, 0, .08))) fail();
      if (kind === 'loan' && (owner !== 'bank' || !number(task.amount, 1, 1e9) || !number(task.risk, .001, .5) || !number(task.rate, 0, 1) || ![36, 60, 120].includes(task.term) || !number(task.collateral, 0, .9))) fail();
      if (kind === 'campaign' && (!['local', 'search', 'broker'].includes(task.channel) || !number(task.budget, 20, 5000) || ![1, 3].includes(task.months) || ![-1, 0, 1, 2].includes(task.segment))) fail();
      if (kind === 'investment' && (!['bund', 'stadt', 'netz', 'werk', 'nova', 'wohnen', 'logistik', 'solar', 'speicher'].includes(task.offerId) || !number(task.face, 10000, 1e9) || task.face % 10000 !== 0)) fail();
      if (kind === 'reinsurance' && (owner !== 'insurance' || !number(task.share, 0, .9) || task.months !== 12)) fail();
      if (task.claimId !== undefined) {
        const claim = c.claims.find(claim => claim.id === task.claimId);
        if (owner !== 'insurance' || claimTasks.has(task.claimId) || !claim || !['claim_review', 'claim_pay', 'support'].includes(kind) || kind === 'claim_review' && claim.status !== 'unreviewed' || kind === 'claim_pay' && claim.status !== 'approved' || kind === 'support' && claim.status !== 'documents') fail();
        claimTasks.add(task.claimId);
      } else if (kind.startsWith('claim_')) fail();
      if (kind === 'support' && !text(task.issue, 200)) fail();
    }
    for (const campaign of c.campaigns) {
      unique(campaign.id);
      if (!['local', 'search', 'broker'].includes(campaign.channel) || !number(campaign.budget, 20, 5000) || ![1, 3].includes(campaign.months) || ![-1, 0, 1, 2].includes(campaign.segment) || !number(campaign.remaining, 0, campaign.months * MONTH) || !number(campaign.ready, 0, 1000) || !number(campaign.totalLeads, 0, 1000) || !number(campaign.leadsRemaining, 0, campaign.totalLeads + .0001) || !number(campaign.quality, 0, 100)) fail();
    }
  }
  const loanIds = new Set();
  for (const loan of s.bank.loans) if (loan.operationId !== undefined) {
    const contract = o.companies.bank.contracts.find(contract => contract.id === loan.operationId && contract.kind === 'loan');
    if (!contract || loanIds.has(loan.operationId) || loan.amount > contract.amount + .01) fail(); loanIds.add(loan.operationId);
  }
}
