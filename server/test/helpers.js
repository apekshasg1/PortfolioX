// Deterministic SYNTHETIC data used only for tests (never served by the app as market data).
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function gaussian(rand) {
  return Math.sqrt(-2 * Math.log(rand() + 1e-12)) * Math.cos(2 * Math.PI * rand());
}
export function businessDates(count, start = "2020-01-01") {
  const out = [];
  const d = new Date(start + "T00:00:00Z");
  while (out.length < count) {
    if (d.getUTCDay() % 6 !== 0) out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}
/** One-factor model returns: r_i = beta_i * market + idio_i, with differing drifts. */
export function syntheticReturns(T, n = 5, seed = 7) {
  const rand = rng(seed);
  const betas = [0.6, 0.9, 1.1, 1.3, 0.3].slice(0, n);
  const drift = [0.0003, 0.0004, 0.0005, 0.0006, 0.0001].slice(0, n);
  const idio = [0.008, 0.01, 0.012, 0.015, 0.005].slice(0, n);
  return Array.from({ length: T }, () => {
    const m = 0.01 * gaussian(rand);
    return betas.map((b, i) => drift[i] + b * m + idio[i] * gaussian(rand));
  });
}
export function pricesFromReturns(returns) {
  const rows = [returns[0].map(() => 100)];
  for (const r of returns) rows.push(rows.at(-1).map((p, i) => p * (1 + r[i])));
  return rows;
}
export function inverse(M) {
  const n = M.length;
  const A = M.map((r, i) => [...r, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    const d = A[c][c];
    A[c] = A[c].map((v) => v / d);
    for (let r = 0; r < n; r++) if (r !== c) { const f = A[r][c]; A[r] = A[r].map((v, k) => v - f * A[c][k]); }
  }
  return A.map((r) => r.slice(n));
}
