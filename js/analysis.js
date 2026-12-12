/* analysis.js - pure computation on the loaded data. No DOM here.
   Every number the pages show as "unusual", "divergence" or "percentile" comes from these functions
   and is explained next to the number on the page. */

async function loadAnnotations() {
  try {
    const r = await fetch("events.json", { cache: "no-store" }); if (!r.ok) return;
    const j = await r.json();
    ANN.regimes = (j.regimes || []).map(x => ({ from: dateToDay(x.from), to: dateToDay(x.to), label: x.label, color: x.color }));
    ANN.events = (j.events || []).map(x => ({ at: dateToDay(x.at), label: x.label }));
  } catch (e) { /* optional file */ }
}

/* ---- client-derived indicators: computed in the browser from series already in data.json ---- */
const CLIENT_DERIVED = [];   // {id,name,formula,inputs,units,freq,limits}
function addDerived(spec, t, v) {
  if (!t.length) return;
  const m = Object.assign({ num: null, source: "client", code: spec.id, provider: "Computed in browser", url: "", status: "derived", verified: false, helper: false, kind: "level", chg: "abs", dec: 2, start: "", related: [], stale_days: 40 }, spec);
  DB.data[m.id] = { t, v }; DB.status[m.id] = { ok: true, last: fmtDate(t[t.length - 1]), n: t.length, error: null };
  DB.meta.push(m); buildStats(m); CLIENT_DERIVED.push(m);
}
function registerClientDerived() {
  const has = (...ids) => ids.every(i => S[i]);
  // 1. Net US liquidity = Fed assets - TGA - ON RRP   ($tn, weekly, Wednesday grid of Fed assets)
  if (has("fedassets", "tga", "rrp")) {
    const t = [], v = [], a = S.fedassets;
    for (let i = 0; i < a.n; i++) {
      const tg = valueAt("tga", a.t[i]), rr = valueAt("rrp", a.t[i]); if (tg == null || rr == null) continue;
      t.push(a.t[i]); v.push((a.v[i] - tg - rr * 1000) / 1e6);
    }
    addDerived({ id: "us_netliq", name: "Net US liquidity (Fed assets - TGA - ON RRP)", group: "D. Fed, liquidity & financial conditions", freq: "weekly", units: "$tn", chg: "pct", dec: 2,
      definition: "WALCL (Fed total assets, $mn) minus WTREGEN (Treasury General Account, $mn) minus RRPONTSYD (ON RRP, $bn x 1000), expressed in $ trillion. Weekly, on the Fed balance-sheet Wednesday dates.",
      interpretation: "A common framework for how much central-bank money is available to the private system. It ignores bank reserves behaviour, collateral and offshore dollar markets, and it is not a forecast of asset prices. Treat it as one input.",
      note: "Computed in your browser from fedassets, tga, rrp." }, t, v);
    // 2. 13-week change
    const t2 = [], v2 = [], s = S.us_netliq;
    for (let i = 0; i < s.n; i++) { const j = bsearch(s.t, s.t[i] - 91); if (j < 0 || s.t[i] - s.t[j] > 98) continue; t2.push(s.t[i]); v2.push(s.v[i] - s.v[j]); }
    addDerived({ id: "us_liq_imp", name: "Net US liquidity: 13-week change", group: "D. Fed, liquidity & financial conditions", freq: "weekly", units: "$tn", chg: "abs", dec: 2,
      definition: "Net US liquidity today minus its value 13 weeks earlier.", interpretation: "Positive = the net liquidity pool grew over the quarter. Direction of change matters more than level in most liquidity frameworks.", note: "Computed in your browser." }, t2, v2);
  }
  // 3. Sahm rule: 3m avg unemployment minus the lowest 3m avg in the previous 12 months
  if (has("unrate")) {
    const u = S.unrate, a3 = [];
    for (let i = 2; i < u.n; i++) a3.push([u.t[i], (u.v[i] + u.v[i - 1] + u.v[i - 2]) / 3]);
    const t = [], v = [];
    for (let i = 11; i < a3.length; i++) { let mn = Infinity; for (let k = i - 11; k <= i; k++) mn = Math.min(mn, a3[k][1]); t.push(a3[i][0]); v.push(a3[i][1] - mn); }
    addDerived({ id: "sahm", name: "Sahm rule indicator", group: "A. US economy, inflation & labour", freq: "monthly", units: "pp", kind: "spread", chg: "abs", dec: 2,
      definition: "3-month average of the unemployment rate minus the minimum of the 3-month averages over the previous 12 months (current month included).",
      interpretation: "Historically a reading at or above 0.50 pp has coincided with the start of US recessions. It is an after-the-fact-style trigger with a small sample of recessions, not a forecast.", note: "Computed in your browser from unrate." }, t, v);
  }
  // 4. SOFR - effective fed funds
  if (has("sofr", "fedfunds")) {
    const s = S.sofr, t = [], v = [];
    for (let i = 0; i < s.n; i++) { const f = valueAt("fedfunds", s.t[i]); if (f == null || s.t[i] - S.fedfunds.lastT > 0 && false) continue; t.push(s.t[i]); v.push((s.v[i] - f) * 100); }
    addDerived({ id: "sofr_spread", name: "SOFR minus effective fed funds", group: "D. Fed, liquidity & financial conditions", freq: "daily", units: "bp", kind: "spread", chg: "abs", dec: 1,
      definition: "SOFR minus the effective federal funds rate, in basis points.", interpretation: "Persistent positive readings mean secured overnight funding is trading above unsecured funding, a sign of collateral / reserve scarcity at the margin. Month-end and tax dates cause one-day spikes.", note: "Computed in your browser." }, t, v);
  }
  // 5. Russell 2000 / S&P 500 ratio
  if (has("rut", "spx")) {
    const r = S.rut, t = [], v = [];
    for (let i = 0; i < r.n; i++) { const x = valueAt("spx", r.t[i]); if (x == null) continue; t.push(r.t[i]); v.push(r.v[i] / x * 100); }
    addDerived({ id: "rut_spx", name: "Russell 2000 / S&P 500 (x100)", group: "H. Equities, volatility & positioning", freq: "daily", units: "ratio", kind: "ratio", chg: "pct", dec: 2,
      definition: "Russell 2000 index divided by S&P 500 index, times 100.", interpretation: "A rising ratio means small caps are outperforming large caps. Small caps carry more floating-rate debt and domestic exposure, so the ratio is often read as a gauge of domestic financing conditions.", note: "Computed in your browser." }, t, v);
  }
  // 6. Real policy rate: fed funds - core PCE y/y
  if (has("fedfunds", "pce_core")) {
    const p = S.pce_core, t = [], v = [];
    for (let i = 0; i < p.n; i++) { const f = valueAt("fedfunds", p.t[i]); if (f == null) continue; t.push(p.t[i]); v.push(f - p.v[i]); }
    addDerived({ id: "real_policy", name: "Real policy rate (fed funds - core PCE y/y)", group: "D. Fed, liquidity & financial conditions", freq: "monthly", units: "pp", kind: "spread", chg: "abs", dec: 2,
      definition: "Effective fed funds rate minus core PCE inflation y/y, evaluated on each core PCE observation date.", interpretation: "A backward-looking real rate: the policy rate against realised inflation, not expected inflation. Core PCE is published about a month late, so the latest value is dated.", note: "Computed in your browser." }, t, v);
  }
}

/* ---- generic statistics ---- */
const mean = a => a.reduce((s, x) => s + x, 0) / (a.length || 1);
const stdev = a => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length || 1)); };
function pearsonArr(x, y) {
  const n = x.length; if (n < 8) return null; const mx = mean(x), my = mean(y); let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { const a = x[i] - mx, b = y[i] - my; sxy += a * b; sxx += a * a; syy += b * b; }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
}
/* how a series' change is measured: differences for yields/rates/spreads, % for levels/prices. */
const isDiff = m => m.kind === "yield" || m.kind === "spread" || m.kind === "rate";
function horizonChange(id, days, endDay) {
  const s = S[id], m = M[id]; if (!s) return null;
  const end = endDay == null ? s.lastT : endDay, i1 = bsearch(s.t, end), i0 = bsearch(s.t, end - days); if (i1 < 0 || i0 < 0 || i1 === i0) return null;
  const tol = Math.max(10, days * 0.5); if (end - s.t[i0] > days + tol) return null;
  const a = s.v[i0], b = s.v[i1];
  if (isDiff(m) || a <= 0 || b <= 0) return (m.units === "%" ? (b - a) * 100 : b - a);   // bp for % series, units otherwise
  return (b / a - 1) * 100;                                                                 // percent
}
function horizonUnit(m, days) { return isDiff(m) || (S[m.id] && S[m.id].v.some(v => v <= 0)) ? (m.units === "%" ? "bp" : m.units) : "%"; }
/* distribution of the same horizon change across the series' own history (sampled, overlapping) */
const _dist = {};
function changeDist(id, days) {
  const key = id + "|" + days; if (_dist[key]) return _dist[key];
  const s = S[id]; const out = []; if (!s) return (_dist[key] = out);
  const step = Math.max(1, Math.floor(s.n / 1500));
  for (let i = bsearch(s.t, s.first + days) + 1; i < s.n; i += step) { const c = horizonChange(id, days, s.t[i]); if (c != null && isFinite(c)) out.push(c); }
  return (_dist[key] = out);
}
function changeStats(id, days) {
  const cur = horizonChange(id, days); if (cur == null) return null;
  const d = changeDist(id, days); if (d.length < 40) return { cur, z: null, pctl: null, n: d.length };
  const sd = stdev(d), mu = mean(d); let c = 0; for (const x of d) if (x <= cur) c++;
  return { cur, z: sd ? (cur - mu) / sd : null, pctl: 100 * c / d.length, n: d.length };
}
function levelPctl(id, years) {
  const s = S[id]; if (!s) return null; const i0 = Math.max(0, bsearch(s.t, s.lastT - years * 365)); let c = 0, n = 0;
  for (let i = i0; i < s.n; i++) { n++; if (s.v[i] <= s.last) c++; } return n > 20 ? 100 * c / n : null;
}
function zLevel(id, years) {
  const s = S[id]; if (!s) return null; const i0 = Math.max(0, bsearch(s.t, s.lastT - years * 365)), w = s.v.slice(i0); if (w.length < 20) return null;
  const sd = stdev(w); return sd ? (s.last - mean(w)) / sd : null;
}
/* ---- weekly-sampled changes for correlation work ---- */
function weeklyChanges(id, nWeeks, endDay) {
  const s = S[id], m = M[id]; if (!s) return null; const out = [];
  let prev = null;
  for (let k = nWeeks; k >= 0; k--) {
    const d = endDay - k * 7, i = bsearch(s.t, d); const v = i >= 0 && d - s.t[i] <= 10 ? s.v[i] : null;
    if (v == null) { out.push(null); prev = null; continue; }
    out.push(prev == null ? null : (isDiff(m) || prev <= 0 || v <= 0 ? v - prev : v / prev - 1)); prev = v;
  }
  return out;
}
function corrWeekly(a, b, nWeeks, endDay) {
  const x = weeklyChanges(a, nWeeks, endDay), y = weeklyChanges(b, nWeeks, endDay); if (!x || !y) return null;
  const xs = [], ys = []; for (let i = 0; i < x.length; i++) if (x[i] != null && y[i] != null) { xs.push(x[i]); ys.push(y[i]); }
  return xs.length >= Math.min(26, nWeeks * 0.6) ? pearsonArr(xs, ys) : null;
}
const commonEnd = ids => Math.min(...ids.filter(i => S[i]).map(i => S[i].lastT));
/* ---- divergence between recent and long-run co-movement ---- */
const DIV_PAIRS = [
  ["spx", "us10y", "Stocks vs 10Y yield"], ["spx", "dxy", "Stocks vs dollar"], ["gold", "real10", "Gold vs real 10Y yield"], ["gold", "dxy", "Gold vs dollar"],
  ["copper", "spx", "Copper vs stocks"], ["brent", "be10", "Oil vs 10Y breakeven"], ["usdinr", "dxy", "USD/INR vs dollar index"], ["nifty", "spx", "Nifty vs S&P 500"],
  ["usdjpy", "us10y", "USD/JPY vs 10Y yield"], ["rut", "us2y", "Russell 2000 vs 2Y yield"], ["vix", "spx", "VIX vs S&P 500"], ["msci_em", "dxy", "EM equities vs dollar"],
];
function divergences() {
  const out = [];
  for (const [a, b, label] of DIV_PAIRS) {
    if (!S[a] || !S[b]) continue; const end = commonEnd([a, b]); if (end - Math.min(S[a].first, S[b].first) < 365 * 6) continue;
    if (Math.max(S[a].lastT, S[b].lastT) - end > 14) continue;
    const rec = corrWeekly(a, b, 26, end), full = corrWeekly(a, b, 520, end); if (rec == null || full == null) continue;
    out.push({ a, b, label, rec, full, d: rec - full, flip: Math.sign(rec) !== Math.sign(full) && Math.abs(rec) > 0.15 && Math.abs(full) > 0.15 });
  }
  return out.sort((p, q) => Math.abs(q.d) - Math.abs(p.d));
}
/* ---- unusual moves ---- */
const UNUSUAL_POOL = ["spx", "ndx", "rut", "msci_em", "nifty", "us2y", "us10y", "us30y", "real10", "be10", "s2s10s", "igoas", "vix", "move", "dxy", "usdjpy", "eurusd", "usdinr", "usdcnh", "gold", "silver", "copper", "brent", "natgas", "bcom", "us_netliq", "sofr_spread", "nfci", "rut_spx", "emfx"];
function unusualMoves(days = 28, thr = 2) {
  const out = [];
  for (const id of UNUSUAL_POOL) { if (!S[id] || !isOn(id)) continue; if (staleInfo(id) && staleInfo(id).cls === "warn") continue; const c = changeStats(id, days); if (c && c.z != null && Math.abs(c.z) >= thr) out.push(Object.assign({ id }, c)); }
  return out.sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
}
/* ---- simple OLS ---- */
function ols(x, y) { const mx = mean(x), my = mean(y); let sxy = 0, sxx = 0; for (let i = 0; i < x.length; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; } const b = sxx ? sxy / sxx : 0; return { a: my - b * mx, b }; }
/* aligned weekly levels of two or more series over the last N years (for scatter / trails) */
function weeklyLevels(ids, years, endDay) {
  const end = endDay == null ? commonEnd(ids) : endDay, t = [], cols = ids.map(() => []);
  for (let d = end - Math.round(years * 365); d <= end; d += 7) {
    const vals = ids.map(i => { const k = bsearch(S[i].t, d); return k >= 0 && d - S[i].t[k] <= 100 ? S[i].v[k] : null; });
    if (vals.some(x => x == null)) continue; t.push(d); vals.forEach((x, k) => cols[k].push(x));
  }
  return { t, cols };
}
