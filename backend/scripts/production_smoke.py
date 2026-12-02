"""Manual, bounded production smoke test. No keepalive or deployment actions."""
import argparse
import asyncio
import csv
import io
import json
import math
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

import httpx
import websockets

BASE = "https://commoditychain-1xwi.onrender.com"
ORIGIN = "https://commoditychain.vercel.app"
WS = "wss://commoditychain-1xwi.onrender.com/ws/prices"
UNITS = {
    "crude-wti": "per barrel", "crude-brent": "per barrel",
    "natural-gas": "per MMBtu", "gold": "per troy oz",
    "silver": "per troy oz", "copper": "per lb",
    "aluminium": "per metric tonne", "platinum": "per troy oz",
}
STATUSES = ("provider", "stale", "unavailable")


class CheckError(Exception):
    """Only fixed, safe diagnostic messages; never upstream bodies."""


def require(condition, message):
    if not condition:
        raise CheckError(message)


def finite(v):
    return type(v) in (float, int) and math.isfinite(v)


def timestamp(v):
    if not isinstance(v, str):
        return False
    try:
        return datetime.fromisoformat(v.replace("Z", "+00:00")).tzinfo is not None
    except ValueError:
        return False


def quote_counts(data):
    require(isinstance(data, list) and len(data) == len(UNITS), "Expected eight quote records")
    counts = dict.fromkeys(STATUSES, 0)
    seen = set()
    for q in data:
        require(isinstance(q, dict), "Invalid quote record")
        cid = q.get("id")
        require(cid in UNITS and cid not in seen, "Unexpected or duplicate commodity")
        seen.add(cid)
        require(q.get("unit") == UNITS[cid] and q.get("currency") == "USD", "Incorrect quote unit or currency")
        require(q.get("isSimulated") is False, "Simulated or missing provenance flag")
        status = q.get("dataStatus")
        require(status in STATUSES, "Invalid quote status")
        counts[status] += 1
        require(q.get("isStale") is (status == "stale"), "Inconsistent stale flag")
        require(isinstance(q.get("history"), list), "Invalid price history")
        if status == "unavailable":
            require(q.get("price") is None and q.get("source") is None and not q["history"],
                    "Unavailable quote contains price or history")
        else:
            require(q.get("source") == "yahoo_finance" and finite(q.get("price")) and
                    timestamp(q.get("sourceTimestamp")) and timestamp(q.get("fetchedAt")),
                    "Missing observed quote provenance")
            require(all(isinstance(p, dict) and isinstance(p.get("timestamp"), str) and finite(p.get("price"))
                        for p in q["history"]), "Invalid observed history")
    require(counts["provider"] + counts["stale"] > 0, "No genuine quote available")
    return counts


def readiness(data, code):
    m = data.get("marketData", {})
    require(m.get("configured") == len(UNITS) and data.get("provider", {}).get("name") == "yahoo_finance",
            "Unexpected readiness schema")
    counts = [m.get(k) for k in STATUSES]
    require(all(type(v) is int and v >= 0 for v in counts) and sum(counts) == len(UNITS),
            "Invalid readiness counts")
    usable = m.get("usableQuotes")
    require(type(usable) is int and 0 <= usable <= counts[0] + counts[1], "Invalid usable quote count")
    require(code == (200 if usable else 503), "Readiness status/code mismatch")
    require(data.get("status") in ("ready", "degraded", "warming", "unavailable"), "Unknown readiness state")
    return usable, dict(zip(STATUSES, counts))


def fx_summary(data):
    require(data.get("isFallback") is False and data.get("status") in STATUSES, "Invalid FX provenance")
    require(data["status"] != "unavailable", "FX provider unavailable")
    rates = data.get("rates", {})
    require(data.get("source") == "exchangerate-api" and timestamp(data.get("observedAt")) and
            timestamp(data.get("fetchedAt")) and rates.get("USD") == 1 and
            all(finite(rates.get(k)) and rates[k] > 0 for k in
                ("USD", "INR", "EUR", "GBP", "JPY", "AUD", "CAD", "CNY", "SGD", "AED")),
            "Invalid FX observations")
    return {"status": data["status"], "observedAt": data["observedAt"]}


def export_summary(response, fmt):
    mime = response.headers.get("content-type", "").split(";")[0].strip()
    require("attachment" in response.headers.get("content-disposition", "").lower(), "Missing attachment header")
    if fmt == "csv":
        require(mime == "text/csv", "Unexpected CSV content type")
        rows = list(csv.DictReader(io.StringIO(response.text)))
        require(rows and {"date", "price", "currency", "commodity", "unit", "source",
                          "dataStatus", "isSimulated"}.issubset(rows[0]), "Invalid CSV export")
        require(all(r["isSimulated"] == "False" and r["currency"] == "USD" and r["unit"] == "per barrel"
                    for r in rows), "Invalid CSV provenance or units")
        return {"rows": len(rows)}
    require(mime == "application/json", "Unexpected JSON content type")
    d = response.json()
    require(d.get("commodity") == "Crude Oil WTI" and d.get("unit") == "per barrel" and
            d.get("currency") == "USD" and d.get("isSimulated") is False and
            d.get("dataStatus") in STATUSES and timestamp(d.get("exported_at")) and
            isinstance(d.get("history"), list), "Invalid JSON export")
    return {"historyPoints": len(d["history"]), "status": d["dataStatus"]}


def observed_meta(m):
    require(isinstance(m, dict) and m.get("modelled") is False and
            m.get("status") in ("published", "review_due"), "Missing published observation metadata")
    require(all(isinstance(m.get(k), str) and m[k] for k in
                ("source", "observedAt", "releaseDate", "reviewAfter", "url")), "Missing source or dates")
    require(urlsplit(m["url"]).scheme == "https" and
            (urlsplit(m["url"]).hostname or "").removeprefix("www.") in
            ("ppac.gov.in", "pib.gov.in", "rbi.org.in"), "Unexpected official source")


async def run(include_analyst=False, client=None):
    report = {"checkedAt": datetime.now(timezone.utc).isoformat(), "backend": BASE,
              "checks": [], "notes": ["First request latency is not proof of a cold start.",
                                      "This is a point-in-time API test, not browser or sustained uptime verification."]}

    async def record(name, action):
        started = time.monotonic()
        try:
            details = await action()
            row = {"name": name, "status": "pass", "details": details}
        except CheckError as exc:
            row = {"name": name, "status": "fail", "reason": str(exc)}
        except Exception as exc:
            row = {"name": name, "status": "fail", "reason": type(exc).__name__}
        row["seconds"] = round(time.monotonic() - started, 2)
        report["checks"].append(row)
        print(f'{row["status"].upper()} {name} ({row["seconds"]}s)', flush=True)
        return row["status"] == "pass"

    async def execute(http):
        async def request(path, allowed=(200,), deadline=20, method="GET", **kwargs):
            async with asyncio.timeout(deadline):
                response = await http.request(method, BASE + path, timeout=deadline, **kwargs)
            require(response.status_code in allowed, "Unexpected HTTP status " + str(response.status_code))
            return response

        async def get(path, **kwargs):
            response = await request(path, **kwargs)
            require(response.headers.get("content-type", "").split(";")[0].strip() == "application/json",
                    "Expected JSON response")
            return response.json(), response

        async def health():
            data, _ = await get("/api/health", deadline=120)
            require(data.get("status") == "ok", "Liveness not OK")
            return {"status": "ok"}

        if not await record("health", health):
            report["notes"].append("Other checks skipped because liveness failed.")
            return

        async def cors():
            _, response = await get("/api/health", headers={"Origin": ORIGIN})
            require(response.headers.get("access-control-allow-origin") == ORIGIN, "Production CORS origin not allowed exactly")
            preflight = await request("/api/analyst", method="OPTIONS", headers={
                "Origin": ORIGIN, "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "content-type"})
            require(preflight.headers.get("access-control-allow-origin") == ORIGIN and
                    "POST" in preflight.headers.get("access-control-allow-methods", ""),
                    "Analyst preflight failed")
            denied = await request("/api/health", headers={"Origin": "https://not-allowed.example"})
            require(not denied.headers.get("access-control-allow-origin"), "Unapproved HTTP origin allowed")
            return {"origin": ORIGIN, "preflight": "pass", "unapprovedOrigin": "denied"}

        async def ready():
            for attempt in range(8):
                d, response = await get("/api/ready", allowed=(200, 503), deadline=8)
                usable, counts = readiness(d, response.status_code)
                if usable:
                    return {"status": d["status"], "usableQuotes": usable, "counts": counts,
                            "cooldownSeconds": d["provider"].get("cooldownSeconds")}
                if attempt < 7 and d["status"] == "warming":
                    await asyncio.sleep(6)
                else:
                    break
            raise CheckError("No usable quotes after bounded readiness check")

        async def prices():
            d, _ = await get("/api/prices")
            return quote_counts(d)

        async def socket():
            results = []
            # Two sequential handshakes, each with a bounded first snapshot.
            for _ in range(2):
                async with asyncio.timeout(25):
                    async with websockets.connect(WS, origin=ORIGIN, open_timeout=12,
                                                  close_timeout=2, max_size=2**20) as ws:
                        results.append(quote_counts(json.loads(await ws.recv())))
            return {"initial": results[0], "reconnect": results[1]}

        async def fx():
            d, _ = await get("/api/rates")
            return fx_summary(d)

        async def india():
            d, _ = await get("/api/india/macro")
            require(d.get("schemaVersion") == 2 and isinstance(d.get("macro"), dict) and d["macro"],
                    "India macro snapshot unavailable or legacy")
            for key, value in d["macro"].items():
                require(finite(value), "Invalid macro value")
                observed_meta(d["metric_metadata"][key])
            f, _ = await get("/api/india/prices")
            require(f.get("schemaVersion") == 2 and f.get("scenario", {}).get("modelled") is True and
                    isinstance(f.get("cities"), list) and f["cities"], "Fuel snapshot unavailable or legacy")
            for city in f["cities"]:
                observed_meta(city)
                require(all(finite(city.get(k)) and city[k] > 0 for k in ("petrol", "diesel")), "Invalid retail observation")
            return {"macroMetrics": len(d["macro"]), "fuelCities": len(f["cities"]),
                    "fuelStatus": f.get("fuelStatus"),
                    "reviewDueMetrics": [k for k in d["macro"] if d["metric_metadata"][k]["status"] == "review_due"]}

        async def correlation():
            d, _ = await get("/api/correlation")
            require(d.get("method") == "aligned_daily_simple_returns" and d.get("minSamples") == 5,
                    "Legacy correlation method")
            ids, matrix = d.get("ids"), d.get("matrix")
            require(isinstance(ids, list) and ids and isinstance(matrix, list) and len(matrix) == len(ids)**2,
                    "Invalid or unavailable correlation matrix")
            for cell in matrix:
                value, samples = cell.get("corr"), cell.get("samples")
                require(type(samples) is int and samples >= 0 and
                        (value is None or (finite(value) and abs(value) <= 1 and samples >= 5)),
                        "Invalid return correlation")
            return {"markets": len(ids), "calculatedCells": sum(c["corr"] is not None for c in matrix)}

        async def export(fmt):
            r = await request("/api/export/crude-wti?format=" + fmt)
            return export_summary(r, fmt)

        async def news():
            d, _ = await get("/api/news?commodity=all&limit=1")
            require(d.get("status") in ("provider", "stale") and d.get("source") == "newsapi" and
                    timestamp(d.get("fetchedAt")) and isinstance(d.get("articles"), list),
                    "News provider unavailable or invalid")
            return {"status": d["status"], "articleCount": len(d["articles"])}

        async def analyst():
            d, _ = await get("/api/analyst", method="POST", deadline=40,
                             json={"question": "Explain the difference between WTI and Brent in two sentences.",
                                   "persona": "normal"})
            require(isinstance(d.get("answer"), str) and d["answer"].strip() and
                    d.get("model") in ("openai/gpt-oss-120b", "openai/gpt-oss-20b") and
                    d.get("live_context_used") is False, "Invalid analyst answer or model")
            return {"model": d["model"], "providerContext": d.get("provider_context_used") is True}

        for name, check in (("HTTP CORS", cors), ("readiness", ready), ("REST quotes", prices),
                            ("WebSocket initial/reconnect", socket), ("FX", fx), ("India snapshots", india),
                            ("correlation", correlation), ("CSV export", lambda: export("csv")),
                            ("JSON export", lambda: export("json")), ("news", news)):
            await record(name, check)
        if include_analyst:
            await record("AI Analyst (one request)", analyst)
        else:
            report["checks"].append({"name": "AI Analyst", "status": "skipped",
                                     "reason": "Opt in to consume one provider request"})

    if client is None:
        async with httpx.AsyncClient(follow_redirects=False) as http:
            await execute(http)
    else:
        await execute(client)
    report["passed"] = all(c["status"] != "fail" for c in report["checks"])
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--include-analyst", action="store_true")
    args = parser.parse_args()
    report = asyncio.run(run(args.include_analyst))
    args.output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    raise SystemExit(0 if report["passed"] else 1)


if __name__ == "__main__":
    main()
