import { solveQP } from "quadprog";
import { dot, sum } from "./linalg.js";
import { portfolioReturn, portfolioVolatility } from "./metrics.js";

/*
 * Convex QP wrapper around quadprog (Goldfarb-Idnani).
 * quadprog solves  min  -d'x + 1/2 x'Dx   s.t.  A'x >= b  (first `meq` constraints are equalities)
 * and uses 1-based arrays, so this wrapper converts to/from 0-based.
 * constraints: [{ a: number[], b: number, eq?: boolean }]  meaning a'x >= b (or = b if eq).
 * Equality constraints must come first (we sort them).
 */
function solveQuadratic(cov, constraints) {
  const n = cov.length;
  // Tiny ridge keeps D strictly positive definite when the sample covariance is near-singular.
  const ridge = (1e-10 * cov.reduce((s, r, i) => s + r[i], 0)) / n;
  const D = [null, ...cov.map((row, i) => [null, ...row.map((v, j) => v + (i === j ? ridge : 0))])];
  const d = [null, ...new Array(n).fill(0)];
  const sorted = [...constraints.filter((c) => c.eq), ...constraints.filter((c) => !c.eq)];
  const meq = sorted.filter((c) => c.eq).length;
  // Amat is n x q (column k is constraint k); 1-based in both indices.
  const A = [null];
  for (let i = 0; i < n; i++) A.push([null, ...sorted.map((c) => c.a[i])]);
  const bvec = [null, ...sorted.map((c) => c.b)];
  const res = solveQP(D, d, A, bvec, meq);
  if (res.message) throw new Error(`Optimiser failed: ${res.message}`);
  return res.solution.slice(1);
}

function baseConstraints(n, longOnly) {
  const cons = [{ a: new Array(n).fill(1), b: 1, eq: true }]; // sum(w) = 1
  if (longOnly)
    for (let i = 0; i < n; i++) cons.push({ a: Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)), b: 0 }); // w_i >= 0
  return cons;
}

/** Global Minimum Variance: min w'Sigma w  s.t. sum(w)=1 (and w>=0 if longOnly). */
export function minVariance(cov, { longOnly = true } = {}) {
  return solveQuadratic(cov, baseConstraints(cov.length, longOnly));
}

/** Minimum variance for a target annual return (one point on the efficient frontier). */
export function minVarianceForTarget(mu, cov, target, { longOnly = true } = {}) {
  const cons = baseConstraints(cov.length, longOnly);
  cons.push({ a: mu.slice(), b: target, eq: true }); // w'mu = target
  return solveQuadratic(cov, cons);
}

/**
 * Maximum Sharpe (tangency) portfolio.
 * Uses the standard convex reformulation: minimise y'Sigma y  s.t. (mu - rf)'y = 1 (y >= 0 if longOnly),
 * then w = y / sum(y). Maximising the (non-convex) Sharpe ratio directly is thereby avoided.
 * Returns { weights, fallback } - fallback is true if no asset beats rf (tangency undefined) and
 * we return the minimum variance portfolio instead.
 */
export function maxSharpe(mu, cov, rf, { longOnly = true } = {}) {
  const n = cov.length;
  const excess = mu.map((m) => m - rf);
  if (longOnly && Math.max(...excess) <= 0) return { weights: minVariance(cov, { longOnly }), fallback: true };
  const cons = [{ a: excess, b: 1, eq: true }];
  if (longOnly)
    for (let i = 0; i < n; i++) cons.push({ a: Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)), b: 0 });
  let y;
  try {
    y = solveQuadratic(cov, cons);
  } catch {
    return { weights: minVariance(cov, { longOnly }), fallback: true };
  }
  const s = sum(y);
  if (!(s > 1e-12)) return { weights: minVariance(cov, { longOnly }), fallback: true };
  return { weights: y.map((v) => v / s), fallback: false };
}

export function equalWeights(n) {
  return new Array(n).fill(1 / n);
}

/**
 * Efficient frontier: for `points` targets between the GMV return and the highest feasible return,
 * minimise variance. Long-only upper bound is max(mu); with shorts we extend 50% beyond it.
 */
export function efficientFrontier(mu, cov, { longOnly = true, points = 40 } = {}) {
  const wGmv = minVariance(cov, { longOnly });
  const lo = portfolioReturn(wGmv, mu);
  const maxMu = Math.max(...mu);
  const hi = longOnly ? maxMu : maxMu + 0.5 * (maxMu - lo);
  const out = [];
  for (let k = 0; k < points; k++) {
    const target = lo + ((hi - lo) * k) / (points - 1);
    try {
      const w = minVarianceForTarget(mu, cov, target, { longOnly });
      out.push({ target, ret: portfolioReturn(w, mu), vol: portfolioVolatility(w, cov), weights: w });
    } catch {
      /* infeasible target (numerical edge at the boundary) - skip */
    }
  }
  return out;
}

/** Capital Allocation Line points: mix the tangency portfolio with the risk-free asset. */
export function capitalAllocationLine(muT, volT, rf, maxLeverage = 1.5, points = 20) {
  const out = [];
  for (let k = 0; k < points; k++) {
    const alpha = (maxLeverage * k) / (points - 1); // fraction in tangency portfolio
    out.push({ alpha, vol: alpha * volT, ret: rf + alpha * (muT - rf) });
  }
  return out;
}

export { dot };
