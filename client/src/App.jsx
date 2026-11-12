import { useState } from "react";
import { runAnalysis, runBacktest, saveRun } from "./api.js";
import AnalysisView from "./components/AnalysisView.jsx";
import BacktestView from "./components/BacktestView.jsx";
import SavedPanel from "./components/SavedPanel.jsx";

const DEFAULTS = {
  tickers: "AAPL, MSFT, GOOGL, AMZN, NVDA, JPM, JNJ, XOM, PG, KO",
  start: "2015-01-01",
  end: new Date().toISOString().slice(0, 10),
  rfPercent: 2,
  longOnly: true,
  window: 252,
  rebalance: "monthly",
  costBps: 10,
  benchmark: "SPY",
};

const ANALYSIS_TABS = [["overview", "Overview"], ["frontier", "Efficient frontier"], ["weights", "Weights"], ["performance", "In-sample performance"]];
const BACKTEST_TABS = [["btMetrics", "Metrics and costs"], ["btPerformance", "Performance"], ["btWeights", "Weights over time"]];

export default function App() {
  const [form, setForm] = useState(DEFAULTS);
  const [mode, setMode] = useState("analysis"); // analysis | backtest | saved
  const [tab, setTab] = useState("overview");
  const [analysis, setAnalysis] = useState(null);
  const [backtest, setBacktest] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [savedKey, setSavedKey] = useState(0);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const params = () => ({
    tickers: form.tickers.split(/[\s,]+/).filter(Boolean),
    start: form.start, end: form.end, rf: Number(form.rfPercent) / 100, longOnly: form.longOnly,
    window: Number(form.window), rebalance: form.rebalance, costBps: Number(form.costBps), benchmark: form.benchmark.trim() || null,
  });

  async function run(kind) {
    setLoading(true); setError(""); setNotice("");
    try {
      if (kind === "analysis") { setAnalysis(await runAnalysis(params())); setMode("analysis"); setTab("overview"); }
      else { setBacktest(await runBacktest(params())); setMode("backtest"); setTab("btMetrics"); }
    } catch (e) { setError(e.message); } finally { setLoading(false); }
  }

  async function save() {
    const kind = mode === "backtest" ? "backtest" : "analysis";
    const result = kind === "backtest" ? backtest : analysis;
    const name = window.prompt("Name for this run:", `${kind} ${form.tickers.split(/[\s,]+/).slice(0, 3).join("/")}... ${new Date().toLocaleDateString()}`);
    if (!name) return;
    try { await saveRun({ name, kind, params: params(), result }); setNotice("Saved."); setSavedKey((k) => k + 1); }
    catch (e) { setError(e.message); }
  }

  function loadSaved(doc) {
    if (doc.kind === "backtest") { setBacktest(doc.result); setMode("backtest"); setTab("btMetrics"); }
    else { setAnalysis(doc.result); setMode("analysis"); setTab("overview"); }
  }

  const tabs = mode === "backtest" ? BACKTEST_TABS : mode === "analysis" ? ANALYSIS_TABS : [];
  const canSave = (mode === "analysis" && analysis) || (mode === "backtest" && backtest);

  return (
    <div className="wrap">
      <h1>PortfolioX</h1>
      <p className="sub">Markowitz portfolio optimisation, efficient frontier, transaction costs and out-of-sample backtesting. Data: Yahoo Finance (adjusted close).</p>

      <div className="panel">
        <div className="grid">
          <label style={{ gridColumn: "1 / -1" }}>Tickers (2 to 30, comma separated)<textarea rows={2} value={form.tickers} onChange={set("tickers")} /></label>
          <label>Start<input type="date" value={form.start} onChange={set("start")} /></label>
          <label>End<input type="date" value={form.end} onChange={set("end")} /></label>
          <label>Risk-free rate (% / year)<input type="number" step="0.1" value={form.rfPercent} onChange={set("rfPercent")} /></label>
          <label>Benchmark (backtest)<input value={form.benchmark} onChange={set("benchmark")} /></label>
          <label>Estimation window (days)<input type="number" min="30" value={form.window} onChange={set("window")} /></label>
          <label>Rebalance<select value={form.rebalance} onChange={set("rebalance")}><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="annual">Annual</option></select></label>
          <label>Transaction cost (bps per trade)<input type="number" min="0" step="1" value={form.costBps} onChange={set("costBps")} /></label>
          <label className="check" style={{ alignSelf: "end" }}><input type="checkbox" checked={form.longOnly} onChange={set("longOnly")} />Long-only (no short selling)</label>
        </div>
        <div className="row">
          <button disabled={loading} onClick={() => run("analysis")}>{loading ? "Working..." : "Run analysis"}</button>
          <button disabled={loading} onClick={() => run("backtest")}>Run out-of-sample backtest</button>
          <button className="ghost" disabled={!canSave} onClick={save}>Save run</button>
          <button className="ghost" onClick={() => setMode("saved")}>Saved runs</button>
          {notice && <span className="note">{notice}</span>}
        </div>
        <p className="note">Fetching several years for 10 tickers takes a few seconds. If Yahoo Finance fails for any ticker, the request fails; no data is invented or filled in.</p>
      </div>

      {error && <div className="error">{error}</div>}

      {tabs.length > 0 && (
        <div className="tabs">
          {tabs.map(([id, label]) => (<button key={id} className={`tab ${tab === id ? "active" : ""}`} onClick={() => setTab(id)}>{label}</button>))}
        </div>
      )}
      {mode === "analysis" && analysis && <AnalysisView data={analysis} tab={tab} />}
      {mode === "analysis" && !analysis && <p className="note">Press "Run analysis" to fetch data and optimise.</p>}
      {mode === "backtest" && backtest && <BacktestView data={backtest} tab={tab} />}
      {mode === "backtest" && !backtest && <p className="note">Press "Run out-of-sample backtest".</p>}
      {mode === "saved" && <SavedPanel refreshKey={savedKey} onLoad={loadSaved} />}
    </div>
  );
}
