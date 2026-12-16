// Personal career progression uses game hours and never consumes random numbers.
export const PERSONAL_SKILLS = { expertise: 'Fachwissen', communication: 'Kommunikation', leadership: 'Führung' };
export const PERSONAL_JOBS = {
  clerk: { name: 'Sachbearbeitung', employer: 'Kontor Service', salary: 2400, months: 0, skills: {}, focus: 'expertise' },
  advisor: { name: 'Kundenberatung', employer: 'Hanse Direkt', salary: 3000, months: 3, skills: { expertise: 20, communication: 30 }, focus: 'communication' },
  analyst: { name: 'Finanzanalyse', employer: 'Atlas Beratung', salary: 3600, months: 6, skills: { expertise: 40, communication: 20 }, focus: 'expertise' },
  senior: { name: 'Seniorberatung', employer: 'Nordlicht Consulting', salary: 4800, months: 12, skills: { expertise: 55, communication: 45 }, focus: 'communication' },
  lead: { name: 'Teamleitung', employer: 'Hanse Finanz', salary: 6200, months: 24, skills: { expertise: 55, communication: 50, leadership: 45 }, focus: 'leadership' },
  director: { name: 'Bereichsleitung', employer: 'Kontor Gruppe', salary: 8000, months: 48, skills: { expertise: 70, communication: 65, leadership: 70 }, focus: 'leadership' },
};
export const PERSONAL_COURSES = {
  expertise: { name: 'Finanzwissen & Analyse', cost: 900, hours: 720, gains: { expertise: 12 }, skills: {} },
  communication: { name: 'Gespräche & Verhandlung', cost: 700, hours: 540, gains: { communication: 12 }, skills: {} },
  leadership: { name: 'Teams erfolgreich führen', cost: 1800, hours: 1080, gains: { leadership: 15 }, skills: { expertise: 30, communication: 30 } },
  management: { name: 'Managementprogramm', cost: 4500, hours: 1440, gains: { leadership: 20, expertise: 8 }, skills: { expertise: 50, leadership: 40 } },
};
export const workFactor = mode => ({ full: 1, part: .5, independent: 0 })[mode];
const learningRate = mode => ({ full: 2, part: 3, independent: 4 })[mode];
export function personalState(jobIncome = 2400, mode = 'full') {
  return { role: 'clerk', salary: mode === 'independent' ? 2400 : jobIncome / workFactor(mode), skills: { expertise: 20, communication: 20, leadership: 5 }, experience: 0, tenure: 0, nextNegotiation: 0, training: null, completed: 0, changes: 0, raises: 0 };
}
export function syncJobIncome(s) { s.jobIncome = s.career.development.salary * workFactor(s.career.job); }
const missingSkills = (d, requirements) => Object.entries(requirements).filter(([key, value]) => d.skills[key] + 1e-8 < value).map(([key, value]) => `${PERSONAL_SKILLS[key]} ${value}/100`);
export function personalStats(s) {
  const d = s.career.development, job = PERSONAL_JOBS[d.role], factor = workFactor(s.career.job);
  const experience = d.experience / 1440;
  const bonus = Math.min(.25, Math.max(0, d.skills[job.focus] - (job.skills[job.focus] || 20)) * .003 + Math.max(0, experience - job.months) * .0025);
  const targetSalary = Math.max(d.salary, Math.floor(job.salary * (1 + bonus) / 10) * 10);
  const wait = Math.max(0, 2160 - d.tenure, d.nextNegotiation - s.hour);
  const negotiationReason = !factor ? 'Du brauchst einen aktiven Job.' : wait > 0 ? `Noch ${Math.ceil(wait / 720)} Spielmonate bis zum nächsten Gespräch.` : targetSalary <= d.salary ? 'Für mehr Gehalt brauchst du weitere Fähigkeiten oder Berufserfahrung.' : '';
  return { job, experience, factor, salary: d.salary, targetSalary, raise: (targetSalary - d.salary) * factor, negotiationReason, learningRate: learningRate(s.career.job), trainingHours: d.training ? Math.ceil(d.training.remaining / learningRate(s.career.job)) : 0 };
}
export function jobOpportunities(s) {
  const d = s.career.development, experience = d.experience / 1440;
  return Object.entries(PERSONAL_JOBS).map(([id, job]) => {
    const missing = missingSkills(d, job.skills);
    if (experience < job.months) missing.unshift(`${job.months} Monate Berufserfahrung`);
    const current = id === d.role;
    return { ...job, id, current, missing, eligible: !missing.length, income: (current ? d.salary : job.salary) * (workFactor(s.career.job) || 1) };
  });
}
export function personalCoursePreview(s, id) {
  if (!Object.hasOwn(PERSONAL_COURSES, id)) throw new Error('Fortbildung prüfen.');
  const course = PERSONAL_COURSES[id], d = s.career.development;
  const missing = missingSkills(d, course.skills);
  const gains = Object.fromEntries(Object.entries(course.gains).map(([key, gain]) => [key, Math.min(gain, 100 - d.skills[key])]));
  const reason = d.training ? 'Du absolvierst bereits eine Fortbildung.' : missing.length ? `Benötigt: ${missing.join(' · ')}.` : !Object.values(gains).some(gain => gain > 1e-8) ? 'Diese Fähigkeiten sind bereits vollständig entwickelt.' : s.entities.private.cash < course.cost ? 'Dafür fehlt Geld in deiner privaten Kasse.' : '';
  return { ...course, gains, hours: Math.ceil(course.hours * 2 / learningRate(s.career.job)), reason };
}
export function changePersonalJob(s, id, log) {
  const offer = jobOpportunities(s).find(job => job.id === id);
  if (!offer) throw new Error('Stelle prüfen.');
  if (!offer.eligible) throw new Error(`Für diese Stelle fehlen: ${offer.missing.join(' · ')}.`);
  if (offer.current && s.career.job !== 'independent') throw new Error('Du arbeitest bereits in dieser Stelle.');
  const d = s.career.development;
  if (!offer.current) {
    d.role = id; d.salary = offer.salary; d.tenure = 0; d.nextNegotiation = s.hour + 2160; d.changes++;
  }
  if (s.career.job === 'independent') s.career.job = 'full';
  syncJobIncome(s);
  log(s, `${offer.name} bei ${offer.employer}: Dein Job bringt jetzt ${s.jobIncome.toLocaleString('de-DE')} €/Monat vor Spielsteuer.`, 'good');
}
export function startPersonalCourse(s, id, spend, log) {
  const preview = personalCoursePreview(s, id);
  if (preview.reason) throw new Error(preview.reason);
  spend(s, 'private', 'costs', preview.cost);
  s.career.development.training = { courseId: id, remaining: PERSONAL_COURSES[id].hours * 2 };
  log(s, `Deine Fortbildung beginnt: ${preview.name}. ${preview.cost.toLocaleString('de-DE')} € aus deiner privaten Kasse.`);
}
export function negotiatePersonalSalary(s, log) {
  const stats = personalStats(s);
  if (stats.negotiationReason) throw new Error(stats.negotiationReason);
  const d = s.career.development;
  d.salary = stats.targetSalary; d.nextNegotiation = s.hour + 4320; d.raises++;
  syncJobIncome(s);
  log(s, `Gehaltsverhandlung erfolgreich: ${s.jobIncome.toLocaleString('de-DE')} €/Monat vor Spielsteuer.`, 'good');
}
export function personalHour(s, log) {
  const d = s.career.development, factor = workFactor(s.career.job);
  if (factor) {
    d.experience += factor * 2; d.tenure++;
    const focus = PERSONAL_JOBS[d.role].focus;
    d.skills[focus] = Math.min(100, d.skills[focus] + factor * .5 / 720);
  }
  if (d.training) {
    d.training.remaining -= learningRate(s.career.job);
    if (d.training.remaining <= 0) {
      const course = PERSONAL_COURSES[d.training.courseId];
      for (const [key, gain] of Object.entries(course.gains)) d.skills[key] = Math.min(100, d.skills[key] + gain);
      d.training = null; d.completed++;
      log(s, `Fortbildung abgeschlossen: ${course.name}. Deine persönlichen Fähigkeiten sind gestiegen.`, 'good');
    }
  }
}
