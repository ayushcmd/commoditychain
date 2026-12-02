const {test}=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),{pathToFileURL}=require("node:url");
const root=path.join(__dirname,"..");
const read=file=>fs.readFileSync(path.join(root,file),"utf8");
test("frontend headers are explicit and do not introduce a permissive wildcard framing policy",async()=>{
  const {default:config}=await import(pathToFileURL(path.join(root,"next.config.mjs")).href);
  assert.equal(config.poweredByHeader,false);
  const routes=await config.headers();
  const headers=Object.fromEntries(routes.find(r=>r.source==="/(.*)").headers.map(h=>[h.key,h.value]));
  assert.equal(headers["X-Frame-Options"],"SAMEORIGIN");
  assert.equal(headers["X-Content-Type-Options"],"nosniff");
  assert.equal(headers["Referrer-Policy"],"strict-origin-when-cross-origin");
  assert.equal(headers["Permissions-Policy"],"camera=(), microphone=(), geolocation=()");
  assert.equal(headers["Content-Security-Policy"],"frame-ancestors 'self'; base-uri 'self'; object-src 'none'");
});
test("skip link is first in body and targets a programmatically focusable element",()=>{
  const s=read("src/app/layout.tsx");
  assert.match(s,/<body>\s*<a className="skip-link" href="#main-content">Skip to page content<\/a>/);
  assert.match(s,/<div id="main-content" className="app-main" tabIndex=\{-1\}>/);
  assert.match(read("src/app/globals.css"),/\.skip-link:focus\{transform:translateY\(0\);\}/);
});
test("map exposes a labeled native country selector independent of the SVG and loading state",()=>{
  const s=read("src/app/map/page.tsx");
  assert.match(s,/<label htmlFor="map-country">/);
  assert.match(s,/<select id="map-country"/);
  assert.match(s,/Object\.entries\(COUNTRY_DATA\)\.filter\(\(\[iso\]\)=>isVisible\(iso,filter\)\)/);
  assert.match(s,/<svg ref=\{svgRef\} aria-hidden="true" focusable="false"/);
  assert.match(s,/aria-pressed=\{filter===f\.id\}/);
  assert.ok(s.indexOf('id="map-country"')<s.indexOf('{!ready && !mapError && ('));
});
test("error and not-found pages offer recovery without exposing raw errors",()=>{
  const e=read("src/app/error.tsx"),n=read("src/app/not-found.tsx");
  assert.match(e,/^"use client";/);
  assert.match(e,/onClick=\{reset\}/);
  assert.match(e,/href="\/"/);
  assert.doesNotMatch(e,/error\.message|error\.stack|dangerouslySetInnerHTML/);
  assert.match(n,/Page not found/);
  assert.match(n,/href="\/about"/);
});
test("dependency audit is manual, read-only, bounded and uploads results even on failure",()=>{
  const w=read("../.github/workflows/launch-dependency-audit.yml");
  assert.match(w,/on:\s*\n\s+workflow_dispatch:/);
  assert.doesNotMatch(w,/schedule:|pull_request_target:|continue-on-error:|npm audit fix/);
  assert.match(w,/permissions:\s*\n\s+contents: read/);
  assert.equal((w.match(/persist-credentials: false/g)||[]).length,2);
  assert.equal((w.match(/timeout-minutes: 10/g)||[]).length,2);
  assert.equal((w.match(/if: always\(\)/g)||[]).length,2);
  assert.match(w,/npm audit --omit=dev --audit-level=high --json/);
  assert.match(w,/python -m pip_audit -r requirements\.txt --format json/);
});
