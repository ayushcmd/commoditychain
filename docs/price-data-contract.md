# Price data contract

CommodityChain uses Yahoo Finance futures bars, which may be delayed. It is not an exchange-certified streaming feed. Each configured commodity is returned even when the quote is missing.

- `dataStatus: provider`: observed intraday price; bar timestamp no more than 30 minutes old. This is not a guarantee that the exchange is open or the quote is live.
- `dataStatus: stale`: last-known observed quote on upstream failure, regression to an older provider bar, or observation age exceeding 30 minutes. Cache is in memory and does not survive restarts.
- `dataStatus: unavailable`: no observed quote; price and other numeric fields are null, history is empty.
- `sourceTimestamp` and `lastUpdated`: UTC timestamp of the observed 5-minute provider bar (bar start); `fetchedAt`: time that observation was retrieved. Do not substitute the HTTP response time.
- `source`: yahoo_finance when a quote is observed, null otherwise. `isSimulated`: always false for this endpoint. The scenario simulator is separate.
- Missing previous close, change, percentage, high/low, and volume are null, never zero placeholders. Volume and exchange state are deliberately unavailable until authoritative data is integrated. 24h high/low use observed intraday bars up to the quote timestamp.
- REST, WebSocket, ticker and exports carry provenance. The UI excludes incomplete numeric quotes from calculations, labels stale and unavailable records, and does not treat socket connection as live market data. Correlation uses observed histories, including explicitly identified stale histories.
- India fuel/macro calculations remain modeled estimates; when crude is unavailable the reference assumption is explicit. Replacing macro baselines is tracked separately in #6.

Tests: from backend, run `python -m unittest discover -s tests -v`. These tests mock provider responses and need no API credentials. Actual Yahoo Finance availability, market calendar correctness, symbol/unit validation, deployment compatibility and browser interactions still require separate verification.
