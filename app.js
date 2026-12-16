import { createGame, catchUp, wealth, equity, quotes, assetValue, available, bankStats, insuranceStats, transfer, buyAsset, sellAsset, setPolicy, foundCompany, validateSave, runningProfit, expectedReturn, stressTest, OWNERS, NAMES, LINES, HOUR_MS } from './engine.js';
import { bindLiveText, createLiveRenderer } from './ui.js';
import { catchUpAsync } from './engine.js';
import { showLoading, showProgress, hideLoading, showStartupError } from './startup.js';
import { LIFE_GOALS, LIFESTYLES, EXECUTIVES, ROLES, BORROWERS, RIVALS, careerStats, setLife, buyHome, executive, payroll, hireExecutive, dismissExecutive, setDelegation, configureProduct, applicationAssessment, applicationPreview, reviewApplication, decideApplication, resolveCreditCrisis, fundingStats, drawFunding, repayFunding } from './engine.js';
import { DEPARTMENTS, LEVELS, SKILLS, CAREER_SECTORS, COURSES, workAreas, assessEmployee, departmentFor, managerCapacity, reportingChain, officePayroll, campaignForecast, reinsuranceCover, hireEmployee, dismissEmployee, setSupervisor, setWorkAreas, promoteEmployee, trainEmployee, setManagerPolicy, assignTask, takeTask, planCampaign, planInvestment, planReinsurance, taskPreview, decideTask, requestRenewal } from './engine.js';
import { effectivePremium, releaseTask, setDistributionPolicy, distributionStats, workTaskPriority } from './engine.js';
import { PERSONAL_SKILLS, PERSONAL_COURSES, personalStats, jobOpportunities, personalCoursePreview, changePersonalJob, startPersonalCourse, negotiatePersonalSalary } from './engine.js';
import { balanceSheet } from './engine.js';
import { CASH_FLOWS, cashFlowTotal } from './accounting.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const currencies = [0, 1, 2].map(digits => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: digits }));
const numbers = [0, 1, 2].map(digits => new Intl.NumberFormat('de-DE', { maximumFractionDigits: digits }));
const percents = [0, 1, 2].map(digits => new Intl.NumberFormat('de-DE', { style: 'percent', minimumFractionDigits: digits, maximumFractionDigits: digits }));
const eur = (v, digits = 0) => currencies[digits].format(v);
const compact = v => Math.abs(v) >= 1e6 ? `${numbers[2].format(v / 1e6)} Mio. €` : Math.abs(v) >= 10000 ? `${numbers[0].format(v / 1000)} Tsd. €` : eur(v);
const pct = (v, digits = 1) => percents[digits].format(v);
const num = v => numbers[0].format(v);
const signed = (v, digits = 0) => `${v >= 0 ? '+' : '−'}${eur(Math.abs(v), digits)}`;
const tone = v => v >= 0 ? 'positive' : 'negative';
const KEY = 'kapital-save-v1';
let state, view = 'overview', marketOwner = 'holding', marketType = 'bond', portfolioOwner = 'holding';
let offline = null, storageError = false, offlineReady = false, toastTimer, pendingUpdate = null;
let liveText, renderedCompany = '', journalKey = '';
const liveRenderer = createLiveRenderer(refreshLiveView);
let updateRegistration = null, registrationPromise = null, updateCheck = null, updateStatus = 'idle', lastUpdateCheck = 0;
let applyingUpdate = false, reloadNeeded = false;
let synchronizing = false, resumePromise = null, startupFailed = false;
window.addEventListener('kapital-error', () => { startupFailed = true; });
const watchedWorkers = new WeakSet();
const icons = {
  overview: '<path d="M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  holding: '<rect x="4" y="7" width="16" height="14" rx="2"/><path d="M9 7V3h6v4M4 13h16M10 13v3h4v-3"/>',
  bank: '<path d="m3 8 9-5 9 5M3 21h18M5 10v8M10 10v8M14 10v8M19 10v8"/>',
  insurance: '<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6zM8 12l3 3 5-6"/>',
  market: '<path d="M3 17 9 11l4 4 8-11M15 4h6v6M3 21h18"/>',
  settings: '<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3"/><circle cx="15" cy="17" r="3"/>',
  arrow: '<path d="M5 12h14m-5-5 5 5-5 5"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  play: '<path d="m7 4 14 8-14 8z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7v.1"/>',
  bond: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  property: '<path d="M4 21V8l8-5 8 5v13M2 21h20M8 9h1m6 0h1m-8 4h1m6 0h1m-6 8v-4h4v4"/>',
  project: '<path d="m13 2-9 12h7l-1 8 10-13h-7z"/>',
  private: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/>',
};
const icon = (id, cls = '') => `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[id] || icons.holding}</svg>`;
const button = (text, action, cls = '', attrs = '') => `<button class="${cls}" data-action="${action}" ${attrs}>${text}</button>`;
const metric = (label, value, sub = '', cls = '', key = '') => `<div class="metric ${cls}"><span class="label">${label}</span><strong ${key ? `data-live="${key}"` : ''}>${value}</strong>${sub ? `<small>${sub}</small>` : ''}</div>`;
const row = (label, value, cls = '', key = '') => `<div class="data-row"><span ${key ? `data-live="${key}-label"` : ''}>${label}</span><strong class="${cls}" ${key ? `data-live="${key}"` : ''}>${value}</strong></div>`;
const live = (key, value) => `<span data-live="${key}">${value}</span>`;
const growthHint = (stats, unit) => {
  const owner = unit === 'Konten' ? 'bank' : 'insurance';
  if (state.operations.companies[owner].manual) return `Budgetentwurf ${eur(state[owner].policy.marketing)} · Kampagnen selbst planen und starten`;
  return stats.growth.blocked ? 'Kapital zu knapp · Marketing ohne Neugeschäft' : `≈ ${stats.growth.net >= 0 ? '+' : ''}${numbers[1].format(stats.growth.net)} ${unit}/Mon. · davon Werbung +${numbers[1].format(stats.growth.paid)}`;
};
function goal(w) {
  const goals = [30000, 50000, 100000, 250000, 500000, 1000000, 2500000, 5000000, 6500000, 10000000, 25000000, 50000000, 100000000];
  const target = goals.find(t => t > w) || Math.ceil(w / 50000000) * 50000000 + 50000000;
  const prev = [...goals].reverse().find(t => t < target) || state.history[0].wealth;
  return { target, progress: Math.max(0, Math.min(100, (w - prev) / (target - prev) * 100)) };
}
function dateLabel(hour = state.hour) {
  const month = Math.floor(hour / 720), day = Math.floor(hour % 720 / 24) + 1;
  return `${String(day).padStart(2, '0')}. ${['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'][month % 12]} ${2027 + Math.floor(month / 12)}`;
}
function toast(text) {
  $('#toast').textContent = text; $('#toast').classList.add('visible');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('#toast').classList.remove('visible'), 4000);
}
function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); storageError = false; }
  catch { if (!storageError) toast('Speichern nicht möglich. Bitte ein Backup exportieren.'); storageError = true; }
}
try {
  const raw = localStorage.getItem(KEY);
  state = raw ? validateSave(JSON.parse(raw)) : createGame();
} catch {
  // Never overwrite an unreadable save without giving the player a recovery route.
  storageError = true;
  state = createGame();
}
marketOwner = portfolioOwner = state.entities.holding.founded ? 'holding' : 'private';
function save() { if (!storageError && !synchronizing && !startupFailed) persist(); }
function moveTime() { if (!document.hidden && !synchronizing && !startupFailed) catchUp(state); }
function resumeGame(snapshot = state, replacing = false) {
  if (resumePromise) return resumePromise;
  synchronizing = true;
  const controller = new AbortController();
  showLoading(() => controller.abort());
  resumePromise = (async () => {
    try {
      // Keep the last saved state intact until all offline hours have completed.
      let next = structuredClone(snapshot), result;
      try {
        result = await catchUpAsync(next, Date.now(), { onProgress: showProgress, signal: controller.signal });
      } catch (error) {
        if (!controller.signal.aborted) throw error;
        next = structuredClone(snapshot);
        next.paused = true;
        next.lastSeen = Math.max(next.lastSeen, Date.now());
      }
      state = next;
      if (replacing || result?.elapsed > 60000 && result.hours) offline = result || null;
      if (replacing) storageError = false;
      if (replacing) marketOwner = portfolioOwner = state.entities.holding.founded ? 'holding' : 'private';
      synchronizing = false;
      startupFailed = false;
      render(); save(); hideLoading();
      return true;
    } catch (error) {
      startupFailed = true;
      showStartupError(error);
      return false;
    } finally { synchronizing = false; resumePromise = null; }
  })();
  return resumePromise;
}
function chartData() {
  const points = [...state.history.map(p => p.wealth), wealth(state)];
  const min = Math.min(...points) * .997, max = Math.max(...points) * 1.003;
  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${i / Math.max(1, points.length - 1) * 320},${60 - (p - min) / Math.max(1, max - min) * 48}`).join(' ');
  const y = 60 - (points.at(-1) - min) / Math.max(1, max - min) * 48;
  return { path, y };
}
function chart() {
  const { path, y } = chartData();
  return `<svg class="wealth-chart" viewBox="0 0 320 72" role="img" aria-label="Verlauf des Gesamtvermögens seit Gründung"><defs><linearGradient id="chart-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="#d5efa0" stop-opacity=".2"/><stop offset="100%" stop-color="#d5efa0" stop-opacity="0"/></linearGradient></defs><path class="chart-area" d="${path} L320,72 L0,72 Z" fill="url(#chart-fill)"/><path d="M0 60H320" stroke="#ffffff14" stroke-dasharray="3 5"/><path class="chart-line" d="${path}" fill="none" stroke="#d5efa0" stroke-width="2"/><circle cx="320" cy="${y}" r="3" fill="#d5efa0"/></svg>`;
}
function macroStrip() {
  return `<button class="macro-strip" data-action="economy" aria-label="Konjunktur und Zinsen erklären"><span>Leitzins <b data-live="macro-rate">${pct(state.macro.rate)}</b></span><span>Inflation <b data-live="macro-inflation">${pct(state.macro.inflation)}</b></span><span>Wachstum <b data-live="macro-growth" class="${tone(state.macro.growth)}">${pct(state.macro.growth)}</b></span></button>`;
}
function section(title, extra = '') { return `<div class="section-heading"><h2>${title}</h2>${extra}</div>`; }
function offlineBanner() {
  if (!offline || offline.elapsed < 60000 || !offline.hours) return '';
  return `<button class="offline-banner" data-action="offline"><span class="status-dot"></span><span>Zurück im Geschäft<small>${num(offline.hours / 24)} Spieltage vergangen${offline.capped ? ' · Limit erreicht' : ''}</small></span><strong class="${tone(offline.delta)}">${signed(offline.delta)}</strong>${icon('chevron')}</button>`;
}
function overview() {
  const w = wealth(state), delta = w - state.history[0].wealth;
  const { target, progress } = goal(w);
  return `${offlineBanner()}<section class="hero"><div class="hero-top"><span>Dein Gesamtvermögen</span>${button(icon('info'), 'wealth-help', 'icon-button', 'aria-label="Vermögen verstehen"')}</div><div class="hero-value" data-live="wealth">${eur(w)}</div><div class="hero-change">${live('wealth-change', signed(delta))} <span>seit Gründung</span></div>${chart()}<div class="hero-bottom"><span>Nächstes Ziel <b data-live="goal-target">${compact(target)}</b></span><span data-live="goal-progress">${Math.round(progress)} %</span></div><div class="progress"><i style="width:${progress}%"></i></div></section>
    ${macroStrip()}${careerCard()}
    ${section('Dein Unternehmensnetz', '<span class="eyebrow">100 % in deiner Hand</span>')}
    <div class="entity-grid">${OWNERS.map(id => entityCard(id)).join('')}</div>
    <div class="quick-actions">${state.entities.holding.founded ? button(`${icon('arrow')} Kapital bewegen`, 'transfer', 'soft-button', 'data-from="private" data-to="holding"') : button(`${icon('plus')} Holding gründen`, 'nav', 'soft-button', 'data-view="holding"')}${button(`${icon('market')} Investieren`, 'go-market', 'soft-button')}</div>
    ${section('Puls der Holding', `<div>${button('Stresstest', 'stress', 'text-button')}${button('Journal', 'journal', 'text-button')}</div>`)}
    <div class="panel log-preview">${state.log.slice(0, 3).map(logRow).join('')}</div>
    <p class="footnote">Dein Geld arbeitet weiter. Auch wenn du gehst.</p>`;
}
function entityCard(id) {
  const e = state.entities[id], value = equity(state, id);
  const tag = id === 'private' ? 'Job + Kapitalerträge' : !e.founded ? 'Noch nicht gegründet' : e.closed ? 'Abgewickelt · neu starten' : id === 'holding' ? 'Muttergesellschaft' : id === 'bank' ? `${num(state.bank.clients)} Konten` : `${num(insuranceStats(state).clients)} Verträge`;
  return `<button class="entity-card ${e.closed ? 'closed' : ''}" data-action="${id === 'private' ? 'private' : 'nav'}" data-view="${id}"><span class="entity-top">${icon(id)}${icon('chevron')}</span><span class="label">${NAMES[id]}</span><strong data-live="card-${id}">${compact(value)}</strong><small data-live="tag-${id}">${tag}</small></button>`;
}
function entityHead(id, label) {
  const e = state.entities[id];
  return `<div class="page-title"><div><span class="eyebrow">${label}</span><h1>${NAMES[id]}</h1></div><span class="entity-badge">${icon(id)}</span></div><section class="balance-panel"><span class="label">${id === 'private' ? 'Nettovermögen' : 'Eigenkapital'}</span><div class="balance-value" data-live="entity-equity">${eur(equity(state, id))}</div><div class="balance-sub"><span>Kasse <b data-live="entity-cash">${eur(e.cash)}</b></span><span>${live('entity-profit', signed(runningProfit(state, id)))}<small> laufender Monat¹</small></span></div></section>`;
}
function holding() {
  if (!state.entities.holding.founded) return foundationView('holding');
  const subsidiaries = Math.max(0, equity(state, 'bank')) + Math.max(0, equity(state, 'insurance'));
  return `${entityHead('holding', 'Deine Schaltzentrale')}
    <div class="metrics two">${metric('Beteiligungen', compact(subsidiaries), 'Bank + Versicherung', '', 'holding-subsidiaries')}${metric('Frei verfügbar', compact(available(state, 'holding')), 'für Kapital & Anlagen', '', 'holding-free')}</div>
    <div class="quick-actions">${button('Führungsteam', 'team', 'soft-button')}${button('Finanzierung', 'funding', 'soft-button')}${button('Dein Leben', 'private', 'soft-button')}</div>
    ${button('Regelmäßige Ausschüttungen', 'distributions', 'soft-button full', 'data-owner="holding"')}
    ${section('Kapitalallokation')}
    <div class="panel">${OWNERS.filter(x => x !== 'holding').map(id => `<button class="capital-row" data-action="${state.entities[id].founded && !state.entities[id].closed ? 'transfer' : 'nav'}" data-view="${id}" data-from="holding" data-to="${id}"><span class="mini-icon">${icon(id)}</span><span>${id === 'private' ? 'An dich ausschütten' : `${NAMES[id]} ${state.entities[id].founded && !state.entities[id].closed ? 'kapitalisieren' : 'gründen'}`}<small>${id === 'private' ? '25 % Ausschüttungssteuer' : state.entities[id].founded && !state.entities[id].closed ? 'Eigenkapital zuführen' : `Ab ${id === 'bank' ? '20.000' : '10.000'} € Eigenkapital`}</small></span>${icon('arrow')}</button>`).join('')}</div>
    <div class="quick-actions">${button('Privatkapital einzahlen', 'transfer', 'soft-button', 'data-from="private" data-to="holding"')}${button(`${icon('plus')} Anlage kaufen`, 'go-market', 'soft-button', 'data-owner="holding"')}</div>
    ${portfolio('holding')}${reportBlock('holding')}
    <p class="footnote">Beteiligungen werden im Gesamtvermögen einmal gezählt.</p>`;
}
function bank() {
  if (!state.entities.bank.founded || state.entities.bank.closed) return foundationView('bank');
  const b = bankStats(state), p = state.bank.policy;
  const warn = !state.entities.bank.closed && (b.capitalRatio < .14 || b.liquidity < 1);
  return `${entityHead('bank', 'Einlagen → Kredite → Zinsmarge')}${macroStrip()}
    <div class="warning" data-company-warning ${warn ? '' : 'hidden'}>Kapital oder Liquidität knapp. Ausschüttung gesperrt.</div>
    <div class="metrics two">${metric('Kapitalquote', pct(b.capitalRatio), 'Ziel ≥ 14 %', b.capitalRatio < .14 ? 'negative' : '', 'bank-capital')}${metric('Liquidität', pct(b.liquidity, 0), 'Ziel ≥ 100 %', b.liquidity < 1 ? 'negative' : '', 'bank-liquidity')}</div>
    <button class="strategy-card" data-action="board"><span class="eyebrow">Dein Kreditausschuss</span><strong>${live('board-pending', `${state.board.applications.length} Anträge · ${state.bank.loans.filter(l => l.distressed).length} Krisenfälle`)}</strong><span>Kundenakten prüfen, Konditionen wählen und Beziehungen aufbauen ${icon('chevron')}</span></button>
    ${operationsCard('bank')}
    <div class="quick-actions">${button('Eigenes Kreditprodukt', 'product', 'soft-button')}${button('Bankpersonal', 'workforce', 'soft-button', 'data-owner="bank"')}</div>
    ${section('Steuerung', button(icon('info'), 'bank-help', 'icon-button', 'aria-label="Bankmodell erklären"'))}
    <div class="panel controls">${range('bank', 'depositRate', 'Zins neuer Konten', p.depositRate, 0, .08, .0001, pct(p.depositRate, 2), 'Höher = mehr Einlagen, höhere Zinskosten')}${range('bank', 'spread', 'Kreditaufschlag', p.spread, .015, .1, .0001, pct(p.spread, 2), 'Höher = mehr Marge, weniger Nachfrage')}
    <div class="control"><div class="control-label"><label>Kreditrisiko</label></div>${segmented('risk', ['Defensiv', 'Balance', 'Offensiv'], p.risk, 'bank')}<small>Neugeschäft · Risiko, Nachfrage und Kapitalbedarf</small></div>
    ${range('bank', 'marketing', 'Kampagnenbudget · Entwurf', p.marketing, 0, Math.min(30000, Math.max(500, Math.ceil(state.bank.clients * 20 / 50) * 50, p.marketing)), 1, eur(p.marketing), growthHint(b, 'Konten'))}</div>
    ${section('Bilanz', button('Details', 'bank-help', 'text-button'))}<div class="panel">${row('Kundeneinlagen', compact(state.bank.deposits), '', 'bank-deposits')}${row('Kreditbestand', compact(b.loans), '', 'bank-loans')}${row('Zinsmarge', pct(b.margin), '', 'bank-margin')}${row('Notfallkredit', eur(state.entities.bank.debt), '', 'bank-debt')}${row('Ausschüttbar', compact(available(state, 'bank')), '', 'bank-free')}</div>
    <div class="quick-actions">${button('An Holding ausschütten', 'transfer', 'soft-button', 'data-from="bank" data-to="holding"')}${button('Anlagen', 'go-market', 'soft-button', 'data-owner="bank"')}</div>${portfolio('bank')}${reportBlock('bank')}`;
}
function insurance() {
  if (!state.entities.insurance.founded || state.entities.insurance.closed) return foundationView('insurance');
  const i = insuranceStats(state), p = state.insurance.policy;
  return `${entityHead('insurance', 'Risiko zeichnen. Reserven halten.')}
    <div class="warning" data-company-warning ${i.growth.blocked ? '' : 'hidden'}>Neugeschäft gestoppt. Mehr Eigenkapital erforderlich.</div>
    <div class="metrics two">${metric('Solvenz', pct(i.solvency, 0), 'Ziel ≥ 150 %', i.solvency < 1.5 ? 'negative' : '', 'insurance-solvency')}${metric('Combined Ratio', i.premium > 0 ? pct(i.combined) : '—', 'Erwartung · unter 100 % profitabel', i.combined > 1 ? 'negative' : '', 'insurance-combined')}</div>
    ${operationsCard('insurance')}
    ${section('Underwriting', button(icon('info'), 'insurance-help', 'icon-button', 'aria-label="Versicherungsmodell erklären"'))}
    <div class="panel controls">${range('insurance', 'price', 'Prämie neuer Angebote', p.price, .8, 1.6, .01, pct(p.price, 0), 'Höher = mehr Ertrag, weniger Wachstum')}${range('insurance', 'reinsurance', 'Rückversicherung · Entwurf', p.reinsurance, 0, .9, .01, pct(p.reinsurance, 0), 'Wirkt erst nach Abschluss eines Rückversicherungsvertrags')}
    <div class="control"><div class="control-label"><label>Neugeschäft</label></div>${segmented('mix', ['Privatkunden', 'Gemischt', 'Gewerbe'], p.mix, 'insurance')}<small>Gewerbe: größere Prämien und größere Einzelschäden</small></div>
    ${range('insurance', 'marketing', 'Kampagnenbudget · Entwurf', p.marketing, 0, Math.min(30000, Math.max(500, Math.ceil(i.premium / 12 * .4 / 50) * 50, p.marketing)), 1, eur(p.marketing), growthHint(i, 'Verträge'))}</div>
    ${section('Risikobuch')}<div class="panel">${LINES.map((l, idx) => row(`${l.name} · ${num(state.insurance.clients[idx])} Verträge`, `${eur(l.premium * p.price)} / J.`, '', `insurance-line-${idx}`)).join('')}${row('Jahresprämien', compact(i.premium), '', 'insurance-premium')}${row('Schadenreserven', compact(state.insurance.reserves), '', 'insurance-reserves')}${row('Kapitalbedarf · SCR', compact(i.scr), '', 'insurance-scr')}</div>
    <div class="quick-actions">${button('An Holding ausschütten', 'transfer', 'soft-button', 'data-from="insurance" data-to="holding"')}${button('Anlagen', 'go-market', 'soft-button', 'data-owner="insurance"')}</div>${portfolio('insurance')}${reportBlock('insurance')}`;
}
function foundationView(id) {
  const holding = id === 'holding', cost = holding ? 500 : id === 'bank' ? 20000 : 10000;
  const ready = holding ? state.entities.private.cash >= cost : state.entities.holding.founded && state.entities.holding.cash >= cost;
  return `<div class="page-title"><div><span class="eyebrow">${state.entities[id].closed ? 'Ein neuer Anlauf' : 'Von Anfang an'}</span><h1>${NAMES[id]}</h1></div><span class="entity-badge">${icon(id)}</span></div><section class="foundation-card"><span class="foundation-icon">${icon(id)}</span><h2>${holding ? 'Dein erster Baustein.' : id === 'bank' ? 'Aus klein wird Bank.' : 'Risiko wird Geschäft.'}</h2><p>${holding ? 'Gründe deine Holding. Sie hält später deine Unternehmen und bündelt dein Kapital.' : id === 'bank' ? 'Starte mit 20.000 € Eigenkapital und ohne Kunden. Du gewinnst Kunden, schließt Verträge ab und baust dein Team auf.' : 'Starte ohne Kunden. Gewinne erste Interessenten, schließe Verträge ab und entscheide über Rückversicherung. Später übernimmt dein Team einzelne Arbeitsbereiche.'}</p><div class="panel">${row(holding ? 'Gründungskosten' : 'Benötigtes Eigenkapital', eur(cost))}${row(holding ? 'Dein Privatkapital' : 'Kasse der Holding', eur(state.entities[holding ? 'private' : 'holding'].cash), '', 'foundation-funds')}</div>${button(holding ? 'Für 500 € gründen' : `Mit ${eur(cost)} gründen`, 'found', 'primary-button', `data-id="${id}" ${ready ? '' : 'disabled'}`)}${!holding && state.entities.holding.founded ? button('Privatkapital in Holding einzahlen', 'transfer', 'soft-button full', 'data-from="private" data-to="holding"') : !holding ? button('Zuerst Holding gründen', 'nav', 'soft-button full', 'data-view="holding"') : ''}<p class="footnote">${holding ? `Einkommen aus deinem Job: ${eur(state.jobIncome)}/Monat vor Spielsteuer. Unter Dein Leben → Beruf & Gehalt kannst du deine Karriere entwickeln.` : 'Das Startkapital wird übertragen, nicht ausgegeben. Vereinfachte Gründungsgrenzen für das Spiel.'}</p></section>`;
}
function range(owner, key, label, value, min, max, step, formatted, hint) {
  return `<div class="control"><div class="control-label"><label for="${owner}-${key}">${label}</label><output for="${owner}-${key}">${formatted}</output></div><input id="${owner}-${key}" type="range" min="${min}" max="${max}" step="${step}" value="${value}" data-policy="${key}" data-owner="${owner}" ${state.entities[owner].closed ? 'disabled' : ''}><small ${key === 'marketing' ? `data-live="${owner}-growth"` : ''}>${hint}</small></div>`;
}
function segmented(key, labels, selected, owner) {
  return `<div class="segmented">${labels.map((l, idx) => `<button class="${idx === selected ? 'selected' : ''}" data-action="policy" data-owner="${owner}" data-key="${key}" data-value="${idx}" aria-pressed="${idx === selected}" ${state.entities[owner].closed ? 'disabled' : ''}>${l}</button>`).join('')}</div>`;
}
function ownerSelect(value, key) { return `<select data-select="${key}" aria-label="Inhaber">${OWNERS.map(id => `<option value="${id}" ${id === value ? 'selected' : ''}>${NAMES[id]}</option>`).join('')}</select>`; }
function market() {
  const offers = quotes(state).filter(q => q.type === marketType);
  return `<div class="page-title"><div><span class="eyebrow">Kapital sucht Rendite</span><h1>Investieren</h1></div><span class="entity-badge">${icon('market')}</span></div>
    ${macroStrip()}<div class="market-owner"><span>Kaufen für ${ownerSelect(marketOwner, 'marketOwner')}</span><span class="available"><small>Frei verfügbar</small><b data-live="market-free">${compact(available(state, marketOwner))}</b></span></div>
    <div class="segmented type-tabs">${[['bond', 'Anleihen'], ['property', 'Immobilien'], ['project', 'Projekte']].map(([id, label]) => button(label, 'market-type', id === marketType ? 'selected' : '', `data-type="${id}" aria-pressed="${id === marketType}"`)).join('')}</div>
    <div class="offer-list">${offers.map(q => `<button class="offer-card" data-action="offer" data-id="${q.id}"><span class="offer-main"><span class="asset-symbol">${icon(q.type)}</span><span><strong>${q.name}</strong><small>${q.sector}</small></span><span class="offer-return"><b>${pct(q.type === 'bond' ? q.yield : q.type === 'property' ? (q.rent * (1 - q.vacancy) - q.price * q.maintenance) / q.price : q.yield)}</b><small>${q.type === 'bond' ? 'Effektiv p. a.' : q.type === 'property' ? 'Netto vor Steuer' : 'ab Betrieb p. a.'}</small></span></span><span class="offer-bottom">${q.type === 'bond' ? `<span class="rating">${q.ratings[0]} <span>V</span> · ${q.ratings[1]} <span>M</span> · ${q.ratings[2]} <span>N</span></span><span>${q.term / 12} Jahre ${icon('chevron')}</span>` : `<span>${eur(q.price)}${q.type === 'project' ? ` · ${q.build} Mon. Bau` : ''}</span><span>Details ${icon('chevron')}</span>`}</span></button>`).join('')}</div>
    ${button(`Renditen vergleichen ${icon('arrow')}`, 'compare', 'soft-button full')}<p class="footnote">${marketType === 'bond' ? 'V · Veritas, M · Meridian, N · Nord. Fiktive Ratingagenturen.' : marketType === 'property' ? 'Mieten schwanken mit Leerstand und Konjunktur.' : 'Bauzeit, Kostenüberschreitungen und Restwert beachten.'}</p>
    ${section('Dein Portfolio', ownerSelect(portfolioOwner, 'portfolioOwner'))}${portfolio(portfolioOwner, true)}`;
}
function portfolio(id, bare = false) {
  const assets = state.entities[id].assets;
  return `<div class="portfolio" data-owner="${id}" data-bare="${bare}" data-positions="${assets.map(a => a.id).join(',')}">${bare ? '' : section('Anlagen', `<span class="eyebrow">${assets.length} Positionen</span>`)}<div class="panel">${assets.length ? assets.map(a => `<button class="asset-row" data-action="position" data-owner="${id}" data-id="${a.id}"><span class="mini-icon">${icon(a.type)}</span><span>${esc(a.name)}<small data-live="asset-${a.id}-meta">${assetMeta(a)}</small></span><span><b data-live="asset-${a.id}-value">${compact(assetValue(state, a))}</b><small data-live="asset-${a.id}-change" class="${tone(assetValue(state, a) - a.cost)}">${signed(assetValue(state, a) - a.cost)}</small></span>${icon('chevron')}</button>`).join('') : `<div class="empty">${icon('market')}<span>Noch kein Kapital investiert.</span>${button('Markt öffnen', 'go-market', 'text-button', `data-owner="${id}"`)}</div>`}</div></div>`;
}
function assetMeta(a) { return a.type === 'bond' ? `${pct(a.coupon)} Kupon · ${Math.ceil(a.remaining / 720)} Mon.` : a.type === 'property' ? a.offerId === 'home' ? 'Dein Zuhause · 250 €/Monat' : 'Mieteinnahmen' : sProjectStatus(a); }
function sProjectStatus(a) { return state.hour - a.bought < a.build * 720 ? `Bau · noch ${Math.ceil(a.build - (state.hour - a.bought) / 720)} Monate` : 'In Betrieb'; }
function reportBlock(id) {
  const r = state.lastReport?.rows[id];
  return `<div class="report-section" data-owner="${id}" data-month="${state.lastReport?.month || 0}">${section('Monatsabschluss', button('Bilanz öffnen', 'report', 'text-button', `data-owner="${id}"`))}<div class="panel">${r ? row(`Monat ${state.lastReport.month} · nach Steuer`, signed(r.profit), tone(r.profit)) : '<div class="empty small">Der erste Abschluss folgt nach einem Spielmonat.</div>'}</div><p class="footnote">¹ Laufendes Ergebnis vor Monatssteuer. Einlagen sind kein Ertrag.</p></div>`;
}
function logRow(l) { return `<div class="log-row"><span class="log-dot ${l.kind}"></span><span>${esc(l.text)}<small>${dateLabel(l.hour)}</small></span></div>`; }
function render() {
  const scroll = $('#main')?.scrollTop || 0;
  const content = { overview, holding, bank, insurance, market }[view]();
  const monthProgress = (state.hour % 720 + state.remainder / HOUR_MS) / 720 * 100;
  $('#app').innerHTML = `<div class="shell"><header><button class="brand" data-action="nav" data-view="overview" aria-label="Zur Übersicht"><span class="brand-mark">K</span><span>KAPITAL<small>DEINE HOLDING.</small></span></button><div class="header-right"><span class="date">${dateLabel()}</span>${button(icon('settings'), 'settings', 'icon-button', 'aria-label="Einstellungen"')}</div></header>
    <main id="main">${storageError ? `<button class="warning" data-action="recovery">Speicherproblem · Backup & Wiederherstellung öffnen</button>` : ''}${content}</main>
    <div class="bottom-dock"><div class="clock-bar"><button class="clock-main" data-action="time"><span class="status-dot ${state.paused ? 'paused' : ''}"></span><span>${state.paused ? 'PAUSIERT' : 'LIVE'}${state.speed > 1 ? ` · ${state.speed}×` : ''}</span><span class="clock-hint">${state.paused ? 'Auch offline angehalten' : `1 Monat ≈ ${60 / state.speed} Min.`}</span></button>${button(icon(state.paused ? 'play' : 'pause'), 'pause', 'icon-button', `aria-label="${state.paused ? 'Fortsetzen' : 'Pausieren'}"`)}</div><div class="time-track"><i style="width:${monthProgress}%"></i></div><nav aria-label="Hauptnavigation">${[['overview', 'Vermögen'], ['holding', 'Holding'], ['bank', 'Bank'], ['insurance', 'Versicherung'], ['market', 'Markt']].map(([id, name]) => `<button class="nav-item ${view === id ? 'active' : ''}" data-action="nav" data-view="${id}" ${view === id ? 'aria-current="page"' : ''}>${icon(id)}<span>${name}</span></button>`).join('')}</nav></div></div>`;
  $('#main').scrollTop = scroll;
  liveText = bindLiveText($('#main'));
  renderedCompany = companyState();
  journalKey = `${state.log[0]?.hour}|${state.log[0]?.text}`;
}
function companyState() { return ['holding', 'bank', 'insurance'].includes(view) ? `${state.entities[view].founded}:${state.entities[view].closed}` : ''; }
function refreshLiveView({ interacting = false } = {}) {
  if ($('#sheet').open || !liveText) return;
  // Structural transitions are rare (e.g. a closure); never rebuild during a gesture.
  if (companyState() !== renderedCompany && !interacting) { render(); return; }
  const write = liveText.text;
  const date = $('.date'); if (date && date.textContent !== dateLabel()) date.textContent = dateLabel();
  const track = $('.time-track i'); if (track) track.style.width = `${(state.hour % 720 + state.remainder / HOUR_MS) / 720 * 100}%`;
  write('macro-rate', pct(state.macro.rate)); write('macro-inflation', pct(state.macro.inflation)); write('macro-growth', pct(state.macro.growth), tone(state.macro.growth));
  if (view === 'overview') {
    const w = wealth(state), target = goal(w);
    write('wealth', eur(w)); write('wealth-change', signed(w - state.history[0].wealth));
    write('goal-target', compact(target.target)); write('goal-progress', `${Math.round(target.progress)} %`);
    const life = careerStats(state);
    write('life-progress', `${Math.round(life.progress * 100)} %`);
    write('life-target', LIFE_GOALS[state.career.goal]);
    write('life-summary', `${numbers[1].format(life.runway)} Monate Reserve · ${eur(life.independentIncome)} eigenes Einkommen/Mon.`);
    const progress = $('.hero .progress i'); if (progress) progress.style.width = `${target.progress}%`;
    for (const id of OWNERS) {
      const e = state.entities[id];
      write(`card-${id}`, compact(equity(state, id)));
      if (id === 'bank' || id === 'insurance') write(`tag-${id}`, !e.founded ? 'Noch nicht gegründet' : e.closed ? 'Abgewickelt · neu starten' : id === 'bank' ? `${num(state.bank.clients)} Konten` : `${num(insuranceStats(state).clients)} Verträge`);
      $(`.entity-card[data-view="${id}"]`)?.classList.toggle('closed', e.closed);
    }
    if (!interacting) {
      const { path, y } = chartData();
      $('.chart-area')?.setAttribute('d', `${path} L320,72 L0,72 Z`);
      $('.chart-line')?.setAttribute('d', path); $('.wealth-chart circle')?.setAttribute('cy', y);
      const latest = `${state.log[0]?.hour}|${state.log[0]?.text}`;
      if (latest !== journalKey) { $('.log-preview').innerHTML = state.log.slice(0, 3).map(logRow).join(''); journalKey = latest; }
    }
  }
  if (['holding', 'bank', 'insurance'].includes(view)) {
    if (view !== 'holding') {
      const company = state.operations.companies[view];
      write(`work-${view}-pending`, `${company.tasks.length} offene Vorgänge · ${company.staff.length} Mitarbeiter`);
    }
    write('entity-equity', eur(equity(state, view))); write('entity-cash', eur(state.entities[view].cash));
    write('entity-profit', signed(runningProfit(state, view)), tone(runningProfit(state, view)));
    const funds = state.entities[view === 'holding' ? 'private' : 'holding'].cash;
    write('foundation-funds', eur(funds));
    const found = $('#main [data-action="found"]');
    if (found) found.disabled = funds < (view === 'holding' ? 500 : view === 'bank' ? 20000 : 10000) || (view !== 'holding' && !state.entities.holding.founded);
  }
  if (view === 'holding') {
    write('holding-subsidiaries', compact(Math.max(0, equity(state, 'bank')) + Math.max(0, equity(state, 'insurance'))));
    write('holding-free', compact(available(state, 'holding')));
  }
  if (view === 'bank') {
    const b = bankStats(state);
    write('bank-capital', pct(b.capitalRatio), b.capitalRatio < .14 ? 'negative' : '');
    write('bank-liquidity', pct(b.liquidity, 0), b.liquidity < 1 ? 'negative' : '');
    write('bank-deposits', compact(state.bank.deposits)); write('bank-loans', compact(b.loans));
    write('bank-margin', pct(b.margin)); write('bank-debt', eur(state.entities.bank.debt)); write('bank-free', compact(b.free));
    write('bank-growth', growthHint(b, 'Konten'));
    write('board-pending', `${state.board.applications.length} Anträge · ${state.bank.loans.filter(l => l.distressed).length} Krisenfälle`);
    if (!interacting && $('[data-company-warning]')) $('[data-company-warning]').hidden = !(b.capitalRatio < .14 || b.liquidity < 1);
  }
  if (view === 'insurance') {
    const i = insuranceStats(state);
    write('insurance-solvency', pct(i.solvency, 0), i.solvency < 1.5 ? 'negative' : '');
    write('insurance-combined', i.premium > 0 ? pct(i.combined) : '—', i.combined > 1 ? 'negative' : '');
    write('insurance-premium', compact(i.premium)); write('insurance-reserves', compact(state.insurance.reserves));
    write('insurance-scr', compact(i.scr)); write('insurance-growth', growthHint(i, 'Verträge'));
    LINES.forEach((line, idx) => {
      write(`insurance-line-${idx}-label`, `${line.name} · ${num(state.insurance.clients[idx])} Verträge`);
      write(`insurance-line-${idx}`, `${eur(line.premium * state.insurance.policy.price)} / J.`);
    });
    if (!interacting && $('[data-company-warning]')) $('[data-company-warning]').hidden = !i.growth.blocked;
  }
  if (view === 'market') {
    write('market-free', compact(available(state, marketOwner)));
    for (const q of quotes(state)) {
      const card = $(`.offer-card[data-id="${q.id}"]`); if (!card) continue;
      const value = pct(q.type === 'bond' ? q.yield : q.type === 'property' ? (q.rent * (1 - q.vacancy) - q.price * q.maintenance) / q.price : q.yield);
      if (card.querySelector('.offer-return b').textContent !== value) card.querySelector('.offer-return b').textContent = value;
      const bottom = card.querySelector('.offer-bottom>span');
      const label = q.type === 'bond' ? `${q.ratings[0]} V · ${q.ratings[1]} M · ${q.ratings[2]} N` : `${eur(q.price)}${q.type === 'project' ? ` · ${q.build} Mon. Bau` : ''}`;
      if (bottom.textContent !== label) bottom.textContent = label;
    }
  }
  if (!interacting) refreshLiveSections();
}
function refreshLiveSections() {
  let rebound = false;
  for (const panel of document.querySelectorAll('#main .portfolio')) {
    const assets = state.entities[panel.dataset.owner].assets;
    if (panel.dataset.positions !== assets.map(a => a.id).join(',')) {
      panel.outerHTML = portfolio(panel.dataset.owner, panel.dataset.bare === 'true'); rebound = true;
    } else for (const a of assets) {
      const value = assetValue(state, a);
      liveText.text(`asset-${a.id}-value`, compact(value)); liveText.text(`asset-${a.id}-change`, signed(value - a.cost), tone(value - a.cost)); liveText.text(`asset-${a.id}-meta`, assetMeta(a));
    }
  }
  const report = $('#main .report-section');
  if (report && +report.dataset.month !== (state.lastReport?.month || 0)) { report.outerHTML = reportBlock(report.dataset.owner); rebound = true; }
  if (rebound) liveText = bindLiveText($('#main'));
}
const sheetScrollPositions = new Map();
function openSheet(title, body, cls = '', screenKey = title) {
  const sheet = $('#sheet');
  if (sheet.open) sheetScrollPositions.set(sheet.dataset.screenKey, sheet.scrollTop);
  else sheetScrollPositions.clear();
  const scroll = sheetScrollPositions.get(screenKey) ?? 0;
  sheet.dataset.screenKey = screenKey;
  sheet.dataset.workScreen = '';
  sheet.className = cls;
  sheet.innerHTML = `<div class="sheet-handle"></div><div class="sheet-heading"><h2 id="sheet-title">${title}</h2>${button(icon('close'), 'close', 'icon-button', 'aria-label="Schließen"')}</div><div class="sheet-body">${body}</div>`;
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = scroll;
  // Some screens fill their lists and previews after opening the sheet.
  queueMicrotask(() => {
    if (sheet.open && sheet.dataset.screenKey === screenKey) sheet.scrollTop = scroll;
  });
}
function transferSheet(from = 'holding', to = 'bank') {
  const paths = { private: ['holding'], holding: ['bank', 'insurance', 'private'], bank: ['holding'], insurance: ['holding'] };
  if (!paths[from].includes(to)) to = paths[from][0];
  const tax = to === 'private' ? .25 : ['bank', 'insurance'].includes(from) ? .02 : 0;
  openSheet('Kapital bewegen', `<form id="transfer-form"><div class="transfer-path"><label>Von<select id="transfer-from">${OWNERS.map(id => `<option value="${id}" ${id === from ? 'selected' : ''}>${NAMES[id]}</option>`).join('')}</select></label>${icon('arrow')}<label>Nach<select id="transfer-to">${paths[from].map(id => `<option value="${id}" ${id === to ? 'selected' : ''}>${NAMES[id]}</option>`).join('')}</select></label></div><p class="sheet-note">Frei verfügbar: <b>${eur(available(state, from))}</b></p><label class="amount-label" for="transfer-amount">Bruttobetrag</label><div class="amount-field"><input id="transfer-amount" inputmode="decimal" type="number" min="1" max="${Math.floor(available(state, from))}" step="1" value="${Math.min(100000, Math.floor(available(state, from)))}" required><span>€</span></div><div class="amount-presets">${[25000, 100000, Math.floor(available(state, from))].map((v, i) => button(i === 2 ? 'Max.' : compact(v), 'amount', 'chip', `data-value="${v}"`)).join('')}</div><div class="panel">${row('Steuer', pct(tax, 0))}${row('Nettozufluss', `<span id="net-transfer">${eur(Math.min(100000, Math.floor(available(state, from))) * (1 - tax))}</span>`)}</div><p class="sheet-note">${from === 'bank' ? '14 % Kapitalquote und 15 % Einlagen als Kasse bleiben als Puffer.' : from === 'insurance' ? '150 % Solvenz und ein Reservepuffer bleiben gebunden.' : to === 'private' ? 'Ausschüttung an dich. Steuern verlassen die Gruppe.' : 'Eine Kapitalzufuhr verschiebt Vermögen innerhalb deiner Gruppe.'}</p><p class="form-error" role="alert"></p><button class="primary-button" type="submit">${tax ? 'Ausschütten' : 'Kapital übertragen'} ${icon('arrow')}</button></form>`);
}
function offerSheet(id) {
  const q = quotes(state).find(x => x.id === id); if (!q) return;
  const fee = q.type === 'bond' ? .002 : q.type === 'property' ? .025 : .01;
  const unit = q.type === 'bond' ? 100000 : q.price;
  let details = '';
  if (q.type === 'bond') details = `${row('Ratings · V / M / N', q.ratings.join(' / '))}${row('Effektivzins p. a.', pct(q.yield))}${row('Kupon p. a.', pct(q.coupon))}${row('Kurs / 100 € Nennwert', num(q.price * 100) + ' €')}${row('Laufzeit', `${q.term} Monate`)}${row('Ausfallwahrsch. p. a.', pct(q.pd, 2))}<p class="sheet-note">Kupons fließen laufend. Bei Fälligkeit wird der Nennwert ausgezahlt; bei Ausfall nur 40 %. Marktwerte fallen, wenn Zinsen oder Risikoaufschläge steigen. Ratings sind Einschätzungen, keine Garantie.</p>`;
  else if (q.type === 'property') details = `${row('Kaufpreis', eur(q.price))}${row('Jahreskaltmiete', eur(q.rent))}${row('Basisleerstand', pct(q.vacancy))}${row('Instandhaltung p. a.', eur(q.price * q.maintenance))}<p class="sheet-note">Leerstand reagiert auf die Konjunktur. Mieten und laufende Kosten fließen kontinuierlich. Marktwerte schwanken. Kaufkosten 2,5 %, Verkaufskosten 4 %.</p>`;
  else details = `${row('Investition', eur(q.price))}${row('Ertrag p. a. ab Betrieb', pct(q.yield))}${row('Bauzeit', `${q.build} Monate`)}${row('Gesamtlaufzeit', `${q.term} Monate`)}${row('Restwert am Ende', '20 %')}<p class="sheet-note">Während des Baus kein Ertrag. Bauverzug kann 6 Monate und 12 % Mehrkosten verursachen. Die Auszahlung enthält keine Tilgung. Am Ende werden 20 % Restwert ausgezahlt. Verkauf kostet 8 %.</p>`;
  openSheet(q.name, `<div class="sheet-kicker">${q.sector} · für ${NAMES[marketOwner]}</div><div class="panel">${row('Modellrendite vor Steuer', pct(expectedReturn(state, q)))}${details}</div><form id="buy-form" data-id="${q.id}">${q.type === 'bond' ? `<label class="amount-label" for="buy-amount">Nennwert · in 10.000-€-Schritten</label><div class="amount-field"><input id="buy-amount" type="number" inputmode="numeric" min="10000" step="10000" max="1000000000" value="100000" required><span>€</span></div>` : `<input id="buy-amount" type="hidden" value="${q.price}">`}<div class="order-total">${row('Kaufkosten', pct(fee, 1))}${row('Gesamt', `<span id="buy-total">${eur((q.type === 'bond' ? unit * q.price : unit) * (1 + fee))}</span>`)}${row('Frei verfügbar', eur(available(state, marketOwner)))}</div><p class="form-error" role="alert"></p><button type="submit" class="primary-button">Für ${NAMES[marketOwner]} kaufen ${icon('plus')}</button></form>`);
}
function comparisonSheet() {
  const sorted = quotes(state).map(q => ({ ...q, expected: expectedReturn(state, q) })).sort((a, b) => b.expected - a.expected);
  openSheet('Rendite & Risiko', `<p class="sheet-note">Modellrendite p. a. vor Steuer: annualisierter interner Zinsfuß aller erwarteten Zahlungsströme, inklusive Kauf- und Verkaufskosten.</p><div class="panel">${sorted.map(q => `<button class="asset-row" data-action="offer" data-id="${q.id}"><span class="mini-icon">${icon(q.type)}</span><span>${q.name}<small>${q.type === 'bond' ? `${q.ratings[0]} · Ausfallrisiko ${pct(q.pd, 2)}` : q.type === 'property' ? '5 Jahre · Wert konstant angenommen' : `${q.build} Monate Bau · 20 % Restwert`}</small></span><b class="${tone(q.expected)}">${pct(q.expected)}</b>${icon('chevron')}</button>`).join('')}</div><p class="sheet-note">Anleihen: erwartete Ausfälle und 40 % Recovery. Immobilien: heutige Miete, Leerstand, Kosten und unveränderter Verkaufspreis nach 5 Jahren. Projekte: heutige Konjunktur, planmäßige Fertigstellung und Endrestwert. Bauverzüge, zukünftige Marktänderungen und seltene Großschäden sind nicht eingerechnet. Höhere Rendite ist mit höherem Risiko verbunden.</p>`);
}
function stressSheet() {
  const result = stressTest(state);
  openSheet('Wenn es eng wird', `<p class="sheet-note">Ein gemeinsamer Schock: Zinsen +2 Prozentpunkte, Immobilien −12 %, Wachstum −2,5 %, 4,5 % der Kredite fallen aus (45 % Recovery), Großschaden von 40 % einer Jahresprämie vor Rückversicherung.</p><div class="offline-summary"><span class="eyebrow">Vermögensänderung im Szenario</span><strong class="${tone(result.delta)}">${signed(result.delta)}</strong></div><div class="panel">${OWNERS.map(id => row(`${NAMES[id]} · Eigenkapital danach`, compact(result.capital[id]), result.capital[id] < 0 ? 'negative' : ''))}${row('Bank · Kapitalquote danach', pct(result.bank.capitalRatio), result.bank.capitalRatio < .14 ? 'negative' : '')}${row('Versicherung · Solvenz danach', pct(result.insurance.solvency, 0), result.insurance.solvency < 1.5 ? 'negative' : '')}</div><p class="sheet-note">Nur eine Momentaufnahme. Dein Spielstand wird nicht verändert. Kreditzinsen bleiben gebunden; Schadenreserven steigen sofort, Auszahlungen folgen später. Künftige Erträge, Refinanzierungen und Steuern sind nicht Teil dieses Tests.</p>`);
}
function positionSheet(owner, id) {
  const a = state.entities[owner].assets.find(x => x.id === +id); if (!a) return;
  const value = assetValue(state, a), fee = a.type === 'bond' ? .002 : a.type === 'property' ? .04 : .08;
  openSheet(esc(a.name), `<div class="sheet-kicker">Im Eigentum: ${NAMES[owner]}</div><div class="panel">${row('Investiert', eur(a.cost))}${row('Aktueller Marktwert', eur(value))}${row('Wertänderung', signed(value - a.cost), tone(value - a.cost))}${row('Verkaufskosten', pct(fee, 1))}${row('Verkaufserlös vor Steuer', eur(value * (1 - fee)))}</div><p class="sheet-note">Realisierte Gewinne werden zum Monatsabschluss besteuert. Laufende Ausschüttungen sind in der Wertänderung nicht enthalten.</p><p class="form-error" role="alert"></p>${button('Position verkaufen', 'sell', 'primary-button', `data-owner="${owner}" data-id="${id}"`)}`);
}
function reportCashFlows(r, balance, previous) {
  const flow = r.cashFlow;
  if (!flow) return '<p class="warning">Für diesen älteren Abschluss wurden Geldflüsse noch nicht einzeln gespeichert. Ab der Übernahme werden neue Bewegungen erfasst.</p>';
  const movement = cashFlowTotal(flow), opening = flow.openingCash ?? balance.cash;
  const distributed = -(flow.entries.distributionToHolding || 0) - (flow.entries.distributionToPrivate || 0) - (flow.entries.distributionTax || 0);
  const groups = [
    ['Laufendes Geschäft', ['operatingIncome', 'investmentIncome', 'jobIncome', 'salaryIncome', 'salaryPaid', 'interest', 'costs', 'tax', 'claimsPaid']],
    ['Anlagen & Kundengelder', ['assetPurchases', 'assetSales', 'assetRedemptions', 'recoveries', 'loansIssued', 'loanRepayments', 'depositsIn', 'depositsOut']],
    ['Finanzierung & Ausschüttungen', ['borrowing', 'debtRepayment', 'capitalIn', 'capitalOut', 'distributionFromBank', 'distributionFromInsurance', 'distributionFromHolding', 'distributionToHolding', 'distributionToPrivate', 'distributionTax', 'closure']],
  ];
  return `${flow.sinceHour % 720 ? '<p class="warning">Geldflüsse erst ab Übernahme dieses Spielstands erfasst. Der Anfangsbestand gilt ab diesem Zeitpunkt; das Ergebnis umfasst den ganzen Monat.</p>' : ''}
    <div class="panel report-cash-summary">${row('Kasse am Anfang', eur(opening, 2))}${row('Veränderung der Kasse', signed(movement, 2), tone(movement))}${row(previous ? 'Kasse am Monatsende' : 'Kasse zum angezeigten Stand', eur(balance.cash, 2))}</div>
    ${groups.map(([title, keys]) => {
      const active = keys.filter(key => flow.entries[key]);
      return active.length ? `${section(title)}<div class="panel">${active.map(key => row(CASH_FLOWS[key], signed(flow.entries[key], 2), tone(flow.entries[key]))).join('')}</div>` : '';
    }).join('')}
    ${distributed ? `<p class="sheet-note">Brutto ausgeschüttet: <b>${eur(distributed, 2)}</b>. Netto beim Empfänger und abgeführte Ausschüttungssteuer ergeben zusammen diesen Kassenabfluss.</p>` : ''}
    ${!Object.keys(flow.entries).length ? '<p class="sheet-note">In diesem Zeitraum gab es noch keine Geldbewegungen.</p>' : ''}`;
}
function reportBalance(owner, b) {
  if (!b) return '<p class="sheet-note">Für diesen älteren Abschluss ist kein Bilanzstand gespeichert.</p>';
  return `<div class="panel">${row('Kasse', eur(b.cash))}${row('Anlagen zum Marktwert', eur(b.investments))}${owner === 'bank' ? row('Kreditforderungen', eur(b.loans)) : ''}${row('Summe Vermögen', eur(b.assets))}${owner === 'bank' ? row('Kundeneinlagen', eur(b.deposits)) : ''}${owner === 'insurance' ? row('Schadenreserven', eur(b.reserves)) : ''}${row('Darlehen & offene Gehälter', eur(b.debt))}${row('Summe Verbindlichkeiten', eur(b.liabilities))}${row('Eigenkapital', signed(b.equity), tone(b.equity))}</div>
    <p class="sheet-note">${owner === 'holding' ? 'Die Holding zeigt hier ihr eigenes Vermögen; die Töchter stehen in ihren eigenen Bilanzen. ' : ''}Marktwertänderungen offener Anlagen wirken auf das Eigenkapital, ohne Geldfluss und ohne realisierten Gewinn.</p>`;
}
function reportSheet(owner = 'holding', period = state.lastReport ? 'last' : 'current') {
  const previous = period === 'last' && !!state.lastReport;
  const r = previous ? state.lastReport.rows[owner] : state.report[owner];
  const balance = previous ? r.balance : balanceSheet(state, owner);
  const profit = r.income + r.investment - r.interest - r.costs - r.losses - r.tax;
  openSheet(`${NAMES[owner]} · Bilanz`, `<div class="segmented report-owners" aria-label="Bilanzbereich">${OWNERS.map(id => button(NAMES[id], 'report', id === owner ? 'selected' : '', `data-owner="${id}" data-period="${previous ? 'last' : 'current'}" aria-pressed="${id === owner}"`)).join('')}</div>
    <div class="segmented report-periods" aria-label="Berichtszeitraum">${button('Laufender Monat', 'report', !previous ? 'selected' : '', `data-owner="${owner}" data-period="current" aria-pressed="${!previous}"`)}${button('Letzter Abschluss', 'report', previous ? 'selected' : '', `data-owner="${owner}" data-period="last" aria-pressed="${previous}" ${state.lastReport ? '' : 'disabled'}`)}</div>
    <p class="sheet-note">${previous ? `Abgeschlossener Monat ${state.lastReport.month}` : `Laufender Monat ${Math.floor(state.hour / 720) + 1} · Stand: ${dateLabel()}. Monatssteuer noch offen.`}</p>
    ${section('Geldflüsse')}<p class="sheet-note">Plus erhöht die Kasse, Minus senkt sie. Ausschüttungen sind nach Empfänger und Steuer getrennt.</p>${reportCashFlows(r, balance, previous)}
    ${section('Gewinn & Verlust')}<div class="panel">${row('Erträge', eur(r.income))}${row('Realisierte Kursgewinne', signed(r.investment))}${row('Zinsaufwand', '−' + eur(r.interest))}${row('Betrieb & Gebühren', '−' + eur(r.costs))}${row('Schäden & Ausfälle', '−' + eur(r.losses))}${row('Steuern inkl. Ausschüttungssteuer', '−' + eur(r.tax))}${row('Ergebnis', signed(profit), tone(profit))}</div>
    <p class="sheet-note">Ergebnis und Kassenänderung unterscheiden sich: Ausschüttungen und Kapitalzufuhren sind Transfers; nur ihre Steuern belasten das Ergebnis. Anlagenkäufe, Kreditauszahlungen und Tilgungen bewegen die Kasse. Schäden zählen bereits bei Reservierung als Aufwand, ihre spätere Zahlung nicht erneut. Offene Gehälter und Zinsen können Aufwand ohne Zahlung sein.</p>
    ${section('Vermögen & Verbindlichkeiten')}${reportBalance(owner, balance)}`, '', `report:${owner}:${previous ? 'last' : 'current'}`);
}
function settingsSheet() {
  openSheet('Dein Spiel', `<div class="settings-status"><span class="status-dot ${offlineReady ? '' : 'paused'}"></span><span id="offline-status">${offlineReady ? 'Offline bereit' : 'Offline-Cache wird vorbereitet …'}</span></div><div class="panel">${button('Nach Updates suchen', 'update', 'settings-row', 'id="update-button"')}${button(`Speicherstände <span>3 Plätze ${icon('chevron')}</span>`, 'slots', 'settings-row')}${button(`Spieltempo <span>${state.speed}× ${icon('chevron')}</span>`, 'time', 'settings-row')}${button(`Anleitung <span>${icon('chevron')}</span>`, 'guide', 'settings-row')}${button(`Simulation & Formeln <span>${icon('chevron')}</span>`, 'model', 'settings-row')}${button(`Spielstand exportieren <span>${icon('download')}</span>`, 'export', 'settings-row')}<label class="settings-row file-label">Spielstand importieren <input id="import-file" type="file" accept=".json,application/json">${icon('plus')}</label>${button(`Neues Spiel <span>${icon('chevron')}</span>`, 'reset', 'settings-row danger')}</div><p class="sheet-note">Updates werden mit Internet beim Start automatisch gesucht. Neue Versionen installierst du per Knopfdruck; dein Spielstand bleibt erhalten.</p><p class="sheet-note">Alles bleibt auf diesem Gerät. Regelmäßig ein Backup exportieren: Das Löschen von Website-Daten entfernt auch den Spielstand.</p><p class="version">KAPITAL · v1.10.0 · deine Regeln, dein Kapital.</p>`);
  refreshUpdateControls();
}
function refreshUpdateControls() {
  const control = $('#update-button');
  if (control) {
    const available = !!pendingUpdate || reloadNeeded;
    const busy = updateStatus === 'checking' || applyingUpdate;
    const status = applyingUpdate ? 'Wird geladen …' : busy ? 'Prüfe …' : available ? 'Spielstand bleibt' : ({ idle: 'Prüfen', current: 'Aktuell', offline: 'Offline', error: 'Erneut versuchen', unsupported: 'Nicht verfügbar' }[updateStatus] || 'Prüfen');
    control.innerHTML = `${available ? 'Update installieren' : 'Nach Updates suchen'}<span role="status" aria-live="polite">${status} ${icon(available ? 'download' : 'chevron')}</span>`;
    control.disabled = busy || updateStatus === 'unsupported';
    control.setAttribute('aria-busy', String(busy));
  }
  const label = $('#offline-status');
  if (label && offlineReady) label.textContent = 'Offline bereit';
}
function announceUpdate(worker) {
  const fresh = pendingUpdate !== worker;
  pendingUpdate = worker;
  updateStatus = 'available'; refreshUpdateControls();
  if (fresh) toast('Update bereit · in Einstellungen installieren.');
}
function watchWorker(worker) {
  if (!worker || watchedWorkers.has(worker)) return;
  watchedWorkers.add(worker);
  const changed = () => {
    if (worker.state === 'installed' && updateRegistration?.active && updateRegistration.waiting === worker && updateRegistration.active !== worker) announceUpdate(worker);
    if (worker.state === 'activated') {
      offlineReady = true;
      if (!applyingUpdate && pendingUpdate === worker) { pendingUpdate = null; if (!reloadNeeded) updateStatus = 'current'; }
      refreshUpdateControls();
    }
  };
  worker.addEventListener('statechange', changed);
  changed();
}
function bindRegistration(registration) {
  if (updateRegistration !== registration) {
    updateRegistration = registration;
    registration.addEventListener('updatefound', () => watchWorker(registration.installing));
  }
  offlineReady = !!registration.active;
  if (registration.active && registration.waiting && registration.waiting !== registration.active) announceUpdate(registration.waiting);
  watchWorker(registration.installing);
  refreshUpdateControls();
  return registration;
}
function waitForWorker(worker, untilActive = false) {
  return new Promise((resolve, reject) => {
    const finish = error => {
      clearTimeout(timer); worker.removeEventListener('statechange', changed);
      if (error) reject(error); else resolve();
    };
    const changed = () => {
      if (worker.state === 'activated' || (!untilActive && worker.state === 'installed')) finish();
      else if (worker.state === 'redundant') finish(new Error('Update konnte nicht geladen werden.'));
    };
    const timer = setTimeout(() => finish(new Error('Update-Prüfung dauert zu lange. Bitte erneut versuchen.')), 25000);
    worker.addEventListener('statechange', changed); changed();
  });
}
function updateDeadline(promise) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Update-Prüfung dauert zu lange. Bitte erneut versuchen.')), 25000);
    Promise.resolve(promise).then(resolve, reject).finally(() => clearTimeout(timer));
  });
}
async function checkForUpdates({ manual = false, force = false } = {}) {
  if (!('serviceWorker' in navigator)) { updateStatus = 'unsupported'; refreshUpdateControls(); return; }
  if (!navigator.onLine) { updateStatus = 'offline'; refreshUpdateControls(); if (manual) toast('Offline · Updates benötigen Internet.'); return; }
  if (updateCheck) return updateCheck;
  if (!force && Date.now() - lastUpdateCheck < 60000) return;
  updateCheck = (async () => {
    updateStatus = 'checking'; refreshUpdateControls();
    try {
      await updateDeadline(registrationPromise);
      const registration = updateRegistration || bindRegistration(await updateDeadline(navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })));
      const installing = registration.installing || (!registration.active && registration.waiting);
      // On the first launch, wait for activation too; every wait has a timeout.
      if (installing) await waitForWorker(installing, !registration.active);
      if (!registration.active) throw new Error('Noch keine Offline-Version verfügbar.');
      if (!registration.waiting && !reloadNeeded) {
        await updateDeadline(registration.update());
        if (registration.installing) { watchWorker(registration.installing); await waitForWorker(registration.installing); }
      }
      if (registration.active && registration.waiting && registration.waiting !== registration.active) announceUpdate(registration.waiting);
      else { pendingUpdate = null; updateStatus = reloadNeeded ? 'available' : 'current'; refreshUpdateControls(); if (manual && !reloadNeeded) toast('Du spielst die aktuelle Version.'); }
    } catch {
      if (!updateRegistration?.active) updateRegistration = null;
      updateStatus = navigator.onLine ? 'error' : 'offline'; refreshUpdateControls();
      if (manual) toast('Update-Prüfung fehlgeschlagen. Dein Spiel läuft weiter.');
    } finally { lastUpdateCheck = Date.now(); updateCheck = null; }
  })();
  return updateCheck;
}
function reloadApp() {
  const stalled = () => {
    applyingUpdate = false; reloadNeeded = true; updateStatus = 'available';
    refreshUpdateControls();
    toast('Update installiert. Falls das Neuladen nicht klappt, bitte die App schließen und erneut öffnen.');
  };
  // If iOS does not navigate, restore the controls instead of staying busy.
  const timer = setTimeout(stalled, 10000);
  try { window.kapitalReload(); }
  catch { clearTimeout(timer); stalled(); }
}
async function installUpdate() {
  if (applyingUpdate) return;
  if (!pendingUpdate && !reloadNeeded) { void checkForUpdates({ manual: true, force: true }); return; }
  moveTime(); save();
  if (storageError) { toast('Bitte zuerst den Spielstand exportieren. Speichern ist derzeit nicht möglich.'); return; }
  applyingUpdate = true; refreshUpdateControls();
  if (reloadNeeded) { reloadApp(); return; }
  const worker = pendingUpdate;
  try {
    worker.postMessage({ type: 'SKIP_WAITING' });
    // Safari may delay controllerchange. The worker's own activation is also
    // sufficient to reload; do not depend on just one event to finish updating.
    await waitForWorker(worker, true);
    // Activation and the page acquiring its new controller are separate events.
    // Poll the controller too, so a missing event cannot reload under the old one.
    await new Promise((resolve, reject) => {
      const poll = setInterval(() => {
        if (navigator.serviceWorker.controller === worker) { clearInterval(poll); clearTimeout(timer); resolve(); }
      }, 50);
      const timer = setTimeout(() => { clearInterval(poll); reject(new Error('Controllerwechsel dauert zu lange.')); }, 15000);
    });
    moveTime(); save();
    if (storageError) throw new Error('Bitte zuerst den Spielstand exportieren.');
    reloadApp();
  } catch {
    applyingUpdate = false;
    reloadNeeded = worker?.state === 'activated';
    updateStatus = 'error'; refreshUpdateControls();
    toast(storageError ? 'Bitte zuerst den Spielstand exportieren.' : 'Update fehlgeschlagen oder dauert zu lange. Bitte erneut versuchen.');
  }
}
function readSlot(index) {
  const raw = localStorage.getItem(`kapital-slot-${index}`);
  if (!raw) return null;
  const slot = JSON.parse(raw);
  if (!Number.isFinite(slot.created)) throw new Error('Speicherplatz beschädigt.');
  return { created: slot.created, snapshot: validateSave(slot.snapshot) };
}
function slotsSheet() {
  openSheet('Speicherstände', `<div class="settings-status"><span class="status-dot"></span>Automatische Speicherung ist aktiv.</div><div class="save-slots">${[1, 2, 3].map(index => {
    let slot = null, broken = false;
    try { slot = readSlot(index); } catch { broken = true; }
    return `<section class="save-slot"><div class="slot-heading"><span class="eyebrow">Speicherplatz 0${index}</span><b>${slot ? compact(wealth(slot.snapshot)) : broken ? 'Nicht lesbar' : 'Leer'}</b></div><p>${slot ? `${new Date(slot.created).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} · ${dateLabel(slot.snapshot.hour)}` : 'Dein nächster Meilenstein.'}</p><div class="quick-actions">${button(slot || broken ? 'Überschreiben' : 'Speichern', 'slot-save', 'soft-button', `data-slot="${index}"`)}${button('Laden', 'slot-load', 'soft-button', `data-slot="${index}" ${slot ? '' : 'disabled'}`)}${button(icon('download'), 'slot-export', 'icon-button', `data-slot="${index}" aria-label="Speicherplatz ${index} exportieren" ${slot ? '' : 'disabled'}`)}</div></section>`;
  }).join('')}</div><p class="sheet-note">Manuelle Speicherplätze bleiben bei „Neues Spiel“ erhalten. Beim Laden wird die Zeit seit dem Speichern als Offline-Fortschritt berechnet. Pausierte Spielstände bleiben pausiert. Backups exportierst du als Datei.</p>`);
}
function timeSheet() {
  openSheet('Dein Tempo', `<p class="sheet-note">Standard: 1 echte Sekunde = 12 Spielminuten. Der gleiche Zeitmaßstab gilt bei geschlossener App.</p><div class="tempo-options">${[[1, 'Entspannt', '1 Monat / Stunde'], [4, 'Zügig', '1 Monat / 15 Minuten'], [12, 'Schnell', '1 Monat / 5 Minuten'], [60, 'Sehr schnell', '1 Monat / Minute']].map(([speed, name, desc]) => button(`<span>${name}<small>${desc}</small></span><b>${speed}×${state.speed === speed ? ' ✓' : ''}</b>`, 'speed', `tempo-option ${state.speed === speed ? 'selected' : ''}`, `data-value="${speed}"`)).join('')}</div><p class="sheet-note">Pro Rückkehr werden maximal 7 echte Tage und 14 Spieljahre berechnet. Bei hohem Tempo greift die Jahresgrenze früher. Pause stoppt auch den Offline-Fortschritt.</p>${button(state.paused ? 'Spiel fortsetzen' : 'Spiel pausieren', 'pause', 'primary-button')}`);
}
function offlineSheet() {
  if (!offline) return;
  openSheet('Während du weg warst', `<div class="offline-summary"><span class="eyebrow">${num(offline.hours / 24)} Spieltage vergangen</span><strong class="${tone(offline.delta)}">${signed(offline.delta)}</strong><span>Veränderung des Gesamtvermögens</span></div><div class="panel">${OWNERS.map(id => row(`Kasse · ${NAMES[id]}`, signed(offline.cash[id]), tone(offline.cash[id]))).join('')}</div><p class="sheet-note">Kassenänderungen enthalten auch Kreditvergabe, Einlagen und Schadenabrechnungen. Sie entsprechen deshalb nicht dem Gewinn.${offline.capped ? ' Das Offline-Limit wurde erreicht; zusätzliche Zeit wurde nicht berechnet.' : ''}</p>${button('Weiter wirtschaften', 'dismiss-offline', 'primary-button')}`);
}
const HELP = {
  'wealth-help': ['Dein Vermögensnetz', '<p>Du besitzt die Holding. Die Holding besitzt jeweils 100 % der Bank und Versicherung.</p><div class="ownership-tree"><span>Du · Privatvermögen</span><i>↓ 100 %</i><span>Holding · eigenes Kapital</span><i>↓ 100 %</i><div><span>Bank</span><span>Versicherung</span></div></div><p>Gesamtvermögen = Privatvermögen + eigenes Holdingvermögen + Eigenkapital der Bank + Eigenkapital der Versicherung. Beteiligungen werden einmal gezählt. Kundeneinlagen und Schadenreserven gehören dir nicht.</p><p>Start: 25.000 € privat und keine Unternehmen. Holding gründen: 500 €. Kleine Bank starten: 20.000 € Eigenkapital; Versicherung: 10.000 €.</p>'],
  economy: ['Die Wirtschaft', '<p>Leitzins, Inflation und Wachstum folgen einem gemeinsamen Konjunkturzyklus mit zufälligen Schocks.</p><p>Hohe Zinsen erhöhen neue Kreditzinsen und Kassenverzinsung, verteuern Einlagen und senken bestehende Anleihekurse. Rezessionen treiben Kreditausfälle und Immobilienleerstand. Inflation erhöht Schadenkosten und Instandhaltung.</p><p>In Kreditkrisen verschlechtern sich Ratings und Rückversicherungspreise. Die besten Entscheidungen ändern sich mit dem Umfeld.</p>'],
  'bank-help': ['So arbeitet deine Bank', '<p>Einlagen finanzieren Kredite. Die Bank verdient Kreditzinsen, Kontogebühren, Abschlussgebühren und Zinsen auf ihre Kasse.</p><p>Deine Einstellungen gelten für neue Kredite. Alte Kredite behalten Zins und Risiko bis zur Tilgung. Höhere Aufschläge bremsen Nachfrage; riskantere Kunden zahlen mehr, fallen häufiger aus und binden mehr Kapital.</p><p>Kapitalquote = Eigenkapital / risikogewichtete Aktiva. Unter 14,5 % entsteht kein weiteres Kreditvolumen. Ausschüttungen halten 14 % und einen Kassenpuffer ein. Liquidität = Kasse plus 85 % der Anleihewerte / (20 % der Einlagen + 10 % der Notfallschulden).</p><p>Bei Liquiditätsmangel wird ein teurer Notfallkredit gezogen. Ausfälle reduzieren Kreditbestand und Eigenkapital; ein Teil wird verwertet. Bei Zahlungsunfähigkeit oder negativem Eigenkapital wird die Bank abgewickelt.</p>'],
  'insurance-help': ['So arbeitet deine Versicherung', '<p>Kfz-, Wohn- und Gewerbeverträge liefern laufend anteilige Prämien. Schäden treten zufällig ein: Häufigkeit folgt einer Poisson-Verteilung, Schadenhöhe einer Lognormalverteilung. Seltene Unwetter treffen viele Verträge gleichzeitig.</p><p>Ein Schaden senkt sofort das Ergebnis und erhöht die Reserven. Seine spätere Auszahlung reduziert Kasse und Reserven zugleich. Rückversicherung übernimmt den eingestellten Anteil neuer Schäden und kostet eine Prämie mit Risikoaufschlag.</p><p>Combined Ratio = erwartete Nettoschäden + Rückversicherung + Betriebskosten, geteilt durch Prämien. Unter 100 % ist das Versicherungsgeschäft vor Kapitalanlage profitabel.</p><p>Neue Anfragen treffen auf deinem Schreibtisch ein. Kundengewinnung und Vertragsabschluss sind getrennte Aufgaben. Ohne Mitarbeiter erledigst du beide selbst. Kampagnen werden einzeln geplant und erst beim Start bezahlt; sie erzeugen Interessenten, keine fertigen Verträge. Bestehende Einzelverträge behalten ihre Prämien bis zur bearbeiteten Verlängerung. Schadensprüfung und Auszahlung sind ebenfalls getrennte Aufgaben. Bank und Versicherung haben eigene Mitarbeiter und Teamleitungen mit zugewiesenen Arbeitsbereichen.</p><p>Solvenz = Eigenkapital / risikobasiertem Kapitalbedarf (SCR). Reserven, Katastrophen und riskante Anlagen binden Kapital. Unter 125 % stoppt Neugeschäft; Ausschüttungen halten 150 % ein. Bestehende Verträge laufen weiter. Das Modell bündelt laufende Jahresverträge und rechnet Prämien zeitanteilig ab.</p>'],
  guide: ['Dein erster Schritt', '<ol><li><b>Klein anfangen.</b> Du startest mit 25.000 € und 2.400 € monatlichem Jobeinkommen. Gründe zuerst die Holding für 500 €, zahle Privatkapital ein und eröffne eine Bank (20.000 €) oder Versicherung (10.000 €).</li><li><b>Bank steuern.</b> Zinsen und Risiko bestimmen Marge, Nachfrage und Kapitalbedarf.</li><li><b>Versicherung ausbalancieren.</b> Prämien, Wachstum und Rückversicherung gegeneinander abwägen.</li><li><b>Kapital verteilen.</b> Gewinne ausschütten, Unternehmen stärken oder über den Markt investieren.</li><li><b>Dein Leben planen.</b> Auf der Privatkarte legst du Arbeitszeit, Lebensstandard, Holdinggehalt und persönliche Ziele fest. Unter Beruf &amp; Gehalt entwickelst du Fähigkeiten, absolvierst Fortbildungen, wechselst Stellen und verhandelst dein Gehalt.</li><li><b>Deine Bank führen.</b> Im Kreditausschuss prüfst du Firmenkunden und wählst Konditionen. In der Produktwerkstatt gestaltest du das künftige Standardgeschäft.</li><li><b>Verantwortung verteilen.</b> Stelle in der Holding Vorstände ein, setze Delegationsgrenzen und finanziere Wachstum mit passenden Laufzeiten. Gehälter, Zins und Tilgung brauchen echte Liquidität.</li><li><b>Zeit arbeiten lassen.</b> Fortschritt läuft beim nächsten Öffnen weiter. Offene Kreditanträge und Krisenentscheidungen warten auf dich.</li></ol><p>Fürs iPhone: Die GitHub-Seite einmal in Safari öffnen → Teilen → Zum Home-Bildschirm. Die installierte App einmal online öffnen und in Einstellungen auf „Offline bereit“ achten. Danach funktioniert sie ohne Verbindung. Eine heruntergeladene HTML-Datei allein reicht nicht.</p><p>Die Kassen bewegen sich in Spielstunden, standardmäßig alle 5 echten Sekunden. Monatsabschlüsse erscheinen nach einer echten Stunde. Das Tempo lässt sich ändern.</p>'],
  model: ['Unter der Oberfläche', '<p>Alle Unternehmen bilanzieren getrennt. Es gibt keine automatische Rettung durch die Holding. Gesteuert wird in festen Spielstunden; Zufallsereignisse fallen täglich an. Offline wird dieselbe Simulation mit gespeichertem Zufallszustand nachgeholt.</p><p><b>Anleihen:</b> Kurs = Barwert der Monatskupons + Barwert der Tilgung. Drei fiktive Agenturen bewerten die Bonität. Jährliche Ausfallrisiken reichen von 0,04 % bei AAA bis 20 % bei CCC. Ein Emittentenausfall trifft alle gehaltenen Positionen desselben Emittenten. Der Markt bildet danach neue Emissionen ab.</p><p><b>Immobilien:</b> Miete × (1 − Leerstand) − Instandhaltung. Marktpreise reagieren auf Zinsen, Inflation, Wachstum und Schocks.</p><p><b>Projekte:</b> Erst bauen, dann Erträge; fallender Restwert, Bauverzögerungen und konjunkturabhängige Auszahlungen. Hohe Ausschüttung ist nicht gleich hohe Gesamtrendite.</p><p><b>Spielsteuern:</b> Unternehmen 24 %, privat 25 % auf positive Monatsergebnisse mit Verlustvortrag. Konzerninterne Dividenden kosten 2 %, Holding an privat 25 %. Anfangs Privatverbrauch 1.500 €/Monat und Jobeinkommen 2.400 €/Monat. Dein Jobeinkommen wächst durch Stellenwechsel und Gehaltsverhandlungen; Teilzeit halbiert dein erreichtes Vollzeitgehalt. Nach diesen Kosten und Spielsteuer sparst du anfangs 675 €/Monat. Holdingkosten wachsen mit den Unternehmen von 25 auf maximal 600 €/Monat. Eine leere Holding kostet laufend nichts. Diese vereinfachten, fiktiven Regeln sind keine Abbildung des Steuerrechts.</p><p>Kein Börsenhandel, keine Echtmarktdaten, keine externen Dienste. Eine Wirtschaftssimulation mit bewusst vereinfachter Regulierung.</p>'],
};
function careerCard() {
  const life = careerStats(state);
  return `<button class="strategy-card" data-action="private"><span class="eyebrow">Dein Weg · ${live('life-progress', `${Math.round(life.progress * 100)} %`)}</span><strong>${live('life-target', LIFE_GOALS[state.career.goal])}</strong><span>${live('life-summary', `${numbers[1].format(life.runway)} Monate Reserve · ${eur(life.independentIncome)} eigenes Einkommen/Mon.`)}</span></button>`;
}
function operationsCard(owner) {
  const c = state.operations.companies[owner];
  return `<button class="strategy-card" data-action="workdesk" data-owner="${owner}"><span class="eyebrow">${NAMES[owner]} · dein Arbeitsplatz</span><strong>${live(`work-${owner}-pending`, `${c.tasks.length} offene Vorgänge · ${c.staff.length} Mitarbeiter`)}</strong><span>Ohne Auftrag kein Abschluss. Du entscheidest, wer die Arbeit übernimmt.</span></button><div class="quick-actions">${button('Einzelverträge', 'work-contracts', 'soft-button', `data-owner="${owner}"`)}${button('Personal', 'workforce', 'soft-button', `data-owner="${owner}"`)}${button('Marketing', 'work-marketing', 'soft-button', `data-owner="${owner}"`)}</div>`;
}
const taskNames = { prospect: 'Kunden gewinnen', policy: 'Versicherungsantrag', renewal: 'Verlängerung', account: 'Kontoeröffnung', loan: 'Kreditantrag', board_loan: 'Firmenkredit', campaign: 'Kampagnenauftrag', claim_review: 'Schadensprüfung', claim_pay: 'Schadensauszahlung', investment: 'Investment', asset_sale: 'Anlagenverkauf für Schäden', reinsurance: 'Rückversicherungsvertrag', support: 'Kundensupport' };
const workdeskFilters = {};
const workTaskStatus = task => task.ownerHeld ? 'owner' : task.status === 'working' ? 'working' : task.escalated ? 'escalated' : task.status;
const workTaskStatusText = task => ({ owner: 'Chefsache · bleibt bei dir', working: `${Math.ceil(task.remaining)} Spielstunden Bearbeitung`, escalated: 'Zurückgestellt · automatische erneute Prüfung', review: 'Vorbereitet · wartet auf Freigabe', pending: task.remaining > 0 ? `Für Rückversicherung pausiert · noch ${Math.ceil(task.remaining)} Spielstunden` : 'Noch nicht bearbeitet' })[workTaskStatus(task)];
const insuranceTaskProfile = task => ['policy', 'renewal'].includes(task.kind) || task.kind === 'prospect' && task.target === 'policy' ? `${LINES[task.line].name} · Schadenseinschätzung: ${pct(task.risk, 0)} des Durchschnitts` : '';
const workNav = owner => `<div class="quick-actions work-nav">${button('Schreibtisch', 'workdesk', 'soft-button', `data-owner="${owner}"`)}${button('Personal', 'workforce', 'soft-button', `data-owner="${owner}"`)}${button('Verträge', 'work-contracts', 'soft-button', `data-owner="${owner}"`)}${button('Marketing', 'work-marketing', 'soft-button', `data-owner="${owner}"`)}${button('Investments', 'work-investments', 'soft-button', `data-owner="${owner}"`)}${owner === 'insurance' ? button('Rückversicherung', 'work-reinsurance', 'soft-button', `data-owner="${owner}"`) : ''}${button('Ausschüttungen', 'distributions', 'soft-button', `data-owner="${owner}"`)}</div>`;
function workdeskSheet(owner) {
  const filters = workdeskFilters[owner] ??= { kind: 'all', status: 'all', query: '' };
  const kinds = Object.keys(taskNames).filter(kind => owner === 'insurance' ? !['account', 'loan', 'board_loan'].includes(kind) : !['policy', 'renewal', 'claim_review', 'claim_pay', 'asset_sale', 'reinsurance'].includes(kind));
  openSheet(`${NAMES[owner]} · Schreibtisch`, `${workNav(owner)}<p class="sheet-note">Neue Verträge und Werbung brauchen deine Entscheidung oder einen beauftragten Mitarbeiter. Ohne Führungskraft teilst du einzelne Aufgaben zu. Teamleitungen teilen Mitarbeiter ein; mit Entscheidungsrecht erledigen sie Standardfälle selbst. Vorgänge verfallen nicht.${owner === 'insurance' ? ' Rückversicherung hat immer Vorrang und einen reservierten Zusatzplatz bei vollem Schreibtisch. Geeignete Teammitarbeiter unterbrechen dafür bei Bedarf andere Arbeit; deren Fortschritt bleibt erhalten.' : ''}</p><div class="panel">${row('Offene Vorgänge', '<span id="workdesk-total"></span>')}${row('Mitarbeiter / Führungskräfte', `<span id="workdesk-staff"></span>`)}${row('Gehälter im Unternehmen / Monat', '<span id="workdesk-payroll"></span>')}</div>
    ${section('Deine Vorgänge')}<div id="workdesk-filters" class="strategy-form workdesk-filters" data-owner="${owner}">
      <label for="work-filter-kind">Aufgabenart<select id="work-filter-kind" data-work-filter="kind">${options([['all', 'Alle Aufgabenarten'], ...kinds.map(kind => [kind, taskNames[kind]])], filters.kind)}</select></label>
      <label for="work-filter-status">Bearbeitungsstand<select id="work-filter-status" data-work-filter="status">${options([['all', 'Alle Bearbeitungsstände'], ['pending', 'Noch nicht bearbeitet'], ['working', 'In Bearbeitung'], ['review', 'Wartet auf Freigabe'], ['owner', 'Chefsache'], ['escalated', 'Zurückgestellt']], filters.status)}</select></label>
      <label for="work-filter-query">Kunde oder Vorgang suchen<input id="work-filter-query" type="search" data-work-filter="query" value="${esc(filters.query)}" placeholder="Name oder Suchbegriff" autocomplete="off"></label>
      ${button('Filter zurücksetzen', 'work-filter-reset', 'text-button', `data-owner="${owner}"`)}
    </div><p id="workdesk-count" class="sheet-note" role="status"></p><div id="workdesk-tasks" class="panel" aria-label="Offene Vorgänge"></div>
    ${owner === 'bank' ? button('Große Firmenkredite & Krisenfälle', 'board', 'soft-button full') : ''}
    <div id="workdesk-history"></div>`);
  $('#sheet').dataset.workScreen = 'desk'; $('#sheet').dataset.workOwner = owner;
  refreshWorkdeskTasks(owner);
}
function refreshWorkdeskTasks(owner) {
  const scroll = $('#sheet').scrollTop;
  const c = state.operations.companies[owner], filters = workdeskFilters[owner];
  const query = filters.query.trim().toLocaleLowerCase('de-DE');
  const tasks = c.tasks.filter(task => (filters.kind === 'all' || task.kind === filters.kind) && (filters.status === 'all' || workTaskStatus(task) === filters.status) && (!query || `${task.name} ${taskNames[task.kind]} ${owner === 'insurance' ? insuranceTaskProfile(task) : ''}`.toLocaleLowerCase('de-DE').includes(query)));
  $('#workdesk-total').textContent = num(c.tasks.length);
  $('#workdesk-staff').textContent = `${c.staff.filter(e => e.rank === 'employee').length} / ${c.staff.filter(e => e.rank !== 'employee').length}`;
  $('#workdesk-payroll').textContent = eur(officePayroll(state, owner));
  $('#workdesk-count').textContent = `${num(tasks.length)} von ${num(c.tasks.length)} Vorgängen angezeigt`;
  $('#workdesk-tasks').innerHTML = tasks.length ? tasks.sort((a, b) => workTaskPriority(a) - workTaskPriority(b) || (a.status === 'working') - (b.status === 'working')).map(task => {
    const profile = owner === 'insurance' ? insuranceTaskProfile(task) : '';
    const rejectable = owner === 'insurance' && ['policy', 'renewal'].includes(task.kind);
    return `<article class="work-task-row" data-task-id="${task.id}">${button(`<span>${esc(task.name)}<small>${taskNames[task.kind]}${task.kind === 'reinsurance' ? ' · Höchste Priorität' : ''} · ${workTaskStatusText(task)}</small>${profile ? `<small class="work-risk">${profile}</small>` : ''}</span>${icon('chevron')}`, 'work-task', 'decision-row', `data-owner="${owner}" data-id="${task.id}"`)}${rejectable ? `<div class="work-task-actions">${button(task.kind === 'renewal' ? 'Vertrag auslaufen lassen' : 'Anfrage ablehnen', 'work-reject', 'soft-button danger', `data-owner="${owner}" data-id="${task.id}" aria-label="${task.kind === 'renewal' ? 'Vertrag auslaufen lassen' : 'Anfrage ablehnen'}: ${esc(task.name)}" ${task.status === 'working' ? 'disabled' : ''}`)}${task.status === 'working' ? '<small>Zum Ablehnen zuerst öffnen und zur Chefsache machen.</small>' : ''}</div>` : ''}</article>`;
  }).join('') : `<div class="empty small">${c.tasks.length ? 'Keine Vorgänge passen zu deinen Filtern.' : 'Alles erledigt. Neue Anfragen treffen mit der Zeit und durch gestartete Kampagnen ein.'}</div>`;
  $('#workdesk-history').innerHTML = c.history.length ? `${section('Was dein Unternehmen erledigt hat')}<div class="strategy-list">${c.history.slice(0, 8).map(h => `<article class="strategy-detail"><p>${esc(h.text)}</p><small>${dateLabel(h.hour)}</small></article>`).join('')}</div>` : '';
  $('#sheet').dataset.workKey = c.tasks.map(workTaskKey).join('|');
  $('#sheet').scrollTop = scroll;
}
function filterWorkdesk(el) {
  const owner = el.closest('#workdesk-filters').dataset.owner;
  workdeskFilters[owner][el.dataset.workFilter] = el.value;
  refreshWorkdeskTasks(owner);
}
const workTaskKey = task => `${task.id}:${task.kind}:${task.status}:${task.assignee}:${task.ownerHeld}:${task.escalated}:${task.escalationReason}`;
const abilityText = range => `${range.low === range.high ? range.low : `${range.low}–${range.high}`}/100`;
function assessmentNote(person, assessment) {
  if (person.joinedHour === undefined) return 'Erste Einschätzung · genauer nach der Einstellung';
  return assessment.familiarity === 1 ? 'Fähigkeiten vollständig bekannt · mindestens 12 Monate Zusammenarbeit' : `${numbers[1].format(Math.floor(assessment.months * 10) / 10)} von 12 Monaten kennengelernt · Einschätzung wird sicherer`;
}
function assessedValue(owner, person, assessment, kind, key = '') {
  const value = kind === 'note' ? assessmentNote(person, assessment) : abilityText(assessment[kind][key]);
  return `<span data-person-value="${owner}:${person.id}:${kind}:${key}">${value}</span>`;
}
function personProfile(owner, person, includeAreas = true) {
  const assessment = assessEmployee(state, owner, person);
  const years = person.career.reduce((total, entry) => total + entry.years, 0);
  return `<div class="person-profile"><p class="career-history"><b>Berufserfahrung vor der Einstellung · ${years ? `${years} ${years === 1 ? 'Jahr' : 'Jahre'}` : 'Berufseinstieg'}</b>${person.career.map(entry => `<span>${entry.years} ${entry.years === 1 ? 'Jahr' : 'Jahre'} ${CAREER_SECTORS[entry.sector]}</span>`).join('')}</p><p class="assessment-note">${assessedValue(owner, person, assessment, 'note')}</p><dl class="ability-list">${Object.entries(SKILLS).map(([key, label]) => `<div><dt>${label}</dt><dd>${assessedValue(owner, person, assessment, 'skills', key)}</dd></div>`).join('')}</dl>${includeAreas ? `<p class="ability-heading">Alle Arbeitsbereiche · Einschätzung</p><dl class="ability-list">${workAreas(owner).map(area => `<div><dt>${DEPARTMENTS[area]}</dt><dd>${assessedValue(owner, person, assessment, 'knowledge', area)}</dd></div>`).join('')}</dl>` : ''}</div>`;
}
function refreshPersonnelAssessments() {
  const assessments = new Map();
  for (const node of $('#sheet').querySelectorAll('[data-person-value]')) {
    const [owner, id, kind, key] = node.dataset.personValue.split(':');
    const cacheKey = `${owner}:${id}`;
    if (!assessments.has(cacheKey)) {
      const company = state.operations.companies[owner];
      const person = [...company.staff, ...company.candidates].find(e => e.id === +id);
      assessments.set(cacheKey, person ? { person, assessment: assessEmployee(state, owner, person) } : null);
    }
    const entry = assessments.get(cacheKey); if (!entry) continue;
    const value = kind === 'note' ? assessmentNote(entry.person, entry.assessment) : abilityText(entry.assessment[kind][key]);
    if (node.textContent !== value) node.textContent = value;
  }
}
function workforceSheet(owner) {
  const c = state.operations.companies[owner];
  openSheet(`${NAMES[owner]} · Personal`, `${workNav(owner)}<p class="sheet-note">Alle Personen gehören zu diesem Unternehmen und werden von ihm bezahlt. Du → Geschäftsleitung → Teamleitung → Mitarbeiter. Nur die von dir eingeräumten Entscheidungsrechte werden automatisch ausgeübt. Neue Führungskräfte bereiten zunächst Entscheidungen für dich vor.</p>
    <div class="panel">${row('Laufende Gehälter / Monat', eur(officePayroll(state, owner)))}${row('Offene Gehälter', eur(c.arrears), c.arrears > .01 ? 'negative' : '')}${row('Unternehmenskasse', eur(state.entities[owner].cash))}</div>
    ${section('Deine Organisation')}<div class="strategy-list">${c.staff.length ? [...c.staff].sort((a, b) => reportingChain(c, a).length - reportingChain(c, b).length).map(e => {
      const boss = c.staff.find(p => p.id === e.parentId), depth = reportingChain(c, e).length, assessment = assessEmployee(state, owner, e);
      return `<button class="strategy-detail org-person" data-action="work-person" data-owner="${owner}" data-id="${e.id}" data-depth="${depth}"><div class="strategy-heading"><h3>${esc(e.name)}</h3><b>${eur(e.salary)}/Mon.</b></div><p>${LEVELS[e.rank]} · ${DEPARTMENTS[e.department]}${e.teamName ? `<br>${esc(e.teamName)}` : ''}<br>Berichtet an ${boss ? esc(boss.name) : 'dich'}${e.training ? `<br>Fortbildung · noch ${Math.ceil(e.training.remaining)} Spielstunden` : ''}</p><small>${e.areas.map(area => `${DEPARTMENTS[area]} ${assessedValue(owner, e, assessment, 'knowledge', area)}`).join(' · ')}<br>${assessedValue(owner, e, assessment, 'note')}${e.rank !== 'employee' ? `<br>${c.staff.filter(p => p.parentId === e.id).length}/${managerCapacity(e)} direkte Mitarbeiter · ${e.policy.mode === 'delegate' ? 'Standardentscheidungen delegiert' : 'Du entscheidest'}` : ''}</small></button>`;
    }).join('') : '<p class="sheet-note">Du erledigst die Arbeit selbst. Stelle deinen ersten Mitarbeiter ein und weise ihm einen Vorgang zu.</p>'}</div>
    ${section('Einzeln einstellen')}<p class="sheet-note">Zur Einstellung müssen drei Monatsgehälter in der Unternehmenskasse liegen. Neue Bewerbungen kommen monatlich. Die Spannen zeigen deine Einschätzung auf einer Skala von 0 bis 100. Passende Berufserfahrung macht sie verlässlicher. Über zwölf Monate im Unternehmen werden alle Fähigkeiten vollständig bekannt.</p><div class="strategy-list">${c.candidates.map(e => `<article class="strategy-detail candidate-card" data-candidate-id="${e.id}"><div class="strategy-heading"><h3>${esc(e.name)}</h3><b>${eur(e.salary)}/Mon.</b></div><p>${LEVELS[e.rank]} · ${DEPARTMENTS[e.department]}</p>${personProfile(owner, e)}${button('Diese Person einstellen', 'work-hire', 'soft-button full', `data-owner="${owner}" data-id="${e.id}" ${state.entities[owner].cash < e.salary * 3 || c.arrears > .01 ? 'disabled' : ''}`)}</article>`).join('')}</div>`);
}
const exampleTariffs = () => [{ maxRisk: .85, price: 1.25, deductible: 0, minSolvency: null }, { maxRisk: .99, price: 1.25, deductible: 500, minSolvency: null }, { maxRisk: 1.09, price: 1.3, deductible: 500, minSolvency: null }];
function tariffRows(rules, ceo) {
  return rules.map((rule, index) => `<fieldset class="tariff-rule" data-rule-index="${index}"><legend data-tier-label>${index ? `Über ${numbers[1].format(rules[index - 1].maxRisk * 100)} %` : 'Erste Tarifstufe'}</legend><label>Schadensprofil bis einschließlich (%)<input data-rule-field="maxRisk" type="number" min="10" max="300" step="0.1" value="${+(rule.maxRisk * 100).toFixed(2)}" required></label><label>Prämie vor SB-Nachlass (%)<input data-rule-field="price" type="number" min="80" max="160" step="0.1" value="${+(rule.price * 100).toFixed(2)}" required></label><label>Selbstbeteiligung<select data-rule-field="deductible">${options([[0, 'Keine'], [500, '500 € · 10 Prozentpunkte Nachlass']], rule.deductible)}</select></label>${ceo ? `<label>Solvenz nach Abschluss mindestens (%)<input data-rule-field="minSolvency" type="number" min="125" max="500" step="0.1" value="${rule.minSolvency === null ? '' : +(rule.minSolvency * 100).toFixed(2)}" placeholder="Basislimit verwenden"></label>` : `<input data-rule-field="minSolvency" type="hidden" value="${rule.minSolvency === null ? '' : +(rule.minSolvency * 100).toFixed(2)}">`}<output class="tariff-effective" aria-live="polite">Effektive Prämie: ${pct(effectivePremium(rule.price, rule.deductible), 1)}</output>${button('Stufe entfernen', 'tariff-remove', 'text-button danger', `type="button" data-index="${index}" ${rules.length <= 1 ? 'disabled' : ''}`)}</fieldset>`).join('');
}
function readTariffs() {
  return [...$('#manager-rules').querySelectorAll('.tariff-rule')].map(row => ({ maxRisk: +row.querySelector('[data-rule-field="maxRisk"]').value / 100, price: +row.querySelector('[data-rule-field="price"]').value / 100, deductible: +row.querySelector('[data-rule-field="deductible"]').value, minSolvency: row.querySelector('[data-rule-field="minSolvency"]').value === '' ? null : +row.querySelector('[data-rule-field="minSolvency"]').value / 100 }));
}
function replaceTariffs(rules) {
  const editor = $('#manager-rules'); editor.innerHTML = tariffRows(rules, editor.dataset.ceo === 'true'); refreshTariffPreview();
}
function refreshTariffPreview() {
  const editor = $('#manager-rules'); if (!editor) return;
  const rules = readTariffs();
  [...editor.querySelectorAll('.tariff-rule')].forEach((row, index) => { row.querySelector('[data-tier-label]').textContent = index ? `Über ${numbers[1].format(rules[index - 1].maxRisk * 100)} % bis zur nächsten Grenze` : 'Erste Tarifstufe'; row.querySelector('.tariff-effective').textContent = `Effektive Prämie: ${pct(effectivePremium(rules[index].price, rules[index].deductible), 1)}`; });
  $('#manager-rule-summary').textContent = `Maximales Schadensprofil: ${numbers[1].format(rules.at(-1).maxRisk * 100)} %. Höhere Profile warten auf deine Entscheidung. Bei 500 € Selbstbeteiligung sinkt die Prämie um 10 Prozentpunkte.`;
  $('#tariff-add').disabled = rules.length >= 8 || rules.at(-1).maxRisk >= 3;
}
function bankCreditFields(p) {
  return `<label for="manager-loan">Einzelkredite maximal (€)<input id="manager-loan" type="number" min="0" max="10000000" value="${p.loanLimit}" required></label>
    <label for="manager-risk">Ausfallrisiko nach Prüfung und Sicherheiten maximal (% p. a.)<input id="manager-risk" type="number" min="0.5" max="20" step="0.01" value="${+(p.riskLimit * 100).toFixed(2)}" required></label>
    <label for="manager-loan-margin">Mindestmarge X (Prozentpunkte p. a.)<input id="manager-loan-margin" type="number" min="0" max="100" step="0.01" value="${p.loanMinMargin === null ? '' : +(p.loanMinMargin * 100).toFixed(2)}" placeholder="Keine Mindestmarge"></label>
    <label for="manager-loan-risk-mode">Bei höherem Ausfallrisiko<select id="manager-loan-risk-mode">${options([['limit', 'Risikogrenze einhalten'], ['margin', 'Bei ausreichender Mindestmarge erlauben']], p.loanRiskMode)}</select></label>
    <label for="manager-loan-security">Zusätzliche Sicherheiten<select id="manager-loan-security">${options([['never', 'Keine zusätzlichen Sicherheiten verlangen'], ['ifNeeded', 'Falls nötig zusätzlich besichert prüfen'], ['always', 'Immer zusätzliche Sicherheiten verlangen']], p.loanSecurity)}</select></label>
    <label for="manager-loan-outside">Risiko- oder Margenregeln nicht erfüllt<select id="manager-loan-outside">${options([['reject', 'Kredit automatisch ablehnen'], ['review', 'Mir zur Entscheidung vorlegen']], p.loanOutsideRules)}</select></label>
    <p class="sheet-note">Marge = Kreditzins − erwarteter jährlicher Kreditverlust nach Sicherheiten, vor Refinanzierung, Betriebskosten und Steuern. Beispiel: 8 % Zins − 3 % erwarteter Verlust = 5 Prozentpunkte Marge. Angenommen wird nur bei einer Marge größer als X. Ein leeres Feld deaktiviert die Mindestmarge; eine Risikoausnahme braucht einen Wert. Firmenkredite verwenden vorsichtig die obere Risikoschätzung. Zusätzliche Sicherheiten senken auch den Zins um 0,4 Prozentpunkte. Alle Führungskräfte müssen die gewählten Konditionen erlauben; verlangt eine betroffene Führungskraft deine Prüfung, bleibt der Fall bei dir.</p>
    <label for="manager-capital">Kapitalquote danach mindestens (%)<input id="manager-capital" type="number" min="14.5" max="50" step="0.5" value="${+(p.minCapital * 100).toFixed(2)}" required></label>`;
}
function employeeSheet(owner, id) {
  const c = state.operations.companies[owner], e = c.staff.find(p => p.id === id); if (!e) return workforceSheet(owner);
  const ranks = { employee: 0, lead: 1, director: 2 };
  const bosses = c.staff.filter(b => ranks[b.rank] > ranks[e.rank] && e.areas.every(area => b.areas.includes(area)));
  const members = c.staff.filter(p => ranks[p.rank] < ranks[e.rank] && p.parentId !== id && p.areas.every(area => e.areas.includes(area))), assessment = assessEmployee(state, owner, e);
  openSheet(e.name, `<span class="eyebrow">${NAMES[owner]} · ${LEVELS[e.rank]} · ${DEPARTMENTS[e.department]}</span><div class="panel">${row('Gehalt / Monat', eur(e.salary))}${row('Im Unternehmen', `${num(Math.floor(assessment.months))} ${Math.floor(assessment.months) === 1 ? 'Monat' : 'Monate'}`)}${e.rank !== 'employee' ? row('Führungsspanne', `${c.staff.filter(p => p.parentId === id).length}/${managerCapacity(e)}`) : ''}</div>${personProfile(owner, e, false)}
    ${section('Arbeitsbereiche und Teamzuschnitt')}<form id="work-areas-form" class="strategy-form" data-owner="${owner}" data-id="${id}">${e.rank !== 'employee' ? `<label for="staff-team-name">Teamname<input id="staff-team-name" maxlength="40" value="${esc(e.teamName)}" required></label>` : ''}${workAreas(owner).map(area => `<label class="check-label"><input name="work-area" type="checkbox" value="${area}" ${e.areas.includes(area) ? 'checked' : ''} ${e.rank === 'director' ? 'disabled' : ''}><span>${DEPARTMENTS[area]} · Bereichswissen ${assessedValue(owner, e, assessment, 'knowledge', area)}</span></label>`).join('')}<p class="sheet-note">Spannen sind Einschätzungen; nach zwölf Monaten kennst du alle Werte genau. Mehrere Bereiche ergeben ein gemischtes Team. Ein Bereich ergibt ein Fachteam. Alle Teammitglieder müssen zu den Bereichen ihrer Führungskraft passen. Fachfortbildungen verteilen ihren Lerngewinn auf die zugewiesenen Bereiche; Spezialisierung verbessert ein Gebiet schneller.</p>${formError}<button class="primary-button" type="submit">Arbeitsbereiche übernehmen</button></form>
    ${section('Wem berichtet diese Person?')}<form id="supervisor-form" class="strategy-form" data-owner="${owner}" data-id="${id}"><label for="staff-supervisor">Vorgesetzter<select id="staff-supervisor">${options([['', 'Direkt an dich'], ...bosses.map(b => [b.id, `${b.name} · ${LEVELS[b.rank]}`])], e.parentId ?? '')}</select></label><p class="sheet-note">Mitarbeiter ohne Teamleitung brauchen einzelne Aufträge von dir. Zugeordnete Mitarbeiter werden durch ihre Führungskraft eingeteilt. Bei einer höheren Managementebene müssen alle Führungskräfte der Kette das Geschäft delegieren; sonst kommt die Entscheidung zu dir.</p>${formError}<button class="primary-button" type="submit">Berichtslinie übernehmen</button></form>
    ${e.rank !== 'employee' ? `${section('Deine Teammitglieder')}<div class="panel">${c.staff.filter(p => p.parentId === id).map(p => button(`<span>${esc(p.name)}<small>${LEVELS[p.rank]} · ${DEPARTMENTS[p.department]}</small></span>${icon('chevron')}`, 'work-person', 'decision-row', `data-owner="${owner}" data-id="${p.id}"`)).join('') || '<div class="empty small">Noch keine Teammitglieder zugewiesen.</div>'}</div>${members.length ? `<form id="team-member-form" class="strategy-form" data-owner="${owner}" data-id="${id}"><label for="staff-member">Mitarbeiter oder Teamleitung zuweisen<select id="staff-member">${options(members.map(p => [p.id, `${p.name} · ${LEVELS[p.rank]}`]), members[0].id)}</select></label>${formError}<button class="soft-button full" type="submit">Dem Team zuweisen</button></form>` : ''}` : ''}
    ${e.rank !== 'employee' ? `${section('Dein Führungsauftrag')}<form id="manager-policy-form" class="strategy-form" data-owner="${owner}" data-id="${id}"><label for="manager-mode">Entscheidungsrecht<select id="manager-mode">${options([['review', 'Aufgaben verteilen · ich entscheide'], ['delegate', 'Standardfälle selbst entscheiden']], e.policy.mode)}</select></label>
      ${owner === 'bank' ? bankCreditFields(e.policy) : `<label for="manager-solvency">Basis-Solvenz nach Abschluss mindestens (%)<input id="manager-solvency" type="number" min="125" max="500" step="0.1" value="${Math.round(e.policy.minSolvency * 100)}" required></label><div><h3 class="policy-heading">Tarifstufen nach Schadensprofil</h3><div id="manager-rules" data-ceo="${e.rank === 'director'}">${tariffRows(e.policy.underwritingRules ?? [{ maxRisk: 3, price: e.policy.price, deductible: 0, minSolvency: null }], e.rank === 'director')}</div><div class="quick-actions">${button('Stufe hinzufügen', 'tariff-add', 'soft-button', 'type="button" id="tariff-add"')}${button('Beispiel 85 / 99 / 109 %', 'tariff-example', 'soft-button', 'type="button"')}</div><p class="sheet-note" id="manager-rule-summary"></p><p class="sheet-note">Jede Stufe beginnt oberhalb der vorigen Grenze. Alle Vorgesetzten müssen das Profil zulassen; die höheren Prämien- und Selbstbeteiligungsvorgaben gelten. ${e.rank === 'director' ? 'Ein leeres Solvenzfeld verwendet dein Basislimit; ein ausgefülltes Feld ersetzt es für diese Stufe. ' : ''}In der Führungskette gilt das höchste zutreffende Solvenzlimit.</p></div>`}
      <label for="manager-budget">Gesamtbudget je Kampagne maximal (€)<input id="manager-budget" type="number" min="0" max="5000" value="${e.policy.marketingBudget}" required></label><label class="check-label"><input id="manager-repeat" type="checkbox" ${e.policy.repeatMarketing ? 'checked' : ''} ${!e.areas.includes('marketing') ? 'disabled' : ''}> Kampagnen durch das Marketingteam wiederholen lassen</label>
      <label for="manager-investment">Investment je Auftrag maximal (€)<input id="manager-investment" type="number" min="0" max="10000000" value="${e.policy.investmentBudget}" required></label><label class="check-label"><input id="manager-repeat-investment" type="checkbox" ${e.policy.repeatInvestments ? 'checked' : ''} ${!e.areas.includes('investments') ? 'disabled' : ''}> Monatlich Nordbund-Anleihe über 10.000 € prüfen lassen</label>
      ${owner === 'insurance' ? `<label for="manager-claim">Schaden je Prüfung oder Auszahlung maximal (€)<input id="manager-claim" type="number" min="0" max="10000000" value="${e.policy.claimLimit}" required></label><label for="manager-reinsurance">Rückversicherungsquote maximal (%)<input id="manager-reinsurance" type="number" min="0" max="90" value="${Math.round(e.policy.reinsuranceShare * 100)}" required></label><label class="check-label"><input id="manager-renew-reinsurance" type="checkbox" ${e.policy.renewReinsurance ? 'checked' : ''} ${!e.areas.includes('reinsurance') ? 'disabled' : ''}> Rückversicherung vor Ablauf erneuern lassen</label>` : ''}
      ${owner === 'insurance' && e.rank === 'director' ? `<div><h3 class="policy-heading">Liquidität für Schäden und Wiederanlage</h3><p class="sheet-note">Verkäufe und Käufe erledigen Mitarbeiter für Investments innerhalb deiner Führungskette. Erst nach dem Verkauf kann die Auszahlung weiterlaufen.</p></div><label class="check-label"><input id="ceo-claim-funding" type="checkbox" ${e.policy.autoClaimFunding ? 'checked' : ''}> Anlagen für freigegebene Schadenzahlungen verkaufen lassen</label><label for="ceo-sale-limit">Gesamter Anlagenwert je Schaden maximal (€)<input id="ceo-sale-limit" type="number" min="0" max="10000000" step="1" value="${e.policy.claimSaleLimit}" required></label><label for="ceo-sale-scope">Erlaubte Anlagenverkäufe<select id="ceo-sale-scope">${options([['bonds', 'Nur Anleihen'], ['all', 'Auch Immobilien und Projekte']], e.policy.saleScope)}</select></label><label for="ceo-cash-reserve">Kassenpuffer nach Auszahlung oder Wiederanlage (€)<input id="ceo-cash-reserve" type="number" min="0" max="10000000" step="1" value="${e.policy.liquidityReserve}" required></label><label class="check-label"><input id="ceo-auto-reinvest" type="checkbox" ${e.policy.autoReinvest ? 'checked' : ''}> Überschüssige Liquidität in Nordbund-Anleihen zu je 10.000 € wieder anlegen lassen</label><p class="sheet-note">Ausstehende Schäden, Kassenpuffer, Investmentbudget und Solvenzlimits bleiben berücksichtigt. Wiederanlage ersetzt den festen monatlichen Investmentauftrag.</p>` : ''}
      <p class="sheet-note">Eine Führungskraft ersetzt keine Sachbearbeiter: Sie braucht zugeordnete Mitarbeiter. ${owner === 'bank' ? 'Risiko- und Margenregeln steuern Ablehnung oder Vorlage. Ein zu hoher Kreditbetrag oder fehlendes Kapital bleiben bei dir; Liquidität und Kapital werden erneut geprüft.' : 'Oberhalb deiner Grenzen werden Fälle zu dir eskaliert.'} Du kannst einzelne Vorgänge jederzeit zur Chefsache machen.</p>${formError}<button class="primary-button" type="submit">Führungsauftrag speichern</button></form>` : ''}
    ${section('Fortbilden und entwickeln')}${e.training ? `<p class="warning">${COURSES[e.training.courseId].name} · noch ${Math.ceil(e.training.remaining)} Spielstunden. Währenddessen ruhen eigene Aufgaben und die von dieser Führungskraft betreute Arbeit.</p>` : `<div class="strategy-list">${Object.entries(COURSES).map(([key, course]) => `<article class="strategy-detail"><h3>${course.name}</h3><p>${eur(course.cost)} · ${course.hours} Spielstunden · bis zu +${course.gain} ${SKILLS[key]}<br>Danach dauerhaft +${Math.round(course.raise * 100)} % Gehalt.</p>${button('Fortbildung beginnen', 'work-train', 'soft-button full', `data-owner="${owner}" data-id="${id}" data-course="${key}" ${e.skills[key] >= 100 || available(state, owner) < course.cost ? 'disabled' : ''}`)}</article>`).join('')}</div>`}
    ${e.rank !== 'director' ? `<p class="sheet-note">Beförderung zur ${e.rank === 'employee' ? 'Teamleitung: mindestens 35 Führungspunkte, Gehalt +65 %' : 'Geschäftsleitung: mindestens 65 Führungspunkte, Gehalt +80 %'}. Drei neue Monatsgehälter müssen bereitliegen. Eine Beförderung beendet eigene Sachbearbeitung und setzt die Berichtslinie zurück auf dich.</p>${button('Diese Person befördern', 'work-promote', 'soft-button full', `data-owner="${owner}" data-id="${id}" ${e.training || e.skills.leadership < (e.rank === 'employee' ? 35 : 65) ? 'disabled' : ''}`)}` : ''}
    ${button('Beschäftigung beenden', 'work-dismiss', 'soft-button full danger', `data-owner="${owner}" data-id="${id}"`)}${button('Zurück zur Organisation', 'workforce', 'text-button full', `data-owner="${owner}"`)}`, '', `employee:${owner}:${id}`);
  refreshTariffPreview();
}
function workTaskSheet(owner, id) {
  const c = state.operations.companies[owner], task = c.tasks.find(t => t.id === id); if (!task) return workdeskSheet(owner);
  const worker = c.staff.find(e => e.id === task.assignee);
  const free = c.staff.filter(e => e.rank === 'employee' && e.parentId === null && !e.training && e.areas.includes(departmentFor(task)) && !c.tasks.some(t => t.status === 'working' && t.assignee === e.id));
  const details = task.kind === 'campaign' ? `${task.budget} € Gesamtbudget · ${task.months} Monate · ${ { local: 'Lokal', search: 'Suchwerbung', broker: 'Makler' }[task.channel]} · ≈ ${numbers[1].format(campaignForecast(task.budget, task.channel, task.quality))} Anfragen erwartet` : task.kind === 'policy' || task.kind === 'renewal' ? insuranceTaskProfile(task) : ['loan', 'board_loan'].includes(task.kind) ? `${eur(task.amount)} · ${task.term} Monate · geschätztes Ausfallrisiko ${pct(task.risk)} p. a.` : `${eur(task.amount)} Kundeneinlage · Geld bleibt eine Verbindlichkeit der Bank`;
  const claim = c.claims.find(claim => claim.id === task.claimId);
  const extended = task.kind === 'prospect' ? 'Interessent kontaktieren und beraten. Ein gewonnener Kunde wird anschließend als eigener Vertragsvorgang weitergereicht.' : claim ? `${eur(claim.amount)} Nettoschaden bereits reserviert. ${task.kind === 'claim_pay' ? 'Die Prüfung ist abgeschlossen. Erst dieser Schritt überweist Geld; er ist kein neuer Schadenaufwand.' : 'Unterlagen prüfen und die gedeckte Summe feststellen. Die spätere Auszahlung ist ein separater Arbeitsbereich.'}` : task.kind === 'investment' ? 'Anlageauftrag mit echtem Kapitaleinsatz. Der Kauf wird erst nach dieser Entscheidung ausgeführt.' : task.kind === 'asset_sale' ? 'Die Geschäftsleitung hat einen Anlagenverkauf zur Finanzierung eines freigegebenen Schadens beauftragt. Nach dem tatsächlichen Verkauf prüft das Team die Auszahlung erneut.' : task.kind === 'reinsurance' ? 'Rückversicherung für zwölf Monate verhandeln. Die laufende Prämie richtet sich nach dem versicherten Schadenrisiko.' : task.kind === 'support' ? esc(task.issue) : details;
  openSheet(esc(task.name), `<span class="eyebrow">${NAMES[owner]} · ${taskNames[task.kind]}</span><p class="sheet-note">${extended}</p>${worker ? `<p class="sheet-note">${esc(worker.name)} ${task.status === 'working' ? `bearbeitet den Vorgang · noch ${Math.ceil(task.remaining)} Spielstunden` : `hat den Vorgang vorbereitet · eingeschätztes Bereichswissen ${assessedValue(owner, worker, assessEmployee(state, owner, worker), 'knowledge', departmentFor(task))}`}.</p>` : ''}
    ${task.ownerHeld ? `<p class="warning">Dieser Vorgang bleibt bei dir, bis du ihn ausdrücklich zurückgibst.</p>${button('An die Organisation zurückgeben', 'work-release', 'soft-button full', `data-owner="${owner}" data-id="${id}"`)}` : `${task.escalated ? `<p class="warning">${esc(task.escalationReason)} Das Team prüft jede Spielstunde erneut, ob es übernehmen darf.</p>` : ''}${task.status !== 'working' ? button('Diesen Vorgang bei mir behalten', 'work-take', 'soft-button full', `data-owner="${owner}" data-id="${id}"`) : ''}`}
    ${task.status === 'working' ? `${button('Zur Chefsache machen und selbst bearbeiten', 'work-take', 'primary-button', `data-owner="${owner}" data-id="${id}"`)}<p class="sheet-note">Du greifst damit ausdrücklich in die Aufgabenverteilung deiner Führungskraft ein. Der Mitarbeiter wird wieder frei.</p>` : `<form id="work-task-form" class="strategy-form" data-owner="${owner}" data-id="${id}">
      ${['policy', 'renewal'].includes(task.kind) ? `<label for="work-price">Angebotene Prämie vor SB-Nachlass (% des Basistarifs)<input id="work-price" type="number" min="80" max="160" value="${Math.round(task.price * 100)}" required></label><label for="work-deductible">Selbstbehalt<select id="work-deductible">${options([[0, 'Keiner'], [500, '500 € · 10 Prozentpunkte günstiger']], 0)}</select></label>` : ''}
      ${['loan', 'board_loan'].includes(task.kind) ? `<label class="check-label"><input id="work-secured" type="checkbox"> Zusätzliche Sicherheiten verlangen · Zins 0,4 Prozentpunkte günstiger</label>` : ''}
      ${task.kind === 'account' ? `<label for="work-rate">Vereinbarter Einlagenzins (% p. a.)<input id="work-rate" type="number" min="0" max="8" step="0.01" value="${+(task.rate * 100).toFixed(2)}" required></label>` : ''}
      ${task.kind === 'reinsurance' ? `<label for="work-cover">Rückversicherungsquote (%)<input id="work-cover" type="number" min="0" max="90" value="${Math.round(task.share * 100)}" required></label>` : ''}
      ${task.kind === 'claim_review' ? '<label class="check-label"><input id="work-verify" type="checkbox" checked> Belege und Deckung prüfen. Gute Fachkenntnis verhindert überhöhte Freigaben.</label>' : ''}
      <div class="panel" id="work-quote-preview"></div>${formError}<button class="primary-button" type="submit">${{ campaign: 'Kampagne jetzt starten und bezahlen', renewal: 'Vertrag zu diesen Konditionen verlängern', prospect: 'Kundenkontakt übernehmen', claim_review: 'Schaden prüfen und Auszahlung freigeben', claim_pay: 'Reservierten Schaden auszahlen', investment: 'Investment ausführen', asset_sale: 'Anlage jetzt verkaufen', reinsurance: 'Rückversicherungsvertrag abschließen', support: 'Kundenanliegen bearbeiten' }[task.kind] || 'Vertrag abschließen'}</button></form>
      ${free.length ? `${section('Einen Mitarbeiter beauftragen')}<form id="work-assign-form" class="strategy-form" data-owner="${owner}" data-id="${id}"><label for="work-assignee">Freie Mitarbeiter ohne Teamleitung<select id="work-assignee">${options(free.map(e => [e.id, `${e.name} · ${abilityText(assessEmployee(state, owner, e).knowledge[departmentFor(task)])} Bereichswissen`]), free[0].id)}</select></label>${formError}<button class="soft-button full" type="submit">Zur Bearbeitung zuweisen</button></form>` : '<p class="sheet-note">Mitarbeiter mit Teamleitung erhalten ihre Aufträge über die Organisation. Freie Mitarbeiter ohne Teamleitung kannst du hier einzeln beauftragen.</p>'}
      ${button(task.kind === 'campaign' ? 'Kampagnenplan verwerfen' : task.kind === 'renewal' ? 'Vertrag auslaufen lassen' : task.kind === 'claim_review' ? 'Unterlagen nachfordern' : task.kind === 'claim_pay' ? 'Auszahlung zurückstellen' : 'Anfrage ablehnen', 'work-reject', 'soft-button full danger', `data-owner="${owner}" data-id="${id}"`)}`}
    ${button('Zurück zum Schreibtisch', 'workdesk', 'text-button full', `data-owner="${owner}"`)}`, '', `task:${owner}:${id}`);
  $('#sheet').dataset.workScreen = 'task'; $('#sheet').dataset.workOwner = owner; $('#sheet').dataset.workId = id; $('#sheet').dataset.workKey = workTaskKey(task);
  refreshWorkPreview();
}
function workValues() { return { ...($('#work-price') ? { price: +$('#work-price').value / 100, deductible: +$('#work-deductible').value } : {}), ...($('#work-secured') ? { secured: $('#work-secured').checked } : {}), ...($('#work-rate') ? { rate: +$('#work-rate').value / 100 } : {}), ...($('#work-cover') ? { share: +$('#work-cover').value / 100 } : {}), ...($('#work-verify') ? { verify: $('#work-verify').checked } : {}) }; }
function refreshWorkPreview() {
  const form = $('#work-task-form'); if (!form) return;
  try {
    const preview = taskPreview(state, form.dataset.owner, +form.dataset.id, workValues());
    $('#work-quote-preview').innerHTML = `${preview.premium ? row('Jahresprämie', eur(preview.premium)) : ''}${$('#work-price') ? row('Effektive Prämie', pct(effectivePremium(+$('#work-price').value / 100, +$('#work-deductible').value))) : ''}${preview.payment ? row('Tatsächliche Auszahlung', eur(preview.payment)) : ''}${preview.cost ? row('Kapitaleinsatz inkl. Kaufkosten', eur(preview.cost)) : ''}${preview.proceeds ? row('Verkaufserlös nach Kosten', eur(preview.proceeds)) : ''}${preview.rate ? row('Vereinbarter Zins', pct(preview.rate, 2)) : ''}${preview.margin !== undefined ? `${row('Ausfallrisiko nach Prüfung und Sicherheiten', pct(preview.assessedRisk, 2))}${row('Sicherheitenquote', pct(preview.collateral, 0))}${row('Erwarteter Kreditverlust / Jahr', pct(preview.expectedLoss, 2))}${row('Marge vor weiteren Kosten', `${numbers[2].format(preview.margin * 100)} Prozentpunkte p. a.`)}<p class="sheet-note">Kreditzins abzüglich erwartetem Verlust nach Sicherheiten; vor Refinanzierung, Betriebskosten und Steuern. Bei Firmenkrediten mit der oberen Risikoschätzung gerechnet.</p>` : ''}${preview.solvency ? row('Solvenz nach Abschluss', pct(preview.solvency, 0)) : ''}${preview.capitalRatio ? row('Kapitalquote nach Abschluss', pct(preview.capitalRatio)) : ''}${preview.blocked ? `<p class="sheet-note negative">${preview.blocked}</p>` : ''}`;
  } catch (error) { $('#work-quote-preview').textContent = error.message; }
}
function marketingSheet(owner) {
  const c = state.operations.companies[owner];
  openSheet(`${NAMES[owner]} · Marketing`, `${workNav(owner)}<p class="sheet-note">Du legst Kanal, Zielgruppe, Gesamtbudget und Laufzeit selbst fest. Ein Auftrag kostet zunächst nichts. Erst beim Kampagnenstart wird das gesamte Budget einmal bezahlt; Kontakte treffen über die Laufzeit ein. Sie müssen anschließend einzeln zu Verträgen werden.</p>
    <form id="campaign-form" class="strategy-form" data-owner="${owner}"><label for="campaign-channel">Kanal<select id="campaign-channel">${options([['local', 'Lokale Werbung · günstige Kontakte'], ['search', 'Suchwerbung'], ['broker', 'Maklernetzwerk · teurere Kontakte']], 'local')}</select></label>
    <label for="campaign-budget">Gesamtbudget (€)<input id="campaign-budget" type="number" min="20" max="5000" step="1" value="${Math.max(20, Math.min(5000, state[owner].policy.marketing || 50))}" required></label>
    <label for="campaign-months">Laufzeit<select id="campaign-months">${options([[1, '1 Monat'], [3, '3 Monate']], 1)}</select></label>
    ${owner === 'insurance' ? `<label for="campaign-segment">Zielgruppe<select id="campaign-segment">${options([[-1, 'Gemischt'], ...LINES.map((line, i) => [i, line.name])], -1)}</select></label>` : ''}
    <p class="sheet-note" id="campaign-forecast"></p>${formError}<button class="primary-button" type="submit">Kampagnenauftrag anlegen</button></form>
    ${section('Deine Kampagnen')}<div class="strategy-list">${c.campaigns.length ? c.campaigns.map(campaign => `<article class="strategy-detail"><h3>${{ local: 'Lokale Werbung', search: 'Suchwerbung', broker: 'Maklernetzwerk' }[campaign.channel]}</h3><p>${eur(campaign.budget)} bereits bezahlt · ${Math.ceil(campaign.remaining / 24)} Spieltage verbleibend<br>≈ ${numbers[1].format(campaign.totalLeads)} Kontakte über die gesamte Laufzeit erwartet</p></article>`).join('') : '<p class="sheet-note">Keine Kampagne gestartet. Ohne deinen Start oder einen delegierten Marketingauftrag wird kein Werbebudget ausgegeben.</p>'}</div>`);
  refreshCampaignForecast();
}
function refreshCampaignForecast() { if ($('#campaign-forecast')) $('#campaign-forecast').textContent = `Bei eigener Umsetzung ≈ ${numbers[1].format(campaignForecast(+$('#campaign-budget').value || 0, $('#campaign-channel').value))} Anfragen insgesamt erwartet. Fachkräfte mit guten Vertriebsfähigkeiten verbessern die Reichweite. Erwartungswert, keine Abschlussgarantie.`; }
function workContractsSheet(owner) {
  const c = state.operations.companies[owner], active = c.contracts.filter(t => t.status === 'active');
  openSheet(`${NAMES[owner]} · Einzelverträge`, `${workNav(owner)}<p class="sheet-note">Bestehende Konditionen bleiben vertraglich gebunden. Versicherungsverträge kannst du einzeln zur Verlängerung auf deinen Schreibtisch holen. Bei großen älteren Spielständen bleibt ein Teil des bisherigen Bestands zusammengefasst; er wird nicht doppelt gezählt.</p>
    <div class="panel">${row('Einzeln geführte aktive Verträge', num(active.length))}</div><div class="strategy-list">${active.slice(0, 60).map(contract => {
      const loan = owner === 'bank' ? state.bank.loans.find(l => l.operationId === contract.id) : null;
      return `<article class="strategy-detail"><h3>${esc(contract.name)}</h3><p>${contract.kind === 'policy' ? `${LINES[contract.line].name} · ${eur(contract.premium)}/Jahr · ${eur(contract.deductible)} Selbstbehalt<br>Verlängerung in ${Math.max(0, Math.ceil((contract.nextRenewal - state.hour) / 24))} Spieltagen` : `${contract.kind === 'account' ? 'Einlage' : 'Kredit'} · ${eur(loan?.amount ?? contract.amount)} · ${pct(contract.rate)} p. a.`}</p>${contract.kind === 'policy' ? button(c.tasks.some(t => t.contractId === contract.id) ? 'Verlängerung liegt auf dem Schreibtisch' : 'Verlängerung selbst bearbeiten', 'work-renew', 'soft-button full', `data-owner="${owner}" data-id="${contract.id}" ${c.tasks.some(t => t.contractId === contract.id) ? 'disabled' : ''}`) : ''}</article>`;
    }).join('')}</div>${active.length > 60 ? `<p class="sheet-note">Die ersten 60 von ${num(active.length)} aktiven Verträgen werden angezeigt. Anstehende Verlängerungen aller Verträge erscheinen auf deinem Schreibtisch.</p>` : ''}`);
}
function workInvestmentsSheet(owner) {
  const c = state.operations.companies[owner], pending = c.tasks.find(task => task.kind === 'investment');
  openSheet(`${NAMES[owner]} · Investments`, `${workNav(owner)}<p class="sheet-note">Du kannst einen Investmentauftrag selbst ausführen, einem Mitarbeiter zuweisen oder durch eine Teamleitung freigeben lassen. Kapitaleinsatz und Puffer werden beim tatsächlichen Kauf geprüft.</p><div class="panel">${row('Frei verfügbares Kapital', eur(available(state, owner)))}</div>${pending ? button('Offenen Investmentauftrag bearbeiten', 'work-task', 'primary-button', `data-owner="${owner}" data-id="${pending.id}"`) : `<form id="work-investment-form" class="strategy-form" data-owner="${owner}"><label for="work-investment-offer">Anlage<select id="work-investment-offer">${options(quotes(state).map(q => [q.id, `${q.name} · ${q.type === 'bond' ? pct(q.yield) : eur(q.price)}`]), 'bund')}</select></label><label for="work-investment-face">Bei Anleihen: Nennwert (€)<input id="work-investment-face" type="number" min="10000" max="1000000000" step="10000" value="10000" required></label><p class="sheet-note">Immobilien und Projekte werden als ganzes Objekt gekauft. Ein angelegter Auftrag bewegt noch kein Geld.</p>${formError}<button class="primary-button" type="submit">Investmentauftrag anlegen</button></form>`}${portfolio(owner)}`);
}
function workReinsuranceSheet() {
  const c = state.operations.companies.insurance, pending = c.tasks.find(task => task.kind === 'reinsurance');
  openSheet('Versicherung · Rückversicherung', `${workNav('insurance')}<p class="sheet-note">Der Regler in der Versicherungsansicht ist dein Angebotsentwurf. Erst ein abgeschlossener Vertrag schützt tatsächlich vor neuen Schäden. Die Deckung endet nach zwölf Monaten; ein neues Angebot liegt einen Monat vorher auf dem Schreibtisch. Eine beauftragte Führungskraft kann die Erneuerung durch ihr Team erledigen lassen.</p><div class="panel">${row('Aktuell vertraglich gedeckt', pct(reinsuranceCover(state), 0))}${row('Laufende Jahresprämie erwartet', eur(insuranceStats(state).reinsurance))}${row('Vertragsende', c.reinsurance ? dateLabel(c.reinsurance.expires) : 'Kein Vertrag abgeschlossen')}</div>${pending ? button('Offenen Rückversicherungsauftrag bearbeiten', 'work-task', 'primary-button', 'data-owner="insurance" data-id="' + pending.id + '"') : `<form id="work-reinsurance-form" class="strategy-form" data-owner="insurance"><label for="work-reinsurance-share">Gewünschte Quote (%)<input id="work-reinsurance-share" type="number" min="0" max="90" value="${Math.round(state.insurance.policy.reinsurance * 100)}" required></label>${formError}<button class="primary-button" type="submit">Rückversicherung verhandeln lassen</button></form>`}`);
}
function distributionValues() {
  return { enabled: $('#distribution-enabled').checked, everyMonths: +$('#distribution-frequency').value, mode: $('#distribution-mode').value, value: +$('#distribution-value').value, minCash: +$('#distribution-cash').value, ...($('#distribution-capital') ? { minCapital: +$('#distribution-capital').value / 100, minLiquidity: +$('#distribution-liquidity').value / 100 } : {}), ...($('#distribution-solvency') ? { minSolvency: +$('#distribution-solvency').value / 100 } : {}) };
}
function distributionSheet(source = 'holding') {
  const rule = state.distributions[source], stats = distributionStats(state, source);
  openSheet('Regelmäßige Ausschüttungen', `<p class="sheet-note">Ein gespeicherter Auftrag wird am Monatsende ausgeführt, auch offline und ohne Personal. Zuerst zahlen Bank und Versicherung an die Holding, danach zahlt die Holding an dich. Geld wird nur innerhalb der gesetzten Puffer überwiesen.</p><label class="distribution-source" for="distribution-source">Ausschüttendes Unternehmen<select id="distribution-source">${options([['bank', 'Bank → Holding'], ['insurance', 'Versicherung → Holding'], ['holding', 'Holding → Privat']], source)}</select></label>
    <div class="panel">${row('Aktueller Plan', rule.enabled ? 'Aktiv' : 'Aus')}${source === 'bank' && !rule.enabled && state.management.policy.autoDividend ? row('Bisherige Vorstandsautomatik', '50 % des Bankgewinns') : ''}${row('Letzte Bruttoausschüttung', eur(rule.lastPaid))}${row('Netto beim Empfänger', eur(rule.lastPaid * (1 - stats.tax)))}${row('Bisheriges Periodenergebnis', signed(rule.periodProfit))}${row('Nächster Termin', `In ${stats.remainingMonths} Monatsabschlüssen`)}</div>
    <form id="distribution-form" class="strategy-form" data-owner="${source}"><label class="check-label"><input id="distribution-enabled" type="checkbox" ${rule.enabled ? 'checked' : ''}> Regelmäßig ausschütten</label>
      <label for="distribution-frequency">Turnus<select id="distribution-frequency">${options([[1, 'Monatlich'], [3, 'Alle 3 Monate'], [12, 'Jährlich']], rule.everyMonths)}</select></label>
      <label for="distribution-mode">Berechnungsart<select id="distribution-mode">${options([['profit', 'Prozent des Periodenergebnisses'], ['cash', 'Prozent der frei verfügbaren Kasse'], ['fixed', 'Fester Bruttobetrag in Euro']], rule.mode)}</select></label>
      <label for="distribution-value"><span id="distribution-value-label">${rule.mode === 'fixed' ? 'Bruttobetrag (€)' : 'Anteil (%)'}</span><input id="distribution-value" type="number" min="0" max="${rule.mode === 'fixed' ? 1e9 : 100}" step="0.1" value="${rule.value}" required></label>
      <label for="distribution-cash">Zusätzliche Mindestkasse im Unternehmen (€)<input id="distribution-cash" type="number" min="0" max="1000000000" step="1" value="${rule.minCash}" required></label>
      ${source === 'bank' ? `<label for="distribution-capital">Kapitalquote danach mindestens (%)<input id="distribution-capital" type="number" min="14" max="50" step="0.1" value="${+(rule.minCapital * 100).toFixed(2)}" required></label><label for="distribution-liquidity">Liquidität danach mindestens (%)<input id="distribution-liquidity" type="number" min="100" max="300" step="0.1" value="${Math.round(rule.minLiquidity * 100)}" required></label>` : source === 'insurance' ? `<label for="distribution-solvency">Solvenz danach mindestens (%)<input id="distribution-solvency" type="number" min="150" max="500" step="0.1" value="${Math.round(rule.minSolvency * 100)}" required></label>` : ''}
      <div class="panel" id="distribution-preview"></div><p class="sheet-note">${source === 'holding' ? 'Das Periodenergebnis der Holding enthält hier auch netto erhaltene Ausschüttungen der Töchter. Ein bestehender Kreditpuffer bleibt zusätzlich geschützt.' : 'Basis beim Ergebnis-Modus ist der Gewinn nach Unternehmenssteuer für den gewählten Zeitraum.'} Bei fehlendem Spielraum wird weniger oder nichts ausgeschüttet; der Rest wird nicht als Schuld nachgeholt. Änderungen starten den Turnus und die Ergebnissammlung neu. ${source === 'bank' ? 'Dieser Plan ersetzt die bisherige 50-%-Automatik des Finanzvorstands.' : ''}</p>${formError}<button class="primary-button" type="submit">Ausschüttungsplan speichern</button></form>`);
  refreshDistributionPreview();
}
function refreshDistributionPreview() {
  const form = $('#distribution-form'); if (!form) return;
  const values = distributionValues(), source = form.dataset.owner;
  $('#distribution-value-label').textContent = values.mode === 'fixed' ? 'Bruttobetrag (€)' : 'Anteil (%)';
  $('#distribution-value').max = values.mode === 'fixed' ? 1e9 : 100;
  const simulated = { ...state, distributions: { ...state.distributions, [source]: { ...state.distributions[source], ...values } } };
  const stats = distributionStats(simulated, source);
  const base = values.mode === 'cash' ? stats.free : Math.max(0, state.distributions[source].periodProfit);
  const gross = Math.floor(Math.max(0, Math.min(stats.free, values.mode === 'fixed' ? values.value : base * values.value / 100)));
  $('#distribution-preview').innerHTML = `${row('Innerhalb dieser Puffer verfügbar', eur(stats.free))}${row('Ausschüttungssteuer im Spiel', pct(stats.tax, 0))}${row('Netto bei Ausführung mit heutigem Stand', eur(gross * (1 - stats.tax)))}`;
}
const options = (entries, value) => entries.map(([id, text]) => `<option value="${esc(id)}" ${String(value) === String(id) ? 'selected' : ''}>${esc(text)}</option>`).join('');
const formError = '<p class="form-error" role="alert"></p>';
function privateSheet() {
  const life = careerStats(state);
  const personal = personalStats(state);
  const milestoneLabels = { founder: 'Holding gegründet', banker: 'Bank gegründet', team: 'Führungsteam aufgebaut', runway: 'Sechs Monate Sicherheit', independent: 'Job aufgegeben', home: 'Eigenes Zuhause', freedom: 'Finanziell unabhängig', qualification: 'Erste persönliche Fortbildung', jobChange: 'Erster Karriereschritt', payRise: 'Erste Gehaltserhöhung' };
  openSheet('Dein Leben', `<div class="balance-value">${eur(equity(state, 'private'))}</div><p class="sheet-note">Dein Kapital soll dir Freiheit ermöglichen. Ausschüttungen und tatsächlich gezahltes Holdinggehalt verbinden den Konzernerfolg mit deinem Privatleben.</p>
    <div class="panel">${row('Private Kasse', eur(state.entities.private.cash))}${row('Lebenshaltung / Monat', eur(life.costs))}${row('Reserve ohne Einkommen', `${numbers[1].format(life.runway)} Monate`)}${row('Eigenes Einkommen / Monat', eur(life.independentIncome))}${row('Aktuelles Jobeinkommen / Monat', eur(state.jobIncome))}</div>
    ${button('Bilanz & Geldflüsse öffnen', 'report', 'soft-button full', 'data-owner="private"')}
    <p class="sheet-note">Eigenes Einkommen: Durchschnitt der letzten ${state.career.incomeHistory.length || 0} abgeschlossenen Monate aus Anlagen, Holdinggehalt und Netto-Ausschüttungen nach gebuchter Einkommensteuer. Job und Anlagenverkäufe zählen nicht. Das ist ein Rückblick, keine Einkommensgarantie.</p>
    ${section('Beruf & Gehalt')}<button class="strategy-card personal-entry" data-action="personal"><span class="eyebrow">Deine persönliche Entwicklung</span><strong>${personal.job.name} · ${eur(state.jobIncome)}/Mon.</strong><span>Stelle wechseln, Fähigkeiten entwickeln und mehr Gehalt verhandeln ${icon('arrow')}</span></button>
    ${section('Dein nächstes Ziel')}<form id="life-form" class="strategy-form">
      <label for="life-goal">Persönliches Ziel<select id="life-goal">${options(Object.entries(LIFE_GOALS), state.career.goal)}</select></label>
      <label for="life-job">Deine Arbeitszeit<select id="life-job">${options(personalWorkOptions(), state.career.job)}</select></label>
      <label for="life-style">Lebensstandard<select id="life-style">${options(LIFESTYLES.map((l, i) => [i, `${l.name} · ${eur(l.cost)}/Monat`]), state.career.lifestyle)}</select></label>
      ${state.entities.holding.founded ? `<label for="life-salary">Dein Holdinggehalt / Monat (€)<input id="life-salary" type="number" inputmode="numeric" min="0" max="10000" step="1" value="${state.salary}" required></label>` : ''}
      <p class="sheet-note">Besser bezahlte Stellen und Fortbildungen findest du unter Beruf & Gehalt. Dein erreichtes Vollzeitgehalt bleibt beim Wechsel der Arbeitszeit erhalten. Die Holding zahlt dein Gehalt nur aus vorhandener Kasse. Ein Zuhause kostet zusätzlich 250 €/Monat. Finanzielle Unabhängigkeit: sechs Monate in Folge gedeckte Lebenshaltung, sechs Monate Reserve und kein Job.</p>${formError}<button class="primary-button" type="submit">Lebensplanung übernehmen ${icon('arrow')}</button>
    </form>
    ${section('Dein Zuhause')}<div class="strategy-detail"><h3>${life.ownsHome ? 'Du bist angekommen.' : 'Ein Ort, der dir gehört.'}</h3><p>${life.ownsHome ? 'Dein Zuhause zählt zum Privatvermögen. Es bringt keine Mieteinnahmen und kann über dein Portfolio wieder verkauft werden.' : `${eur(life.homePrice)} Kaufpreis plus 2,5 % Kaufkosten. Du bindest Privatkapital und verpflichtest dich zu 250 € zusätzlichen laufenden Kosten pro Monat.`}</p>${!life.ownsHome ? button(`Zuhause kaufen · ${eur(life.homePrice * 1.025)}`, 'buy-home', 'soft-button full', state.entities.private.cash < life.homePrice * 1.025 ? 'disabled' : '') : ''}</div>
    ${section('Deine Geschichte')}<div class="milestone-list">${Object.entries(milestoneLabels).map(([id, text]) => `<span class="${state.career.milestones.includes(id) ? 'completed' : ''}">${state.career.milestones.includes(id) ? '✓' : '○'} ${text}</span>`).join('')}</div>
    <div class="quick-actions">${button(state.entities.holding.founded ? 'In Holding einzahlen' : 'Holding gründen', state.entities.holding.founded ? 'transfer' : 'nav', 'soft-button', 'data-from="private" data-to="holding" data-view="holding"')}${button('Privat investieren', 'go-market', 'soft-button', 'data-owner="private"')}</div>${portfolio('private')}`);
}
function personalWorkOptions() {
  const salary = state.career.development.salary;
  return [['full', `Vollzeit · ${eur(salary)}/Monat`], ['part', `Teilzeit · ${eur(salary / 2)}/Monat`], ['independent', 'Job aufgeben · 0 €/Monat']];
}
const personalNav = () => `<div class="quick-actions work-nav">${button('Dein Leben', 'private', 'soft-button')}${button('Beruf & Gehalt', 'personal', 'soft-button')}${button('Stellen', 'personal-jobs', 'soft-button')}${button('Fortbildung', 'personal-courses', 'soft-button')}</div>`;
const courseGains = course => Object.entries(course.gains).map(([key, gain]) => `+${numbers[1].format(gain)} ${PERSONAL_SKILLS[key]}`).join(' · ');
const trainingBlock = () => `<div class="strategy-detail personal-training"><h3>Deine laufende Fortbildung</h3><p id="personal-training-status" role="status"></p><progress id="personal-training-progress" max="1" value="0" aria-label="Fortbildungsfortschritt" hidden></progress></div>`;
function personalSheet() {
  const stats = personalStats(state), d = state.career.development;
  openSheet('Beruf & Gehalt', `${personalNav()}<p class="sheet-note">Investiere in dich selbst. Berufserfahrung und Fähigkeiten öffnen dir neue Stellen und schaffen Spielraum für dein nächstes Gehaltsgespräch.</p>
    <div class="strategy-detail personal-job"><span class="eyebrow">${state.career.job === 'independent' ? 'Dein bisheriger Beruf' : 'Deine aktuelle Stelle'}</span><h3>${stats.job.name}</h3><p>${stats.job.employer} · externer Arbeitgeber</p><strong id="personal-income" class="personal-income"></strong><small>pro Spielmonat vor Spielsteuer · zusätzlich zum Holdinggehalt</small></div>
    <div class="panel">${row('Berufserfahrung (Vollzeitäquivalent)', '<span id="personal-experience"></span>')}${row('Vollzeitgehalt deiner Stelle', '<span id="personal-salary"></span>')}${row('Private Kasse', '<span id="personal-cash"></span>')}</div>
    ${section('Deine Fähigkeiten')}<div class="personal-skills">${Object.entries(PERSONAL_SKILLS).map(([key, name]) => `<div><span>${name}</span><b data-personal-skill="${key}">${numbers[1].format(d.skills[key])}/100</b><meter min="0" max="100" value="${d.skills[key]}" data-personal-meter="${key}" aria-label="${name}"></meter></div>`).join('')}</div><p class="sheet-note">Im Job wächst die passende Fähigkeit um 0,5 Punkte pro Vollzeitmonat. Teilzeit bringt die halbe Berufserfahrung, dafür lernst du in Fortbildungen schneller.</p>
    ${section('Dein nächstes Gehaltsgespräch')}<div class="strategy-detail"><h3>Deine Entwicklung zahlt sich aus</h3><p id="personal-negotiation-reason"></p>${button('Gehalt verhandeln', 'personal-negotiate', 'soft-button full')}<p>Erstes Gespräch nach drei Monaten in der Stelle, danach frühestens alle sechs Monate. Fähigkeiten und Erfahrung ermöglichen bis zu 25 % über dem Einstiegsgehalt. Ein Stellenwechsel beginnt beim angezeigten Einstiegsgehalt.</p></div>
    ${section('Deine nächsten Schritte')}${trainingBlock()}<div class="quick-actions">${button('Stellen entdecken', 'personal-jobs', 'soft-button')}${button('Fortbildung wählen', 'personal-courses', 'soft-button')}</div>
    ${section('Zeit für deine Entwicklung')}<form id="personal-mode-form" class="strategy-form"><label for="personal-mode">Deine Arbeitszeit<select id="personal-mode">${options(personalWorkOptions(), state.career.job)}</select></label><p class="sheet-note">Vollzeit: normales Lerntempo. Teilzeit: 1,5-faches Lerntempo bei halbem Jobeinkommen. Ohne Job: doppeltes Lerntempo und keine neue Berufserfahrung. Dein erreichtes Gehaltsniveau bleibt erhalten.</p>${formError}<button class="primary-button" type="submit">Arbeitszeit übernehmen</button></form>`);
  refreshPersonalSheet();
}
function personalJobsSheet() {
  openSheet('Deine Stellenmöglichkeiten', `${personalNav()}<p class="sheet-note">Diese Stellen warten auf deine Qualifikation. Alle Gehälter gelten pro Spielmonat vor Spielsteuer. Teilzeit halbiert das Einstiegsgehalt. Ohne Job steigst du mit der Annahme in Vollzeit ein. Die Stelle wirkt sofort; dein bisheriges Einkommen wird zeitanteilig abgerechnet.</p><div class="strategy-list">${jobOpportunities(state).map(job => `<article class="strategy-detail personal-offer" data-personal-job="${job.id}"><span class="eyebrow">${job.employer}</span><div class="strategy-heading"><h3>${job.name}</h3><b>${eur(job.salary)}</b></div><p>Einstiegsgehalt bei Vollzeit · Schwerpunkt ${PERSONAL_SKILLS[job.focus]}</p><p>Voraussetzungen: ${[`${job.months} Monate Berufserfahrung`, ...Object.entries(job.skills).map(([key, value]) => `${PERSONAL_SKILLS[key]} ${value}/100`)].join(' · ')}</p><p class="personal-job-reason"></p>${button('Stelle annehmen', 'personal-job', 'soft-button full', `data-id="${job.id}"`)}</article>`).join('')}</div>${formError}`);
  refreshPersonalSheet();
}
function personalCoursesSheet() {
  openSheet('Deine Fortbildung', `${personalNav()}<p class="sheet-note">Diese Kurse entwickeln dich persönlich. Du bezahlst sie einmalig aus deiner privaten Kasse. Dein Job läuft weiter. Ein Kurs zur Zeit; Wiederholungen sind bis zu 100 Fähigkeitspunkten möglich. Fortschritt läuft auch offline und stoppt bei Spielpause.</p><div class="panel">${row('Private Kasse', '<span id="personal-cash"></span>')}</div>${trainingBlock()}${section('In dich investieren')}<div class="strategy-list">${Object.entries(PERSONAL_COURSES).map(([id, course]) => `<article class="strategy-detail" data-personal-course="${id}"><div class="strategy-heading"><h3>${course.name}</h3><b>${eur(course.cost)}</b></div><p class="personal-course-gains"></p><p class="personal-course-duration"></p><p class="personal-course-reason"></p>${button('Fortbildung beginnen', 'personal-train', 'soft-button full', `data-id="${id}"`)}</article>`).join('')}</div>${formError}`);
  refreshPersonalSheet();
}
function refreshPersonalSheet() {
  if (!$('#sheet').open || !$('#sheet [data-action="personal"]')) return;
  const stats = personalStats(state), d = state.career.development;
  const write = (selector, value) => { const el = $(selector); if (el && el.textContent !== value) el.textContent = value; };
  write('#personal-income', `${eur(state.jobIncome)}/Monat`); write('#personal-salary', `${eur(d.salary)}/Monat`);
  write('#personal-experience', `${numbers[1].format(stats.experience)} Monate`); write('#personal-cash', eur(state.entities.private.cash));
  for (const [key, value] of Object.entries(d.skills)) {
    write(`[data-personal-skill="${key}"]`, `${numbers[1].format(value)}/100`);
    const meter = $(`[data-personal-meter="${key}"]`); if (meter) meter.value = value;
  }
  write('#personal-negotiation-reason', stats.negotiationReason || `Du kannst dein Jobeinkommen jetzt um ${eur(stats.raise)} pro Monat erhöhen.`);
  const negotiate = $('[data-action="personal-negotiate"]'); if (negotiate) { negotiate.disabled = !!stats.negotiationReason; negotiate.textContent = stats.raise > 0 ? `Gehalt verhandeln · +${eur(stats.raise)}/Mon.` : 'Gehalt verhandeln'; }
  write('#personal-training-status', d.training ? `${PERSONAL_COURSES[d.training.courseId].name} · noch ${num(stats.trainingHours)} Spielstunden bei deiner aktuellen Arbeitszeit.` : 'Aktuell kein Kurs. Wähle eine Fortbildung für deinen nächsten Karriereschritt.');
  const progress = $('#personal-training-progress');
  if (progress) { progress.hidden = !d.training; progress.value = d.training ? 1 - d.training.remaining / (PERSONAL_COURSES[d.training.courseId].hours * 2) : 0; }
  if ($('[data-personal-job]')) for (const job of jobOpportunities(state)) {
    const card = $(`[data-personal-job="${job.id}"]`), btn = card.querySelector('button');
    const current = job.current && state.career.job !== 'independent';
    const reason = current ? 'Deine aktuelle Stelle.' : job.missing.length ? `Noch offen: ${job.missing.join(' · ')}.` : `Du erfüllst die Voraussetzungen. ${signed(job.income - state.jobIncome)}/Mon. gegenüber heute.`;
    write(`[data-personal-job="${job.id}"] .personal-job-reason`, reason);
    btn.disabled = current || !job.eligible; btn.textContent = current ? 'Aktuelle Stelle' : `${job.current ? 'Wieder einsteigen' : 'Stelle annehmen'} · ${eur(job.income)}/Mon.`;
  }
  if ($('[data-personal-course]')) for (const id of Object.keys(PERSONAL_COURSES)) {
    const course = personalCoursePreview(state, id), selector = `[data-personal-course="${id}"]`;
    write(`${selector} .personal-course-gains`, courseGains(course));
    write(`${selector} .personal-course-duration`, `${num(course.hours)} Spielstunden bei deiner aktuellen Arbeitszeit`);
    write(`${selector} .personal-course-reason`, course.reason || 'Du kannst diese Fortbildung beginnen.');
    $(`${selector} button`).disabled = !!course.reason;
  }
}
function teamSheet() {
  const policy = state.management.policy;
  openSheet('Konzernvorstand & Personal', `<div class="quick-actions">${['bank', 'insurance'].filter(owner => state.entities[owner].founded && !state.entities[owner].closed).map(owner => button(`${NAMES[owner]} · eigene Organisation`, 'workforce', 'soft-button', `data-owner="${owner}"`)).join('')}</div><p class="sheet-note">Hier sitzt der bisherige Konzernvorstand, bezahlt von der Holding. Kredit- und Risikovorstand beraten das Bankgeschäft, der Finanzvorstand die Holding. Bank und Versicherung haben zusätzlich eigene Mitarbeiter, Teamleitungen und Geschäftsleitungen mit eigenen Gehältern und Aufträgen.</p>
    <div class="panel">${row('Teamgehälter / Monat', eur(payroll(state)))}${row('Holdingkasse', eur(state.entities.holding.cash))}${row('Offene Gehälter', eur(state.management.arrears), state.management.arrears > 1 ? 'negative' : '')}</div>
    ${Object.entries(ROLES).map(([role, label]) => `${section(label)}<div class="strategy-list">${EXECUTIVES.filter(e => e.role === role).map(person => {
      const hire = state.management.team.find(h => h.id === person.id);
      return `<article class="strategy-detail"><div class="strategy-heading"><h3>${person.name}</h3><b>${eur(person.salary)}/Mon.</b></div><p>${person.description}</p><small>${hire ? `${num(hire.experience)} Monate Erfahrung · ${pct(executive(state, role).effectiveness, 0)} Fachkenntnis` : `${pct(person.skill, 0)} Fachkenntnis · ${eur(person.salary * 3)} Kasse zur Einstellung`}</small>${button(hire ? 'Zusammenarbeit beenden' : executive(state, role) ? 'Vorstand wechseln' : 'Einstellen', hire ? 'dismiss-executive' : 'hire-executive', 'soft-button full', `data-id="${person.id}" ${!hire && (!state.entities.holding.founded || state.entities.holding.cash < person.salary * 3 || state.management.arrears > .01) ? 'disabled' : ''}`)}</article>`;
    }).join('')}</div>`).join('')}
    ${section('Deine Leitlinien')}<form id="delegation-form" class="strategy-form">
      <label class="check-label"><input id="delegate-credit" type="checkbox" ${policy.autoCredit ? 'checked' : ''} ${!executive(state, 'credit') ? 'disabled' : ''}> Passende Großkredite automatisch bewilligen</label>
      <label for="delegate-amount">Maximaler Einzelkredit (€)<input id="delegate-amount" type="number" min="0" max="10000000" step="500" value="${policy.maxLoan}" required></label>
      <label for="delegate-pd">Obere Grenze der geschätzten Ausfallwahrscheinlichkeit (% p. a.)<input id="delegate-pd" type="number" min="0.5" max="20" step="0.1" value="${+(policy.maxPd * 100).toFixed(2)}" required></label>
      <label for="delegate-capital">Kapitalquote nach Bewilligung mindestens (%)<input id="delegate-capital" type="number" min="14.5" max="50" step="0.5" value="${+(policy.minCapital * 100).toFixed(2)}" required></label>
      <label for="delegate-liquidity">Liquidität nach Bewilligung mindestens (%)<input id="delegate-liquidity" type="number" min="100" max="300" step="5" value="${Math.round(policy.minLiquidity * 100)}" required></label>
      <label class="check-label"><input id="delegate-dividend" type="checkbox" ${policy.autoDividend ? 'checked' : ''} ${!executive(state, 'treasury') ? 'disabled' : ''}> Finanzvorstand sammelt bis zu 50 % des Bank-Monatsgewinns in der Holding ein</label>
      <p class="sheet-note">Die Vorstände arbeiten monatlich, auch offline. Jeder Kredit muss alle Grenzen und die Bankpuffer einhalten. Andere Anträge und Krisenfälle bleiben für dich liegen. Drei offene Monatsgehälter führen zum Rücktritt; die Gehaltsschuld bleibt bestehen.</p>${formError}<button class="primary-button" type="submit">Leitlinien speichern ${icon('arrow')}</button></form>`);
}
function boardSheet() {
  const crises = state.bank.loans.filter(l => l.distressed), named = state.bank.loans.filter(l => l.borrowerId && !l.distressed);
  openSheet('Dein Kreditausschuss', `<p class="sheet-note">Jeden Monat kommt eine neue Anfrage, bis drei offen sind. Anträge verfallen nicht. Standardkredite laufen weiter automatisch; große Firmenkredite verantwortest du selbst oder dein Kreditvorstand.</p>
    ${crises.length ? `${section('Entscheidungen in der Krise')}<div class="panel">${crises.map(l => button(`<span>${esc(BORROWERS.find(b => b.id === l.borrowerId).name)}<small>${eur(l.amount)} gebunden · Zahlungen ausgesetzt</small></span>${icon('chevron')}`, 'credit-crisis', 'decision-row danger', `data-id="${l.caseId}"`)).join('')}</div>` : ''}
    ${section('Offene Anträge')}<div class="panel">${state.board.applications.length ? state.board.applications.map(a => button(`<span>${esc(BORROWERS.find(b => b.id === a.borrowerId).name)}<small>${eur(a.amount)} · ${a.term} Monate · ${pct(a.rate)} p. a.</small></span>${icon('chevron')}`, 'credit-case', 'decision-row', `data-id="${a.id}"`)).join('') : '<div class="empty small">Alle Anträge sind bearbeitet. Neue Anfragen kommen zum Monatsende.</div>'}</div>
    <div class="quick-actions">${button('Produktwerkstatt', 'product', 'soft-button')}${button('Führungsteam', 'team', 'soft-button')}</div>
    ${section('Deine Firmenkunden')}<div class="panel">${BORROWERS.map(b => {
      const loan = named.find(l => l.borrowerId === b.id), relation = state.board.relationships[b.id];
      return row(b.name, `${relation > 0 ? '+' : ''}${relation} Vertrauen${loan ? ` · ${eur(loan.amount)} offen` : ''}`);
    }).join('')}</div><p class="sheet-note">Bewilligungen und erfolgreiche Rückzahlungen stärken Beziehungen. Absagen und gescheiterte Rettungen schwächen sie. Vertrauen wirkt auf Folgeanfragen und akzeptierte Konditionen.</p>
    ${section('Deine Rivalen')}<div class="panel">${state.board.rivals.map(r => row(RIVALS[r.id], `${pct(r.rate)} Basiszins · ${num(r.won)} gewonnene Anfragen`)).join('')}</div>
    ${state.board.decisions.length ? `${section('Letzte Entscheidungen')}<div class="strategy-list">${state.board.decisions.slice(0, 5).map(d => `<article class="strategy-detail"><h3>${esc(BORROWERS.find(b => b.id === d.borrowerId).name)}</h3><p>${esc(d.text)}</p><small>${dateLabel(d.hour)}</small></article>`).join('')}</div>` : ''}`);
}
function creditCaseSheet(id) {
  const a = state.board.applications.find(x => x.id === id); if (!a) return boardSheet();
  const borrower = BORROWERS.find(b => b.id === a.borrowerId), assessment = applicationAssessment(state, id), standard = applicationPreview(state, id);
  const contribution = a.amount * (a.rate - state.bank.policy.depositRate - assessment.estimate * (1 - Math.min(.85, .2 + a.collateral * .7))) / 12;
  openSheet(borrower.name, `<span class="eyebrow">Kreditakte · ${borrower.sector}</span><p class="sheet-note">${esc(borrower.owner)}: ${esc(borrower.purpose)}.</p>
    <div class="panel">${row('Angefragtes Kapital', eur(a.amount))}${row('Laufzeit', `${a.term} Monate`)}${row('Kundenzins p. a.', pct(a.rate))}${row('Besicherung', pct(a.collateral, 0))}${row('Ausfallrisiko geschätzt p. a.', `${pct(assessment.low)} bis ${pct(assessment.high)}`)}${row('Beitrag / Monat vor Betrieb & Steuer', signed(contribution))}${row('Konkurrenzangebot', `${RIVALS[a.rivalId]} · ${pct(a.rivalRate)}`)}</div>
    ${section('Einschätzungen')}<div class="strategy-list"><article class="strategy-detail"><h3>${assessment.creditOfficer ? `${assessment.creditOfficer.name} · Kreditvorstand` : 'Deine erste Einschätzung'}</h3><p>${contribution > a.amount * .001 ? 'Der laufende Beitrag ist attraktiv. Nachfrage und Konditionen sprechen für ein Geschäft.' : 'Der erwartete Beitrag ist knapp. Bessere Sicherheiten könnten wichtiger sein als zusätzlicher Umsatz.'}</p></article><article class="strategy-detail"><h3>${assessment.risk ? `${assessment.risk.name} · Risikovorstand` : 'Vorläufige Risikoprüfung'}</h3><p>${standard.blocked || (standard.capitalRatio < .18 ? 'Die Kapitalreserve wird knapp. Halte Mittel für bestehende Verpflichtungen zurück.' : assessment.high > .06 ? 'Die Unsicherheit ist hoch. Eine vertiefte Prüfung oder zusätzliche Sicherheiten sind sinnvoll.' : 'Die Bankpuffer sind ausreichend. Ein einzelner Ausfall bleibt trotzdem möglich.')}</p></article></div>
    <p class="sheet-note">Die Risikospanne ist eine Schätzung. Erfahrene Vorstände und eine vertiefte Prüfung machen sie genauer. Der Monatsbeitrag enthält Zinskosten und geschätzte Ausfälle, keine Betriebskosten oder Steuern.</p>
    ${!a.reviewed ? button(`Vertieft prüfen · ${eur(assessment.reviewCost)}`, 'review-credit', 'soft-button full', `data-id="${id}" ${available(state, 'bank') < assessment.reviewCost ? 'disabled' : ''}`) : '<p class="sheet-note positive">Vertiefte Prüfung abgeschlossen.</p>'}
    ${section('Deine Entscheidung')}<div class="strategy-list">${[['standard', 'Wie angefragt bewilligen'], ['secured', 'Mehr Sicherheiten, günstigerer Zins'], ['premium', 'Höheren Zins verlangen']].map(([mode, title]) => {
      const p = applicationPreview(state, id, mode);
      return `<article class="strategy-detail"><h3>${title}</h3><p>${pct(p.rate)} Zins · ${pct(p.collateral, 0)} Besicherung<br>Danach: ${pct(p.capitalRatio)} Kapitalquote · ${pct(p.liquidity, 0)} Liquidität</p>${p.blocked ? `<p class="negative">${p.blocked}</p>` : ''}${button(mode === 'premium' ? 'Gegenangebot abgeben' : 'Kredit bewilligen', 'decide-credit', 'soft-button full', `data-id="${id}" data-mode="${mode}" ${p.blocked ? 'disabled' : ''}`)}</article>`;
    }).join('')}</div><p class="sheet-note">Ein höherer Zins kann den Kunden zur Konkurrenz treiben. Zusätzliche Sicherheiten senken Risiko und Kapitalbindung, kosten dich aber Zinsmarge.</p>${button('Antrag ablehnen', 'decide-credit', 'soft-button full danger', `data-id="${id}" data-mode="reject"`)}${button('Zurück zum Ausschuss', 'board', 'text-button full')}`);
}
function creditCrisisSheet(id) {
  const loan = state.bank.loans.find(l => l.caseId === id && l.distressed); if (!loan) return boardSheet();
  const borrower = BORROWERS.find(b => b.id === loan.borrowerId);
  openSheet(`${borrower.name} · Krise`, `<p class="sheet-note">Der Kunde kann vorerst nicht zahlen. ${eur(loan.amount)} bleiben gebunden; Zins und Tilgung sind bis zu deiner Entscheidung ausgesetzt. Du kannst diesen Fall bei deiner Rückkehr entscheiden.</p>
    <div class="strategy-list">${[['restructure', 'Umschulden', `15 % Forderungsverzicht (${eur(loan.amount * .15)}), 20 % weniger Zins und zwölf zusätzliche Monate. Das künftige Ausfallrisiko sinkt um 20 %.`], ['rescue', 'Zusätzliches Kapital', `Weitere ${eur(loan.amount * .2)} auszahlen und zwölf Monate verlängern. Das künftige Ausfallrisiko sinkt um 40 %, dein eingesetztes Kapital steigt.`], ['liquidate', 'Sicherheiten verwerten', `${eur(loan.amount * Math.min(.85, .2 + loan.collateral * .7))} sofort zurückholen und den Rest als Verlust abschreiben. Die Geschäftsbeziehung leidet.`]].map(([choice, title, text]) => `<article class="strategy-detail"><h3>${title}</h3><p>${text}</p>${button('Diese Lösung wählen', 'resolve-crisis', 'soft-button full', `data-id="${id}" data-choice="${choice}"`)}</article>`).join('')}</div><p class="sheet-note">Eine Rettung ist einmal möglich. Gerät der Kredit erneut in Ausfall, werden die Sicherheiten automatisch verwertet.</p>${button('Zurück zum Ausschuss', 'board', 'text-button full')}`);
}
function productSheet() {
  const p = state.board.product || { name: 'Mein Firmenkredit', segment: 'mixed', term: 60, collateral: .4 };
  openSheet('Produktwerkstatt', `<p class="sheet-note">Entwirf das Standardprodukt deiner Bank. Zinsaufschlag und Risiko aus der Banksteuerung gelten weiter. Das neue Produkt gilt für künftiges Standardgeschäft; bestehende Kreditjahrgänge behalten ihre Konditionen.</p>
    <form id="product-form" class="strategy-form"><label for="product-name">Produktname<input id="product-name" maxlength="40" value="${esc(p.name)}" required></label>
    <label for="product-segment">Zielgruppe<select id="product-segment">${options([['mixed', 'Gemischte Kunden'], ['business', 'Gewerbe · mehr Nachfrage und Risiko'], ['property', 'Immobilien · geringeres Risiko']], p.segment)}</select></label>
    <label for="product-term">Laufzeit<select id="product-term">${options([[36, '3 Jahre · Kapital früher zurück'], [60, '5 Jahre · ausgewogen'], [120, '10 Jahre · lange Zinsbindung']], p.term)}</select></label>
    <label for="product-collateral">Geforderte Sicherheiten<select id="product-collateral">${options([[0, 'Keine · höhere Nachfrage'], [.4, '40 % · ausgewogen'], [.7, '70 % · weniger Risiko und Nachfrage']], p.collateral)}</select></label>
    ${formError}<button class="primary-button" type="submit">Produkt einführen ${icon('arrow')}</button></form>`);
}
function fundingSheet() {
  const f = fundingStats(state), treasurer = executive(state, 'treasury');
  openSheet('Wachstum finanzieren', `<p class="sheet-note">Die Holding kann sich bis zu 60 % des Eigenkapitals von Holding, Bank und Versicherung leihen. Privatvermögen bleibt außen vor. Kreditgeld ist eine Verbindlichkeit und erhöht dein Vermögen nicht.</p>
    <div class="panel">${row('Zusätzliche Kreditlinie', eur(f.limit))}${row('Monatlicher Schuldendienst aktuell', eur(f.monthly))}${row('Gebundener Drei-Monats-Puffer', eur(f.reserve))}${row('Frei verfügbare Holdingkasse', eur(available(state, 'holding')))}</div>
    ${f.covenant || f.overdue ? '<p class="warning">Raten offen oder Verschuldung über 90 % des Konzern-Eigenkapitals. Neue Kredite, Anlagenkäufe und Kapitalabflüsse sind gesperrt. Kapital einzahlen oder Kredite zurückzahlen.</p>' : ''}
    <form id="funding-form" class="strategy-form"><label for="funding-amount">Kreditbetrag (€)<input id="funding-amount" type="number" inputmode="numeric" min="5000" max="${Math.max(5000, Math.floor(f.limit / 1000) * 1000)}" step="1000" value="${Math.max(5000, Math.min(25000, Math.floor(f.limit / 1000) * 1000))}" required></label>
    <label for="funding-kind">Finanzierung<select id="funding-kind">${options([['fixed', `36 Monate fest · ${pct(state.macro.rate + .035 - (treasurer?.effectiveness || 0) * .01)}`], ['floating', `24 Monate variabel · derzeit ${pct(state.macro.rate + .025 - (treasurer?.effectiveness || 0) * .01)}`]], 'fixed')}</select></label>
    <p class="sheet-note">1 % Abschlusskosten. Gleichmäßige Tilgung plus Zinsen auf die Restschuld. Beim variablen Kredit verändert sich der Zins mit dem Leitzins. Drei Monatsraten bleiben für Transfers und Anlagenkäufe gebunden. Offene Teamgehälter sind ebenfalls Holdingverbindlichkeiten.</p>${formError}<button class="primary-button" type="submit" ${!state.entities.holding.founded || f.limit < 5000 ? 'disabled' : ''}>Finanzierung aufnehmen ${icon('arrow')}</button></form>
    ${section('Laufende Kredite')}<div class="strategy-list">${state.financing.notes.length ? state.financing.notes.map(n => `<article class="strategy-detail"><h3>${n.floating ? 'Variabler' : 'Fester'} Holdingkredit</h3><p>${eur(n.balance)} Restschuld · ${pct(n.floating ? state.macro.rate + n.spread : n.rate)} Zins · ${Math.ceil(n.remaining / 720)} Monate verbleibend${n.arrears > .01 ? `<br><span class="negative">${eur(n.arrears)} überfällig</span>` : ''}</p>${button('Vollständig zurückzahlen', 'repay-funding', 'soft-button full', `data-id="${n.id}" ${state.entities.holding.cash < n.balance ? 'disabled' : ''}`)}</article>`).join('') : '<p class="sheet-note">Du finanzierst deine Holding bisher vollständig mit Eigenkapital.</p>'}</div>`);
}
function commitStrategy(change, next) {
  moveTime(); change(); save(); render(); next();
}
function errorText(error) { const field = document.activeElement?.closest('form')?.querySelector('.form-error') || $('#sheet .form-error'); if (field) { field.textContent = error.message; field.scrollIntoView({ block: 'nearest' }); } else toast(error.message); }

document.addEventListener('click', async event => {
  if (synchronizing || startupFailed) return;
  const el = event.target.closest('[data-action]'); if (!el || el.disabled) return;
  const { action, owner, id, from, to } = el.dataset;
  try {
    if (action === 'close') $('#sheet').close();
    else if (action === 'nav') { view = el.dataset.view; $('#sheet').close(); render(); $('#main').scrollTop = 0; }
    else if (action === 'go-market') { marketOwner = owner || marketOwner; portfolioOwner = marketOwner; view = 'market'; $('#sheet').close(); render(); $('#main').scrollTop = 0; }
    else if (action === 'market-type') { marketType = el.dataset.type; render(); }
    else if (action === 'policy') {
      moveTime(); setPolicy(state, owner, el.dataset.key, +el.dataset.value); queuePolicySave();
      document.querySelectorAll(`button[data-action="policy"][data-owner="${owner}"][data-key="${el.dataset.key}"]`).forEach(item => {
        const selected = item === el; item.classList.toggle('selected', selected); item.setAttribute('aria-pressed', selected);
      });
      liveRenderer.request({ immediate: true });
    }
    else if (action === 'transfer') transferSheet(from, to);
    else if (action === 'amount') { $('#transfer-amount').value = el.dataset.value; updateTransfer(); }
    else if (action === 'offer') offerSheet(id);
    else if (action === 'position') positionSheet(owner, id);
    else if (action === 'sell') { moveTime(); const proceeds = sellAsset(state, owner, +id); save(); $('#sheet').close(); render(); toast(`Verkauft · ${eur(proceeds)}`); }
    else if (action === 'settings') settingsSheet();
    else if (action === 'private') privateSheet();
    else if (action === 'personal') personalSheet();
    else if (action === 'personal-jobs') personalJobsSheet();
    else if (action === 'personal-courses') personalCoursesSheet();
    else if (action === 'personal-job') commitStrategy(() => changePersonalJob(state, id), personalJobsSheet);
    else if (action === 'personal-train') commitStrategy(() => startPersonalCourse(state, id), personalCoursesSheet);
    else if (action === 'personal-negotiate') commitStrategy(() => negotiatePersonalSalary(state), personalSheet);
    else if (action === 'workdesk') workdeskSheet(owner);
    else if (action === 'work-filter-reset') {
      Object.assign(workdeskFilters[owner], { kind: 'all', status: 'all', query: '' });
      $('#work-filter-kind').value = $('#work-filter-status').value = 'all'; $('#work-filter-query').value = '';
      refreshWorkdeskTasks(owner);
    }
    else if (action === 'workforce') workforceSheet(owner);
    else if (action === 'work-contracts') workContractsSheet(owner);
    else if (action === 'work-marketing') marketingSheet(owner);
    else if (action === 'work-investments') workInvestmentsSheet(owner);
    else if (action === 'work-reinsurance') workReinsuranceSheet();
    else if (action === 'work-person') employeeSheet(owner, +id);
    else if (action === 'work-task') workTaskSheet(owner, +id);
    else if (action === 'distributions') distributionSheet(owner);
    else if (action === 'tariff-example') replaceTariffs(exampleTariffs());
    else if (action === 'tariff-add') {
      const rules = readTariffs();
      if (rules.length < 8 && rules.at(-1).maxRisk < 3) replaceTariffs([...rules, { maxRisk: +Math.min(3, rules.at(-1).maxRisk + .1).toFixed(3), price: rules.at(-1).price, deductible: rules.at(-1).deductible, minSolvency: null }]);
    }
    else if (action === 'tariff-remove') { const rules = readTariffs(); if (rules.length > 1) { rules.splice(+el.dataset.index, 1); replaceTariffs(rules); } }
    else if (action === 'work-hire') commitStrategy(() => hireEmployee(state, owner, +id), () => workforceSheet(owner));
    else if (action === 'work-dismiss') commitStrategy(() => dismissEmployee(state, owner, +id), () => workforceSheet(owner));
    else if (action === 'work-promote') commitStrategy(() => promoteEmployee(state, owner, +id), () => employeeSheet(owner, +id));
    else if (action === 'work-train') commitStrategy(() => trainEmployee(state, owner, +id, el.dataset.course), () => employeeSheet(owner, +id));
    else if (action === 'work-take') commitStrategy(() => takeTask(state, owner, +id), () => workTaskSheet(owner, +id));
    else if (action === 'work-release') commitStrategy(() => releaseTask(state, owner, +id), () => workTaskSheet(owner, +id));
    else if (action === 'work-reject') commitStrategy(() => decideTask(state, owner, +id, 'reject'), () => $('#sheet').dataset.workScreen === 'desk' && $('#sheet').dataset.workOwner === owner ? refreshWorkdeskTasks(owner) : workdeskSheet(owner));
    else if (action === 'work-renew') { let taskId; commitStrategy(() => { taskId = requestRenewal(state, owner, +id); }, () => workTaskSheet(owner, taskId)); }
    else if (action === 'team') teamSheet();
    else if (action === 'funding') fundingSheet();
    else if (action === 'board') boardSheet();
    else if (action === 'product') productSheet();
    else if (action === 'credit-case') creditCaseSheet(+id);
    else if (action === 'credit-crisis') creditCrisisSheet(+id);
    else if (action === 'hire-executive') commitStrategy(() => hireExecutive(state, id), teamSheet);
    else if (action === 'dismiss-executive') commitStrategy(() => dismissExecutive(state, id), teamSheet);
    else if (action === 'buy-home') commitStrategy(() => buyHome(state), privateSheet);
    else if (action === 'review-credit') commitStrategy(() => reviewApplication(state, +id), () => creditCaseSheet(+id));
    else if (action === 'decide-credit') commitStrategy(() => decideApplication(state, +id, el.dataset.mode), boardSheet);
    else if (action === 'resolve-crisis') commitStrategy(() => resolveCreditCrisis(state, +id, el.dataset.choice), boardSheet);
    else if (action === 'repay-funding') commitStrategy(() => repayFunding(state, +id), fundingSheet);
    else if (action === 'report') reportSheet(owner, el.dataset.period);
    else if (action === 'journal') openSheet('Journal', `<div class="panel">${state.log.map(logRow).join('')}</div>`);
    else if (action === 'offline') offlineSheet();
    else if (action === 'dismiss-offline') { offline = null; $('#sheet').close(); render(); }
    else if (action === 'time') timeSheet();
    else if (action === 'compare') comparisonSheet();
    else if (action === 'stress') stressSheet();
    else if (action === 'found') { moveTime(); foundCompany(state, id); save(); render(); toast(`${NAMES[id]} gegründet.`); }
    else if (action === 'slots') slotsSheet();
    else if (action === 'slot-save') {
      moveTime(); const index = +el.dataset.slot;
      localStorage.setItem(`kapital-slot-${index}`, JSON.stringify({ created: Date.now(), snapshot: state }));
      save(); slotsSheet(); toast(`Auf Platz ${index} gespeichert.`);
    }
    else if (action === 'slot-load') {
      const slot = readSlot(+el.dataset.slot); if (!slot) return;
      pendingImport = slot.snapshot;
      openSheet('Spielstand laden?', `<p class="sheet-note">Der aktuelle Fortschritt wird durch Speicherplatz ${el.dataset.slot} ersetzt. Du kannst vorher noch ein Backup exportieren.</p><div class="panel">${row('Gesamtvermögen', eur(wealth(pendingImport)))}${row('Spielzeit', dateLabel(pendingImport.hour))}</div>${button('Aktuelles Spiel exportieren', 'export', 'soft-button full')}${button('Spielstand laden', 'confirm-import', 'primary-button')}`);
    }
    else if (action === 'slot-export') { const slot = readSlot(+el.dataset.slot); if (slot) download(JSON.stringify(slot.snapshot, null, 2), `kapital-platz-${el.dataset.slot}.json`); }
    else if (action === 'pause') { moveTime(); state.paused = !state.paused; state.lastSeen = Date.now(); save(); if ($('#sheet').open) timeSheet(); render(); }
    else if (action === 'speed') { moveTime(); state.speed = +el.dataset.value; save(); timeSheet(); render(); }
    else if (action === 'export') exportSave();
    else if (action === 'recovery') openSheet('Spielstand sichern', `<p class="sheet-note">Der lokale Speicher ist nicht verfügbar oder der gespeicherte Spielstand ist beschädigt. Die vorhandenen Daten werden nicht überschrieben.</p><div class="panel">${button('Vorhandene Daten exportieren', 'export-raw', 'settings-row')}<label class="settings-row file-label">Backup importieren<input id="import-file" type="file" accept=".json,application/json">${icon('plus')}</label>${button('Mit neuem Spiel beginnen', 'reset', 'settings-row danger')}</div>`);
    else if (action === 'export-raw') { let raw; try { raw = localStorage.getItem(KEY); } catch {} download(raw || JSON.stringify(state), 'kapital-rettung.json'); }
    else if (action === 'reset') openSheet('Neu beginnen?', `<p class="sheet-note">Der aktuelle Spielstand wird ersetzt. Exportiere vorher ein Backup, wenn du ihn behalten möchtest.</p>${button('Backup exportieren', 'export', 'soft-button full')}${button('Spiel zurücksetzen', 'confirm-reset', 'primary-button destructive')}`);
    else if (action === 'confirm-reset') { state = createGame(); offline = null; storageError = false; marketOwner = portfolioOwner = 'private'; persist(); $('#sheet').close(); view = 'overview'; render(); toast('Dein neuer Anfang.'); }
    else if (action === 'confirm-import') {
      const snapshot = validateSave(pendingImport);
      $('#sheet').close(); view = 'overview';
      if (await resumeGame(snapshot, true)) { pendingImport = null; toast('Spielstand geladen.'); }
    }
    else if (action === 'update') installUpdate();
    else if (HELP[action]) openSheet(HELP[action][0], `<div class="prose">${HELP[action][1]}</div>`);
  } catch (e) { errorText(e); }
});
let pendingImport = null;
function updateTransfer() {
  const from = $('#transfer-from').value, to = $('#transfer-to').value;
  const tax = to === 'private' ? .25 : ['bank', 'insurance'].includes(from) ? .02 : 0;
  $('#net-transfer').textContent = eur((+$('#transfer-amount').value || 0) * (1 - tax));
}
document.addEventListener('input', event => {
  if (synchronizing || startupFailed) return;
  const el = event.target;
  if (el.dataset.workFilter === 'query') { filterWorkdesk(el); return; }
  if (el.closest('#manager-rules')) refreshTariffPreview();
  if (el.closest('#distribution-form')) refreshDistributionPreview();
  if (el.id === 'ceo-auto-reinvest' && el.checked) $('#manager-repeat-investment').checked = false;
  if (el.id === 'manager-repeat-investment' && el.checked && $('#ceo-auto-reinvest')) $('#ceo-auto-reinvest').checked = false;
  if (['work-price', 'work-deductible', 'work-rate', 'work-secured', 'work-cover', 'work-verify'].includes(el.id)) refreshWorkPreview();
  if (['campaign-budget', 'campaign-channel'].includes(el.id)) refreshCampaignForecast();
  if (el.dataset.policy) {
    try {
      const value = +el.value;
      moveTime(); setPolicy(state, el.dataset.owner, el.dataset.policy, value);
      el.previousElementSibling.querySelector('output').textContent = el.dataset.policy === 'marketing' ? eur(value) : pct(value, ['price', 'reinsurance'].includes(el.dataset.policy) ? 0 : 2);
      queuePolicySave(); liveRenderer.request({ immediate: true });
    } catch (error) { toast(error.message); }
  }
  if (el.id === 'transfer-amount') updateTransfer();
  if (el.id === 'buy-amount') {
    const q = quotes(state).find(x => x.id === $('#buy-form').dataset.id);
    if (q?.type === 'bond') $('#buy-total').textContent = eur((+el.value || 0) * q.price * 1.002);
  }
});
document.addEventListener('change', async event => {
  if (synchronizing || startupFailed) return;
  const el = event.target;
  try {
    if (el.matches('select[data-work-filter]')) { filterWorkdesk(el); return; }
    if (el.id === 'distribution-source') { distributionSheet(el.value); return; }
    if (el.id === 'distribution-mode') { if (el.value !== 'fixed' && +$('#distribution-value').value > 100) $('#distribution-value').value = 50; refreshDistributionPreview(); }
    if (el.closest('#manager-rules')) refreshTariffPreview();
    if (['work-price', 'work-deductible', 'work-rate', 'work-secured', 'work-cover', 'work-verify'].includes(el.id)) refreshWorkPreview();
    if (['campaign-budget', 'campaign-channel'].includes(el.id)) refreshCampaignForecast();
    if (el.dataset.policy) { moveTime(); setPolicy(state, el.dataset.owner, el.dataset.policy, +el.value); queuePolicySave(); liveRenderer.request({ immediate: true }); }
    else if (el.id === 'transfer-from') transferSheet(el.value, $('#transfer-to').value);
    else if (el.id === 'transfer-to') transferSheet($('#transfer-from').value, el.value);
    else if (el.dataset.select) { if (el.dataset.select === 'marketOwner') marketOwner = el.value; else portfolioOwner = el.value; render(); }
    else if (el.id === 'import-file' && el.files[0]) {
      if (el.files[0].size > 2e6) throw new Error('Datei ist zu groß.');
      pendingImport = validateSave(JSON.parse(await el.files[0].text()));
      openSheet('Backup laden?', `<p class="sheet-note">Dieses Backup ersetzt dein aktuelles Spiel. Fortschritt seit dem Backup wird beim Laden berechnet.</p><div class="panel">${row('Gesamtvermögen', eur(wealth(pendingImport)))}${row('Spielmonat', num(pendingImport.hour / 720))}</div>${button('Aktuelles Spiel exportieren', 'export', 'soft-button full')}${button('Backup übernehmen', 'confirm-import', 'primary-button')}`);
    }
  } catch (e) { toast(e.message); }
});
document.addEventListener('submit', event => {
  if (!['buy-form', 'transfer-form', 'life-form', 'personal-mode-form', 'delegation-form', 'product-form', 'funding-form', 'work-task-form', 'work-assign-form', 'campaign-form', 'supervisor-form', 'manager-policy-form', 'work-areas-form', 'team-member-form', 'work-investment-form', 'work-reinsurance-form', 'distribution-form'].includes(event.target.id)) return;
  event.preventDefault();
  if (synchronizing || startupFailed) return;
  try {
    const owner = event.target.dataset.owner, id = +event.target.dataset.id;
    if (event.target.id === 'distribution-form') {
      const fields = distributionValues(); commitStrategy(() => setDistributionPolicy(state, owner, fields), () => distributionSheet(owner)); toast('Ausschüttungsplan gespeichert.'); return;
    }
    if (event.target.id === 'work-areas-form') {
      const areas = [...event.target.querySelectorAll('[name="work-area"]:checked')].map(input => input.value), name = $('#staff-team-name')?.value || '';
      commitStrategy(() => setWorkAreas(state, owner, id, areas, name), () => employeeSheet(owner, id)); return;
    }
    if (event.target.id === 'team-member-form') {
      const memberId = +$('#staff-member').value; commitStrategy(() => setSupervisor(state, owner, memberId, id), () => employeeSheet(owner, id)); return;
    }
    if (event.target.id === 'work-investment-form') {
      const offerId = $('#work-investment-offer').value, face = +$('#work-investment-face').value;
      let taskId; commitStrategy(() => { taskId = planInvestment(state, owner, offerId, face); }, () => workTaskSheet(owner, taskId)); return;
    }
    if (event.target.id === 'work-reinsurance-form') {
      const share = +$('#work-reinsurance-share').value / 100;
      let taskId; commitStrategy(() => { taskId = planReinsurance(state, owner, share); }, () => workTaskSheet(owner, taskId)); return;
    }
    if (event.target.id === 'work-task-form') {
      const values = workValues(); commitStrategy(() => decideTask(state, owner, id, 'approve', values), () => workdeskSheet(owner)); return;
    }
    if (event.target.id === 'work-assign-form') {
      const staffId = +$('#work-assignee').value; commitStrategy(() => assignTask(state, owner, id, staffId), () => workTaskSheet(owner, id)); return;
    }
    if (event.target.id === 'campaign-form') {
      const fields = { channel: $('#campaign-channel').value, budget: +$('#campaign-budget').value, months: +$('#campaign-months').value, segment: $('#campaign-segment') ? +$('#campaign-segment').value : -1 };
      let taskId; commitStrategy(() => { taskId = planCampaign(state, owner, fields); }, () => workTaskSheet(owner, taskId)); return;
    }
    if (event.target.id === 'supervisor-form') {
      const parentId = $('#staff-supervisor').value === '' ? null : +$('#staff-supervisor').value;
      commitStrategy(() => setSupervisor(state, owner, id, parentId), () => employeeSheet(owner, id)); return;
    }
    if (event.target.id === 'manager-policy-form') {
      const fields = { mode: $('#manager-mode').value, marketingBudget: +$('#manager-budget').value, repeatMarketing: $('#manager-repeat').checked, investmentBudget: +$('#manager-investment').value, repeatInvestments: $('#manager-repeat-investment').checked };
      if ($('#manager-loan')) Object.assign(fields, { loanLimit: +$('#manager-loan').value, riskLimit: +$('#manager-risk').value / 100, minCapital: +$('#manager-capital').value / 100, loanMinMargin: $('#manager-loan-margin').value === '' ? null : +$('#manager-loan-margin').value / 100, loanRiskMode: $('#manager-loan-risk-mode').value, loanSecurity: $('#manager-loan-security').value, loanOutsideRules: $('#manager-loan-outside').value });
      if ($('#manager-rules')) Object.assign(fields, { underwritingRules: readTariffs(), minSolvency: +$('#manager-solvency').value / 100 });
      if ($('#manager-claim')) Object.assign(fields, { claimLimit: +$('#manager-claim').value, reinsuranceShare: +$('#manager-reinsurance').value / 100, renewReinsurance: $('#manager-renew-reinsurance').checked });
      if ($('#ceo-claim-funding')) Object.assign(fields, { autoClaimFunding: $('#ceo-claim-funding').checked, claimSaleLimit: +$('#ceo-sale-limit').value, saleScope: $('#ceo-sale-scope').value, liquidityReserve: +$('#ceo-cash-reserve').value, autoReinvest: $('#ceo-auto-reinvest').checked });
      commitStrategy(() => setManagerPolicy(state, owner, id, fields), () => employeeSheet(owner, id)); return;
    }
    if (event.target.id === 'personal-mode-form') {
      const mode = $('#personal-mode').value;
      commitStrategy(() => setLife(state, 'job', mode), personalSheet); toast('Arbeitszeit übernommen.'); return;
    }
    if (event.target.id === 'life-form') {
      const salary = $('#life-salary') ? +$('#life-salary').value : 0;
      if (!Number.isFinite(salary) || salary < 0 || salary > 10000) throw new Error('Holdinggehalt zwischen 0 und 10.000 € wählen.');
      commitStrategy(() => {
        setLife(state, 'goal', $('#life-goal').value); setLife(state, 'lifestyle', +$('#life-style').value);
        if ($('#life-job').value !== state.career.job) setLife(state, 'job', $('#life-job').value);
        if (state.entities.holding.founded) setLife(state, 'salary', salary);
      }, privateSheet); toast('Lebensplanung übernommen.'); return;
    }
    if (event.target.id === 'delegation-form') {
      commitStrategy(() => setDelegation(state, { autoCredit: $('#delegate-credit').checked, autoDividend: $('#delegate-dividend').checked, maxLoan: +$('#delegate-amount').value, maxPd: +$('#delegate-pd').value / 100, minCapital: +$('#delegate-capital').value / 100, minLiquidity: +$('#delegate-liquidity').value / 100 }), teamSheet);
      toast('Deine Vorstände folgen den neuen Leitlinien.'); return;
    }
    if (event.target.id === 'product-form') {
      commitStrategy(() => configureProduct(state, { name: $('#product-name').value, segment: $('#product-segment').value, term: +$('#product-term').value, collateral: +$('#product-collateral').value }), productSheet);
      toast('Dein Kreditprodukt ist eingeführt.'); return;
    }
    if (event.target.id === 'funding-form') {
      commitStrategy(() => drawFunding(state, +$('#funding-amount').value, $('#funding-kind').value), fundingSheet);
      toast('Finanzierung aufgenommen. Zins und Tilgung laufen.'); return;
    }
    moveTime();
    if (event.target.id === 'transfer-form') {
      const net = transfer(state, $('#transfer-from').value, $('#transfer-to').value, +$('#transfer-amount').value);
      toast(`Übertragen · netto ${eur(net)}`);
    } else { buyAsset(state, marketOwner, event.target.dataset.id, +$('#buy-amount').value); toast('Anlage gekauft.'); }
    save(); $('#sheet').close(); render();
  } catch (e) { errorText(e); }
});
$('#sheet').addEventListener('click', e => {
  if (e.target !== $('#sheet')) return;
  const rect = $('#sheet').getBoundingClientRect();
  if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) $('#sheet').close();
});
$('#sheet').addEventListener('close', () => liveRenderer.request());
function download(content, name) {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
}
function exportSave() { moveTime(); download(JSON.stringify(state, null, 2), `kapital-${dateLabel().replaceAll(' ', '-')}.json`); }

let policySaveTimer;
function queuePolicySave() {
  clearTimeout(policySaveTimer);
  policySaveTimer = setTimeout(() => {
    if (liveRenderer.busy()) { queuePolicySave(); return; }
    save(); lastSave = Date.now();
  }, 300);
}
function liveUpdate() {
  if (document.hidden || synchronizing || startupFailed) return;
  if (!state.paused && (Date.now() - state.lastSeen) * state.speed > 720 * HOUR_MS) { void resumeGame(); return; }
  const oldHour = state.hour;
  catchUp(state);
  if (state.hour !== oldHour) { liveRenderer.request(); refreshOperationsSheet(); }
  const track = $('.time-track i'); if (track && !liveRenderer.busy()) track.style.width = `${(state.hour % 720 + state.remainder / HOUR_MS) / 720 * 100}%`;
  if (Date.now() - lastSave > 10000 && !liveRenderer.busy()) { save(); lastSave = Date.now(); }
}
function refreshOperationsSheet() {
  const sheet = $('#sheet');
  if (!sheet.open || liveRenderer.busy()) return;
  refreshPersonnelAssessments();
  refreshPersonalSheet();
  if (!sheet.dataset.workScreen || $('#sheet form')?.contains(document.activeElement)) return;
  const owner = sheet.dataset.workOwner, c = state.operations.companies[owner];
  const current = c.tasks.find(t => t.id === +sheet.dataset.workId);
  const key = sheet.dataset.workScreen === 'desk' ? c.tasks.map(workTaskKey).join('|') : current ? workTaskKey(current) : 'done';
  if (key !== sheet.dataset.workKey) {
    if (sheet.dataset.workScreen === 'desk') refreshWorkdeskTasks(owner); else workTaskSheet(owner, +sheet.dataset.workId);
  }
}
let lastSave = Date.now();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) save();
  else {
    if (!startupFailed) void resumeGame();
    void checkForUpdates();
  }
});
window.addEventListener('pagehide', save);
window.addEventListener('pageshow', event => { if (event.persisted) { if (!startupFailed) void resumeGame(); void checkForUpdates(); } });
window.addEventListener('online', () => { void checkForUpdates({ force: true }); });
window.addEventListener('offline', () => { updateStatus = 'offline'; refreshUpdateControls(); });
if ('serviceWorker' in navigator) {
  let previousController = navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    const current = navigator.serviceWorker.controller;
    offlineReady = true;
    if (!applyingUpdate && previousController && current !== previousController) { reloadNeeded = true; updateStatus = 'available'; refreshUpdateControls(); toast('Update bereit · in Einstellungen installieren.'); }
    previousController = current;
  });
  registrationPromise = Promise.resolve(window.kapitalWorkerRegistration).then(registration => {
    if (!registration) return navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
    return registration;
  }).then(bindRegistration).catch(async () => {
    const existing = await navigator.serviceWorker.getRegistration('./');
    if (existing) return bindRegistration(existing);
    updateStatus = navigator.onLine ? 'error' : 'offline'; refreshUpdateControls();
  });
  registrationPromise.then(() => {
    void checkForUpdates({ force: true });
    if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
  }).catch(() => { updateStatus = 'error'; refreshUpdateControls(); });
} else { updateStatus = 'unsupported'; }
await resumeGame();
// Safari's gesture events also fire on iOS versions that ignore viewport zoom limits.
document.addEventListener('gesturestart', event => event.preventDefault(), { passive: false });
document.addEventListener('gesturechange', event => event.preventDefault(), { passive: false });
setInterval(liveUpdate, 1000);
