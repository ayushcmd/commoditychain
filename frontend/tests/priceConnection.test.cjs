const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

// Compile this dependency-free transport module with the existing TypeScript dependency.
const file = path.join(__dirname, "../src/lib/priceConnection.ts");
const compiled = ts.transpileModule(fs.readFileSync(file, "utf8"), {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
}).outputText;
const mod = { exports: {} };
new Function("module", "exports", compiled)(mod, mod.exports);
const { createPriceConnection, parsePriceSnapshot } = mod.exports;

const NOW = Date.parse("2026-01-10T12:00:00Z");
function quote(overrides = {}) {
  return { id: "gold", name: "Gold", ticker: "GC=F", unit: "per troy oz",
    category: "metals", currency: "USD", price: 100, previousClose: 99,
    change: 1, changePercent: 1, high24h: 102, low24h: 98, volume: null,
    marketStatus: "unknown", lastUpdated: new Date(NOW).toISOString(),
    source: "yahoo_finance", sourceTimestamp: new Date(NOW).toISOString(),
    fetchedAt: new Date(NOW).toISOString(), dataStatus: "provider", isStale: false,
    isSimulated: false, history: [{ timestamp: "2026-01-09", price: 99 }], ...overrides };
}

function harness(extra = {}) {
  let clock = 0, seq = 0;
  const timers = new Map(), sockets = [], requests = [];
  function tick(ms) {
    const target = clock + ms;
    for (;;) {
      const next = [...timers.entries()].filter(([, t]) => t.at <= target)
        .sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
      if (!next) break;
      timers.delete(next[0]); clock = next[1].at; next[1].fn();
    }
    clock = target;
  }
  function socket() {
    const ws = {
      closed: false, sent: [], onopen: null, onmessage: null, onerror: null, onclose: null,
      close() { this.closed = true; this.onclose?.(); },
      send(data) { this.sent.push(data); },
      open() { this.onopen?.(); },
      message(data) { this.onmessage?.({ data: typeof data === "string" ? data : JSON.stringify(data) }); },
      fail() { this.onerror?.(); this.onclose?.(); },
    };
    sockets.push(ws); return ws;
  }
  const store = createPriceConnection({
    ...extra, socket, fetch: signal => new Promise((resolve, reject) => requests.push({ signal, resolve, reject })),
    pollMs: 60000, reconnectMs: 3000, random: () => .5, now: () => NOW + clock,
    setTimer: (fn, ms) => { const id = ++seq; timers.set(id, { fn, at: clock + ms }); return id; },
    clearTimer: id => timers.delete(id),
  });
  return { store, timers, sockets, requests, tick };
}
const flush = async () => { await Promise.resolve(); await Promise.resolve(); };

test("subscribers share one transport; final cleanup cancels timers and requests", async () => {
  const h = harness();
  const a = h.store.subscribe(() => {}), b = h.store.subscribe(() => {});
  assert.equal(h.sockets.length, 1); assert.equal(h.requests.length, 1);
  a(); assert.equal(h.sockets[0].closed, false);
  const lateClose = h.sockets[0].onclose;
  b(); assert.equal(h.sockets[0].closed, true);
  assert.equal(h.requests[0].signal.aborted, true); assert.equal(h.timers.size, 0);
  lateClose(); h.tick(180000); assert.equal(h.sockets.length, 1);
});

test("Strict Mode-style unsubscribe/remount ignores old socket and HTTP callbacks", async () => {
  const h = harness();
  const off = h.store.subscribe(() => {});
  const lateMessage = h.sockets[0].onmessage, lateClose = h.sockets[0].onclose;
  off(); const again = h.store.subscribe(() => {});
  assert.equal(h.sockets.length, 2); assert.equal(h.requests.length, 2);
  lateMessage({ data: JSON.stringify([quote({ price: 999 })]) }); lateClose();
  h.requests[0].resolve([quote({ price: 999 })]); await flush();
  assert.equal(h.store.getSnapshot().records.length, 0);
  h.sockets[1].open(); h.sockets[1].message([quote()]);
  assert.equal(h.store.getSnapshot().records[0].price, 100);
  assert.equal(h.requests[1].signal.aborted, true); again();
});

test("valid data pauses polling, ignores late HTTP results, and responds to heartbeat", async () => {
  const h = harness(), off = h.store.subscribe(() => {});
  const ws = h.sockets[0]; ws.open();
  assert.equal(h.store.getSnapshot().isConnected, false);
  ws.message([quote()]); assert.equal(h.store.getSnapshot().isConnected, true);
  assert.equal(h.requests[0].signal.aborted, true);
  h.requests[0].resolve([quote({ price: 999 })]); await flush();
  assert.equal(h.store.getSnapshot().records[0].price, 100);
  ws.message({ ping: true }); assert.deepEqual(ws.sent, ['{"pong":true}']);
  h.tick(120000); assert.equal(h.requests.length, 1);
  off();
});

test("socket outage resumes polling and reconnects; valid recovery pauses polling again", async () => {
  const h = harness(), off = h.store.subscribe(() => {});
  h.sockets[0].open(); h.sockets[0].message([quote()]); h.sockets[0].fail();
  assert.equal(h.store.getSnapshot().isConnected, false);
  assert.equal(h.store.getSnapshot().records[0].isStale, true);
  assert.equal(h.requests.length, 2);
  h.requests[1].resolve([quote({ price: 101 })]); await flush();
  assert.equal(h.store.getSnapshot().records[0].price, 101);
  h.tick(3000); assert.equal(h.sockets.length, 2);
  h.sockets[1].open(); h.sockets[1].message([quote({ price: 102 })]);
  h.tick(60000); assert.equal(h.requests.length, 2);
  assert.equal(h.store.getSnapshot().isConnected, true); off();
});

test("reconnect backoff increases, caps at 60s and resets after valid data", () => {
  const h = harness(), off = h.store.subscribe(() => {});
  for (const delay of [3000, 6000, 12000, 24000, 48000, 60000, 60000]) {
    const count = h.sockets.length; h.sockets.at(-1).fail();
    h.tick(delay - 1); assert.equal(h.sockets.length, count);
    h.tick(1); assert.equal(h.sockets.length, count + 1);
  }
  h.sockets.at(-1).open(); h.sockets.at(-1).message([quote()]);
  const count = h.sockets.length; h.sockets.at(-1).fail(); h.tick(3000);
  assert.equal(h.sockets.length, count + 1); off();
});

test("invalid data and heartbeat cannot keep a silent price connection healthy", () => {
  const h = harness(), off = h.store.subscribe(() => {});
  const ws = h.sockets[0]; ws.open(); ws.message([quote()]);
  h.tick(90000); ws.message({ ping: true }); ws.message([quote({ isSimulated: true })]);
  ws.message("not JSON"); h.tick(90000);
  assert.equal(ws.closed, true); assert.equal(h.store.getSnapshot().isConnected, false);
  assert.equal(h.requests.length, 2); off();
});

test("handshake and HTTP deadlines abort hung operations; manual refresh is coalesced", () => {
  const h = harness(), off = h.store.subscribe(() => {});
  h.store.refresh(); h.store.refresh(); assert.equal(h.requests.length, 1);
  h.tick(15000); assert.equal(h.sockets[0].closed, true);
  h.tick(30000); assert.equal(h.requests[0].signal.aborted, true);
  assert.equal(h.store.getSnapshot().loading, false);
  assert.ok(h.store.getSnapshot().error); off();
});

test("validator rejects malformed or legacy data and keeps explicit unavailable and stale states", () => {
  assert.equal(parsePriceSnapshot([null], NOW), null);
  assert.equal(parsePriceSnapshot([quote({ source: undefined })], NOW), null);
  assert.equal(parsePriceSnapshot([quote({ history: [null] })], NOW), null);
  assert.equal(parsePriceSnapshot([quote(), quote()], NOW), null);
  assert.equal(parsePriceSnapshot([quote({ price: Infinity })], NOW), null);
  assert.equal(parsePriceSnapshot([quote({ isSimulated: true })], NOW), null);
  const older = new Date(NOW - 3600000).toISOString();
  assert.equal(parsePriceSnapshot([quote({ lastUpdated: older, sourceTimestamp: older })], NOW)[0].isStale, true);
  const unavailable = quote({ price: null, previousClose: null, change: null, changePercent: null,
    high24h: null, low24h: null, volume: null, source: null, sourceTimestamp: null,
    fetchedAt: null, lastUpdated: null, history: [], dataStatus: "unavailable" });
  assert.equal(parsePriceSnapshot([unavailable], NOW)[0].price, null);
});

const {readMarketCache, MARKET_CACHE_KEY, MARKET_CACHE_MAX_AGE}=mod.exports;
function memory(){const data=new Map();return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};}
test("snapshot persists history and restores immediately during a cold start without fresh alerts",async()=>{
 const storage=memory(), first=harness({storage:()=>storage});
 const off=first.store.subscribe(()=>{});
 first.requests[0].resolve([quote()]);await flush();off();
 const second=harness({storage:()=>storage}), stop=second.store.subscribe(()=>{});
 const saved=second.store.getSnapshot();assert.equal(saved.loading,false);
 assert.deepEqual(saved.records[0].history,quote().history);assert.equal(saved.records[0].isStale,true);
 const source=fs.readFileSync(path.join(__dirname,"../src/lib/alerts.ts"),"utf8");
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
 const alerts={exports:{}};new Function("module","exports",js)(alerts,alerts.exports);
 assert.equal(alerts.exports.evaluateAlerts([{id:"a",commodityId:"gold",type:"above",targetPrice:1,triggered:false}],saved.records,NOW).hits.length,0);
 second.requests[0].reject(new Error("offline"));await flush();assert.equal(second.store.getSnapshot().records[0].price,100);
 second.sockets[0].message([quote({price:101})]);assert.equal(second.store.getSnapshot().records[0].price,101);
 assert.equal(second.store.getSnapshot().records[0].isStale,false);stop();
});
test("cache rejects corrupt, expired, incompatible, future and simulated snapshots",()=>{
 const pack=(records=[quote()],savedAt=NOW,version=1)=>JSON.stringify({records,savedAt,version});
 for(const raw of ["{",pack([],NOW),pack([quote()],NOW,2),pack([quote()],NOW-MARKET_CACHE_MAX_AGE-1),pack([quote()],NOW+1),pack([quote({isSimulated:true})]),pack([quote({history:[{timestamp:"2099-01-01",price:100}]})])])assert.equal(readMarketCache(raw,NOW),null);
});
test("older observations and older fetches cannot overwrite new prices",()=>{
 const h=harness(),off=h.store.subscribe(()=>{});h.sockets[0].message([quote()]);
 const old=new Date(NOW-60000).toISOString();
 h.sockets[0].message([quote({price:50,sourceTimestamp:old,lastUpdated:old})]);
 h.sockets[0].message([quote({price:60,fetchedAt:old})]);
 assert.equal(h.store.getSnapshot().records[0].price,100);off();
});
test("blocked storage does not prevent live data",async()=>{
 const h=harness({storage:()=>{throw Error("denied");}}),off=h.store.subscribe(()=>{});
 h.requests[0].resolve([quote()]);await flush();assert.equal(h.store.getSnapshot().records[0].price,100);off();
});
