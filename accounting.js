// Cash movements are recorded independently of accrued profit and valuation.
export const CASH_FLOWS = {
  operatingIncome: 'Zinsen, Prämien & Gebühren erhalten',
  investmentIncome: 'Kupons, Mieten & Projekterträge',
  jobIncome: 'Jobeinkommen erhalten',
  salaryIncome: 'Holdinggehalt erhalten',
  salaryPaid: 'Holdinggehalt gezahlt',
  interest: 'Zinsen gezahlt',
  costs: 'Betrieb, Lebenshaltung & Gebühren',
  tax: 'Ertragsteuern gezahlt',
  claimsPaid: 'Schäden ausgezahlt',
  assetPurchases: 'Anlagen gekauft (ohne Gebühren)',
  assetSales: 'Anlagen verkauft (vor Gebühren)',
  assetRedemptions: 'Anlagen: Rück- & Endzahlungen',
  recoveries: 'Verwertung nach Ausfällen',
  loansIssued: 'Kredite ausgezahlt',
  loanRepayments: 'Kredittilgungen erhalten',
  depositsIn: 'Kundeneinlagen eingegangen',
  depositsOut: 'Kundeneinlagen abgeflossen',
  borrowing: 'Darlehen aufgenommen',
  debtRepayment: 'Eigene Darlehen getilgt',
  capitalIn: 'Kapitalzufuhr erhalten',
  capitalOut: 'Kapitalzufuhr geleistet',
  distributionFromBank: 'Bank → Holding (netto)',
  distributionFromInsurance: 'Versicherung → Holding (netto)',
  distributionFromHolding: 'Holding → Privat (netto)',
  distributionToHolding: 'An Holding ausgeschüttet (netto)',
  distributionToPrivate: 'An Privat ausgeschüttet (netto)',
  distributionTax: 'Ausschüttungssteuer abgeführt',
  closure: 'Kassenbereinigung bei Abwicklung',
};

export const blankCashFlow = (sinceHour = 0) => ({ sinceHour, openingCash: null, entries: {} });
export const cashFlowTotal = flow => Object.values(flow.entries).reduce((total, value) => total + value, 0);

export function moveCash(s, owner, category, amount) {
  if (!amount) return;
  const flow = s.report[owner].cashFlow;
  if (flow.openingCash === null) flow.openingCash = s.entities[owner].cash;
  flow.entries[category] = (flow.entries[category] || 0) + amount;
  s.entities[owner].cash += amount;
}
