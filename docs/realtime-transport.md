# Shared price transport

The browser now uses one module-scoped price store per tab. All mounted usePrices consumers subscribe through React useSyncExternalStore. First subscriber starts HTTP bootstrap and one socket; last unsubscribe cancels pending requests/timers and detaches/closes the socket. A subsequent mount starts a new generation; obsolete callbacks are ignored.

- HTTP fallback polls every 60 seconds after completion when socket data is unavailable, with one in-flight request and a 45-second deadline. A manual refresh can request HTTP even when healthy; a valid socket snapshot supersedes it.
- A socket handshake alone is not healthy. The first valid quote snapshot pauses polling and resets exponential backoff (3 seconds base, doubled to 60 seconds, with 20% jitter and hard cap).
- Handshake deadline: 15 seconds. Price-data deadline: 180 seconds, allowing for the 60-second broadcast and slower upstream refresh. Heartbeats do not reset the price-data deadline. Invalid/legacy/simulated payloads are rejected on both transports. Disconnects mark existing provider data stale until refreshed.
- Backend broadcasts snapshot the registry and send concurrently across clients, serially within each client. Each send (including lock acquisition) has a 5-second deadline; failed clients are removed and closed with bounded cleanup. The server emits application heartbeats on 30 seconds of receive inactivity.
- No change to the quote API contract. Cache and socket registry remain process-local. Upstream refresh performance is separately tracked in #5. Browser tab background timer throttling, real network transitions and multi-worker deployment behavior need live testing.

Tests: `cd frontend && npm run test:realtime` (deterministic fake clock, socket and HTTP tests; models React's subscribe/unsubscribe cycle without mounting a browser); `cd backend && python -m unittest discover -s tests -v` (fake client concurrency and cleanup tests). Both run in the existing PR workflow, alongside TypeScript and Next.js build. Actual browser navigation and network interruption still need preview validation.
