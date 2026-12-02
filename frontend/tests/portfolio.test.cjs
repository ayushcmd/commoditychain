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
const p=load("portfolio.ts");
const now=Date.parse("2026-12-02T05:00:00Z"),stamp=new Date(now-60000).toISOString();
const position=(id="gold",price=100,qty=2)=>p.makePosition(id,price,qty,stamp);
const quote=(id="gold",price=125,extra={})=>({id,price,currency:"USD",unit:p.positionConfig(id).unit,source:"yahoo_finance",sourceTimestamp:stamp,dataStatus:"provider",isStale:false,isSimulated:false,...extra});

test("portfolio computes matching cost, value, PnL and weighted return",()=>{
  const s=p.summarizePortfolio([position(),position("silver",50,4)],[quote(),quote("silver",40)],now);
  assert.equal(s.cost,400);assert.equal(s.value,410);assert.equal(s.pnl,10);assert.equal(s.returnPct,2.5);
  assert.equal(s.allocation.length,2);assert.ok(Math.abs(s.allocation.reduce((a,x)=>a+x.share,0)-100)<1e-9);
});

test("missing quotes preserve positions and exclude their cost from priced subtotal",()=>{
  const s=p.summarizePortfolio([position(),position("silver")],[quote()],now);
  assert.equal(s.positions.length,2);assert.equal(s.pricedCount,1);assert.equal(s.positions[1].status,"unavailable");
  assert.equal(s.positions[1].cost,200);assert.equal(s.cost,200);assert.equal(s.value,250);assert.equal(s.pnl,50);
  const empty=p.summarizePortfolio([position()],[],now);
  assert.equal(empty.cost,null);assert.equal(empty.pnl,null);assert.equal(empty.returnPct,null);assert.deepEqual(empty.allocation,[]);
});

test("stale and old observed timestamps are last-known, not current",()=>{
  for(const q of [quote("gold",125,{isStale:true,dataStatus:"stale"}),quote("gold",125,{sourceTimestamp:new Date(now-1800001).toISOString()})]){
    const s=p.summarizePortfolio([position()],[q],now);assert.equal(s.staleCount,1);assert.equal(s.positions[0].status,"last_known");assert.equal(s.value,250);
  }
});

test("simulated, unavailable, invalid, wrong-unit and future quotes are never valued",()=>{
  for(const change of [{isSimulated:true},{dataStatus:"unavailable"},{source:null},{currency:"INR"},{unit:"per lb"},
    {price:null},{price:0},{price:-5},{price:Infinity},{sourceTimestamp:"bad"},{sourceTimestamp:new Date(now+300001).toISOString()}]){
    const v=p.valuePosition(position(),quote("gold",125,change),now);assert.equal(v.status,"unavailable");assert.equal(v.pnl,null);
  }
});

test("legacy aluminium cannot silently change price or quantity units",()=>{
  const legacy={commodityId:"aluminium",buyPrice:2,quantity:100,addedAt:stamp};
  assert.equal(p.positionConfig("aluminium").unit,"per metric tonne");
  assert.equal(p.valuePosition(legacy,quote("aluminium",2800),now).status,"unit_review");
  assert.equal(p.valuePosition({...legacy,unit:"per lb"},quote("aluminium",2800),now).value,null);
  assert.equal(p.valuePosition({...legacy,currency:"INR",unit:"per metric tonne"},quote("aluminium",2800),now).value,null);
  assert.equal(p.valuePosition(position("aluminium",2500,2),quote("aluminium",2800),now).pnl,600);
  const oldGold={commodityId:"gold",buyPrice:100,quantity:2,addedAt:stamp};
  assert.equal(p.valuePosition(oldGold,quote(),now).pnl,50);
});

test("malformed local records, duplicate IDs and invalid input are rejected",()=>{
  const good=position();
  const r=p.parsePositions(JSON.stringify([good,good,{...good,quantity:0},{...good,commodityId:"bad"},{...good,addedAt:"bad"}]));
  assert.deepEqual(r.items,[good]);assert.equal(r.rejected,4);
  assert.equal(p.parsePositions("{").rejected,1);assert.deepEqual(p.parsePositions(null),{items:[],rejected:0});
  for(const invalid of [0,-1,NaN,Infinity,1e10,1e-10,"2",null]){
    assert.equal(p.validAmount(invalid),false);assert.equal(p.makePosition("gold",invalid,2),null);
  }
});

test("new positions persist explicit quote units and USD currency",()=>{
  const x=position("aluminium",2500,2);
  assert.equal(x.unit,"per metric tonne");assert.equal(x.currency,"USD");
  assert.deepEqual(p.parsePositions(JSON.stringify([x])).items,[x]);
});
