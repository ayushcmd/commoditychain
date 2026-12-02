import { positionConfig, type PositionValue } from "./portfolio";

export const SHOCK_MIN = -100;
export const SHOCK_MAX = 100;
export const PRESETS = [
  {id:"base",label:"Reset / no shock",energy:0,metals:0},
  {id:"decline",label:"Broad decline",energy:-20,metals:-20},
  {id:"rally",label:"Broad rally",energy:20,metals:20},
  {id:"energy",label:"Energy shock",energy:30,metals:0},
  {id:"mixed",label:"Energy down / metals up",energy:-25,metals:10},
] as const;
export type Preset = typeof PRESETS[number]["id"];
export type Shocks = Record<string,number>;
export function validShock(v:unknown):v is number {
  return typeof v==="number"&&Number.isFinite(v)&&v>=SHOCK_MIN&&v<=SHOCK_MAX;
}
export function presetShocks(preset:Preset,positions:PositionValue[]):Shocks {
  const p=PRESETS.find(p=>p.id===preset);
  const shocks:Shocks={};
  if(!p)return shocks;
  for(const row of positions){
    const cfg=positionConfig(row.item.commodityId);
    if(cfg)shocks[cfg.id]=p[cfg.category];
  }
  return shocks;
}
const positive=(n:unknown):n is number=>typeof n==="number"&&Number.isFinite(n)&&n>0;
export function stressPortfolio(positions:PositionValue[],shocks:Shocks,includeLastKnown=false){
  const rows=positions.map(p=>{
    const id=p.item.commodityId,cfg=positionConfig(id);
    const supplied=Object.prototype.hasOwnProperty.call(shocks,id)?shocks[id]:0;
    const shock=validShock(supplied)?supplied:null;
    const base={id,name:p.name,unit:p.unit,sector:cfg?.category??null,status:p.status,observedAt:p.observedAt,shock};
    const reason=shock===null?"Invalid shock":!cfg?"Unknown commodity":
      p.status==="unit_review"?"Confirm saved unit / currency":
      p.status==="last_known"&&!includeLastKnown?"Last-known mark excluded":
      !["provider","last_known"].includes(p.status)||!positive(p.value)||!positive(p.cost)||!positive(p.mark)?"Valid positive mark unavailable":null;
    if(reason!==null)return {...base,reason,baseline:null,scenario:null,delta:null,scenarioMark:null,cost:null,scenarioPnl:null};
    // Use the same eligible positions on both sides of the scenario.
    const factor=1+shock!/100;
    const baseline=p.value!,scenario=baseline*factor,delta=baseline*shock!/100;
    return {...base,reason:null,baseline,scenario,delta,scenarioMark:p.mark!*factor,cost:p.cost!,scenarioPnl:scenario-p.cost!};
  });
  const included=rows.filter(r=>r.reason===null);
  const sum=(key:"baseline"|"scenario"|"delta"|"cost"|"scenarioPnl")=>included.reduce((a,r)=>a+r[key]!,0);
  const baseline=sum("baseline"),scenario=sum("scenario"),delta=sum("delta"),cost=sum("cost");
  const sectors=(["energy","metals"] as const).map(sector=>{
    const rs=included.filter(r=>r.sector===sector);
    const b=rs.reduce((a,r)=>a+r.baseline!,0),s=rs.reduce((a,r)=>a+r.scenario!,0),d=rs.reduce((a,r)=>a+r.delta!,0);
    return {sector,count:rs.length,total:rows.filter(r=>r.sector===sector).length,
      baseline:rs.length?b:null,scenario:rs.length?s:null,delta:rs.length?d:null,
      share:rs.length&&baseline>0?b/baseline*100:null};
  });
  const impact=[...included].sort((a,b)=>Math.abs(b.delta!)-Math.abs(a.delta!)||a.id.localeCompare(b.id));
  return {rows,totalCount:rows.length,includedCount:included.length,
    staleCount:included.filter(r=>r.status==="last_known").length,
    excludedCount:rows.length-included.length,
    baseline:included.length?baseline:null,scenario:included.length?scenario:null,
    delta:included.length?delta:null,changePct:included.length?delta/baseline*100:null,
    cost:included.length?cost:null,scenarioPnl:included.length?sum("scenarioPnl"):null,
    sectors,impact};
}
