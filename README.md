# PortfolioX: Portfolio Optimisation and Asset Allocation (MERN)

A full-stack implementation of Modern Portfolio Theory: Markowitz mean-variance optimisation, the efficient frontier, transaction-cost-aware rebalancing, and rolling-window out-of-sample backtesting.

| Layer | Tech | Role |
|---|---|---|
| **M**ongoDB (Mongoose) | `server/src/models` | Saves finished analyses and backtests |
| **E**xpress | `server/src/routes`, `app.js` | REST API |
| **R**eact (Vite, Recharts) | `client/` | Interactive dashboard and charts |
| **N**ode.js | `server/src/finance` | All quantitative code (no external finance library), plus `yahoo-finance2` for data and `quadprog` for the QP solver |

## Motivation
Optimisers are very good at fitting the past. The central question here is not "what is the best portfolio on this history" but "does that portfolio still look good on data it has not seen, after trading costs?" Every in-sample number in the UI is labelled as such, and the backtest tab is the honest comparison.

## Financial theory (short version)
- Portfolio return: `E(Rp) = w'mu`. Portfolio variance: `sigma_p^2 = w' Sigma w`. The cross terms `w_i w_j sigma_ij` are where diversification comes from.
- **Global minimum variance (GMV):** minimise `w'Sigma w` subject to `sum(w) = 1`, `w >= 0`.
- **Efficient frontier:** for each target return, minimise variance subject to `sum(w) = 1`, `w'mu = target`, `w >= 0`.
- **Maximum Sharpe (tangency):** maximise `(w'mu - rf) / sqrt(w'Sigma w)`. Solved exactly as a convex QP: minimise `y'Sigma y` subject to `(mu - rf)'y = 1`, `y >= 0`, then `w = y / sum(y)`.
- **Capital allocation line:** mixes the tangency portfolio with the risk-free asset; its slope is the maximum Sharpe ratio.

## Conventions and assumptions (used everywhere)
- Prices: Yahoo Finance **adjusted close** (splits and dividends included), daily.
- Returns: simple daily returns `P_t / P_{t-1} - 1`, because simple returns aggregate linearly across assets (log returns do not).
- Annualisation: expected return = mean daily return x 252; covariance = daily sample covariance (divisor T-1) x 252; Sharpe/Sortino use annualised arithmetic excess return.
- Sortino downside deviation: `sqrt(mean(min(r - rf/252, 0)^2)) x sqrt(252)` over all observations.
- Dates are aligned by inner join: only days on which every ticker has a price are used. Nothing is forward-filled or invented. If Yahoo fails for any ticker the request fails with an error.
- Transaction cost: `cost = turnover x costBps / 10,000`, with `turnover = sum |w_target - w_before|` (buys plus sells, as a fraction of portfolio value). The initial purchase from cash counts. Default 10 bps. Costs are deducted from the portfolio return on the rebalance day.
- Weights drift between rebalances: `w_i <- w_i (1 + r_i) / (1 + r_p)`.
- Look-ahead control: a rebalance on day `t` estimates mu and Sigma from returns strictly before day `t` (rolling window, default 252 days), then earns day `t`'s return. This is covered by a test (below).

## Features
- Data: any 2 to 30 US tickers, date range, SPY benchmark
- Expected returns (arithmetic and geometric), covariance and correlation matrix with heatmap
- GMV, max Sharpe and equal-weight portfolios; long-only or long-short
- Efficient frontier, assets, and capital allocation line on one chart
- Metrics: CAGR, volatility, Sharpe, Sortino, max drawdown, Calmar, turnover, total costs
- Backtest: monthly / quarterly / annual rebalancing; equal-weight (rebalanced and buy-and-hold), min variance, max Sharpe; gross vs net of costs; weights over time; rolling volatility; drawdowns
- Save, reopen and delete runs (MongoDB)

## Running it locally
Requirements: Node.js 22+ and (optionally) MongoDB. Without MongoDB everything works except saving.

```bash
# terminal 1: API
cd server
cp .env.example .env     # edit MONGODB_URI if needed
npm install
npm run dev              # http://localhost:5001

# terminal 2: UI
cd client
npm install
npm run dev              # http://localhost:5173  (proxies /api to :5001)
```
MongoDB options: install Community Server locally, or create a free Atlas cluster and put its connection string in `server/.env`.

Production build of the UI: `cd client && npm run build` (output in `client/dist`; set `VITE_API_URL` if the API is on another origin).

### API
| Method | Path | Purpose |
|---|---|---|
| POST | `/api/analyze` | In-sample analysis, frontier, CAL |
| POST | `/api/backtest` | Rolling out-of-sample backtest |
| GET/POST | `/api/analyses` | List / save runs |
| GET/DELETE | `/api/analyses/:id` | Open / delete a run |
| GET | `/api/health` | Status and DB connection |

Body fields: `tickers`, `start`, `end`, `rf` (decimal), `longOnly`, `window`, `rebalance`, `costBps`, `benchmark`. A `prices` object (`{tickers, dates, prices}`) can be sent instead of tickers to analyse your own data.

## Testing and validation
`cd server && npm test` (29 tests) and `cd client && npm test` (9 render tests).

| Check | How |
|---|---|
| Weights sum to 1, long-only weights >= 0 | GMV, max Sharpe, every frontier point |
| Variance and volatility non-negative | GMV and random portfolios |
| Return and risk match hand calculation | The 3-asset worked example: 9.4%, variance 0.009715 |
| Covariance symmetric and positive semidefinite | Jacobi eigenvalue check |
| Optimiser correctness | Unconstrained GMV and tangency equal the closed forms `Sigma^-1 1 / (1' Sigma^-1 1)` and `Sigma^-1 (mu - rf)` normalised; long-only optima are not beaten by 2,000 to 3,000 random portfolios |
| Frontier points hit their target return | `w'mu = target` to 1e-7 and risk non-decreasing |
| Transaction costs | Initial purchase costs exactly costBps; net return = (1 - cost)(1 + gross) - 1; zero cost gives net = gross; monthly turnover > annual |
| Rebalancing | Drift formula and turnover on worked examples |
| No look-ahead | Corrupting all returns after day K leaves every weight chosen on or before K unchanged |
| Persistence | Create/list/get/delete against a real in-memory MongoDB engine |

The unit tests use deterministic synthetic returns purely as test fixtures. The app itself never generates data. I did not cross-validate against PyPortfolioOpt (a Python library); the closed-form checks serve that purpose.

## Results from one actual run
Run on 2026-11-12 with Yahoo Finance data through 2025-12-30, tickers AAPL, MSFT, GOOGL, AMZN, NVDA, JPM, JNJ, XOM, PG, KO, long-only, rf = 2%.

**In-sample (2019-01-02 to 2025-12-30; weights fitted on this same data, optimistic):**

| Portfolio | Return | Volatility | Sharpe | Main weights |
|---|---|---|---|---|
| Equal weight | 25.9% | 20.3% | 1.18 | 10% each |
| Global min variance | 13.4% | 15.7% | 0.73 | JNJ 35, KO 22, PG 21, AMZN 11, XOM 9 |
| Max Sharpe | 42.5% | 28.8% | 1.41 | NVDA 45, JNJ 28, AAPL 11, JPM 9 |

**Out-of-sample (2016-01-05 to 2025-12-30; 252-day rolling window; monthly rebalance; 10 bps; net of costs):**

| Strategy | CAGR net | CAGR gross | Vol | Sharpe | Sortino | Max DD | Turnover / yr | Total costs |
|---|---|---|---|---|---|---|---|---|
| Equal weight (monthly rebalanced) | 24.7% | 24.8% | 18.7% | 1.16 | 1.67 | -30.9% | 65% | 0.65% |
| Equal weight (buy & hold) | 40.2% | 40.2% | 31.5% | 1.17 | 1.73 | -46.7% | 10% | 0.10% |
| Min variance | 10.8% | 11.0% | 14.8% | 0.64 | 0.89 | -31.1% | 178% | 1.78% |
| Max Sharpe | 29.8% | 30.5% | 25.2% | 1.08 | 1.61 | -31.5% | 568% | 5.66% |
| SPY (buy & hold) | 15.0% | - | 18.0% | 0.76 | 1.06 | -33.7% | - | - |

What this shows, and what it does not:
- The max Sharpe portfolio looks best in-sample (Sharpe 1.41) but, out-of-sample, does not beat simple equal weighting (1.08 vs 1.16 Sharpe) and trades about 9x more (568% vs 65% turnover per year). In-sample and out-of-sample periods differ, so these two numbers are not strictly comparable; the like-for-like comparison is among the out-of-sample rows.
- Minimum variance achieved the lowest volatility (14.8%) as designed, but its max drawdown was no better than the equal-weight portfolio's in this period.
- Transaction costs at 10 bps cost max Sharpe about 0.7 percentage points of CAGR; they matter more as turnover or cost per trade rises.
- Caveat on every row: the ten tickers are today's well-known large companies, picked with hindsight. That is **survivorship / selection bias**, and it flatters all stock strategies versus SPY (the buy-and-hold equal-weight row is mostly a story about NVDA and big tech). Treat the SPY comparison as illustrative, not as evidence of skill.
- This is a single run on a single period. Results change with tickers, dates, window length and cost assumptions.

## Limitations
- Mean-variance optimisation is highly sensitive to the expected-return estimate; historical means are noisy. No shrinkage (Ledoit-Wolf), Black-Litterman or robust optimisation is implemented.
- Variance as risk ignores skewness and fat tails; volatilities and correlations rise in crises.
- Yahoo Finance is an unofficial data source; availability and data quality are not guaranteed. Adjusted-close history reflects survivors only.
- Constant proportional costs; no market impact, bid-ask spread by liquidity, taxes, or shorting borrow cost. Long-short mode is unbounded in leverage and can produce extreme weights.
- Not investment advice.

## Future improvements
Covariance shrinkage, Black-Litterman, risk parity and CVaR optimisation, per-asset weight caps and sector constraints, sensitivity analysis UI, return-distribution charts, a point-in-time constituent universe, and cross-validation against PyPortfolioOpt.

## Repository layout
```
PortfolioX-MERN/
├── README.md
├── .gitignore
├── server/   (Express API, finance engine, Mongoose model, tests)
└── client/   (React dashboard, render tests)
```
