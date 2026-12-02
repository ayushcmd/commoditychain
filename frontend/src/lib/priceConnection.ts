import type { CommodityQuote } from "../types";

export interface PriceSnapshot {
  records: CommodityQuote[];
  loading: boolean;
  error: string | null;
  isConnected: boolean;
}

export const INITIAL_PRICE_SNAPSHOT: PriceSnapshot = {
  records: [], loading: true, error: null, isConnected: false,
};

type Timer = ReturnType<typeof setTimeout>;
interface Options {
  socket: () => WebSocket;
  fetch: (signal: AbortSignal) => Promise<unknown>;
  pollMs: number;
  reconnectMs: number;
  random?: () => number;
  now?: () => number;
  setTimer?: (callback: () => void, ms: number) => Timer;
  clearTimer?: (timer: Timer) => void;
}

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const date = (v: unknown): v is string => typeof v === "string" && Number.isFinite(Date.parse(v));
const nullableNumber = (v: unknown) => v === null || finite(v);
const numericFields = ["price", "previousClose", "change", "changePercent", "high24h", "low24h", "volume"];

// Both transports must pass the same validation. No legacy, unmarked or synthetic quotes.
export function parsePriceSnapshot(value: unknown, now = Date.now()): CommodityQuote[] | null {
  if (!Array.isArray(value) || !value.length) return null;
  const ids = new Set<string>();
  const records: CommodityQuote[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const c = raw as Record<string, unknown>;
    if (typeof c.id !== "string" || !c.id || ids.has(c.id) ||
        !["name", "ticker", "unit", "currency"].every(k => typeof c[k] === "string" && c[k]) ||
        !["energy", "metals", "agriculture", "other"].includes(String(c.category)) ||
        !["open", "closed", "pre-market", "unknown"].includes(String(c.marketStatus)) ||
        !numericFields.every(k => nullableNumber(c[k])) ||
        !Array.isArray(c.history) || !c.history.every(p => p && typeof p === "object" &&
          date(p.timestamp) && finite(p.price)) ||
        c.isSimulated !== false || typeof c.isStale !== "boolean") return null;
    if (c.dataStatus === "unavailable") {
      if (c.source !== null || c.sourceTimestamp !== null || c.fetchedAt !== null ||
          c.lastUpdated !== null || c.isStale || c.history.length ||
          !numericFields.every(k => c[k] === null)) return null;
    } else {
      if ((c.dataStatus !== "provider" && c.dataStatus !== "stale") ||
          c.source !== "yahoo_finance" || !date(c.sourceTimestamp) || !date(c.fetchedAt) ||
          c.lastUpdated !== c.sourceTimestamp || !finite(c.price) ||
          Date.parse(c.sourceTimestamp) > now + 5 * 60_000 ||
          Date.parse(c.fetchedAt) > now + 5 * 60_000 ||
          c.isStale !== (c.dataStatus === "stale")) return null;
    }
    ids.add(c.id);
    const q = raw as CommodityQuote;
    records.push(q.sourceTimestamp && now - Date.parse(q.sourceTimestamp) > 30 * 60_000
      ? { ...q, dataStatus: "stale", isStale: true } : q);
  }
  return records;
}

const MAX_RECONNECT_MS = 60_000;
const HANDSHAKE_MS = 15_000;
// Quotes are broadcast every 60s; a slow upstream refresh can take longer.
const DATA_DEADLINE_MS = 180_000;
const HTTP_DEADLINE_MS = 45_000;

export function createPriceConnection(options: Options) {
  const schedule = options.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clear = options.clearTimer ?? (timer => clearTimeout(timer));
  const now = options.now ?? Date.now;
  const random = options.random ?? Math.random;
  const listeners = new Set<() => void>();
  let snapshot = INITIAL_PRICE_SNAPSHOT;
  let active = false;
  let socket: WebSocket | null = null;
  let healthy = false;
  let attempt = 0;
  let reconnect: Timer | undefined;
  let poll: Timer | undefined;
  let watchdog: Timer | undefined;
  let httpDeadline: Timer | undefined;
  let request: AbortController | null = null;

  function publish(next: Partial<PriceSnapshot>) {
    snapshot = { ...snapshot, ...next };
    for (const listener of [...listeners]) listener();
  }

  function clearPoll() {
    if (poll !== undefined) clear(poll);
    poll = undefined;
  }

  function clearWatchdog() {
    if (watchdog !== undefined) clear(watchdog);
    watchdog = undefined;
  }

  function cancelRequest() {
    const current = request;
    request = null;
    if (httpDeadline !== undefined) clear(httpDeadline);
    httpDeadline = undefined;
    current?.abort();
  }

  function schedulePoll() {
    clearPoll();
    if (active && !healthy) poll = schedule(() => {
      poll = undefined;
      void fetchPrices();
    }, options.pollMs);
  }

  function markFailure(detail = "Request timed out; the backend may be waking up.") {
    publish({ loading: false, error: `Failed to fetch prices. ${detail} Showing last-known data if available.`,
      records: snapshot.records.map(c => c.dataStatus === "unavailable" ? c
        : { ...c, dataStatus: "stale", isStale: true }) });
  }

  function accept(records: CommodityQuote[]) {
    publish({ records, loading: false, error: null, isConnected: healthy });
  }

  async function fetchPrices() {
    if (!active || request) return;
    clearPoll();
    const controller = new AbortController();
    request = controller;
    httpDeadline = schedule(() => {
      if (request !== controller) return;
      cancelRequest();
      if (!healthy) markFailure();
      schedulePoll();
    }, HTTP_DEADLINE_MS);
    try {
      const value = await options.fetch(controller.signal);
      if (!active || request !== controller) return;
      const records = parsePriceSnapshot(value, now());
      if (!records) throw new Error("Invalid price response");
      accept(records);
    } catch (error) {
      if (active && request === controller && !healthy) {
        const detail = error instanceof Error && error.message === "Invalid price response"
          ? "Backend returned an incompatible price payload."
          : error instanceof Error && /^API \d{3}:/.test(error.message)
            ? `Backend responded with ${error.message.split(":")[0]}.`
            : "Network or CORS error; check the configured backend URL.";
        markFailure(detail);
      }
    } finally {
      if (request === controller) {
        cancelRequest();
        schedulePoll();
      }
    }
  }

  function disposeSocket() {
    clearWatchdog();
    const current = socket;
    socket = null;
    healthy = false;
    if (current) {
      current.onopen = current.onmessage = current.onerror = current.onclose = null;
      try { current.close(); } catch { /* already closing */ }
    }
  }

  function scheduleReconnect() {
    if (!active || reconnect !== undefined) return;
    const base = Math.min(MAX_RECONNECT_MS, options.reconnectMs * 2 ** Math.min(attempt++, 10));
    const delay = Math.min(MAX_RECONNECT_MS, Math.round(base * (0.8 + random() * 0.4)));
    reconnect = schedule(() => {
      reconnect = undefined;
      connect();
    }, delay);
  }

  function disconnected(current?: WebSocket) {
    if (!active || (current && socket !== current)) return;
    const wasHealthy = healthy;
    disposeSocket();
    publish({ isConnected: false,
      ...(wasHealthy ? { records: snapshot.records.map(c => c.dataStatus === "unavailable" ? c :
        { ...c, dataStatus: "stale" as const, isStale: true }) } : {}) });
    void fetchPrices();
    scheduleReconnect();
  }

  function armWatchdog(current: WebSocket, ms: number) {
    clearWatchdog();
    watchdog = schedule(() => {
      watchdog = undefined;
      disconnected(current);
    }, ms);
  }

  function connect() {
    if (!active || socket) return;
    try {
      const current = options.socket();
      socket = current;
      armWatchdog(current, HANDSHAKE_MS);
      current.onopen = () => {
        if (!active || socket !== current) return;
        // A handshake is not proof of valid price data.
        armWatchdog(current, DATA_DEADLINE_MS);
      };
      current.onmessage = event => {
        if (!active || socket !== current || typeof event.data !== "string") return;
        let value: unknown;
        try { value = JSON.parse(event.data); } catch { return; }
        if (value && typeof value === "object" && !Array.isArray(value) &&
            (value as { ping?: unknown }).ping === true) {
          try { current.send('{"pong":true}'); } catch { disconnected(current); }
          // Heartbeats do not extend the price-data deadline.
          return;
        }
        const records = parsePriceSnapshot(value, now());
        if (!records) return;
        healthy = true;
        attempt = 0;
        clearPoll();
        cancelRequest(); // a late HTTP response cannot overwrite this socket snapshot
        armWatchdog(current, DATA_DEADLINE_MS);
        accept(records);
      };
      current.onerror = () => disconnected(current);
      current.onclose = () => disconnected(current);
    } catch {
      disconnected();
    }
  }

  function stop() {
    active = false;
    if (reconnect !== undefined) clear(reconnect);
    reconnect = undefined;
    clearPoll();
    cancelRequest();
    disposeSocket();
    attempt = 0;
    snapshot = INITIAL_PRICE_SNAPSHOT;
  }

  function subscribe(listener: () => void) {
    // Wrap each subscriber to make each unsubscribe independent.
    const subscription = () => listener();
    listeners.add(subscription);
    if (!active) {
      active = true;
      void fetchPrices();
      connect();
    }
    return () => {
      listeners.delete(subscription);
      if (!listeners.size && active) stop();
    };
  }

  return {
    subscribe,
    getSnapshot: () => snapshot,
    getServerSnapshot: () => INITIAL_PRICE_SNAPSHOT,
    refresh: () => { void fetchPrices(); },
  };
}
