import YahooFinance from "yahoo-finance2";

const yahooFinance = new YahooFinance({ suppressNotices: ["yahooSurvey"] });

export class DataError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

const TICKER_RE = /^[A-Z0-9.\-^=]{1,12}$/;

export function cleanTickers(input) {
  const list = (Array.isArray(input) ? input : String(input ?? "").split(/[\s,]+/))
    .map((t) => String(t).trim().toUpperCase())
    .filter(Boolean);
  const unique = [...new Set(list)];
  for (const t of unique) if (!TICKER_RE.test(t)) throw new DataError(`Invalid ticker symbol: ${t}`, 400);
  return unique;
}

async function fetchOne(ticker, start, end) {
  try {
    const res = await yahooFinance.chart(ticker, { period1: start, period2: end, interval: "1d" });
    const rows = (res.quotes ?? []).filter((q) => q.adjclose != null && Number.isFinite(q.adjclose) && q.adjclose > 0);
    if (rows.length === 0) throw new Error("no price data returned");
    return new Map(rows.map((q) => [new Date(q.date).toISOString().slice(0, 10), q.adjclose]));
  } catch (err) {
    throw new DataError(`Could not retrieve data for ${ticker}: ${err.message}`);
  }
}

/**
 * Fetch adjusted close prices and align them on dates where EVERY ticker has a price (inner join).
 * Nothing is filled or fabricated: if the API fails for any ticker the whole request fails.
 * Returns { dates, tickers, prices (T x n), firstDates, droppedDates }.
 */
export async function fetchAlignedPrices(tickers, start, end) {
  const maps = await Promise.all(tickers.map((t) => fetchOne(t, start, end)));
  return alignPrices(tickers, maps);
}

export function alignPrices(tickers, maps) {
  const allDates = new Set();
  maps.forEach((m) => m.forEach((_, d) => allDates.add(d)));
  const dates = [...allDates].filter((d) => maps.every((m) => m.has(d))).sort();
  if (dates.length < 2) throw new DataError("Tickers share fewer than 2 common trading dates", 422);
  return {
    dates,
    tickers,
    prices: dates.map((d) => maps.map((m) => m.get(d))),
    firstDates: Object.fromEntries(tickers.map((t, i) => [t, [...maps[i].keys()].sort()[0]])),
    droppedDates: allDates.size - dates.length,
  };
}
