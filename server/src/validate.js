import { DataError, cleanTickers } from "./data/yahoo.js";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function num(value, name, { min = -Infinity, max = Infinity, fallback } = {}) {
  if (value === undefined || value === null || value === "") {
    if (fallback !== undefined) return fallback;
    throw new DataError(`${name} is required`, 400);
  }
  const x = Number(value);
  if (!Number.isFinite(x) || x < min || x > max) throw new DataError(`${name} must be a number between ${min} and ${max}`, 400);
  return x;
}

export function parseCommon(body) {
  const rf = num(body.rf, "rf", { min: -0.05, max: 0.5, fallback: 0.02 });
  const longOnly = body.longOnly === undefined ? true : Boolean(body.longOnly);
  return { rf, longOnly };
}

/** Validates an inline price table: { tickers, dates, prices } with strictly positive finite prices. */
export function parseInlinePrices(p) {
  if (!p || !Array.isArray(p.tickers) || !Array.isArray(p.dates) || !Array.isArray(p.prices))
    throw new DataError("prices must be { tickers: [], dates: [], prices: [[...]] }", 400);
  if (p.prices.length !== p.dates.length) throw new DataError("prices rows must match dates length", 400);
  const tickers = cleanTickers(p.tickers);
  for (const row of p.prices) {
    if (!Array.isArray(row) || row.length !== tickers.length || row.some((x) => !(Number(x) > 0) || !Number.isFinite(Number(x))))
      throw new DataError("every prices row needs one positive finite price per ticker", 400);
  }
  for (let i = 1; i < p.dates.length; i++) if (!(p.dates[i] > p.dates[i - 1])) throw new DataError("dates must be strictly increasing", 400);
  return { tickers, dates: p.dates, prices: p.prices.map((r) => r.map(Number)) };
}

export function parseDateRange(body) {
  const start = body.start ?? "2019-01-01";
  const end = body.end ?? new Date().toISOString().slice(0, 10);
  if (!DATE_RE.test(start) || !DATE_RE.test(end) || start >= end) throw new DataError("start and end must be YYYY-MM-DD with start < end", 400);
  return { start, end };
}
