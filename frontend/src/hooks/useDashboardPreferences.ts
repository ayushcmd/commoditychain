"use client";
import {useEffect,useRef,useState} from "react";
import {DASHBOARD_KEY,defaultDashboardPrefs,normalizeDashboardPrefs,parseDashboardPrefs,type DashboardPrefs} from "@/lib/dashboardPreferences";

export function useDashboardPreferences(){
  const [prefs,setPrefs]=useState(defaultDashboardPrefs);
  const current=useRef(prefs);
  const unsaved=useRef(false);
  const [loaded,setLoaded]=useState(false);
  const [storageError,setStorageError]=useState(false);
  useEffect(()=>{
    function read(){
      try{
        if(unsaved.current)return;
        const next=parseDashboardPrefs(localStorage.getItem(DASHBOARD_KEY));
        current.current=next;setPrefs(next);setStorageError(false);
      }catch{setStorageError(true);}
    }
    read();setLoaded(true);
    const listener=(e:StorageEvent)=>{if(e.key===DASHBOARD_KEY||e.key===null)read();};
    window.addEventListener("storage",listener);
    return()=>window.removeEventListener("storage",listener);
  },[]);
  function update(transform:(p:DashboardPrefs)=>DashboardPrefs){
    if(!loaded)return;
    let base=current.current;
    try{if(!unsaved.current)base=parseDashboardPrefs(localStorage.getItem(DASHBOARD_KEY));}catch{/* keep session copy */}
    const next=normalizeDashboardPrefs(transform(base));
    current.current=next;setPrefs(next);
    try{localStorage.setItem(DASHBOARD_KEY,JSON.stringify(next));unsaved.current=false;setStorageError(false);}
    catch{unsaved.current=true;setStorageError(true);}
  }
  return {prefs,loaded,storageError,update,reset:()=>update(()=>defaultDashboardPrefs())};
}
