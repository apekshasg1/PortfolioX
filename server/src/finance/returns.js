import { mean } from "./linalg.js";

export const TRADING_DAYS = 252; // annualisation convention used everywhere

/**
 * prices: number[][]  (T rows = dates, n columns = assets)
 * Simple return R_t = P_t / P_{t-1} - 1.  Result has T-1 rows.
 */
export function simpleReturns(prices) {
  const out = [];
  for (let t = 1; t < prices.length; t++)
    out.push(prices[t].map((p, i) => p / prices[t - 1][i] - 1));
  return out;
}

/** Log return r_t = ln(P_t / P_{t-1}). */
export function logReturns(prices) {
  const out = [];
  for (let t = 1; t < prices.length; t++)
    out.push(prices[t].map((p, i) => Math.log(p / prices[t - 1][i])));
  return out;
}

export function column(M, j) {
  return M.map((row) => row[j]);
}

/** Annualised arithmetic expected return: mean(daily simple) * 252. */
export function annualisedMean(returns) {
  const n = returns[0].length;
  return Array.from({ length: n }, (_, j) => mean(column(returns, j)) * TRADING_DAYS);
}

/** Annualised geometric return (CAGR) of each column of daily simple returns. */
export function annualisedGeometric(returns) {
  const n = returns[0].length;
  return Array.from({ length: n }, (_, j) => {
    let growth = 1;
    for (const row of returns) growth *= 1 + row[j];
    return Math.pow(growth, TRADING_DAYS / returns.length) - 1;
  });
}

/** Sample covariance matrix (divisor T-1) of daily returns, annualised by 252. */
export function covarianceMatrix(returns, annualise = true) {
  const T = returns.length;
  const n = returns[0].length;
  const mu = Array.from({ length: n }, (_, j) => mean(column(returns, j)));
  const cov = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = i; j < n; j++) {
      let s = 0;
      for (let t = 0; t < T; t++) s += (returns[t][i] - mu[i]) * (returns[t][j] - mu[j]);
      const v = (s / (T - 1)) * (annualise ? TRADING_DAYS : 1);
      cov[i][j] = v;
      cov[j][i] = v;
    }
  }
  return cov;
}

export function correlationMatrix(cov) {
  const n = cov.length;
  return cov.map((row, i) => row.map((v, j) => v / Math.sqrt(cov[i][i] * cov[j][j])));
}
