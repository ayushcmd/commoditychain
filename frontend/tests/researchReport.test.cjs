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
const {buildReport,renderReportHtml,escapeHtml}=load("researchReport.ts");
const {makePosition,positionConfig}=load("portfolio.ts");
const now=Date.parse("2026-12-02T12:00:00Z"),stamp=new Date(now-60000).toISOString();
const quote=(id,price,previousClose,extra={})=>({...positionConfig(id),price,previousClose,source:"yahoo_finance",sourceTimestamp:stamp,dataStatus:"provider",isStale:false,isSimulated:false,history:[100,102,104,106,108,110].map((p,i)=>({timestamp:new Date(Date.UTC(2026,10,26+i)).toISOString().slice(0,10),price:p})),...extra});
const options={range:30,sector:"all",includePortfolio:false,preset:"decline"};
const portfolio={items:[makePosition("gold",90,2,stamp),makePosition("silver",50,1,stamp)],rejected:0,storageError:false,loaded:true};
const quotes=()=>[quote("gold",100,90),quote("silver",55,50,{isStale:true,dataStatus:"stale"}),quote("crude-wti",80,100)];
const section=(r,title)=>r.tables.find(t=>t.title===title);
test("default market-only report preserves all eight configured markets and no portfolio fields",()=>{
  const r=buildReport(quotes(),options,portfolio,now);
  assert.equal(r.schemaVersion,1);assert.equal(r.generatedAt,new Date(now).toISOString());
  assert.equal(section(r,"Market observations").rows.length,8);
  assert.equal(r.tables.length,4);assert.match(r.summary[0],/^2\/8 markets eligible/);
  assert.doesNotMatch(JSON.stringify(r),/Entry \(USD\)|private hypothetical portfolio|Hypothetical portfolio/);
  const gold=section(r,"Market observations").rows.find(x=>x[0]==="Gold");
  assert.equal(gold[2],"$100.00");assert.equal(gold[3],"+11.11%");assert.equal(gold[5],stamp);
});
test("stale, missing, and simulated observations remain labeled, never zero-filled",()=>{
  const r=buildReport([...quotes(),quote("copper",100,90,{isSimulated:true})],options,portfolio,now);
  const rows=section(r,"Market observations").rows;
  const silver=rows.find(x=>x[0]==="Silver"),copper=rows.find(x=>x[0]==="Copper");
  assert.equal(silver[4],"Stale / last known");assert.equal(copper[2],"N/A");assert.equal(copper[4],"Unavailable");
  assert.match(r.summary[1],/^1 stale marks; 6 excluded/);
  const empty=buildReport([],options,portfolio,now);
  assert.match(empty.summary[0],/^0\/8 markets eligible/);
  assert.ok(section(empty,"Historical comparison").rows.every(x=>x[1]==="N/A"));
});
test("market scope filters only market tables and history uses shared dates",()=>{
  const r=buildReport(quotes(),{...options,sector:"energy",range:14},portfolio,now);
  assert.equal(section(r,"Market observations").rows.length,3);
  assert.match(section(r,"Historical comparison").note,/2026-11-26 to 2026-12-01/);
  assert.match(r.summary[2],/1\/3 markets included/);
  const gold=buildReport(quotes(),{...options,sector:"metals"},portfolio,now);
  assert.equal(section(gold,"Historical comparison").rows.find(x=>x[0]==="Gold")[1],"+10.00%");
});
test("portfolio opt-in uses all saved positions and scenario excludes stale marks",()=>{
  const r=buildReport(quotes(),{...options,sector:"energy",includePortfolio:true},portfolio,now);
  assert.match(r.summary[3],/2\/2 valued; 1 last-known/);
  assert.match(r.summary[3],/Priced value \$255\.00, PnL \$25\.00/);
  const p=section(r,"Hypothetical portfolio — private");
  assert.equal(p.rows.length,2);assert.equal(p.rows[0][2],"$90.00");
  const stress=section(r,"Illustrative stress scenario — Broad decline");
  assert.match(stress.note,/1\/2 included/);assert.match(stress.note,/Baseline \$200\.00, scenario \$160\.00, impact -\$40\.00/);
  assert.equal(stress.rows[1][2],"N/A");
});
test("portfolio read failures block inclusion, rejected records are disclosed, market-only remains available",()=>{
  assert.throws(()=>buildReport(quotes(),{...options,includePortfolio:true},{...portfolio,storageError:true},now),/could not be read/);
  assert.throws(()=>buildReport(quotes(),{...options,includePortfolio:true},{...portfolio,loaded:false},now),/could not be read/);
  assert.doesNotThrow(()=>buildReport(quotes(),options,{...portfolio,storageError:true},now));
  const r=buildReport(quotes(),{...options,includePortfolio:true},{...portfolio,rejected:2},now);
  assert.ok(r.summary.some(x=>x.includes("2 invalid saved records")));
});
test("snapshot is independent of later quote, settings and saved-position changes",()=>{
  const data=quotes(),opts={...options,includePortfolio:true},p={...portfolio,items:portfolio.items.map(x=>({...x}))};
  const r=buildReport(data,opts,p,now),before=JSON.stringify(r),html=renderReportHtml(r);
  data[0].price=999;opts.range=14;p.items[0].quantity=999;
  assert.equal(JSON.stringify(r),before);assert.equal(renderReportHtml(r),html);
  assert.notEqual(buildReport(data,opts,p,now).summary[3],r.summary[3]);
});
test("HTML escapes all text, includes print styles and blocks network / script resources",()=>{
  const r=buildReport(quotes(),options,portfolio,now);
  r.title='<script>alert("x")</script>';
  r.tables[0].rows[0][0]='<img src=x onerror=alert(1)>';
  r.limitations.push("& < > \" '");
  const html=renderReportHtml(r);
  assert.match(html,/^<!doctype html>/);assert.match(html,/Content-Security-Policy/);
  assert.match(html,/default-src 'none'/);assert.match(html,/@media print/);
  assert.doesNotMatch(html,/<script\b|<img\b|<a\b|<link\b/i);
  assert.match(html,/&lt;script&gt;/);assert.match(html,/&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.equal(escapeHtml("&<>\"'"),"&amp;&lt;&gt;&quot;&#39;");
  assert.match(html,/Source observation time \(UTC\)/);
});
