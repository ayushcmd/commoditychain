const {test}=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),ts=require("typescript");
const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,"../src/lib/economicCalendar.ts"),"utf8"),{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText;
const mod={exports:{}};new Function("require","module","exports",code)(require,mod,mod.exports);
const c=mod.exports;
const raw=JSON.parse(fs.readFileSync(path.join(__dirname,"../src/data/economic-calendar.json"),"utf8"));
const e=raw.find(e=>e.id==="eia-oil-2026-12-02");
const fed=raw.find(e=>e.id==="fed-fomc-2026-12");
const rbi=raw.find(e=>e.id==="rbi-mpc-2026-12");
const now=Date.parse("2026-12-02T06:30:00Z");

test("curated source records validate with unique IDs and explicit schedule type",()=>{
  const p=c.parseCalendar(raw);
  assert.equal(p.rejected,0);assert.equal(p.events.length,raw.length);
  assert.ok(raw.length>=8);assert.equal(new Set(raw.map(e=>e.id)).size,raw.length);
  assert.equal(e.scheduleKind,"regular_schedule");assert.equal(fed.scheduleKind,"announced");
  assert.equal(raw.find(e=>e.id==="india-cpi-2026-11").startDate,"2026-12-14");
});
test("reject invalid dates, duplicates and unsafe source URLs",()=>{
  for(const bad of [{...e,startDate:"2026-02-30"},{...e,endDate:"2026-12-01"},{...e,reviewAfter:"2026-12-01"},
    {...e,sourceUrl:"https://www.eia.gov.evil.example/x"},{...e,sourceUrl:"http://www.eia.gov/"},{...e,sourceUrl:"https://user@www.eia.gov/"},
    {...e,sourceUrl:"https://www.eia.gov:8443/"},{...e,topics:[]},{...e,sourceZone:"UTC"}])assert.equal(c.validEvent(bad),false);
  assert.equal(c.parseCalendar([e,e]).rejected,1);
  assert.equal(c.parseCalendar(null).rejected,1);
});
test("timed US event validates the correct offset and converts to IST",()=>{
  assert.equal(c.validEvent(e),true);
  assert.equal(c.validEvent({...e,at:"2026-12-02T10:30:00-04:00"}),false);
  assert.equal(c.validEvent({...e,at:"2026-12-02T10:30:00"}),false);
  assert.equal(c.validEvent({...e,at:"2026-12-02T10:30:00-05:00",endDate:"2026-12-03"}),false);
  assert.match(c.formatIST(e.at),/9:00\s*pm/i);
  assert.equal(c.eventState(e,now).remainingMs,9*3600000);
  assert.equal(c.eventState(e,Date.parse(e.at)).passed,true);
});
test("date-only meetings respect source-local days and do not fabricate a timed countdown",()=>{
  const before=c.eventState(fed,Date.parse("2026-12-08T01:00:00Z"));
  assert.equal(before.active,false);assert.equal(before.days,1);assert.equal(before.remainingMs,null);
  assert.equal(c.eventState(fed,Date.parse("2026-12-08T06:00:00Z")).active,true);
  assert.equal(c.eventState(fed,Date.parse("2026-12-10T04:59:59Z")).passed,false);
  assert.equal(c.eventState(fed,Date.parse("2026-12-10T05:00:00Z")).passed,true);
  assert.equal(c.eventState(rbi,now).active,true);
});
test("review deadline and future checked date pause timed countdown",()=>{
  const future=raw.find(x=>x.id==="eia-oil-2026-12-16");
  const boundary=Date.parse("2026-12-08T18:30:00Z");
  assert.equal(c.eventState(future,boundary-1).reviewDue,false);
  assert.equal(c.eventState(future,boundary).reviewDue,true);
  assert.equal(c.eventState(future,boundary).remainingMs,null);
  assert.equal(c.eventState(e,Date.parse("2026-12-01T10:00:00Z")).reviewDue,true);
});
test("filters hide passed schedules by default and retain matching themes and region",()=>{
  const events=c.parseCalendar(raw).events;
  const after=Date.parse("2026-12-03T06:00:00Z");
  assert.ok(!c.filterCalendar(events,after,"oil","US",false).some(x=>x.id===e.id));
  assert.ok(c.filterCalendar(events,after,"oil","US",true).some(x=>x.id===e.id));
  const india=c.filterCalendar(events,now,"india","India",false);
  assert.ok(india.length>0&&india.every(x=>x.region==="India"&&x.topics.includes("india")));
  assert.ok(india.every((x,i)=>i===0||india[i-1].startDate<=x.startDate));
});
test("countdown rounds up to minute without displaying a false zero",()=>{
  assert.equal(c.countdown(1),"1m");assert.equal(c.countdown(3660000),"1h 1m");
  assert.equal(c.countdown(86400000),"1d");
});
