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
const {marketIntelligence,returnVolatility,maxDrawdown}=load("marketIntelligence.ts");
const {COMMODITIES_CONFIG}=load("constants.ts");
const now=Date.parse("2026-12-02T12:00:00Z"),stamp=new Date(now-60000).toISOString();
const history=(prices,start=24)=>prices.map((price,i)=>({timestamp:new Date(Date.UTC(2026,10,start+i)).toISOString().slice(0,10),price}));
const quote=(id,prices,extra={})=>({...COMMODITIES_CONFIG.find(c=>c.id===id),price:100,source:"yahoo_finance",sourceTimestamp:stamp,dataStatus:"provider",isStale:false,isSimulated:false,history:history(prices),...extra});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+" != "+b);
const sample=()=>[quote("crude-wti",[100,110,120,105,115,120]),quote("gold",[100,100,100,100,100,100]),quote("silver",[200,210,220,230,235,240])];

test("fixed cohort rebases each asset and averages normalized sector levels, not raw prices",()=>{
  const r=marketIntelligence(sample(),30,"all",now);
  assert.equal(r.included,3);assert.equal(r.total,8);assert.equal(r.dates.length,6);
  assert.equal(r.dates[0],"2026-11-24");assert.equal(r.dates[5],"2026-11-29");
  assert.deepEqual(r.sectors.map(s=>[s.sector,s.count,s.total]),[["energy",1,3],["metals",2,5]]);
  near(r.sectors[0].index[0],100);near(r.sectors[0].performance,20);near(r.sectors[1].performance,10);
  near(r.sectors[1].index[1],102.5);
});
test("volatility uses sample standard deviation of five simple returns; flat series is zero",()=>{
  const v=[100,110,110,121,121,121];
  near(returnVolatility(v),Math.sqrt(30));
  assert.equal(returnVolatility([10,10,10,10,10,10]),0);
  assert.equal(returnVolatility([1,2,3]),null);
  assert.equal(returnVolatility([1,2,0,3,4,5]),null);
});
test("drawdown is peak to subsequent trough, not first to last or intraday range",()=>{
  near(maxDrawdown([100,120,90,150,135,160]),-25);
  near(maxDrawdown([100,90,80,110,100,105]),-20);
  assert.equal(maxDrawdown([1,2,3]),0);
  assert.equal(maxDrawdown([1,-2]),null);
});
test("only exact common date labels are used; insufficient overlap is explicit",()=>{
  const a=quote("gold",[100,110,120,130,140,150,160]);
  const b=quote("silver",[200,210,220,230,240,250,260],{history:history([200,210,220,230,240,250,260],25)});
  const r=marketIntelligence([a,b],30,"metals",now);
  assert.equal(r.dates.length,6);assert.equal(r.dates[0],"2026-11-25");assert.equal(r.dates[5],"2026-11-30");
  near(r.rows.find(x=>x.id==="gold").performance,(160/110-1)*100);
  near(r.rows.find(x=>x.id==="silver").performance,25);
  const c={...b,history:history([200,210,220,230,240,250,260],26)};
  const short=marketIntelligence([a,c],30,"metals",now);
  assert.equal(short.commonCount,5);assert.equal(short.included,0);assert.deepEqual(short.dates,[]);
  assert.equal(short.rows.find(x=>x.id==="gold").reason,"Insufficient or old shared dates");
});
test("stale, unavailable, simulated, duplicate and wrong-unit quotes stay excluded",()=>{
  const q=quote("gold",[100,101,102,103,104,105]);
  for(const extra of [{isStale:true},{sourceTimestamp:new Date(now-1800001).toISOString()},{isSimulated:true},{unit:"per lb"},{sourceTimestamp:"bad"}]){
    const r=marketIntelligence([{...q,...extra}],30,"all",now);
    assert.equal(r.included,0);assert.notEqual(r.rows.find(x=>x.id==="gold").reason,null);
    assert.equal(r.highestVolatility,null);
  }
  assert.equal(marketIntelligence([q,q],30,"all",now).included,0);
});
test("invalid and nonpositive history is excluded, old shared dates never produce a recent comparison",()=>{
  const q=quote("gold",[100,101,102,103,104,105]);
  for(const h of [[...q.history,q.history[0]],history([100,101,0,103,104,105]),history([100,101,102,103,104,105],10)]){
    const r=marketIntelligence([{...q,history:h}],30,"metals",now);
    assert.equal(r.included,0);assert.equal(r.rows.find(x=>x.id==="gold").performance,null);
  }
});
test("sector and range filters constrain the comparison, empty feed retains configured coverage",()=>{
  const records=sample();
  const r=marketIntelligence(records,30,"energy",now);
  assert.equal(r.included,1);assert.equal(r.total,3);assert.equal(r.sectors.length,1);
  assert.equal(r.highestVolatility.id,"crude-wti");
  const old=quote("gold",[100,101,102,103,104,105],{history:[...history([80,85,90,95,98],7),...history([100],29)]});
  assert.equal(marketIntelligence([old],30,"all",now).included,1);
  assert.equal(marketIntelligence([old],14,"all",now).included,0);
  const e=marketIntelligence([],30,"all",now);
  assert.equal(e.total,8);assert.equal(e.included,0);assert.equal(e.highestVolatility,null);
  assert.ok(e.sectors.every(s=>s.performance===null));
});
