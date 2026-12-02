const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),ts=require("typescript");
const cache=new Map();
function load(file){
  if(cache.has(file))return cache.get(file);
  const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,"../src/lib",file),"utf8"),{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText;
  const mod={exports:{}};
  new Function("require","module","exports",code)(id=>id.startsWith("./")?load(id.slice(2)+".ts"):require(id),mod,mod.exports);
  cache.set(file,mod.exports);return mod.exports;
}
const {marketPerformance,summarizeMarket,simpleReturn,heatTone}=load("marketPerformance.ts");
const {COMMODITIES_CONFIG}=load("constants.ts");
const now=Date.parse("2026-12-02T10:00:00Z");
const stamp=new Date(now-60000).toISOString();
const quote=(id,price=100,extra={})=>{
  const c=COMMODITIES_CONFIG.find(x=>x.id===id);
  return {...c,price,previousClose:100,source:"yahoo_finance",sourceTimestamp:stamp,
    dataStatus:"provider",isStale:false,isSimulated:false,history:[],...extra};
};
const history=(scale=1)=>Array.from({length:11},(_,i)=>({
  timestamp:new Date(Date.UTC(2026,10,22+i)).toISOString().slice(0,10),price:(100+i)*scale
}));
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+" != "+b);

test("all eight configured markets remain visible on empty or partial feed",()=>{
  const empty=marketPerformance([],"daily",now);
  assert.equal(empty.tiles.length,8);
  assert.ok(empty.tiles.every(t=>t.status==="unavailable"&&t.change===null));
  const s=summarizeMarket(empty.tiles);
  assert.equal(s.eligible,0);assert.equal(s.excluded,8);
  assert.equal(s.sectors[0].average,null);assert.deepEqual(s.gainers,[]);assert.deepEqual(s.losers,[]);
  const partial=marketPerformance([quote("gold",102)],"daily",now);
  assert.equal(partial.tiles.length,8);assert.equal(summarizeMarket(partial.tiles).eligible,1);
});
test("daily breadth and equal-weight sector mean exclude stale and missing changes",()=>{
  const records=[quote("crude-wti",102),quote("crude-brent",96),
    quote("natural-gas",150,{dataStatus:"stale",isStale:true}),
    quote("gold",100),quote("silver",101),
    quote("copper",110,{previousClose:0})];
  const {tiles}=marketPerformance(records,"daily",now);
  const s=summarizeMarket(tiles);
  assert.equal(s.eligible,4);assert.equal(s.unchanged,1);assert.equal(s.stale,1);
  assert.deepEqual(s.gainers.map(t=>t.id),["crude-wti","silver"]);
  assert.deepEqual(s.losers.map(t=>t.id),["crude-brent"]);
  assert.deepEqual(s.sectors,[{sector:"energy",count:2,total:3,average:-1},{sector:"metals",count:2,total:5,average:.5}]);
  assert.equal(tiles.find(t=>t.id==="natural-gas").change,50);
  assert.equal(heatTone(tiles.find(t=>t.id==="natural-gas")),"muted");
});
test("only actual gainers and losers are ranked, and sector filters constrain coverage",()=>{
  const {tiles}=marketPerformance([quote("gold",103),quote("silver",102),quote("crude-wti",97)],"daily",now);
  const m=summarizeMarket(tiles,"metals");
  assert.equal(m.total,5);assert.equal(m.eligible,2);assert.deepEqual(m.losers,[]);
  assert.deepEqual(m.gainers.map(t=>t.id),["gold","silver"]);
  const e=summarizeMarket(tiles,"energy");
  assert.deepEqual(e.gainers,[]);assert.equal(e.losers[0].id,"crude-wti");
});
test("aged, simulated, duplicate, future, wrong-unit and wrong-currency quotes are not ranked",()=>{
  for(const extra of [{isSimulated:true},{source:null},{currency:"INR"},{unit:"per lb"},{sourceTimestamp:"bad"},
    {sourceTimestamp:new Date(now+300001).toISOString()},{price:NaN},{dataStatus:"unavailable"}]){
    const t=marketPerformance([quote("gold",102,extra)],"daily",now).tiles.find(t=>t.id==="gold");
    assert.equal(t.status,"unavailable");assert.equal(t.change,null);
  }
  const aged=marketPerformance([quote("gold",102,{sourceTimestamp:new Date(now-1800001).toISOString()})],"daily",now);
  assert.equal(aged.tiles.find(t=>t.id==="gold").status,"stale");assert.equal(summarizeMarket(aged.tiles).eligible,0);
  assert.equal(summarizeMarket(marketPerformance([quote("gold"),quote("gold")],"daily",now).tiles).eligible,0);
});
test("historical comparison uses identical date endpoints and not each market's nearest date",()=>{
  const records=[quote("gold",999,{history:history()}),quote("silver",999,{history:history(2).slice(0,-1)}),
    quote("copper",999,{history:history(3)})];
  const five=marketPerformance(records,"5bars",now);
  assert.equal(five.start,"2026-11-27");assert.equal(five.end,"2026-12-02");
  near(five.tiles.find(t=>t.id==="gold").change,5/105*100);
  assert.equal(five.tiles.find(t=>t.id==="silver").change,null);
  near(five.tiles.find(t=>t.id==="copper").change,5/105*100);
  assert.equal(summarizeMarket(five.tiles).eligible,2);
  const ten=marketPerformance(records,"10bars",now);
  assert.equal(ten.start,"2026-11-22");near(ten.tiles.find(t=>t.id==="gold").change,10);
});
test("insufficient, malformed and old historical periods fail safely",()=>{
  const short=marketPerformance([quote("gold",100,{history:history().slice(0,4)})],"5bars",now);
  assert.equal(short.start,null);assert.equal(summarizeMarket(short.tiles).eligible,0);
  const broken=marketPerformance([quote("gold",100,{history:[...history(),history()[0]]})],"5bars",now);
  assert.equal(broken.end,null);
  const old=history().map(p=>({...p,timestamp:new Date(Date.parse(p.timestamp)-10*86400000).toISOString().slice(0,10)}));
  const aged=marketPerformance([quote("gold",100,{history:old})],"5bars",now);
  const t=aged.tiles.find(t=>t.id==="gold");
  assert.equal(t.status,"stale");assert.notEqual(t.change,null);assert.equal(summarizeMarket(aged.tiles).eligible,0);
});
test("return and color boundaries distinguish zero, decline, gain and unavailable",()=>{
  assert.equal(simpleReturn(0,10),null);assert.equal(simpleReturn(-1,10),null);assert.equal(simpleReturn(100,NaN),null);
  assert.equal(simpleReturn(100,-10),-110);assert.equal(simpleReturn(100,100),0);
  const base={status:"provider"};
  for(const [change,expected] of [[0,"flat"],[.2,"up-soft"],[1,"up-medium"],[3,"up-strong"],[-.2,"down-soft"],[-1,"down-medium"],[-3,"down-strong"],[null,"muted"]])assert.equal(heatTone({...base,change}),expected);
});
