import { API_BASE_URL } from "@/lib/constants";
import { CommodityQuote, NewsArticle, NewsFeed, FxFeed } from "@/types";

const BASE = API_BASE_URL;

async function get<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(`${BASE}${path}`, { next: { revalidate: 0 }, signal });
  if (!res.ok) throw new Error(`API ${res.status}: ${path}`);
  return res.json() as Promise<T>;
}

const NEWS_REASONS = ["not_configured", "rate_limited", "timeout", "provider_access_denied",
  "provider_error", "invalid_response", "no_valid_articles"];

function isArticle(value: unknown, commodity: string): value is NewsArticle {
  if (!value || typeof value !== "object") return false;
  const a = value as Record<string, unknown>;
  if (typeof a.id !== "string" || !a.id || typeof a.title !== "string" || !a.title.trim() ||
      typeof a.source !== "string" || !a.source.trim() || typeof a.url !== "string" ||
      typeof a.publishedAt !== "string" || !Number.isFinite(Date.parse(a.publishedAt)) ||
      Date.parse(a.publishedAt) > Date.now() + 5 * 60 * 1000 ||
      a.commodity !== commodity || typeof a.description !== "string") return false;
  try {
    const url = new URL(a.url);
    return ["http:", "https:"].includes(url.protocol) && !!url.hostname &&
      !url.username && !url.password && url.pathname.replace(/\//g, "").length > 0;
  } catch {
    return false;
  }
}

function parseNewsFeed(value: unknown, commodity: string): NewsFeed {
  // Older backends returned unmarked arrays, including hardcoded headlines.
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Unverified news response");
  const f = value as Record<string, unknown>;
  if (f.commodity !== commodity || !Array.isArray(f.articles) ||
      !f.articles.every(a => isArticle(a, commodity))) throw new Error("Invalid news response");
  const knownReason = typeof f.reason === "string" && NEWS_REASONS.includes(f.reason);
  if (f.status === "unavailable") {
    if (f.source !== null || f.fetchedAt !== null || f.articles.length || !knownReason)
      throw new Error("Invalid unavailable news response");
  } else if ((f.status !== "provider" && f.status !== "stale") || f.source !== "newsapi" ||
      typeof f.fetchedAt !== "string" || !Number.isFinite(Date.parse(f.fetchedAt)) ||
      (f.status === "provider" ? f.reason !== null : !knownReason)) {
    throw new Error("Invalid news provenance");
  }
  return value as NewsFeed;
}

export const api = {
  getPrices:      (signal?: AbortSignal) => get<CommodityQuote[]>("/api/prices", signal),
  getCommodity:   (id: string)  => get<CommodityQuote>(`/api/prices/${id}`),
  getTicker:      ()            => get<Pick<CommodityQuote, "id" | "name" | "price" | "changePercent" | "currency" | "source" | "sourceTimestamp" | "fetchedAt" | "dataStatus" | "isStale" | "isSimulated">[]>("/api/ticker"),
  getNews:        async (commodity = "all", signal?: AbortSignal) =>
    parseNewsFeed(await get<unknown>(`/api/news?commodity=${encodeURIComponent(commodity)}&limit=12`, signal), commodity),
  getRates:       async (signal?: AbortSignal) => {
    const data = await get<FxFeed>("/api/rates", signal);
    if (!data || !["provider", "stale", "unavailable"].includes(data.status) ||
      !data.rates || data.isFallback !== false ||
      (data.status !== "unavailable" && (data.source !== "exchangerate-api" ||
        !data.observedAt || !Number.isFinite(Date.parse(data.observedAt)))) ||
      Object.values(data.rates).some(v => typeof v !== "number" || !Number.isFinite(v) || v <= 0))
      throw new Error("Invalid FX provenance");
    return data;
  },
};
