import { dot } from "./linalg.js";
import { annualisedMean, covarianceMatrix } from "./returns.js";
import { equalWeights, maxSharpe, minVariance } from "./optimize.js";
import { drawdownSeries, performanceSummary, wealthCurve } from "./metrics.js";
import { TRADING_DAYS } from "./returns.js";

function fail(message, status = 400) {
  const e = new Error(message);
  e.status = status;
  return e;
}

export const REBALANCE_FREQUENCIES = ["monthly", "quarterly", "annual"];

function periodKey(date, frequency) {
  const year = date.slice(0, 4);
  const month = Number(date.slice(5, 7));
  if (frequency === "monthly") return date.slice(0, 7);
  if (frequency === "quarterly") return `${year}-Q${Math.ceil(month / 3)}`;
  return year; // annual
}

/** Weights after one day of market moves: w_i (1 + r_i) / (1 + r_p).  Not equal to target weights. */
export function driftWeights(weights, dayReturns) {
  const growth = weights.map((w, i) => w * (1 + dayReturns[i]));
  const total = growth.reduce((a, b) => a + b, 0);
  return growth.map((g) => g / total);
}

/** Turnover = sum |w_target - w_before| (fraction of portfolio value traded, buys + sells). */
export function turnover(target, before) {
  return target.reduce((s, w, i) => s + Math.abs(w - before[i]), 0);
}

const STRATEGIES = {
  equalWeight: { label: "Equal weight (rebalanced)", rebalance: true, pick: (_mu, _cov, n) => equalWeights(n) },
  equalWeightHold: { label: "Equal weight (buy & hold)", rebalance: false, pick: (_mu, _cov, n) => equalWeights(n) },
  minVariance: { label: "Min variance", rebalance: true, pick: (_mu, cov, _n, o) => minVariance(cov, o) },
  maxSharpe: {
    label: "Max Sharpe",
    rebalance: true,
    pick: (mu, cov, _n, o) => maxSharpe(mu, cov, o.rf, o).weights,
  },
};

/**
 * Rolling-window out-of-sample backtest.
 *
 * For a rebalance on day t (index into `returns`), parameters are estimated ONLY from
 * returns[t - window .. t - 1] (strictly earlier days). The new weights then earn day t's return
 * onward, so no information from day t or later is used to choose them -> no look-ahead bias.
 * Between rebalances weights drift with the market. Transaction cost = turnover * costBps/10000,
 * deducted from the portfolio return on the rebalance day.
 */
export function runBacktest({
  dates, // length T+1 price dates; returns[k] is the return from dates[k] to dates[k+1]
  returns, // T x n daily simple returns
  window = 252,
  rebalance = "monthly",
  costBps = 10,
  rf = 0.02,
  longOnly = true,
  strategies = Object.keys(STRATEGIES),
}) {
  if (!REBALANCE_FREQUENCIES.includes(rebalance)) throw fail(`rebalance must be one of ${REBALANCE_FREQUENCIES.join(", ")}`);
  if (!(window >= 30)) throw fail("window must be at least 30 trading days");
  if (!(costBps >= 0)) throw fail("costBps must be >= 0");
  if (returns.length <= window + 20) throw fail(`Not enough data: need more than ${window + 20} daily returns, have ${returns.length}`, 422);

  const n = returns[0].length;
  const retDates = dates.slice(1); // date on which each return is realised
  const cost = costBps / 10000;
  const results = {};

  for (const name of strategies) {
    const strat = STRATEGIES[name];
    if (!strat) throw new Error(`Unknown strategy ${name}`);
    let weights = new Array(n).fill(0); // start in cash
    let started = false;
    const net = [], gross = [], outDates = [], weightHistory = [], rebalanceLog = [];
    let totalTurnover = 0, totalCost = 0, lastKey = null;

    for (let t = window; t < returns.length; t++) {
      const key = periodKey(retDates[t], rebalance);
      const isRebalanceDay = !started || (strat.rebalance && key !== lastKey);
      lastKey = key;
      let tradeCost = 0;
      if (isRebalanceDay) {
        const sample = returns.slice(t - window, t); // strictly before day t
        const mu = annualisedMean(sample);
        const cov = covarianceMatrix(sample);
        const target = strat.pick(mu, cov, n, { longOnly, rf });
        const trade = turnover(target, weights);
        tradeCost = trade * cost;
        totalTurnover += trade;
        totalCost += tradeCost;
        rebalanceLog.push({ date: retDates[t], turnover: trade, cost: tradeCost });
        weights = target;
        started = true;
      }
      const dayGross = dot(weights, returns[t]);
      gross.push(dayGross);
      net.push((1 - tradeCost) * (1 + dayGross) - 1);
      outDates.push(retDates[t]);
      if (isRebalanceDay || (t - window) % 5 === 0) weightHistory.push({ date: retDates[t], weights: weights.map((w) => +w.toFixed(5)) });
      weights = driftWeights(weights, returns[t]);
    }

    const years = net.length / TRADING_DAYS;
    results[name] = {
      label: strat.label,
      dates: outDates,
      netReturns: net,
      grossReturns: gross,
      wealthNet: wealthCurve(net),
      wealthGross: wealthCurve(gross),
      drawdownNet: drawdownSeries(net),
      weightHistory,
      rebalanceLog,
      metricsNet: performanceSummary(net, rf),
      metricsGross: performanceSummary(gross, rf),
      totalTurnover,
      annualTurnover: totalTurnover / years,
      totalCost, // sum of per-rebalance cost as a fraction of portfolio value
      rebalanceCount: rebalanceLog.length,
    };
  }
  return { window, rebalance, costBps, rf, longOnly, startDate: retDates[window], endDate: retDates.at(-1), results };
}
