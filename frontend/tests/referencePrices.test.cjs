const {test}=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),ts=require("typescript");
const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,"../src/lib/referencePrices.ts"),"utf8"),{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText;
const mod={exports:{}};
new Function("require","module","exports",code)(require,mod,mod.exports);
const {parseReferenceFeed}=mod.exports;
const now=Date.parse("2026-12-02T12:00:00Z");
function record(id,series,name,unit,sourceUrl){
  return {id,series,name,unit,sourceUrl,source:"eia",currency:"USD",instrument:"spot",frequency:"daily",status:"provider",
    price:80.25,observedOn:"2026-12-01",fetchedAt:"2026-12-02T11:00:00Z",reason:null};
}
function fixture(){return {schemaVersion:1,records:[
  record("wti-spot","RWTC","WTI Cushing spot","per barrel","https://www.eia.gov/dnav/pet/hist/RWTCd.htm"),
  record("brent-spot","RBRTE","Brent spot","per barrel","https://www.eia.gov/dnav/pet/hist/RBRTED.htm"),
  record("henry-hub-spot","RNGWHHD","Henry Hub natural gas spot","per MMBtu","https://www.eia.gov/dnav/ng/hist/RNGWHHDD.htm")
]};}
test("reference feed validates all three independent spot identities",()=>{
  const f=fixture();f.records[0].price=-5;
  assert.deepEqual(parseReferenceFeed(f,now),f.records);
});
test("unavailable and stale records retain explicit status and never use placeholder prices",()=>{
  const f=fixture();
  Object.assign(f.records[0],{status:"unavailable",price:null,observedOn:null,fetchedAt:null,reason:"not_configured"});
  Object.assign(f.records[1],{status:"stale",reason:"timeout"});
  assert.equal(parseReferenceFeed(f,now)[0].price,null);
  f.records[0].price=0;
  assert.throws(()=>parseReferenceFeed(f,now));
});
test("reject futures, mismatched units, source URLs, duplicate IDs, missing dates and future observations",()=>{
  for(const bad of [{instrument:"futures"},{unit:"per lb"},{source:"yahoo_finance"},{sourceUrl:"https://evil.example"},
    {series:"RBRTE"},{price:NaN},{price:null},{observedOn:"2026-12-03"},{observedOn:"2026-11-31"},
    {fetchedAt:"2026-12-03T12:00:00Z"},{reason:"unexpected"}]){
    const f=fixture();Object.assign(f.records[0],bad);assert.throws(()=>parseReferenceFeed(f,now));
  }
  const f=fixture();f.records[1]=f.records[0];assert.throws(()=>parseReferenceFeed(f,now));
  assert.throws(()=>parseReferenceFeed({schemaVersion:1,records:[]},now));
});
