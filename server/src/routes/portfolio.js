import { Router } from "express";
import mongoose from "mongoose";
import Analysis from "../models/Analysis.js";
import { DataError, cleanTickers, fetchAlignedPrices } from "../data/yahoo.js";
import { analyze } from "../finance/analysis.js";
import { runBacktest } from "../finance/backtest.js";
import { simpleReturns } from "../finance/returns.js";
import { drawdownSeries, performanceSummary, wealthCurve } from "../finance/metrics.js";
import { num, parseCommon, parseDateRange, parseInlinePrices } from "../validate.js";

const router = Router();
const DEFAULT_TICKERS = ["AAPL", "MSFT", "GOOGL", "AMZN", "NVDA", "JPM", "JNJ", "XOM", "PG", "KO"];
const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);

/** Get an aligned price table either from inline data or from Yahoo Finance. */
async function loadPrices(body, extraTickers = []) {
  if (body.prices) return { table: parseInlinePrices(body.prices), source: "inline" };
  const tickers = cleanTickers(body.tickers ?? DEFAULT_TICKERS);
  if (tickers.length < 2) throw new DataError("Provide at least 2 tickers", 400);
  if (tickers.length > 30) throw new DataError("At most 30 tickers", 400);
  const { start, end } = parseDateRange(body);
  const all = [...new Set([...tickers, ...extraTickers])];
  const table = await fetchAlignedPrices(all, start, end);
  return { table, source: "yahoo-finance", requested: tickers };
}

function subsetColumns(table, cols) {
  const idx = cols.map((c) => table.tickers.indexOf(c));
  return { ...table, tickers: cols, prices: table.prices.map((row) => idx.map((i) => row[i])) };
}

router.post("/analyze", wrap(async (req, res) => {
  const { rf, longOnly } = parseCommon(req.body);
  const { table, source } = await loadPrices(req.body);
  if (table.prices.length < 60) throw new DataError("Need at least 60 observations", 422);
  const result = analyze({ ...table, rf, longOnly });
  result.meta.source = source;
  result.meta.droppedDates = table.droppedDates ?? 0;
  result.meta.firstDates = table.firstDates;
  res.json(result);
}));

router.post("/backtest", wrap(async (req, res) => {
  const { rf, longOnly } = parseCommon(req.body);
  const window = num(req.body.window, "window", { min: 30, max: 1500, fallback: 252 });
  const costBps = num(req.body.costBps, "costBps", { min: 0, max: 500, fallback: 10 });
  const rebalance = req.body.rebalance ?? "monthly";
  const benchmark = req.body.prices ? null : String(req.body.benchmark ?? "SPY").toUpperCase() || null;
  const { table: full, source, requested } = await loadPrices(req.body, benchmark ? [benchmark] : []);
  const assetCols = req.body.prices ? full.tickers : requested;
  const assets = subsetColumns(full, assetCols);
  const returns = simpleReturns(assets.prices);
  const out = runBacktest({ dates: assets.dates, returns, window, rebalance, costBps, rf, longOnly });
  out.meta = { tickers: assetCols, source, observations: returns.length, firstDates: full.firstDates ?? null };

  if (benchmark && full.tickers.includes(benchmark)) {
    const bench = subsetColumns(full, [benchmark]);
    const br = simpleReturns(bench.prices).map((r) => r[0]).slice(window);
    out.benchmark = {
      label: `${benchmark} (buy & hold)`, dates: out.results.equalWeight.dates,
      wealth: wealthCurve(br), drawdown: drawdownSeries(br), metrics: performanceSummary(br, rf),
    };
  }
  res.json(out);
}));

// ---- persistence (requires MongoDB) ----
function requireDb(_req, res, next) {
  if (mongoose.connection.readyState !== 1)
    return res.status(503).json({ error: "MongoDB is not connected; saving is unavailable. Set MONGODB_URI and restart the server." });
  next();
}

router.get("/analyses", requireDb, wrap(async (_req, res) => {
  res.json(await Analysis.find({}, "name kind params createdAt").sort({ createdAt: -1 }).limit(100).lean());
}));
router.get("/analyses/:id", requireDb, wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new DataError("Invalid id", 400);
  const doc = await Analysis.findById(req.params.id).lean();
  if (!doc) throw new DataError("Not found", 404);
  res.json(doc);
}));
router.post("/analyses", requireDb, wrap(async (req, res) => {
  const { name, kind, params, result } = req.body ?? {};
  if (!name || !["analysis", "backtest"].includes(kind) || !params || !result) throw new DataError("name, kind, params and result are required", 400);
  res.status(201).json(await Analysis.create({ name, kind, params, result }));
}));
router.delete("/analyses/:id", requireDb, wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new DataError("Invalid id", 400);
  await Analysis.findByIdAndDelete(req.params.id);
  res.status(204).end();
}));

export default router;
