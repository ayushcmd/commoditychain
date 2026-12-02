const CONFIG = {
  "wti-spot": {series:"RWTC",unit:"per barrel",name:"WTI Cushing spot",sourceUrl:"https://www.eia.gov/dnav/pet/hist/RWTCd.htm"},
  "brent-spot": {series:"RBRTE",unit:"per barrel",name:"Brent spot",sourceUrl:"https://www.eia.gov/dnav/pet/hist/RBRTED.htm"},
  "henry-hub-spot": {series:"RNGWHHD",unit:"per MMBtu",name:"Henry Hub natural gas spot",sourceUrl:"https://www.eia.gov/dnav/ng/hist/RNGWHHDD.htm"},
} as const;
type ID=keyof typeof CONFIG;
export type ReferenceRecord={id:ID;name:string;series:string;unit:string;sourceUrl:string;source:"eia";currency:"USD";instrument:"spot";frequency:"daily";status:"provider"|"stale"|"unavailable";price:number|null;observedOn:string|null;fetchedAt:string|null;reason:string|null};
const reasons=["not_configured","rate_limited","access_denied","provider_error","timeout","invalid_response","no_observations","no_recent_observations"];
function validDay(v:unknown):v is string{
  if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;
  const d=Date.parse(v+"T00:00:00Z");return Number.isFinite(d)&&new Date(d).toISOString().slice(0,10)===v;
}
export function parseReferenceFeed(raw:unknown,now=Date.now()):ReferenceRecord[]{
  if(!raw||typeof raw!=="object")throw Error("Invalid reference feed.");
  const feed=raw as {schemaVersion:unknown;records:unknown};
  if(feed.schemaVersion!==1||!Array.isArray(feed.records)||feed.records.length!==3)throw Error("Invalid reference feed.");
  const seen=new Set<string>();
  const records:ReferenceRecord[]=[];
  for(const x of feed.records){
    if(!x||typeof x!=="object"||typeof x.id!=="string"||!Object.prototype.hasOwnProperty.call(CONFIG,x.id)||seen.has(x.id))throw Error("Invalid reference identity.");
    const cfg=CONFIG[x.id as ID];
    if(x.series!==cfg.series||x.unit!==cfg.unit||x.name!==cfg.name||x.sourceUrl!==cfg.sourceUrl||
      x.source!=="eia"||x.currency!=="USD"||x.instrument!=="spot"||x.frequency!=="daily"||
      !["provider","stale","unavailable"].includes(x.status)||(x.reason!==null&&!reasons.includes(x.reason)))throw Error("Invalid reference metadata.");
    if(x.status==="unavailable"){
      if(x.price!==null||x.observedOn!==null||x.fetchedAt!==null||!x.reason)throw Error("Invalid unavailable reference.");
    }else{
      if(typeof x.price!=="number"||!Number.isFinite(x.price)||Math.abs(x.price)>1e9||!validDay(x.observedOn)||
        typeof x.fetchedAt!=="string"||!Number.isFinite(Date.parse(x.fetchedAt))||Date.parse(x.fetchedAt)>now+300000||
        x.observedOn>new Date(now+300000).toISOString().slice(0,10)||x.observedOn>x.fetchedAt.slice(0,10))throw Error("Invalid reference observation.");
    }
    seen.add(x.id);records.push(x as ReferenceRecord);
  }
  return records;
}
