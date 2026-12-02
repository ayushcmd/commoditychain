const {test}=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),ts=require("typescript");
const cache=new Map();
function load(file){
  if(cache.has(file))return cache.get(file);
  const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,"../src/lib",file),"utf8"),{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText;
  const mod={exports:{}};
  new Function("require","module","exports",code)(id=>id.startsWith("./")?load(id.slice(2)+".ts"):require(id),mod,mod.exports);
  cache.set(file,mod.exports);return mod.exports;
}
const p=load("dashboardPreferences.ts");
const {COMMODITIES_CONFIG}=load("constants.ts");
const ids=COMMODITIES_CONFIG.map(c=>c.id);
test("defaults preserve all configured cards and all analytical sections",()=>{
  const d=p.defaultDashboardPrefs();
  assert.equal(d.version,1);assert.equal(d.category,"all");assert.equal(d.favoritesOnly,false);
  assert.equal(d.density,"detailed");assert.deepEqual(d.favorites,[]);
  assert.equal(d.heatmap,true);assert.equal(d.intelligence,true);assert.equal(d.references,true);
  assert.deepEqual(p.dashboardCardIds(d),ids);
});
test("invalid and future-version storage falls back without throwing",()=>{
  for(const raw of [null,"{","null","[]","42",'{"version":2,"favorites":["gold"],"density":"compact"}']){
    assert.deepEqual(p.parseDashboardPrefs(raw),p.defaultDashboardPrefs());
  }
});
test("only supported preferences survive normalization; favorite identities are deduplicated",()=>{
  const d=p.normalizeDashboardPrefs({version:1,favorites:["gold","bogus","gold",7,"silver"],category:"other",density:"small",favoritesOnly:"true",heatmap:false,intelligence:0,references:null,secret:"ignore"});
  assert.deepEqual(d,{...p.defaultDashboardPrefs(),favorites:["gold","silver"],heatmap:false});
});
test("favorite toggles are immutable, limited to configured commodities and reversible",()=>{
  const d=p.defaultDashboardPrefs(),a=p.toggleFavorite(d,"gold");
  assert.deepEqual(d.favorites,[]);assert.deepEqual(a.favorites,["gold"]);
  const b=p.toggleFavorite(a,"crude-wti");
  assert.deepEqual(b.favorites,["gold","crude-wti"]);
  assert.deepEqual(p.toggleFavorite(b,"gold").favorites,["crude-wti"]);
  assert.deepEqual(p.toggleFavorite(a,"unknown"),a);
});
test("favorites-first ordering retains configured order within each group",()=>{
  const d={...p.defaultDashboardPrefs(),favorites:["gold","crude-brent","platinum"]};
  assert.deepEqual(p.dashboardCardIds(d),["crude-brent","gold","platinum",...ids.filter(id=>!d.favorites.includes(id))]);
  assert.equal(p.dashboardCardIds(d).length,8);
});
test("favorites-only and category filters intersect; no hidden fallback on empty selection",()=>{
  const d={...p.defaultDashboardPrefs(),favorites:["gold","crude-wti"],favoritesOnly:true};
  assert.deepEqual(p.dashboardCardIds(d),["crude-wti","gold"]);
  assert.deepEqual(p.dashboardCardIds({...d,category:"energy"}),["crude-wti"]);
  assert.deepEqual(p.dashboardCardIds({...d,category:"metals"}),["gold"]);
  assert.deepEqual(p.dashboardCardIds({...d,favorites:["gold"],category:"energy"}),[]);
  assert.deepEqual(p.dashboardCardIds({...d,favorites:[]}),[]);
});
test("serialized preferences round-trip and fresh defaults do not share mutable arrays",()=>{
  const d={...p.defaultDashboardPrefs(),favorites:["copper"],category:"metals",density:"compact",favoritesOnly:true,heatmap:false,intelligence:false,references:false};
  assert.deepEqual(p.parseDashboardPrefs(JSON.stringify(d)),d);
  const a=p.defaultDashboardPrefs();a.favorites.push("gold");
  assert.deepEqual(p.defaultDashboardPrefs().favorites,[]);
  assert.equal(p.DASHBOARD_KEY,"cc-dashboard-preferences-v1");
});
