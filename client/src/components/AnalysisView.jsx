import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, LabelList, Line, LineChart, Pie, PieChart, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis,
} from "recharts";
import Chart from "./Chart.jsx";
import Heatmap from "./Heatmap.jsx";
import MetricsTable from "./MetricsTable.jsx";
import { PALETTE, STRATEGY_COLORS, downsample, num2, pct } from "../format.js";

const axisProps = { tick: { fill: "currentColor", fontSize: 12 }, stroke: "currentColor" };
const tip = { contentStyle: { background: "var(--panel)", border: "1px solid var(--border)", color: "var(--text)" } };
const p100 = (x) => +(x * 100).toFixed(3);

export default function AnalysisView({ data, tab }) {
  const { meta, assets, portfolios, frontier, cal, correlation } = data;
  const keys = Object.keys(portfolios);
  const color = (k) => STRATEGY_COLORS[k];

  if (tab === "overview") {
    return (
      <>
        <div className="panel">
          <h2>Data and assumptions</h2>
          <p className="note">
            {meta.tickers.length} assets, {meta.startDate} to {meta.endDate}, {meta.observations} daily observations from {meta.source}.
            Returns: {meta.returnType}. Annualised with {meta.annualisationDays} trading days (mean x 252, covariance x 252). Risk-free rate {pct(meta.rf)}.{" "}
            {meta.longOnly ? "Long-only (no short selling)." : "Long-short (negative weights allowed)."} All numbers on this tab are <b>in-sample</b>: the optimiser has seen this very data, so they are optimistic. See the Backtest tab for out-of-sample evidence.
            {meta.droppedDates > 0 && ` ${meta.droppedDates} dates were dropped because at least one ticker had no price that day.`}
            {meta.tangencyFallback && " No valid tangency portfolio exists for these inputs; the Max Sharpe row shows the minimum variance portfolio."}
          </p>
        </div>
        <div className="panel scroll">
          <h2>Individual assets</h2>
          <table>
            <thead><tr><th>Ticker</th><th>Expected return (arith.)</th><th>Geometric return</th><th>Volatility</th><th>Sharpe</th></tr></thead>
            <tbody>
              {assets.map((a) => (
                <tr key={a.ticker}><td>{a.ticker}</td><td>{pct(a.expectedReturn)}</td><td>{pct(a.geometricReturn)}</td><td>{pct(a.volatility)}</td><td>{num2((a.expectedReturn - meta.rf) / a.volatility)}</td></tr>
              ))}
            </tbody>
          </table>
          <p className="note">Arithmetic mean exceeds geometric return by roughly half the variance (volatility drag). Use arithmetic for one-period expectations, geometric for compound growth.</p>
        </div>
        <div className="panel">
          <h2>Correlation matrix</h2>
          <Heatmap labels={meta.tickers} matrix={correlation} />
          <p className="note">Lower (or negative) correlations between assets give the optimiser more diversification to exploit. Sectors that cluster at high correlation (e.g. large tech) add less diversification than their count suggests.</p>
        </div>
      </>
    );
  }

  if (tab === "frontier") {
    const frontierData = frontier.map((p) => ({ x: p100(p.vol), y: p100(p.ret) }));
    const calData = cal.map((p) => ({ x: p100(p.vol), y: p100(p.ret) }));
    const assetData = assets.map((a) => ({ x: p100(a.volatility), y: p100(a.expectedReturn), name: a.ticker }));
    const special = keys.map((k) => ({ x: p100(portfolios[k].volatility), y: p100(portfolios[k].expectedReturn), name: portfolios[k].label, key: k }));
    return (
      <Chart
        title="Efficient frontier and capital allocation line"
        height={460}
        reading="Each point on the frontier is the lowest-risk long-only mix for its return; only the upper branch from the minimum variance portfolio upward is efficient. The straight line (capital allocation line) mixes the tangency portfolio with the risk-free asset; its slope is the maximum Sharpe ratio. Assets sit inside the frontier because combining them reduces risk."
      >
        <ResponsiveContainer>
          <ScatterChart margin={{ top: 10, right: 20, bottom: 30, left: 10 }}>
            <CartesianGrid stroke="var(--border)" />
            <XAxis type="number" dataKey="x" name="Volatility" unit="%" {...axisProps} label={{ value: "Annualised volatility (%)", position: "bottom", fill: "currentColor", offset: 10 }} domain={["auto", "auto"]} />
            <YAxis type="number" dataKey="y" name="Return" unit="%" {...axisProps} label={{ value: "Expected annual return (%)", angle: -90, position: "insideLeft", fill: "currentColor" }} domain={["auto", "auto"]} />
            <Tooltip {...tip} cursor={{ strokeDasharray: "3 3" }} />
            <Legend verticalAlign="top" />
            <Scatter name="Efficient frontier" data={frontierData} line={{ stroke: PALETTE[0], strokeWidth: 2.5 }} shape={() => null} legendType="line" fill={PALETTE[0]} />
            <Scatter name="Capital allocation line" data={calData} line={{ stroke: PALETTE[4], strokeDasharray: "6 4", strokeWidth: 2 }} shape={() => null} legendType="line" fill={PALETTE[4]} />
            <Scatter name="Assets" data={assetData} fill={PALETTE[9]}>
              <LabelList dataKey="name" position="right" fill="currentColor" fontSize={11} />
            </Scatter>
            {special.map((s) => (
              <Scatter key={s.key} name={s.name} data={[s]} fill={color(s.key)} shape="diamond" legendType="diamond" />
            ))}
          </ScatterChart>
        </ResponsiveContainer>
      </Chart>
    );
  }

  if (tab === "weights") {
    const barData = meta.tickers.map((t, i) => ({ ticker: t, ...Object.fromEntries(keys.map((k) => [k, p100(portfolios[k].weights[i])])) }));
    return (
      <>
        <Chart title="Portfolio weights compared" reading="Equal weight spreads risk evenly. Minimum variance concentrates in low-volatility, low-correlation names. Max Sharpe concentrates in whatever had the best historical return per unit of risk, which is why it is the least stable of the three (see the Backtest tab).">
          <ResponsiveContainer>
            <BarChart data={barData}>
              <CartesianGrid stroke="var(--border)" />
              <XAxis dataKey="ticker" {...axisProps} />
              <YAxis unit="%" {...axisProps} label={{ value: "Weight (%)", angle: -90, position: "insideLeft", fill: "currentColor" }} />
              <Tooltip {...tip} formatter={(v) => `${v}%`} />
              <Legend />
              {keys.map((k) => (<Bar key={k} dataKey={k} name={portfolios[k].label} fill={color(k)} />))}
            </BarChart>
          </ResponsiveContainer>
        </Chart>
        <div className="cols2">
          {keys.map((k) => {
            const slices = meta.tickers.map((t, i) => ({ name: t, value: p100(Math.max(portfolios[k].weights[i], 0)) })).filter((s) => s.value > 0.05);
            return (
              <Chart key={k} title={`Allocation: ${portfolios[k].label}`} height={300}
                reading={meta.longOnly ? undefined : "Pie charts show positive weights only; negative (short) weights are in the bar chart above."}>
                <ResponsiveContainer>
                  <PieChart>
                    <Pie data={slices} dataKey="value" nameKey="name" outerRadius={100} label={(e) => `${e.name} ${e.value.toFixed(0)}%`}>
                      {slices.map((s, i) => (<Cell key={s.name} fill={PALETTE[i % PALETTE.length]} />))}
                    </Pie>
                    <Tooltip {...tip} formatter={(v) => `${v}%`} />
                  </PieChart>
                </ResponsiveContainer>
              </Chart>
            );
          })}
        </div>
      </>
    );
  }

  // performance (in-sample)
  const dates = portfolios.equalWeight.series.dates;
  const merged = dates.map((d, i) => ({ date: d, ...Object.fromEntries(keys.map((k) => [k, portfolios[k].series.wealth[i]])), ...Object.fromEntries(keys.map((k) => [`dd_${k}`, p100(portfolios[k].series.drawdown[i])])) }));
  const data2 = downsample(merged);
  return (
    <>
      <div className="panel">
        <h2>In-sample performance (weights fitted on this same period)</h2>
        <MetricsTable rows={keys.map((k) => ({ label: portfolios[k].label, m: portfolios[k].metrics }))} />
        <p className="note">Buy-and-rebalance-daily returns without transaction costs, shown only to compare weight sets on identical data. Do not read these as achievable returns.</p>
      </div>
      <Chart title="Growth of 1 (in-sample)" reading="Optimised portfolios look best here because they were fitted to this exact history. Compare with the Backtest tab, where weights are chosen using only past data.">
        <ResponsiveContainer>
          <LineChart data={data2}>
            <CartesianGrid stroke="var(--border)" />
            <XAxis dataKey="date" {...axisProps} minTickGap={50} />
            <YAxis {...axisProps} label={{ value: "Wealth (start = 1)", angle: -90, position: "insideLeft", fill: "currentColor" }} />
            <Tooltip {...tip} />
            <Legend />
            {keys.map((k) => (<Line key={k} dataKey={k} name={portfolios[k].label} stroke={color(k)} dot={false} strokeWidth={2} />))}
          </LineChart>
        </ResponsiveContainer>
      </Chart>
      <Chart title="Drawdown (in-sample)" reading="Drawdown is the percentage below the previous peak. The depth and duration of these dips matters as much as the average return: a 50% drawdown needs a 100% gain to recover.">
        <ResponsiveContainer>
          <AreaChart data={data2}>
            <CartesianGrid stroke="var(--border)" />
            <XAxis dataKey="date" {...axisProps} minTickGap={50} />
            <YAxis unit="%" {...axisProps} label={{ value: "Drawdown (%)", angle: -90, position: "insideLeft", fill: "currentColor" }} />
            <Tooltip {...tip} formatter={(v) => `${v}%`} />
            <Legend />
            {keys.map((k) => (<Area key={k} dataKey={`dd_${k}`} name={portfolios[k].label} stroke={color(k)} fill={color(k)} fillOpacity={0.15} dot={false} />))}
          </AreaChart>
        </ResponsiveContainer>
      </Chart>
    </>
  );
}
