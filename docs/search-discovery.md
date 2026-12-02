# Search discovery and public overview

Phase 3 feature #5. Production canonical origin is https://commoditychain.vercel.app (no new domain assumed). The dashboard remains at /; /about is a server-rendered public introduction with configured instruments, links to tools, data-source methodology and limitations. It does not start the quote feed. No new tracking scripts, dependencies, accounts, API calls or backend changes.

## Search policy

All 16 navigable routes have distinct descriptive titles, descriptions, canonical URLs and social metadata defined in src/lib/seo.ts. Sitemap /sitemap.xml includes eight selected public routes (dashboard, about, explorer, correlation, converter, simulator, India and calendar). No invented lastModified timestamps, priority or update frequency. The portfolio, alerts, report generator, analyst and export utility routes are noindex; map, learn and news are also noindex pending editorial/source review. This is a conservative discovery policy, not a privacy or access control mechanism. The tools remain available through navigation.

Recognized Vercel preview/development and Netlify deploy-preview/branch-deploy/dev environment values result in noindex on every route when present at build/render time. Canonicals and sitemap URLs point to the production host, not preview URLs. A secondary production deployment using the same code also declares the Vercel canonical; this is a signal, not a guarantee that alternate hosts will disappear from search. Confirm metadata on actual deployments.

robots.txt permits crawlers to see the noindex directive, and links to the production sitemap. Google may index a blocked URL without its content; do not use robots disallow to substitute for noindex. Browser-local positions are not put in HTML metadata or the sitemap. No guarantee of crawler compliance or rankings.

Open Graph and Twitter card metadata reference one static branded 1200x630 PNG served by /social-image, generated with Next ImageResponse and no remote fonts, assets or dynamic prices. Validate image output in preview. Do not claim Google verification or search traffic.

## Deployment checklist (after merge)

1. Open https://commoditychain.vercel.app/about, /robots.txt, /sitemap.xml and /social-image. Confirm 200 responses, readable overview, eight canonical sitemap URLs and PNG image.
2. Inspect HTML head (view source) on /, /about, /explorer, /watchlist, /reports and a preview URL: distinct titles/descriptions, correct canonical, index/noindex and absolute OG image. Check social sharing with a real preview; caching can delay updates.
3. Check mobile navigation includes About, home remains dashboard and all existing links work.
4. In https://search.google.com/search-console/ add the URL-prefix property https://commoditychain.vercel.app/ and complete Google's ownership verification. If using an HTML verification tag/file, never commit account credentials; only add the verification token/file Google provides after owner approval. Submit sitemap.xml and inspect public URLs. No Search Console verification/submission was performed during implementation. Indexing and ranking are not guaranteed.
5. Review editorial claims in map/learn and scheduled data before expanding indexing; update canonical origin consistently if the owner adopts a custom domain.

References: Next.js 14 metadata docs https://nextjs.org/docs/14/app/building-your-application/optimizing/metadata ; Google sitemap docs https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap ; noindex https://developers.google.com/search/docs/crawling-indexing/block-indexing ; canonical https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls .

Seven new regression tests check metadata coverage, sitemap, noindex policy, preview flags, robots, share image metadata and actual route wiring. Navigation test updated to 16. Build, deployed HTML, rendered social image and Search Console checks remain pending. Frontend only; no Render redeploy. EIA unchanged.
