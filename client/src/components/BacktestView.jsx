import { useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Chart from "./Chart.jsx";
import MetricsTable from "./MetricsTable.jsx";
import { PALETTE, STRATEGY_COLORS, downsample, pct, rollingVol } from "../format.js";

const axisProps = { tick: { fill: "currentColor", fontSize: 12 }, stroke: "currentColor" };
const tip = { contentStyle: { background: "var(--panel)", border: "1px solid var(--border)", color: "var(--text)" } };

export default function BacktestView({ data, tab }) {
  const { results, benchmark, meta } = data;
  const keys = Object.keys(results);
  const [weightStrategy, setWeightStrategy] = useState("maxSharpe");
  const dates = results[keys[0]].dates;

  if (tab === "btMetrics") {
    const rows = keys.map((k) => ({ label: results[k].label, m: results[k].metricsNet, turnover: results[k].annualTurnover, cost: results[k].totalCost }));
    if (benchmark) rows.push({ label: benchmark.label, m: benchmark.metrics, turnover: null, cost: null });
    const costData = keys.map((k) => ({ name: results[k].label, Gross: +(results[k].metricsGross.cagr * 100).toFixed(2), Net: +(results[k].metricsNet.cagr * 100).toFixed(2) }));
    return (
      <>
        <div className="panel">
          <h2>Out-of-sample performance (net of transaction costs)</h2>
          <p className="note">
            Rolling {data.window}-day estimation window, {data.rebalance} rebalancing, {data.costBps} bps cost per unit of traded value, {data.longOnly ? "long-only" : "long-short"}.
            Evaluation period {data.startDate} to {data.endDate}. Each rebalance uses only returns before the rebalance date (no look-ahead). Total costs = sum of per-rebalance costs as a fraction of portfolio value.
          </p>
          <MetricsTable rows={rows} showTurnover />
        </div>
        <Chart title="CAGR before and after transaction costs" reading="Gap between the bars is the return lost to trading. Strategies whose weights change a lot from one window to the next (typically Max Sharpe) pay the most; buy-and-hold pays only the initial purchase.">
          <ResponsiveContainer>
            <BarChart data={costData}>
              <CartesianGrid stroke="var(--border)" />
              <XAxis dataKey="name" {...axisProps} interval={0} />
              <YAxis unit="%" {...axisProps} label={{ value: "CAGR (%)", angle: -90, position: "insideLeft", fill: "currentColor" }} />
              <Tooltip {...tip} formatter={(v) => `${v}%`} />
              <Legend />
              <Bar dataKey="Gross" fill={PALETTE[0]} />
              <Bar dataKey="Net" fill={PALETTE[1]} />
            </BarChart>
          </ResponsiveContainer>
        </Chart>
      </>
    );
  }

  if (tab === "btPerformance") {
    const wealth = dates.map((d, i) => ({
      date: d,
      ...Object.fromEntries(keys.map((k) => [k, +results[k].wealthNet[i].toFixed(4)])),
      ...(benchmark ? { benchmark: +benchmark.wealth[i].toFixed(4) } : {}),
    }));
    const dd = dates.map((d, i) => ({
      date: d,
      ...Object.fromEntries(keys.map((k) => [k, +(results[k].drawdownNet[i] * 100).toFixed(3)])),
      ...(benchmark ? { benchmark: +(benchmark.drawdown[i] * 100).toFixed(3) } : {}),
    }));
    const vols = Object.fromEntries(keys.map((k) => [k, rollingVol(results[k].netReturns)]));
    const vol = dates.map((d, i) => ({ date: d, ...Object.fromEntries(keys.map((k) => [k, vols[k][i] == null ? null : +(vols[k][i] * 100).toFixed(2)])) }));
    const lines = (map) => [...keys.map((k) => ({ k, name: results[k].label, c: STRATEGY_COLORS[k] })), ...(benchmark ? [{ k: "benchmark", name: benchmark.label, c: STRATEGY_COLORS.benchmark }] : [])].map((s) => map(s));
    return (
      <>
        <Chart title="Cumulative out-of-sample growth of 1 (net of costs)" reading="Each strategy starts at 1 on the first evaluation day. This is the honest comparison: weights at every date were chosen from earlier data only.">
          <ResponsiveContainer><LineChart data={downsample(wealth)}>
            <CartesianGrid stroke="var(--border)" /><XAxis dataKey="date" {...axisProps} minTickGap={50} /><YAxis {...axisProps} label={{ value: "Wealth (start = 1)", angle: -90, position: "insideLeft", fill: "currentColor" }} /><Tooltip {...tip} /><Legend />
            {lines((s) => <Line key={s.k} dataKey={s.k} name={s.name} stroke={s.c} dot={false} strokeWidth={2} />)}
          </LineChart></ResponsiveContainer>
        </Chart>
        <Chart title="Drawdowns (out-of-sample)" reading="Minimum variance should show shallower drawdowns than the concentrated Max Sharpe portfolio; whether it does in a given period is an empirical question, not a guarantee.">
          <ResponsiveContainer><AreaChart data={downsample(dd)}>
            <CartesianGrid stroke="var(--border)" /><XAxis dataKey="date" {...axisProps} minTickGap={50} /><YAxis unit="%" {...axisProps} label={{ value: "Drawdown (%)", angle: -90, position: "insideLeft", fill: "currentColor" }} /><Tooltip {...tip} formatter={(v) => `${v}%`} /><Legend />
            {lines((s) => <Area key={s.k} dataKey={s.k} name={s.name} stroke={s.c} fill={s.c} fillOpacity={0.12} dot={false} />)}
          </AreaChart></ResponsiveContainer>
        </Chart>
        <Chart title="Rolling 63-day volatility (annualised)" reading="Volatility is not constant: it spikes in stress periods (e.g. March 2020). A covariance matrix estimated in calm times understates risk in turbulent ones.">
          <ResponsiveContainer><LineChart data={downsample(vol)}>
            <CartesianGrid stroke="var(--border)" /><XAxis dataKey="date" {...axisProps} minTickGap={50} /><YAxis unit="%" {...axisProps} label={{ value: "Volatility (%)", angle: -90, position: "insideLeft", fill: "currentColor" }} /><Tooltip {...tip} formatter={(v) => `${v}%`} /><Legend />
            {keys.map((k) => <Line key={k} dataKey={k} name={results[k].label} stroke={STRATEGY_COLORS[k]} dot={false} strokeWidth={1.8} connectNulls={false} />)}
          </LineChart></ResponsiveContainer>
        </Chart>
      </>
    );
  }

  // btWeights
  const strat = results[weightStrategy];
  const wdata = downsample(strat.weightHistory.map((h) => ({ date: h.date, ...Object.fromEntries(meta.tickers.map((t, i) => [t, +(h.weights[i] * 100).toFixed(2)])) })));
  return (
    <>
      <div className="panel">
        <label style={{ maxWidth: 260 }}>Strategy
          <select value={weightStrategy} onChange={(e) => setWeightStrategy(e.target.value)}>
            {keys.map((k) => (<option key={k} value={k}>{results[k].label}</option>))}
          </select>
        </label>
        <p className="note">{strat.rebalanceCount} rebalances, average turnover {(strat.annualTurnover * 100).toFixed(0)}% per year, total costs {pct(strat.totalCost, 2)} of portfolio value.</p>
      </div>
      <Chart title={`Portfolio weights over time: ${strat.label}`} height={400}
        reading="Between rebalances weights drift with market moves (winners grow), then snap back to the new target at each rebalance. Large jumps in the optimised strategies show how sensitive mean-variance weights are to the estimation window, and each jump costs money.">
        <ResponsiveContainer><AreaChart data={wdata}>
          <CartesianGrid stroke="var(--border)" /><XAxis dataKey="date" {...axisProps} minTickGap={50} /><YAxis unit="%" {...axisProps} domain={data.longOnly ? [0, 100] : ["auto", "auto"]} label={{ value: "Weight (%)", angle: -90, position: "insideLeft", fill: "currentColor" }} /><Tooltip {...tip} formatter={(v) => `${v}%`} /><Legend />
          {meta.tickers.map((t, i) => (<Area key={t} dataKey={t} stackId="w" stroke={PALETTE[i % PALETTE.length]} fill={PALETTE[i % PALETTE.length]} fillOpacity={0.85} dot={false} />))}
        </AreaChart></ResponsiveContainer>
      </Chart>
    </>
  );
}
