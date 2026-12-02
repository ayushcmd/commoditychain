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

export interface FxRates { [currency: string]: number; }
export interface FxFeed {
  rates: FxRates;
  status: "provider" | "stale" | "unavailable";
  source: "exchangerate-api" | null;
  observedAt: string | null;
  fetchedAt: string | null;
  isStale: boolean;
  isFallback: boolean;
}

export interface WatchlistItem {
  commodityId: string;
  buyPrice: number;
  quantity: number;
  addedAt: string;
  unit?: string;
  currency?: string;
}

export type ThemeMode = "dark" | "light";
export type VolatilityLevel = "low" | "medium" | "high" | "extreme";

// Factors are the number of base units in one selected unit.
export const UNIT_CONVERSIONS: Record<string, { label: string; toBase: number }[]> = {
  oil: [{ label: "Barrel", toBase: 1 }, { label: "Litre", toBase: 1/158.987294928 },
    { label: "US gallon", toBase: 1/42 }, { label: "Cubic metre", toBase: 1000/158.987294928 }],
  gas: [{ label: "MMBtu", toBase: 1 }, { label: "Btu", toBase: 1e-6 }, { label: "Therm", toBase: 0.1 }],
  precious: [{ label: "Troy oz", toBase: 1 }, { label: "Gram", toBase: 1/31.1034768 },
    { label: "Kilogram", toBase: 1000/31.1034768 }, { label: "Tola (11.6638 g)", toBase: 0.375 }],
  mass: [{ label: "Pound", toBase: 0.45359237 }, { label: "Kilogram", toBase: 1 },
    { label: "Metric tonne", toBase: 1000 }, { label: "Gram", toBase: 0.001 }],
};
