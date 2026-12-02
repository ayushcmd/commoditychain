"""Read-only official release discovery and WPI candidate generation.

Run outside Render. Never mutate the production snapshot or publish a candidate.
"""
import argparse
import calendar
import datetime as dt
import json
import math
import re
from html.parser import HTMLParser
from pathlib import Path
from urllib.error import URLError
from urllib.parse import urljoin, urlsplit, parse_qs
from urllib.request import build_opener, HTTPRedirectHandler, Request
from xml.etree import ElementTree as ET
from zoneinfo import ZoneInfo

SNAPSHOT = Path(__file__).resolve().parents[1] / "data" / "india_snapshot.json"
PIB = "https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=1"
PPAC = "https://ppac.gov.in/retail-selling-price-rsp-of-petrol-diesel-and-domestic-lpg/rsp-of-petrol-and-diesel-in-metro-cities-since-16-6-2017"
RBI = "https://www.rbi.org.in/scripts/bs_pressreleasedisplay.aspx"
HOSTS = {"pib.gov.in", "ppac.gov.in", "rbi.org.in"}
MAX_BYTES = 4 * 1024 * 1024
MONTHS = {name.lower(): i for i, name in enumerate(calendar.month_name) if i}
MONTHS.update({name.lower(): i for i, name in enumerate(calendar.month_abbr) if i})


def official_url(url, family=None):
    try:
        u = urlsplit(url)
        host = (u.hostname or "").removeprefix("www.")
        return (u.scheme == "https" and host in HOSTS and
                (family is None or host == family) and not u.username and
                not u.password and u.port in (None, 443))
    except ValueError:
        return False


class SafeRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        family = (urlsplit(req.full_url).hostname or "").removeprefix("www.")
        if not official_url(newurl, family):
            raise ValueError("Unsafe source redirect")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def fetch(url):
    if not official_url(url):
        raise ValueError("Unapproved source")
    opener = build_opener(SafeRedirect())
    with opener.open(Request(url, headers={"User-Agent": "CommodityChain-release-review/1.0"}), timeout=12) as response:
        data = response.read(MAX_BYTES + 1)
        if len(data) > MAX_BYTES:
            raise ValueError("Oversized source response")
        return data.decode(response.headers.get_content_charset() or "utf-8", errors="replace")


def clean(s):
    return " ".join(s.split())


class Page(HTMLParser):
    def __init__(self, html):
        super().__init__(convert_charrefs=True)
        self.text, self.links, self.anchor = [], [], None
        self.skip = 0
        self.feed(html)
        self.close()

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style"):
            self.skip += 1
        if tag == "a" and not self.skip:
            self.anchor = (dict(attrs).get("href", ""), [])

    def handle_endtag(self, tag):
        if tag in ("script", "style") and self.skip:
            self.skip -= 1
        if tag == "a" and self.anchor:
            self.links.append((self.anchor[0], clean(" ".join(self.anchor[1]))))
            self.anchor = None

    def handle_data(self, data):
        if not self.skip:
            self.text.append(data)
            if self.anchor:
                self.anchor[1].append(data)


TOPICS = {
    "gdp_growth_pct": r"quarterly estimates of (?:gross domestic product|gdp)",
    "cpi_inflation_pct": r"consumer price index",
    "wpi_inflation_pct": r"wholesale price index",
    "trade_deficit_usd_bn": r"(?:india.s|indian) (?:total )?trade|merchandise trade",
}


def pib_candidates(xml):
    if re.search(r"<!\s*(?:DOCTYPE|ENTITY)", xml, re.I):
        raise ValueError("Unexpected XML declaration")
    root = ET.fromstring(xml)
    if root.tag.lower() != "rss" or root.find("channel") is None:
        raise ValueError("Not a PIB RSS channel")
    output = {key: [] for key in TOPICS}
    for item in root.findall("./channel/item"):
        title = clean(item.findtext("title", ""))
        link = urljoin(PIB, item.findtext("link", "").strip())
        u = urlsplit(link)
        if not official_url(link, "pib.gov.in") or not re.fullmatch(r"\d+", parse_qs(u.query).get("PRID", parse_qs(u.query).get("prid", [""]))[0]):
            continue
        for key, pattern in TOPICS.items():
            if re.search(pattern, title, re.I) and link not in output[key]:
                output[key].append(link)
    return {key: urls[:8] for key, urls in output.items()}


def ppac_candidates(html):
    links = set()
    for href, _ in Page(html).links:
        url = urljoin(PPAC, href)
        if official_url(url, "ppac.gov.in") and re.search(r"DailyPriceMSHSD_Metro_\d{2}\.\d{2}\.\d{4}\.pdf$", urlsplit(url).path, re.I):
            links.add(url)
    return sorted(links)[:8]


def rbi_candidates(html):
    links = set()
    for href, title in Page(html).links:
        url = urljoin(RBI, href)
        if official_url(url, "rbi.org.in") and re.search(r"weekly statistical supplement|foreign exchange reserves", title, re.I):
            links.add(url)
    return sorted(links)[:8]


def wpi_candidate(html, url, previous, today):
    """Only the specific all-India YoY headline and declared 2022-23 base.
    Reject ambiguity, old periods and future dates; review still required.
    """
    if not official_url(url, "pib.gov.in"):
        raise ValueError("Not an official PIB release")
    text = clean(" ".join(Page(html).text))
    if not re.search(r"Wholesale Price Index\s*\(Base Year 2022\s*[-–]\s*23\)", text, re.I):
        raise ValueError("WPI base year absent or changed")
    dates = set(re.findall(r"Posted On:\s*(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})", text, re.I))
    hits = set(re.findall(r"All India Wholesale Price Index\s*\(WPI\)\s*inflation for ([A-Za-z]+)\s+(\d{4})\s+is\s+(-?\d+(?:\.\d+)?)\s+per cent on year-on-year\s*\(YoY\)\s*basis", text, re.I))
    if len(dates) != 1 or len(hits) != 1:
        raise ValueError("Ambiguous release date or headline")
    day, month, year = dates.pop()
    m, y, raw = hits.pop()
    release = dt.date(int(year), MONTHS[month.lower()], int(day))
    month_num, year_num = MONTHS[m.lower()], int(y)
    observed = dt.date(year_num, month_num, calendar.monthrange(year_num, month_num)[1])
    value = float(raw)
    if not observed <= release <= today or not math.isfinite(value) or not -100 <= value <= 100:
        raise ValueError("Invalid observation")
    if observed <= dt.date.fromisoformat(previous["observedAt"]) or release <= dt.date.fromisoformat(previous["releaseDate"]):
        return None
    if not re.search(r"provisional", text, re.I):
        raise ValueError("Publication status unclear")
    next_month = observed + dt.timedelta(days=1)
    review = next_month + dt.timedelta(days=13)
    if review <= release:
        review = release + dt.timedelta(days=28)
    return {"value": value, "dataPeriod": f"{calendar.month_abbr[month_num]} {year_num} (provisional)",
            "observedAt": observed.isoformat(), "releaseDate": release.isoformat(),
            "reviewAfter": review.isoformat(), "source": "Ministry of Commerce and Industry",
            "url": url, "note": "WPI inflation, year on year, base 2022–23"}


def review(snapshot, today, get=fetch):
    report = {"checkedOn": today.isoformat(), "publication": "manual_review_required",
              "reviewDue": [], "sources": {}, "candidateUpdates": {}, "errors": {}}
    for key, entry in {"fuel": snapshot["fuel"], **snapshot["macro"]}.items():
        if today >= dt.date.fromisoformat(entry["reviewAfter"]):
            report["reviewDue"].append(key)
    for name, url, parse in (("PIB", PIB, pib_candidates), ("PPAC", PPAC, ppac_candidates), ("RBI", RBI, rbi_candidates)):
        try:
            report["sources"][name] = {"index": url, "candidates": parse(get(url))}
        except (ValueError, KeyError, OSError, URLError, ET.ParseError) as exc:
            report["errors"][name] = type(exc).__name__
            report["sources"][name] = {"index": url, "candidates": None}
    urls = report["sources"]["PIB"]["candidates"] or {}
    candidates = []
    for url in urls.get("wpi_inflation_pct", [])[:4]:
        try:
            item = wpi_candidate(get(url), url, snapshot["macro"]["wpi_inflation_pct"], today)
            if item:
                candidates.append(item)
        except (ValueError, KeyError, OSError, URLError) as exc:
            report["errors"]["WPI:" + url] = type(exc).__name__
    if candidates:
        newest = max((c["observedAt"], c["releaseDate"]) for c in candidates)
        winners = [c for c in candidates if (c["observedAt"], c["releaseDate"]) == newest]
        if len({c["value"] for c in winners}) == 1:
            report["candidateUpdates"]["wpi_inflation_pct"] = winners[0]
        else:
            report["errors"]["WPI"] = "ConflictingCandidates"
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    today = dt.datetime.now(ZoneInfo("Asia/Kolkata")).date()
    snapshot = json.loads(SNAPSHOT.read_text(encoding="utf-8"))
    report = review(snapshot, today)
    # Only a review artifact; no production snapshot update.
    if args.output.resolve() == SNAPSHOT.resolve():
        raise ValueError("Cannot overwrite the production snapshot")
    args.output.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print("Review-due entries:", len(report["reviewDue"]))
    print("Parsed update candidates:", len(report["candidateUpdates"]))
    print("Source/parse failures:", len(report["errors"]))
    if report["errors"]:
        print("::warning::One or more official sources could not be reviewed; see artifact.")


if __name__ == "__main__":
    main()
