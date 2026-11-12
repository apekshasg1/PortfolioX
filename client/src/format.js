export const PALETTE = ["#3b7dd8", "#e0742f", "#1fa67a", "#9a6ae0", "#d4a417", "#d9508a", "#3fa8c4", "#8e9d3c", "#b5653f", "#6f7f98"];
export const STRATEGY_COLORS = { equalWeight: "#3b7dd8", equalWeightHold: "#8e9d3c", minVariance: "#1fa67a", maxSharpe: "#e0742f", benchmark: "#9a6ae0" };

export const pct = (x, d = 1) => (x == null || !Number.isFinite(x) ? "n/a" : `${(x * 100).toFixed(d)}%`);
export const num2 = (x) => (x == null || !Number.isFinite(x) ? "n/a" : x.toFixed(2));

/** Keep at most `max` points so long daily series render quickly. */
export function downsample(arr, max = 500) {
  if (arr.length <= max) return arr;
  const step = Math.ceil(arr.length / max);
  return arr.filter((_, i) => i % step === 0 || i === arr.length - 1);
}

/** Rolling annualised volatility (window days) from a daily return series. */
export function rollingVol(returns, window = 63) {
  const out = new Array(returns.length).fill(null);
  for (let i = window - 1; i < returns.length; i++) {
    const w = returns.slice(i - window + 1, i + 1);
    const m = w.reduce((a, b) => a + b, 0) / window;
    const v = w.reduce((s, r) => s + (r - m) ** 2, 0) / (window - 1);
    out[i] = Math.sqrt(v * 252);
  }
  return out;
}
