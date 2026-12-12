#!/usr/bin/env python3
"""
Macro tracker updater.

Reads series.json (the 150-series catalog), downloads every series that has an
automated free source (FRED, Yahoo Finance, CFTC), applies transforms, computes
derived series, merges any values you typed into manual_data.csv, and writes
data.json for index.html.

Usage:
    python update.py                  # incremental update (recommended)
    python update.py --full           # download full history for all series
    python update.py us10y gold       # update only these series ids
    FRED_API_KEY=xxxx python update.py   # optional: use the official FRED API

No third-party packages required (Python 3.8+).

Safe by design: if a download fails, the previous data for that series is kept
and the failure is recorded in data.json -> status, so the dashboard can flag it.
Nothing is ever invented: series with no free feed stay empty until you add rows
to manual_data.csv.
"""
import bisect
import csv
import io
import json
import os
import sys
import time
import shutil
import subprocess
import urllib.parse
import urllib.request
from datetime import date, datetime, timezone, timedelta

HERE = os.path.dirname(os.path.abspath(__file__))
SERIES_FILE = os.path.join(HERE, "series.json")
DATA_FILE = os.path.join(HERE, "data.json")
MANUAL_FILE = os.path.join(HERE, "manual_data.csv")
UA = "Mozilla/5.0 (compatible; macro-tracker/2.0)"
EPOCH = date(1970, 1, 1)


def day_num(iso):
    y, m, d = (int(x) for x in iso[:10].split("-"))
    return (date(y, m, d) - EPOCH).days


def num_to_iso(n):
    return date.fromordinal(EPOCH.toordinal() + n).isoformat()


def http_get(url, tries=1, timeout=15):
    """Download using Windows curl (tested on this PC) with urllib as fallback."""
    curl = shutil.which("curl.exe") or shutil.which("curl")
    last = None
    for i in range(tries):
        try:
            if curl:
                # curl follows redirects and returns the response body as bytes.
                # --fail makes HTTP errors visible instead of saving an error page.
                result = subprocess.run(
                    [curl, "-L", "--fail", "--silent", "--show-error",
                     "--connect-timeout", "8", "--max-time", str(timeout),
                     "-A", UA, url],
                    stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                    timeout=timeout + 5, check=False
                )
                if result.returncode == 0 and result.stdout:
                    return result.stdout
                detail = result.stderr.decode("utf-8", errors="replace").strip()
                last = RuntimeError(detail or f"curl exited with code {result.returncode}")
            else:
                req = urllib.request.Request(url, headers={"User-Agent": UA})
                with urllib.request.urlopen(req, timeout=timeout) as r:
                    return r.read()
        except Exception as e:  # noqa: BLE001
            last = e
        if i < tries - 1:
            delay = (2, 5, 10)[min(i, 2)]
            print(f"      retry {i + 1}/{tries - 1} after {type(last).__name__}; waiting {delay}s", flush=True)
            time.sleep(delay)
    raise RuntimeError(f"Download failed after {tries} attempts: {last}")


def incremental_start(series, previous, full=False):
    """Choose a short overlapping window instead of redownloading all history."""
    if full or not previous or not previous.get("t"):
        return series["start"]
    last_day = num_to_iso(max(previous["t"]))
    source = series["source"]
    if source == "yahoo":
        overlap_days = 30
    elif source == "cftc":
        overlap_days = 120
    elif source == "fred":
        # YoY needs a year of raw history to calculate the newest transformed
        # observations. Other FRED series need only a modest revision window.
        tr = series.get("transform") or ""
        overlap_days = 450 if tr == "yoy" else 240 if tr.startswith("diff") else 180
    else:
        overlap_days = 180
    recent = (date.fromisoformat(last_day) - timedelta(days=overlap_days)).isoformat()
    return max(series["start"], recent)


def merge_points(previous, new_points):
    """Merge by date; fresh overlapping observations replace older revisions."""
    merged = {}
    if previous and previous.get("t") and previous.get("v"):
        for t, v in zip(previous["t"], previous["v"]):
            merged[num_to_iso(t)] = v
    for d, v in new_points:
        merged[d[:10]] = v
    rows = sorted(merged.items())
    return {"t": [day_num(d) for d, _ in rows],
            "v": [round(float(v), 6) for _, v in rows]}


# ----------------------------- fetchers -----------------------------
def fetch_fred(code, start):
    key = os.environ.get("FRED_API_KEY")
    pts = []
    if key:
        q = urllib.parse.urlencode({"series_id": code, "api_key": key, "file_type": "json", "observation_start": start})
        j = json.loads(http_get("https://api.stlouisfed.org/fred/series/observations?" + q))
        for o in j.get("observations", []):
            if o["value"] not in (".", ""):
                pts.append((o["date"], float(o["value"])))
    else:
        q = urllib.parse.urlencode({"id": code, "cosd": start})
        txt = http_get("https://fred.stlouisfed.org/graph/fredgraph.csv?" + q).decode("utf-8")
        rd = csv.reader(io.StringIO(txt))
        next(rd, None)
        for row in rd:
            if len(row) >= 2 and row[1] not in (".", ""):
                try:
                    pts.append((row[0], float(row[1])))
                except ValueError:
                    pass
    return pts


def fetch_yahoo(code, start):
    p1 = int(datetime.strptime(start, "%Y-%m-%d").replace(tzinfo=timezone.utc).timestamp())
    p2 = int(time.time()) + 86400
    url = ("https://query1.finance.yahoo.com/v8/finance/chart/" + urllib.parse.quote(code) +
           f"?period1={p1}&period2={p2}&interval=1d&events=history")
    j = json.loads(http_get(url))
    res = j["chart"]["result"][0]
    out = {}
    for t, c in zip(res["timestamp"], res["indicators"]["quote"][0]["close"]):
        if c is not None:
            out[datetime.fromtimestamp(t, tz=timezone.utc).strftime("%Y-%m-%d")] = float(c)
    return sorted(out.items())


def fetch_cftc(code, start):
    """Net non-commercial (speculative) futures position, CFTC legacy futures-only report.
    NOTE: field names follow the public Socrata dataset 6dca-aqww; not live-tested at build time."""
    q = urllib.parse.urlencode({
        "$select": "report_date_as_yyyy_mm_dd,noncomm_positions_long_all,noncomm_positions_short_all",
        "$where": f"cftc_contract_market_code='{code}' AND report_date_as_yyyy_mm_dd >= '{start}T00:00:00.000'",
        "$order": "report_date_as_yyyy_mm_dd",
        "$limit": "50000"})
    rows = json.loads(http_get("https://publicreporting.cftc.gov/resource/6dca-aqww.json?" + q))
    pts = {}
    for r in rows:
        try:
            pts[r["report_date_as_yyyy_mm_dd"][:10]] = float(r["noncomm_positions_long_all"]) - float(r["noncomm_positions_short_all"])
        except (KeyError, ValueError, TypeError):
            continue
    return sorted(pts.items())


# ----------------------------- transforms -----------------------------
def transform(pts, tr):
    if not tr:
        return pts
    t = [day_num(d) for d, _ in pts]
    v = [x for _, x in pts]
    out = []
    if tr == "yoy":
        for i in range(len(t)):
            target = t[i] - 365
            j = bisect.bisect_right(t, target + 20) - 1   # nearest observation on/before target (+20d tolerance)
            if j < 0 or abs(t[j] - target) > 45 or v[j] == 0:
                continue
            out.append((pts[i][0], (v[i] / v[j] - 1) * 100))
    elif tr.startswith("diff"):
        n = int(tr[4:] or 1)
        for i in range(n, len(t)):
            out.append((pts[i][0], v[i] - v[i - n]))
    else:
        raise RuntimeError("unknown transform " + tr)
    return out


def derive(spec, store):
    a, b = store.get(spec["a"]), store.get(spec["b"])
    if not a or not b:
        raise RuntimeError("inputs missing for derived series (" + spec["a"] + ", " + spec["b"] + ")")
    bm = dict(zip(b["t"], b["v"]))
    sc, bs = spec.get("scale", 1), spec.get("bscale", 1)
    t, v = [], []
    for ti, vi in zip(a["t"], a["v"]):
        if ti in bm:
            bv = bm[ti] * bs
            if spec["op"] == "ratio":
                if bv == 0:
                    continue
                t.append(ti); v.append(vi / bv * sc)
            else:
                t.append(ti); v.append((vi - bv) * sc)
    if not t:
        raise RuntimeError("no overlapping dates between inputs")
    return t, v


def load_manual():
    out = {}
    if not os.path.exists(MANUAL_FILE):
        return out
    with open(MANUAL_FILE, encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            try:
                sid = (row.get("series_id") or "").strip()
                d = (row.get("date") or "").strip()
                val = float((row.get("value") or "").replace(",", ""))
                if sid and d:
                    day_num(d)
                    out.setdefault(sid, {})[d[:10]] = val
            except Exception:  # noqa: BLE001
                continue
    return out


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("-")]
    only = set(args)
    full = "--full" in sys.argv[1:]
    series = json.load(open(SERIES_FILE, encoding="utf-8"))
    old = {}
    if os.path.exists(DATA_FILE):
        try:
            old = json.load(open(DATA_FILE, encoding="utf-8"))
        except Exception:  # noqa: BLE001
            old = {}
    data = old.get("data", {}) if not old.get("demo") else {}
    status = old.get("status", {}) if not old.get("demo") else {}
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    manual = load_manual()

    fails = ok = 0
    for s in series:
        src = s["source"]
        if src == "derived" or (only and s["id"] not in only):
            continue
        sid = s["id"]
        try:
            if src == "manual":
                rows = manual.get(s["code"]) or manual.get(sid)
                if not rows:
                    data.pop(sid, None)
                    status[sid] = {"ok": None, "checked": now, "nodata": True}
                    continue
                pts = sorted(rows.items())
            else:
                previous = data.get(sid)
                start = incremental_start(s, previous, full=full)
                if src == "fred":
                    pts = fetch_fred(s["code"], start)
                elif src == "yahoo":
                    pts = fetch_yahoo(s["code"], start)
                elif src == "cftc":
                    pts = fetch_cftc(s["code"], start)
                else:
                    raise RuntimeError("unknown source " + src)
            if not pts:
                raise RuntimeError("no observations returned")
            if src == "fred":
                pts = transform(pts, s.get("transform"))
                if s.get("scale"):
                    pts = [(d, v * s["scale"]) for d, v in pts]
                if not pts:
                    raise RuntimeError("no observations after transform")
            previous = data.get(sid)
            data[sid] = merge_points(previous, pts)
            last_date = num_to_iso(data[sid]["t"][-1])
            status[sid] = {"ok": True, "checked": now, "last": last_date,
                           "n": len(data[sid]["t"]), "mode": "full" if full else "incremental"}
            ok += 1
            print(f"ok    {sid:<14} {src:<6} {s['code']:<18} total={len(data[sid]['t'])} last={last_date}", flush=True)
        except Exception as e:  # noqa: BLE001
            fails += 1
            status[sid] = {**status.get(sid, {}), "ok": False, "checked": now, "error": str(e)[:200]}
            print(f"FAIL  {sid:<14} {src:<6} {s['code']:<18} {e}", flush=True)
        if src in ("fred", "yahoo", "cftc"):
            time.sleep(0.10)

    for s in series:
        if s["source"] != "derived":
            continue
        d = s["derived"]
        if only and s["id"] not in only and not only.intersection({d["a"], d["b"]}):
            continue
        sid = s["id"]
        try:
            t, v = derive(d, data)
            data[sid] = {"t": t, "v": [round(x, 6) for x in v]}
            status[sid] = {"ok": True, "checked": now, "last": num_to_iso(t[-1]), "n": len(t)}
            ok += 1
            print(f"ok    {sid:<14} derived", flush=True)
        except Exception as e:  # noqa: BLE001
            fails += 1
            data.pop(sid, None)
            status[sid] = {"ok": False, "checked": now, "error": str(e)[:200]}
            print(f"FAIL  {sid:<14} derived {e}", flush=True)

    out = {"generated": now, "demo": False, "meta": series, "status": status, "data": data}
    # Atomic replacement: a crash during writing cannot leave a truncated data.json.
    tmp_file = DATA_FILE + ".tmp"
    with open(tmp_file, "w", encoding="utf-8") as f:
        json.dump(out, f, separators=(",", ":"))
    os.replace(tmp_file, DATA_FILE)
    n_manual = sum(1 for x in status.values() if x.get("nodata"))
    print(f"\nWrote {DATA_FILE} ({os.path.getsize(DATA_FILE)/1e6:.1f} MB): {ok} updated, {fails} failed, "
          f"{n_manual} manual series still have no rows in manual_data.csv.", flush=True)
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
