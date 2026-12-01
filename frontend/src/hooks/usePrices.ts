"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Commodity, CommodityQuote } from "@/types";
import { api } from "@/lib/api";
import { POLL_INTERVAL_MS, WS_BASE_URL, WS_RECONNECT_DELAY_MS } from "@/lib/constants";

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
  const [records, setRecords] = useState<CommodityQuote[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isConnected, setIsConnected] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const pollRef = useRef<NodeJS.Timeout | null>(null);
  const reconnectRef = useRef<NodeJS.Timeout | null>(null);

  const acceptPrices = useCallback((data: CommodityQuote[]) => {
    // Fail closed for an older API or unmarked simulated data.
    setRecords(data.map<CommodityQuote>(c => {
      if (c.source !== "yahoo_finance" || !c.sourceTimestamp || c.isSimulated !== false ||
          !["provider", "stale"].includes(c.dataStatus) || !Number.isFinite(Date.parse(c.sourceTimestamp))) {
        return { ...c, price: null, previousClose: null, change: null, changePercent: null,
          high24h: null, low24h: null, volume: null, history: [], marketStatus: "unknown",
          source: null, sourceTimestamp: null, fetchedAt: null, lastUpdated: null,
          dataStatus: "unavailable", isStale: false, isSimulated: false };
      }
      if (Date.now() - Date.parse(c.sourceTimestamp) > 30 * 60 * 1000)
        return { ...c, dataStatus: "stale", isStale: true };
      return c;
    }));
    setError(null);
    setLoading(false);
  }, []);

  const fetchPrices = useCallback(async () => {
    try {
      const data = await api.getPrices();
      acceptPrices(data);
    } catch (err) {
      setError("Failed to fetch prices. Showing last-known data if available.");
      setRecords(old => old.map(c => c.dataStatus === "unavailable" ? c : { ...c, dataStatus: "stale", isStale: true }));
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [acceptPrices]);

  const connectWS = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    try {
      const ws = new WebSocket(`${WS_BASE_URL}/ws/prices`);
      wsRef.current = ws;

      ws.onopen = () => {
        setIsConnected(true);
        if (reconnectRef.current) clearTimeout(reconnectRef.current);
      };

      ws.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data);
          // Ignore keepalive ping messages
          if (!Array.isArray(parsed)) return;
          acceptPrices(parsed as CommodityQuote[]);
        } catch {
          console.warn("WS parse error", event.data);
        }
      };

      ws.onerror = () => {
        setIsConnected(false);
      };

      ws.onclose = () => {
        setIsConnected(false);
        reconnectRef.current = setTimeout(connectWS, WS_RECONNECT_DELAY_MS);
      };
    } catch {
      setIsConnected(false);
      reconnectRef.current = setTimeout(connectWS, WS_RECONNECT_DELAY_MS);
    }
  }, [acceptPrices]);

  useEffect(() => {
    fetchPrices();
    connectWS();

    pollRef.current = setInterval(fetchPrices, POLL_INTERVAL_MS);

    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
      if (reconnectRef.current) clearTimeout(reconnectRef.current);
      wsRef.current?.close();
    };
  }, [fetchPrices, connectWS]);

  const commodities = useMemo(() => records.filter((c): c is Commodity =>
    c.dataStatus !== "unavailable" && [c.price, c.previousClose, c.change, c.changePercent]
      .every(v => typeof v === "number" && Number.isFinite(v))), [records]);
  const times = records.map(c => c.sourceTimestamp ? Date.parse(c.sourceTimestamp) : NaN).filter(Number.isFinite);
  const lastUpdated = times.length ? new Date(Math.max(...times)) : null;
  const missing = records.filter(c => c.dataStatus === "unavailable").map(c => c.name);
  const stale = records.filter(c => c.isStale).map(c => c.name);
  const incomplete = records.filter(c => c.dataStatus !== "unavailable" && !commodities.some(q => q.id === c.id)).map(c => c.name);
  const priceNotice = [
    "Yahoo Finance provider quotes may be delayed; connection status is not market status.",
    !loading && !records.length ? "No quotes available." : "",
    missing.length ? "Unavailable: " + missing.join(", ") + "." : "",
    stale.length ? "Stale: " + stale.join(", ") + "." : "",
    incomplete.length ? "Incomplete quote (excluded from calculations): " + incomplete.join(", ") + "." : "",
    error ?? "",
  ].filter(Boolean).join(" ");
  return {
    commodities, records, priceNotice,
    loading,
    error,
    lastUpdated,
    isConnected,
    refresh: fetchPrices,
  };
}