import {createResourceLoader} from "./resourceLoader";

const URL="https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json";
export const loadMapResources=createResourceLoader(async()=>{
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),15000);
  try{
    const [d3geo,topo,response]=await Promise.all([
      import("d3-geo"),import("topojson-client"),
      fetch(URL,{signal:controller.signal}),
    ]);
    if(!response.ok)throw Error("Map data unavailable");
    const world=await response.json();
    if(!world||world.type!=="Topology"||!Array.isArray(world.arcs)||
        !world.objects?.countries||world.objects.countries.type!=="GeometryCollection"||
        !Array.isArray(world.objects.countries.geometries))throw Error("Invalid map data");
    // The world-atlas topology is validated above; topojson-client owns decoding.
    const countries=(topo.feature as any)(world,world.objects.countries) as any;
    if(!Array.isArray(countries?.features)||!countries.features.length)throw Error("Invalid country features");
    return {d3geo,countries};
  }finally{clearTimeout(timeout);controller.abort();}
});
