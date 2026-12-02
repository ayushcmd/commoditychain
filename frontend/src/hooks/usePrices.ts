"use client";

import { useMemo, useSyncExternalStore } from "react";
import { Commodity, CommodityQuote } from "@/types";
import { api } from "@/lib/api";
import { POLL_INTERVAL_MS, WS_BASE_URL, WS_RECONNECT_DELAY_MS } from "@/lib/constants";
import { createPriceConnection } from "@/lib/priceConnection";

// Module singleton: one transport for all mounted consumers in this browser tab.
const connection = createPriceConnection({
  storage: () => window.localStorage,
  socket: () => new WebSocket(`${WS_BASE_URL.replace(/\/$/, "")}/ws/prices`),
  fetch: signal => api.getPrices(signal),
  pollMs: POLL_INTERVAL_MS,
  reconnectMs: WS_RECONNECT_DELAY_MS,
});

interface UsePricesReturn {
  commodities: Commodity[];
  records: CommodityQuote[];
  priceNotice: string;
  loading: boolean;
  error: string | null;
  lastUpdated: Date | null;
  isConnected: boolean;
  refresh: () => void;
}

export function usePrices(): UsePricesReturn {
  const { records, loading, error, isConnected } = useSyncExternalStore(
    connection.subscribe, connection.getSnapshot, connection.getServerSnapshot,
  );

  const commodities = useMemo(() => records.filter((c): c is Commodity =>
    c.dataStatus !== "unavailable" && [c.price, c.previousClose, c.change, c.changePercent]
      .every(v => typeof v === "number" && Number.isFinite(v))), [records]);
  const {lastUpdated,missing,stale,incomplete}=useMemo(()=>{
    const times = records.map(c => c.sourceTimestamp ? Date.parse(c.sourceTimestamp) : NaN).filter(Number.isFinite);
  const lastUpdated = times.length ? new Date(Math.max(...times)) : null;
  const missing = records.filter(c => c.dataStatus === "unavailable").map(c => c.name);
  const stale = records.filter(c => c.isStale).map(c => c.name);
  const incomplete = records.filter(c => c.dataStatus !== "unavailable" && !commodities.some(q => q.id === c.id)).map(c => c.name);
    return {lastUpdated,missing,stale,incomplete};
  },[records,commodities]);
  const priceNotice = [
    "Yahoo Finance provider quotes may be delayed; connection status is not market status.",
    !loading && !records.length ? "No quotes available." : "",
    missing.length ? "Unavailable: " + missing.join(", ") + "." : "",
    stale.length ? "Stale: " + stale.join(", ") + "." : "",
    incomplete.length ? "Incomplete quote (excluded from calculations): " + incomplete.join(", ") + "." : "",
    !records.length ? error ?? "" : "",
  ].filter(Boolean).join(" ");
  return {
    commodities, records, priceNotice,
    loading,
    error,
    lastUpdated,
    isConnected,
    refresh: connection.refresh,
  };
}