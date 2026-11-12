import { num2, pct } from "../format.js";

export default function MetricsTable({ rows, showTurnover = false }) {
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            <th>Portfolio</th><th>CAGR</th><th>Volatility</th><th>Sharpe</th><th>Sortino</th><th>Max drawdown</th><th>Calmar</th>
            {showTurnover && (<><th>Turnover / yr</th><th>Total costs</th></>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <td>{r.label}</td><td>{pct(r.m.cagr)}</td><td>{pct(r.m.volatility)}</td><td>{num2(r.m.sharpe)}</td>
              <td>{num2(r.m.sortino)}</td><td>{pct(r.m.maxDrawdown)}</td><td>{num2(r.m.calmar)}</td>
              {showTurnover && (<><td>{r.turnover == null ? "-" : `${(r.turnover * 100).toFixed(0)}%`}</td><td>{r.cost == null ? "-" : pct(r.cost, 2)}</td></>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
