/* pages.js - shared visual components + the Home page. */
const SVGNS = "http://www.w3.org/2000/svg";
function svgEl(tag, attrs, ...kids) { const e = document.createElementNS(SVGNS, tag); for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v); for (const c of kids.flat()) if (c != null) e.append(c.nodeType ? c : document.createTextNode(c)); return e; }
const sgn = (v, d = 1) => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(d);
function pn(title, sub, ...body) {
  return h("section", { class: "pn" }, h("div", { class: "pnh" }, h("h3", {}, title), sub ? h("span", { class: "sub" }, sub) : null), ...body);
}
function noData(ids, what) {
  const miss = ids.filter(i => M[i] && !S[i]).map(i => M[i].name + (M[i].source === "manual" ? " (manual: add to manual_data.csv)" : " (no data downloaded yet)"));
  return h("div", { class: "nodata" }, (what || "Nothing to plot.") + (miss.length ? " Missing: " + miss.join("; ") + "." : ""));
}
function legendFor(ser) { return h("div", { class: "legend" }, ser.map(s => h("span", {}, h("span", { class: "sw", style: "background:" + s.color }), s.name + (s.axis === "left" ? " (left axis)" : s.axis === "right" ? " (right axis)" : "")))); }
const PRANGES = [["1y", "1Y", 1], ["3y", "3Y", 3], ["5y", "5Y", 5], ["10y", "10Y", 10], ["max", "Max", 0]];

/* A titled chart panel built on LineChart. items: id | {id, axis, name} */
function lcPanel(o) {
  const items = o.items.map(x => typeof x === "string" ? { id: x } : x).filter(x => S[x.id]);
  const allIds = o.items.map(x => typeof x === "string" ? x : x.id);
  if (!items.length) return pn(o.title, o.sub, noData(allIds, "No data for this chart."));
  const host = h("div", { class: "host" }), ser = items.map((x, k) => { const m = M[x.id]; return { name: x.name || m.name, t: S[x.id].t, v: S[x.id].v, color: x.color || sc(k + 1), axis: x.axis, axisSfx: axSfx(m), fmt: v => fv(m, v), dash: x.dash }; });
  const first = Math.min(...items.map(x => S[x.id].first)), end = Math.max(...items.map(x => S[x.id].lastT));
  let yrs = o.years == null ? 5 : o.years;
  const ch = new LineChart(host, { height: o.height || 300, logo: !!o.logo });
  const apply = () => { const x0 = yrs ? Math.max(first, end - Math.round(yrs * 365)) : first; ch.set(ser, { x0, x1: end, refs: o.refs, yFix: o.yFix }); };
  const rng = h("div", { class: "rng" });
  const paint = () => { rng.replaceChildren(...PRANGES.map(([k, l, y]) => h("button", { class: y === yrs ? "on" : "", onclick: () => { yrs = y; apply(); paint(); } }, l))); };
  paint(); apply();
  const sub = items.map(x => M[x.id]).filter(m => m).map(m => m.source === "client" ? "computed" : m.provider).filter((v, i, a) => a.indexOf(v) === i).join(" · ");
  const tools = h("div", { class: "rng tools" },
    h("button", { class: "mini", onclick: () => { ch.srcText = sub; exportPNG(ch, o.title, sub); } }, "PNG"),
    h("button", { class: "mini", onclick: () => exportSeriesCSV(items.map(x => x.id), o.title.replace(/[^\w.-]+/g, "_")) }, "CSV"));
  const missing = allIds.filter(i => !S[i] && M[i]);
  return pn(o.title, o.sub, h("div", { class: "pnbar" }, rng, tools), legendFor(ser), host,
    o.note ? h("p", { class: "note" }, o.note) : null,
    ser.some(s => s.axis) ? h("p", { class: "note warn" }, "Two axes: the series have different units, so where the lines cross means nothing. Read each against its own axis.") : null,
    missing.length ? h("p", { class: "note" }, "Not shown (no data): " + missing.map(i => M[i].name).join("; ")) : null);
}

/* colour for a signed z-score: blue = rose more than usual, orange = fell more than usual */
function zColor(z, max = 2.5) {
  if (z == null) return "transparent";
  const a = Math.min(1, Math.abs(z) / max) * 0.75; return z >= 0 ? `rgba(76,194,255,${a.toFixed(3)})` : `rgba(255,138,76,${a.toFixed(3)})`;
}
function corrColor(r) { if (r == null) return "transparent"; const a = Math.min(1, Math.abs(r)) * 0.8; return r >= 0 ? `rgba(76,194,255,${a.toFixed(3)})` : `rgba(255,138,76,${a.toFixed(3)})`; }
function fmtChange(m, c, days) {
  if (c == null) return "–"; const u = horizonUnit(m, days);
  if (u === "%") return sgn(c, Math.abs(c) < 10 ? 1 : 0) + "%"; if (u === "bp") return sgn(c, Math.abs(c) < 10 ? 1 : 0) + " bp"; return sgn(c, Math.abs(c) < 10 ? 2 : 1) + " " + (m.units === "pp" ? "pp" : "");
}
const HORIZONS = [["1W", 7], ["1M", 30], ["3M", 91], ["6M", 182], ["1Y", 365]];
function perfHeat(groups, horizons = HORIZONS) {
  const tb = h("table", { class: "heat" });
  tb.append(h("thead", {}, h("tr", {}, h("th", {}, ""), h("th", { class: "r" }, "Last"), ...horizons.map(([l]) => h("th", {}, l)))));
  const body = h("tbody");
  for (const g of groups) {
    const ids = g.ids.filter(i => S[i] && isOn(i)); if (!ids.length) continue;
    body.append(h("tr", { class: "grp" }, h("td", { colspan: 2 + horizons.length }, g.g)));
    for (const id of ids) {
      const m = M[id], s = S[id], st = staleInfo(id);
      body.append(h("tr", { class: "clk", onclick: () => openDetail(id) },
        h("td", { class: "lab" }, m.name, st && st.cls === "warn" ? h("span", { class: "tag warn", style: "margin-left:6px" }, "⚠ stale") : null),
        h("td", { class: "r num" }, fv(m, s.last)),
        ...horizons.map(([l, d]) => { const c = changeStats(id, d);
          return h("td", { class: "cell num", style: "background:" + (c ? zColor(c.z) : "transparent"), title: c ? `${m.name}, ${l}: ${fmtChange(m, c.cur, d)}` + (c.z != null ? ` | z = ${c.z.toFixed(2)} against ${c.n} historical ${l} changes of this series | percentile ${Math.round(c.pctl)}` : " | not enough history for z-score") : "no data for this horizon" }, c ? fmtChange(m, c.cur, d) : "–"); })));
    }
  }
  tb.append(body);
  return h("div", { class: "tw2" }, tb, h("div", { class: "scale" }, h("span", { class: "sc1" }), "fell more than usual", h("span", { class: "sc0" }), "ordinary", h("span", { class: "sc2" }), "rose more than usual",
    h("span", { class: "note", style: "margin:0 0 0 10px" }, "Shade = z-score of the change against that series' own history (saturates at ±2.5). Text = actual change (bp for yields and spreads, % for prices).")));
}
function corrMatrix(ids, weeks = 156) {
  const use = ids.filter(i => S[i]); if (use.length < 3) return noData(ids, "Not enough series with data.");
  const end = commonEnd(use), tb = h("table", { class: "heat corr" });
  tb.append(h("thead", {}, h("tr", {}, h("th", {}), ...use.map(i => h("th", { class: "v" }, h("span", {}, M[i].name.replace(/ \(.*/, "").slice(0, 22)))))));
  const body = h("tbody");
  for (const a of use) body.append(h("tr", {}, h("td", { class: "lab" }, M[a].name.replace(/ \(.*/, "").slice(0, 26)),
    ...use.map(b => { if (a === b) return h("td", { class: "cell num diag" }, "1"); const r = corrWeekly(a, b, weeks, end);
      return h("td", { class: "cell num", style: "background:" + corrColor(r), title: `${M[a].name} vs ${M[b].name}: correlation of weekly changes over ${weeks} weeks to ${fmtDate(end)} = ${r == null ? "n/a" : r.toFixed(2)}`, onclick: () => { ST.cmp.ids = [a, b]; ST.cmp.mode = "corr"; ST.tab = "compare"; setHash(); render(); } }, r == null ? "–" : r.toFixed(2)); })));
  tb.append(body);
  return h("div", { class: "tw2" }, tb, h("p", { class: "note" }, `Correlation of weekly changes (price series: % returns; yields/spreads/rates: differences) over the last ${weeks} weeks to ${fmtDate(end)}. Correlations move with the window; click a cell to see the rolling version. Blue = move together, orange = move opposite.`));
}

/* yield curve: categorical maturities, drawn as SVG */
const CURVE = [["us3m", "3M", 0.25], ["us2y", "2Y", 2], ["us5y", "5Y", 5], ["us10y", "10Y", 10], ["us30y", "30Y", 30]];
function yieldCurve(o = {}) {
  const pts = CURVE.filter(c => S[c[0]]); if (pts.length < 3) return noData(CURVE.map(c => c[0]), "Not enough maturities.");
  const end = Math.min(...pts.map(c => S[c[0]].lastT)), W = o.w || 420, H = o.h || 250, p = { l: 38, r: 14, t: 12, b: 26 };
  const sets = [["Latest (" + fmtDate(end) + ")", 0, sc(1), 2.4], ["1 month ago", 30, sc(2), 1.5], ["1 year ago", 365, sc(4), 1.5]];
  const data = sets.map(([lab, back, col, w]) => ({ lab, col, w, y: pts.map(c => { const i = bsearch(S[c[0]].t, end - back); return i >= 0 ? S[c[0]].v[i] : null; }) }));
  const all = data.flatMap(d => d.y).filter(v => v != null), lo = Math.min(...all), hi = Math.max(...all), pad = (hi - lo) * 0.12 || 0.3;
  const Y = v => p.t + (1 - (v - (lo - pad)) / ((hi + pad) - (lo - pad))) * (H - p.t - p.b), X = i => p.l + i / (pts.length - 1) * (W - p.l - p.r);
  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, class: "yc", width: "100%" });
  niceTicks(lo - pad, hi + pad, 4).ticks.forEach(t => { svg.append(svgEl("line", { x1: p.l, x2: W - p.r, y1: Y(t), y2: Y(t), class: "gl" }), svgEl("text", { x: p.l - 6, y: Y(t) + 3, class: "ax", "text-anchor": "end" }, t.toFixed(1) + "%")); });
  pts.forEach((c, i) => svg.append(svgEl("text", { x: X(i), y: H - 8, class: "ax", "text-anchor": "middle" }, c[1])));
  const tip = h("div", { class: "tip hide" });
  data.forEach(d => { const seg = d.y.map((v, i) => v == null ? null : [X(i), Y(v)]).filter(Boolean); svg.append(svgEl("path", { d: seg.map((q, i) => (i ? "L" : "M") + q[0].toFixed(1) + " " + q[1].toFixed(1)).join(""), fill: "none", stroke: d.col, "stroke-width": d.w, "stroke-linejoin": "round" }));
    seg.forEach(q => svg.append(svgEl("circle", { cx: q[0], cy: q[1], r: d.w > 2 ? 3.5 : 2.5, fill: d.col }))); });
  const hit = svgEl("rect", { x: p.l, y: 0, width: W - p.l - p.r, height: H, fill: "transparent" });
  hit.addEventListener("pointermove", e => { const r = svg.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W; const i = Math.max(0, Math.min(pts.length - 1, Math.round((x - p.l) / (W - p.l - p.r) * (pts.length - 1))));
    tip.classList.remove("hide"); tip.replaceChildren(h("div", { class: "d" }, pts[i][1] + " Treasury"), ...data.map(d => h("div", { class: "r" }, h("span", { class: "sw", style: "background:" + d.col }), h("span", {}, d.lab), h("b", { class: "num", style: "margin-left:auto;padding-left:12px" }, d.y[i] == null ? "–" : d.y[i].toFixed(2) + "%"))));
    tip.style.left = Math.min(r.width - 190, Math.max(4, X(i) / W * r.width + 10)) + "px"; tip.style.top = "10px"; });
  hit.addEventListener("pointerleave", () => tip.classList.add("hide")); svg.append(hit);
  const s2 = S.us2y && S.us10y ? (S.us10y.last - S.us2y.last) * 100 : null;
  return h("div", { class: "host", style: "position:relative" }, svg, tip,
    h("div", { class: "legend" }, data.map(d => h("span", {}, h("span", { class: "sw", style: "background:" + d.col }), d.lab))),
    s2 != null ? h("p", { class: "note" }, "10Y − 2Y = " + sgn(s2, 0) + " bp (" + (s2 < 0 ? "inverted" : "positive slope") + "). Maturities are plotted evenly spaced, not to scale.") : null);
}

/* Trail scatter: path through time with the latest point highlighted, axes cross at each variable's own median */
function trailChart(x, y, labels, o = {}) {
  const n = x.t.length; if (n < 6) return h("div", { class: "nodata" }, "Not enough overlapping observations.");
  const W = o.w || 760, H = o.h || 340, p = { l: 44, r: 14, t: 14, b: 38 };
  const mx = [Math.min(...x.v), Math.max(...x.v)], my = [Math.min(...y.v), Math.max(...y.v)], px = (mx[1] - mx[0]) * .12 || 1, py = (my[1] - my[0]) * .12 || 1;
  const X = v => p.l + (v - (mx[0] - px)) / ((mx[1] + px) - (mx[0] - px)) * (W - p.l - p.r), Y = v => p.t + (1 - (v - (my[0] - py)) / ((my[1] + py) - (my[0] - py))) * (H - p.t - p.b);
  const medx = [...x.v].sort((a, b) => a - b)[n >> 1], medy = [...y.v].sort((a, b) => a - b)[n >> 1];
  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, width: "100%", class: "yc" });
  svg.append(svgEl("line", { x1: X(medx), x2: X(medx), y1: p.t, y2: H - p.b, class: "gl dash" }), svgEl("line", { x1: p.l, x2: W - p.r, y1: Y(medy), y2: Y(medy), class: "gl dash" }));
  niceTicks(mx[0], mx[1], 5).ticks.forEach(t => svg.append(svgEl("text", { x: X(t), y: H - p.b + 14, class: "ax", "text-anchor": "middle" }, t.toFixed(o.dx != null ? o.dx : 1))));
  niceTicks(my[0], my[1], 5).ticks.forEach(t => svg.append(svgEl("text", { x: p.l - 6, y: Y(t) + 3, class: "ax", "text-anchor": "end" }, t.toFixed(o.dy != null ? o.dy : 1))));
  svg.append(svgEl("text", { x: (p.l + W - p.r) / 2, y: H - 4, class: "ax", "text-anchor": "middle" }, labels[0]), svgEl("text", { x: 4, y: 10, class: "ax" }, labels[1]));
  const tip = h("div", { class: "tip hide" });
  svg.append(svgEl("path", { d: x.v.map((v, i) => (i ? "L" : "M") + X(v).toFixed(1) + " " + Y(y.v[i]).toFixed(1)).join(""), fill: "none", stroke: sc(1), "stroke-width": 1.4, opacity: .55 }));
  x.v.forEach((v, i) => { const last = i === n - 1, c = svgEl("circle", { cx: X(v), cy: Y(y.v[i]), r: last ? 6 : 3.2, fill: last ? css("--text") : sc(1), opacity: last ? 1 : .35 + .6 * i / n, stroke: last ? css("--surface") : "none", "stroke-width": 2 });
    c.addEventListener("pointermove", e => { const r = svg.getBoundingClientRect(); tip.classList.remove("hide"); tip.replaceChildren(h("div", { class: "d" }, fmtDate(x.t[i])), h("div", {}, labels[0] + ": " + v.toFixed(2)), h("div", {}, labels[1] + ": " + y.v[i].toFixed(2))); tip.style.left = Math.min(r.width - 200, X(v) / W * r.width + 12) + "px"; tip.style.top = (Y(y.v[i]) / H * r.height - 10) + "px"; });
    c.addEventListener("pointerleave", () => tip.classList.add("hide")); svg.append(c); });
  svg.append(svgEl("text", { x: X(x.v[n - 1]) + 10, y: Y(y.v[n - 1]) - 8, class: "ax strong" }, "latest " + fmtDate(x.t[n - 1])));
  return h("div", { class: "host", style: "position:relative" }, svg, tip, h("p", { class: "note" }, `Dashed lines are each variable's own median over the window shown (${sgn(medx, 1).replace("+", "")} and ${sgn(medy, 1).replace("+", "")}). Older points are fainter. The quadrants are positions relative to the window's median, not a model-based regime call.`));
}
/* Growth vs inflation: real GDP growth (q/q annualised) against core PCE y/y, last 12 quarters */
function growthInflationTrail() {
  if (!S.gdp_real || !S.pce_core) return noData(["gdp_real", "pce_core"], "Needs real GDP growth and core PCE.");
  const g = S.gdp_real, t = [], gx = [], iy = [];
  for (let i = Math.max(0, g.n - 16); i < g.n; i++) { const pv = valueAt("pce_core", g.t[i] + 30); if (pv == null) continue; t.push(g.t[i]); gx.push(g.v[i]); iy.push(pv); }
  return trailChart({ t, v: gx }, { t, v: iy }, ["Real GDP growth, q/q annualised (%)", "Core PCE inflation y/y (%)"], {});
}

/* ---- delta scatter: change in A vs change in B over non-overlapping blocks ---- */
function blockChangeScatter(a, b, years, blockDays) {
  const end = commonEnd([a, b]), pts = { t: [], x: [], y: [] };
  for (let d = end - Math.round(years * 365); d + blockDays <= end; d += blockDays) {
    const ca = horizonChange(a, blockDays, d + blockDays), cb = horizonChange(b, blockDays, d + blockDays); if (ca == null || cb == null) continue; pts.t.push(d + blockDays); pts.x.push(ca); pts.y.push(cb);
  }
  return pts;
}

/* ===================== HOME ===================== */
const TLAB = { spx: "S&P 500", ndx: "Nasdaq 100", nifty: "Nifty 50", us2y: "US 2Y", us10y: "US 10Y", dxy: "DXY", usdinr: "USD/INR", gold: "Gold", brent: "Brent", vix: "VIX", igoas: "IG OAS" };
const TICKER = ["spx", "ndx", "nifty", "us2y", "us10y", "dxy", "usdinr", "gold", "brent", "vix", "igoas"];
const HOME_HEAT = [
  { g: "Equities", ids: ["spx", "ndx", "rut", "msci_world", "msci_em", "nifty", "niftybank"] },
  { g: "Rates & inflation", ids: ["us2y", "us10y", "us30y", "real10", "be10"] },
  { g: "Credit & volatility", ids: ["igoas", "vix", "move"] },
  { g: "Currencies", ids: ["dxy", "usdjpy", "eurusd", "usdcnh", "usdinr", "emfx"] },
  { g: "Commodities", ids: ["gold", "silver", "copper", "brent", "natgas", "bcom"] },
  { g: "Liquidity", ids: ["us_netliq", "sofr_spread", "nfci"] },
];
function tickerStrip() {
  const el = h("div", { class: "ticker" });
  for (const id of TICKER) { if (!S[id] || !isOn(id)) continue; const m = M[id], s = S[id], c = chgFmt(m, s.last, s.prev);
    el.append(h("div", { class: "tk clk", onclick: () => openDetail(id), title: m.name + " as of " + fmtDate(s.lastT) }, h("span", { class: "k" }, TLAB[id] || m.name.replace(/ \(.*/, "").slice(0, 16)), h("span", { class: "v num" }, fmtNum(s.last, m.dec)), h("span", { class: "c num" }, c))); }
  return el;
}
function conditionsBlock() {
  const wrap = h("div", { class: "cond" });
  for (const e of ENGINES) {
    const rows = e.key.filter(i => S[i] && isOn(i)).slice(0, 4);
    wrap.append(h("div", { class: "cb" }, h("div", { class: "cbh clk", style: `border-left:3px solid ${e.color}`, onclick: () => { ST.tab = "engines"; ST.engine = e.id; setHash(); render(); } }, e.name),
      rows.length ? rows.map(id => { const m = M[id], s = S[id], pc = levelPctl(id, 5); const cs = changeStats(id, m.freq === "daily" || m.freq === "weekly" ? 91 : 365);
        return h("div", { class: "cr clk", onclick: () => openDetail(id), title: m.name + " | 5Y percentile " + (pc == null ? "n/a" : Math.round(pc)) + " | as of " + fmtDate(s.lastT) },
          h("span", { class: "n" }, m.name.replace(/ \(.*/, "")), h("span", { class: "v num" }, fv(m, s.last)), h("span", { class: "pb" }, h("i", { style: `left:${pc == null ? 50 : pc}%` })), h("span", { class: "c num" }, cs ? fmtChange(m, cs.cur, 91) : "–")); })
        : h("div", { class: "note" }, "No data yet for this engine's key series.")));
  }
  return h("div", {}, wrap, h("p", { class: "note" }, "Each row: latest value · position inside its own 5-year range (tick on the bar; left = 5Y low, right = 5Y high) · change over 3 months (12 months for slow series). No composite score: the engine pages say what each reading is usually read to imply."));
}
function renderHome(root) {
  root.append(tickerStrip());
  const top = h("div", { class: "g23" });
  top.append(lcPanel({ title: "Net US liquidity vs S&P 500", sub: "Fed assets − TGA − ON RRP ($tn, left) · S&P 500 (right)", items: S.us_netliq ? [{ id: "us_netliq", axis: "left" }, { id: "spx", axis: "right" }] : ["spx"], years: 3, height: 330,
    note: "Net liquidity is a framework, not a forecast: it moves with the Fed balance sheet and Treasury cash policy, and equities respond to many other things. Compare mode tests the relationship on changes." }),
    pn("US Treasury curve", "now vs 1M vs 1Y ago", yieldCurve()));
  root.append(top);
  const um = unusualMoves(28, 2), dv = divergences().filter(d => Math.abs(d.d) >= 0.35 || d.flip).slice(0, 8);
  const side = h("div", { class: "stack" });
  side.append(pn("Unusual movements", "4-week change, |z| ≥ 2 against own history",
    um.length ? h("div", { class: "tw2" }, h("table", { class: "mini-t" }, h("tbody", {}, um.slice(0, 12).map(u => { const m = M[u.id]; return h("tr", { class: "clk", onclick: () => openDetail(u.id) }, h("td", {}, m.name.replace(/ \(.*/, "")), h("td", { class: "r num" }, fmtChange(m, u.cur, 28)), h("td", { class: "r num" }, "z " + sgn(u.z, 1)), h("td", { class: "r num note" }, "p" + Math.round(u.pctl))); }))))
      : h("div", { class: "nodata" }, "No tracked series moved more than 2 standard deviations (4-week change vs its own history)."),
    h("p", { class: "note" }, "z = (this 4-week change − average 4-week change) ÷ standard deviation, using every 4-week window in that series' history. A large z says the move is rare for that series, not that it is wrong or tradable. Stale series are skipped.")));
  side.append(pn("Relationship breaks", "last 26 weeks vs last 10 years",
    dv.length ? h("div", { class: "tw2" }, h("table", { class: "mini-t" }, h("thead", {}, h("tr", {}, h("th", {}, "Pair"), h("th", { class: "r" }, "26W ρ"), h("th", { class: "r" }, "10Y ρ"), h("th", { class: "r" }, "Δ"))),
      h("tbody", {}, dv.map(d => h("tr", { class: "clk", onclick: () => { ST.cmp.ids = [d.a, d.b]; ST.cmp.mode = "corr"; ST.tab = "compare"; setHash(); render(); } }, h("td", {}, d.label, d.flip ? h("span", { class: "tag warn", style: "margin-left:6px" }, "sign flip") : null), h("td", { class: "r num" }, d.rec.toFixed(2)), h("td", { class: "r num" }, d.full.toFixed(2)), h("td", { class: "r num" }, sgn(d.d, 2)))))))
      : h("div", { class: "nodata" }, "No tracked pair currently differs from its long-run correlation by 0.35 or more (needs about 6+ years of overlapping history)."),
    h("p", { class: "note" }, "ρ = correlation of weekly changes. Pairs are a fixed, editable list (DIV_PAIRS in js/analysis.js), not a search over all combinations, so there are no data-mined relationships. Click a row to see the rolling correlation.")));
  side.append(pn("Growth vs inflation, last 16 quarters", "real GDP growth × core PCE", growthInflationTrail()));
  root.append(h("div", { class: "g23 flip" }, pn("Cross-asset moves", "how far each move is from that series' own history", perfHeat(HOME_HEAT)), side));
  root.append(pn("Macro conditions by research engine", "click a heading for the engine, a row for the series", conditionsBlock()));
  const g3 = h("div", { class: "g2" });
  g3.append(pn("Correlation matrix", "weekly changes, 3 years", corrMatrix(["spx", "rut", "msci_em", "us10y", "dxy", "gold", "copper", "brent", "vix", "igoas", "usdinr", "nifty"], 156)));
  root.append(g3);
  root.append(h("p", { class: "note", style: "margin-top:14px" }, "Next: ", h("a", { href: "#engines" }, "Research engines"), " (12 domain pages) · ", h("a", { href: "#decision" }, "Decision Centre"), " (drivers, evidence and scenarios by asset class) · ", h("a", { href: "#compare" }, "Compare"), " (any two series, actual values by default)."));
}
