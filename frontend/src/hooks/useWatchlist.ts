"use client";

import { useSyncExternalStore, useState } from "react";
import type { WatchlistItem } from "@/types";
import { PORTFOLIO_KEY, parsePositions, makePosition } from "@/lib/portfolio";

const EVENT = "cc-watchlist-change";
type Snapshot = ReturnType<typeof parsePositions> & { storageError: boolean; loaded: boolean };
const SERVER: Snapshot = {items:[], rejected:0, storageError:false, loaded:false};
const BLOCKED: Snapshot = {items:[], rejected:0, storageError:true, loaded:true};
let cachedRaw: string | null | undefined;
let cached: Snapshot = SERVER;

function snapshot(): Snapshot {
  try {
    const raw = localStorage.getItem(PORTFOLIO_KEY);
    if (cachedRaw !== raw || cached === SERVER) {
      cachedRaw = raw;
      cached = {...parsePositions(raw), storageError:false, loaded:true};
    }
    return cached;
  } catch { return BLOCKED; }
}
function subscribe(listener: () => void) {
  const storage = (e: StorageEvent) => { if (e.key === PORTFOLIO_KEY || e.key === null) listener(); };
  window.addEventListener("storage",storage);
  window.addEventListener(EVENT,listener);
  return () => { window.removeEventListener("storage",storage); window.removeEventListener(EVENT,listener); };
}
export function useWatchlist() {
  const state = useSyncExternalStore(subscribe,snapshot,()=>SERVER);
  const [writeError,setWriteError] = useState(false);
  function mutate(transform: (items:WatchlistItem[])=>WatchlistItem[]) {
    try {
      // Read the newest saved data, not a potentially stale component copy.
      const raw = localStorage.getItem(PORTFOLIO_KEY);
      const next = transform(parsePositions(raw).items);
      localStorage.setItem(PORTFOLIO_KEY,JSON.stringify(next));
      setWriteError(false);
      window.dispatchEvent(new Event(EVENT));
      return true;
    } catch { setWriteError(true); return false; }
  }
  function add(commodityId:string,buyPrice:number,quantity:number) {
    const entry = makePosition(commodityId,buyPrice,quantity);
    if (!entry) return false;
    return mutate(items=>[...items.filter(i=>i.commodityId!==commodityId),
      {...entry,addedAt:items.find(i=>i.commodityId===commodityId)?.addedAt ?? entry.addedAt}]);
  }
  function remove(commodityId:string) {
    return mutate(items=>items.filter(i=>i.commodityId!==commodityId));
  }
  return {...state,storageError:state.storageError||writeError,add,remove,
    has:(id:string)=>state.items.some(i=>i.commodityId===id),
    get:(id:string)=>state.items.find(i=>i.commodityId===id)};
}
