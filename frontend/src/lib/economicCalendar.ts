export const TOPICS = ["oil","gas","metals","india"] as const;
export type Topic = typeof TOPICS[number];
export type CalendarEvent = {
  id:string; title:string; agency:string; region:"US"|"India"; topics:Topic[];
  startDate:string; endDate:string; sourceUrl:string;
  scheduleKind:"announced"|"regular_schedule";
  description:string; checkedOn:string; reviewAfter:string;
  sourceZone:"America/New_York"|"Asia/Kolkata"; at?:string;
};
const HOSTS=["www.eia.gov","ir.eia.gov","www.federalreserve.gov","www.rbi.org.in","www.pib.gov.in","www.mospi.gov.in"];
const DAY=86400000;
export function validDate(v:unknown): v is string {
  if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;
  const t=Date.parse(v+"T00:00:00Z");
  return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===v;
}
export function dateInZone(now:number,zone:string) {
  const parts=new Intl.DateTimeFormat("en-CA",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);
  return ["year","month","day"].map(k=>parts.find(p=>p.type===k)?.value).join("-");
}
export function safeSource(value:unknown) {
  try{
    if(typeof value!=="string")return false;
    const u=new URL(value);
    return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&HOSTS.includes(u.hostname);
  }catch{return false;}
}
export function validEvent(v:unknown):v is CalendarEvent {
  if(!v||typeof v!=="object")return false;
  const e=v as CalendarEvent;
  if(![e.id,e.title,e.agency,e.description].every(s=>typeof s==="string"&&s.trim().length>0)||
     !["US","India"].includes(e.region)||
     !["America/New_York","Asia/Kolkata"].includes(e.sourceZone)||
     e.sourceZone!==(e.region==="US"?"America/New_York":"Asia/Kolkata")||
     !Array.isArray(e.topics)||!e.topics.length||!e.topics.every(t=>TOPICS.includes(t))||
     !["announced","regular_schedule"].includes(e.scheduleKind)||!safeSource(e.sourceUrl)||
     ![e.startDate,e.endDate,e.checkedOn,e.reviewAfter].every(validDate)||
     e.startDate>e.endDate||e.checkedOn>e.reviewAfter)return false;
  if(e.at!==undefined){
    if(typeof e.at!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:Z|[+-]\d{2}:\d{2})$/.test(e.at)||
       !validDate(e.at.slice(0,10))||!Number.isFinite(Date.parse(e.at))||
       e.startDate!==e.endDate)return false;
    // Check source-local date and wall-clock time against offset, including DST.
    const t=Date.parse(e.at);
    const clock=new Intl.DateTimeFormat("en-GB",{timeZone:e.sourceZone,hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}).format(t);
    if(dateInZone(t,e.sourceZone)!==e.startDate||clock!==e.at.slice(11,19))return false;
  }
  return true;
}
export function parseCalendar(raw:unknown) {
  if(!Array.isArray(raw))return {events:[] as CalendarEvent[],rejected:1};
  const seen=new Set<string>(),events:CalendarEvent[]=[];
  let rejected=0;
  for(const e of raw){
    if(!validEvent(e)||seen.has(e.id)){rejected++;continue;}
    seen.add(e.id);events.push(e);
  }
  return {events,rejected};
}
export function eventState(e:CalendarEvent,now:number) {
  const sourceToday=dateInZone(now,e.sourceZone),indiaToday=dateInZone(now,"Asia/Kolkata");
  const reviewDue=indiaToday>=e.reviewAfter||indiaToday<e.checkedOn;
  const passed=e.at!==undefined?now>=Date.parse(e.at):sourceToday>e.endDate;
  const active=!passed&&e.at===undefined&&sourceToday>=e.startDate;
  const days=Math.max(0,Math.round((Date.parse(e.startDate+"T00:00:00Z")-Date.parse(sourceToday+"T00:00:00Z"))/DAY));
  return {reviewDue,passed,active,days,remainingMs:!reviewDue&&!passed&&e.at?Date.parse(e.at)-now:null};
}
export function filterCalendar(events:CalendarEvent[],now:number,topic:"all"|Topic,region:"all"|"US"|"India",showPast:boolean) {
  return events.filter(e=>(topic==="all"||e.topics.includes(topic))&&(region==="all"||region===e.region)&&
    (showPast||!eventState(e,now).passed)).sort((a,b)=>a.startDate.localeCompare(b.startDate)||
      (a.at??"").localeCompare(b.at??"")||a.id.localeCompare(b.id));
}
export function formatIST(at:string) {
  return new Intl.DateTimeFormat("en-IN",{timeZone:"Asia/Kolkata",day:"numeric",month:"short",year:"numeric",hour:"numeric",minute:"2-digit",hour12:true}).format(Date.parse(at))+" IST";
}
export function countdown(ms:number) {
  const m=Math.max(1,Math.ceil(ms/60000));
  const days=Math.floor(m/1440),hours=Math.floor(m%1440/60),minutes=m%60;
  return [days?days+"d":"",hours?hours+"h":"",minutes?minutes+"m":""].filter(Boolean).join(" ");
}
