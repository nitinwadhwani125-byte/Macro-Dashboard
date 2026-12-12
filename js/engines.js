/* engines.js - the 12 research engines and the Investment Decision Centre.
   Everything here is configuration + rendering. All numbers come from data.json via analysis.js.
   Text blocks ("how to read", "what would change the view") are stated frameworks, not forecasts. */
const ENGINES = [
  { id: "growth", name: "Global Growth", color: "#4cc2ff", q: "Is output and demand accelerating or slowing, and is the slowdown broad or concentrated?",
    key: ["gdp_real", "payrolls", "indpro", "claims"],
    series: ["gdp_real", "gdp_nom", "pce_real", "retail", "indpro", "ism_mfg", "ism_svc", "payrolls", "claims", "ez_gdp", "cn_gdp", "cn_pmi", "cn_ip", "in_gdp", "in_ip", "in_pmi_m"],
    modules: [
      { t: "chart", title: "Real GDP growth: US, euro area, India", items: ["gdp_real", "ez_gdp", "in_gdp"], years: 10, note: "Each country's own measure and base; compare direction and level, not exact definitions (see series pages)." },
      { t: "chart", title: "US industrial production", items: ["indpro"], years: 10 },
      { t: "chart", title: "US nonfarm payrolls: monthly change", items: ["payrolls"], years: 5 },
      { t: "chart", title: "Initial and continuing jobless claims", items: [{ id: "claims" }, { id: "cclaims", axis: "right" }], years: 5, note: "Claims lead payrolls at turning points only loosely; look for sustained trend change, not single weeks." },
      { t: "trail" },
    ],
    questions: ["Is growth slowing in goods first (industrial production, ISM) and then in services and labour?", "Are claims drifting up before payrolls weaken?", "Is the US slowdown or acceleration shared by the euro area and India, or is the US moving alone?"],
    read: [["Payrolls fall below trend while claims rise", "is usually read as a labour-led slowdown; confirm with the Labour engine and the Sahm indicator."], ["Industrial production rising while payrolls slow", "can reflect productivity or a goods-sector rebound rather than broad strength."], ["Real GDP growth strong but real retail and payrolls soft", "suggests the GDP print includes inventories or trade swings; check components."]],
    risks: ["GDP and payrolls are revised; the latest print is the least reliable.", "ISM and China activity series are manual-entry in this tracker (no free automated feed)."], links: ["equities", "govbonds", "commodities"] },
  { id: "inflation", name: "Inflation", color: "#ff8a4c", q: "Is inflation converging to target, and is it being driven by goods, wages or energy?",
    key: ["cpi_yoy", "pce_core", "be10", "ahe"],
    series: ["cpi_yoy", "pce_core", "ahe", "be5", "be10", "f5y5y", "real_policy", "brent", "wti", "ez_cpi", "cn_cpi", "in_cpi", "in_wpi"],
    modules: [
      { t: "chart", title: "Headline CPI, core PCE and wage growth (y/y)", items: ["cpi_yoy", "pce_core", "ahe"], years: 10 },
      { t: "chart", title: "Market-implied inflation: 5Y, 10Y breakeven and 5Y5Y forward", items: ["be5", "be10", "f5y5y"], years: 5, note: "Breakevens include inflation risk premia and liquidity effects, so they are not a pure expectations measure." },
      { t: "chart", title: "Real policy rate", items: ["real_policy"], years: 10, refs: [{ y: 0 }], note: "Fed funds minus realised core PCE y/y. Backward-looking." },
      { t: "chart", title: "Brent crude", items: ["brent"], years: 5 },
      { t: "scatter", title: "10Y breakeven vs Brent (weekly levels, 5Y)", x: "brent", y: "be10", years: 5, note: "Breakevens often co-move with oil; a weak fit means energy is not the driver right now." },
      { t: "chart", title: "Euro-area vs US inflation", items: ["cpi_yoy", "ez_cpi"], years: 10 },
    ],
    questions: ["Is core inflation falling because of goods, or are services and wages still sticky?", "Do market breakevens agree with realised inflation?", "How much of the headline move is energy?"],
    read: [["Wage growth stays above core inflation while breakevens rise", "is usually read as a persistence signal, not a transitory one."], ["Brent falls while core stays flat", "means headline is converging but the underlying trend has not changed."]],
    risks: ["CPI and PCE publish with a lag of 2-6 weeks.", "India CPI/WPI are manual in this tracker."], links: ["govbonds", "gold", "cash"] },
  { id: "labour", name: "Labour Market", color: "#f2c14e", q: "Is the labour market cooling gradually or breaking?",
    key: ["unrate", "sahm", "payrolls", "claims"],
    series: ["unrate", "sahm", "payrolls", "lfpr", "ahe", "claims", "cclaims"],
    modules: [
      { t: "chart", title: "Unemployment rate", items: ["unrate"], years: 10 },
      { t: "chart", title: "Sahm rule indicator", items: ["sahm"], years: 20, refs: [{ y: 0.5 }], note: "Dashed line at 0.50 pp, the level historically associated with recession onset. Small-sample rule, not a forecast." },
      { t: "chart", title: "Payrolls: monthly change", items: ["payrolls"], years: 5 },
      { t: "chart", title: "Wage growth and participation", items: [{ id: "ahe" }, { id: "lfpr", axis: "right" }], years: 10 },
      { t: "scatter", title: "Unemployment vs wage growth (monthly levels, 10Y)", x: "unrate", y: "ahe", years: 10 },
    ],
    questions: ["Is unemployment rising because of layoffs (claims up) or labour-force growth (participation up)?", "Is wage growth cooling with the labour market?"],
    read: [["Sahm indicator rising toward 0.5 with claims trending up", "is the combination most associated with recession risk in past cycles."], ["Unemployment up with participation up", "can be supply-led and less alarming than layoff-led increases."]],
    risks: ["Household-survey noise: single-month moves in the unemployment rate are often within sampling error."], links: ["equities", "govbonds", "cash"] },
  { id: "central", name: "Central Banks & Rates", color: "#c792ea", q: "Where is policy relative to inflation and growth, and is the curve pricing a path the data supports?",
    key: ["fedfunds", "us2y", "us10y", "s2s10s"],
    series: ["fedfunds", "us3m", "us2y", "us5y", "us10y", "us30y", "s2s10s", "s3m10y", "s5s30s", "real10", "real5", "ecb_dfr", "jp10y", "in10y", "boj_assets", "real_policy"],
    modules: [
      { t: "curve" },
      { t: "chart", title: "Policy rate and 2Y / 10Y yields", items: ["fedfunds", "us2y", "us10y"], years: 5, note: "2Y minus policy rate is a market read on the expected path." },
      { t: "chart", title: "2s10s curve slope", items: ["s2s10s"], years: 20, refs: [{ y: 0 }] },
      { t: "chart", title: "Real yields: 5Y and 10Y TIPS", items: ["real5", "real10"], years: 10 },
      { t: "chart", title: "Policy rates: Fed vs ECB", items: ["fedfunds", "ecb_dfr"], years: 10 },
      { t: "chart", title: "10Y government yields: US, Japan, India", items: ["us10y", "jp10y", "in10y"], years: 10, note: "Japan and India are monthly series; the lines are stepped between observations." },
    ],
    questions: ["Is the front end (2Y) pricing cuts or hikes relative to the policy rate?", "Is the curve steepening because the front end falls (bull) or the long end rises (bear)?", "Are real yields rising because of policy or because of term premium?"],
    read: [["2Y yield falls below fed funds", "means the market prices cuts; the further below, the more cuts priced."], ["Curve steepens with 10Y rising and 2Y flat", "is a bear steepener: usually fiscal supply, term premium or inflation-risk repricing."], ["Real yields up with breakevens flat", "is a tightening of financial conditions through the real rate."]],
    risks: ["Yield levels embed term premium, which is not observable directly here.", "Japan and India yields are monthly in the free data."], links: ["govbonds", "equities", "gold", "currencies"] },
  { id: "liquidity", name: "Global Liquidity", color: "#3ddc97", q: "How much central-bank and funding liquidity is available, and is it expanding or contracting?",
    key: ["us_netliq", "reserves", "rrp", "tga"],
    series: ["us_netliq", "us_liq_imp", "fedassets", "fed_ust", "fed_mbs", "reserves", "rrp", "tga", "sofr", "sofr_spread", "dw", "m2", "bank_credit", "boj_assets", "ecb_dfr", "net_liq", "sys_liq"],
    modules: [
      { t: "flow" },
      { t: "chart", title: "Net US liquidity and its 13-week change", items: [{ id: "us_netliq", axis: "left" }, { id: "us_liq_imp", axis: "right" }], years: 5, note: "Both series are in $tn, but the second is a change, so they get separate axes." },
      { t: "scatter", mode: "delta", title: "13-week change in net liquidity vs 13-week S&P 500 return (non-overlapping, 5Y)", x: "us_netliq", y: "spx", years: 5, block: 91, note: "Non-overlapping blocks, so no point shares data with another. Treat a weak fit as the finding: the relationship is not stable." },
      { t: "chart", title: "Reserves, ON RRP and TGA", items: [{ id: "reserves", axis: "left" }, { id: "tga", axis: "left" }, { id: "rrp", axis: "right" }], years: 3, note: "Reserves and TGA are $mn, ON RRP is $bn; shown on separate axes for that reason." },
      { t: "chart", title: "SOFR minus fed funds (bp)", items: ["sofr_spread"], years: 3, refs: [{ y: 0 }] },
      { t: "chart", title: "Bank credit and M2", items: [{ id: "bank_credit", axis: "left" }, { id: "m2", axis: "right" }], years: 10 },
    ],
    questions: ["Is net liquidity growing because the Fed is adding assets, the TGA is falling, or RRP is draining into the system?", "Is funding stress (SOFR above fed funds) building as reserves fall?", "Does net liquidity growth precede risk-asset performance in this cycle, or has the link broken?"],
    read: [["TGA rising while Fed assets shrink", "removes liquidity from the system; the net liquidity line shows the combined effect."], ["RRP falling toward zero", "means the buffer that was absorbing excess cash is nearly gone; further drains then come from bank reserves."], ["SOFR persistently above fed funds", "is a sign that reserves are no longer abundant at the margin."]],
    risks: ["Net liquidity is a convention, not an official statistic; other definitions subtract or add different items.", "Global (ECB/BoJ/PBoC) liquidity is incomplete in the free data; PBoC series are manual.", "Offshore dollar funding is not captured."], links: ["equities", "gold", "credit"] },
  { id: "credit", name: "Credit & Financial Stress", color: "#ff5d73", q: "Are funding costs and risk premia tightening or loosening, and is stress building anywhere?",
    key: ["igoas", "nfci", "vix", "move"],
    series: ["igoas", "nfci", "gsfci", "sloos", "vix", "move", "sofr_spread", "bank_credit", "putcall", "fed_runoff"],
    modules: [
      { t: "chart", title: "Investment-grade credit spread (OAS)", items: ["igoas"], years: 3, note: "ICE BofA IG OAS on FRED carries about 3 years of history, so longer windows are not available from the free feed." },
      { t: "chart", title: "VIX and MOVE (equity and rate volatility)", items: ["vix", "move"], years: 5 },
      { t: "chart", title: "Chicago Fed NFCI", items: ["nfci"], years: 10, refs: [{ y: 0 }], note: "Above zero = tighter than average conditions." },
      { t: "chart", title: "Senior Loan Officer survey: net % tightening standards", items: ["sloos"], years: 20, refs: [{ y: 0 }] },
      { t: "scatter", title: "IG spread vs VIX (weekly levels, 3Y)", x: "vix", y: "igoas", years: 3, note: "Credit and equity volatility usually move together; points far below the fit would mean credit is calmer than equity vol implies." },
      { t: "heat", groups: [{ g: "Stress gauges", ids: ["igoas", "vix", "move", "nfci", "sofr_spread"] }] },
    ],
    questions: ["Are spreads widening before equities react, or after?", "Is rate volatility (MOVE) leading equity volatility?", "Are banks tightening lending standards?"],
    read: [["Spreads widening with VIX flat", "points to credit-specific concern rather than a broad risk-off."], ["NFCI rising through zero", "means financial conditions have moved from looser than average to tighter than average."]],
    risks: ["High-yield OAS and CDS indices are not in the free feed; IG is only a partial read of credit stress."], links: ["credit", "equities", "cash"] },
  { id: "dollar", name: "Dollar & Global Funding", color: "#2dd4bf", q: "Is the dollar tightening global conditions, and which currencies are under pressure?",
    key: ["dxy", "usdjpy", "usdcnh", "usdinr"],
    series: ["dxy", "twd", "usdjpy", "eurusd", "usdcnh", "usdinr", "usdkrw", "usdbrl", "usdmxn", "emfx", "xccy", "cftc_usd", "bis_usd_credit", "fx_res_global"],
    modules: [
      { t: "heat", groups: [{ g: "Currencies", ids: ["dxy", "twd", "usdjpy", "eurusd", "usdcnh", "usdinr", "usdkrw", "usdbrl", "usdmxn", "emfx"] }] },
      { t: "chart", title: "Dollar index and broad trade-weighted dollar", items: ["dxy", "twd"], years: 5, note: "Different indices and levels; direction is the comparison." },
      { t: "scatter", title: "Dollar index vs US 2Y yield (weekly levels, 5Y)", x: "us2y", y: "dxy", years: 5 },
      { t: "chart", title: "USD/JPY and USD/CNH", items: [{ id: "usdjpy", axis: "left" }, { id: "usdcnh", axis: "right" }], years: 5 },
      { t: "chart", title: "USD/INR", items: ["usdinr"], years: 10 },
      { t: "chart", title: "CFTC net speculative USD positioning", items: ["cftc_usd"], years: 10 },
    ],
    questions: ["Is the dollar moving with US yields (rate-differential story) or independently (haven demand)?", "Which EM currencies are weakening faster than their own history?", "Is speculative positioning extreme?"],
    read: [["Dollar strengthening with US real yields rising", "is the standard rates-driven dollar move."], ["Dollar strengthening while yields are flat and VIX rises", "is closer to a haven-flow move."]],
    risks: ["Cross-currency basis (xccy) and BIS dollar-credit data are manual entry.", "CFTC feed field names are not live-tested in this build."], links: ["currencies", "gold", "equities"] },
  { id: "commodities", name: "Commodities & Supply Shocks", color: "#e0a030", q: "Are commodity moves driven by demand, supply or the dollar and real yields?",
    key: ["gold", "copper", "brent", "cug"],
    series: ["gold", "silver", "gsr", "platinum", "copper", "cug", "brent", "wti", "natgas", "uranium", "aluminium", "ironore", "bcom", "cftc_gold", "cftc_silver", "cb_gold"],
    modules: [
      { t: "heat", groups: [{ g: "Precious", ids: ["gold", "silver", "platinum"] }, { g: "Industrial", ids: ["copper", "aluminium", "ironore"] }, { g: "Energy", ids: ["brent", "wti", "natgas", "uranium"] }, { g: "Index", ids: ["bcom"] }] },
      { t: "chart", title: "Gold vs US 10Y real yield", items: [{ id: "gold", axis: "left" }, { id: "real10", axis: "right" }], years: 5, note: "Dual axis because the units differ. The two lines are conventionally expected to move opposite; check the scatter and Compare's rolling correlation." },
      { t: "scatter", mode: "delta", title: "13-week change in real 10Y yield vs 13-week gold return (non-overlapping, 10Y)", x: "real10", y: "gold", years: 10, block: 91 },
      { t: "chart", title: "Copper / gold ratio and 10Y yield", items: [{ id: "cug", axis: "left" }, { id: "us10y", axis: "right" }], years: 10, note: "Often read as a growth-versus-safety gauge that tracks long yields." },
      { t: "chart", title: "Gold / silver ratio", items: ["gsr"], years: 10 },
      { t: "chart", title: "Brent and natural gas", items: [{ id: "brent", axis: "left" }, { id: "natgas", axis: "right" }], years: 5 },
      { t: "chart", title: "CFTC net speculative positions: gold and silver", items: ["cftc_gold", "cftc_silver"], years: 10 },
    ],
    questions: ["Is copper confirming or contradicting the growth narrative in equities?", "Is gold moving with real yields, or with something else (central-bank buying, haven demand)?", "Is oil or gas moving on supply news, with a flat dollar?"],
    read: [["Gold rising while real yields rise", "breaks the usual relationship and is usually attributed to non-yield demand (official buying, haven flows)."], ["Copper/gold falling with yields falling", "is read as a growth-scare signature."]],
    risks: ["Futures roll and contract specifics are not modelled; Yahoo continuous futures can have roll gaps.", "Central-bank gold, uranium and some metals are proxies or manual entry."], links: ["gold", "commodities", "currencies"] },
  { id: "equity", name: "Equity Internals", color: "#8ea2ff", q: "Is the equity move broad or narrow, and does volatility confirm it?",
    key: ["spx", "rut_spx", "breadth", "vix"],
    series: ["spx", "ndx", "rut", "dji", "msci_world", "msci_em", "rut_spx", "breadth", "vix", "putcall", "fwd_ey", "erp", "cftc_ust10"],
    modules: [
      { t: "heat", groups: [{ g: "Indices", ids: ["spx", "ndx", "rut", "dji", "msci_world", "msci_em", "nifty"] }] },
      { t: "chart", title: "Small caps relative to large caps (Russell 2000 / S&P 500)", items: ["rut_spx"], years: 5 },
      { t: "chart", title: "Equal-weight vs cap-weight (RSP/SPY ratio)", items: ["breadth"], years: 5, note: "Proxy for breadth: a falling ratio means the index is being carried by the largest stocks." },
      { t: "chart", title: "S&P 500 and VIX", items: [{ id: "spx", axis: "left" }, { id: "vix", axis: "right" }], years: 3 },
      { t: "corr", ids: ["spx", "ndx", "rut", "msci_em", "nifty", "vix", "us10y", "dxy"] },
    ],
    questions: ["Is the index advance being carried by a few stocks?", "Is volatility falling with the index (healthy) or rising with it (fragile)?", "Are small caps confirming?"],
    read: [["Index up, equal-weight/cap-weight ratio down, VIX up", "is the narrow-and-nervous pattern; it describes the state, it does not time a reversal."]],
    risks: ["Sector, factor and earnings data are not in the free feed.", "Valuation (forward earnings yield, equity risk premium) is manual entry."], links: ["equities"] },
  { id: "fiscal", name: "Fiscal & Government Debt", color: "#d0a2f7", q: "How fast is government debt growing, who is buying it, and what does it cost?",
    key: ["debt_gdp", "int_rev", "deficit", "foreign_hold"],
    series: ["debt_total", "debt_public", "deficit", "int_exp", "int_rev", "receipts", "outlays", "tbill_iss", "coupon_iss", "net_borrow", "tga", "foreign_hold", "domestic_hold", "maturity", "debt_gdp"],
    modules: [
      { t: "chart", title: "Federal debt as % of GDP", items: ["debt_gdp"], years: 30 },
      { t: "chart", title: "Net interest as % of federal receipts", items: ["int_rev"], years: 20, note: "Derived: interest outlays divided by receipts." },
      { t: "chart", title: "Federal surplus / deficit (monthly)", items: ["deficit"], years: 10 },
      { t: "chart", title: "Receipts and outlays", items: ["receipts", "outlays"], years: 10 },
      { t: "chart", title: "Foreign vs domestic holdings of Treasuries", items: ["foreign_hold", "domestic_hold"], years: 15 },
      { t: "chart", title: "Treasury General Account", items: ["tga"], years: 5 },
    ],
    questions: ["Is interest cost absorbing a rising share of revenue?", "Is issuance tilting toward bills or coupons, and what does that do to term premium?", "Are foreign holders still buying?"],
    read: [["Rising interest/receipts ratio with rising long yields", "is the self-reinforcing path fiscal analysts watch; it is a path, not a prediction of timing."]],
    risks: ["Treasury auction and issuance detail (bills vs coupons, average maturity) are manual entry in this tracker."], links: ["govbonds", "gold", "currencies"] },
  { id: "divergence", name: "Global Divergence", color: "#7ad1ff", q: "Which regions are leading or lagging on growth, inflation and policy?",
    key: ["gdp_real", "ez_gdp", "in_gdp", "cn_gdp"],
    series: ["gdp_real", "ez_gdp", "in_gdp", "cn_gdp", "cpi_yoy", "ez_cpi", "cn_cpi", "in_cpi", "fedfunds", "ecb_dfr", "us10y", "jp10y", "in10y", "spx", "msci_em", "nifty", "msci_world"],
    modules: [
      { t: "chart", title: "Real GDP growth by region", items: ["gdp_real", "ez_gdp", "in_gdp", "cn_gdp"], years: 10 },
      { t: "chart", title: "Inflation: US vs euro area", items: ["cpi_yoy", "ez_cpi"], years: 10 },
      { t: "chart", title: "Policy rates and 10Y yields", items: ["fedfunds", "ecb_dfr", "us10y", "jp10y", "in10y"], years: 10 },
      { t: "heat", groups: [{ g: "Equity regions", ids: ["spx", "msci_world", "msci_em", "nifty"] }] },
      { t: "corr", ids: ["spx", "msci_world", "msci_em", "nifty", "dxy", "us10y"] },
    ],
    questions: ["Is the US outgrowing the rest of the world, and is that gap widening?", "Are policy rates diverging, and does the dollar reflect it?"],
    read: [["Rate differentials widening in the US favour with the dollar flat", "means the market is not paying for the differential, or it was already priced."]],
    risks: ["China data are manual (no free automated feed); Japan activity data are not in the free feed."], links: ["currencies", "equities"] },
  { id: "india", name: "India Macro", color: "#ff9f43", q: "How are growth, rates and the rupee interacting, and how exposed is India to the US dollar and oil?",
    key: ["nifty", "usdinr", "in10y", "indiavix"],
    series: ["in_gdp", "in_ip", "in_pmi_m", "in_pmi_s", "in_cpi", "in_core", "in_wpi", "repo", "sys_liq", "in10y", "in_tbill", "in_fxres", "rbi_fwd", "cab", "in_trade", "fpi_eq", "fpi_debt", "ext_debt", "nifty", "niftybank", "indiavix", "usdinr", "brent"],
    modules: [
      { t: "chart", title: "Nifty 50 and Nifty Bank", items: [{ id: "nifty", axis: "left" }, { id: "niftybank", axis: "right" }], years: 5 },
      { t: "chart", title: "USD/INR", items: ["usdinr"], years: 10 },
      { t: "scatter", title: "Nifty 50 vs USD/INR (weekly levels, 5Y)", x: "usdinr", y: "nifty", years: 5 },
      { t: "chart", title: "India 10Y yield vs US 10Y yield", items: ["in10y", "us10y"], years: 10 },
      { t: "chart", title: "India VIX vs US VIX", items: ["indiavix", "vix"], years: 5 },
      { t: "chart", title: "India FX reserves (proxy) and trade balance", items: ["in_fxres", "in_trade"], years: 10 },
      { t: "chart", title: "Brent crude (India is a net oil importer)", items: ["brent"], years: 5 },
    ],
    questions: ["Is the rupee weakening with the dollar, or because of oil and flows?", "Are Indian yields following US yields?", "Are reserves being used to defend the currency?"],
    read: [["USD/INR rising with Brent rising and reserves falling", "is the oil-and-defence pattern; confirm with the trade balance."], ["Nifty falling with USD/INR rising", "is consistent with foreign outflows; FPI flow data are manual in this tracker."]],
    risks: ["Most RBI, PMI, CPI, flow and trade data are manual entry; automated coverage is limited to markets and a few FRED/OECD series, some stale.", "Reserves series is a proxy."], links: ["currencies", "equities", "govbonds"] },
];

/* -------- generic module renderers -------- */
function scatterPanel(mod) {
  const title = mod.title;
  if (!S[mod.x] || !S[mod.y]) return pn(title, "", noData([mod.x, mod.y]));
  const host = h("div", { class: "host" });
  let x, y, t, xn, yn;
  if (mod.mode === "delta") { const p = blockChangeScatter(mod.x, mod.y, mod.years, mod.block); x = p.x; y = p.y; t = p.t; xn = M[mod.x].name.replace(/ \(.*/, "") + " change (" + horizonUnit(M[mod.x]) + ")"; yn = M[mod.y].name.replace(/ \(.*/, "") + " change (" + horizonUnit(M[mod.y]) + ")"; }
  else { const w = weeklyLevels([mod.x, mod.y], mod.years); x = w.cols[0]; y = w.cols[1]; t = w.t; xn = M[mod.x].name + " (" + M[mod.x].units + ")"; yn = M[mod.y].name + " (" + M[mod.y].units + ")"; }
  if (x.length < 12) return pn(title, "", h("div", { class: "nodata" }, "Fewer than 12 overlapping observations."));
  const fit = ols(x, y), r = pearsonArr(x, y);
  const body = pn(title, `n = ${x.length}` + (r != null ? ` · r = ${r.toFixed(2)} · R² = ${(r * r).toFixed(2)}` : ""), host,
    h("p", { class: "note" }, "Each dot is one date (older = fainter); the ring is the latest. Line = ordinary least squares fit. Correlation is not causation, and levels of trending series correlate spuriously; the 'change' version avoids that." + (mod.note ? " " + mod.note : "")));
  new Scatter(host, { height: 340 }).set({ x, y, t, xn, yn, fit });
  return body;
}
function flowModule() {
  const steps = [
    { l: "1 Fed balance sheet", ids: ["fedassets"], note: "Start with the Fed's total assets. QE adds, runoff (QT) subtracts. Weekly, $mn." },
    { l: "2 Treasury issuance / TGA", ids: ["tga"], note: "Treasury cash at the Fed. A rising TGA drains reserves; a falling TGA adds liquidity. Bill-vs-coupon issuance detail is not in the free feed." },
    { l: "3 ON RRP", ids: ["rrp"], note: "Money-market funds' cash parked at the Fed. A fall in RRP usually adds cash to the system without reducing reserves." },
    { l: "4 Bank reserves", ids: ["reserves"], note: "What is left for banks after TGA and RRP." },
    { l: "5 Dollar funding", ids: ["sofr_spread"], note: "SOFR minus fed funds: where scarcity usually shows up first." },
    { l: "6 Credit", ids: ["igoas"], note: "Are spreads tightening or widening as liquidity changes?" },
    { l: "7 Equities & gold", ids: [{ id: "spx", axis: "left" }, { id: "gold", axis: "right" }], note: "Where the liquidity framework is usually applied. Check whether the relationship has held recently before relying on it." },
  ];
  let cur = 0; const bar = h("div", { class: "steps" }), body = h("div", {});
  const show = () => {
    bar.replaceChildren(...steps.map((s, i) => h("button", { class: "chip" + (i === cur ? " on" : ""), onclick: () => { cur = i; show(); } }, s.l)));
    const s = steps[cur]; body.replaceChildren(h("p", { class: "note", style: "margin:0 0 6px" }, s.note), lcPanel({ title: s.l.slice(2), items: s.ids, years: 3, height: 240 }));
  };
  show();
  return pn("Research flow: from the Fed balance sheet to equities and gold", "click a step", bar, body);
}
function engineModule(mod) {
  switch (mod.t) {
    case "chart": return lcPanel(Object.assign({ height: 280 }, mod));
    case "curve": return pn("US Treasury curve", "now vs 1M vs 1Y ago", yieldCurve());
    case "scatter": return scatterPanel(mod);
    case "heat": return pn("Moves vs own history", "", perfHeat(mod.groups));
    case "trail": return pn("Growth vs inflation, last 16 quarters", "real GDP growth × core PCE", growthInflationTrail());
    case "corr": return pn("Correlation matrix", "weekly changes, 3 years", corrMatrix(mod.ids, 156));
    case "flow": return flowModule();
  }
  return h("div");
}
function indicatorTable(ids) {
  const rows = ids.filter(i => M[i]).map(i => M[i]);
  const tb = h("table", { class: "t" }); tb.append(h("thead", {}, h("tr", {}, ["Indicator", "Latest", "As of", "Change", "5Y pctl", "Freq", "Feed"].map(x => h("th", { style: "cursor:default" }, x)))));
  tb.append(h("tbody", {}, rows.map(m => { const s = S[m.id], st = staleInfo(m.id);
    if (!s) return h("tr", { class: "clk", onclick: () => openDetail(m.id) }, h("td", {}, m.name), h("td", { colspan: 4, class: "note" }, m.source === "manual" ? "No free automated feed: add values in manual_data.csv" : "No data downloaded yet (run update.py)"), h("td", {}, m.freq), h("td", {}, feedLabel(m)));
    const d = m.freq === "daily" || m.freq === "weekly" ? 91 : 365, c = horizonChange(m.id, d);
    return h("tr", { class: "clk", onclick: () => openDetail(m.id) }, h("td", {}, m.name, st ? h("span", { class: "tag warn", style: "margin-left:6px" }, "⚠ " + st.txt) : null), h("td", { class: "num r" }, fv(m, s.last)), h("td", { class: "num" }, fmtDate(s.lastT)), h("td", { class: "num r" }, (m.freq === "daily" || m.freq === "weekly" ? "3M " : "12M ") + fmtChange(m, c, d)), h("td", { class: "num r" }, levelPctl(m.id, 5) == null ? "–" : Math.round(levelPctl(m.id, 5))), h("td", {}, m.freq), h("td", {}, feedLabel(m))); })));
  return h("div", { class: "tw2" }, tb);
}
function renderEngines(root) {
  root.append(h("div", { class: "pgh" }, h("h2", {}, "Research engines"), h("p", { class: "note" }, "Twelve domain workspaces. Each has its own charts built for that question, a data-quality list showing which series are automated, manual or missing, the questions worth asking, and conditional reading notes. Nothing here is a forecast.")));
  const g = h("div", { class: "eng-grid" });
  for (const e of ENGINES) {
    const have = e.series.filter(i => S[i]).length, tot = e.series.filter(i => M[i]).length, manual = e.series.filter(i => M[i] && M[i].source === "manual").length;
    g.append(h("div", { class: "eng clk", style: `border-top:2px solid ${e.color}`, onclick: () => { ST.engine = e.id; setHash(); render(); window.scrollTo(0, 0); } },
      h("div", { class: "en" }, e.name), h("div", { class: "eq" }, e.q),
      h("div", { class: "ek" }, e.key.filter(i => S[i]).slice(0, 4).map(i => h("span", { class: "num" }, M[i].name.replace(/ \(.*/, "").slice(0, 16) + " " + fv(M[i], S[i].last)))),
      h("div", { class: "note", style: "margin:6px 0 0" }, `${have}/${tot} series with data` + (manual ? ` · ${manual} manual` : ""))));
  }
  root.append(g);
}
function renderEngine(root, id) {
  const e = ENGINES.find(x => x.id === id); if (!e) { ST.engine = null; return renderEngines(root); }
  root.append(h("div", { class: "pgh", style: `border-left:3px solid ${e.color};padding-left:12px` },
    h("div", { class: "crumb" }, h("a", { href: "#engines" }, "Research engines"), " / ", e.name),
    h("h2", {}, e.name), h("p", { class: "note", style: "font-size:14px;color:var(--text)" }, e.q)));
  root.append(pn("Key indicators", "latest · 5Y position · change", conditionsRows(e)));
  const g = h("div", { class: "g2" }); let col = 0, lastEl = null;
  e.modules.forEach(m => { const el = engineModule(m); if (m.t === "curve" || m.t === "heat" || m.t === "flow" || m.t === "corr") { el.classList.add("wide"); col = 0; } else col = (col + 1) % 2; g.append(el); lastEl = el; });
  if (col === 1 && lastEl) lastEl.classList.add("wide"); root.append(g);
  const tx = h("div", { class: "g2" });
  tx.append(pn("Research questions", "", h("ul", { class: "ul" }, e.questions.map(q => h("li", {}, q)))));
  tx.append(pn("How to read it", "stated conventions, not forecasts", h("ul", { class: "ul" }, e.read.map(([a, b]) => h("li", {}, h("b", {}, "If: "), a + " ", h("b", {}, "→ "), b)))));
  tx.append(pn("Risks and data limits", "", h("ul", { class: "ul" }, e.risks.map(q => h("li", {}, q)))));
  tx.append(pn("Where this leads", "asset-class evidence pages", h("div", { class: "chips" }, e.links.map(a => { const A = ASSETS.find(x => x.id === a); return A ? h("button", { class: "chip", onclick: () => { ST.tab = "decision"; ST.asset = a; setHash(); render(); window.scrollTo(0, 0); } }, A.name + " →") : null; }),
    h("button", { class: "chip", onclick: () => { ST.cmp.ids = e.key.filter(i => S[i]).slice(0, 2); ST.cmp.mode = "actual"; ST.tab = "compare"; setHash(); render(); } }, "Open key series in Compare →"))));
  root.append(tx);
  root.append(pn("Data quality and sources", "every series this engine uses", indicatorTable(e.series)));
}
function conditionsRows(e) {
  const rows = e.key.filter(i => S[i]); if (!rows.length) return noData(e.key, "No key series have data.");
  return h("div", { class: "cond one" }, rows.map(id => { const m = M[id], s = S[id], pc = levelPctl(id, 5), d = m.freq === "daily" || m.freq === "weekly" ? 91 : 365, c = horizonChange(id, d);
    return h("div", { class: "cr clk", onclick: () => openDetail(id) }, h("span", { class: "n" }, m.name.replace(/ \(.*/, "")), h("span", { class: "v num" }, fv(m, s.last)), h("span", { class: "pb" }, h("i", { style: `left:${pc == null ? 50 : pc}%` })), h("span", { class: "c num" }, (d === 91 ? "3M " : "12M ") + fmtChange(m, c, d))); }));
}

/* ===================== DECISION CENTRE ===================== */
/* Each driver states the hypothesis explicitly: sign=+1 means "a higher/rising value is usually read as supportive for the asset".
   Evidence = z-score of the driver (3-month change or 5Y level) x sign. |z| < 0.5 = neutral. It is a transparent checklist, not a score or a recommendation. */
const ASSETS = [
  { id: "equities", name: "Equities", chart: ["spx", "us_netliq"], engines: ["liquidity", "credit", "equity", "growth"],
    drivers: [
      { id: "us_netliq", label: "Net US liquidity (13-week change)", sign: 1, mode: "chg", why: "More liquidity is usually read as supportive of risk assets." },
      { id: "igoas", label: "IG credit spread (3-month change)", sign: -1, mode: "chg", why: "Tightening spreads indicate easing risk premia." },
      { id: "real10", label: "10Y real yield (3-month change)", sign: -1, mode: "chg", why: "Falling real yields lower the discount rate on long-duration equity." },
      { id: "nfci", label: "Financial conditions NFCI (level vs 5Y)", sign: -1, mode: "lvl", why: "Lower NFCI = looser conditions." },
      { id: "vix", label: "VIX (level vs 5Y)", sign: -1, mode: "lvl", why: "Lower volatility has historically coincided with steadier equity trends." },
      { id: "rut_spx", label: "Small caps vs large caps (3-month change)", sign: 1, mode: "chg", why: "Breadth confirmation." },
      { id: "claims", label: "Initial jobless claims (3-month change)", sign: -1, mode: "chg", why: "Rising claims signal labour-market deterioration." },
    ],
    bull: "Liquidity growing, spreads tight or tightening, real yields stable or falling, volatility low, breadth improving, claims flat.",
    base: "Mixed evidence: some drivers supportive, some neutral; trend carried by earnings and positioning that this tracker does not measure.",
    bear: "Liquidity contracting while spreads widen and real yields rise; volatility and claims rising together.",
    confirm: ["Spreads and volatility fall together with equity strength", "Small-cap/large-cap ratio rising", "Net liquidity 13-week change positive"],
    invalidate: ["Credit spreads widen while equities rise (credit disagrees)", "Real yields rise sharply with breadth narrowing", "Claims trend up with Sahm indicator rising"],
    risks: ["Earnings, valuation and positioning are not in the free data; this page covers macro drivers only.", "Relationships between liquidity and equities have shifted across cycles."] },
  { id: "govbonds", name: "Government bonds", chart: ["us10y", "real10"], engines: ["central", "inflation", "labour", "fiscal"],
    drivers: [
      { id: "cpi_yoy", label: "CPI inflation (12-month change)", sign: -1, mode: "chg", why: "Falling inflation reduces required yield.", days: 365 },
      { id: "unrate", label: "Unemployment rate (12-month change)", sign: 1, mode: "chg", why: "A softer labour market favours lower yields.", days: 365 },
      { id: "be10", label: "10Y breakeven (3-month change)", sign: -1, mode: "chg", why: "Falling inflation compensation favours bonds." },
      { id: "real_policy", label: "Real policy rate (level vs 5Y)", sign: 1, mode: "lvl", why: "Higher real policy rate leaves room to cut, supporting duration." },
      { id: "move", label: "MOVE rate volatility (level vs 5Y)", sign: -1, mode: "lvl", why: "Rate volatility raises required term premium." },
      { id: "foreign_hold", label: "Foreign Treasury holdings (12-month change)", sign: 1, mode: "chg", why: "Foreign demand supports prices.", days: 365 },
    ],
    bull: "Inflation and labour data soften together, breakevens fall, real policy rate stays positive, volatility settles.",
    base: "Inflation sticky but labour market holding; curve moves mostly with policy expectations.",
    bear: "Inflation re-accelerates or term premium rises on supply (fiscal), pushing long yields up.",
    confirm: ["Core PCE trend lower", "Breakevens falling alongside nominal yields", "Fed funds pricing moving down (2Y below policy rate)"],
    invalidate: ["Yields rise with breakevens rising (inflation channel)", "Long end rises while 2Y falls (bear steepening on supply/term premium)"],
    risks: ["Term premium and auction demand are not observable in the free feed.", "Duration returns depend on starting yield as much as direction."] },
  { id: "credit", name: "Credit", chart: ["igoas", "nfci"], engines: ["credit", "central", "growth"],
    drivers: [
      { id: "igoas", label: "IG spread (3-month change)", sign: -1, mode: "chg", why: "Tightening spreads = positive credit excess return." },
      { id: "sloos", label: "Bank lending standards net % tightening (level vs 5Y)", sign: -1, mode: "lvl", why: "Tighter standards lead to higher defaults with a lag." },
      { id: "nfci", label: "NFCI (level vs 5Y)", sign: -1, mode: "lvl", why: "Looser conditions support credit." },
      { id: "vix", label: "VIX (level vs 5Y)", sign: -1, mode: "lvl", why: "Lower volatility is associated with tighter spreads." },
      { id: "sahm", label: "Sahm indicator (level vs 5Y)", sign: -1, mode: "lvl", why: "Rising unemployment signals default risk." },
      { id: "claims", label: "Initial jobless claims (3-month change)", sign: -1, mode: "chg", why: "Labour weakness leads defaults." },
    ],
    bull: "Spreads tight and stable, lending standards easing, labour data steady.",
    base: "Spreads range-bound; carry dominates return.",
    bear: "Lending standards tighten, spreads gap wider with volatility, unemployment rising.",
    confirm: ["Spreads tighten with equities", "SLOOS standards easing"], invalidate: ["Spreads widen while equities rise", "Claims and Sahm indicator rising together"],
    risks: ["Only investment-grade OAS is available free; high yield and CDS indices are missing.", "IG OAS history is about 3 years."] },
  { id: "gold", name: "Gold & silver", chart: ["gold", "real10"], engines: ["commodities", "central", "dollar", "liquidity"],
    drivers: [
      { id: "real10", label: "10Y real yield (3-month change)", sign: -1, mode: "chg", why: "Falling real yields lower the opportunity cost of holding gold." },
      { id: "dxy", label: "Dollar index (3-month change)", sign: -1, mode: "chg", why: "Gold is priced in dollars." },
      { id: "us_netliq", label: "Net US liquidity (13-week change)", sign: 1, mode: "chg", why: "Liquidity expansion historically supports precious metals." },
      { id: "cftc_gold", label: "CFTC speculative gold positioning (level vs 5Y)", sign: -1, mode: "lvl", why: "Crowded long positioning is a contrarian risk (hypothesis)." },
      { id: "be10", label: "10Y breakeven (3-month change)", sign: 1, mode: "chg", why: "Rising inflation compensation is read as supportive." },
      { id: "cb_gold", label: "Central-bank gold holdings (manual)", sign: 1, mode: "chg", why: "Official buying is a non-yield driver.", days: 365 },
    ],
    bull: "Real yields falling, dollar weaker, liquidity expanding, positioning not stretched.",
    base: "Offsetting drivers; price follows haven demand and official buying.",
    bear: "Real yields and dollar both rising; positioning crowded.",
    confirm: ["Gold up with real yields down", "Silver outperforming gold (risk appetite for metals)"], invalidate: ["Gold falls with real yields falling (relationship failure)", "Dollar and real yields rising together"],
    risks: ["Gold has diverged from real yields in recent years (official buying, haven demand); a driver table based on real yields can mislead.", "Central-bank holdings are manual."] },
  { id: "commodities", name: "Commodities", chart: ["bcom", "cug"], engines: ["commodities", "growth", "dollar"],
    drivers: [
      { id: "cug", label: "Copper/gold ratio (3-month change)", sign: 1, mode: "chg", why: "Growth-sensitive vs safe-haven metal." },
      { id: "dxy", label: "Dollar index (3-month change)", sign: -1, mode: "chg", why: "Stronger dollar is a headwind for dollar-priced commodities." },
      { id: "indpro", label: "US industrial production (12-month change)", sign: 1, mode: "chg", why: "Industrial demand.", days: 365 },
      { id: "usdcnh", label: "USD/CNH (3-month change)", sign: -1, mode: "chg", why: "A weaker yuan is read as weaker Chinese demand/policy stance." },
      { id: "ism_mfg", label: "ISM manufacturing (manual, level vs 5Y)", sign: 1, mode: "lvl", why: "Demand cycle." },
    ],
    bull: "Growth proxies firming, dollar softer, supply constrained.", base: "Demand and supply in balance; sector-specific news dominates.", bear: "Growth scare, stronger dollar, supply recovering.",
    confirm: ["Copper/gold rising with yields", "Dollar falling"], invalidate: ["Copper falls while equities rise", "Dollar spikes"],
    risks: ["Commodity returns are sector-specific; one composite hides it.", "Futures roll effects in Yahoo continuous contracts."] },
  { id: "currencies", name: "US dollar", chart: ["dxy", "us2y"], engines: ["dollar", "central", "divergence"],
    drivers: [
      { id: "us2y", label: "US 2Y yield (3-month change)", sign: 1, mode: "chg", why: "Higher US front-end yields raise the rate differential." },
      { id: "real10", label: "US 10Y real yield (3-month change)", sign: 1, mode: "chg", why: "Real-rate differential." },
      { id: "vix", label: "VIX (level vs 5Y)", sign: 1, mode: "lvl", why: "Haven demand for USD in stress." },
      { id: "igoas", label: "IG spread (3-month change)", sign: 1, mode: "chg", why: "Stress favours the dollar." },
      { id: "cftc_usd", label: "CFTC speculative USD positioning (level vs 5Y)", sign: -1, mode: "lvl", why: "Crowded longs are a contrarian risk (hypothesis)." },
    ],
    bull: "(for USD) Rate differentials widening in the US favour, global stress rising.", base: "Dollar range-bound as differentials and growth offset.", bear: "(for USD) US yields falling relative to peers, risk appetite rising.",
    confirm: ["Dollar rising with US 2Y", "EM currencies weakening together"], invalidate: ["Dollar falls while US yields rise"],
    risks: ["Other-country rates are only partly available (ECB policy rate daily; Japan and India monthly).", "For the rupee specifically, see the India engine."] },
  { id: "cash", name: "Cash & short bills", chart: ["fedfunds", "real_policy"], engines: ["central", "inflation"],
    drivers: [
      { id: "real_policy", label: "Real policy rate (level vs 5Y)", sign: 1, mode: "lvl", why: "A positive and high real policy rate rewards holding cash." },
      { id: "s3m10y", label: "3M-10Y curve (level vs 5Y)", sign: -1, mode: "lvl", why: "An inverted curve means the market is paid more at the front end." },
      { id: "cpi_yoy", label: "CPI inflation (12-month change)", sign: -1, mode: "chg", why: "Rising inflation erodes cash in real terms.", days: 365 },
      { id: "vix", label: "VIX (level vs 5Y)", sign: 1, mode: "lvl", why: "Option value of liquidity rises with volatility." },
    ],
    bull: "(for cash) Positive real short rates, flat/inverted curve, high volatility.", base: "Cash competes with bonds on yield.", bear: "(for cash) Falling policy rates with inflation above them.",
    confirm: ["Real policy rate positive", "Curve inverted"], invalidate: ["Fed cuts faster than inflation falls"],
    risks: ["Reinvestment risk if rates fall.", "Tax and local-currency (INR) considerations are not modelled."] },
];
function driverEval(d) {
  const m = M[d.id]; if (!m || !S[d.id]) return { st: "nodata" };
  let z = null, txt = "";
  if (d.mode === "chg") { const days = d.days || (m.freq === "daily" || m.freq === "weekly" ? 91 : 365), c = changeStats(d.id, days); if (!c || c.z == null) return { st: "nodata" }; z = c.z; txt = fmtChange(m, c.cur, days); }
  else { z = zLevel(d.id, 5); if (z == null) return { st: "nodata" }; txt = fv(m, S[d.id].last); }
  const e = z * d.sign, st = e > 0.5 ? "support" : e < -0.5 ? "oppose" : "neutral";
  return { st, z, txt, stale: staleInfo(d.id) };
}
function renderDecision(root) {
  const A = ASSETS.find(a => a.id === ST.asset) || ASSETS[0];
  root.append(h("div", { class: "pgh" }, h("h2", {}, "Investment Decision Centre"),
    h("p", { class: "note" }, "A structured evidence page per asset class: which macro drivers support or contradict the asset, in plain rules you can read, with scenarios and what would change the view. These are hypotheses to test, not recommendations, and there is no buy/sell signal.")));
  root.append(h("div", { class: "bar" }, ASSETS.map(a => h("button", { class: "chip" + (a.id === A.id ? " on" : ""), onclick: () => { ST.asset = a.id; setHash(); render(); } }, a.name))));
  const ev = A.drivers.map(d => Object.assign({ d }, driverEval(d))), cnt = k => ev.filter(e => e.st === k).length;
  root.append(pn(A.name + ": evidence checklist", `${cnt("support")} support · ${cnt("neutral")} neutral · ${cnt("oppose")} contradict · ${cnt("nodata")} no data`,
    h("table", { class: "t dtab" }, h("thead", {}, h("tr", {}, ["Driver", "Reading", "z vs own history", "Evidence", "Why it matters (hypothesis)"].map(x => h("th", { style: "cursor:default" }, x)))),
      h("tbody", {}, ev.map(e => h("tr", { class: "clk", onclick: () => M[e.d.id] && openDetail(e.d.id) }, h("td", {}, e.d.label, e.stale && e.stale.cls === "warn" ? h("span", { class: "tag warn", style: "margin-left:6px" }, "⚠ stale") : null),
        h("td", { class: "num r" }, e.st === "nodata" ? "–" : e.txt), h("td", { class: "num r" }, e.st === "nodata" ? "–" : sgn(e.z, 1)),
        h("td", {}, e.st === "nodata" ? h("span", { class: "ev nd" }, "No data" + (M[e.d.id] && M[e.d.id].source === "manual" ? " (manual)" : "")) : h("span", { class: "ev " + e.st }, e.st === "support" ? "▲ Supports" : e.st === "oppose" ? "▼ Contradicts" : "● Neutral")),
        h("td", { class: "note", style: "margin:0" }, e.d.why))))),
    h("p", { class: "note" }, "Rule: z-score of the driver's 3-month change (or 12-month for slow series, or its level against the last 5 years) multiplied by the stated direction. |z| below 0.5 = neutral. The direction is the hypothesis in the last column; if you disagree with it, the evidence column means nothing for you. Counts are shown without a total score on purpose.")));
  const g = h("div", { class: "g2", style: "align-items:start" });
  g.append(lcPanel({ title: "Key chart", items: A.chart.length > 1 && M[A.chart[1]] && M[A.chart[0]].units !== M[A.chart[1]].units ? [{ id: A.chart[0], axis: "left" }, { id: A.chart[1], axis: "right" }] : A.chart, years: 5, height: 300 }));
  const right = h("div", { class: "stack" });
  right.append(pn("Scenarios: what would have to be true", "conditions, not probabilities", h("div", { class: "scen" },
    h("div", {}, h("b", { class: "bu" }, "Bull"), h("p", {}, A.bull)), h("div", {}, h("b", { class: "ba" }, "Base"), h("p", {}, A.base)), h("div", {}, h("b", { class: "be" }, "Bear"), h("p", {}, A.bear)))));
  right.append(pn("What would confirm the view", "", h("ul", { class: "ul" }, A.confirm.map(x => h("li", {}, x)))));
  right.append(pn("What would invalidate it", "", h("ul", { class: "ul" }, A.invalidate.map(x => h("li", {}, x)))));
  g.append(right);
  g.append(pn("Risks and what this page cannot see", "", h("ul", { class: "ul" }, A.risks.map(x => h("li", {}, x)))));
  g.append(pn("Go deeper", "research engines", h("div", { class: "chips" }, A.engines.map(id => { const e = ENGINES.find(x => x.id === id); return e ? h("button", { class: "chip", onclick: () => { ST.tab = "engines"; ST.engine = id; setHash(); render(); window.scrollTo(0, 0); } }, e.name + " →") : null; }))));
  root.append(g);
}
