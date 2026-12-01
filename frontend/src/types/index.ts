export interface CommodityQuote {
  id: string;
  name: string;
  ticker: string;
  unit: string;
  category: "energy" | "metals" | "agriculture" | "other";
  price: number | null;
  previousClose: number | null;
  change: number | null;
  changePercent: number | null;
  high24h: number | null;
  low24h: number | null;
  volume: number | null;
  marketStatus: "open" | "closed" | "pre-market" | "unknown";
  lastUpdated: string | null;
  source: "yahoo_finance" | null;
  sourceTimestamp: string | null;
  fetchedAt: string | null;
  dataStatus: "provider" | "stale" | "unavailable";
  isStale: boolean;
  isSimulated: boolean;
  history: PricePoint[];
  currency: string;
}

// Numeric consumers may only receive complete, observed quotes.
export interface Commodity extends CommodityQuote {
  price: number;
  previousClose: number;
  change: number;
  changePercent: number;
}

export interface PricePoint {
  timestamp: string;
  price: number;
}

export interface NewsArticle {
  id: string;
  title: string;
  source: string;
  url: string;
  publishedAt: string;
  commodity: string;
  description: string;
}

export type NewsFailureReason = "not_configured" | "rate_limited" | "timeout" |
  "provider_access_denied" | "provider_error" | "invalid_response" | "no_valid_articles";

export interface NewsFeed {
  commodity: string;
  source: "newsapi" | null;
  status: "provider" | "stale" | "unavailable";
  reason: NewsFailureReason | null;
  fetchedAt: string | null;
  articles: NewsArticle[];
}

export interface FxRates {
  [currency: string]: number;
}

export interface WatchlistItem {
  commodityId: string;
  buyPrice: number;
  quantity: number;
  addedAt: string;
}

export type ThemeMode = "dark" | "light";
export type VolatilityLevel = "low" | "medium" | "high" | "extreme";

export const UNIT_CONVERSIONS: Record<string, { label: string; toBase: number; fromBase: number; baseUnit: string }[]> = {
  energy: [
    { label: "Barrel",  toBase: 1,      fromBase: 1,      baseUnit: "barrel" },
    { label: "Litre",   toBase: 0.00629, fromBase: 158.99, baseUnit: "barrel" },
    { label: "Gallon",  toBase: 0.02381, fromBase: 42,     baseUnit: "barrel" },
    { label: "Cubic m", toBase: 0.00629, fromBase: 158.99, baseUnit: "barrel" },
  ],
  metals: [
    { label: "Troy oz", toBase: 1,        fromBase: 1,        baseUnit: "troy oz" },
    { label: "Gram",    toBase: 0.032151, fromBase: 31.1035,  baseUnit: "troy oz" },
    { label: "Kilogram",toBase: 32.1507,  fromBase: 0.032151, baseUnit: "troy oz" },
    { label: "Tola",    toBase: 0.374878, fromBase: 2.66667,  baseUnit: "troy oz" },
  ],
};
