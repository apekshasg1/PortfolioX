import {
  capitalAllocationLine, efficientFrontier, equalWeights, maxSharpe, minVariance,
} from "./optimize.js";
import {
  analyticSharpe, drawdownSeries, performanceSummary, portfolioReturn, portfolioVolatility, wealthCurve,
} from "./metrics.js";
import { annualisedGeometric, annualisedMean, correlationMatrix, covarianceMatrix, simpleReturns } from "./returns.js";
import { dot } from "./linalg.js";

const round = (x, d = 6) => (Number.isFinite(x) ? +x.toFixed(d) : null);
const roundVec = (v) => v.map((x) => round(x));

/**
 * In-sample analysis: estimates mu/Sigma from the whole sample and optimises on it.
 * These numbers are IN-SAMPLE (optimistic); see runBacktest for out-of-sample evidence.
 */
export function analyze({ tickers, dates, prices, rf = 0.02, longOnly = true, frontierPoints = 40 }) {
  const returns = simpleReturns(prices);
  const retDates = dates.slice(1);
  const mu = annualisedMean(returns);
  const geo = annualisedGeometric(returns);
  const cov = covarianceMatrix(returns);
  const corr = correlationMatrix(cov);
  const n = tickers.length;

  const wEw = equalWeights(n);
  const wGmv = minVariance(cov, { longOnly });
  const ms = maxSharpe(mu, cov, rf, { longOnly });

  const portfolios = { equalWeight: wEw, minVariance: wGmv, maxSharpe: ms.weights };
  const labels = { equalWeight: "Equal weight", minVariance: "Global min variance", maxSharpe: "Max Sharpe (tangency)" };

  const summary = {};
  for (const [key, w] of Object.entries(portfolios)) {
    const daily = returns.map((r) => dot(w, r));
    summary[key] = {
      label: labels[key],
      weights: roundVec(w),
      expectedReturn: round(portfolioReturn(w, mu)),
      volatility: round(portfolioVolatility(w, cov)),
      sharpe: round(analyticSharpe(w, mu, cov, rf)),
      metrics: Object.fromEntries(Object.entries(performanceSummary(daily, rf)).map(([k, v]) => [k, round(v)])),
      series: {
        dates: retDates,
        wealth: wealthCurve(daily).map((v) => round(v, 5)),
        drawdown: drawdownSeries(daily).map((v) => round(v, 5)),
      },
    };
  }

  const frontier = efficientFrontier(mu, cov, { longOnly, points: frontierPoints });
  const tangency = portfolios.maxSharpe;
  const cal = capitalAllocationLine(portfolioReturn(tangency, mu), portfolioVolatility(tangency, cov), rf);

  return {
    meta: {
      tickers, rf, longOnly,
      startDate: dates[0], endDate: dates.at(-1), observations: returns.length,
      annualisationDays: 252, returnType: "simple (arithmetic) daily returns on adjusted close",
      tangencyFallback: ms.fallback,
    },
    assets: tickers.map((t, i) => ({
      ticker: t, expectedReturn: round(mu[i]), geometricReturn: round(geo[i]), volatility: round(Math.sqrt(cov[i][i])),
    })),
    covariance: cov.map(roundVec),
    correlation: corr.map(roundVec),
    portfolios: summary,
    frontier: frontier.map((p) => ({ ret: round(p.ret), vol: round(p.vol) })),
    cal: cal.map((p) => ({ ret: round(p.ret), vol: round(p.vol) })),
  };
}
