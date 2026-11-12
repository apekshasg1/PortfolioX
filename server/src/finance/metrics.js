import { dot, matVec, mean } from "./linalg.js";
import { TRADING_DAYS } from "./returns.js";

export function portfolioReturn(w, mu) {
  return dot(w, mu); // E(Rp) = w'mu
}

export function portfolioVariance(w, cov) {
  return dot(w, matVec(cov, w)); // w'Sigma w
}

export function portfolioVolatility(w, cov) {
  return Math.sqrt(Math.max(portfolioVariance(w, cov), 0));
}

/** Analytical Sharpe from annual mu/cov (used by the optimiser and frontier). */
export function analyticSharpe(w, mu, cov, rf) {
  const vol = portfolioVolatility(w, cov);
  return vol > 0 ? (portfolioReturn(w, mu) - rf) / vol : NaN;
}

/** Cumulative wealth curve starting at 1 from a daily return series. */
export function wealthCurve(dailyReturns) {
  const out = [];
  let v = 1;
  for (const r of dailyReturns) {
    v *= 1 + r;
    out.push(v);
  }
  return out;
}

/** Drawdown series: wealth / running peak - 1 (peak includes the initial 1). */
export function drawdownSeries(dailyReturns) {
  let peak = 1;
  return wealthCurve(dailyReturns).map((v) => {
    if (v > peak) peak = v;
    return v / peak - 1;
  });
}

export function maxDrawdown(dailyReturns) {
  return Math.min(0, ...drawdownSeries(dailyReturns));
}

export function cagr(dailyReturns) {
  const growth = wealthCurve(dailyReturns).at(-1);
  return Math.pow(growth, TRADING_DAYS / dailyReturns.length) - 1;
}

export function annualisedVolatility(dailyReturns) {
  const m = mean(dailyReturns);
  const v = dailyReturns.reduce((s, r) => s + (r - m) ** 2, 0) / (dailyReturns.length - 1);
  return Math.sqrt(v * TRADING_DAYS);
}

/** Sharpe: annualised mean excess return / annualised volatility (arithmetic convention). */
export function sharpeRatio(dailyReturns, rf) {
  const excess = mean(dailyReturns) * TRADING_DAYS - rf;
  const vol = annualisedVolatility(dailyReturns);
  return vol > 0 ? excess / vol : NaN;
}

/**
 * Sortino: annualised mean excess return / annualised downside deviation, where
 * downside deviation = sqrt(mean(min(r - rf_daily, 0)^2)) * sqrt(252) over ALL observations.
 */
export function sortinoRatio(dailyReturns, rf) {
  const rfDaily = rf / TRADING_DAYS;
  const dd2 = mean(dailyReturns.map((r) => Math.min(r - rfDaily, 0) ** 2));
  const downside = Math.sqrt(dd2 * TRADING_DAYS);
  const excess = mean(dailyReturns) * TRADING_DAYS - rf;
  return downside > 0 ? excess / downside : NaN;
}

export function calmarRatio(dailyReturns) {
  const mdd = maxDrawdown(dailyReturns);
  return mdd < 0 ? cagr(dailyReturns) / Math.abs(mdd) : NaN;
}

/** Full metric bundle for a daily return series. */
export function performanceSummary(dailyReturns, rf) {
  return {
    cagr: cagr(dailyReturns),
    annualReturn: mean(dailyReturns) * TRADING_DAYS,
    volatility: annualisedVolatility(dailyReturns),
    sharpe: sharpeRatio(dailyReturns, rf),
    sortino: sortinoRatio(dailyReturns, rf),
    maxDrawdown: maxDrawdown(dailyReturns),
    calmar: calmarRatio(dailyReturns),
    totalReturn: wealthCurve(dailyReturns).at(-1) - 1,
  };
}
