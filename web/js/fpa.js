/** Read-only scenario calculations. Never mutate accounting or assume missing values are zero. */
const number = value => typeof value === 'number' && Number.isFinite(value);
const cents = value => Math.round((value + Number.EPSILON) * 100) / 100;
export function budgetVariance(actual, budget) {
  if (!number(actual) || !number(budget) || budget < 0) return null;
  const difference=cents(actual-budget);
  return {difference,percent:budget===0?null:100*difference/budget};
}
export function cashScenario(forecast, receiptsFactor=1, paymentsFactor=1) {
  if (!number(forecast?.saldo_inicial) || !Array.isArray(forecast?.periodos) || !number(receiptsFactor) || !number(paymentsFactor) || receiptsFactor<0 || paymentsFactor<0) return null;
  let balance=forecast.saldo_inicial;
  const rows=[];
  for(const period of forecast.periodos){
    if(!number(period.cobros_fiados)||!number(period.gastos_recurrentes))return null;
    const receipts=cents(period.cobros_fiados*receiptsFactor),payments=cents(period.gastos_recurrentes*paymentsFactor);
    const opening=balance;balance=cents(opening+receipts-payments);
    rows.push({from:period.desde,to:period.hasta,opening,receipts,payments,closing:balance});
  }
  return rows;
}
