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
const p=load("portfolio.ts"),s=load("portfolioStress.ts");
const now=Date.parse("2026-12-02T05:00:00Z"),stamp=new Date(now-60000).toISOString();
const item=(id,buy,qty)=>p.makePosition(id,buy,qty,stamp);
const quote=(id,price,extra={})=>({id,price,currency:"USD",unit:p.positionConfig(id).unit,source:"yahoo_finance",sourceTimestamp:stamp,dataStatus:"provider",isStale:false,isSimulated:false,...extra});
const values=(items,quotes)=>p.summarizePortfolio(items,quotes,now).positions;
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+" != "+b);
const sample=()=>values([item("gold",90,2),item("crude-wti",80,10)],[quote("gold",100),quote("crude-wti",80)]);

test("zero shock preserves baseline and existing unrealized PnL",()=>{
  const r=s.stressPortfolio(sample(),{});
  assert.equal(r.includedCount,2);assert.equal(r.baseline,1000);assert.equal(r.scenario,1000);
  assert.equal(r.delta,0);assert.equal(r.changePct,0);assert.equal(r.cost,980);assert.equal(r.scenarioPnl,20);
});
test("independent shocks use observed marks not entry prices and weight by marked value",()=>{
  const r=s.stressPortfolio(sample(),{"gold":10,"crude-wti":-25});
  near(r.baseline,1000);near(r.scenario,820);near(r.delta,-180);near(r.changePct,-18);
  near(r.scenarioPnl,-160);near(r.rows[0].scenarioMark,110);
  assert.deepEqual(r.impact.map(x=>x.id),["crude-wti","gold"]);
  near(r.impact.reduce((a,b)=>a+b.delta,0),r.delta);
});
test("sector coverage, exposure and contribution reconcile to included totals",()=>{
  const r=s.stressPortfolio(sample(),s.presetShocks("mixed",sample()));
  const [e,m]=r.sectors;
  assert.equal(e.count,1);assert.equal(m.count,1);
  near(e.baseline,800);near(e.scenario,600);near(e.share,80);near(e.delta,-200);
  near(m.share,20);near(m.delta,20);near(e.delta+m.delta,r.delta);
  near(e.share+m.share,100);
});
test("last-known marks require opt-in; unavailable and legacy units never valued",()=>{
  const legacy={commodityId:"aluminium",buyPrice:2,quantity:100,addedAt:stamp};
  const positions=values([item("gold",90,2),item("silver",25,4),item("copper",4,2),legacy],
    [quote("gold",100),quote("silver",30,{isStale:true,dataStatus:"stale"}),quote("aluminium",2800)]);
  const a=s.stressPortfolio(positions,{},false);
  assert.equal(a.includedCount,1);assert.equal(a.excludedCount,3);assert.equal(a.baseline,200);
  assert.equal(a.rows[1].reason,"Last-known mark excluded");assert.equal(a.rows[3].reason,"Confirm saved unit / currency");
  const b=s.stressPortfolio(positions,{},true);
  assert.equal(b.includedCount,2);assert.equal(b.excludedCount,2);assert.equal(b.staleCount,1);assert.equal(b.baseline,320);
  assert.equal(b.rows[2].baseline,null);assert.equal(b.rows[3].scenario,null);
});
test("missing or simulated quotes and empty portfolios produce null scenario totals",()=>{
  const r=s.stressPortfolio(values([item("gold",90,2)],[quote("gold",100,{isSimulated:true})]),{"gold":20},true);
  assert.equal(r.includedCount,0);assert.equal(r.baseline,null);assert.equal(r.scenario,null);assert.equal(r.delta,null);
  assert.equal(r.changePct,null);assert.equal(r.scenarioPnl,null);assert.deepEqual(r.impact,[]);
  assert.equal(s.stressPortfolio([],{}).baseline,null);
});
test("shock bounds include complete loss and doubling; invalid shocks never clamp or masquerade as zero",()=>{
  for(const x of [-101,101,NaN,Infinity,null,"20"])assert.equal(s.validShock(x),false);
  for(const x of [-100,0,100,12.5])assert.equal(s.validShock(x),true);
  const r=s.stressPortfolio(sample(),{"gold":-100,"crude-wti":100});
  assert.equal(r.rows[0].scenario,0);assert.equal(r.rows[0].scenarioMark,0);assert.equal(r.rows[1].scenario,1600);
  const bad=s.stressPortfolio(sample(),{"gold":101});
  assert.equal(bad.rows[0].reason,"Invalid shock");assert.equal(bad.includedCount,1);assert.equal(bad.baseline,800);
  const totalLoss=s.stressPortfolio(sample(),{"gold":-100,"crude-wti":-100});
  assert.equal(totalLoss.scenario,0);assert.equal(totalLoss.changePct,-100);
});
test("presets are deterministic and scenario calculation does not mutate positions or shocks",()=>{
  const positions=sample(),before=JSON.stringify(positions);
  for(const p of s.PRESETS){
    const shocks=s.presetShocks(p.id,positions),original=JSON.stringify(shocks);
    assert.equal(shocks.gold,p.metals);assert.equal(shocks["crude-wti"],p.energy);
    s.stressPortfolio(positions,shocks);assert.equal(JSON.stringify(shocks),original);
    assert.equal(JSON.stringify(positions),before);
  }
});
