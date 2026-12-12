# Macro Terminal (150-series universe)

Browser dashboard for the "Global Macro 150-Series Research Universe": 149 catalog entries covering all 150 numbers
(#146 USD/INR is the same series as #066).

| File | Purpose |
|---|---|
| `index.html` | The page shell. Loads the CSS and scripts below. |
| `css/base.css`, `css/terminal.css` | Styles. `terminal.css` is the dark/light research-terminal theme: edit colours at the top of it. |
| `js/app.js` | Core: chart wrapper, Compare, Explorer, Watchlist, Database, series pages, routing. |
| `js/analysis.js` | Analysis layer (no screen code): derived indicators, z-scores, percentiles, correlations, divergence and unusual-move detection. |
| `js/engines.js` | The 12 research engines and the Decision Centre (config + text). Edit here to change charts, questions or drivers. |
| `js/pages.js` | Home page and shared visuals (heatmap, yield curve, correlation matrix, trail chart). |
| `js/vendor/` | TradingView Lightweight Charts 5.4.0 (Apache-2.0) bundled so it works offline. |
| `events.json` | Editable shaded regimes (recessions, Fed hiking) and dated event lines drawn on charts. |
| `series.json` | The catalog: one entry per series (ID, source, units, frequency, notes). Edit it to add or change series. |
| `update.py` | Downloads every series that has a free automated feed, applies transforms, computes derived series, merges `manual_data.csv`, writes `data.json`. |
| `manual_data.csv` | Your own values for series with no free feed (columns: `series_id,date,value`). |
| `data.json` | Created by `update.py`. Not included in upgrade ZIPs so your real data is never overwritten. |
| `.github/workflows/update.yml` | Optional: runs `update.py` automatically on GitHub (free). |

## Run on your PC
1. `python update.py`
2. `python -m http.server 8000`, then open http://localhost:8000
(Double-clicking index.html does not work: browsers block it from reading data.json.)

Optional: a free FRED API key makes FRED downloads more reliable: `FRED_API_KEY=yourkey python update.py`
(Windows PowerShell: `$env:FRED_API_KEY="yourkey"; python update.py`).

## What is automated and what is manual
- **Automated (104 series):** FRED (68), Yahoo Finance (25, includes 5 ETF proxies), CFTC positioning (4), plus 7 derived from them.
- **Manual (45 series):** no free automated feed yet (ISM PMIs, China monthly data, RBI/India monthly data, FPI flows, Treasury issuance, BIS/IMF, CRB, put/call, etc.).
  Open the series in the dashboard to see its provider link and the exact `series_id` to use, then add rows to `manual_data.csv`:
  ```
  series_id,date,value
  ISM_MFG,2026-11-01,48.7
  REPO,2026-12-05,5.25
  ```
  Dates are YYYY-MM-DD. Run `python update.py` afterwards. Nothing is ever filled in automatically.
- **Proxies** (labelled "Auto (proxy)" and explained in each series' Notes): EM currency ETF (CEW), MSCI EM/World ETFs (EEM, URTH), S&P breadth (RSP/SPY ratio), China and India FX reserves excluding gold, India 3-month interbank rate instead of the 91-day T-bill.
- **Not live-tested at build time:** my workspace cannot reach FRED/Yahoo/CFTC. FRED IDs marked "ID and units checked on FRED" in the detail panel were confirmed on FRED's pages; others were not. The first `update.py` run is the real test: failures are listed in the terminal and flagged "update failed" in the dashboard. Yahoo tickers (e.g. ^BCOM) and the CFTC field names are the likeliest to need a fix.

## What is new in the Terminal version
- **Home:** ticker strip; net US liquidity vs S&P 500; Treasury curve (now / 1M / 1Y); cross-asset heatmap coloured by how unusual each move is for that series; unusual movements; relationship breaks (recent vs long-run correlation for a fixed list of pairs); growth-vs-inflation trail; correlation matrix; macro conditions by engine.
- **Research engines (12):** each has its own charts, research questions, "if X then usually read as Y" notes, risks, and a data-quality table (automated / manual / missing). Global Liquidity has a click-through chain from Fed balance sheet to equities and gold.
- **Decision centre (7 asset classes):** a transparent driver checklist (z-score of the driver multiplied by a stated direction), bull/base/bear conditions, what would confirm or invalidate, risks. Hypotheses, not recommendations; no buy/sell signal and no total score.
- **Charts:** zoom (mouse wheel), pan (drag), crosshair tooltips with exact values, range buttons, shaded regimes and event lines (toggle), dual axis only where units differ (with a warning), export PNG and CSV per chart.
- **Computed in your browser** (listed in Database, source "Computed in browser"): net US liquidity, its 13-week change, Sahm rule indicator, SOFR minus fed funds, Russell 2000 / S&P 500, real policy rate.
- Compare, Explorer (old Overview), Watchlist, Database and `update.py` are unchanged in behaviour.

## Using the dashboard
- **Explorer (the old Overview):** shows tracked series that have data. Filter by frequency (Daily / Weekly / Monthly-quarterly) and by category A-J. Change columns follow each series' frequency (1W/1M for daily, 4W/13W weekly, 3M/12M monthly, 1Y/3Y quarterly).
- **Include / exclude:** Database tab, "Tracked" checkbox per series, or "Include shown" / "Exclude shown" for whatever the filters currently show. Excluded series disappear from Overview and Compare lists but stay in the Database and keep updating. Saved in this browser.
- **Watchlist:** click the star on any card, in the Database, or on a series page. Groups, rename, reorder (▲▼), move between groups, remove, "Compare (first 6)". Saved in this browser (localStorage): it does not sync between devices, or between localhost and GitHub Pages.
- **Compare:** Actual Values (default), Rebased = 100, Stacked panels, Ratio, Spread (pp or bp), Rolling correlation, Scatter.
- **Database:** all 149 series with filters, sorting and CSV download.

## Auto-update + a link you can open anywhere (free)
1. Create a GitHub repo and upload all files (keep the `.github` folder). Upload `manual_data.csv` too; edit it on GitHub when you have new manual values.
2. Settings > Pages > Deploy from branch `main`, `/ (root)`.
3. Optional secret `FRED_API_KEY` under Settings > Secrets > Actions.
4. Actions > "Update data" > Run workflow once. It then runs Tue-Sat 07:00 IST.

## Additional data sources / keys
- FRED API key (free, optional but recommended): https://fred.stlouisfed.org/docs/api/api_key.html
- Planned automated feeds (not built): US Treasury Fiscal Data (issuance, maturity), BIS statistics (global liquidity), IMF COFER (reserves), RBI DBIE and NSDL (India monthly data and FPI flows), NBS/PBoC (China). Most of these have no stable free API, so manual_data.csv covers them for now.
- Paid or proprietary (no free feed): ISM PMIs, Goldman Sachs FCI, cross-currency basis, CRB index, daily JGB 10y yield.

## Known limits
- Not yet built (phase 2): asset performance across macro regimes, a full regime-classification engine, a saved-signal scanner / research journal, shareable image templates beyond the PNG export, and automated feeds for Treasury issuance, China, India monthly data and flows (manual CSV for now).
- Unusual-move and relationship-break detection use only series with enough history, skip stale series, and use a fixed list of pairs (`DIV_PAIRS` in `js/analysis.js`). They describe statistics, not trade signals.
- The Home and engine charts show whatever data you have; engines display "no data" panels with the reason for series that are manual or not yet downloaded.
- FRED's ICE BofA credit spread (045) now carries only about 3 years of history.
- Japan and India 10y yields come as monthly series; they are not comparable day-by-day with daily US yields.
- Values are the latest revised values, not point-in-time (no vintage tracking yet).
- Always verify a series' definition and units with the provider before relying on a number.
