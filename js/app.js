
/* ------------------------------ helpers ------------------------------ */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === "class") e.className = v;
    else if (k === "html") e.innerHTML = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
}
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const dayToDate = d => new Date(d * 86400000);
const fmtDate = d => dayToDate(d).toISOString().slice(0, 10);
const dateToDay = s => Math.floor(Date.parse(s + "T00:00:00Z") / 86400000);
const MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
function fmtNum(v, dec = 2) {
  if (v == null || !isFinite(v)) return "–";
  return v.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });
}
function axisNum(v, dec) {
  const a = Math.abs(v);
  if (a >= 1e6) return (v / 1e6).toFixed(a >= 1e7 ? 0 : 1) + "M";
  if (a >= 1e4) return v.toLocaleString("en-US", { maximumFractionDigits: 0 });
  return v.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });
}
const UNIT_SFX = { "%": "%", "pp": " pp", "bp": " bp", "index": "", "ratio": "" };
function unitSfx(m) { return m.units in UNIT_SFX ? UNIT_SFX[m.units] : " " + m.units; }
function axSfx(m) { return m.units === "%" ? "%" : m.units === "pp" ? " pp" : ""; }
function fv(m, v) { return v == null || !isFinite(v) ? "–" : fmtNum(v, m.dec) + unitSfx(m); }
function unitFam(m) { return m.units === "%" || m.units === "pp" ? "pct" : m.units; }
function bsearch(t, x) { // index of last t <= x ; -1 if none
  let lo = 0, hi = t.length - 1, r = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (t[m] <= x) { r = m; lo = m + 1; } else hi = m - 1; }
  return r;
}
function niceTicks(lo, hi, n = 5) {
  const span = (hi - lo) || 1, step0 = span / n, mag = Math.pow(10, Math.floor(Math.log10(step0))), r = step0 / mag;
  const step = (r < 1.5 ? 1 : r < 3 ? 2 : r < 7 ? 5 : 10) * mag;
  const out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(+v.toPrecision(12));
  return { ticks: out, dec: Math.max(0, -Math.floor(Math.log10(step) + 1e-9)) };
}
function xTicks(x0, x1) {
  const span = x1 - x0, out = [];
  let stepM = span > 365 * 4 ? 12 * Math.ceil(span / 365 / 8) : span > 730 ? 6 : span > 300 ? 3 : span > 120 ? 1 : 0;
  if (stepM) {
    const d0 = dayToDate(x0); let y = d0.getUTCFullYear(), m = d0.getUTCMonth();
    if (stepM >= 12) { m = 0; } else { m = Math.floor(m / stepM) * stepM; }
    for (let i = 0; i < 400; i++) {
      const d = Math.floor(Date.UTC(y, m, 1) / 86400000);
      if (d > x1) break;
      if (d >= x0) out.push({ d, label: stepM >= 12 ? String(y) : MON[m] + " '" + String(y).slice(2) });
      m += stepM; while (m >= 12) { m -= 12; y++; }
    }
  } else {
    const step = span > 45 ? 14 : 7;
    for (let d = x0 + ((8 - (x0 + 3) % 7) % 7); d <= x1; d += step) { // align to Mondays
      const dt = dayToDate(d); out.push({ d, label: dt.getUTCDate() + " " + MON[dt.getUTCMonth()] });
    }
  }
  return out;
}

/* ------------------------------ state ------------------------------ */
let DB = null, M = {}, S = {};         // data file, meta by id, stats by id
const LS = { get(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
const GROUPS = [];
const WKEY = "macro_tracker_watchlist_v1";
function loadWatch() {
  try { const j = JSON.parse(LS.get(WKEY, "null")); if (j && Array.isArray(j.groups) && j.groups.length) { ST.watch = { groups: j.groups.map(g => ({ name: String(g.name || "Group"), ids: (g.ids || []).filter(x => M[x]) })) }; } } catch {}
}
function saveWatch() { LS.set(WKEY, JSON.stringify(ST.watch)); }
function isStar(id) { return ST.watch.groups.some(g => g.ids.includes(id)); }
function toggleStar(id) {
  if (isStar(id)) ST.watch.groups.forEach(g => g.ids = g.ids.filter(x => x !== id));
  else ST.watch.groups[0].ids.push(id);
  saveWatch();
}
function starBtn(id, after) {
  const b = h("button", { class: "star" + (isStar(id) ? " on" : ""), title: isStar(id) ? "Remove from watchlist" : "Add to watchlist", "aria-label": "Toggle watchlist",
    onclick: e => { e.stopPropagation(); toggleStar(id); after && after(); } }, isStar(id) ? "★" : "☆");
  return b;
}
const ST = {
  group: "All", q: "", sort: "group",
  cmp: { ids: [], mode: "actual", range: "3y", from: "", to: "", win: 60, spreadUnit: "pp", layout: "panels" },
  detail: null, drange: "5y", ma50: false, ma200: false,
  dbq: "", dbsort: "pdf_ref", dbdir: 1,
  watch: { groups: [{ name: "My Watchlist", ids: [] }] },
  tab: "home", engine: null, asset: "equities", annot: true, tier: "All", showNoFeed: false, off: new Set(), dbTier: "All", dbFeed: "All", dbOn: "All",
};
const colorOf = {};
function slotColor(id) {
  if (!(id in colorOf)) {
    const used = new Set(Object.values(colorOf).filter((_, i) => true));
    const active = new Set(ST.cmp.ids.filter(x => x !== id).map(x => colorOf[x]));
    for (let i = 1; i <= 8; i++) if (!active.has(i)) { colorOf[id] = i; break; }
  }
  return colorOf[id];
}
const sc = i => css("--s" + i);

/* ------------------------------ stats ------------------------------ */
function buildStats(m) {
  M[m.id] = m; if (!GROUPS.includes(m.group)) GROUPS.push(m.group);
  const d = DB.data[m.id]; if (!d || !d.t.length) return;
  const n = d.t.length, last = d.v[n - 1], lastT = d.t[n - 1];
  let i0 = bsearch(d.t, lastT - 1826); if (i0 < 0) i0 = 0;
  let cnt = 0; for (let i = i0; i < n; i++) if (d.v[i] <= last) cnt++;
  S[m.id] = { t: d.t, v: d.v, n, last, lastT, first: d.t[0], prev: n > 1 ? d.v[n - 2] : null, pct5: 100 * cnt / (n - i0) };
}
function computeStats() { for (const m of DB.meta) buildStats(m); }
function valueAt(id, day) { const s = S[id]; if (!s) return null; const i = bsearch(s.t, day); return i < 0 ? null : s.v[i]; }
const CHG_SPEC = { daily: [["1W", 7], ["1M", 30]], weekly: [["4W", 28], ["13W", 91]], monthly: [["3M", 91], ["12M", 365]], quarterly: [["1Y", 365], ["3Y", 1095]], annual: [["3Y", 1095], ["5Y", 1826]] };
function chgPairs(m) {
  const s = S[m.id], sp = CHG_SPEC[m.freq] || CHG_SPEC.daily;
  return [["vs prev", chgFmt(m, s.last, s.prev)], ...sp.map(([l, d]) => [l, chgFmt(m, s.last, valueAt(m.id, s.lastT - d))])];
}
function chgFmt(m, a, b) {
  if (a == null || b == null || !isFinite(a) || !isFinite(b)) return "–";
  let x, u;
  if (m.chg === "bp") { x = (a - b) * 100; u = " bp"; }
  else if (m.chg === "pct") { if (b === 0) return "–"; x = (a / b - 1) * 100; u = "%"; }
  else { x = a - b; u = ""; }
  return (x > 0 ? "▲ +" : x < 0 ? "▼ " : "") + (Math.abs(x) < 10 ? x.toFixed(2) : x.toFixed(1)).replace(/^-/, "−") + u;
}
const TIER_NAMES = ["Daily", "Weekly", "Monthly / quarterly"];
function tierOf(m) { return m.freq === "daily" ? "Daily" : m.freq === "weekly" ? "Weekly" : "Monthly / quarterly"; }
const OFFKEY = "macro_tracker_excluded_v1";
function loadOff() { try { const j = JSON.parse(LS.get(OFFKEY, "[]")); ST.off = new Set((j || []).filter(x => M[x])); } catch { ST.off = new Set(); } }
function saveOff() { LS.set(OFFKEY, JSON.stringify([...ST.off])); }
const isOn = id => !ST.off.has(id);
const vis = m => !m.helper && isOn(m.id);
function setOn(ids, on) { ids.forEach(id => on ? ST.off.delete(id) : ST.off.add(id)); saveOff(); }
function feedLabel(m) { return m.status === "manual" ? "Manual" : m.status === "proxy" ? "Auto (proxy)" : "Auto"; }
function staleInfo(id) {
  const m = M[id], s = S[id], st = DB.status[id] || {};
  if (!s) return st.ok === false ? { cls: "warn", txt: "update failed" } : { cls: "", txt: m.source === "manual" ? "no data (manual)" : "no data" };
  if (st.ok === false) return { cls: "warn", txt: "update failed" };
  const ref = DB.demo ? dateToDay(DB.generated.slice(0, 10)) : Math.floor(Date.now() / 86400000);
  const age = ref - s.lastT, lim = m.stale_days || ({ daily: 7, weekly: 21, monthly: 75, quarterly: 150, annual: 460 }[m.freq] || 7);
  return age > lim ? { cls: "warn", txt: "stale " + age + "d" } : null;
}
function schedule(m) {
  if (m.source === "derived") return "Recomputed on every update";
  if (m.source === "manual") return "You add rows in manual_data.csv (" + m.freq + ")";
  if (m.source === "cftc") return "Weekly: as-of Tuesday, published Friday";
  if (m.source === "yahoo") return "Daily, after market close";
  return ({ daily: "Daily, published next business day", weekly: "Weekly, published after the as-of date", monthly: "Monthly, per provider release calendar", quarterly: "Quarterly, per provider release calendar", annual: "Annual" })[m.freq] || m.freq;
}
function chartLink(id) { return location.href.split("#")[0] + "#s/" + id; }

/* ------------------------------ line chart (TradingView Lightweight Charts, Apache-2.0) ------------------------------ */
const LW = window.LightweightCharts;
const CHARTS = [];
let FIRST_LC = null;
function destroyCharts() { while (CHARTS.length) { try { CHARTS.pop().destroy(); } catch (e) { /* ignore */ } } FIRST_LC = null; }
const ANN = { regimes: [], events: [] };   // loaded from events.json (editable)
function decFor(lo, hi) { const sp = Math.abs(hi - lo) || Math.abs(hi) || 1; return sp < 0.05 ? 4 : sp < 0.5 ? 3 : sp < 30 ? 2 : sp < 500 ? 1 : 0; }
class AnnPrim {
  constructor(lc) { this.lc = lc; }
  attached(p) { this.chart = p.chart; this.requestUpdate = p.requestUpdate; }
  detached() {}
  updateAllViews() {}
  paneViews() {
    const self = this;
    return [{ zOrder: () => "bottom", renderer: () => ({ draw(target) {
      const lc = self.lc; if (!lc.annot || !lc.snapT.length || !self.chart) return;
      target.useBitmapCoordinateSpace(sc => {
        const ctx = sc.context, hr = sc.horizontalPixelRatio, vr = sc.verticalPixelRatio, H = sc.bitmapSize.height, ts = self.chart.timeScale();
        const vrng = ts.getVisibleRange(); if (!vrng) return;
        const X = sec => { const x = ts.timeToCoordinate(lc.snap(sec)); return x == null ? null : x * hr; };
        for (const r of ANN.regimes) {
          const a = Math.max(r.from * 86400, vrng.from), b = Math.min(r.to * 86400, vrng.to); if (a >= b) continue;
          const x1 = X(a), x2 = X(b); if (x1 == null || x2 == null) continue;
          ctx.fillStyle = r.color || "rgba(140,150,170,0.13)"; ctx.fillRect(x1, 0, Math.max(1, x2 - x1), H);
          if (x2 - x1 > 60 * hr) { ctx.fillStyle = "rgba(160,170,190,0.55)"; ctx.font = (10 * vr) + "px sans-serif"; ctx.fillText(r.label, x1 + 4 * hr, H - 8 * vr); }
        }
        for (const e of ANN.events) {
          const s = e.at * 86400; if (s < vrng.from || s > vrng.to) continue; const x = X(s); if (x == null) continue;
          ctx.strokeStyle = "rgba(255,200,90,0.55)"; ctx.setLineDash([4 * hr, 4 * hr]); ctx.lineWidth = hr; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); ctx.setLineDash([]);
          ctx.fillStyle = "rgba(255,200,90,0.85)"; ctx.font = (10 * vr) + "px sans-serif"; ctx.save(); ctx.translate(x - 4 * hr, 6 * vr); ctx.rotate(-Math.PI / 2); ctx.textAlign = "right"; ctx.fillText(e.label, -2 * vr, 0); ctx.restore();
        }
      });
    } }) }];
  }
}
class LineChart {
  constructor(host, o = {}) {
    this.host = host; this.o = Object.assign({ height: 340, onHover: null, logo: false }, o);
    host.style.height = this.o.height + "px"; host.style.position = "relative";
    this.tip = h("div", { class: "tip hide" });
    this.chart = LW.createChart(host, {
      autoSize: true,
      layout: { background: { type: "solid", color: "transparent" }, textColor: css("--muted"), fontFamily: css("--font") || "system-ui, sans-serif", fontSize: 11, attributionLogo: !!this.o.logo },
      grid: { vertLines: { color: css("--grid") }, horzLines: { color: css("--grid") } },
      rightPriceScale: { borderVisible: false, scaleMargins: { top: 0.08, bottom: 0.06 } },
      leftPriceScale: { visible: false, borderVisible: false, scaleMargins: { top: 0.08, bottom: 0.06 } },
      timeScale: { borderVisible: false, rightOffset: 2 },
      crosshair: { mode: LW.CrosshairMode.Normal, vertLine: { color: css("--muted"), width: 1, style: LW.LineStyle.Dashed, labelBackgroundColor: css("--surface2") }, horzLine: { color: css("--muted"), width: 1, style: LW.LineStyle.Dashed, labelBackgroundColor: css("--surface2") } },
      localization: { timeFormatter: t => fmtDate(Math.round(t / 86400)) },
    });
    host.append(this.tip);
    this._touched = false; ["wheel", "pointerdown"].forEach(ev => host.addEventListener(ev, () => { this._touched = true; }, { passive: true }));
    this._ro = new ResizeObserver(() => { if (!this._touched && this.host.clientWidth > 0) this._applyRange(); }); this._ro.observe(host);
    this.ls = []; this.series = []; this.cfg = {}; this.snapT = []; this.annot = ST.annot; this._silent = false;
    this.chart.subscribeCrosshairMove(p => {
      if (this._silent) return;
      if (!p.time || !p.point) { this._hide(); this.o.onHover && this.o.onHover(null); return; }
      const day = Math.round(p.time / 86400); this._show(day, p.point.x, p.point.y); this.o.onHover && this.o.onHover(day);
    });
    CHARTS.push(this); if (!FIRST_LC) FIRST_LC = this;
  }
  snap(sec) { const a = this.snapT; let lo = 0, hi = a.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < sec) lo = m + 1; else hi = m; } if (lo > 0 && Math.abs(a[lo - 1] - sec) < Math.abs(a[lo] - sec)) lo--; return a[lo]; }
  set(series, cfg = {}) {
    this.series = series; this.cfg = cfg;
    for (const o of this.ls) { try { this.chart.removeSeries(o); } catch (e) { /* ignore */ } } this.ls = [];
    this.chart.applyOptions({ leftPriceScale: { visible: series.some(s => s.axis === "left") } });
    series.forEach((s, k) => {
      const sfx = s.axisSfx != null ? s.axisSfx : (cfg.axisSfx || "");
      let lo = Infinity, hi = -Infinity; for (const v of s.v) if (v != null && isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; }
      const dec = isFinite(lo) ? decFor(lo, hi) : 2;
      const api = this.chart.addSeries(LW.LineSeries, { color: s.color, lineWidth: s.width || 2, priceScaleId: s.axis === "left" ? "left" : "right", lastValueVisible: false, priceLineVisible: false, crosshairMarkerRadius: 4,
        lineStyle: s.dash ? LW.LineStyle.Dashed : LW.LineStyle.Solid, priceFormat: { type: "custom", formatter: v => axisNum(v, dec) + sfx, minMove: Math.pow(10, -dec) } });
      const data = []; let prev = -1;
      for (let i = 0; i < s.t.length; i++) { const v = s.v[i]; if (v == null || !isFinite(v)) continue; const t = s.t[i] * 86400; if (t <= prev) continue; prev = t; data.push({ time: t, value: v }); }
      api.setData(data); this.ls.push(api);
      if (k === 0) {
        this.snapT = data.map(d => d.time);
        if (cfg.yFix) api.applyOptions({ autoscaleInfoProvider: () => ({ priceRange: { minValue: cfg.yFix[0], maxValue: cfg.yFix[1] } }) });
        for (const r of cfg.refs || []) api.createPriceLine({ price: r.y, color: css("--muted"), lineWidth: 1, lineStyle: LW.LineStyle.Dashed, axisLabelVisible: false });
        if (!this.prim) { this.prim = new AnnPrim(this); api.attachPrimitive(this.prim); }
      }
    });
    this._touched = false; this._applyRange();
    return this;
  }
  _applyRange() {
    const cfg = this.cfg, ts = this.chart.timeScale();
    try { if (cfg.x0 != null) ts.setVisibleRange({ from: cfg.x0 * 86400, to: Math.max(cfg.x1, cfg.x0 + 1) * 86400 }); else ts.fitContent(); } catch (e) { try { ts.fitContent(); } catch (e2) { /* ignore */ } }
  }
  refresh() { this.annot = ST.annot; try { this.prim && this.prim.requestUpdate && this.prim.requestUpdate(); } catch (e) { /* ignore */ } }
  _hide() { this.tip.classList.add("hide"); }
  _show(day, x, y) {
    const tip = this.tip; tip.classList.remove("hide"); tip.replaceChildren(h("div", { class: "d" }, fmtDate(day)));
    for (const s of this.series) {
      if (s.noTip) continue; const i = bsearch(s.t, day); if (i < 0 || s.v[i] == null) continue;
      tip.append(h("div", { class: "r" }, h("span", { class: "sw", style: "background:" + s.color }), h("span", {}, s.name), h("b", { class: "num", style: "margin-left:auto;padding-left:12px" }, (s.fmt || (v => fmtNum(v, 2)))(s.v[i], i))));
    }
    const W = this.host.clientWidth, tw = tip.offsetWidth, th = tip.offsetHeight; let left = x + 14; if (left + tw > W - 4) left = x - tw - 14;
    tip.style.left = Math.max(left, 4) + "px"; tip.style.top = Math.min(Math.max((y == null ? 10 : y) - th / 2, 4), this.o.height - th - 4) + "px";
  }
  setHover(day) {   // used for linked stacked panels
    if (day == null) { this._silent = true; try { this.chart.clearCrosshairPosition(); } catch (e) { /* ignore */ } this._silent = false; this._hide(); return; }
    const s = this.series[0]; if (!s || !this.ls[0]) return; const i = bsearch(s.t, day); if (i < 0 || s.v[i] == null) return;
    this._silent = true; try { this.chart.setCrosshairPosition(s.v[i], day * 86400, this.ls[0]); } catch (e) { /* ignore */ } this._silent = false;
    const x = this.chart.timeScale().timeToCoordinate(this.snap(day * 86400)), y = this.ls[0].priceToCoordinate(s.v[i]);
    if (x != null) this._show(day, x, y);
  }
  destroy() { try { this._ro.disconnect(); this.chart.remove(); } catch (e) { /* ignore */ } }
}
function dl(blob, name) { const a = h("a", { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); }
function exportPNG(lc, title, sub) {
  if (!lc) return; const shot = lc.chart.takeScreenshot(), r = shot.width / Math.max(1, lc.host.clientWidth), pad = 18 * r, hh = 74 * r, fh = 30 * r;
  const c = document.createElement("canvas"); c.width = shot.width + pad * 2; c.height = shot.height + hh + fh; const g = c.getContext("2d");
  g.fillStyle = css("--bg"); g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = css("--text"); g.font = "700 " + 20 * r + "px sans-serif"; g.fillText(title, pad, 30 * r);
  g.fillStyle = css("--muted"); g.font = 12 * r + "px sans-serif"; g.fillText(sub || "", pad, 50 * r);
  let x = pad; g.font = 12 * r + "px sans-serif";
  for (const s of lc.series) { g.fillStyle = s.color; g.fillRect(x, 60 * r, 10 * r, 10 * r); g.fillStyle = css("--text"); g.fillText(s.name, x + 15 * r, 69 * r); x += g.measureText(s.name).width + 36 * r; if (x > c.width - 150 * r) break; }
  g.drawImage(shot, pad, hh);
  g.fillStyle = css("--muted"); g.font = 11 * r + "px sans-serif"; g.fillText("Data: " + (lc.srcText || "see series pages") + "  |  Macro Terminal  |  Charts: TradingView Lightweight Charts", pad, c.height - 10 * r);
  c.toBlob(b => dl(b, (title || "chart").replace(/[^\w.-]+/g, "_") + ".png"));
}
function exportSeriesCSV(ids, name) {
  const cols = ids.filter(i => S[i]); const days = new Set(); const maps = cols.map(i => { const m = new Map(); S[i].t.forEach((t, k) => { m.set(t, S[i].v[k]); days.add(t); }); return m; });
  const rows = [["date", ...cols.map(i => M[i].name + " (" + M[i].units + ")")].map(v => '"' + String(v).replace(/"/g, '""') + '"').join(",")];
  [...days].sort((a, b) => a - b).forEach(d => rows.push([fmtDate(d), ...maps.map(m => m.has(d) ? m.get(d) : "")].join(",")));
  dl(new Blob([rows.join("\n")], { type: "text/csv" }), (name || "macro_series") + ".csv");
}
function chartTools(ids, title, lc) {
  const sub = ids.map(i => M[i] ? M[i].name : i).join(" · "), src = ids.filter(i => M[i]).map(i => M[i].provider).filter((v, i, a) => a.indexOf(v) === i).join(" · ");
  return h("div", { class: "rng tools" },
    h("button", { class: "mini", onclick: () => { const c = lc || CHARTS.find(x => x.host.isConnected && $("#app").contains(x.host)); if (c) { c.srcText = src; exportPNG(c, title || sub, sub); } } }, "Export PNG"),
    h("button", { class: "mini", onclick: () => exportSeriesCSV(ids, (title || "macro_series").replace(/[^\w.-]+/g, "_")) }, "Export data CSV"),
    h("label", { class: "note", style: "margin:0 0 0 8px" }, h("input", { type: "checkbox", checked: ST.annot, onchange: e => { ST.annot = e.target.checked; LS.set("annot", ST.annot ? "1" : "0"); CHARTS.forEach(c => c.refresh()); } }), " Regimes & events"));
}

/* ------------------------------ scatter ------------------------------ */
class Scatter {
  constructor(host, o = {}) {
    this.host = host; this.H = o.height || 420;
    this.cv = h("canvas"); this.tip = h("div", { class: "tip hide" }); host.append(this.cv, this.tip);
    new ResizeObserver(() => this.draw()).observe(host);
    this.cv.addEventListener("pointermove", e => this._move(e));
    this.cv.addEventListener("pointerleave", () => { this.hi = null; this.tip.classList.add("hide"); this.draw(); });
  }
  set(d) { this.d = d; this.hi = null; this.draw(); }
  _move(e) {
    if (!this.map) return; const r = this.cv.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    let best = -1, bd = 400; for (let i = 0; i < this.d.x.length; i++) { const q = this.map(i), dd = (q[0] - px) ** 2 + (q[1] - py) ** 2; if (dd < bd) { bd = dd; best = i; } }
    this.hi = best < 0 ? null : best; this.draw();
    if (best >= 0) {
      const d = this.d; this.tip.classList.remove("hide");
      this.tip.replaceChildren(h("div", { class: "d" }, fmtDate(d.t[best])), h("div", {}, d.xn + ": ", h("b", { class: "num" }, fmtNum(d.x[best], 2))), h("div", {}, d.yn + ": ", h("b", { class: "num" }, fmtNum(d.y[best], 2))));
      const q = this.map(best), tw = this.tip.offsetWidth; this.tip.style.left = Math.min(q[0] + 12, this.host.clientWidth - tw - 4) + "px"; this.tip.style.top = Math.max(q[1] - 20, 4) + "px";
    } else this.tip.classList.add("hide");
  }
  draw() {
    const d = this.d, W = this.host.clientWidth; if (!d || !W) return;
    const H = this.H, dpr = devicePixelRatio || 1, cv = this.cv; cv.width = W * dpr; cv.height = H * dpr; cv.style.height = H + "px";
    const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.font = "11.5px -apple-system,Segoe UI,Roboto,sans-serif";
    const text = css("--muted"), gridc = css("--grid"), surf = css("--surface"), acc = css("--s1");
    const [xa, xb] = [Math.min(...d.x), Math.max(...d.x)], [ya, yb] = [Math.min(...d.y), Math.max(...d.y)];
    const px = (xb - xa) * .05 || 1, py = (yb - ya) * .05 || 1;
    const nx = niceTicks(xa - px, xb + px, 6), ny = niceTicks(ya - py, yb + py, 5);
    let lw = 0; for (const t of ny.ticks) lw = Math.max(lw, g.measureText(axisNum(t, ny.dec)).width);
    const p = { l: lw + 14, r: W - 14, t: 10, b: H - 38 };
    const X = v => p.l + (v - (xa - px)) / ((xb + px) - (xa - px)) * (p.r - p.l), Y = v => p.b - (v - (ya - py)) / ((yb + py) - (ya - py)) * (p.b - p.t);
    g.strokeStyle = gridc; g.fillStyle = text; g.lineWidth = 1;
    g.textAlign = "right"; g.textBaseline = "middle";
    for (const t of ny.ticks) { const y = Math.round(Y(t)) + .5; g.beginPath(); g.moveTo(p.l, y); g.lineTo(p.r, y); g.stroke(); g.fillText(axisNum(t, ny.dec), p.l - 8, y); }
    g.textAlign = "center"; g.textBaseline = "top";
    for (const t of nx.ticks) { const x = Math.round(X(t)) + .5; g.beginPath(); g.moveTo(x, p.t); g.lineTo(x, p.b); g.stroke(); g.fillText(axisNum(t, nx.dec), x, p.b + 6); }
    g.fillText(d.xn, (p.l + p.r) / 2, p.b + 21);
    g.save(); g.translate(10, (p.t + p.b) / 2); g.rotate(-Math.PI / 2); g.fillText("", 0, 0); g.restore();
    this.map = i => [X(d.x[i]), Y(d.y[i])];
    const n = d.x.length;
    for (let i = 0; i < n; i++) { // older = lighter, newer = fuller
      g.globalAlpha = .18 + .62 * (i / (n - 1 || 1)); g.fillStyle = acc; g.beginPath(); g.arc(X(d.x[i]), Y(d.y[i]), 3, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
    if (d.fit) { g.strokeStyle = css("--s2"); g.lineWidth = 2; g.beginPath(); g.moveTo(X(xa), Y(d.fit.a + d.fit.b * xa)); g.lineTo(X(xb), Y(d.fit.a + d.fit.b * xb)); g.stroke(); }
    const q = this.map(n - 1); g.fillStyle = css("--text"); g.strokeStyle = surf; g.lineWidth = 2; g.beginPath(); g.arc(q[0], q[1], 6, 0, 7); g.fill(); g.stroke();
    g.fillStyle = css("--text"); g.textAlign = "left"; g.textBaseline = "bottom"; g.fillText("latest", Math.min(q[0] + 9, p.r - 36), q[1] - 6);
    if (this.hi != null) { const r = this.map(this.hi); g.strokeStyle = css("--text"); g.lineWidth = 2; g.beginPath(); g.arc(r[0], r[1], 6, 0, 7); g.stroke(); }
  }
}

/* ------------------------------ overview ------------------------------ */
function sparkSVG(id, w = 96, hgt = 34) {
  const s = S[id]; if (!s) return h("span");
  const a = Math.max(0, bsearch(s.t, s.lastT - 365)), pts = [];
  const step = Math.max(1, Math.floor((s.n - a) / 120));
  for (let i = a; i < s.n; i += step) pts.push([s.t[i], s.v[i]]);
  pts.push([s.t[s.n - 1], s.v[s.n - 1]]);
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const X = x => 2 + (x - x0) / ((x1 - x0) || 1) * (w - 4), Y = y => hgt - 3 - (y - y0) / ((y1 - y0) || 1) * (hgt - 6);
  const d = pts.map((p, i) => (i ? "L" : "M") + X(p[0]).toFixed(1) + " " + Y(p[1]).toFixed(1)).join("");
  const last = pts[pts.length - 1];
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", w); svg.setAttribute("height", hgt); svg.setAttribute("viewBox", `0 0 ${w} ${hgt}`);
  svg.innerHTML = `<path d="${d}" fill="none" stroke="var(--s1)" stroke-width="1.6" stroke-linejoin="round"/><circle cx="${X(last[0]).toFixed(1)}" cy="${Y(last[1]).toFixed(1)}" r="3" fill="var(--s1)" stroke="var(--surface)" stroke-width="1.5"/>`;
  return svg;
}
function card(m) {
  const s = S[m.id], st = staleInfo(m.id);
  if (!s) return h("div", { class: "card", tabindex: 0, style: "opacity:.85", onclick: () => openDetail(m.id), onkeydown: e => e.key === "Enter" && openDetail(m.id) },
    h("div", { class: "nm" }, h("span", { class: "l" }, starBtn(m.id, render), h("span", {}, m.name)), h("span", { class: "tag" }, m.freq)),
    h("div", { class: "note", style: "margin:4px 0" }, m.source === "manual" ? "No free automated feed. Add values in manual_data.csv." : "No data yet. Run update.py."),
    h("div", { class: "note", style: "margin:0" }, (m.num ? "#" + m.num + " · " : "") + m.provider));
  const c = h("div", { class: "card", tabindex: 0, onclick: () => openDetail(m.id), onkeydown: e => e.key === "Enter" && openDetail(m.id) },
    h("div", { class: "nm" }, h("span", { class: "l" }, starBtn(m.id, render), h("span", {}, m.name)), st ? h("span", { class: "tag warn" }, "⚠ " + st.txt) : h("span", { class: "tag" }, m.freq)),
    h("div", { class: "row" },
      h("div", {}, h("span", { class: "val num" }, fmtNum(s.last, m.dec)), h("span", { class: "u" }, m.units), h("div", { class: "note num", style: "margin:0" }, fmtDate(s.lastT))),
      sparkSVG(m.id)),
    h("div", { class: "chgs num" }, chgPairs(m).map(([l, t]) => h("div", {}, h("span", {}, l), t))),
    h("div", { class: "pct" }, h("div", { class: "lab" }, h("span", {}, "5Y percentile"), h("span", { class: "num" }, Math.round(s.pct5))),
      h("div", { class: "pbar" }, h("i", { style: `left:${s.pct5}%` }))));
  return c;
}
function renderOverview(root) {
  const inc = DB.meta.filter(vis), withData = inc.filter(m => S[m.id]), noFeed = inc.length - withData.length;
  const bar = h("div", { class: "bar", style: "margin-bottom:8px" });
  bar.append(h("span", { class: "note", style: "margin:0 4px 0 0" }, "Frequency:"));
  for (const t of ["All", ...TIER_NAMES]) {
    const n = t === "All" ? withData.length : withData.filter(m => tierOf(m) === t).length;
    bar.append(h("button", { class: "chip" + (ST.tier === t ? " on" : ""), onclick: () => { ST.tier = t; render(); } }, t + " (" + n + ")"));
  }
  bar.append(h("div", { class: "sp" }));
  const q = h("input", { class: "field", placeholder: "Search series…", value: ST.q, style: "width:190px" });
  q.addEventListener("input", () => { ST.q = q.value; const pos = q.selectionStart; render(); const n = $("input.field", root); if (n) { n.focus(); n.setSelectionRange(pos, pos); } });
  const sel = h("select", { class: "field", onchange: e => { ST.sort = e.target.value; render(); } },
    ...[["group", "Sort: category"], ["unusual", "Sort: most unusual (5Y pctl)"], ["move", "Sort: biggest last move"], ["name", "Sort: name"]].map(([v, l]) => h("option", { value: v, selected: ST.sort === v }, l)));
  bar.append(q, sel); root.append(bar);
  const bar2 = h("div", { class: "bar" });
  for (const g of ["All", ...GROUPS]) bar2.append(h("button", { class: "chip" + (ST.group === g ? " on" : ""), onclick: () => { ST.group = g; render(); } }, g));
  root.append(bar2);
  root.append(h("p", { class: "note", style: "margin:0 0 6px" }, `${withData.length} tracked series with data` + (ST.off.size ? ` · ${DB.meta.filter(m => !m.helper && !isOn(m.id)).length} excluded` : "") + (noFeed ? ` · ${noFeed} tracked series have no data yet (manual or not downloaded)` : "") + ". Include or exclude series in the Database tab. "),
    noFeed ? h("button", { class: "chip" + (ST.showNoFeed ? " on" : ""), style: "margin-bottom:10px", onclick: () => { ST.showNoFeed = !ST.showNoFeed; render(); } }, ST.showNoFeed ? "Hide series without data" : "Show series without data (" + noFeed + ")") : null);
  let list = inc.filter(m => (S[m.id] || ST.showNoFeed) && (ST.group === "All" || m.group === ST.group) && (ST.tier === "All" || tierOf(m) === ST.tier) && (m.name + " " + m.code + " " + m.id).toLowerCase().includes(ST.q.toLowerCase()));
  const val = {
    unusual: m => S[m.id] ? -Math.abs(S[m.id].pct5 - 50) : 0,
    move: m => { const s = S[m.id]; if (!s || s.prev == null || !s.prev) return 0; return -Math.abs(m.chg === "pct" ? s.last / s.prev - 1 : (s.last - s.prev)) * (m.chg === "bp" ? 100 : 1); },
    name: m => m.name,
  }[ST.sort];
  if (val) list = [...list].sort((a, b) => { const x = val(a), y = val(b); return typeof x === "string" ? x.localeCompare(y) : x - y; });
  if (ST.sort === "group" || !val) {
    for (const g of GROUPS) {
      const items = list.filter(m => m.group === g); if (!items.length) continue;
      root.append(h("div", { class: "gh" }, g), h("div", { class: "grid" }, items.map(card)));
    }
  } else root.append(h("div", { class: "grid" }, list.map(card)));
  if (!list.length) root.append(h("p", { class: "note" }, "No series match."));
}

/* ------------------------------ detail ------------------------------ */
const RANGES = [["1m", "1M", 31], ["3m", "3M", 92], ["6m", "6M", 183], ["ytd", "YTD", -1], ["1y", "1Y", 365], ["3y", "3Y", 1095], ["5y", "5Y", 1826], ["10y", "10Y", 3652], ["max", "Max", 0]];
function rangeStart(key, end, first) {
  if (key === "max") return first;
  if (key === "ytd") return Math.floor(Date.UTC(dayToDate(end).getUTCFullYear(), 0, 1) / 86400000);
  const r = RANGES.find(x => x[0] === key); return Math.max(first, end - r[2]);
}
function rangeButtons(cur, on) {
  return h("div", { class: "rng" }, RANGES.map(([k, l]) => h("button", { class: k === cur ? "on" : "", onclick: () => on(k) }, l)));
}
function movingAvg(t, v, n) {
  const o = new Array(v.length).fill(null); let sum = 0;
  for (let i = 0; i < v.length; i++) { sum += v[i]; if (i >= n) sum -= v[i - n]; if (i >= n - 1) o[i] = sum / n; }
  return { t, v: o };
}
let DETAIL_LC = null;
function openDetail(id) { ST.detail = id; setHash(); renderDetail(); }
function closeDetail() { ST.detail = null; setHash(); $("#detail").classList.add("hide"); document.body.style.overflow = ""; }
function renderDetail() {
  const id = ST.detail, det = $("#detail"), sheet = $("#sheet");
  if (!id || !M[id]) { det.classList.add("hide"); return; }
  const m = M[id], s = S[id], st = DB.status[id] || {}, stale = staleInfo(id);
  det.classList.remove("hide"); document.body.style.overflow = "hidden"; sheet.replaceChildren();
  sheet.append(h("div", { style: "display:flex;gap:10px;align-items:center;margin-bottom:12px;flex-wrap:wrap" },
    h("h2", { style: "margin:0;font-size:20px" }, m.name),
    starBtn(id, () => { renderDetail(); render(); }), h("span", { class: "tag" }, m.group), h("button", { class: "mini", title: "Include or exclude this series from Overview and Compare lists", onclick: () => { setOn([id], !isOn(id)); renderDetail(); render(); } }, isOn(id) ? "✓ Tracked" : "Excluded"), stale ? h("span", { class: "tag warn" }, "⚠ " + stale.txt) : null,
    h("div", { class: "sp" }),
    h("button", { class: "btn pri", onclick: () => { ST.cmp.ids = [id]; ST.cmp.mode = "actual"; ST.detail = null; $("#detail").classList.add("hide"); document.body.style.overflow = ""; ST.tab = "compare"; setHash(); render(); } }, "Compare with…"),
    h("button", { class: "btn", onclick: e => { navigator.clipboard && navigator.clipboard.writeText(chartLink(id)); e.target.textContent = "Link copied"; setTimeout(() => e.target.textContent = "Copy chart link", 1400); } }, "Copy chart link"),
    h("button", { class: "btn", onclick: closeDetail }, "Close ✕")));
  if (!s) {
    sheet.append(h("div", { class: "panel" }, h("h3", {}, "No data yet"),
      h("p", { style: "margin-top:0" }, m.source === "manual" ? "This series has no free automated feed. Add values to manual_data.csv (columns: series_id,date,value) using the series ID below, then run python update.py." : "Run python update.py to download this series. If it keeps failing, the error shows in the Database tab."),
      m.note ? h("p", { class: "note" }, m.note) : null,
      h("div", { class: "kv" }, h("div", {}, "Number"), h("div", {}, m.num ? "#" + m.num : "–"), h("div", {}, "Series ID"), h("div", {}, h("code", {}, m.code)), h("div", {}, "manual_data.csv id"), h("div", {}, h("code", {}, m.code)), h("div", {}, "Provider"), h("div", {}, m.provider),
        h("div", {}, "Source"), h("div", {}, m.url ? h("a", { href: m.url, target: "_blank", rel: "noopener" }, "Open at source ↗") : "–"), h("div", {}, "Frequency"), h("div", {}, m.freq), h("div", {}, "Units"), h("div", {}, m.units),
        h("div", {}, "Definition"), h("div", {}, m.definition))));
    return;
  }
  const host = h("div", { class: "host" }), end = s.lastT, x0 = rangeStart(ST.drange, end, s.first);
  const left = h("div", { class: "panel" },
    h("div", { style: "display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:6px" },
      rangeButtons(ST.drange, k => { ST.drange = k; setHash(); renderDetail(); }),
      h("div", { class: "rng" },
        h("label", { class: "note", style: "margin:0" }, h("input", { type: "checkbox", checked: ST.ma50, onchange: e => { ST.ma50 = e.target.checked; renderDetail(); } }), " 50-obs MA  "),
        h("label", { class: "note", style: "margin:0" }, h("input", { type: "checkbox", checked: ST.ma200, onchange: e => { ST.ma200 = e.target.checked; renderDetail(); } }), " 200-obs MA"))),
    host);
  const right = h("div", {});
  const i0 = Math.max(0, bsearch(s.t, x0)), win = s.v.slice(i0), hi = Math.max(...win), lo = Math.min(...win);
  const mean = win.reduce((a, b) => a + b, 0) / win.length, sd = Math.sqrt(win.reduce((a, b) => a + (b - mean) ** 2, 0) / win.length);
  right.append(
    h("div", { class: "panel" }, h("div", { class: "val num", style: "font-size:30px;font-weight:650" }, fmtNum(s.last, m.dec), h("span", { class: "u" }, m.units)),
      h("div", { class: "note num" }, "as of " + fmtDate(s.lastT)),
      h("div", { class: "chgs num", style: "margin-top:10px" },
        chgPairs(m).map(([l, t]) => h("div", {}, h("span", {}, l), t))),
      h("div", { class: "kv num", style: "margin-top:12px" },
        h("div", {}, "Range high"), h("div", {}, fv(m, hi)), h("div", {}, "Range low"), h("div", {}, fv(m, lo)),
        h("div", {}, "Range mean"), h("div", {}, fv(m, mean)), h("div", {}, "5Y percentile"), h("div", {}, Math.round(s.pct5)))),
    h("div", { class: "panel" }, h("h3", {}, "About this series"),
      h("div", { class: "kv" },
        h("div", {}, "Series ID"), h("div", {}, h("code", {}, m.code), m.num ? "  (#" + m.num + " in 150-series universe)" : ""),
        h("div", {}, "Provider"), h("div", {}, m.provider),
        h("div", {}, "Source"), h("div", {}, m.url ? h("a", { href: m.url, target: "_blank", rel: "noopener" }, "Open at source ↗") : "Computed"),
        h("div", {}, "Frequency"), h("div", {}, m.freq + " · " + schedule(m)),
        h("div", {}, "Units"), h("div", {}, m.units),
        h("div", {}, "Feed"), h("div", {}, feedLabel(m) + (m.source === "fred" ? (m.verified ? " · ID and units checked on FRED" : " · ID not independently checked") : m.source === "yahoo" || m.source === "cftc" ? " · ticker/fields not live-tested" : "")),
        m.note ? h("div", {}, "Note") : null, m.note ? h("div", {}, m.note) : null,
        h("div", {}, "History"), h("div", { class: "num" }, fmtDate(s.first) + " → " + fmtDate(s.lastT) + "  (" + s.n.toLocaleString() + " obs)"),
        h("div", {}, "Definition"), h("div", {}, m.definition),
        h("div", {}, "Read-through"), h("div", {}, m.interpretation),
        h("div", {}, "Related"), h("div", { class: "chips" }, (m.related || []).filter(r => M[r] && S[r] && r !== id).map(r => h("button", { class: "chip", onclick: () => { ST.detail = null; $("#detail").classList.add("hide"); document.body.style.overflow = ""; ST.cmp.ids = [id, r]; ST.cmp.mode = "actual"; ST.tab = "compare"; setHash(); render(); } }, M[r].name + " ⇄"))))));
  sheet.append(h("div", { class: "dgrid" }, left, right));
  if (DETAIL_LC) { const k = CHARTS.indexOf(DETAIL_LC); if (k >= 0) CHARTS.splice(k, 1); DETAIL_LC.destroy(); }
  const ch = DETAIL_LC = new LineChart(host, { height: 400, logo: true });
  const ser = [{ name: m.name, t: s.t, v: s.v, color: sc(1), fmt: v => fv(m, v) }];
  if (ST.ma50) { const a = movingAvg(s.t, s.v, 50); ser.push({ name: "50-obs MA", ...a, color: sc(2), width: 1.5, fmt: v => fv(m, v) }); }
  if (ST.ma200) { const a = movingAvg(s.t, s.v, 200); ser.push({ name: "200-obs MA", ...a, color: sc(4), width: 1.5, fmt: v => fv(m, v) }); }
  ch.set(ser, { x0, x1: end, refs: [{ y: mean }], axisSfx: axSfx(m) });
  host.parentElement.append(h("p", { class: "note" }, "Dashed line = mean of the selected range. Scroll to zoom, drag to pan."), chartTools([id], m.name, ch));
}

/* ------------------------------ compare ------------------------------ */
const MODES = [
  ["actual", "Actual Values", "Real values in their own units (%, USD/oz, index points). Overlaid on one chart when units and scale are compatible; otherwise each series gets its own panel."],
  ["rebase", "Rebased = 100", "Index to 100 at range start. Shows relative performance across different assets (positive series only)."],
  ["panels", "Stacked panels", "Each series on its own scale, shared time axis, linked cursor. Use instead of dual axes."],
  ["ratio", "Ratio A / B", "First series divided by second."],
  ["spread", "Spread A − B", "First series minus second (use for same-unit series, e.g. yields)."],
  ["corr", "Rolling correlation", "Rolling Pearson correlation of changes between first two series."],
  ["scatter", "Scatter A vs B", "Levels of B against A, older points lighter, with OLS fit."],
];
const PRESETS = [
  ["Real yields vs gold", ["real10", "gold"], "panels", "5y"],
  ["Gold vs dollar: correlation", ["gold", "dxy"], "corr", "10y"],
  ["Dollar vs rupee", ["dxy", "usdinr"], "actual", "3y"],
  ["Copper/gold vs US 10y", ["cug", "us10y"], "actual", "5y"],
  ["Fed liquidity plumbing", ["fedassets", "reserves", "rrp", "tga"], "actual", "3y"],
  ["Vol & credit stress", ["vix", "move", "igoas"], "actual", "3y"],
  ["US rates → India", ["us10y", "usdinr", "nifty"], "actual", "3y"],
  ["Rupee vs oil", ["usdinr", "brent"], "actual", "3y"],
  ["Curve vs equities", ["s2s10s", "spx"], "panels", "10y"],
  ["Gold/silver ratio vs gold", ["gsr", "gold"], "panels", "10y"],
];
function isDiffKind(m, vals) { return m.kind === "yield" || m.kind === "spread" || m.kind === "rate" || vals.some(v => v <= 0); }
function cmpBounds(ids) {
  const C = ST.cmp, ss = ids.map(i => S[i]).filter(Boolean); if (!ss.length) return null;
  const end0 = Math.max(...ss.map(s => s.lastT)), first = Math.max(...ss.map(s => s.first));
  let a, b;
  if (C.from || C.to) { a = C.from ? dateToDay(C.from) : first; b = C.to ? dateToDay(C.to) : end0; }
  else { b = end0; a = rangeStart(C.range, b, first); }
  a = Math.max(a, first); return { a, b };
}
function clip(s, a, b) { const i0 = Math.max(0, bsearch(s.t, a - 1) + 1), i1 = bsearch(s.t, b); return { t: s.t.slice(i0, i1 + 1), v: s.v.slice(i0, i1 + 1) }; }
function align(ids, a, b, sparse) {
  const cl = ids.map(i => clip(S[i], a, b));
  let ref = cl[0]; for (const c of cl) if (sparse ? c.t.length < ref.t.length : c.t.length > ref.t.length) ref = c;
  const t = ref.t.slice(), cols = cl.map(c => { const o = []; let j = -1; for (let k = 0; k < t.length; k++) { while (j + 1 < c.t.length && c.t[j + 1] <= t[k]) j++; o.push(j < 0 ? null : c.v[j]); } return o; });
  // drop rows with null
  const keep = t.map((_, k) => cols.every(c => c[k] != null));
  return { t: t.filter((_, k) => keep[k]), cols: cols.map(c => c.filter((_, k) => keep[k])) };
}
function changes(m, v) {
  const diff = isDiffKind(m, v), o = [null];
  for (let i = 1; i < v.length; i++) o.push(diff ? v[i] - v[i - 1] : Math.log(v[i] / v[i - 1]));
  return o;
}
function pearson(x, y) {
  let n = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
  for (let i = 0; i < x.length; i++) { if (x[i] == null || y[i] == null) continue; n++; sx += x[i]; sy += y[i]; sxx += x[i] * x[i]; syy += y[i] * y[i]; sxy += x[i] * y[i]; }
  if (n < 3) return null; const c = sxy - sx * sy / n, vx = sxx - sx * sx / n, vy = syy - sy * sy / n; return vx > 0 && vy > 0 ? c / Math.sqrt(vx * vy) : null;
}
function rollingCorr(x, y, w) {
  const o = new Array(x.length).fill(null);
  for (let i = w; i < x.length; i++) o[i] = pearson(x.slice(i - w + 1, i + 1), y.slice(i - w + 1, i + 1));
  return o;
}
function renderCompare(root) {
  const C = ST.cmp, ids = C.ids.filter(i => S[i]);
  C.ids = ids; ids.forEach(slotColor);
  /* presets */
  root.append(h("div", { class: "panel" }, h("h3", {}, "Research pairs (from the 150-series framework)"),
    h("div", { class: "presets" }, PRESETS.map(([n, s, mo, r]) => h("button", { class: "chip", onclick: () => { C.ids = s.filter(x => S[x]); C.mode = mo; C.range = r; C.from = C.to = ""; setHash(); render(); } }, n)))));
  /* selector */
  const chips = h("div", { class: "chips" });
  for (const id of ids) chips.append(h("span", { class: "sel" }, h("span", { class: "sw", style: "background:" + sc(colorOf[id]) }), M[id].name,
    h("button", { title: "Remove", onclick: () => { C.ids = C.ids.filter(x => x !== id); delete colorOf[id]; setHash(); render(); } }, "×")));
  const pick = h("div", { class: "pick" });
  const inp = h("input", { class: "field", placeholder: ids.length >= 6 ? "Max 6 series" : "+ Add series (type to search)", style: "width:250px", disabled: ids.length >= 6 });
  const dd = h("div", { class: "dd hide" });
  const fill = () => {
    const q = inp.value.toLowerCase(); dd.replaceChildren(); let lastG = "";
    for (const m of DB.meta) {
      if (!S[m.id] || !vis(m) || C.ids.includes(m.id) || !(m.name + " " + m.code + " " + m.id).toLowerCase().includes(q)) continue;
      if (m.group !== lastG) { dd.append(h("div", { class: "g" }, m.group)); lastG = m.group; }
      dd.append(h("div", { onmousedown: e => { e.preventDefault(); C.ids.push(m.id); slotColor(m.id); setHash(); render(); } }, h("span", {}, m.name), h("span", { class: "note", style: "margin:0" }, m.code)));
    }
    if (!dd.children.length) dd.append(h("div", { class: "g" }, "No match"));
  };
  inp.addEventListener("focus", () => { fill(); dd.classList.remove("hide"); }); inp.addEventListener("input", fill); inp.addEventListener("blur", () => setTimeout(() => dd.classList.add("hide"), 120));
  pick.append(inp, dd); chips.append(pick);
  const panel = h("div", { class: "panel" }, h("h3", {}, "Series (2–6)"), chips);
  /* mode */
  const modeBar = h("div", { class: "bar", style: "margin:12px 0 4px" }, MODES.map(([k, l, tip]) => h("button", { class: "chip" + (C.mode === k ? " on" : ""), title: tip, onclick: () => { C.mode = k; setHash(); render(); } }, l)));
  panel.append(modeBar, h("p", { class: "note", style: "margin:0 0 10px" }, MODES.find(x => x[0] === C.mode)[2]));
  const rb = h("div", { class: "rng", style: "justify-content:space-between" },
    rangeButtons(C.from || C.to ? "" : C.range, k => { C.range = k; C.from = C.to = ""; setHash(); render(); }),
    h("div", { class: "rng" }, h("span", { class: "note", style: "margin:0" }, "Custom"),
      h("input", { type: "date", class: "field", value: C.from, onchange: e => { C.from = e.target.value; setHash(); render(); } }), "→",
      h("input", { type: "date", class: "field", value: C.to, onchange: e => { C.to = e.target.value; setHash(); render(); } }),
      C.mode === "spread" && ids.length >= 2 && unitFam(M[ids[0]]) === "pct" && unitFam(M[ids[1]]) === "pct" ? h("span", { class: "note", style: "margin:0 0 0 10px" }, "Spread in") : null,
      C.mode === "spread" && ids.length >= 2 && unitFam(M[ids[0]]) === "pct" && unitFam(M[ids[1]]) === "pct" ? h("select", { class: "field", onchange: e => { C.spreadUnit = e.target.value; render(); } }, [["pp", "percentage points"], ["bp", "basis points"]].map(([k, l]) => h("option", { value: k, selected: C.spreadUnit === k }, l))) : null,
      C.mode === "corr" ? h("span", { class: "note", style: "margin:0 0 0 10px" }, "Window") : null,
      C.mode === "corr" ? h("select", { class: "field", onchange: e => { C.win = +e.target.value; setHash(); render(); } }, [20, 40, 60, 90, 120, 250].map(w => h("option", { value: w, selected: C.win === w }, w + " obs"))) : null));
  panel.append(rb); root.append(panel);

  if (!ids.length) { root.append(h("div", { class: "panel" }, h("p", { class: "note" }, "Pick at least one series, or start from a research pair above."))); return; }
  const need2 = ["ratio", "spread", "corr", "scatter"].includes(C.mode);
  if (need2 && ids.length < 2) { root.append(h("div", { class: "panel" }, h("p", { class: "note" }, "This view needs two series. Add a second one."))); return; }
  const bnd = cmpBounds(ids), { a, b } = bnd;
  const out = h("div", { class: "panel" }); root.append(out);
  const legend = () => h("div", { class: "legend" }, ids.map(id => h("span", {}, h("span", { class: "sw", style: "background:" + sc(colorOf[id]) }), M[id].name + "  (" + M[id].units + ")")));
  const hasWeekly = ids.some(i => M[i].freq !== "daily");
  const fmtD = id => v => fmtNum(v, M[id].dec);

  const drawPanels = note => {
    out.append(legend()); if (note) out.append(h("p", { class: "note", style: "margin:2px 0 6px" }, note)); const charts = [];
    ids.forEach(id => {
      const c = S[id], m = M[id]; const host = h("div", { class: "host", style: "margin-top:6px" }); out.append(h("div", { class: "note", style: "margin:8px 0 0;font-weight:600;color:var(--text)" }, m.name + "  ·  " + m.units), host);
      const ch = new LineChart(host, { padL: 72, height: ids.length > 3 ? 150 : 190, onHover: d => charts.forEach(o => o !== ch && o.setHover(d)) });
      ch.set([{ name: m.name, t: c.t, v: c.v, color: sc(colorOf[id]), fmt: v => fv(m, v) }], { x0: a, x1: b, axisSfx: axSfx(m) }); charts.push(ch);
    });
  };
  if (C.mode === "actual") {
    const mx = ids.map(id => Math.max(...clip(S[id], a, b).v.map(Math.abs)));
    const sameUnit = ids.every(id => unitFam(M[id]) === unitFam(M[ids[0]]));
    const comparable = ids.length === 1 || (sameUnit && Math.max(...mx) / Math.max(Math.min(...mx), 1e-9) <= 6);
    if (comparable) {
      out.append(legend()); const host = h("div", { class: "host" }); out.append(host);
      const ser = ids.map(id => { const c = S[id], m = M[id]; return { name: m.name, t: c.t, v: c.v, color: sc(colorOf[id]), fmt: v => fv(m, v) }; });
      const sfx = ids.every(id => M[id].units === M[ids[0]].units) ? axSfx(M[ids[0]]) : "";
      new LineChart(host, { height: 420, logo: true }).set(ser, { x0: a, x1: b, axisSfx: sfx });
      out.append(h("p", { class: "note" }, "Actual values in original units" + (sameUnit ? " (" + M[ids[0]].units + ")" : "") + ". Tooltip shows each series' value with its unit."));
    } else if (ids.length === 2 && C.layout === "dual") {
      out.append(h("div", { class: "legend" }, ids.map((id, k) => h("span", {}, h("span", { class: "sw", style: "background:" + sc(colorOf[id]) }), M[id].name + " (" + M[id].units + ") — " + (k === 0 ? "left axis" : "right axis")))));
      const host = h("div", { class: "host" }); out.append(host);
      const ser = ids.map((id, k) => { const m = M[id]; return { name: m.name, t: S[id].t, v: S[id].v, color: sc(colorOf[id]), axis: k === 0 ? "left" : "right", axisSfx: axSfx(m), fmt: v => fv(m, v) }; });
      new LineChart(host, { height: 420, logo: true }).set(ser, { x0: a, x1: b });
      out.append(h("p", { class: "note" }, "Dual axis: each series uses its own scale, so the visual crossing of lines means nothing. Read the two axes separately; use Rolling correlation (on changes) to test the relationship."));
    } else {
      if (ids.length === 2) out.append(h("div", { class: "rng", style: "margin:2px 0 8px" }, h("span", { class: "note", style: "margin:0 6px 0 0" }, "Layout:"), h("button", { class: C.layout === "panels" ? "on" : "", onclick: () => { C.layout = "panels"; render(); } }, "Separate panels"), h("button", { class: C.layout === "dual" ? "on" : "", onclick: () => { C.layout = "dual"; render(); } }, "Dual axis")));
      drawPanels(sameUnit ? "Shown in separate panels: the series are in the same unit but their levels differ too much for one axis. Each panel keeps its real units. Use Rebased = 100 to overlay them."
        : "Shown in separate panels: the series have different units, so each panel keeps its real units. Use Rebased = 100 to overlay them for relative performance.");
    }
  } else if (C.mode === "rebase") {
    out.append(legend()); const host = h("div", { class: "host" }); out.append(host);
    const ser = [], skipped = [];
    for (const id of ids) {
      const c = clip(S[id], a, b), m = M[id]; if (!c.t.length) continue;
      if (c.v.some(x => x <= 0)) { skipped.push(m.name); continue; }
      ser.push({ name: m.name, t: c.t, v: c.v.map(x => x / c.v[0] * 100), color: sc(colorOf[id]), fmt: (x, i) => x.toFixed(1) + "  (" + fv(m, c.v[i]) + ")" });
    }
    new LineChart(host, { height: 420, logo: true }).set(ser, { x0: a, x1: b, refs: [{ y: 100 }] });
    out.append(h("p", { class: "note" }, "Index: value at range start = 100 (dashed line). Tooltip shows the index and the actual value. Rebasing shows relative performance only; use Actual Values to read levels." + (skipped.length ? "  Not shown (zero/negative values can't be rebased): " + skipped.join(", ") + "." : "")));
  } else if (C.mode === "panels") {
    drawPanels();
  } else if (C.mode === "ratio" || C.mode === "spread") {
    const [A, B] = ids; const al = align([A, B], 0, b, false);
    const isSp = C.mode === "spread", pct = isSp && unitFam(M[A]) === "pct" && unitFam(M[B]) === "pct", bp = pct && C.spreadUnit === "bp";
    const v = al.t.map((_, k) => !isSp ? (al.cols[1][k] ? al.cols[0][k] / al.cols[1][k] : null) : (al.cols[0][k] - al.cols[1][k]) * (bp ? 100 : 1));
    const nm = !isSp ? M[A].name + " ÷ " + M[B].name : M[A].name + " − " + M[B].name;
    const sameU = M[A].units === M[B].units;
    const sfx = !isSp ? "" : pct ? (bp ? " bp" : " pp") : sameU ? unitSfx(M[A]) : "";
    const dec = !isSp ? (v.some(x => x != null && Math.abs(x) < 1) ? 4 : 2) : bp ? 1 : pct ? 2 : M[A].dec;
    const uTxt = !isSp ? M[A].units + " ÷ " + M[B].units : pct ? (bp ? "basis points" : "percentage points") : sameU ? M[A].units : "mixed units";
    out.append(h("div", { class: "legend" }, h("span", {}, h("span", { class: "sw", style: "background:" + sc(1) }), nm + "  (" + uTxt + ")")));
    const host = h("div", { class: "host" }); out.append(host);
    const fin = v.filter((x, k) => x != null && al.t[k] >= a), mean = fin.reduce((x, y) => x + y, 0) / fin.length;
    new LineChart(host, { height: 420, logo: true }).set([{ name: nm, t: al.t, v, color: sc(1), fmt: x => fmtNum(x, dec) + sfx }], { x0: a, x1: b, axisSfx: sfx, refs: [{ y: mean }, ...(isSp ? [{ y: 0 }] : [])] });
    out.append(h("p", { class: "note" }, "Dashed lines: mean of range" + (isSp ? " and zero." : ".") + (isSp && !sameU && !pct ? "  ⚠ Units differ (" + M[A].units + " vs " + M[B].units + ") — a spread is only meaningful for same-unit series." : "")));
  } else if (C.mode === "corr") {
    const [A, B] = ids, al = align([A, B], 0, b, hasWeekly), w = Math.min(C.win, Math.max(10, al.t.length - 5));
    const ca = changes(M[A], al.cols[0]), cb = changes(M[B], al.cols[1]), rc = rollingCorr(ca, cb, w);
    out.append(h("div", { class: "legend" }, h("span", {}, h("span", { class: "sw", style: "background:" + sc(1) }), `${w}-obs rolling correlation: ${M[A].name} vs ${M[B].name}`)));
    const host = h("div", { class: "host" }); out.append(host);
    new LineChart(host, { height: 380 }).set([{ name: "Correlation", t: al.t, v: rc, color: sc(1), fmt: x => x == null ? "–" : x.toFixed(2) }], { x0: a, x1: b, yFix: [-1, 1], refs: [{ y: 0 }] });
    const full = pearson(ca, cb), lvl = pearson(al.cols[0], al.cols[1]), last = rc[rc.length - 1];
    out.append(h("div", { class: "kv num", style: "margin-top:10px;max-width:460px" }, h("div", {}, "Latest rolling"), h("div", {}, last == null ? "–" : last.toFixed(2)), h("div", {}, "Full range (changes)"), h("div", {}, full == null ? "–" : full.toFixed(2)), h("div", {}, "Full range (levels)"), h("div", {}, lvl == null ? "–" : lvl.toFixed(2))),
      h("p", { class: "note" }, "Correlation is computed on changes (differences for yields/spreads/rates, log returns otherwise)" + (hasWeekly ? "; a weekly series is present, so everything is sampled at weekly frequency." : ".") + " Level correlations of trending series are often spurious."));
  } else if (C.mode === "scatter") {
    const [A, B] = ids, al = align([A, B], a, b, hasWeekly); const x = al.cols[0], y = al.cols[1];
    const n = x.length, mx = x.reduce((p, q) => p + q, 0) / n, my = y.reduce((p, q) => p + q, 0) / n;
    let sxy = 0, sxx = 0; for (let i = 0; i < n; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; }
    const bb = sxx ? sxy / sxx : 0, aa = my - bb * mx, r = pearson(x, y);
    out.append(h("div", { class: "legend" }, h("span", {}, "x: " + M[A].name + " · y: " + M[B].name + (hasWeekly ? "  (weekly sample)" : ""))));
    const host = h("div", { class: "host" }); out.append(host);
    new Scatter(host, { height: 440 }).set({ x, y, t: al.t, xn: M[A].name + " (" + M[A].units + ")", yn: M[B].name + " (" + M[B].units + ")", fit: { a: aa, b: bb } });
    out.append(h("div", { class: "kv num", style: "max-width:460px" }, h("div", {}, "R² (levels)"), h("div", {}, r == null ? "–" : (r * r).toFixed(2)), h("div", {}, "Slope"), h("div", {}, bb.toPrecision(3)), h("div", {}, "Points"), h("div", {}, n.toLocaleString())),
      h("p", { class: "note" }, "Levels regression is descriptive only. Check the regime: colour intensity shows time (newer = darker); clusters that shift over time mean the relationship has changed."));
  }

  out.append(chartTools(ids, ids.map(i => M[i].name).join(" vs ")));
  /* summary table */
  const rows = ids.map(id => { const c = clip(S[id], a, b), m = M[id]; if (!c.t.length) return null; const f = c.v[0], l = c.v[c.v.length - 1];
    return h("tr", {}, h("td", {}, h("span", { class: "sw", style: "background:" + sc(colorOf[id]) }), " " + m.name + "  (" + m.units + ")"), h("td", { class: "r num" }, fv(m, f)), h("td", { class: "r num" }, fv(m, l)),
      h("td", { class: "r num" }, chgFmt(m, l, f)), h("td", { class: "r num" }, fv(m, Math.max(...c.v))), h("td", { class: "r num" }, fv(m, Math.min(...c.v))), h("td", { class: "r num" }, Math.round(S[id].pct5))); }).filter(Boolean);
  root.append(h("div", { class: "panel" }, h("h3", {}, `Range summary · ${fmtDate(a)} → ${fmtDate(b)}`),
    h("table", { class: "t" }, h("thead", {}, h("tr", {}, ["Series (unit)", "Start", "End", "Change", "High", "Low", "5Y pctl (now)"].map((x, i) => h("th", { class: i ? "r" : "" }, x)))), h("tbody", {}, rows))));
  /* correlation matrix */
  if (ids.length >= 2) {
    const al = align(ids, a, b, hasWeekly), chs = ids.map((id, k) => changes(M[id], al.cols[k]));
    const tbl = h("table", { class: "corr", style: "border-collapse:collapse" }); const head = h("tr", {}, h("th", {}, ""), ids.map(id => h("th", {}, M[id].name)));
    tbl.append(head);
    ids.forEach((ia, i) => { const tr = h("tr", {}, h("th", { style: "text-align:right" }, M[ia].name));
      ids.forEach((ib, j) => { const r = i === j ? 1 : pearson(chs[i], chs[j]); const pos = (r || 0) >= 0; const al8 = Math.min(1, Math.abs(r || 0));
        tr.append(h("td", { class: "num", style: `background:color-mix(in srgb, ${pos ? "var(--s1)" : "var(--s2)"} ${Math.round(al8 * 70)}%, var(--surface));` }, r == null ? "–" : r.toFixed(2))); });
      tbl.append(tr); });
    root.append(h("div", { class: "panel" }, h("h3", {}, "Correlation matrix of changes"), h("div", { style: "overflow:auto" }, tbl),
      h("p", { class: "note" }, "Blue = positive, orange = negative. " + (hasWeekly ? "Weekly sampling (weekly series present). " : "Daily observations. ") + `${al.t.length.toLocaleString()} aligned points. Correlation ≠ causation; test across sub-periods.`)));
  }
}

/* ------------------------------ watchlist ------------------------------ */
function renderWatch(root) {
  const W = ST.watch, total = W.groups.reduce((n, g) => n + g.ids.length, 0);
  const save = () => { saveWatch(); render(); };
  // add-series picker
  const pick = h("div", { class: "pick" });
  const inp = h("input", { class: "field", placeholder: "+ Add any indicator to the watchlist (type to search)", style: "width:340px" });
  const dd = h("div", { class: "dd hide" });
  const fill = () => {
    const q = inp.value.toLowerCase(); dd.replaceChildren(); let lastG = "";
    for (const m of DB.meta) {
      if (m.helper || isStar(m.id) || !(m.name + " " + m.code + " " + m.id).toLowerCase().includes(q)) continue;
      if (m.group !== lastG) { dd.append(h("div", { class: "g" }, m.group)); lastG = m.group; }
      dd.append(h("div", { onmousedown: e => { e.preventDefault(); W.groups[0].ids.push(m.id); save(); } }, h("span", {}, m.name), h("span", { class: "note", style: "margin:0" }, m.code)));
    }
    if (!dd.children.length) dd.append(h("div", { class: "g" }, "No match / already added"));
  };
  inp.addEventListener("focus", () => { fill(); dd.classList.remove("hide"); }); inp.addEventListener("input", fill); inp.addEventListener("blur", () => setTimeout(() => dd.classList.add("hide"), 120));
  pick.append(inp, dd);
  root.append(h("div", { class: "bar" }, pick, h("div", { class: "sp" }),
    h("span", { class: "note", style: "margin:0" }, total + " starred · saved in this browser"),
    h("button", { class: "btn", onclick: () => { W.groups.push({ name: "New group", ids: [] }); save(); } }, "+ New group")));
  if (!total) root.append(h("div", { class: "panel" }, h("p", { style: "margin:0" }, "Your watchlist is empty. Click the ☆ star on any indicator card, on an indicator's chart page, or in the Database — or use the search box above. Your full indicator database is not affected."),
    h("p", { class: "note" }, "Watchlist is stored in this browser only (localStorage). It does not sync between devices or between localhost and GitHub Pages.")));
  W.groups.forEach((g, gi) => {
    const title = h("div", { class: "gtitle" },
      h("input", { value: g.name, "aria-label": "Group name", onchange: e => { g.name = e.target.value.trim() || "Group"; save(); } }),
      h("span", { class: "note", style: "margin:0" }, g.ids.length + " series"),
      h("div", { class: "sp" }),
      g.ids.length >= 2 ? h("button", { class: "btn", onclick: () => { ST.cmp.ids = g.ids.slice(0, 6); ST.cmp.mode = "actual"; ST.tab = "compare"; setHash(); render(); } }, "Compare (first 6)") : null,
      W.groups.length > 1 ? h("button", { class: "mini", title: "Delete group (series move to first remaining group)", onclick: () => { const rest = W.groups.filter((_, i) => i !== gi); rest[0].ids.push(...g.ids.filter(x => !rest.some(r => r.ids.includes(x)))); W.groups = rest; save(); } }, "Delete group") : null);
    const rows = g.ids.map((id, i) => {
      const m = M[id], s = S[id], st = staleInfo(id);
      const mv = h("select", { class: "mini", title: "Move to group", onchange: e => { const to = W.groups[+e.target.value]; g.ids = g.ids.filter(x => x !== id); to.ids.push(id); save(); } },
        h("option", { value: "" , selected: true, disabled: true }, "Move…"), ...W.groups.map((o, k) => k === gi ? null : h("option", { value: k }, o.name)));
      return h("tr", {},
        h("td", { style: "white-space:nowrap" }, h("button", { class: "mini", disabled: i === 0, title: "Move up", onclick: () => { [g.ids[i - 1], g.ids[i]] = [g.ids[i], g.ids[i - 1]]; save(); } }, "▲"), " ",
          h("button", { class: "mini", disabled: i === g.ids.length - 1, title: "Move down", onclick: () => { [g.ids[i + 1], g.ids[i]] = [g.ids[i], g.ids[i + 1]]; save(); } }, "▼")),
        h("td", { class: "nm", style: "min-width:200px" }, h("a", { onclick: () => openDetail(id) }, m.name), " ", st ? h("span", { class: "tag warn" }, "⚠ " + st.txt) : null, h("div", { class: "note", style: "margin:0" }, m.group + " · " + m.freq)),
        h("td", { class: "r num" }, s ? fv(m, s.last) : "–", s ? h("div", { class: "note", style: "margin:0" }, fmtDate(s.lastT)) : null),
        h("td", { class: "r num" }, s ? chgFmt(m, s.last, s.prev) : "–"), h("td", { class: "r num" }, s ? chgFmt(m, s.last, valueAt(id, s.lastT - 30)) : "–"), h("td", { class: "r num" }, s ? chgFmt(m, s.last, valueAt(id, s.lastT - 365)) : "–"),
        h("td", { class: "r num" }, s ? Math.round(s.pct5) : "–"),
        h("td", {}, sparkSVG(id, 90, 28)),
        h("td", { style: "white-space:nowrap" }, W.groups.length > 1 ? mv : null, " ", h("button", { class: "mini", title: "Remove from watchlist", onclick: () => { g.ids = g.ids.filter(x => x !== id); save(); } }, "✕")));
    });
    root.append(h("div", { class: "panel" }, title, g.ids.length ? h("div", { class: "tw", style: "max-height:none;border:0" }, h("table", { class: "t" },
      h("thead", {}, h("tr", {}, ["Order", "Indicator", "Latest", "vs prev", "~1M chg", "~1Y chg", "5Y pctl", "1Y trend", ""].map((x, k) => h("th", { class: k >= 2 && k <= 6 ? "r" : "", style: "cursor:default" }, x)))), h("tbody", {}, rows))) : h("p", { class: "note", style: "margin:0" }, "Empty group.")));
  });
}

/* ------------------------------ database ------------------------------ */
const DBCOLS = [
  ["tracked", "Tracked", m => isOn(m.id) ? "yes" : "no"],
  ["num", "#", m => m.num], ["name", "Indicator", m => m.name], ["group", "Category", m => m.group], ["tier", "Frequency tier", m => tierOf(m)],
  ["code", "Series ID / ticker", m => m.code], ["provider", "Provider", m => m.provider], ["feed", "Feed", m => feedLabel(m)],
  ["url", "Source URL", m => m.url], ["freq", "Frequency", m => m.freq], ["units", "Units", m => m.units],
  ["start", "Hist. start", m => S[m.id] ? fmtDate(S[m.id].first) : ""], ["last", "Latest obs", m => S[m.id] ? fmtDate(S[m.id].lastT) : ""],
  ["status", "Status", m => { const x = staleInfo(m.id); return x ? x.txt : "ok"; }], ["sched", "Update schedule", m => schedule(m)],
  ["definition", "Definition", m => m.definition], ["interpretation", "Interpretation", m => m.interpretation],
  ["note", "Notes / limitations", m => m.note], ["related", "Related series", m => (m.related || []).map(r => M[r] ? M[r].name : r).join("; ")], ["link", "Chart link", m => chartLink(m.id)],
];
function renderDB(root) {
  const all = DB.meta.filter(m => !m.helper);
  const q = h("input", { class: "field", placeholder: "Filter…", value: ST.dbq, style: "width:220px" });
  q.addEventListener("input", () => { ST.dbq = q.value; const pos = q.selectionStart; render(); const n = $("input.field", $("#app")); if (n) { n.focus(); n.setSelectionRange(pos, pos); } });
  const chipRow = (label, key, opts) => h("div", { class: "bar", style: "margin-bottom:6px" }, h("span", { class: "note", style: "margin:0 4px 0 0;min-width:78px" }, label),
    opts.map(([v, l]) => h("button", { class: "chip" + (ST[key] === v ? " on" : ""), onclick: () => { ST[key] = v; render(); } }, l)));
  let rows = all.filter(m => (ST.dbTier === "All" || tierOf(m) === ST.dbTier) && (ST.dbFeed === "All" || (ST.dbFeed === "Data" ? !!S[m.id] : ST.dbFeed === "Manual" ? m.status === "manual" : ST.dbFeed === "Nodata" ? !S[m.id] : feedLabel(m) === ST.dbFeed))
    && (ST.dbOn === "All" || (ST.dbOn === "Tracked") === isOn(m.id)) && DBCOLS.some(c => String(c[2](m) ?? "").toLowerCase().includes(ST.dbq.toLowerCase())));
  root.append(chipRow("Frequency:", "dbTier", [["All", "All (" + all.length + ")"], ...TIER_NAMES.map(t => [t, t + " (" + all.filter(m => tierOf(m) === t).length + ")"])]),
    chipRow("Feed:", "dbFeed", [["All", "All"], ["Data", "Has data (" + all.filter(m => S[m.id]).length + ")"], ["Nodata", "No data yet (" + all.filter(m => !S[m.id]).length + ")"], ["Auto", "Auto"], ["Auto (proxy)", "Proxy"], ["Manual", "Manual"]]),
    chipRow("Tracked:", "dbOn", [["All", "All"], ["Tracked", "Tracked (" + all.filter(m => isOn(m.id)).length + ")"], ["Excluded", "Excluded (" + all.filter(m => !isOn(m.id)).length + ")"]]));
  root.append(h("div", { class: "bar" }, q, h("div", { class: "sp" }), h("span", { class: "note", style: "margin:0" }, rows.length + " of " + all.length + " shown"),
    h("button", { class: "btn", title: "Include every series currently shown", onclick: () => { setOn(rows.map(m => m.id), true); render(); } }, "Include shown"),
    h("button", { class: "btn", title: "Exclude every series currently shown from Overview and Compare lists (they stay in the database)", onclick: () => { setOn(rows.map(m => m.id), false); render(); } }, "Exclude shown"),
    h("button", { class: "btn", onclick: exportCSV }, "Download CSV")));
  const col = DBCOLS.find(c => c[0] === ST.dbsort) || DBCOLS[1];
  rows = [...rows].sort((a, b) => String(col[2](a) ?? "").localeCompare(String(col[2](b) ?? ""), undefined, { numeric: true }) * ST.dbdir);
  const tbl = h("table", { class: "t" }, h("thead", {}, h("tr", {}, DBCOLS.map(c => h("th", { onclick: () => { ST.dbdir = ST.dbsort === c[0] ? -ST.dbdir : 1; ST.dbsort = c[0]; render(); } }, c[1] + (ST.dbsort === c[0] ? (ST.dbdir > 0 ? " ▲" : " ▼") : "")))),),
    h("tbody", {}, rows.map(m => h("tr", {}, DBCOLS.map(c => {
      const v = c[2](m);
      if (c[0] === "tracked") return h("td", {}, h("input", { type: "checkbox", checked: isOn(m.id), title: "Include / exclude", "aria-label": "Tracked", onchange: e => { setOn([m.id], e.target.checked); render(); } }));
      if (c[0] === "url") return h("td", {}, v ? h("a", { href: v, target: "_blank", rel: "noopener" }, "source ↗") : "");
      if (c[0] === "link") return h("td", {}, h("a", { href: "#s/" + m.id }, "open chart"));
      if (c[0] === "name") return h("td", { style: "min-width:220px;font-weight:600" }, starBtn(m.id, render), " ", h("a", { href: "#s/" + m.id }, v));
      if (c[0] === "definition" || c[0] === "interpretation" || c[0] === "note") return h("td", { style: "min-width:260px" }, v);
      if (c[0] === "status") return h("td", {}, v === "ok" ? "✓ ok" : h("span", { class: "tag" + (/failed|stale/.test(v) ? " warn" : "") }, (/failed|stale/.test(v) ? "⚠ " : "") + v));
      return h("td", { style: "white-space:nowrap" }, v ?? "");
    })))));
  root.append(h("div", { class: "tw" }, tbl));
}
function exportCSV() {
  const esc = v => { v = String(v ?? ""); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const csv = [DBCOLS.map(c => c[1]).join(","), ...DB.meta.filter(m => !m.helper).map(m => DBCOLS.map(c => esc(c[2](m))).join(","))].join("\n");
  const a = h("a", { href: URL.createObjectURL(new Blob([csv], { type: "text/csv" })), download: "macro_master_database.csv" }); document.body.append(a); a.click(); a.remove();
}

/* ------------------------------ routing ------------------------------ */
function setHash() {
  let hs;
  if (ST.detail) hs = "s/" + ST.detail + "?r=" + ST.drange;
  else if (ST.tab === "compare") { const C = ST.cmp; hs = "compare?s=" + C.ids.join(",") + "&m=" + C.mode + "&r=" + C.range + (C.from ? "&f=" + C.from : "") + (C.to ? "&t=" + C.to : "") + "&w=" + C.win; }
  else if (ST.tab === "engines" && ST.engine) hs = "e/" + ST.engine;
  else if (ST.tab === "decision") hs = "decision?a=" + ST.asset;
  else hs = ST.tab;
  history.replaceState(null, "", "#" + hs);
}
function readHash() {
  const raw = location.hash.slice(1); if (!raw) return;
  const [path, qs] = raw.split("?"); const p = new URLSearchParams(qs || "");
  if (path.startsWith("s/")) { const id = path.slice(2); if (M[id]) { ST.detail = id; if (p.get("r")) ST.drange = p.get("r"); } }
  else if (path.startsWith("e/")) { ST.tab = "engines"; ST.engine = ENGINES.some(e => e.id === path.slice(2)) ? path.slice(2) : null; }
  else if (path === "decision") { ST.tab = "decision"; if (p.get("a") && ASSETS.some(a => a.id === p.get("a"))) ST.asset = p.get("a"); }
  else if (path === "compare") {
    ST.tab = "compare"; const C = ST.cmp;
    if (p.get("s")) C.ids = p.get("s").split(",").filter(x => M[x]).slice(0, 6);
    if (p.get("m") && MODES.some(x => x[0] === p.get("m"))) C.mode = p.get("m"); if (p.get("r")) C.range = p.get("r"); C.from = p.get("f") || ""; C.to = p.get("t") || ""; if (p.get("w")) C.win = +p.get("w");
  } else if (["db", "overview", "watch", "home", "engines"].includes(path)) { ST.tab = path; if (path === "engines") ST.engine = null; }
}
function render() {
  const root = $("#app"); const sy = window.scrollY; destroyCharts(); root.replaceChildren();
  $$(".tab").forEach(t => t.classList.toggle("on", t.dataset.tab === ST.tab));
  if (ST.tab === "home") renderHome(root); else if (ST.tab === "engines") (ST.engine ? renderEngine(root, ST.engine) : renderEngines(root)); else if (ST.tab === "decision") renderDecision(root);
  else if (ST.tab === "overview") renderOverview(root); else if (ST.tab === "watch") renderWatch(root); else if (ST.tab === "compare") renderCompare(root); else renderDB(root);
  window.scrollTo(0, sy);
  if (ST.detail) renderDetail(); else $("#detail").classList.add("hide");
}

/* ------------------------------ boot ------------------------------ */
async function boot() {
  const root = $("#app");
  try {
    const r = await fetch("data.json", { cache: "no-store" }); if (!r.ok) throw new Error("HTTP " + r.status);
    DB = await r.json();
  } catch (e) {
    root.append(h("div", { class: "err" }, h("h3", { style: "margin-top:0" }, "Couldn't load data.json"), h("p", {}, String(e)),
      h("p", { html: "If you opened this file by double-clicking it, the browser blocks loading <code>data.json</code>. From this folder run <code>python -m http.server 8000</code> and open <code>http://localhost:8000</code>. If <code>data.json</code> does not exist yet, run <code>python update.py</code> first." })));
    return;
  }
  try { const sj = await fetch("series.json", { cache: "no-store" }); if (sj.ok) { const cat = await sj.json(); if (Array.isArray(cat) && cat.length) DB.meta = cat; } } catch (e) { /* fall back to meta inside data.json */ }
  computeStats(); registerClientDerived(); await loadAnnotations(); loadOff(); loadWatch(); ST.annot = LS.get("annot", "1") !== "0";
  $("#demo").classList.toggle("hide", !DB.demo);
  const nStale = DB.meta.filter(m => vis(m) && (staleInfo(m.id) || {}).cls === "warn").length;
  $("#meta").textContent = "Data built " + DB.generated.replace("T", " ").slice(0, 16) + " UTC" + (nStale ? " · ⚠ " + nStale + " stale/failed" : " · all current");
  readHash();
  $$(".tab").forEach(t => t.addEventListener("click", () => { ST.tab = t.dataset.tab; if (ST.tab === "engines") ST.engine = null; ST.detail = null; setHash(); render(); }));
  $("#detail").addEventListener("click", e => { if (e.target.id === "detail") closeDetail(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && ST.detail) closeDetail(); });
  addEventListener("hashchange", () => { const prev = JSON.stringify([ST.tab, ST.detail]); ST.detail = null; readHash(); render(); });
  document.documentElement.dataset.theme = LS.get("theme", "dark");
  $("#theme").addEventListener("click", () => {
    const nx = document.documentElement.dataset.theme === "dark" ? "light" : "dark"; document.documentElement.dataset.theme = nx; LS.set("theme", nx); render();
  });
  render();
}
