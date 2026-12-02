import { COMMODITIES_CONFIG } from "./constants";
export const DASHBOARD_KEY="cc-dashboard-preferences-v1";
export type DashboardCategory="all"|"energy"|"metals";
export type DashboardPrefs={
  version:1; favorites:string[]; category:DashboardCategory; favoritesOnly:boolean;
  density:"detailed"|"compact"; heatmap:boolean; intelligence:boolean; references:boolean;
};
const known=new Set(COMMODITIES_CONFIG.map(c=>c.id));
export function defaultDashboardPrefs():DashboardPrefs {
  return {version:1,favorites:[],category:"all",favoritesOnly:false,density:"detailed",heatmap:true,intelligence:true,references:true};
}
export function normalizeDashboardPrefs(raw:unknown):DashboardPrefs{
  const defaults=defaultDashboardPrefs();
  if(!raw||typeof raw!=="object"||Array.isArray(raw))return defaults;
  const p=raw as Partial<DashboardPrefs>;
  if(p.version!==1)return defaults;
  const favorites=Array.isArray(p.favorites)?[...new Set(p.favorites.filter((id):id is string=>typeof id==="string"&&known.has(id)))]:[];
  return {version:1,favorites,category:p.category==="energy"||p.category==="metals"?p.category:"all",
    favoritesOnly:typeof p.favoritesOnly==="boolean"?p.favoritesOnly:defaults.favoritesOnly,
    density:p.density==="compact"?"compact":"detailed",
    heatmap:typeof p.heatmap==="boolean"?p.heatmap:defaults.heatmap,
    intelligence:typeof p.intelligence==="boolean"?p.intelligence:defaults.intelligence,
    references:typeof p.references==="boolean"?p.references:defaults.references};
}
export function parseDashboardPrefs(raw:string|null):DashboardPrefs{
  if(raw===null)return defaultDashboardPrefs();
  try{return normalizeDashboardPrefs(JSON.parse(raw));}catch{return defaultDashboardPrefs();}
}
export function toggleFavorite(p:DashboardPrefs,id:string):DashboardPrefs{
  if(!known.has(id))return p;
  return {...p,favorites:p.favorites.includes(id)?p.favorites.filter(x=>x!==id):[...p.favorites,id]};
}
/** Sort configured identities, independent of feed availability; never silently drop an unavailable favorite. */
export function dashboardCardIds(p:DashboardPrefs):string[]{
  const favorites=new Set(p.favorites);
  const ids=COMMODITIES_CONFIG.filter(c=>(p.category==="all"||c.category===p.category)&&(!p.favoritesOnly||favorites.has(c.id))).map(c=>c.id);
  return [...ids.filter(id=>favorites.has(id)),...ids.filter(id=>!favorites.has(id))];
}
