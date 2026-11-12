import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { businessDates, pricesFromReturns, syntheticReturns } from "./helpers.js";

const app = createApp();
const T = 700;
const tickers = ["AAA", "BBB", "CCC", "DDD", "EEE"];
const prices = { tickers, dates: businessDates(T + 1), prices: pricesFromReturns(syntheticReturns(T)) };

describe("API", () => {
  it("health", async () => {
    const r = await request(app).get("/api/health");
    expect(r.body.ok).toBe(true);
  });
  it("POST /api/analyze returns portfolios whose weights sum to 1", async () => {
    const r = await request(app).post("/api/analyze").send({ prices, rf: 0.02 });
    expect(r.status).toBe(200);
    for (const p of Object.values(r.body.portfolios)) {
      expect(p.weights.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 4);
      expect(p.volatility).toBeGreaterThan(0);
    }
    expect(r.body.portfolios.minVariance.volatility).toBeLessThanOrEqual(r.body.portfolios.equalWeight.volatility + 1e-9);
    expect(r.body.portfolios.maxSharpe.sharpe).toBeGreaterThanOrEqual(r.body.portfolios.equalWeight.sharpe - 1e-9);
    expect(r.body.frontier.length).toBeGreaterThan(10);
    expect(r.body.meta.source).toBe("inline");
  });
  it("POST /api/backtest returns all strategies", async () => {
    const r = await request(app).post("/api/backtest").send({ prices, window: 252, rebalance: "quarterly", costBps: 10 });
    expect(r.status).toBe(200);
    expect(Object.keys(r.body.results)).toEqual(["equalWeight", "equalWeightHold", "minVariance", "maxSharpe"]);
    expect(r.body.results.minVariance.metricsNet.cagr).toBeLessThanOrEqual(r.body.results.minVariance.metricsGross.cagr);
  });
  it("rejects bad input with 400 and clear messages", async () => {
    expect((await request(app).post("/api/analyze").send({ tickers: ["AAPL", "bad ticker!"] })).status).toBe(400);
    expect((await request(app).post("/api/analyze").send({ prices: { ...prices, prices: [[1]] } })).status).toBe(400);
    const r = await request(app).post("/api/backtest").send({ prices, rebalance: "weekly" });
    expect(r.status).toBe(400);
    expect(r.body.error).toMatch(/rebalance/);
  });
  it("save endpoints report 503 when MongoDB is not connected", async () => {
    const r = await request(app).get("/api/analyses");
    expect(r.status).toBe(503);
  });
});
