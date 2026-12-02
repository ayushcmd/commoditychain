"use client";
import {COMMODITIES_CONFIG} from "@/lib/constants";
import {toggleFavorite,type DashboardPrefs} from "@/lib/dashboardPreferences";
type Props={prefs:DashboardPrefs;loaded:boolean;storageError:boolean;update:(fn:(p:DashboardPrefs)=>DashboardPrefs)=>void;reset:()=>void};
export function DashboardPreferences({prefs,loaded,storageError,update,reset}:Props){
  const patch=(next:Partial<DashboardPrefs>)=>update(p=>({...p,...next}));
  return <section className="card dash-prefs" aria-label="Dashboard personalization">
    <div className="heat-heading"><div><h2>Personalize dashboard</h2><p>{prefs.favorites.length} favourite commodities · saved in this browser</p></div>
      <button className="portfolio-link" type="button" disabled={!loaded} onClick={reset}>Reset preferences</button></div>
    {storageError&&<p role="alert" className="heat-note">Browser storage unavailable or save failed. Changes may only last for this session.</p>}
    <details>
      <summary>Favourites and display settings</summary>
      <fieldset disabled={!loaded} className="dash-pref-fields">
        <legend>Favourite commodities</legend>
        <div className="dash-favorites">{COMMODITIES_CONFIG.map(c=><button key={c.id} type="button" aria-pressed={prefs.favorites.includes(c.id)} onClick={()=>update(p=>toggleFavorite(p,c.id))}><span aria-hidden="true">{prefs.favorites.includes(c.id)?"★":"☆"}</span> {c.name}</button>)}</div>
        <div className="dash-display-options">
          <label><input type="checkbox" checked={prefs.favoritesOnly} onChange={e=>patch({favoritesOnly:e.target.checked})}/> Favourite price cards only</label>
          <label>Price card layout <select value={prefs.density} onChange={e=>patch({density:e.target.value==="compact"?"compact":"detailed"})}><option value="detailed">Detailed</option><option value="compact">Compact</option></select></label>
          <label><input type="checkbox" checked={prefs.heatmap} onChange={e=>patch({heatmap:e.target.checked})}/> Market heatmap</label>
          <label><input type="checkbox" checked={prefs.intelligence} onChange={e=>patch({intelligence:e.target.checked})}/> Market intelligence</label>
          <label><input type="checkbox" checked={prefs.references} onChange={e=>patch({references:e.target.checked})}/> EIA reference panel</label>
        </div>
      </fieldset>
      <p className="heat-note">Favourites and market category affect price cards only. Analytical sections keep their own scope and coverage. Hiding a section does not alter the feed, alerts, positions, reports or EIA configuration.</p>
    </details>
  </section>;
}
