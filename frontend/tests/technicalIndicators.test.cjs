const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),ts=require("typescript");
const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,"../src/lib/technicalIndicators.ts"),"utf8"),{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText;
const mod={exports:{}};
new Function("require","module","exports",code)(require,mod,mod.exports);
const {normalizeHistory,sma,ema,rsi,macd,technicalSeries,visibleIndices,seriesPath}=mod.exports;
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-9,actual+" != "+expected);
const now=Date.parse("2026-12-02T10:00:00Z");
const point=(timestamp,price)=>({timestamp,price});

test("daily observations are sorted without mutation and invalid/duplicate/future dates fail closed",()=>{
  const h=[point("2026-12-02",12),point("2026-11-30",10),point("2026-12-01",11)];
  assert.deepEqual(normalizeHistory(h,now).map(p=>p.price),[10,11,12]);
  assert.equal(h[0].timestamp,"2026-12-02");
  for(const bad of [point("2026-12-03",10),point("2026-11-31",10),point("2026-11-30",99),point("2026-11-29",NaN),point("2026-11-29T00:00:00Z",1)])assert.deepEqual(normalizeHistory([...h,bad],now),[]);
  assert.deepEqual(normalizeHistory([point("2026-12-02",-1)],now),[point("2026-12-02",-1)]);
});
test("SMA and SMA-seeded EMA align to first full window",()=>{
  assert.deepEqual(sma([1,2,3,7,4],3),[null,null,2,4,14/3]);
  assert.deepEqual(ema([1,2,3,7,4],3),[null,null,2,4.5,4.25]);
  assert.deepEqual(ema([2,3],3),[null,null]);
  assert.deepEqual(sma([2,NaN,3],2),[null,null,null]);
  assert.deepEqual(sma([1,2],0),[null,null]);
});
test("Wilder RSI uses price differences and recursive smoothing",()=>{
  const v=rsi([1,2,3,2,4],2);
  assert.deepEqual(v.slice(0,4),[null,null,100,50]);
  near(v[4],100-100/6);
  assert.equal(rsi(Array(15).fill(10),14)[14],50);
  assert.equal(rsi(Array.from({length:15},(_,i)=>15-i),14)[14],0);
  assert.ok(rsi(Array.from({length:14},(_,i)=>i),14).every(v=>v===null));
});
test("Wilder RSI matches published-style 14-period reference sequence",()=>{
  const values=[44.34,44.09,44.15,43.61,44.33,44.83,45.10,45.42,45.84,46.08,45.89,46.03,45.61,46.28,46.28,46,46.03];
  const v=rsi(values);
  assert.equal(v[13],null);
  assert.ok(Math.abs(v[14]-70.46413502109705)<1e-8);
  assert.ok(Math.abs(v[15]-66.24961855355505)<1e-8);
});
test("MACD uses independently seeded signal; standard requires 34 observations for histogram",()=>{
  const v=Array.from({length:34},(_,i)=>i+1);
  const m=macd(v);
  assert.equal(m.line[24],null);near(m.line[25],7);
  assert.equal(m.signal[32],null);assert.equal(m.histogram[32],null);
  near(m.signal[33],7);near(m.histogram[33],0);
  const short=macd(v.slice(0,13),5,10,4);
  near(short.line[9],2.5);assert.equal(short.signal[11],null);near(short.signal[12],2.5);near(short.histogram[12],0);
  assert.ok(macd(v,26,12,9).line.every(x=>x===null));
});
test("display window does not reset indicator warm-up or insert nonobserved dates",()=>{
  const h=Array.from({length:20},(_,i)=>point(new Date(Date.UTC(2026,10,13+i)).toISOString().slice(0,10),i+1));
  const indices=visibleIndices(h,"1W",now);
  assert.deepEqual(indices,[13,14,15,16,17,18,19]);
  const data=technicalSeries(h,"short");
  near(data.sma[indices[0]],9.5);
  assert.equal(data.rsi[14],100);
  assert.deepEqual(visibleIndices([point("2026-10-01",1)],"1M",now),[]);
  assert.equal(technicalSeries(h,"standard").signal[19],null);
});
test("chart paths break at missing values and preserve observation alignment",()=>{
  assert.equal(seriesPath([null,2,3,null,5],[0,1,2,3,4],i=>i*10,v=>100-v),"M10.00,98.00 L20.00,97.00 M40.00,95.00");
  assert.equal(seriesPath([null,null],[0,1],i=>i,v=>v),"");
});
