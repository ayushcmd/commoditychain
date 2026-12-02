"use client";
import {useEffect,useRef,useState,type ReactNode} from "react";

export function DeferredSection({title,children}:{title:string;children:ReactNode}){
  const anchor=useRef<HTMLDivElement>(null);
  const [ready,setReady]=useState(false);
  useEffect(()=>{
    if(ready)return;
    const node=anchor.current;
    if(!node||typeof IntersectionObserver==="undefined"){setReady(true);return;}
    const observer=new IntersectionObserver(entries=>{
      if(entries.some(e=>e.isIntersecting)){setReady(true);observer.disconnect();}
    },{rootMargin:"300px 0px"});
    observer.observe(node);
    return()=>observer.disconnect();
  },[ready]);
  return <div ref={anchor} className="deferred-panel">
    {ready?children:<section className="card deferred-placeholder" aria-label={title}>
      <div><h2>{title}</h2><p className="heat-note">Loads as you approach this section.</p></div>
      <button className="portfolio-link" type="button" onClick={()=>setReady(true)}>Load now</button>
    </section>}
  </div>;
}
