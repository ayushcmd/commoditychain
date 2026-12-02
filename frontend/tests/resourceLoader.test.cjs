const {test}=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),ts=require("typescript");
function load(file,resolve=require,fetcher=global.fetch){
  const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,"../src/lib",file),"utf8"),{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText;
  const mod={exports:{}};
  new Function("require","module","exports","fetch",code)(resolve,mod,mod.exports,fetcher);return mod.exports;
}
const {createResourceLoader}=load("resourceLoader.ts");
test("resource loader is lazy and shares one in-flight promise and fulfilled value",async()=>{
  let calls=0,finish;
  const get=createResourceLoader(()=>{calls++;return new Promise(resolve=>{finish=resolve;});});
  assert.equal(calls,0);
  const a=get(),b=get();assert.equal(a,b);
  await Promise.resolve();assert.equal(calls,1);
  const value={features:[]};finish(value);
  assert.equal(await a,value);assert.equal(await b,value);assert.equal(await get(),value);assert.equal(calls,1);
});
test("resource failure is not cached and concurrent retry is deduplicated",async()=>{
  let calls=0;
  const get=createResourceLoader(async()=>{if(++calls===1)throw Error("offline");return "ready";});
  const a=get(),b=get();assert.equal(a,b);
  await assert.rejects(a,/offline/);await assert.rejects(b,/offline/);
  const c=get(),d=get();assert.equal(c,d);assert.equal(await c,"ready");assert.equal(calls,2);
});
test("synchronous loader exception also clears pending attempt",async()=>{
  let calls=0;
  const get=createResourceLoader(()=>{if(++calls===1)throw Error("bad import");return Promise.resolve(0);});
  await assert.rejects(get(),/bad import/);assert.equal(await get(),0);assert.equal(await get(),0);assert.equal(calls,2);
});
test("independent resource loaders never share cached results",async()=>{
  const a=createResourceLoader(async()=>1),b=createResourceLoader(async()=>2);
  assert.deepEqual(await Promise.all([a(),b(),a(),b()]),[1,2,1,2]);
});
function mapFixture(fetcher,features=[{id:840}]){
  let decodes=0;
  const resolve=id=>{
    if(id==="./resourceLoader")return {createResourceLoader};
    if(id==="d3-geo")return {geoNaturalEarth1:()=>{}};
    if(id==="topojson-client")return {feature:()=>{decodes++;return {features};}};
    throw Error("unexpected import "+id);
  };
  return {get:load("mapResources.ts",resolve,fetcher).loadMapResources,decodes:()=>decodes};
}
const topology=()=>({type:"Topology",arcs:[],objects:{countries:{type:"GeometryCollection",geometries:[{}]}}});
test("map geometry is fetched and decoded once even across repeated consumers",async()=>{
  let requests=0;
  const f=mapFixture(async(url,options)=>{
    requests++;assert.match(url,/^https:\/\/cdn\.jsdelivr\.net\/npm\/world-atlas@2\/countries-110m\.json$/);
    assert.equal(options.signal.aborted,false);
    return {ok:true,json:async()=>topology()};
  });
  assert.equal(requests,0);
  const [a,b]=await Promise.all([f.get(),f.get()]);
  assert.equal(a,b);assert.equal(await f.get(),a);assert.equal(requests,1);assert.equal(f.decodes(),1);
});
test("map HTTP errors can be retried and only successful geometry is decoded",async()=>{
  let requests=0;
  const f=mapFixture(async()=>({ok:++requests>1,json:async()=>topology()}));
  await assert.rejects(f.get(),/Map data unavailable/);
  assert.equal(f.decodes(),0);assert.equal((await f.get()).countries.features.length,1);
  assert.equal(requests,2);assert.equal(f.decodes(),1);
});
test("malformed topology and empty decoded data fail rather than cache unusable geometry",async()=>{
  const f=mapFixture(async()=>({ok:true,json:async()=>({type:"FeatureCollection"})}));
  await assert.rejects(f.get(),/Invalid map data/);assert.equal(f.decodes(),0);
  const g=mapFixture(async()=>({ok:true,json:async()=>topology()}),[]);
  await assert.rejects(g.get(),/Invalid country features/);await assert.rejects(g.get(),/Invalid country features/);
  assert.equal(g.decodes(),2);
});
