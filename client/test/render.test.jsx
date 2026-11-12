// Smoke test: every tab renders without throwing, using real API output captured from a live run.
import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import AnalysisView from "../src/components/AnalysisView.jsx";
import BacktestView from "../src/components/BacktestView.jsx";
import analysis from "./fixture-analysis.json";
import backtest from "./fixture-backtest.json";

describe("views render", () => {
  for (const tab of ["overview", "frontier", "weights", "performance"])
    it(`analysis/${tab}`, () => expect(renderToString(<AnalysisView data={analysis} tab={tab} />).length).toBeGreaterThan(100));
  for (const tab of ["btMetrics", "btPerformance", "btWeights"])
    it(`backtest/${tab}`, () => expect(renderToString(<BacktestView data={backtest} tab={tab} />).length).toBeGreaterThan(100));
  it("overview contains the asset table and the correlation heatmap", () => {
    const html = renderToString(<AnalysisView data={analysis} tab="overview" />);
    expect(html).toContain("NVDA");
    expect(html).toContain("Correlation matrix");
  });
  it("metrics table lists benchmark and all strategies", () => {
    const html = renderToString(<BacktestView data={backtest} tab="btMetrics" />);
    for (const s of ["Equal weight (rebalanced)", "Min variance", "Max Sharpe", "SPY (buy &amp; hold)"]) expect(html).toContain(s);
  });
});
