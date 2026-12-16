// Fictional economic model. Monetary values are EUR; rates are annual decimals.
import * as Work from './operations.js';
import * as Personal from './personal.js';
import { CASH_FLOWS, blankCashFlow, moveCash } from './accounting.js';
export { PERSONAL_SKILLS, PERSONAL_JOBS, PERSONAL_COURSES, personalStats, jobOpportunities, personalCoursePreview } from './personal.js';
export { DEPARTMENTS, LEVELS, SKILLS, CAREER_SECTORS, COURSES, workAreas, assessEmployee, departmentFor, managerCapacity, reportingChain, officePayroll, campaignForecast, reinsuranceCover, effectivePremium, workTaskPriority } from './operations.js';
export const VERSION = 9;
export const HOUR_MS = 5000; // 720 game hours = one real hour.
export const MAX_OFFLINE_MS = 7 * 86400000;
export const OWNERS = ['private', 'holding', 'bank', 'insurance'];
export const NAMES = { private: 'Privat', holding: 'Holding', bank: 'Bank', insurance: 'Versicherung' };
const YEAR = 8640; // 12 months of 30 days, 24 hours each.
const TAX = .24;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const sum = (xs, fn = x => x) => xs.reduce((a, x, i) => a + fn(x, i), 0);
function random(s) {
  let t = s.seed += 0x6D2B79F5;
  t = Math.imul(t ^ t >>> 15, t | 1);
  t ^= t + Math.imul(t ^ t >>> 7, t | 61);
  s.seed >>>= 0;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
}
function normal(s) { return Math.sqrt(-2 * Math.log(Math.max(1e-8, random(s)))) * Math.cos(2 * Math.PI * random(s)); }
function poisson(s, lambda) {
  if (lambda > 25) return Math.max(0, Math.round(lambda + Math.sqrt(lambda) * normal(s)));
  const limit = Math.exp(-lambda); let p = 1, k = 0;
  do { p *= random(s); k++; } while (p > limit);
  return k - 1;
}
const entity = (cash, founded = true) => ({ cash, founded, assets: [], debt: 0, closed: false, taxLoss: 0, totalProfit: 0 });
const blankReport = (sinceHour = 0) => Object.fromEntries(OWNERS.map(id => [id, { income: 0, interest: 0, costs: 0, losses: 0, tax: 0, investment: 0, profit: 0, cashFlow: blankCashFlow(sinceHour) }]));
const careerState = jobIncome => ({ goal: 'home', lifestyle: 0, job: jobIncome === 0 ? 'independent' : jobIncome === 1200 ? 'part' : 'full', jobEarned: 0, dividends: 0, incomeHistory: [], milestones: [], development: Personal.personalState(jobIncome, jobIncome === 0 ? 'independent' : jobIncome === 1200 ? 'part' : 'full') });
const managementState = () => ({ team: [], arrears: 0, policy: { autoCredit: false, maxLoan: 10000, maxPd: .035, minCapital: .18, minLiquidity: 1.2, autoDividend: false } });
const boardState = () => ({ applications: [], decisions: [], relationships: Object.fromEntries(BORROWERS.map(b => [b.id, 0])), rivals: [{ id: 'direkt', won: 0, rate: .066 }, { id: 'hanse', won: 0, rate: .079 }], product: null });
const distributionState = () => Object.fromEntries(['bank', 'insurance', 'holding'].map(id => [id, { enabled: false, everyMonths: 1, mode: 'profit', value: 50, minCash: 0, minCapital: .18, minLiquidity: 1.2, minSolvency: 1.75, elapsed: 0, periodProfit: 0, lastPaid: 0, lastMonth: 0 }]));

export function createGame(now = Date.now(), seed = 193781) {
  const s = {
    version: VERSION, seed, hour: 0, serial: 1, lastSeen: now, remainder: 0, speed: 1, paused: false,
    macro: { rate: .03, inflation: .024, growth: .018, property: 1, stress: 0 },
    entities: { private: entity(25000), holding: entity(0, false), bank: entity(0, false), insurance: entity(0, false) },
    bank: { deposits: 0, clients: 0, policy: { depositRate: .022, spread: .038, risk: 1, marketing: 50 }, loans: [] },
    insurance: { policy: { price: 1.1, reinsurance: .4, marketing: 50, mix: 1 }, clients: [0, 0, 0], reserves: 0, reputation: .65 },
    salary: 0, jobIncome: 2400, report: blankReport(), lastReport: null, history: [{ month: 0, wealth: 25000 }],
    log: [{ hour: 0, text: 'Dein eigener Weg. 25.000 € Startkapital.', kind: 'good' }],
    achieved: [],
    career: careerState(2400), management: managementState(), financing: { notes: [] }, board: boardState(), operations: Work.createOperations(seed), distributions: distributionState(),
  };
  return s;
}

export function foundCompany(s, id) {
  if (!['holding', 'bank', 'insurance'].includes(id)) throw new Error('Unternehmen prüfen.');
  if (s.entities[id].founded && !s.entities[id].closed) throw new Error('Bereits gegründet.');
  if (id === 'holding') {
    if (s.entities.private.cash < 500) throw new Error('Für die Gründung fehlen 500 €.');
    spend(s, 'private', 'costs', 500); s.entities.holding.founded = true;
  } else {
    if (!s.entities.holding.founded) throw new Error('Zuerst eine Holding gründen.');
    const capital = id === 'bank' ? 20000 : 10000;
    if (s.entities.holding.cash < capital) throw new Error(`Die Holding benötigt ${capital.toLocaleString('de-DE')} € Eigenkapital.`);
    moveCash(s, 'holding', 'capitalOut', -capital);
    s.entities[id] = entity(0);
    moveCash(s, id, 'capitalIn', capital);
    if (id === 'bank') {
      s.bank.deposits = 0; s.bank.clients = 0;
      s.bank.loans = [];
      s.board.applications = []; createApplication(s);
    } else { s.insurance.clients = [0, 0, 0]; s.insurance.reserves = 0; }
    const office = s.operations.companies[id]; office.staff = []; office.arrears = 0;
    Work.initialiseOffice(s, id);
    if (id === 'bank') Work.syncBoard(s, workContext);
  }
  updateMilestones(s);
  log(s, `${NAMES[id]} gegründet. ${id === 'holding' ? 'Deine Unternehmen können jetzt wachsen.' : 'Das Kapital bleibt im Unternehmen gebunden.'}`, 'good');
}

export const ISSUERS = [
  { id: 'bund', name: 'Nordbund', sector: 'Staatsanleihe', rating: 0, coupon: .033, term: 36, spread: .003 },
  { id: 'stadt', name: 'Hafenstadt', sector: 'Kommunalanleihe', rating: 1, coupon: .039, term: 60, spread: .009 },
  { id: 'netz', name: 'Nordnetz', sector: 'Infrastruktur', rating: 2, coupon: .049, term: 84, spread: .019 },
  { id: 'werk', name: 'Atlas Werke', sector: 'Industrie', rating: 3, coupon: .065, term: 48, spread: .035 },
  { id: 'nova', name: 'Nova Energie', sector: 'Energie', rating: 4, coupon: .092, term: 36, spread: .062 },
];
const RATING = ['AAA', 'AA', 'A', 'BBB', 'BB', 'B', 'CCC'];
const PD = [.0004, .0012, .0035, .012, .038, .09, .2];
function credit(s, issuer) {
  return clamp(issuer.rating + (s.macro.growth < -.01 ? 1 : 0) + (s.macro.stress > .7 && issuer.rating > 2 ? 1 : 0), 0, 6);
}
function bondYield(s, issuer) { return Math.max(.002, s.macro.rate + issuer.spread + Math.max(0, credit(s, issuer) - issuer.rating) * .018 + s.macro.stress * issuer.spread); }
function bondPrice(coupon, yieldRate, months) {
  const r = yieldRate / 12;
  return coupon / 12 * (1 - (1 + r) ** -months) / r + (1 + r) ** -months;
}
export function quotes(s) {
  const bonds = ISSUERS.map(i => {
    const r = credit(s, i), y = bondYield(s, i);
    return { ...i, type: 'bond', price: bondPrice(i.coupon, y, i.term), yield: y, pd: PD[r], ratings: [RATING[r], RATING[clamp(r + (i.rating >= 3 ? 1 : 0), 0, 6)], RATING[r]], risk: r };
  });
  return [...bonds,
    { id: 'wohnen', type: 'property', name: 'Stadthaus', sector: 'Wohnen · 6 Einheiten', price: 480000 * s.macro.property, rent: 28800, vacancy: .055, maintenance: .012, risk: 2 },
    { id: 'logistik', type: 'property', name: 'Logistikhalle', sector: 'Gewerbe · 1 Mieter', price: 820000 * s.macro.property, rent: 65600, vacancy: .13, maintenance: .018, risk: 4 },
    { id: 'solar', type: 'project', name: 'Solarpark', sector: 'Infrastruktur · 10 Jahre', price: 200000, yield: .125, build: 6, term: 120, risk: 3 },
    { id: 'speicher', type: 'project', name: 'Batteriespeicher', sector: 'Infrastruktur · 8 Jahre', price: 350000, yield: .19, build: 12, term: 96, risk: 5 },
  ];
}
export function assetValue(s, a) {
  if (a.type === 'bond') {
    const issuer = ISSUERS.find(i => i.id === a.offerId);
    return a.face * bondPrice(a.coupon, bondYield(s, issuer), Math.max(1 / 720, a.remaining / 720));
  }
  if (a.type === 'property') return a.basePrice * s.macro.property;
  const age = (s.hour - a.bought) / 720;
  return a.cost * Math.max(.15, 1 - age / (a.term * 1.2)) * clamp(1 - (s.macro.rate - .03) * 5 + s.macro.growth, .65, 1.2);
}
export function equity(s, id) {
  const e = s.entities[id];
  let value = e.cash + sum(e.assets, a => assetValue(s, a)) - e.debt;
  if (id === 'bank') value += sum(s.bank.loans, l => l.amount) - s.bank.deposits;
  if (id === 'insurance') value -= s.insurance.reserves;
  return value;
}
export function wealth(s) {
  // Holding liabilities also stand against subsidiary value when its own equity is negative.
  return Math.max(0, equity(s, 'private')) + Math.max(0, equity(s, 'holding') + Math.max(0, equity(s, 'bank')) + Math.max(0, equity(s, 'insurance')));
}
export function balanceSheet(s, id) {
  const e = s.entities[id];
  const investments = sum(e.assets, a => assetValue(s, a));
  const loans = id === 'bank' ? sum(s.bank.loans, l => l.amount) : 0;
  const deposits = id === 'bank' ? s.bank.deposits : 0;
  const reserves = id === 'insurance' ? s.insurance.reserves : 0;
  const assets = e.cash + investments + loans;
  const liabilities = e.debt + deposits + reserves;
  return { cash: e.cash, investments, loans, deposits, reserves, debt: e.debt, assets, liabilities, equity: assets - liabilities };
}
// Campaign reach has diminishing returns; the effective budget scales with the business.
const campaignReach = (budget, capacity) => budget / (1 + budget / capacity);
function bankDemand(s, capitalRatio) {
  const b = s.bank, p = b.policy;
  const organic = clamp(.008 + (p.depositRate - s.macro.rate + .007) * 5 - s.macro.stress * .025 - (capitalRatio < .12 ? .06 : 0), -.09, .045);
  const conversion = clamp(Math.exp((p.depositRate - s.macro.rate + .007) * 25), .35, 1.8);
  const reach = campaignReach(p.marketing, Math.max(250, b.clients * 25));
  const paid = s.entities.bank.founded && !s.entities.bank.closed && capitalRatio >= .12 ? reach / 70 * conversion * Math.max(0, 1 - b.clients / 100000) * (1 - s.macro.stress * .4) : 0;
  return { paid, net: b.clients * organic + paid, deposits: b.deposits * organic + paid * 5000, blocked: capitalRatio < .12 };
}
export function bankStats(s) {
  const b = s.bank, e = s.entities.bank;
  const loans = sum(b.loans, l => l.amount);
  const rwa = sum(b.loans, l => l.amount * l.weight) + sum(e.assets, a => assetValue(s, a) * (a.type === 'bond' ? [.05, .1, .2, .5, 1, 1.2, 1.5][credit(s, ISSUERS.find(i => i.id === a.offerId))] : 1));
  const capital = equity(s, 'bank');
  const liquid = e.cash + sum(e.assets.filter(a => a.type === 'bond'), a => assetValue(s, a) * .85);
  const capitalRatio = capital / Math.max(1, rwa);
  return { loans, rwa, capital, capitalRatio, growth: bankDemand(s, capitalRatio), liquidity: liquid / Math.max(1, b.deposits * .2 + e.debt * .1), margin: (loans ? sum(b.loans, l => l.amount * l.rate) / loans : 0) - (b.deposits ? Work.depositInterest(s) / b.deposits : b.policy.depositRate), free: Math.max(0, Math.min(e.cash - b.deposits * .15, capital - Math.max(10000, rwa * .14))) };
}
export const LINES = [
  { name: 'Kfz', premium: 720, frequency: .13, severity: 3600, delay: 90, cat: .015 },
  { name: 'Wohnen', premium: 420, frequency: .065, severity: 3800, delay: 150, cat: .12 },
  { name: 'Gewerbe', premium: 3600, frequency: .09, severity: 27000, delay: 240, cat: .18 },
];
function insuranceDemand(s, solvency, premium) {
  const i = s.insurance, p = i.policy;
  if (!s.entities.insurance.founded || s.entities.insurance.closed) return { paid: 0, net: 0, lines: [0, 0, 0], blocked: true };
  if (solvency <= 1.25) return { paid: 0, net: -sum(i.clients) * .025, lines: i.clients.map(n => -n * .025), blocked: true };
  const rate = clamp((1.13 - p.price) * .25 - s.macro.stress * .01, -.08, .045);
  const reach = campaignReach(p.marketing, Math.max(200, premium / 12 * .35));
  const conversion = clamp(Math.exp((1.1 - p.price) * 4), .2, 1.6) * (1 - s.macro.stress * .4);
  const weights = [[.75, .24, .01], [.55, .35, .1], [.25, .25, .5]][p.mix];
  const focus = [[1.25, 1, .4], [1, 1, 1], [.7, .8, 2]][p.mix];
  const paid = i.clients.map((n, idx) => reach * weights[idx] / [85, 75, 420][idx] / (1 + s.macro.inflation * 4) * conversion * Math.max(0, 1 - n / [60000, 40000, 4000][idx]));
  const lines = i.clients.map((n, idx) => {
    const organic = n * (rate - n / [60000, 40000, 4000][idx] * .03);
    // Focus affects acquisition, never protects an existing segment from cancellations.
    return organic * (organic > 0 ? focus[idx] : 1) + paid[idx];
  });
  return { paid: sum(paid), net: sum(lines), lines, blocked: false };
}
export function insuranceStats(s) {
  const i = s.insurance, p = i.policy, adjustment = Work.insuranceAdjustments(s);
  const premium = sum(LINES, (l, idx) => l.premium * i.clients[idx] * p.price) + adjustment.premium;
  const expected = sum(LINES, (l, idx) => i.clients[idx] * l.frequency * l.severity * (1 + s.macro.inflation * 4)) + adjustment.expected;
  const grossCat = sum(LINES, (l, idx) => l.premium * i.clients[idx] * l.cat * 3), cover = Work.reinsuranceCover(s);
  const scr = Math.max(5000, (premium * .19 + grossCat * (1 - cover) + i.reserves * .12) + sum(s.entities.insurance.assets, a => assetValue(s, a) * (a.type === 'bond' ? .04 + credit(s, ISSUERS.find(x => x.id === a.offerId)) * .035 : .25)));
  const capital = equity(s, 'insurance');
  const costs = Math.max(1200, premium * .04) + (s.operations.companies.insurance.manual ? Work.officePayroll(s, 'insurance') : p.marketing) * 12 + premium * .12;
  const reinsurance = cover * expected * Work.reinsuranceLoading(s);
  const solvency = capital / scr;
  return { premium, expected, scr, capital, solvency, cover, growth: insuranceDemand(s, solvency, premium), combined: (expected * (1 - cover) + reinsurance + costs) / Math.max(1, premium), free: Math.max(0, Math.min(s.entities.insurance.cash - i.reserves * .3, capital - scr * 1.5)), clients: sum(i.clients), reinsurance };
}
export function available(s, id) {
  if (s.entities[id].closed || !s.entities[id].founded) return 0;
  if (id === 'bank') return bankStats(s).free;
  if (id === 'insurance') return insuranceStats(s).free;
  if (id === 'holding' && s.financing.notes.length) {
    const funding = fundingStats(s);
    return funding.overdue || funding.covenant ? 0 : Math.max(0, s.entities.holding.cash - funding.reserve);
  }
  return Math.max(0, s.entities[id].cash);
}
function log(s, text, kind = 'neutral') { s.log.unshift({ hour: s.hour, text, kind }); s.log.length = Math.min(60, s.log.length); }
function add(s, id, type, value) { s.report[id][type] += value; }
function receive(s, id, type, value, category = 'operatingIncome') { moveCash(s, id, category, value); add(s, id, type, value); }
function spend(s, id, type, value, category = type) { moveCash(s, id, category, -value); add(s, id, type, value); }
export function transfer(s, from, to, amount) {
  if (!OWNERS.includes(from) || !OWNERS.includes(to) || !Number.isFinite(amount) || amount <= 0) throw new Error('Betrag prüfen.');
  const allowed = { private: ['holding'], holding: ['private', 'bank', 'insurance'], bank: ['holding'], insurance: ['holding'] };
  if (!allowed[from].includes(to)) throw new Error('Dieser Kapitalweg ist nicht möglich.');
  if (!s.entities[from].founded || !s.entities[to].founded) throw new Error('Das Unternehmen muss zuerst gegründet werden.');
  if (s.entities[to].closed) throw new Error('Das Unternehmen wurde abgewickelt.');
  if (amount > available(s, from) + .001) throw new Error('Zu wenig frei verfügbares Kapital.');
  const taxRate = to === 'private' ? .25 : from === 'bank' || from === 'insurance' ? .02 : 0;
  const net = amount * (1 - taxRate);
  const distribution = to === 'private' || from === 'bank' || from === 'insurance';
  moveCash(s, from, distribution ? to === 'private' ? 'distributionToPrivate' : 'distributionToHolding' : 'capitalOut', -net);
  moveCash(s, from, 'distributionTax', -amount * taxRate);
  moveCash(s, to, distribution ? `distributionFrom${from[0].toUpperCase()}${from.slice(1)}` : 'capitalIn', net);
  if (to === 'private') s.career.dividends += amount * (1 - taxRate);
  add(s, from, 'tax', amount * taxRate);
  log(s, `${NAMES[from]} → ${NAMES[to]}: ${Math.round(amount).toLocaleString('de-DE')} €${taxRate ? ` · ${Math.round(taxRate * 100)} % Steuer` : ''}`);
  return amount * (1 - taxRate);
}
function validDistribution(rule) {
  const number = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
  return rule && typeof rule.enabled === 'boolean' && [1, 3, 12].includes(rule.everyMonths) && ['profit', 'cash', 'fixed'].includes(rule.mode) && number(rule.value, 0, rule.mode === 'fixed' ? 1e9 : 100) && number(rule.minCash, 0, 1e9) && number(rule.minCapital, .14, .5) && number(rule.minLiquidity, 1, 3) && number(rule.minSolvency, 1.5, 5) && Number.isInteger(rule.elapsed) && number(rule.elapsed, 0, rule.everyMonths - 1) && number(rule.periodProfit, -1e15, 1e15) && number(rule.lastPaid, 0, 1e15) && Number.isInteger(rule.lastMonth) && number(rule.lastMonth, 0, 1e9);
}
export function setDistributionPolicy(s, source, settings) {
  if (!['bank', 'insurance', 'holding'].includes(source)) throw new Error('Ausschüttendes Unternehmen prüfen.');
  const old = s.distributions[source];
  const next = { ...old, ...settings, elapsed: 0, periodProfit: 0, lastPaid: old.lastPaid, lastMonth: old.lastMonth };
  if (!validDistribution(next)) throw new Error('Ausschüttungsbetrag, Turnus und Unternehmenspuffer prüfen.');
  s.distributions[source] = next;
  if (source === 'bank') s.management.policy.autoDividend = false;
  log(s, `${NAMES[source]}: Ausschüttungsplan ${next.enabled ? 'aktiviert' : 'deaktiviert'}${next.enabled ? ` · alle ${next.everyMonths} Monate` : ''}.`);
}
export function distributionStats(s, source) {
  const rule = s.distributions[source];
  let free = Math.max(0, Math.min(available(s, source), s.entities[source].cash - rule.minCash));
  if (source === 'bank') {
    const bank = bankStats(s);
    const liquid = bank.liquidity * Math.max(1, s.bank.deposits * .2 + s.entities.bank.debt * .1);
    free = Math.max(0, Math.min(free, bank.capital - bank.rwa * rule.minCapital, liquid - rule.minLiquidity * Math.max(1, s.bank.deposits * .2 + s.entities.bank.debt * .1)));
  } else if (source === 'insurance') {
    const insurance = insuranceStats(s);
    free = Math.max(0, Math.min(free, insurance.capital - insurance.scr * rule.minSolvency));
  }
  return { free, tax: source === 'holding' ? .25 : .02, target: source === 'holding' ? 'private' : 'holding', remainingMonths: rule.everyMonths - rule.elapsed };
}
function distributeMonth(s) {
  let received = 0;
  for (const source of ['bank', 'insurance', 'holding']) {
    const rule = s.distributions[source];
    if (source === 'bank' && !rule.enabled) received += legacyBankDividend(s);
    if (!rule.enabled || !s.entities[source].founded || s.entities[source].closed) continue;
    rule.periodProfit += s.report[source].profit + (source === 'holding' ? received : 0);
    rule.elapsed++;
    if (rule.elapsed < rule.everyMonths) continue;
    const stats = distributionStats(s, source);
    const desired = rule.mode === 'fixed' ? rule.value : rule.mode === 'cash' ? stats.free * rule.value / 100 : Math.max(0, rule.periodProfit) * rule.value / 100;
    const amount = Math.floor(Math.min(desired, stats.free));
    rule.elapsed = 0; rule.periodProfit = 0; rule.lastPaid = amount; rule.lastMonth = Math.floor(s.hour / 720);
    if (amount < 1) continue;
    const net = transfer(s, source, stats.target, amount);
    // Ordinary dividend tax belongs to this close, without taxing incoming group transfers twice.
    s.report[source].profit -= amount - net; s.entities[source].totalProfit -= amount - net;
    if (stats.target === 'holding') received += net;
  }
}
export function setPolicy(s, entityId, key, value) {
  const limits = entityId === 'bank' ? { depositRate: [0, .08], spread: [.015, .1], risk: [0, 2], marketing: [0, 30000] } : { price: [.8, 1.6], reinsurance: [0, .9], marketing: [0, 30000], mix: [0, 2] };
  if (!['bank', 'insurance'].includes(entityId) || !limits[key] || !Number.isFinite(value)) throw new Error('Ungültige Einstellung.');
  if (s.entities[entityId].closed) throw new Error('Unternehmen abgewickelt.');
  if ((key === 'risk' || key === 'mix') && !Number.isInteger(value)) throw new Error('Ungültige Strategie.');
  s[entityId].policy[key] = clamp(value, ...limits[key]);
}

export const LIFE_GOALS = { runway: 'Sechs Monate Sicherheit', home: 'Ein eigenes Zuhause', freedom: 'Finanziell unabhängig' };
export const LIFESTYLES = [{ name: 'Bodenständig', cost: 1500 }, { name: 'Komfortabel', cost: 2400 }, { name: 'Großzügig', cost: 4000 }];
export const EXECUTIVES = [
  { id: 'lea', name: 'Lea Winter', role: 'credit', salary: 120, skill: .55, description: 'Solide Mittelstandskredite. Delegiert vorsichtig und verbessert das Neugeschäft.' },
  { id: 'cem', name: 'Cem Arslan', role: 'credit', salary: 380, skill: .9, description: 'Erfahrener Firmenkundenchef. Mehr Abschlüsse und präzisere Krediteinschätzungen.' },
  { id: 'mara', name: 'Mara Seidel', role: 'risk', salary: 140, skill: .6, description: 'Prüft Sicherheiten und senkt das Ausfallrisiko neuer Standardkredite.' },
  { id: 'jonas', name: 'Jonas Berg', role: 'risk', salary: 420, skill: .95, description: 'Erkennt schwache Kreditfälle früh. Besonders genaue Analysen und bessere Risikoprüfung.' },
  { id: 'nora', name: 'Nora Brandt', role: 'treasury', salary: 100, skill: .55, description: 'Plant Liquidität, vergünstigt neue Holdingkredite und kann Gewinne einsammeln.' },
  { id: 'paul', name: 'Paul Hansen', role: 'treasury', salary: 320, skill: .9, description: 'Erfahrener Finanzvorstand. Bessere Finanzierungskonditionen und automatischer Kapitalfluss.' },
];
export const ROLES = { credit: 'Kreditvorstand', risk: 'Risikovorstand', treasury: 'Finanzvorstand' };
export const BORROWERS = [
  { id: 'weber', name: 'Weber Präzision', owner: 'Anna Weber', purpose: 'Eine CNC-Maschine für einen neuen Auftrag', sector: 'Industrie', pd: .027, collateral: .45 },
  { id: 'linden', name: 'Bäckerei Linden', owner: 'Felix Linden', purpose: 'Ein zweiter Backofen und Umbau des Ladens', sector: 'Handel', pd: .018, collateral: .3 },
  { id: 'sonnenhof', name: 'Sonnenhof Energie', owner: 'Mila Roth', purpose: 'Solarmodule auf einer gepachteten Dachfläche', sector: 'Energie', pd: .04, collateral: .5 },
  { id: 'hafen', name: 'Hafenlogistik', owner: 'David Jung', purpose: 'Zwei Lieferfahrzeuge für einen Großkunden', sector: 'Logistik', pd: .052, collateral: .55 },
  { id: 'garten', name: 'Gartenquartier', owner: 'Elena Fischer', purpose: 'Sanierung und Vermietung eines Wohnhauses', sector: 'Immobilien', pd: .022, collateral: .7 },
  { id: 'studio', name: 'Studio Morgen', owner: 'Luca König', purpose: 'Betriebsmittel für ein junges Planungsbüro', sector: 'Dienstleistung', pd: .075, collateral: .1 },
];
export const RIVALS = { direkt: 'Vektor Direktbank', hanse: 'Hanse Gewerbebank' };
export function executive(s, role) {
  const hire = s.management.team.find(h => EXECUTIVES.find(e => e.id === h.id)?.role === role);
  if (!hire) return null;
  const person = EXECUTIVES.find(e => e.id === hire.id);
  return { ...person, experience: hire.experience, effectiveness: Math.min(1, person.skill + hire.experience * .003) };
}
export function payroll(s) { return sum(s.management.team, hire => EXECUTIVES.find(e => e.id === hire.id).salary); }
export function privateCosts(s) { return LIFESTYLES[s.career.lifestyle].cost + (s.entities.private.assets.some(a => a.offerId === 'home') ? 250 : 0); }
export function careerStats(s) {
  const costs = privateCosts(s), income = s.career.incomeHistory.slice(-6);
  const independentIncome = income.length ? sum(income, m => m.income) / income.length : 0;
  const runway = Math.max(0, s.entities.private.cash) / costs;
  const ownsHome = s.entities.private.assets.some(a => a.offerId === 'home');
  const homePrice = 120000 * s.macro.property;
  const freedom = income.length === 6 && income.every(m => m.income >= m.expenses) && runway >= 6 && s.jobIncome === 0;
  const progress = s.career.goal === 'runway' ? Math.min(1, runway / 6) : s.career.goal === 'home' ? ownsHome ? 1 : Math.min(.99, s.entities.private.cash / (homePrice * 1.025)) : freedom ? 1 : Math.min(.99, (Math.min(1, independentIncome / costs) + Math.min(1, runway / 6) + Math.min(1, income.length / 6) + (s.jobIncome === 0 ? 1 : 0)) / 4);
  return { costs, independentIncome, runway, ownsHome, homePrice, freedom, progress };
}
export function setLife(s, key, value) {
  if (key === 'goal' && Object.hasOwn(LIFE_GOALS, value)) s.career.goal = value;
  else if (key === 'lifestyle' && Number.isInteger(value) && LIFESTYLES[value]) s.career.lifestyle = value;
  else if (key === 'job' && ['full', 'part', 'independent'].includes(value)) {
    s.career.job = value; Personal.syncJobIncome(s);
    log(s, value === 'independent' ? 'Du hast den Job aufgegeben. Dein Privatleben trägt jetzt deine Finanzgruppe.' : `Dein Job bringt jetzt ${s.jobIncome.toLocaleString('de-DE')} €/Monat.`);
  } else if (key === 'salary' && Number.isFinite(value) && value >= 0 && value <= 10000 && s.entities.holding.founded) s.salary = value;
  else throw new Error('Lebensplanung prüfen.');
  updateMilestones(s);
}
export function changePersonalJob(s, id) { Personal.changePersonalJob(s, id, log); updateMilestones(s); }
export function startPersonalCourse(s, id) { Personal.startPersonalCourse(s, id, spend, log); }
export function negotiatePersonalSalary(s) { Personal.negotiatePersonalSalary(s, log); updateMilestones(s); }
export function buyHome(s) {
  if (careerStats(s).ownsHome) throw new Error('Du besitzt bereits ein Zuhause.');
  if (s.entities.private.assets.length >= 100) throw new Error('Maximal 100 Positionen im Privatportfolio.');
  const cost = careerStats(s).homePrice, fee = cost * .025;
  if (s.entities.private.cash < cost + fee) throw new Error('Privatkapital für Kauf und 2,5 % Kaufkosten fehlt.');
  moveCash(s, 'private', 'assetPurchases', -cost); spend(s, 'private', 'costs', fee);
  s.entities.private.assets.push({ id: s.serial++, type: 'property', offerId: 'home', name: 'Dein Zuhause', cost, bought: s.hour, basePrice: 120000, rent: 0, vacancy: 0, maintenance: 0 });
  updateMilestones(s);
  log(s, 'Dein eigenes Zuhause. 250 €/Monat zusätzliche laufende Kosten; keine Mieteinnahmen.', 'good');
}
export function hireExecutive(s, id) {
  const person = EXECUTIVES.find(e => e.id === id);
  if (!person || !s.entities.holding.founded) throw new Error('Zuerst eine Holding gründen.');
  if (s.management.team.some(h => h.id === id)) throw new Error('Bereits in deinem Team.');
  if (s.entities.holding.cash < person.salary * 3 || s.management.arrears > .01) throw new Error('Drei Monatsgehälter müssen in der Holding bereitliegen; offene Teamgehälter zuerst ausgleichen.');
  s.management.team = s.management.team.filter(h => EXECUTIVES.find(e => e.id === h.id).role !== person.role);
  s.management.team.push({ id, experience: 0, joined: s.hour });
  updateMilestones(s);
  log(s, `${person.name} übernimmt als ${ROLES[person.role]} · ${person.salary} €/Monat.`, 'good');
}
export function dismissExecutive(s, id) {
  if (!s.management.team.some(h => h.id === id)) throw new Error('Person ist nicht im Team.');
  s.management.team = s.management.team.filter(h => h.id !== id);
  if (!executive(s, 'credit')) s.management.policy.autoCredit = false;
  if (!executive(s, 'treasury')) s.management.policy.autoDividend = false;
  log(s, `${EXECUTIVES.find(e => e.id === id).name} verlässt dein Führungsteam.`);
}
export function setDelegation(s, values) {
  const next = { ...s.management.policy, ...values };
  if (typeof next.autoCredit !== 'boolean' || typeof next.autoDividend !== 'boolean' || !Number.isFinite(next.maxLoan) || next.maxLoan < 0 || next.maxLoan > 1e7 || !Number.isFinite(next.maxPd) || next.maxPd < .005 || next.maxPd > .2 || !Number.isFinite(next.minCapital) || next.minCapital < .145 || next.minCapital > .5 || !Number.isFinite(next.minLiquidity) || next.minLiquidity < 1 || next.minLiquidity > 3) throw new Error('Delegationsgrenzen prüfen.');
  if (next.autoCredit && !executive(s, 'credit')) throw new Error('Für Kreditdelegation brauchst du einen Kreditvorstand.');
  if (next.autoDividend && !executive(s, 'treasury')) throw new Error('Für automatische Ausschüttungen brauchst du einen Finanzvorstand.');
  s.management.policy = next;
}
export function configureProduct(s, product) {
  if (!s.entities.bank.founded || s.entities.bank.closed) throw new Error('Eine aktive Bank ist erforderlich.');
  if (typeof product.name !== 'string' || !product.name.trim() || product.name.trim().length > 40 || !['mixed', 'business', 'property'].includes(product.segment) || ![36, 60, 120].includes(product.term) || ![0, .4, .7].includes(product.collateral)) throw new Error('Kreditprodukt prüfen.');
  s.board.product = { name: product.name.trim(), segment: product.segment, term: product.term, collateral: product.collateral };
  log(s, `Neues Kreditprodukt: ${s.board.product.name}. Bestehende Kredite behalten ihre Konditionen.`);
}
function newLoanTerms(s) {
  const p = s.bank.policy, product = s.board.product;
  const collateral = product?.collateral || 0;
  const segmentRisk = product?.segment === 'business' ? 1.25 : product?.segment === 'property' ? .75 : 1;
  return { pd: [.009, .025, .065][p.risk] * segmentRisk * (1 - collateral * .4) * (1 - (executive(s, 'risk')?.effectiveness || 0) * .25), weight: [.45, .75, 1.1][p.risk] * (1 - collateral * .25), term: product?.term || [120, 60, 36][p.risk], collateral, demand: (product?.segment === 'business' ? 1.18 : 1) * (1 - collateral * .3) * (1 + (executive(s, 'credit')?.effectiveness || 0) * .15) };
}
function createApplication(s) {
  if (!s.entities.bank.founded || s.entities.bank.closed || s.board.applications.length >= 3) return;
  const eligible = BORROWERS.filter(b => !s.board.applications.some(a => a.borrowerId === b.id) && !s.bank.loans.some(l => l.borrowerId === b.id));
  if (!eligible.length) return;
  const borrower = eligible[Math.floor(random(s) * eligible.length)], relation = s.board.relationships[borrower.id];
  const scale = clamp(Math.max(5000, bankStats(s).capital * .45), 5000, 250000);
  const amount = Math.max(3000, Math.round(scale * (.65 + random(s) * .7) / 500) * 500);
  const pd = clamp(borrower.pd * (.7 + random(s) * .8) * (1 - Math.max(0, relation) * .025), .005, .2);
  const rival = s.board.rivals[Math.floor(random(s) * s.board.rivals.length)];
  const rate = clamp(s.macro.rate + .033 + borrower.pd * .24, .025, .2);
  const rivalRate = Math.max(.02, rival.rate + borrower.pd * .15);
  const maxRate = Math.max(rate - .005, rivalRate + .004 + Math.max(0, relation) * .002 + (random(s) - .5) * .01);
  s.board.applications.push({ id: s.serial++, borrowerId: borrower.id, amount, rate, term: s.board.product?.term || 60, collateral: borrower.collateral, pd, signal: clamp(pd + (random(s) - .5) * .04, .005, .2), reviewed: false, created: s.hour, rivalId: rival.id, rivalRate, maxRate, security: random(s) > .25 });
}
export function applicationAssessment(s, id) {
  const application = s.board.applications.find(a => a.id === id);
  if (!application) throw new Error('Der Kreditantrag ist nicht mehr offen.');
  const risk = executive(s, 'risk'), creditOfficer = executive(s, 'credit');
  const precision = application.reviewed ? .92 : Math.max(risk?.effectiveness || 0, (creditOfficer?.effectiveness || 0) * .6) * .7;
  const estimate = application.signal * (1 - precision) + application.pd * precision;
  const uncertainty = application.reviewed ? .004 : .025 * (1 - precision);
  return { estimate, low: Math.max(.001, estimate - uncertainty), high: Math.min(.3, estimate + uncertainty), risk, creditOfficer, reviewCost: Math.max(40, Math.round(application.amount * .005)) };
}
export function applicationPreview(s, id, mode = 'standard') {
  const a = s.board.applications.find(a => a.id === id);
  if (!a || !['standard', 'secured', 'premium'].includes(mode)) throw new Error('Kreditentscheidung prüfen.');
  const secured = mode === 'secured', rate = a.rate + (secured ? -.004 : mode === 'premium' ? .015 : 0);
  const collateral = Math.min(.9, a.collateral + (secured ? .25 : 0));
  const weight = Math.max(.3, 1 - collateral * .55), pd = a.pd * (secured ? .85 : 1);
  const stats = bankStats(s), cash = s.entities.bank.cash - a.amount;
  const capitalRatio = stats.capital / Math.max(1, stats.rwa + a.amount * weight);
  const liquidBonds = sum(s.entities.bank.assets.filter(x => x.type === 'bond'), x => assetValue(s, x) * .85);
  const liquidity = (cash + liquidBonds) / Math.max(1, s.bank.deposits * .2 + s.entities.bank.debt * .1);
  let blocked = '';
  if (!s.entities.bank.founded || s.entities.bank.closed) blocked = 'Bank ist nicht aktiv.';
  else if (secured && !a.security) blocked = 'Der Kunde hat keine zusätzlichen Sicherheiten.';
  else if (cash < s.bank.deposits * .2) blocked = 'Kasse für Kredit und 20 % Einlagenpuffer reicht nicht.';
  else if (capitalRatio < .145) blocked = 'Kapitalquote würde unter 14,5 % fallen.';
  else if (liquidity < 1) blocked = 'Liquidität würde unter 100 % fallen.';
  const assessment = applicationAssessment(s, id);
  return { rate, collateral, weight, pd, capitalRatio, liquidity, blocked, accepted: rate <= a.maxRate, securityAvailable: a.security, estimate: assessment.estimate * (secured ? .85 : 1), ...Work.creditEconomics(s, { rate, collateral, pd }, assessment.high * (secured ? .85 : 1)) };
}
function recordDecision(s, a, outcome, text) {
  s.board.applications = s.board.applications.filter(x => x.id !== a.id);
  Work.completeBoardOperation(s, a.id);
  s.board.decisions.unshift({ id: a.id, borrowerId: a.borrowerId, outcome, text, hour: s.hour });
  s.board.decisions.length = Math.min(12, s.board.decisions.length);
  log(s, `${BORROWERS.find(b => b.id === a.borrowerId).name}: ${text}`, outcome === 'approved' ? 'good' : 'neutral');
}
export function reviewApplication(s, id) {
  const a = s.board.applications.find(x => x.id === id), assessment = applicationAssessment(s, id);
  if (a.reviewed) throw new Error('Der Antrag wurde bereits vertieft geprüft.');
  if (assessment.reviewCost > available(s, 'bank')) throw new Error('Für die Prüfung fehlt frei verfügbares Bankkapital.');
  spend(s, 'bank', 'costs', assessment.reviewCost); a.reviewed = true;
}
export function decideApplication(s, id, mode) {
  const a = s.board.applications.find(x => x.id === id);
  if (!a) throw new Error('Der Kreditantrag ist nicht mehr offen.');
  if (mode === 'reject') {
    s.board.relationships[a.borrowerId] = Math.max(-5, s.board.relationships[a.borrowerId] - 1);
    s.board.rivals.find(r => r.id === a.rivalId).won++;
    recordDecision(s, a, 'rejected', `Abgelehnt. ${RIVALS[a.rivalId]} übernimmt die Anfrage.`); return 'rejected';
  }
  const p = applicationPreview(s, id, mode);
  if (p.blocked) throw new Error(p.blocked);
  if (!p.accepted) {
    s.board.rivals.find(r => r.id === a.rivalId).won++;
    s.board.relationships[a.borrowerId] = Math.max(-5, s.board.relationships[a.borrowerId] - 1);
    recordDecision(s, a, 'lost', 'Der Kunde lehnt den höheren Zins ab und wechselt zur Konkurrenz.'); return 'lost';
  }
  moveCash(s, 'bank', 'loansIssued', -a.amount);
  s.bank.loans.push({ amount: a.amount, original: a.amount, rate: p.rate, pd: p.pd, weight: p.weight, remaining: a.term * 720, vintage: Math.floor(s.hour / 720), borrowerId: a.borrowerId, caseId: a.id, collateral: p.collateral, productName: s.board.product?.name || 'Firmenkredit', distressed: false, rescued: false });
  receive(s, 'bank', 'income', a.amount * .006);
  s.board.relationships[a.borrowerId] = Math.min(10, s.board.relationships[a.borrowerId] + 1);
  recordDecision(s, a, 'approved', `${Math.round(a.amount).toLocaleString('de-DE')} € bewilligt${mode === 'secured' ? ' · zusätzliche Sicherheiten' : ''}.`);
  return 'approved';
}
export function resolveCreditCrisis(s, caseId, choice) {
  const loan = s.bank.loans.find(l => l.caseId === caseId && l.distressed);
  if (!loan || !['restructure', 'rescue', 'liquidate'].includes(choice)) throw new Error('Krisenfall prüfen.');
  const borrower = BORROWERS.find(b => b.id === loan.borrowerId);
  if (choice === 'liquidate') {
    const recovery = loan.amount * Math.min(.85, .2 + loan.collateral * .7);
    moveCash(s, 'bank', 'recoveries', recovery); add(s, 'bank', 'losses', loan.amount - recovery);
    s.bank.loans = s.bank.loans.filter(l => l !== loan);
    s.board.relationships[loan.borrowerId] = Math.max(-5, s.board.relationships[loan.borrowerId] - 2);
    log(s, `${borrower.name}: Sicherheiten verwertet, ${Math.round(recovery).toLocaleString('de-DE')} € zurück.`, 'bad');
  } else {
    if (choice === 'rescue') {
      const extra = loan.amount * .2;
      const b = bankStats(s);
      if (s.entities.bank.cash - extra < s.bank.deposits * .2 || b.capital / (b.rwa + extra * loan.weight) < .145) throw new Error('Zusätzliches Rettungskapital würde die Bankpuffer unterschreiten.');
      moveCash(s, 'bank', 'loansIssued', -extra); loan.amount += extra; loan.pd *= .6;
    } else {
      const haircut = loan.amount * .15;
      loan.amount -= haircut; add(s, 'bank', 'losses', haircut); loan.pd *= .8; loan.rate *= .8;
    }
    loan.remaining += 12 * 720; loan.distressed = false; loan.rescued = true;
    s.board.relationships[loan.borrowerId] = Math.min(10, s.board.relationships[loan.borrowerId] + 1);
    log(s, `${borrower.name}: ${choice === 'rescue' ? '20 % zusätzliches Kapital' : '15 % Forderungsverzicht und Zinssenkung'} · Laufzeit um ein Jahr verlängert.`);
  }
}
export function fundingStats(s) {
  const capital = Math.max(0, equity(s, 'holding') + Math.max(0, equity(s, 'bank')) + Math.max(0, equity(s, 'insurance')));
  const monthly = sum(s.financing.notes, n => n.balance * (n.floating ? s.macro.rate + n.spread : n.rate) / 12 + n.original / n.term);
  const overdue = s.financing.notes.some(n => n.remaining <= 0 && n.balance > .01 || n.arrears > .01);
  const covenant = s.entities.holding.debt > capital * .9 + .01;
  return { capital, monthly, limit: overdue || covenant ? 0 : Math.max(0, Math.min(1e7, capital * .6 - s.entities.holding.debt)), reserve: monthly * 3, overdue, covenant };
}
export function drawFunding(s, amount, kind) {
  if (!s.entities.holding.founded || !['fixed', 'floating'].includes(kind) || !Number.isFinite(amount) || amount < 5000 || amount % 1000 !== 0 || s.financing.notes.length >= 12) throw new Error('Finanzierung in 1.000-€-Schritten ab 5.000 € wählen (maximal zwölf Kredite).');
  if (amount > fundingStats(s).limit) throw new Error('Die Kreditlinie beträgt höchstens 60 % des Konzern-Eigenkapitals ohne Privatvermögen; offene Raten zuerst ausgleichen.');
  const spread = (kind === 'fixed' ? .035 : .025) - (executive(s, 'treasury')?.effectiveness || 0) * .01;
  const rate = s.macro.rate + spread, term = kind === 'fixed' ? 36 : 24;
  s.financing.notes.push({ id: s.serial++, balance: amount, original: amount, rate, spread, floating: kind === 'floating', term, remaining: term * 720, arrears: 0 });
  moveCash(s, 'holding', 'borrowing', amount); s.entities.holding.debt += amount;
  spend(s, 'holding', 'costs', amount * .01);
  log(s, `${Math.round(amount).toLocaleString('de-DE')} € Holdingkredit · ${term} Monate · ${kind === 'fixed' ? 'fester' : 'variabler'} Zins.`, 'good');
}
export function repayFunding(s, id) {
  const note = s.financing.notes.find(n => n.id === id);
  if (!note || s.entities.holding.cash < note.balance) throw new Error('Für die vollständige Rückzahlung fehlt Holdingliquidität.');
  moveCash(s, 'holding', 'debtRepayment', -note.balance); s.entities.holding.debt = Math.max(0, s.entities.holding.debt - note.balance);
  s.financing.notes = s.financing.notes.filter(n => n.id !== id);
  log(s, 'Holdingkredit vollständig zurückgezahlt.', 'good');
}
function strategyHour(s) {
  const holding = s.entities.holding;
  for (const note of s.financing.notes) {
    const interest = note.balance * (note.floating ? s.macro.rate + note.spread : note.rate) / YEAR;
    const paidInterest = Math.min(Math.max(0, holding.cash), interest);
    moveCash(s, 'holding', 'interest', -paidInterest); add(s, 'holding', 'interest', interest);
    note.balance += interest - paidInterest; holding.debt += interest - paidInterest;
    note.arrears += interest - paidInterest;
    const due = note.remaining <= 1 ? note.balance : Math.min(note.balance, note.original / (note.term * 720) + note.arrears);
    const paid = Math.min(Math.max(0, holding.cash), due);
    moveCash(s, 'holding', 'debtRepayment', -paid); holding.debt = Math.max(0, holding.debt - paid); note.balance -= paid;
    // Arrears are part of the balance, never an additional liability.
    note.arrears = Math.min(note.balance, Math.max(0, due - paid));
    note.remaining = Math.max(0, note.remaining - 1);
  }
  s.financing.notes = s.financing.notes.filter(n => n.balance > .001);
  const due = payroll(s) / 720 + Math.min(s.management.arrears, Math.max(100, payroll(s)) / 720);
  const paid = Math.min(Math.max(0, holding.cash), due);
  spend(s, 'holding', 'costs', paid);
  // Accrue wages as a liability, retaining a true holding balance sheet.
  const newlyOwed = payroll(s) / 720;
  s.management.arrears = Math.max(0, s.management.arrears + newlyOwed - paid);
  holding.debt = Math.max(0, holding.debt + newlyOwed - paid);
  add(s, 'holding', 'costs', newlyOwed - paid);
}
function updateMilestones(s) {
  const stats = careerStats(s);
  const d = s.career.development;
  const reached = { founder: s.entities.holding.founded, banker: s.entities.bank.founded, team: s.management.team.length > 0, runway: stats.runway >= 6, independent: s.jobIncome === 0, home: stats.ownsHome, freedom: stats.freedom, qualification: d.completed > 0, jobChange: d.changes > 0, payRise: d.raises > 0 };
  const labels = { founder: 'Deine eigene Holding', banker: 'Deine eigene Bank', team: 'Ein eigenes Führungsteam', runway: 'Sechs Monate private Sicherheit', independent: 'Dein Jobausstieg', home: 'Dein eigenes Zuhause', freedom: 'Finanzielle Unabhängigkeit: sechs gedeckte Monate und sechs Monate Reserve', qualification: 'Deine erste persönliche Fortbildung', jobChange: 'Dein erster Karriereschritt', payRise: 'Deine erste Gehaltserhöhung' };
  for (const [key, completed] of Object.entries(reached)) if (completed && !s.career.milestones.includes(key)) { s.career.milestones.push(key); log(s, `Lebensziel erreicht: ${labels[key]}.`, 'good'); }
}
function legacyBankDividend(s) {
  if (!s.management.policy.autoDividend || !executive(s, 'treasury') || !s.entities.bank.founded || s.entities.bank.closed) return 0;
  const bank = bankStats(s), policy = s.management.policy;
  const cashBuffer = Math.max(s.bank.deposits * .2, policy.minLiquidity * (s.bank.deposits * .2 + s.entities.bank.debt * .1));
  const amount = Math.max(0, Math.min(s.report.bank.profit * .5, available(s, 'bank'), s.entities.bank.cash - cashBuffer, bank.capital - bank.rwa * policy.minCapital));
  if (amount <= 1) return 0;
  const net = transfer(s, 'bank', 'holding', amount);
  s.report.bank.profit -= amount - net; s.entities.bank.totalProfit -= amount - net;
  return net;
}
function strategyMonth(s) {
  Work.operationsMonth(s);
  const r = s.lastReport.rows.private;
  s.career.incomeHistory.push({ month: s.lastReport.month, income: Math.max(0, r.income - s.career.jobEarned - r.tax + s.career.dividends), expenses: privateCosts(s) });
  s.career.incomeHistory = s.career.incomeHistory.slice(-6); s.career.jobEarned = 0; s.career.dividends = 0;
  updateMilestones(s);
  for (const hire of s.management.team) hire.experience = Math.min(120, hire.experience + 1);
  if (s.management.arrears > payroll(s) * 3 && s.management.team.length) {
    s.management.team = []; s.management.policy.autoCredit = false; s.management.policy.autoDividend = false;
    log(s, 'Drei Monatsgehälter offen. Dein Führungsteam ist zurückgetreten; die Gehaltsschuld bleibt bestehen.', 'bad');
  }
  for (const rival of s.board.rivals) rival.rate = clamp(s.macro.rate + (rival.id === 'direkt' ? .025 : .04) + s.macro.stress * .012, .02, .25);
  if (s.entities.bank.founded && !s.entities.bank.closed) {
    createApplication(s);
    if (s.management.policy.autoCredit && executive(s, 'credit')) {
      const policy = s.management.policy;
      for (const a of [...s.board.applications]) {
        const preview = applicationPreview(s, a.id);
        if (a.amount <= policy.maxLoan && applicationAssessment(s, a.id).high <= policy.maxPd && preview.capitalRatio >= policy.minCapital && preview.liquidity >= policy.minLiquidity && !preview.blocked && preview.accepted) decideApplication(s, a.id, 'standard');
      }
    }
  }
}

export function buyAsset(s, owner, offerId, face = 100000) {
  if (!OWNERS.includes(owner) || !Number.isFinite(face) || face <= 0 || s.entities[owner].closed) throw new Error('Kauf nicht möglich.');
  const q = quotes(s).find(x => x.id === offerId);
  if (!q) throw new Error('Anlage nicht gefunden.');
  if (s.entities[owner].assets.length >= 100) throw new Error('Maximal 100 Positionen je Unternehmen.');
  if (q.type === 'bond' && (face < 10000 || face > 1e9 || face % 10000 !== 0)) throw new Error('Anleihen in Schritten von 10.000 € kaufen.');
  const cost = q.type === 'bond' ? face * q.price : q.price;
  const fee = cost * (q.type === 'property' ? .025 : q.type === 'project' ? .01 : .002);
  if (cost + fee > available(s, owner)) throw new Error('Zu wenig freies Kapital inklusive Kaufkosten.');
  const asset = { id: s.serial++, offerId, type: q.type, name: q.name, cost, bought: s.hour, ...(q.type === 'bond' ? { face, coupon: q.coupon, remaining: q.term * 720 } : q.type === 'property' ? { basePrice: cost / s.macro.property, rent: q.rent, vacancy: q.vacancy, maintenance: q.maintenance } : { term: q.term, build: q.build, yield: q.yield, delayed: false }) };
  moveCash(s, owner, 'assetPurchases', -cost);
  moveCash(s, owner, 'costs', -fee);
  s.entities[owner].assets.push(asset);
  add(s, owner, 'costs', fee);
  log(s, `${NAMES[owner]} kauft ${q.name}.`, 'good');
  return asset;
}
export function sellAsset(s, owner, assetId) {
  if (!OWNERS.includes(owner)) throw new Error('Inhaber prüfen.');
  const e = s.entities[owner], idx = e.assets.findIndex(a => a.id === assetId);
  if (idx < 0) throw new Error('Position nicht gefunden.');
  const a = e.assets[idx], value = assetValue(s, a), fee = value * (a.type === 'bond' ? .002 : a.type === 'property' ? .04 : .08);
  moveCash(s, owner, 'assetSales', value);
  moveCash(s, owner, 'costs', -fee);
  e.assets.splice(idx, 1);
  // Realized capital gains are taxed; mark-to-market gains aren't operating profit.
  add(s, owner, 'investment', value - a.cost);
  add(s, owner, 'costs', fee);
  log(s, `${a.name} verkauft · ${Math.round(value - fee).toLocaleString('de-DE')} €.`);
  return value - fee;
}
function assetsHour(s, id) {
  const e = s.entities[id];
  for (let idx = e.assets.length - 1; idx >= 0; idx--) {
    const a = e.assets[idx];
    if (a.type === 'bond') {
      receive(s, id, 'income', a.face * a.coupon / YEAR, 'investmentIncome');
      a.remaining--;
      if (a.remaining <= 0) {
        moveCash(s, id, 'assetRedemptions', a.face); add(s, id, 'investment', a.face - a.cost); e.assets.splice(idx, 1);
        log(s, `${a.name}: ${NAMES[id]} erhält ${Math.round(a.face).toLocaleString('de-DE')} € zurück.`, 'good');
      }
    } else if (a.type === 'property') {
      const vacancy = clamp(a.vacancy - s.macro.growth * 2, .02, .5);
      receive(s, id, 'income', a.rent * (1 + (s.macro.property - 1) * .45) * (1 - vacancy) / YEAR, 'investmentIncome');
      spend(s, id, 'costs', a.basePrice * a.maintenance * (1 + s.macro.inflation * 4) / YEAR);
    } else {
      const age = (s.hour - a.bought) / 720;
      if (age >= a.build) receive(s, id, 'income', a.cost * a.yield * clamp(1 + s.macro.growth * 4 - s.macro.stress * .15, .55, 1.3) / YEAR, 'investmentIncome');
      if (age >= a.term) {
        const residual = a.cost * .2;
        moveCash(s, id, 'assetRedemptions', residual); add(s, id, 'investment', residual - a.cost); e.assets.splice(idx, 1);
        log(s, `${a.name}: Laufzeitende, 20 % Restwert ausgezahlt.`);
      }
    }
  }
}
function bankHour(s) {
  const b = s.bank, e = s.entities.bank, p = b.policy;
  if (e.closed || !e.founded) return;
  const stats = bankStats(s);
  // New accounts bring deposits, not profits. The full campaign budget is expensed below.
  const manual = s.operations.companies.bank.manual;
  const flow = manual ? 0 : stats.growth.deposits / 720;
  b.deposits += flow; moveCash(s, 'bank', flow >= 0 ? 'depositsIn' : 'depositsOut', flow);
  b.clients = b.deposits / 5000;
  const fundingDebt = Math.max(0, e.debt - s.operations.companies.bank.arrears);
  spend(s, 'bank', 'interest', Work.depositInterest(s) / YEAR + fundingDebt * (s.macro.rate + .07) / YEAR);
  receive(s, 'bank', 'income', b.clients * 3.5 / 720 + e.cash * Math.max(0, s.macro.rate - .007) / YEAR);
  spend(s, 'bank', 'costs', (Math.max(100, b.clients * 5.94) + (manual ? 0 : p.marketing)) / 720 + b.clients * .65 / 720);
  for (const l of b.loans) {
    if (l.distressed) continue; // Pending restructurings tie up capital without producing income.
    const principal = Math.min(l.amount, l.amount / Math.max(1, l.remaining));
    receive(s, 'bank', 'income', l.amount * l.rate / YEAR);
    l.amount -= principal; l.remaining--; moveCash(s, 'bank', 'loanRepayments', principal);
  }
  for (const loan of b.loans) if (loan.borrowerId && loan.amount <= .01 && !loan.distressed && !loan.failed) {
    s.board.relationships[loan.borrowerId] = Math.min(10, s.board.relationships[loan.borrowerId] + 1);
    log(s, `${BORROWERS.find(x => x.id === loan.borrowerId).name} hat den Kredit zurückgezahlt.`, 'good');
  }
  b.loans = b.loans.filter(l => l.amount > .01 && (l.remaining > 0 || l.distressed));
  const risk = p.risk, terms = newLoanTerms(s), { weight, pd } = terms;
  const demand = clamp(1 - (p.spread - .035) * 18 + s.macro.growth * 6 + risk * .18, .05, 2) * terms.demand;
  const capacity = Math.max(0, Math.min(e.cash - b.deposits * .22, (stats.capital / .145 - stats.rwa) / weight));
  const origin = manual ? 0 : Math.min(capacity, (Math.max(1000, b.clients * 100) + stats.growth.paid * 3500) * demand / 720);
  if (origin > 0) {
    const vintage = Math.floor(s.hour / 720), rate = Math.max(.015, s.macro.rate + p.spread + risk * .006);
    let l = b.loans.find(x => !x.borrowerId && x.vintage === vintage && x.risk === risk && x.productName === (s.board.product?.name || '') && x.collateral === terms.collateral && x.initialTerm === terms.term && Math.abs(x.pd - pd) < .000001 && Math.abs(x.rate - rate) < .00001);
    if (!l) {
      l = { amount: 0, rate, pd, weight, remaining: terms.term * 720, vintage, risk, collateral: terms.collateral, initialTerm: terms.term, productName: s.board.product?.name || '' };
      b.loans.push(l);
    }
    l.amount += origin; moveCash(s, 'bank', 'loansIssued', -origin);
    receive(s, 'bank', 'income', origin * .006);
  }
  // Emergency funding is costly and cannot replace equity.
  if (e.cash < b.deposits * .04) {
    const borrowing = Math.max(0, Math.min(b.deposits * .35 - fundingDebt, b.deposits * .1 - e.cash));
    e.debt += borrowing; moveCash(s, 'bank', 'borrowing', borrowing);
  } else if (fundingDebt > 0 && e.cash > b.deposits * .25) {
    const repay = Math.min(fundingDebt, e.cash - b.deposits * .25); e.debt -= repay; moveCash(s, 'bank', 'debtRepayment', -repay);
  }
}
function insuranceHour(s) {
  const i = s.insurance, e = s.entities.insurance, p = i.policy;
  if (e.closed || !e.founded) return;
  const before = insuranceStats(s);
  const manual = s.operations.companies.insurance.manual;
  if (!manual) i.clients = i.clients.map((n, idx) => Math.max(0, n + before.growth.lines[idx] / 720));
  const stats = insuranceStats(s);
  receive(s, 'insurance', 'income', stats.premium / YEAR + Math.max(0, e.cash - i.reserves * .3) * Math.max(0, s.macro.rate - .01) / YEAR);
  spend(s, 'insurance', 'costs', (Math.max(100, stats.premium * .04 / 12) + (manual ? 0 : p.marketing)) / 720 + stats.premium * .12 / YEAR + stats.reinsurance / YEAR);
  // Settlement pays already incurred claims: reduces cash and reserves equally.
  const legacyReserves = Math.max(0, i.reserves - Work.heldClaims(s));
  const settlement = Math.min(legacyReserves, legacyReserves / (135 * 24));
  moveCash(s, 'insurance', 'claimsPaid', -settlement); i.reserves -= settlement;
}
function dailyRisk(s) {
  const b = s.bank, i = s.insurance;
  if (!s.entities.bank.closed) {
    for (const l of b.loans) {
      if (l.distressed) continue;
      const pd = clamp(l.pd * (1 + Math.max(0, -.01 - s.macro.growth) * 22 + s.macro.stress * 2), 0, .7);
      if (l.operationId !== undefined) {
        if (random(s) < pd / 360) {
          const recovered = l.amount * Math.min(.85, .2 + l.collateral * .7);
          moveCash(s, 'bank', 'recoveries', recovered); add(s, 'bank', 'losses', l.amount - recovered); l.amount = 0;
        }
        continue;
      }
      if (l.borrowerId) {
        if (random(s) < pd / 360) {
          if (!l.rescued) {
            l.distressed = true;
            log(s, `${BORROWERS.find(x => x.id === l.borrowerId).name}: Zahlungsschwierigkeiten. Eine Entscheidung im Kreditausschuss ist erforderlich.`, 'bad');
          } else {
            const recovery = l.amount * Math.min(.85, .2 + l.collateral * .7);
            moveCash(s, 'bank', 'recoveries', recovery); add(s, 'bank', 'losses', l.amount - recovery); l.amount = 0; l.failed = true;
            s.board.relationships[l.borrowerId] = Math.max(-5, s.board.relationships[l.borrowerId] - 2);
            log(s, `${BORROWERS.find(x => x.id === l.borrowerId).name}: Rettung gescheitert, Sicherheiten verwertet.`, 'bad');
          }
        }
        continue;
      }
      const count = poisson(s, l.amount / 30000 * pd / 360);
      const defaulted = Math.min(l.amount, count * 30000);
      const recovery = defaulted * clamp(.57 + s.macro.growth * 2 - s.macro.stress * .18, .2, .7);
      l.amount -= defaulted; moveCash(s, 'bank', 'recoveries', recovery);
      add(s, 'bank', 'losses', defaulted - recovery);
    }
  }
  if (!s.entities.insurance.closed) {
    let gross = 0;
    LINES.forEach((l, idx) => {
      const claims = poisson(s, Work.insuredExposure(s, idx) * l.frequency / 360);
      for (let n = 0; n < claims; n++) gross += l.severity * (1 + s.macro.inflation * 4) * Math.exp(normal(s) * .85 - .85 ** 2 / 2);
    });
    if (random(s) < (.07 + s.macro.stress * .05) / 360) {
      const cat = sum(LINES, (l, idx) => l.premium * i.clients[idx] * l.cat) * (2 + random(s) * 5);
      gross += cat; log(s, `Unwetter · ${Math.round(cat * (1 - Work.reinsuranceCover(s))).toLocaleString('de-DE')} € Nettoschaden.`, 'bad');
    }
    const net = gross * (1 - Work.reinsuranceCover(s));
    i.reserves += net; add(s, 'insurance', 'losses', net);
    if (s.operations.companies.insurance.manual && net > 0) Work.registerClaim(s, net);
  }
  // One issuer event applies to all bonds held by the group, not independent per position.
  for (const issuer of ISSUERS) {
    if (random(s) < PD[credit(s, issuer)] / 360) {
      let held = false;
      for (const id of OWNERS) {
        const e = s.entities[id];
        for (let n = e.assets.length - 1; n >= 0; n--) {
          const a = e.assets[n];
          if (a.type === 'bond' && a.offerId === issuer.id) {
            const recovery = a.face * .4;
            moveCash(s, id, 'recoveries', recovery); add(s, id, 'losses', Math.max(0, a.cost - recovery)); e.assets.splice(n, 1); held = true;
          }
        }
      }
      if (held) log(s, `${issuer.name} ausgefallen · 40 % des Nennwerts zurück.`, 'bad');
    }
  }
  for (const id of OWNERS) for (const a of s.entities[id].assets) {
    if (a.type === 'project' && !a.delayed && s.hour - a.bought < a.build * 720 && random(s) < .12 / 360) {
      a.delayed = true; a.build += 6;
      spend(s, id, 'costs', a.cost * .12); log(s, `${a.name}: Bauverzug, +6 Monate und 12 % Mehrkosten.`, 'bad');
    }
  }
  resolveDistress(s);
}
function resolveDistress(s) {
  for (const id of ['bank', 'insurance']) {
    const e = s.entities[id];
    if (e.closed || !e.founded) continue;
    // Forced sales preserve liquidity but cost money.
    while (e.cash < 0 && e.assets.length) {
      const a = e.assets.shift(), value = assetValue(s, a), proceeds = value * .85;
      moveCash(s, id, 'assetSales', proceeds); add(s, id, 'investment', proceeds - a.cost);
      log(s, `${NAMES[id]}: Notverkauf ${a.name} mit 15 % Abschlag.`, 'bad');
    }
    if (equity(s, id) <= 0 || e.cash < -.01) {
      // Limited liability: the parent's cash is never automatically used.
      const loss = Math.max(0, equity(s, id));
      moveCash(s, id, 'closure', -e.cash); e.debt = 0; e.assets = []; e.closed = true;
      if (id === 'bank') { s.bank.deposits = 0; s.bank.clients = 0; s.bank.loans = []; s.board.applications = []; }
      else { s.insurance.reserves = 0; s.insurance.clients = [0, 0, 0]; }
      Work.closeOffice(s, id);
      add(s, id, 'losses', loss);
      log(s, `${NAMES[id]} abgewickelt. Beteiligung verloren; keine automatische Haftung der Holding.`, 'bad');
    }
  }
}
function monthEnd(s) {
  for (const id of OWNERS) {
    const r = s.report[id], e = s.entities[id];
    const pretax = r.income + r.investment - r.interest - r.costs - r.losses;
    const taxable = Math.max(0, pretax - e.taxLoss);
    e.taxLoss = Math.max(0, e.taxLoss - Math.max(0, pretax)) + Math.max(0, -pretax);
    const tax = e.closed ? 0 : taxable * (id === 'private' ? .25 : TAX);
    moveCash(s, id, 'tax', -tax); r.tax += tax;
    r.profit = pretax - r.tax; e.totalProfit += r.profit;
  }
  distributeMonth(s);
  resolveDistress(s);
  for (const id of OWNERS) {
    s.report[id].balance = balanceSheet(s, id);
    if (s.report[id].cashFlow.openingCash === null) s.report[id].cashFlow.openingCash = s.entities[id].cash;
  }
  s.lastReport = { month: Math.floor(s.hour / 720), rows: structuredClone(s.report) };
  s.report = blankReport(s.hour);
  const m = s.macro;
  const cycle = Math.sin(s.hour / 720 / 17) * .018;
  m.growth = clamp(m.growth * .82 + (.016 + cycle) * .18 + normal(s) * .007 - m.stress * .008, -.055, .065);
  m.inflation = clamp(m.inflation * .9 + .022 * .1 + m.growth * .025 + normal(s) * .002, -.005, .11);
  const targetRate = Math.max(.002, .018 + (m.inflation - .02) * 1.15 + m.growth * .25);
  m.rate = clamp(m.rate * .85 + targetRate * .15, .001, .14);
  m.stress = clamp(m.stress * .92 + (random(s) < .025 ? .55 : 0) + Math.max(0, -m.growth) * .3, 0, 1);
  m.property = clamp(m.property * Math.exp((m.inflation + m.growth - m.rate * .65) / 12 + normal(s) * .014), .3, 6);
  if (m.stress > .5 && random(s) < .25) log(s, 'Kreditstress: höhere Ausfallrisiken und Risikoaufschläge.', 'bad');
  const month = Math.floor(s.hour / 720);
  strategyMonth(s);
  s.history.push({ month, wealth: wealth(s) });
  if (s.history.length > 120) s.history.splice(1, s.history.length - 120);
  for (const target of [30000, 50000, 100000, 250000, 500000, 1000000, 2500000, 5000000, 10000000, 25000000]) {
    if (wealth(s) >= target && !s.achieved.includes(target)) { s.achieved.push(target); log(s, `${(target / 1e6).toLocaleString('de-DE')} Mio. € Gesamtvermögen erreicht.`, 'good'); }
  }
}
export function advanceHours(s, hours) {
  if (!Number.isInteger(hours) || hours < 0 || hours > 121000) throw new Error('Ungültige Zeitspanne.');
  for (let n = 0; n < hours; n++) {
    s.hour++;
    strategyHour(s);
    bankHour(s); insuranceHour(s);
    Work.operationsHour(s, workContext);
    for (const id of OWNERS) if (!s.entities[id].closed && s.entities[id].founded) assetsHour(s, id);
    // Private consumption and holding overhead consume only available liquidity.
    spend(s, 'private', 'costs', Math.min(Math.max(0, s.entities.private.cash), privateCosts(s) / 720));
    const overhead = Math.max(25, Math.min(600, (equity(s, 'bank') + equity(s, 'insurance')) * .0001));
    if (s.entities.holding.founded && (s.entities.bank.founded || s.entities.insurance.founded || s.entities.holding.assets.length)) spend(s, 'holding', 'costs', Math.min(Math.max(0, s.entities.holding.cash), overhead / 720));
    receive(s, 'private', 'income', s.jobIncome / 720, 'jobIncome');
    s.career.jobEarned += s.jobIncome / 720;
    const completed = s.career.development.completed;
    Personal.personalHour(s, log);
    if (s.career.development.completed !== completed) updateMilestones(s);
    const salary = Math.max(0, Math.min(s.salary / 720, s.entities.holding.cash));
    spend(s, 'holding', 'costs', salary, 'salaryPaid');
    receive(s, 'private', 'income', salary, 'salaryIncome');
    if (s.hour % 24 === 0) dailyRisk(s);
    if (s.hour % 720 === 0) monthEnd(s);
  }
  return s;
}
function catchUpPlan(s, now) {
  const elapsed = Math.max(0, now - s.lastSeen);
  const counted = Math.min(elapsed, MAX_OFFLINE_MS);
  const before = wealth(s), cashBefore = Object.fromEntries(OWNERS.map(id => [id, s.entities[id].cash]));
  const total = s.remainder + counted * s.speed;
  // Speed changes pacing; the simulation limit always stays at 14 game years.
  const hours = s.paused ? 0 : Math.min(120960, Math.floor(total / HOUR_MS));
  return { elapsed, counted, before, cashBefore, hours, remainder: s.paused ? s.remainder : total % HOUR_MS };
}
function finishCatchUp(s, now, plan) {
  const { elapsed, counted, before, cashBefore, hours } = plan;
  s.remainder = plan.remainder;
  s.lastSeen = Math.max(s.lastSeen, now);
  return { elapsed, counted, hours, capped: counted < elapsed || counted * s.speed / HOUR_MS > 120960, delta: wealth(s) - before, cash: Object.fromEntries(OWNERS.map(id => [id, s.entities[id].cash - cashBefore[id]])) };
}
export function catchUp(s, now = Date.now()) {
  const plan = catchUpPlan(s, now);
  advanceHours(s, plan.hours);
  return finishCatchUp(s, now, plan);
}
// Same hourly simulation, with short tasks so iOS can paint and handle input.
// Callers use a working copy: interruption or failure must never save a partial run.
export async function catchUpAsync(s, now = Date.now(), { onProgress = () => {}, signal, yieldControl = () => new Promise(resolve => setTimeout(resolve, 0)) } = {}) {
  const plan = catchUpPlan(s, now);
  let done = 0;
  onProgress(done, plan.hours);
  await yieldControl();
  while (done < plan.hours) {
    if (signal?.aborted) throw signal.reason || new DOMException('Abgebrochen', 'AbortError');
    const deadline = performance.now() + 8;
    do { advanceHours(s, 1); done++; }
    while (done < plan.hours && performance.now() < deadline);
    onProgress(done, plan.hours);
    if (done < plan.hours) await yieldControl();
  }
  if (signal?.aborted) throw signal.reason || new DOMException('Abgebrochen', 'AbortError');
  return finishCatchUp(s, now, plan);
}
export function runningProfit(s, id) { const r = s.report[id]; return r.income + r.investment - r.interest - r.costs - r.losses - r.tax; }
export function expectedReturn(s, q) {
  // Annual IRR from expected monthly cash flows, including purchase and exit fees.
  const flows = []; let cost;
  if (q.type === 'bond') {
    cost = q.price * 1.002;
    const pd = 1 - (1 - q.pd) ** (1 / 12); let alive = 1;
    for (let m = 1; m <= q.term; m++) {
      flows.push(alive * (q.coupon / 12 + pd * .4 + (m === q.term ? 1 - pd : 0)));
      alive *= 1 - pd;
    }
  } else if (q.type === 'property') {
    cost = q.price * 1.025;
    const vacancy = clamp(q.vacancy - s.macro.growth * 2, .02, .5);
    const rent = q.rent * (1 + (s.macro.property - 1) * .45) * (1 - vacancy);
    const maintenance = q.price / s.macro.property * q.maintenance * (1 + s.macro.inflation * 4);
    for (let m = 1; m <= 60; m++) flows.push((rent - maintenance) / 12 + (m === 60 ? q.price * .96 : 0));
  } else {
    cost = q.price * 1.01;
    for (let m = 1; m <= q.term; m++) flows.push((m > q.build ? q.price * q.yield * clamp(1 + s.macro.growth * 4 - s.macro.stress * .15, .55, 1.3) / 12 : 0) + (m === q.term ? q.price * .2 : 0));
  }
  let low = -.95, high = 3;
  for (let n = 0; n < 60; n++) {
    const rate = (low + high) / 2;
    const pv = sum(flows, (v, idx) => v / (1 + rate) ** ((idx + 1) / 12));
    if (pv > cost) low = rate; else high = rate;
  }
  return (low + high) / 2;
}
export function stressTest(s, severity = 1) {
  const t = structuredClone(s), before = wealth(t);
  t.macro.rate = Math.min(.14, t.macro.rate + .02 * severity);
  t.macro.growth = Math.max(-.055, -.025 * severity);
  t.macro.stress = Math.min(1, .6 * severity);
  t.macro.property *= Math.max(.4, 1 - .12 * severity);
  if (!t.entities.bank.closed) for (const loan of t.bank.loans) {
    const defaults = loan.amount * .045 * severity;
    loan.amount -= defaults; t.entities.bank.cash += defaults * .45;
  }
  if (!t.entities.insurance.closed) t.insurance.reserves += insuranceStats(s).premium * .4 * severity * (1 - Work.reinsuranceCover(s));
  return { delta: wealth(t) - before, capital: Object.fromEntries(OWNERS.map(id => [id, equity(t, id)])), bank: bankStats(t), insurance: insuranceStats(t) };
}
export function validateSave(input) {
  if (typeof input !== 'object' || !input || ![1, 2, 3, 4, 5, 6, 7, 8, VERSION].includes(input.version)) throw new Error('Unbekannter Spielstand.');
  const s = structuredClone(input);
  if (s.version === 1) {
    s.version = 2; s.jobIncome = 0;
    for (const id of OWNERS) { if (!s.entities?.[id]) throw new Error('Spielstand ist beschädigt.'); s.entities[id].founded = true; }
  }
  if (s.version === 2) {
    s.version = 3; s.career = careerState(s.jobIncome); s.management = managementState(); s.financing = { notes: [] }; s.board = boardState();
    // The existing month's income predates this feature; exclude it from independence evidence.
    s.career.jobEarned = Math.max(0, s.report?.private?.income || 0);
  }
  if (s.version === 3) { s.version = 4; s.operations = Work.createOperations(s.seed); }
  if (s.version === 4) { s.version = 5; s.distributions = distributionState(); }
  if (s.version === 5) { s.version = 6; Work.migrateOperations(s); }
  if (s.version === 6) {
    if (!s.career || !['full', 'part', 'independent'].includes(s.career.job)) throw new Error('Spielstand ist beschädigt.');
    s.career.development = Personal.personalState(s.jobIncome, s.career.job); s.version = 7;
  }
  if (s.version === 7) { Work.migrateOperations(s); s.version = 8; }
  if (s.version === 8) {
    // Past transfers cannot be reconstructed from an income statement.
    for (const id of OWNERS) {
      if (s.report?.[id] && !Object.hasOwn(s.report[id], 'cashFlow')) s.report[id].cashFlow = blankCashFlow(s.hour);
      if (s.lastReport?.rows?.[id]) {
        if (!Object.hasOwn(s.lastReport.rows[id], 'cashFlow')) s.lastReport.rows[id].cashFlow = null;
        if (!Object.hasOwn(s.lastReport.rows[id], 'balance')) s.lastReport.rows[id].balance = null;
      }
    }
    s.version = VERSION;
  }
  const number = (v, min = -1e15, max = 1e15) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
  const fail = () => { throw new Error('Spielstand ist beschädigt.'); };
  const validFlow = flow => flow && number(flow.sinceHour, 0, s.hour) && Number.isInteger(flow.sinceHour) && (flow.openingCash === null || number(flow.openingCash)) && flow.entries && typeof flow.entries === 'object' && !Array.isArray(flow.entries) && Object.entries(flow.entries).every(([key, value]) => Object.hasOwn(CASH_FLOWS, key) && number(value)) && (flow.openingCash !== null || !Object.keys(flow.entries).length);
  const validBalance = balance => balance && ['cash', 'investments', 'loans', 'deposits', 'reserves', 'debt', 'assets', 'liabilities', 'equity'].every(key => number(balance[key]));
  if (!number(s.hour, 0, 1e9) || !Number.isInteger(s.hour) || !number(s.seed, 0, 2 ** 32) || !number(s.serial, 1, 1e9) || !number(s.lastSeen, 0, 1e15) || ![1, 4, 12, 60].includes(s.speed) || typeof s.paused !== 'boolean' || !number(s.remainder, 0, HOUR_MS) || !number(s.salary, 0, 10000) || !number(s.jobIncome, 0, 20000)) fail();
  for (const [k, bounds] of Object.entries({ rate: [.001, .14], inflation: [-.005, .11], growth: [-.055, .065], property: [.3, 6], stress: [0, 1] })) if (!number(s.macro?.[k], ...bounds)) fail();
  const ids = new Set();
  for (const id of OWNERS) {
    const e = s.entities?.[id];
    if (!e || !number(e.cash) || !number(e.debt, 0) || !number(e.taxLoss, 0) || !number(e.totalProfit) || typeof e.closed !== 'boolean' || typeof e.founded !== 'boolean' || !Array.isArray(e.assets) || e.assets.length > 100) fail();
    for (const a of e.assets) {
      if (!number(a.id, 1, s.serial - 1) || ids.has(a.id) || !number(a.cost, 0) || !number(a.bought, 0, s.hour) || !['bond', 'property', 'project'].includes(a.type) || typeof a.name !== 'string' || a.name.length > 80) fail();
      ids.add(a.id);
      if (a.type === 'bond' && (!ISSUERS.some(i => i.id === a.offerId) || !number(a.face, 1) || !number(a.coupon, 0, 1) || !number(a.remaining, 0, 200000))) fail();
      if (a.type === 'property' && (!number(a.basePrice, 1) || !number(a.rent, 0) || !number(a.vacancy, 0, 1) || !number(a.maintenance, 0, 1))) fail();
      if (a.type === 'project' && (!number(a.term, 1, 240) || !number(a.build, 0, 240) || !number(a.yield, 0, 1) || typeof a.delayed !== 'boolean')) fail();
    }
    for (const key of ['income', 'interest', 'costs', 'losses', 'tax', 'investment', 'profit']) if (!number(s.report?.[id]?.[key])) fail();
    if (!validFlow(s.report[id].cashFlow)) fail();
  }
  if (!s.bank || !Array.isArray(s.bank.loans) || s.bank.loans.length > 1000 || !number(s.bank.deposits, 0) || !number(s.bank.clients, 0)) fail();
  for (const l of s.bank.loans) if (!number(l.amount, 0) || !number(l.rate, 0, 1) || !number(l.pd, 0, 1) || !number(l.weight, 0, 2) || !number(l.remaining, 0, 200000) || !number(l.vintage, -1, 1e9)) fail();
  const shortText = (v, max = 80) => typeof v === 'string' && v.length > 0 && v.length <= max;
  const borrowerId = id => BORROWERS.some(b => b.id === id);
  const uniqueId = id => {
    if (!Number.isInteger(id) || !number(id, 1, s.serial - 1) || ids.has(id)) fail();
    ids.add(id);
  };
  const c = s.career, management = s.management, board = s.board;
  if (!c || !Object.hasOwn(LIFE_GOALS, c.goal) || !Number.isInteger(c.lifestyle) || !LIFESTYLES[c.lifestyle] || !['full', 'part', 'independent'].includes(c.job) || !number(c.jobEarned, 0) || !number(c.dividends, 0) || !Array.isArray(c.incomeHistory) || c.incomeHistory.length > 6 || !c.incomeHistory.every(m => number(m.month, 0, s.hour / 720) && number(m.income, 0) && number(m.expenses, 1)) || !Array.isArray(c.milestones) || c.milestones.length > 10 || new Set(c.milestones).size !== c.milestones.length || !c.milestones.every(x => ['founder', 'banker', 'team', 'runway', 'independent', 'home', 'freedom', 'qualification', 'jobChange', 'payRise'].includes(x))) fail();
  const d = c.development;
  if (!d || !Object.hasOwn(Personal.PERSONAL_JOBS, d.role) || !number(d.salary, 0, 20000) || !Object.keys(Personal.PERSONAL_SKILLS).every(key => number(d.skills?.[key], 0, 100)) || !['experience', 'tenure', 'nextNegotiation', 'completed', 'changes', 'raises'].every(key => Number.isInteger(d[key]) && number(d[key], 0, key === 'experience' ? s.hour * 2 : key === 'nextNegotiation' ? s.hour + 4320 : s.hour)) || Math.abs(s.jobIncome - d.salary * Personal.workFactor(c.job)) > 1e-8) fail();
  if (d.training !== null && (!Object.hasOwn(Personal.PERSONAL_COURSES, d.training?.courseId) || !Number.isInteger(d.training.remaining) || !number(d.training.remaining, 1, Personal.PERSONAL_COURSES[d.training.courseId].hours * 2))) fail();
  if (!management || !Array.isArray(management.team) || management.team.length > 3 || !number(management.arrears, 0)) fail();
  const roles = new Set();
  for (const hire of management.team) {
    const person = EXECUTIVES.find(e => e.id === hire.id);
    if (!person || roles.has(person.role) || !number(hire.experience, 0, 120) || !number(hire.joined, 0, s.hour)) fail();
    roles.add(person.role);
  }
  const p = management.policy;
  if (!p || typeof p.autoCredit !== 'boolean' || typeof p.autoDividend !== 'boolean' || !number(p.maxLoan, 0, 1e7) || !number(p.maxPd, .005, .2) || !number(p.minCapital, .145, .5) || !number(p.minLiquidity, 1, 3) || (p.autoCredit && !roles.has('credit')) || (p.autoDividend && !roles.has('treasury'))) fail();
  if (!board || !Array.isArray(board.applications) || board.applications.length > 3 || !Array.isArray(board.decisions) || board.decisions.length > 12 || !board.relationships || !BORROWERS.every(b => number(board.relationships[b.id], -5, 10)) || !Array.isArray(board.rivals) || board.rivals.length !== 2 || new Set(board.rivals.map(r => r.id)).size !== 2 || !board.rivals.every(r => Object.hasOwn(RIVALS, r.id) && number(r.won, 0, 1e9) && number(r.rate, .02, .25))) fail();
  if (board.product !== null && (!shortText(board.product?.name, 40) || !['mixed', 'business', 'property'].includes(board.product.segment) || ![36, 60, 120].includes(board.product.term) || ![0, .4, .7].includes(board.product.collateral))) fail();
  const customerCases = new Set();
  for (const a of board.applications) {
    uniqueId(a.id);
    if (!borrowerId(a.borrowerId) || customerCases.has(a.borrowerId) || !number(a.amount, 3000, 1e7) || !number(a.rate, .001, .3) || ![36, 60, 120].includes(a.term) || !number(a.collateral, 0, .9) || !number(a.pd, .001, 1) || !number(a.signal, .001, 1) || typeof a.reviewed !== 'boolean' || !number(a.created, 0, s.hour) || !Object.hasOwn(RIVALS, a.rivalId) || !number(a.rivalRate, .001, .3) || !number(a.maxRate, .001, .3) || typeof a.security !== 'boolean') fail();
    customerCases.add(a.borrowerId);
  }
  for (const l of s.bank.loans) {
    if (l.borrowerId !== undefined) {
      uniqueId(l.caseId);
      if (!borrowerId(l.borrowerId) || customerCases.has(l.borrowerId) || !number(l.original, 1) || !number(l.collateral, 0, .9) || typeof l.distressed !== 'boolean' || typeof l.rescued !== 'boolean' || !shortText(l.productName, 40)) fail();
      customerCases.add(l.borrowerId);
    }
    if (l.collateral !== undefined && !number(l.collateral, 0, .9)) fail();
    if (l.productName !== undefined && (typeof l.productName !== 'string' || l.productName.length > 40)) fail();
  }
  for (const d of board.decisions) if (!Number.isInteger(d.id) || !number(d.id, 1, s.serial - 1) || !borrowerId(d.borrowerId) || !['approved', 'rejected', 'lost'].includes(d.outcome) || !shortText(d.text, 300) || !number(d.hour, 0, s.hour)) fail();
  if (!s.financing || !Array.isArray(s.financing.notes) || s.financing.notes.length > 12) fail();
  for (const n of s.financing.notes) {
    uniqueId(n.id);
    if (!number(n.balance, 0) || !number(n.original, 5000, 1e7) || !number(n.rate, .001, .3) || !number(n.spread, .001, .1) || typeof n.floating !== 'boolean' || ![24, 36].includes(n.term) || !number(n.remaining, 0, n.term * 720) || !number(n.arrears, 0, n.balance + .01)) fail();
  }
  if (sum(s.financing.notes, n => n.balance) + management.arrears > s.entities.holding.debt + .1) fail();
  const homes = s.entities.private.assets.filter(a => a.offerId === 'home');
  if (homes.length > 1 || homes.some(a => a.type !== 'property' || a.rent !== 0 || a.maintenance !== 0) || OWNERS.filter(id => id !== 'private').some(id => s.entities[id].assets.some(a => a.offerId === 'home'))) fail();
  if (!s.insurance || !number(s.insurance.reserves, 0) || !number(s.insurance.reputation, 0, 1) || !Array.isArray(s.insurance.clients) || s.insurance.clients.length !== 3 || !s.insurance.clients.every(x => number(x, 0, 1e9))) fail();
  for (const id of ['bank', 'insurance']) {
    const limits = id === 'bank' ? { depositRate: [0, .08], spread: [.015, .1], risk: [0, 2], marketing: [0, 30000] } : { price: [.8, 1.6], reinsurance: [0, .9], marketing: [0, 30000], mix: [0, 2] };
    for (const [key, range] of Object.entries(limits)) if (!number(s[id].policy?.[key], ...range) || (['risk', 'mix'].includes(key) && !Number.isInteger(s[id].policy[key]))) fail();
  }
  if (!Array.isArray(s.history) || !s.history.length || s.history.length > 120 || !s.history.every(x => number(x.month, 0, 1e9) && number(x.wealth, 0)) || !Array.isArray(s.log) || s.log.length > 60 || !s.log.every(x => number(x.hour, 0, s.hour) && typeof x.text === 'string' && x.text.length < 500 && ['good', 'bad', 'neutral'].includes(x.kind)) || !Array.isArray(s.achieved) || !s.achieved.every(x => number(x, 0))) fail();
  if (s.lastReport !== null) {
    if (!number(s.lastReport?.month, 0)) fail();
    for (const id of OWNERS) for (const key of ['income', 'interest', 'costs', 'losses', 'tax', 'investment', 'profit']) if (!number(s.lastReport?.rows?.[id]?.[key])) fail();
    for (const id of OWNERS) {
      const r = s.lastReport.rows[id];
      if ((r.cashFlow === null) !== (r.balance === null) || (r.cashFlow !== null && !validFlow(r.cashFlow)) || (r.balance !== null && !validBalance(r.balance))) fail();
    }
  }
  if (!s.distributions || !['bank', 'insurance', 'holding'].every(id => validDistribution(s.distributions[id]) && s.distributions[id].lastMonth <= Math.floor(s.hour / 720))) fail();
  if (input.version < 3 && s.entities.bank.founded && !s.entities.bank.closed) createApplication(s);
  if (input.version < 4) for (const owner of ['bank', 'insurance']) if (s.entities[owner].founded && !s.entities[owner].closed) Work.initialiseOffice(s, owner, true);
  if (input.version < 4) Work.syncBoard(s, workContext);
  Work.validateOperations(s, ids);
  return s;
}

const workContext = { available, bankStats, insuranceStats, quotes, buyAsset, sellAsset, assetValue, applicationPreview, applicationAssessment, decideApplication, borrowerName: id => BORROWERS.find(b => b.id === id).name };
export const hireEmployee = (s, owner, id) => Work.hireEmployee(s, owner, id);
export const dismissEmployee = (s, owner, id) => Work.dismissEmployee(s, owner, id);
export const setSupervisor = (s, owner, id, parentId) => Work.setSupervisor(s, owner, id, parentId);
export const setWorkAreas = (s, owner, id, areas, teamName) => Work.setWorkAreas(s, owner, id, areas, teamName);
export const promoteEmployee = (s, owner, id) => Work.promoteEmployee(s, owner, id);
export const trainEmployee = (s, owner, id, courseId) => Work.trainEmployee(s, owner, id, courseId, workContext);
export const setManagerPolicy = (s, owner, id, values) => Work.setManagerPolicy(s, owner, id, values);
export const assignTask = (s, owner, taskId, staffId) => Work.assignTask(s, owner, taskId, staffId);
export const takeTask = (s, owner, taskId) => Work.takeTask(s, owner, taskId);
export const releaseTask = (s, owner, taskId) => Work.releaseTask(s, owner, taskId);
export const planCampaign = (s, owner, fields) => Work.planCampaign(s, owner, fields);
export const planInvestment = (s, owner, offerId, face) => Work.planInvestment(s, owner, offerId, face, workContext);
export const planReinsurance = (s, owner, share) => Work.planReinsurance(s, owner, share);
export const taskPreview = (s, owner, id, values) => Work.taskPreview(s, owner, id, values, workContext);
export const decideTask = (s, owner, id, choice, values) => Work.decideTask(s, owner, id, choice, values, workContext);
export const requestRenewal = (s, owner, id) => Work.requestRenewal(s, owner, id);
