const {test}=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),ts=require("typescript");
function load(file,resolve=require){
  const source=fs.readFileSync(path.join(__dirname,"../src",file),"utf8");
  const code=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText;
  const mod={exports:{}};new Function("require","module","exports",code)(resolve,mod,mod.exports);return mod.exports;
}
const seo=load("lib/seo.ts"),nav=load("lib/navigation.ts");
const resolve=id=>id==="@/lib/seo"?seo:require(id);
test("all navigable pages have unique titles, descriptions and canonical URLs",()=>{
  const routes=nav.NAV_GROUPS.flatMap(g=>g.items).map(i=>i.href);
  assert.deepEqual([...Object.keys(seo.PAGE_SEO)].sort(),[...routes].sort());
  const metadata=routes.map(r=>seo.pageMetadata(r,false));
  for(const [i,m] of metadata.entries()){
    assert.equal(m.alternates.canonical,new URL(routes[i],seo.SITE_ORIGIN).href);
    assert.match(m.title.absolute,/ \| CommodityChain$/);
    assert.ok(m.description.length>40);
    assert.equal(m.openGraph.url,m.alternates.canonical);
    assert.equal(m.openGraph.title,m.title.absolute);
    assert.equal(m.twitter.title,m.title.absolute);
  }
  assert.equal(new Set(metadata.map(m=>m.title.absolute)).size,routes.length);
  assert.equal(new Set(metadata.map(m=>m.description)).size,routes.length);
});
test("sitemap includes exactly indexable canonical public pages without fabricated update dates",()=>{
  const entries=load("app/sitemap.ts",resolve).default();
  assert.deepEqual(entries.map(e=>e.url),seo.indexablePaths().map(seo.canonicalUrl));
  assert.equal(entries.length,8);
  for(const e of entries){assert.deepEqual(Object.keys(e),["url"]);assert.ok(e.url.startsWith(seo.SITE_ORIGIN+"/"));}
  for(const route of seo.indexablePaths())assert.equal(seo.pageMetadata(route,false).robots.index,true);
});
test("personal tools and deferred editorial pages are noindex and absent from sitemap",()=>{
  for(const r of ["/watchlist","/alerts","/reports","/analyst","/export","/map","/learn","/news"]){
    assert.equal(seo.pageMetadata(r,false).robots.index,false);
    assert.ok(!seo.indexablePaths().includes(r));
  }
});
test("known deployment preview environments opt out of indexing",()=>{
  for(const env of [{VERCEL_ENV:"preview"},{VERCEL_ENV:"development"},{CONTEXT:"deploy-preview"},{CONTEXT:"branch-deploy"},{CONTEXT:"dev"}])assert.equal(seo.isPreview(env),true);
  for(const env of [{},{VERCEL_ENV:"production"},{CONTEXT:"production"}])assert.equal(seo.isPreview(env),false);
  for(const r of Object.keys(seo.PAGE_SEO)){
    const m=seo.pageMetadata(r,true);assert.equal(m.robots.index,false);assert.equal(m.alternates.canonical,seo.canonicalUrl(r));
  }
});
test("robots permits discovery of noindex directives and advertises production sitemap",()=>{
  const r=load("app/robots.ts",resolve).default();
  assert.deepEqual(r.rules,{userAgent:"*",allow:"/"});
  assert.equal(r.sitemap,seo.SITE_ORIGIN+"/sitemap.xml");
});
test("social cards use absolute canonical PNG endpoint and appropriate dimensions",()=>{
  for(const r of Object.keys(seo.PAGE_SEO)){
    const m=seo.pageMetadata(r,false),image=m.openGraph.images[0];
    assert.equal(image.url,seo.SITE_ORIGIN+seo.SHARE_IMAGE);
    assert.equal(image.width,1200);assert.equal(image.height,630);
    assert.ok(image.alt.length);assert.equal(m.twitter.card,"summary_large_image");
    assert.deepEqual(m.twitter.images,[image.url]);
  }
});
test("every metadata route has matching server page or layout wiring",()=>{
  const app=path.join(__dirname,"../src/app");
  for(const r of Object.keys(seo.PAGE_SEO)){
    const rel=r==="/"?"layout.tsx":r==="/about"?"about/page.tsx":r.slice(1)+"/layout.tsx";
    const s=fs.readFileSync(path.join(app,rel),"utf8");
    assert.ok(s.includes('pageMetadata("'+r+'")'),r);
    assert.doesNotMatch(s,/^"use client"/);
  }
});
