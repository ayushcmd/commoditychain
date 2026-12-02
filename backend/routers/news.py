"""NewsAPI headlines with explicit availability and bounded, per-filter caching."""
import asyncio
import hashlib
import logging
import os
import re
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from urllib.parse import urlsplit

import httpx
from fastapi import APIRouter, HTTPException, Query

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["news"])

COMMODITY_QUERIES = {
    "all": '"commodity prices" OR "crude oil" OR "gold prices" OR "silver prices" OR "natural gas" OR "copper prices" OR "aluminium prices" OR "platinum prices"',
    "crude-wti": '"crude oil" AND (WTI OR prices)',
    "crude-brent": '"brent crude" OR "brent oil"',
    "natural-gas": '"natural gas" AND (prices OR energy)',
    "gold": '"gold prices" OR "gold futures"',
    "silver": '"silver prices" OR "silver futures"',
    "copper": '"copper prices" OR "copper futures"',
    "aluminium": '"aluminium prices" OR "aluminum prices"',
    "platinum": '"platinum prices" OR "platinum futures"',
}
# Nine filters x eight refreshes per day = 72 calls/day per continuously running
# process when healthy, below a nominal 100/day quota. Not a distributed quota.
CACHE_TTL = timedelta(hours=3)
MAX_STALE = timedelta(hours=48)
NEWS_WINDOW = timedelta(days=7)
FAILURE_TTL = timedelta(minutes=15)
RATE_LIMIT_TTL = timedelta(hours=1)
REQUEST_TIMEOUT = 10
PAGE_SIZE = 30


@dataclass
class CacheEntry:
    articles: list[dict]
    fetched_at: datetime


_cache: dict[str, CacheEntry] = {}
_failures: dict[str, tuple[datetime, str]] = {}
_locks = {key: asyncio.Lock() for key in COMMODITY_QUERIES}
_rate_limited_until: datetime | None = None


def _now() -> datetime:
    return datetime.now(timezone.utc)


class NewsFailure(Exception):
    def __init__(self, reason: str, retry_after: int | None = None):
        super().__init__(reason)
        self.reason = reason
        self.retry_after = retry_after


def _article(raw, commodity: str, now: datetime) -> dict | None:
    if not isinstance(raw, dict):
        return None
    title, url, published = (raw.get(k) for k in ("title", "url", "publishedAt"))
    publisher = raw.get("source")
    source = publisher.get("name") if isinstance(publisher, dict) else None
    if not all(isinstance(v, str) and v.strip() for v in (title, url, published, source)):
        return None
    if any(v.strip().lower() in ("[removed]", "removed") for v in (title, source)):
        return None
    try:
        link = urlsplit(url)
        if (link.scheme not in ("http", "https") or not link.hostname
                or link.username or link.password or not link.path.strip("/")
                or any(ch.isspace() for ch in url)):
            return None
        stamp = datetime.fromisoformat(published.replace("Z", "+00:00"))
        if stamp.tzinfo is None:
            return None
        stamp = stamp.astimezone(timezone.utc)
        if stamp > now or stamp < now - NEWS_WINDOW:
            return None
    except (ValueError, OverflowError):
        return None
    description = raw.get("description")
    return {
        "id": hashlib.sha256(url.encode()).hexdigest(),
        "title": title.strip(),
        "source": source.strip(),
        "url": url,
        "publishedAt": stamp.isoformat(),
        "commodity": commodity,
        "description": description.strip() if isinstance(description, str) else "",
    }


# Lexical relevance over provider title/description, not editorial verification.
_TOPIC = {
    "crude-wti": r"\b(?:crude oil|wti|west texas intermediate)\b",
    "crude-brent": r"\b(?:brent|crude oil)\b",
    "natural-gas": r"\b(?:natural gas|lng|henry hub)\b",
    "gold": r"\bgold\b",
    "silver": r"\bsilver\b",
    "copper": r"\bcopper\b",
    "aluminium": r"\b(?:aluminium|aluminum)\b",
    "platinum": r"\bplatinum\b",
}
_MARKET = re.compile(r"\b(?:price[s]?|futures?|spot|bullion|supply|demand|inventor(?:y|ies)|stockpiles?|production|exports?|imports?|output|barrel[s]?|commodity|commodities|market[s]?|opec|refiner(?:y|ies))\b", re.I)


def _relevant(article, commodity):
    text = article["title"] + " " + article["description"]
    patterns = _TOPIC.values() if commodity == "all" else (_TOPIC[commodity],)
    return bool(_MARKET.search(text) and any(re.search(p, text, re.I) for p in patterns))


def _retry_seconds(value: str | None) -> int | None:
    if not value:
        return None
    try:
        return max(0, int(value))
    except ValueError:
        try:
            from email.utils import parsedate_to_datetime
            stamp = parsedate_to_datetime(value)
            return max(0, int((stamp - _now()).total_seconds()))
        except (TypeError, ValueError, OverflowError):
            return None


async def _fetch_newsapi(commodity: str, key: str) -> list[dict]:
    now = _now()
    params = {
        "q": COMMODITY_QUERIES[commodity],
        "sortBy": "publishedAt",
        "language": "en",
        "pageSize": PAGE_SIZE,
        "from": (now - NEWS_WINDOW).isoformat(),
    }
    try:
        async with httpx.AsyncClient(timeout=8, follow_redirects=False) as client:
            response = await asyncio.wait_for(
                client.get("https://newsapi.org/v2/everything", params=params,
                           headers={"X-Api-Key": key}), timeout=REQUEST_TIMEOUT
            )
        if response.status_code == 429:
            raise NewsFailure("rate_limited", _retry_seconds(response.headers.get("Retry-After")))
        if response.status_code in (401, 403):
            raise NewsFailure("provider_access_denied")
        response.raise_for_status()
        payload = response.json()
    except (asyncio.TimeoutError, httpx.TimeoutException):
        raise NewsFailure("timeout") from None
    except (httpx.HTTPError, ValueError):
        raise NewsFailure("provider_error") from None
    if not isinstance(payload, dict):
        raise NewsFailure("invalid_response")
    if payload.get("status") != "ok":
        if payload.get("code") in ("rateLimited", "apiKeyExhausted"):
            raise NewsFailure("rate_limited")
        if payload.get("code") in ("apiKeyInvalid", "apiKeyDisabled", "apiKeyMissing"):
            raise NewsFailure("provider_access_denied")
        raise NewsFailure("provider_error")
    raw_articles = payload.get("articles")
    if not isinstance(raw_articles, list):
        raise NewsFailure("invalid_response")
    articles = {}
    valid_count = 0
    for raw in raw_articles:
        article = _article(raw, commodity, now)
        if article is not None:
            valid_count += 1
            if _relevant(article, commodity):
                articles.setdefault(article["id"], article)
    if raw_articles and not valid_count:
        raise NewsFailure("no_valid_articles")
    return sorted(articles.values(), key=lambda a: a["publishedAt"], reverse=True)


def _feed(commodity: str, limit: int, now: datetime, reason: str | None = None) -> dict:
    entry = _cache.get(commodity)
    if entry and now - entry.fetched_at <= MAX_STALE:
        # Do not present articles that have aged out of the publication window.
        articles = [a for a in entry.articles
                    if datetime.fromisoformat(a["publishedAt"]) >= now - NEWS_WINDOW]
        return {
            "commodity": commodity, "source": "newsapi",
            "status": "stale" if reason else "provider",
            "reason": reason, "fetchedAt": entry.fetched_at.isoformat(),
            "articles": articles[:limit],
        }
    return {
        "commodity": commodity, "source": None, "status": "unavailable",
        "reason": reason or "provider_error", "fetchedAt": None, "articles": [],
    }


@router.get("/news")
async def get_news(
    commodity: str = Query(default="all"),
    limit: int = Query(default=12, ge=1, le=30),
):
    global _rate_limited_until
    if commodity not in COMMODITY_QUERIES:
        raise HTTPException(status_code=422, detail="Unsupported commodity filter")
    # Read after dotenv initialization; never include the key in responses/logs.
    key = os.getenv("NEWS_API_KEY", "").strip()
    async with _locks[commodity]:
        now = _now()
        if not key:
            return _feed(commodity, limit, now, "not_configured")
        entry = _cache.get(commodity)
        if entry and now - entry.fetched_at < CACHE_TTL:
            return _feed(commodity, limit, now)
        if _rate_limited_until and now < _rate_limited_until:
            return _feed(commodity, limit, now, "rate_limited")
        failure = _failures.get(commodity)
        if failure and now < failure[0]:
            return _feed(commodity, limit, now, failure[1])
        try:
            articles = await _fetch_newsapi(commodity, key)
        except NewsFailure as exc:
            now = _now()
            cooldown = FAILURE_TTL
            if exc.reason == "rate_limited":
                # Respect Retry-After, with a one-hour minimum and a safe upper bound.
                cooldown = max(RATE_LIMIT_TTL, timedelta(seconds=min(exc.retry_after or 0, 86400)))
                _rate_limited_until = now + cooldown
            _failures[commodity] = (now + cooldown, exc.reason)
            logger.warning("NewsAPI unavailable for %s: %s", commodity, exc.reason)
            return _feed(commodity, limit, now, exc.reason)
        now = _now()
        _cache[commodity] = CacheEntry(articles, now)
        _failures.pop(commodity, None)
        return _feed(commodity, limit, now)
