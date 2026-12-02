const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

function load(name) {
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, "../src/lib/" + name + ".ts"), "utf8"),
    { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } }).outputText;
  const mod = { exports: {} };
  new Function("module", "exports", code)(mod, mod.exports);
  return mod.exports;
}
const { parseAlerts, evaluateAlerts, notifyHits } = load("alerts");
const { requestJson, requestExport } = load("http");
const NOW = Date.parse("2026-12-02T04:00:00Z");
const alert = (id, type, targetPrice, overrides={}) => ({ id, type, targetPrice, commodityId: "gold",
  commodityName: "Gold", createdAt: new Date(NOW).toISOString(), triggered: false, ...overrides });
const quote = (price, overrides={}) => ({ id: "gold", source: "yahoo_finance", dataStatus: "provider",
  isSimulated: false, isStale: false, sourceTimestamp: new Date(NOW).toISOString(), price, unit: "per troy oz", ...overrides });

test("already-met and equality conditions trigger independently on first fresh sample", () => {
  const result = evaluateAlerts([alert("a","above",100), alert("b","below",100), alert("c","above",101)], [quote(100)], NOW);
  assert.deepEqual(result.hits.map(h => h.alert.id), ["a","b"]);
  assert.equal(result.next[2].triggered, false);
  assert.deepEqual(evaluateAlerts(result.next, [quote(101)], NOW).hits.map(h => h.alert.id), ["c"]);
});

test("triggered state persists on reload and never notifies twice", () => {
  const {next} = evaluateAlerts([alert("a","above",90)], [quote(100)], NOW);
  const stored = parseAlerts(JSON.stringify(next));
  assert.equal(stored[0].triggered, true);
  assert.equal(evaluateAlerts(stored,[quote(110)],NOW).hits.length, 0);
  assert.deepEqual(parseAlerts("broken"), []);
  assert.deepEqual(parseAlerts(JSON.stringify([null, alert("a","above",-1)])), []);
});

test("stale, simulated, unavailable and old timestamps do not trigger", () => {
  for (const q of [quote(100,{isStale:true}),quote(100,{isSimulated:true}),quote(null,{dataStatus:"unavailable"}),
    quote(100,{sourceTimestamp:new Date(NOW-3600000).toISOString()})]) {
    assert.equal(evaluateAlerts([alert("a","above",90)], [q], NOW).hits.length,0);
  }
});

test("legacy aluminium alert cannot fire after unit correction", () => {
  const a = alert("a","above",100,{commodityId:"aluminium"});
  const q = quote(2800,{id:"aluminium",unit:"per metric tonne"});
  assert.equal(evaluateAlerts([a],[q],NOW).hits.length,0);
  assert.equal(evaluateAlerts([{...a,unit:q.unit}],[q],NOW).hits.length,1);
});

test("denied and throwing notification do not change triggered state", () => {
  const {next,hits} = evaluateAlerts([alert("a","above",90),alert("b","above",91)],[quote(100)],NOW);
  let calls=0;
  notifyHits(hits,"denied",()=>calls++);
  assert.equal(calls,0);
  notifyHits(hits,"granted",()=>{calls++;throw Error("unsupported");});
  assert.equal(calls,2);
  assert.ok(next.every(a=>a.triggered));
});

test("HTTP helper rejects offline, 429, 500, HTML and invalid JSON", async () => {
  const original=global.fetch;
  try {
    global.fetch=async()=>{throw Error("private upstream detail");};
    await assert.rejects(requestJson("https://example.com"), /Network error/);
    for (const code of [429,500]) {
      global.fetch=async()=>new Response("private detail",{status:code});
      await assert.rejects(requestJson("https://example.com"), new RegExp("API "+code));
    }
    global.fetch=async()=>new Response("<html>",{headers:{"content-type":"text/html"}});
    await assert.rejects(requestJson("https://example.com"), /Unexpected response format/);
    global.fetch=async()=>new Response("{broken",{headers:{"content-type":"application/json"}});
    await assert.rejects(requestJson("https://example.com"), /invalid response/);
    global.fetch=async()=>new Response('{"ok":true}',{headers:{"content-type":"application/json"}});
    assert.deepEqual(await requestJson("https://example.com"),{ok:true});
  } finally {global.fetch=original;}
});

test("request timeout and caller cancellation abort underlying fetch", async () => {
  const original=global.fetch;
  try {
    global.fetch=(_,init)=>new Promise((resolve,reject)=>{
      if(init.signal.aborted) reject(Error("aborted"));
      else init.signal.addEventListener("abort",()=>reject(Error("aborted")),{once:true});
    });
    await assert.rejects(requestJson("https://example.com",{},5),/timed out/);
    const controller=new AbortController();
    const result=requestJson("https://example.com",{signal:controller.signal});
    controller.abort();
    await assert.rejects(result,/cancelled/);
  } finally {global.fetch=original;}
});

test("exports reject HTTP errors, wrong types and error-shaped successful bodies", async () => {
  const original=global.fetch;
  try {
    for (const status of [404,500]) {
      global.fetch=async()=>new Response('{"error":"oops"}',{status,headers:{"content-type":"application/json"}});
      await assert.rejects(requestExport("https://example.com","json"), /API/);
    }
    global.fetch=async()=>new Response('{"error":"oops"}',{headers:{"content-type":"application/json"}});
    await assert.rejects(requestExport("https://example.com","json"), /Invalid export/);
    await assert.rejects(requestExport("https://example.com","csv"), /Unexpected export/);
    global.fetch=async()=>new Response("error",{headers:{"content-type":"text/csv"}});
    await assert.rejects(requestExport("https://example.com","csv"), /Invalid CSV/);
    global.fetch=async()=>new Response('{"exported_at":"2026-12-02","commodities":[]}',{headers:{"content-type":"application/json"}});
    assert.equal((await requestExport("https://example.com","json")).type,"application/json");
    global.fetch=async()=>new Response("date,price,currency,commodity,unit,source\n2026-12-02,1,USD,Gold,oz,yahoo_finance",{headers:{"content-type":"text/csv"}});
    assert.equal((await requestExport("https://example.com","csv")).type,"text/csv");
  } finally {global.fetch=original;}
});
