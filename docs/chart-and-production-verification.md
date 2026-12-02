# Chart and correlation accuracy / production verification

The correlation endpoint now computes Pearson correlation of simple daily close-to-close returns aligned on both start and end dates, not raw price levels or array position. Minimum five matching intervals; constant/insufficient data is null, not zero or forced diagonal 1. Sample counts are exposed. Only genuine observed histories enter the matrix. A shared multi-day gap can contribute a return interval, so this is not an exchange-calendar-normalized model. Five observations is a minimum display threshold, not statistical significance. Correlation does not establish causal drivers. Frontend requires the new method marker; deploy matching frontend and backend together.

Dashboard bars use valid CSS color plus opacity, relative scale labels, history trend coloring and a missing-history message. Sparkline gradients have unique IDs, flat series are centered; Explorer offers only 1W/1M since upstream history is about 30 days. Dates, not number of rows, define these filters. No longer promises unsupported 3M/1Y data. Market daily-change colors remain unchanged. Historical range and current change can have different directions.

## Remaining production verification (Render)

- Check Render deployed commit equals main (manual deploy if needed).
- GET /api/health, /api/ready and /api/prices; verify genuine quote count, timestamps, no synthetic data, aluminium unit and provider cooldown.
- GET /api/rates; check new FX envelope, source timestamp, valid positive rates and unavailable handling.
- Check /api/india/macro publication periods/links and explicit fuel assumptions.
- Check /api/correlation method, sample counts and N/A behavior; dashboard/Explorer charts on desktop and mobile.
- Confirm Vercel production HTTPS/WSS URLs and Render CORS allowlist, WebSocket reconnect and fallback polling.
- Verify browser alerts, successful and failed exports, AI responses/errors with configured keys.
- Test normal cold start and monitor actual resource use/provider errors. Do not use artificial keepalive traffic.
- Issues #6 and #7 require the remaining official-data and browser-alert evidence. Prior issue closures are tracked in GitHub. A green CI build does not prove live provider functionality. #6 also needs verified city fuel baselines and maintained official macro data. Roll back to a previously verified Render deployment if necessary.

No production changes in this PR. No live API or browser verification was possible in the implementation environment. CI tests cover correlation and sparkline logic but not actual rendering.
