"use client";
import {useEffect,useMemo,useState} from "react";
import {Topbar} from "@/components/Topbar";
import raw from "@/data/economic-calendar.json";
import {parseCalendar,filterCalendar,eventState,formatIST,countdown,TOPICS,type Topic,type CalendarEvent} from "@/lib/economicCalendar";

const snapshot=parseCalendar(raw);
const checkedDates=[...new Set(snapshot.events.map(e=>e.checkedOn))].sort();
const reviewDates=snapshot.events.map(e=>e.reviewAfter).sort();
const labels:Record<Topic,string>={oil:"Crude oil",gas:"Natural gas",metals:"Metals",india:"India macro"};
function timing(e:CalendarEvent,now:number){
  const s=eventState(e,now);
  if(s.passed)return "Scheduled date/time passed — publication not verified";
  if(s.reviewDue)return "Schedule review due — recheck official source";
  if(s.active)return "Scheduled date / meeting window";
  if(s.remainingMs!==null)return (e.scheduleKind==="regular_schedule"?"Expected in ":"Scheduled in ")+countdown(s.remainingMs);
  return s.days===0?"Scheduled today":s.days+" calendar day(s) to scheduled date";
}
export default function CalendarPage(){
  const [now,setNow]=useState<number|null>(null);
  const [topic,setTopic]=useState<"all"|Topic>("all");
  const [region,setRegion]=useState<"all"|"US"|"India">("all");
  const [showPast,setShowPast]=useState(false);
  useEffect(()=>{setNow(Date.now());const id=setInterval(()=>setNow(Date.now()),15000);return()=>clearInterval(id);},[]);
  const events=useMemo(()=>now===null?[]:filterCalendar(snapshot.events,now,topic,region,showPast),[now,topic,region,showPast]);
  const reviewDue=now!==null&&snapshot.events.some(e=>!eventState(e,now).passed&&eventState(e,now).reviewDue);
  const next=now===null?undefined:events.filter(e=>eventState(e,now).remainingMs!==null)
    .sort((a,b)=>Date.parse(a.at!)-Date.parse(b.at!))[0];
  return <>
    <Topbar title="Economic Calendar" subtitle="Official schedules · curated snapshot" isConnected={false} lastUpdated={null} showMarketStatus={false} />
    <main className="app-content calendar-page">
      <h1>Economic calendar</h1>
      <p className="calendar-note">Commodity and macroeconomic release schedules. Manually curated, not a live publication feed. Dates may change; check the original source before relying on a schedule.</p>
      <div className="card calendar-summary">
        <div><span>Source review</span><strong>{checkedDates.length===1?checkedDates[0]:checkedDates.length?checkedDates[0]+" to "+checkedDates[checkedDates.length-1]:"—"}</strong><small>Earliest review due {reviewDates[0]??"—"} (IST)</small></div>
        <div><span>Matching events</span><strong>{now===null?"—":events.length}</strong><small>{showPast?"Including past schedules":"Upcoming / current windows"}</small></div>
        <div><span>Next timed event in selection</span><strong>{next?.title??"—"}</strong><small>{next&&now!==null?timing(next,now):"No reviewed timed event"}</small></div>
      </div>
      {reviewDue&&<p role="status" className="calendar-warning">Some upcoming schedules need review. Their countdowns are paused until the source dates are reviewed and the snapshot updated.</p>}
      {snapshot.rejected>0&&<p role="alert" className="calendar-warning">{snapshot.rejected} invalid calendar record(s) excluded.</p>}
      <section className="card calendar-section">
        <div className="calendar-controls">
          <label>Commodity / theme<select value={topic} onChange={e=>setTopic(e.target.value as "all"|Topic)}><option value="all">All themes</option>{TOPICS.map(t=><option value={t} key={t}>{labels[t]}</option>)}</select></label>
          <label>Region<select value={region} onChange={e=>setRegion(e.target.value as "all"|"US"|"India")}><option value="all">All regions</option><option value="US">United States</option><option value="India">India</option></select></label>
          <label className="calendar-check"><input type="checkbox" checked={showPast} onChange={e=>setShowPast(e.target.checked)}/> Include past scheduled events</label>
        </div>
        <p className="calendar-note">Timed releases are displayed in IST. Date-only events retain the agency's local dates, without an invented release time. Theme tags indicate possible relevance, not a price prediction.</p>
        {now===null?<p className="calendar-note">Loading calendar…</p>:events.length===0?<p className="calendar-note">No matching events in this snapshot. Change the filters or consult the source directory below.</p>:
          <div className="calendar-list">{events.map(e=>{
            const s=eventState(e,now);
            return <article className="calendar-event" key={e.id}>
              <div className="calendar-date"><strong>{e.startDate.slice(8)}</strong><span>{new Date(e.startDate+"T00:00:00Z").toLocaleDateString("en-IN",{timeZone:"UTC",month:"short",year:"numeric"})}</span></div>
              <div className="calendar-event-main"><div className="calendar-event-heading"><h2>{e.title}</h2><span className="calendar-kind">{e.scheduleKind==="announced"?"Agency-announced dates":"Regular schedule · expected"}</span></div>
                <p className="calendar-note">{e.agency} · {e.region} · {e.at?formatIST(e.at):e.startDate+(e.endDate!==e.startDate?" → "+e.endDate:"")+" · "+(e.region==="US"?"US Eastern":"IST")+" dates; time not verified"}</p>
                <strong className={s.reviewDue||s.passed?"calendar-muted":"calendar-time"}>{timing(e,now)}</strong>
                <p className="calendar-note">{e.description}</p><div className="calendar-tags">{e.topics.map(t=><span key={t}>{labels[t]}</span>)}</div>
                <p className="calendar-note">Source checked {e.checkedOn} · review by {e.reviewAfter} · <a href={e.sourceUrl} target="_blank" rel="noopener noreferrer">Official schedule / announcement</a></p>
              </div>
            </article>;
          })}</div>}
      </section>
      <section className="card calendar-section"><h2>Official source directory</h2><p className="calendar-note">Use these links for revisions, new schedules and actual published results. This calendar covers selected events only and does not generate indefinite weekly dates or holiday assumptions.</p>
        <div className="calendar-directory">{Array.from(new Map(snapshot.events.map(e=>[e.sourceUrl,e.agency+" — "+e.title.split(" — ")[0]])).entries()).map(([url,label])=><a key={url} href={url} target="_blank" rel="noopener noreferrer">{label}</a>)}</div>
      </section>
    </main>
  </>;
}
