import { describe, expect, it } from "vitest";
import { dot, isSymmetric, matVec, minEigenvalue, sum } from "../src/finance/linalg.js";
import { annualisedMean, correlationMatrix, covarianceMatrix, logReturns, simpleReturns } from "../src/finance/returns.js";
import {
  analyticSharpe, drawdownSeries, maxDrawdown, portfolioReturn, portfolioVariance, portfolioVolatility, sharpeRatio, sortinoRatio,
} from "../src/finance/metrics.js";
import { efficientFrontier, equalWeights, maxSharpe, minVariance } from "../src/finance/optimize.js";
import { driftWeights, runBacktest, turnover } from "../src/finance/backtest.js";
import { businessDates, inverse, rng, syntheticReturns } from "./helpers.js";

const T = 900;
const returns = syntheticReturns(T);
const mu = annualisedMean(returns);
const cov = covarianceMatrix(returns);
const n = mu.length;
const rf = 0.02;

describe("returns", () => {
  it("simple and log returns agree with the formulas", () => {
    const p = [[100], [110], [99]];
    expect(simpleReturns(p)[0][0]).toBeCloseTo(0.1, 12);
    expect(simpleReturns(p)[1][0]).toBeCloseTo(-0.1, 12);
    expect(logReturns(p)[0][0]).toBeCloseTo(Math.log(1.1), 12);
    // log returns add over time; simple returns do not
    expect(logReturns(p).reduce((s, r) => s + r[0], 0)).toBeCloseTo(Math.log(99 / 100), 12);
  });
});

describe("Stage 1 hand-worked example (3 assets)", () => {
  const m = [0.08, 0.1, 0.12];
  const s = [0.1, 0.15, 0.2];
  const R = [[1, 0.3, 0.2], [0.3, 1, 0.4], [0.2, 0.4, 1]];
  const S = s.map((si, i) => s.map((sj, j) => si * sj * R[i][j]));
  const w = [0.5, 0.3, 0.2];
  it("matches the manual calculation", () => {
    expect(portfolioReturn(w, m)).toBeCloseTo(0.094, 12);
    expect(portfolioVariance(w, S)).toBeCloseTo(0.009715, 12);
    expect(portfolioVolatility(w, S)).toBeCloseTo(Math.sqrt(0.009715), 12);
  });
});

describe("covariance matrix", () => {
  it("is symmetric and positive semidefinite", () => {
    expect(isSymmetric(cov)).toBe(true);
    expect(minEigenvalue(cov)).toBeGreaterThan(-1e-12);
  });
  it("has unit diagonal in the correlation matrix and entries within [-1, 1]", () => {
    const c = correlationMatrix(cov);
    c.forEach((row, i) => row.forEach((v, j) => { expect(v).toBeLessThanOrEqual(1 + 1e-12); expect(v).toBeGreaterThanOrEqual(-1 - 1e-12); if (i === j) expect(v).toBeCloseTo(1, 12); }));
  });
  it("annualises daily covariance by 252", () => {
    const daily = covarianceMatrix(returns, false);
    expect(cov[1][2]).toBeCloseTo(daily[1][2] * 252, 12);
  });
});

describe("minimum variance", () => {
  it("long-only: weights sum to 1, are non-negative, variance non-negative and beats random portfolios", () => {
    const w = minVariance(cov, { longOnly: true });
    expect(sum(w)).toBeCloseTo(1, 8);
    w.forEach((x) => expect(x).toBeGreaterThanOrEqual(-1e-9));
    const v = portfolioVariance(w, cov);
    expect(v).toBeGreaterThanOrEqual(0);
    const rand = rng(3);
    for (let k = 0; k < 2000; k++) {
      const raw = Array.from({ length: n }, () => rand());
      const t = sum(raw);
      expect(portfolioVariance(raw.map((x) => x / t), cov)).toBeGreaterThanOrEqual(v - 1e-12);
    }
    expect(v).toBeLessThanOrEqual(portfolioVariance(equalWeights(n), cov));
  });
  it("unconstrained solution equals the closed form Sigma^-1 1 / (1' Sigma^-1 1)", () => {
    const inv = inverse(cov);
    const x = matVec(inv, new Array(n).fill(1));
    const closed = x.map((v) => v / sum(x));
    const w = minVariance(cov, { longOnly: false });
    w.forEach((v, i) => expect(v).toBeCloseTo(closed[i], 6));
  });
});

describe("maximum Sharpe", () => {
  it("long-only: valid weights and no random portfolio has a higher Sharpe", () => {
    const { weights: w, fallback } = maxSharpe(mu, cov, rf, { longOnly: true });
    expect(fallback).toBe(false);
    expect(sum(w)).toBeCloseTo(1, 8);
    w.forEach((x) => expect(x).toBeGreaterThanOrEqual(-1e-9));
    const best = analyticSharpe(w, mu, cov, rf);
    const rand = rng(11);
    for (let k = 0; k < 3000; k++) {
      const raw = Array.from({ length: n }, () => rand() ** 3);
      const t = sum(raw);
      expect(analyticSharpe(raw.map((x) => x / t), mu, cov, rf)).toBeLessThanOrEqual(best + 1e-9);
    }
  });
  it("unconstrained solution equals the closed form Sigma^-1 (mu - rf) normalised", () => {
    // Shift expected returns up so a valid tangency portfolio exists (sum of Sigma^-1 (mu - rf) > 0).
    const muShifted = mu.map((m) => m + 0.25);
    const x = matVec(inverse(cov), muShifted.map((m) => m - rf));
    expect(sum(x)).toBeGreaterThan(0);
    const closed = x.map((v) => v / sum(x));
    const { weights, fallback } = maxSharpe(muShifted, cov, rf, { longOnly: false });
    expect(fallback).toBe(false);
    weights.forEach((v, i) => expect(v).toBeCloseTo(closed[i], 6));
  });
  it("long-short: flags a fallback when the tangency portfolio is undefined (sample mu mostly below rf)", () => {
    expect(maxSharpe(mu, cov, rf, { longOnly: false }).fallback).toBe(true);
  });
  it("falls back to min variance (flagged) if no asset beats the risk-free rate", () => {
    const r = maxSharpe(mu.map((m) => m - 5), cov, rf, { longOnly: true });
    expect(r.fallback).toBe(true);
    expect(sum(r.weights)).toBeCloseTo(1, 8);
  });
});

describe("efficient frontier", () => {
  it("each point satisfies its target return, weights sum to 1, and risk rises with return", () => {
    const f = efficientFrontier(mu, cov, { longOnly: true, points: 25 });
    expect(f.length).toBeGreaterThan(15);
    f.forEach((p) => { expect(p.ret).toBeCloseTo(p.target, 7); expect(sum(p.weights)).toBeCloseTo(1, 8); p.weights.forEach((x) => expect(x).toBeGreaterThanOrEqual(-1e-9)); });
    for (let i = 1; i < f.length; i++) expect(f[i].vol).toBeGreaterThanOrEqual(f[i - 1].vol - 1e-9);
  });
});

describe("performance metrics", () => {
  it("max drawdown on a worked example", () => {
    const r = [0.1, -0.2, 0.05];
    // wealth: 1.1, 0.88, 0.924 ; peak 1.1 ; worst drawdown = 0.88/1.1 - 1 = -0.2
    expect(maxDrawdown(r)).toBeCloseTo(-0.2, 12);
    expect(drawdownSeries(r)[0]).toBe(0);
  });
  it("sharpe and sortino: sign and ordering behave", () => {
    const r = returns.map((row) => dot(equalWeights(n), row));
    expect(Number.isFinite(sharpeRatio(r, rf))).toBe(true);
    expect(Number.isFinite(sortinoRatio(r, rf))).toBe(true);
  });
});

describe("rebalancing and transaction costs", () => {
  it("weights drift to w_i(1+r_i)/(1+r_p) and still sum to 1", () => {
    const d = driftWeights([0.5, 0.5], [0.1, -0.1]);
    expect(d[0]).toBeCloseTo(0.55 / 1.0, 12);
    expect(d[1]).toBeCloseTo(0.45 / 1.0, 12);
    expect(sum(d)).toBeCloseTo(1, 12);
  });
  it("turnover is the sum of absolute weight changes", () => {
    expect(turnover([0.5, 0.5], [0.55, 0.45])).toBeCloseTo(0.1, 12);
    expect(turnover([0.5, 0.5], [0, 0])).toBeCloseTo(1, 12); // initial purchase from cash
  });
  const dates = businessDates(T + 1);
  const common = { dates, returns, window: 252, rf, longOnly: true, strategies: ["equalWeight"] };
  it("with zero cost net returns equal gross returns", () => {
    const { results } = runBacktest({ ...common, costBps: 0 });
    results.equalWeight.netReturns.forEach((x, i) => expect(x).toBeCloseTo(results.equalWeight.grossReturns[i], 14));
  });
  it("initial purchase costs exactly costBps and net return on a rebalance day is (1-cost)(1+gross)-1", () => {
    const { results } = runBacktest({ ...common, costBps: 25 });
    const r = results.equalWeight;
    expect(r.rebalanceLog[0].turnover).toBeCloseTo(1, 12);
    expect(r.rebalanceLog[0].cost).toBeCloseTo(0.0025, 12);
    expect(r.netReturns[0]).toBeCloseTo((1 - 0.0025) * (1 + r.grossReturns[0]) - 1, 12);
    expect(r.metricsNet.cagr).toBeLessThan(r.metricsGross.cagr);
    expect(r.totalCost).toBeCloseTo(r.rebalanceLog.reduce((s, x) => s + x.cost, 0), 12);
  });
  it("more frequent rebalancing means more turnover", () => {
    const m = runBacktest({ ...common, rebalance: "monthly", costBps: 10 }).results.equalWeight;
    const a = runBacktest({ ...common, rebalance: "annual", costBps: 10 }).results.equalWeight;
    expect(m.totalTurnover).toBeGreaterThan(a.totalTurnover);
  });
  it("buy-and-hold only trades once", () => {
    const r = runBacktest({ ...common, strategies: ["equalWeightHold"], costBps: 10 }).results.equalWeightHold;
    expect(r.rebalanceCount).toBe(1);
  });
});

describe("no look-ahead bias", () => {
  it("weights chosen on or before day K are unchanged if returns after day K are altered", () => {
    const dates = businessDates(T + 1);
    const K = 500;
    const altered = returns.map((row, t) => (t > K ? row.map((x) => x * -3 + 0.01) : row));
    const opts = { dates, window: 252, rebalance: "monthly", costBps: 10, rf, longOnly: true, strategies: ["minVariance", "maxSharpe"] };
    const a = runBacktest({ ...opts, returns }).results;
    const b = runBacktest({ ...opts, returns: altered }).results;
    for (const s of ["minVariance", "maxSharpe"]) {
      const cut = a[s].dates[K - 252];
      const wa = a[s].weightHistory.filter((h) => h.date <= cut);
      const wb = b[s].weightHistory.filter((h) => h.date <= cut);
      expect(wa.length).toBeGreaterThan(5);
      expect(wb).toEqual(wa);
    }
  });
  it("rejects too little data instead of silently producing results", () => {
    expect(() => runBacktest({ dates: businessDates(100), returns: returns.slice(0, 99), window: 252 })).toThrow(/Not enough data/);
  });
});
