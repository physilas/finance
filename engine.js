// Fictional economic model. Monetary values are EUR; rates are annual decimals.
export const VERSION = 1;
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
const entity = cash => ({ cash, assets: [], debt: 0, closed: false, taxLoss: 0, totalProfit: 0 });
const blankReport = () => Object.fromEntries(OWNERS.map(id => [id, { income: 0, interest: 0, costs: 0, losses: 0, tax: 0, investment: 0, profit: 0 }]));

export function createGame(now = Date.now(), seed = 193781) {
  const s = {
    version: VERSION, seed, hour: 0, serial: 1, lastSeen: now, remainder: 0, speed: 1, paused: false,
    macro: { rate: .03, inflation: .024, growth: .018, property: 1, stress: 0 },
    entities: { private: entity(600000), holding: entity(1400000), bank: entity(3800000), insurance: entity(2200000) },
    bank: { deposits: 8000000, clients: 1600, policy: { depositRate: .022, spread: .038, risk: 1, marketing: 6000 }, loans: [{ amount: 6600000, rate: .068, pd: .022, weight: .75, remaining: 84 * 720, vintage: -1 }] },
    insurance: { policy: { price: 1.06, reinsurance: .4, marketing: 4000, mix: 1 }, clients: [1800, 1000, 100], reserves: 600000, reputation: .65 },
    salary: 2000, report: blankReport(), lastReport: null, history: [{ month: 0, wealth: 6000000 }],
    log: [{ hour: 0, text: 'Deine Holding ist gegründet. 6 Mio. € Startvermögen.', kind: 'good' }],
    achieved: [],
  };
  return s;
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
    { id: 'solar', type: 'project', name: 'Solarpark', sector: 'Infrastruktur · 10 Jahre', price: 200000, yield: .081, build: 6, term: 120, risk: 3 },
    { id: 'speicher', type: 'project', name: 'Batteriespeicher', sector: 'Infrastruktur · 8 Jahre', price: 350000, yield: .125, build: 12, term: 96, risk: 5 },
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
export function wealth(s) { return sum(OWNERS, id => Math.max(0, equity(s, id))); }
export function bankStats(s) {
  const b = s.bank, e = s.entities.bank;
  const loans = sum(b.loans, l => l.amount);
  const rwa = sum(b.loans, l => l.amount * l.weight) + sum(e.assets, a => assetValue(s, a) * (a.type === 'bond' ? [.05, .1, .2, .5, 1, 1.2, 1.5][credit(s, ISSUERS.find(i => i.id === a.offerId))] : 1));
  const capital = equity(s, 'bank');
  const liquid = e.cash + sum(e.assets.filter(a => a.type === 'bond'), a => assetValue(s, a) * .85);
  return { loans, rwa, capital, capitalRatio: capital / Math.max(1, rwa), liquidity: liquid / Math.max(1, b.deposits * .2 + e.debt * .1), margin: (loans ? sum(b.loans, l => l.amount * l.rate) / loans : 0) - b.policy.depositRate, free: Math.max(0, Math.min(e.cash - b.deposits * .15, capital - Math.max(500000, rwa * .14))) };
}
export const LINES = [
  { name: 'Kfz', premium: 720, frequency: .13, severity: 3600, delay: 90, cat: .015 },
  { name: 'Wohnen', premium: 420, frequency: .065, severity: 3800, delay: 150, cat: .12 },
  { name: 'Gewerbe', premium: 3600, frequency: .09, severity: 27000, delay: 240, cat: .18 },
];
export function insuranceStats(s) {
  const i = s.insurance, p = i.policy, premium = sum(LINES, (l, idx) => l.premium * i.clients[idx] * p.price);
  const expected = sum(LINES, (l, idx) => i.clients[idx] * l.frequency * l.severity * (1 + s.macro.inflation * 4));
  const grossCat = sum(LINES, (l, idx) => l.premium * i.clients[idx] * l.cat * 3);
  const scr = Math.max(350000, (premium * .19 + grossCat * (1 - p.reinsurance) + i.reserves * .12) + sum(s.entities.insurance.assets, a => assetValue(s, a) * (a.type === 'bond' ? .04 + credit(s, ISSUERS.find(x => x.id === a.offerId)) * .035 : .25)));
  const capital = equity(s, 'insurance');
  const costs = 84000 + p.marketing * 12 + premium * .12;
  const reinsurance = p.reinsurance * expected * (1.24 + s.macro.stress * .3);
  return { premium, expected, scr, capital, solvency: capital / scr, combined: (expected * (1 - p.reinsurance) + reinsurance + costs) / Math.max(1, premium), free: Math.max(0, Math.min(s.entities.insurance.cash - i.reserves * .3, capital - scr * 1.5)), clients: sum(i.clients), reinsurance };
}
export function available(s, id) {
  if (s.entities[id].closed) return 0;
  if (id === 'bank') return bankStats(s).free;
  if (id === 'insurance') return insuranceStats(s).free;
  return Math.max(0, s.entities[id].cash);
}
function log(s, text, kind = 'neutral') { s.log.unshift({ hour: s.hour, text, kind }); s.log.length = Math.min(60, s.log.length); }
function add(s, id, type, value) { s.report[id][type] += value; }
function receive(s, id, type, value) { s.entities[id].cash += value; add(s, id, type, value); }
function spend(s, id, type, value) { s.entities[id].cash -= value; add(s, id, type, value); }
export function transfer(s, from, to, amount) {
  if (!OWNERS.includes(from) || !OWNERS.includes(to) || !Number.isFinite(amount) || amount <= 0) throw new Error('Betrag prüfen.');
  const allowed = { private: ['holding'], holding: ['private', 'bank', 'insurance'], bank: ['holding'], insurance: ['holding'] };
  if (!allowed[from].includes(to)) throw new Error('Dieser Kapitalweg ist nicht möglich.');
  if (s.entities[to].closed) throw new Error('Das Unternehmen wurde abgewickelt.');
  if (amount > available(s, from) + .001) throw new Error('Zu wenig frei verfügbares Kapital.');
  const taxRate = to === 'private' ? .25 : from === 'bank' || from === 'insurance' ? .02 : 0;
  s.entities[from].cash -= amount;
  s.entities[to].cash += amount * (1 - taxRate);
  add(s, from, 'tax', amount * taxRate);
  log(s, `${NAMES[from]} → ${NAMES[to]}: ${Math.round(amount).toLocaleString('de-DE')} €${taxRate ? ` · ${Math.round(taxRate * 100)} % Steuer` : ''}`);
  return amount * (1 - taxRate);
}
export function setPolicy(s, entityId, key, value) {
  const limits = entityId === 'bank' ? { depositRate: [0, .08], spread: [.015, .1], risk: [0, 2], marketing: [0, 30000] } : { price: [.8, 1.6], reinsurance: [0, .9], marketing: [0, 30000], mix: [0, 2] };
  if (!['bank', 'insurance'].includes(entityId) || !limits[key] || !Number.isFinite(value)) throw new Error('Ungültige Einstellung.');
  if (s.entities[entityId].closed) throw new Error('Unternehmen abgewickelt.');
  if ((key === 'risk' || key === 'mix') && !Number.isInteger(value)) throw new Error('Ungültige Strategie.');
  s[entityId].policy[key] = clamp(value, ...limits[key]);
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
  s.entities[owner].cash -= cost + fee;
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
  e.cash += value - fee;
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
      receive(s, id, 'income', a.face * a.coupon / YEAR);
      a.remaining--;
      if (a.remaining <= 0) {
        e.cash += a.face; add(s, id, 'investment', a.face - a.cost); e.assets.splice(idx, 1);
        log(s, `${a.name}: ${NAMES[id]} erhält ${Math.round(a.face).toLocaleString('de-DE')} € zurück.`, 'good');
      }
    } else if (a.type === 'property') {
      const vacancy = clamp(a.vacancy - s.macro.growth * 2, .02, .5);
      receive(s, id, 'income', a.rent * (1 + (s.macro.property - 1) * .45) * (1 - vacancy) / YEAR);
      spend(s, id, 'costs', a.basePrice * a.maintenance * (1 + s.macro.inflation * 4) / YEAR);
    } else {
      const age = (s.hour - a.bought) / 720;
      if (age >= a.build) receive(s, id, 'income', a.cost * a.yield * clamp(1 + s.macro.growth * 4 - s.macro.stress * .15, .55, 1.3) / YEAR);
      if (age >= a.term) {
        const residual = a.cost * .2;
        e.cash += residual; add(s, id, 'investment', residual - a.cost); e.assets.splice(idx, 1);
        log(s, `${a.name}: Laufzeitende, 20 % Restwert ausgezahlt.`);
      }
    }
  }
}
function bankHour(s) {
  const b = s.bank, e = s.entities.bank, p = b.policy;
  if (e.closed) return;
  const stats = bankStats(s);
  // Deposit competition creates expensive funding and runoff; marketing isn't free money.
  const attraction = clamp(.008 + (p.depositRate - s.macro.rate + .007) * 5 + p.marketing / 1400000 - s.macro.stress * .025 - (stats.capitalRatio < .12 ? .06 : 0), -.09, .045);
  const flow = b.deposits * attraction / 720;
  b.deposits += flow; e.cash += flow;
  b.clients = b.deposits / 5000;
  spend(s, 'bank', 'interest', b.deposits * p.depositRate / YEAR + e.debt * (s.macro.rate + .07) / YEAR);
  receive(s, 'bank', 'income', b.clients * 3.5 / 720 + e.cash * Math.max(0, s.macro.rate - .007) / YEAR);
  spend(s, 'bank', 'costs', (9500 + p.marketing) / 720 + b.clients * .65 / 720);
  for (const l of b.loans) {
    const principal = Math.min(l.amount, l.amount / Math.max(1, l.remaining));
    receive(s, 'bank', 'income', l.amount * l.rate / YEAR);
    l.amount -= principal; l.remaining--; e.cash += principal;
  }
  b.loans = b.loans.filter(l => l.amount > .01 && l.remaining > 0);
  const risk = p.risk, weight = [.45, .75, 1.1][risk], pd = [.009, .025, .065][risk];
  const demand = clamp(1 - (p.spread - .035) * 18 + s.macro.growth * 6 + risk * .18, .05, 2);
  const capacity = Math.max(0, Math.min(e.cash - b.deposits * .22, (stats.capital / .145 - stats.rwa) / weight));
  const origin = Math.min(capacity, (160000 + p.marketing * 16) * demand / 720);
  if (origin > 0) {
    const vintage = Math.floor(s.hour / 720), rate = Math.max(.015, s.macro.rate + p.spread + risk * .006);
    let l = b.loans.find(x => x.vintage === vintage && x.risk === risk && Math.abs(x.rate - rate) < .00001);
    if (!l) {
      l = { amount: 0, rate, pd, weight, remaining: (risk === 0 ? 120 : risk === 1 ? 60 : 36) * 720, vintage, risk };
      b.loans.push(l);
    }
    l.amount += origin; e.cash -= origin;
    receive(s, 'bank', 'income', origin * .006);
  }
  // Emergency funding is costly and cannot replace equity.
  if (e.cash < b.deposits * .04) {
    const borrowing = Math.max(0, Math.min(b.deposits * .35 - e.debt, b.deposits * .1 - e.cash));
    e.debt += borrowing; e.cash += borrowing;
  } else if (e.debt > 0 && e.cash > b.deposits * .25) {
    const repay = Math.min(e.debt, e.cash - b.deposits * .25); e.debt -= repay; e.cash -= repay;
  }
}
function insuranceHour(s) {
  const i = s.insurance, e = s.entities.insurance, p = i.policy;
  if (e.closed) return;
  const before = insuranceStats(s);
  // Only accept new policies with a capital buffer. Existing contracts keep renewing/churning.
  const growth = clamp((1.13 - p.price) * .25 + p.marketing / 600000 - s.macro.stress * .01, -.08, .045);
  const mix = [[1.25, 1, .4], [1, 1, 1], [.7, .8, 2]][p.mix];
  i.clients = i.clients.map((n, idx) => Math.max(0, n + n * (before.solvency > 1.25 ? (growth - n / [60000, 40000, 4000][idx] * .03) * mix[idx] : -.025) / 720));
  const stats = insuranceStats(s);
  receive(s, 'insurance', 'income', stats.premium / YEAR + Math.max(0, e.cash - i.reserves * .3) * Math.max(0, s.macro.rate - .01) / YEAR);
  spend(s, 'insurance', 'costs', (7000 + p.marketing) / 720 + stats.premium * .12 / YEAR + stats.reinsurance / YEAR);
  // Settlement pays already incurred claims: reduces cash and reserves equally.
  const settlement = Math.min(i.reserves, i.reserves / (135 * 24));
  e.cash -= settlement; i.reserves -= settlement;
}
function dailyRisk(s) {
  const b = s.bank, i = s.insurance;
  if (!s.entities.bank.closed) {
    for (const l of b.loans) {
      const pd = clamp(l.pd * (1 + Math.max(0, -.01 - s.macro.growth) * 22 + s.macro.stress * 2), 0, .7);
      const count = poisson(s, l.amount / 30000 * pd / 360);
      const defaulted = Math.min(l.amount, count * 30000);
      const recovery = defaulted * clamp(.57 + s.macro.growth * 2 - s.macro.stress * .18, .2, .7);
      l.amount -= defaulted; s.entities.bank.cash += recovery;
      add(s, 'bank', 'losses', defaulted - recovery);
    }
  }
  if (!s.entities.insurance.closed) {
    let gross = 0;
    LINES.forEach((l, idx) => {
      const claims = poisson(s, i.clients[idx] * l.frequency / 360);
      for (let n = 0; n < claims; n++) gross += l.severity * (1 + s.macro.inflation * 4) * Math.exp(normal(s) * .85 - .85 ** 2 / 2);
    });
    if (random(s) < (.07 + s.macro.stress * .05) / 360) {
      const cat = sum(LINES, (l, idx) => l.premium * i.clients[idx] * l.cat) * (2 + random(s) * 5);
      gross += cat; log(s, `Unwetter · ${Math.round(cat * (1 - i.policy.reinsurance)).toLocaleString('de-DE')} € Nettoschaden.`, 'bad');
    }
    const net = gross * (1 - i.policy.reinsurance);
    i.reserves += net; add(s, 'insurance', 'losses', net);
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
            e.cash += recovery; add(s, id, 'losses', Math.max(0, a.cost - recovery)); e.assets.splice(n, 1); held = true;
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
    if (e.closed) continue;
    // Forced sales preserve liquidity but cost money.
    while (e.cash < 0 && e.assets.length) {
      const a = e.assets.shift(), value = assetValue(s, a), proceeds = value * .85;
      e.cash += proceeds; add(s, id, 'investment', proceeds - a.cost);
      log(s, `${NAMES[id]}: Notverkauf ${a.name} mit 15 % Abschlag.`, 'bad');
    }
    if (equity(s, id) <= 0 || e.cash < -.01) {
      // Limited liability: the parent's cash is never automatically used.
      const loss = Math.max(0, equity(s, id));
      e.cash = 0; e.debt = 0; e.assets = []; e.closed = true;
      if (id === 'bank') { s.bank.deposits = 0; s.bank.clients = 0; s.bank.loans = []; }
      else { s.insurance.reserves = 0; s.insurance.clients = [0, 0, 0]; }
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
    e.cash -= tax; r.tax += tax;
    r.profit = pretax - r.tax; e.totalProfit += r.profit;
  }
  resolveDistress(s);
  s.lastReport = { month: Math.floor(s.hour / 720), rows: structuredClone(s.report) };
  s.report = blankReport();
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
  s.history.push({ month, wealth: wealth(s) });
  if (s.history.length > 120) s.history.splice(1, s.history.length - 120);
  for (const target of [6500000, 7500000, 10000000, 15000000, 25000000]) {
    if (wealth(s) >= target && !s.achieved.includes(target)) { s.achieved.push(target); log(s, `${(target / 1e6).toLocaleString('de-DE')} Mio. € Gesamtvermögen erreicht.`, 'good'); }
  }
}
export function advanceHours(s, hours) {
  if (!Number.isInteger(hours) || hours < 0 || hours > 121000) throw new Error('Ungültige Zeitspanne.');
  for (let n = 0; n < hours; n++) {
    s.hour++;
    bankHour(s); insuranceHour(s);
    for (const id of OWNERS) if (!s.entities[id].closed) assetsHour(s, id);
    // Private consumption and holding overhead consume only available liquidity.
    spend(s, 'private', 'costs', Math.min(s.entities.private.cash, 1500 / 720));
    spend(s, 'holding', 'costs', Math.min(s.entities.holding.cash, 600 / 720));
    const salary = Math.max(0, Math.min(s.salary / 720, s.entities.holding.cash));
    spend(s, 'holding', 'costs', salary);
    receive(s, 'private', 'income', salary);
    if (s.hour % 24 === 0) dailyRisk(s);
    if (s.hour % 720 === 0) monthEnd(s);
  }
  return s;
}
export function catchUp(s, now = Date.now()) {
  const elapsed = Math.max(0, now - s.lastSeen);
  const counted = Math.min(elapsed, MAX_OFFLINE_MS);
  const before = wealth(s), cashBefore = Object.fromEntries(OWNERS.map(id => [id, s.entities[id].cash]));
  let hours = 0;
  if (!s.paused) {
    const total = s.remainder + counted * s.speed;
    // Speed changes pacing; the simulation limit always stays at 14 game years.
    hours = Math.min(120960, Math.floor(total / HOUR_MS));
    s.remainder = total % HOUR_MS;
    advanceHours(s, hours);
  }
  s.lastSeen = Math.max(s.lastSeen, now);
  return { elapsed, counted, hours, capped: counted < elapsed || counted * s.speed / HOUR_MS > 120960, delta: wealth(s) - before, cash: Object.fromEntries(OWNERS.map(id => [id, s.entities[id].cash - cashBefore[id]])) };
}
export function runningProfit(s, id) { const r = s.report[id]; return r.income + r.investment - r.interest - r.costs - r.losses - r.tax; }
export function validateSave(input) {
  if (typeof input !== 'object' || !input || input.version !== VERSION) throw new Error('Unbekannter Spielstand.');
  const s = structuredClone(input);
  const number = (v, min = -1e15, max = 1e15) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
  const fail = () => { throw new Error('Spielstand ist beschädigt.'); };
  if (!number(s.hour, 0, 1e9) || !Number.isInteger(s.hour) || !number(s.seed, 0, 2 ** 32) || !number(s.serial, 1, 1e9) || !number(s.lastSeen, 0, 1e15) || ![1, 4, 12].includes(s.speed) || typeof s.paused !== 'boolean' || !number(s.remainder, 0, HOUR_MS) || !number(s.salary, 0, 10000)) fail();
  for (const [k, bounds] of Object.entries({ rate: [.001, .14], inflation: [-.005, .11], growth: [-.055, .065], property: [.3, 6], stress: [0, 1] })) if (!number(s.macro?.[k], ...bounds)) fail();
  const ids = new Set();
  for (const id of OWNERS) {
    const e = s.entities?.[id];
    if (!e || !number(e.cash) || !number(e.debt, 0) || !number(e.taxLoss, 0) || !number(e.totalProfit) || typeof e.closed !== 'boolean' || !Array.isArray(e.assets) || e.assets.length > 100) fail();
    for (const a of e.assets) {
      if (!number(a.id, 1, s.serial - 1) || ids.has(a.id) || !number(a.cost, 0) || !number(a.bought, 0, s.hour) || !['bond', 'property', 'project'].includes(a.type) || typeof a.name !== 'string' || a.name.length > 80) fail();
      ids.add(a.id);
      if (a.type === 'bond' && (!ISSUERS.some(i => i.id === a.offerId) || !number(a.face, 1) || !number(a.coupon, 0, 1) || !number(a.remaining, 0, 200000))) fail();
      if (a.type === 'property' && (!number(a.basePrice, 1) || !number(a.rent, 0) || !number(a.vacancy, 0, 1) || !number(a.maintenance, 0, 1))) fail();
      if (a.type === 'project' && (!number(a.term, 1, 240) || !number(a.build, 0, 240) || !number(a.yield, 0, 1) || typeof a.delayed !== 'boolean')) fail();
    }
    for (const key of ['income', 'interest', 'costs', 'losses', 'tax', 'investment', 'profit']) if (!number(s.report?.[id]?.[key])) fail();
  }
  if (!s.bank || !Array.isArray(s.bank.loans) || s.bank.loans.length > 1000 || !number(s.bank.deposits, 0) || !number(s.bank.clients, 0)) fail();
  for (const l of s.bank.loans) if (!number(l.amount, 0) || !number(l.rate, 0, 1) || !number(l.pd, 0, 1) || !number(l.weight, 0, 2) || !number(l.remaining, 0, 200000) || !number(l.vintage, -1, 1e9)) fail();
  if (!s.insurance || !number(s.insurance.reserves, 0) || !number(s.insurance.reputation, 0, 1) || !Array.isArray(s.insurance.clients) || s.insurance.clients.length !== 3 || !s.insurance.clients.every(x => number(x, 0, 1e9))) fail();
  for (const id of ['bank', 'insurance']) {
    const limits = id === 'bank' ? { depositRate: [0, .08], spread: [.015, .1], risk: [0, 2], marketing: [0, 30000] } : { price: [.8, 1.6], reinsurance: [0, .9], marketing: [0, 30000], mix: [0, 2] };
    for (const [key, range] of Object.entries(limits)) if (!number(s[id].policy?.[key], ...range) || (['risk', 'mix'].includes(key) && !Number.isInteger(s[id].policy[key]))) fail();
  }
  if (!Array.isArray(s.history) || !s.history.length || s.history.length > 120 || !s.history.every(x => number(x.month, 0, 1e9) && number(x.wealth, 0)) || !Array.isArray(s.log) || s.log.length > 60 || !s.log.every(x => number(x.hour, 0, s.hour) && typeof x.text === 'string' && x.text.length < 500 && ['good', 'bad', 'neutral'].includes(x.kind)) || !Array.isArray(s.achieved) || !s.achieved.every(x => number(x, 0))) fail();
  if (s.lastReport !== null) {
    if (!number(s.lastReport?.month, 0)) fail();
    for (const id of OWNERS) for (const key of ['income', 'interest', 'costs', 'losses', 'tax', 'investment', 'profit']) if (!number(s.lastReport?.rows?.[id]?.[key])) fail();
  }
  return s;
}
