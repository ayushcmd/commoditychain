# Render production connectivity checklist

All production builds use https://commoditychain-1xwi.onrender.com and derive wss://commoditychain-1xwi.onrender.com from it. Local development uses localhost:8000. No independently configurable backend URL remains; old NEXT_PUBLIC_API_URL and NEXT_PUBLIC_WS_URL settings are ignored and may be deleted from Vercel/Netlify environments after verifying the current deployment.

Render must allow both frontend origins in ALLOWED_ORIGINS: `https://commoditychain.vercel.app,https://commoditychain.duckdns.org`. The public custom domain uses HTTPS; HTTP redirects to HTTPS. Deploy latest verified main manually when backend code changes. Verify /api/health, /api/ready, /api/prices and WebSocket /ws/prices. A valid unavailable quote array is distinct from a network/CORS/HTTP/invalid-payload error. Provider rate limits and stale quotes are still possible; no fabricated prices or guaranteed recovery.

See [Render deployment](render-migration.md) and [manual production smoke](production-smoke.md). No alternate hosted backend or cloud deployment workflow is needed.
