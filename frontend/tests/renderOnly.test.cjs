const {test}=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),ts=require("typescript");
const root=path.join(__dirname,"../..");
const read=p=>fs.readFileSync(path.join(root,p),"utf8");
function config(env){
  const code=ts.transpileModule(read("frontend/src/lib/constants.ts"),{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText;
  const mod={exports:{}};
  new Function("require","module","exports","process",code)(require,mod,mod.exports,{env});
  return mod.exports;
}
test("production and deploy previews always use the existing Render HTTPS and WSS origins",()=>{
  for(const extra of [{},{VERCEL_ENV:"preview"},{CONTEXT:"deploy-preview"},
    {NEXT_PUBLIC_API_URL:"https://retired.example",NEXT_PUBLIC_WS_URL:"wss://other.example"},
    {NEXT_PUBLIC_API_URL:"http://localhost:8000",NEXT_PUBLIC_WS_URL:"ws://localhost:8000"}]){
    const c=config({NODE_ENV:"production",...extra});
    assert.equal(c.RENDER_API_ORIGIN,"https://commoditychain-1xwi.onrender.com");
    assert.equal(c.API_BASE_URL,c.RENDER_API_ORIGIN);
    assert.equal(c.WS_BASE_URL,"wss://commoditychain-1xwi.onrender.com");
  }
});
test("local development retains documented localhost and derives socket origin",()=>{
  const c=config({NODE_ENV:"development",NEXT_PUBLIC_API_URL:"https://retired.example"});
  assert.equal(c.API_BASE_URL,"http://localhost:8000");
  assert.equal(c.WS_BASE_URL,"ws://localhost:8000");
  assert.doesNotMatch(read("frontend/src/lib/constants.ts"),/process\.env\.NEXT_PUBLIC_(?:API|WS)_URL/);
});
test("obsolete deployment workflow and generic hosting startup file are absent",()=>{
  assert.equal(fs.existsSync(path.join(root,".github/workflows/main_commoditychain-api.yml")),false);
  assert.equal(fs.existsSync(path.join(root,"backend/Procfile")),false);
  const dir=path.join(root,".github/workflows");
  for(const name of fs.readdirSync(dir).filter(n=>/\.ya?ml$/.test(n))){
    assert.doesNotMatch(fs.readFileSync(path.join(dir,name),"utf8"),/azure\/(?:login|webapps-deploy)|AZUREAPPSERVICE_|heroku\/|railway\s+up|flyctl\s+deploy/i);
  }
});
test("Render configuration preserves one free service, health checks and manual deployment",()=>{
  const r=read("render.yaml");
  assert.equal((r.match(/^\s*- type: web$/gm)||[]).length,1);
  assert.match(r,/^\s+plan: free$/m);
  assert.match(r,/rootDir: backend/);
  assert.match(r,/--port \$PORT --workers 1/);
  assert.match(r,/healthCheckPath: \/api\/health/);
  assert.match(r,/autoDeployTrigger: 'off'/);
  assert.match(r,/value: https:\/\/commoditychain\.vercel\.app/);
});
test("functional CI and manual verification workflows remain available",()=>{
  for(const f of ["price-provenance.yml","render-production-smoke.yml","india-data-review.yml","launch-dependency-audit.yml"])
    assert.ok(fs.existsSync(path.join(root,".github/workflows",f)),f);
  const smoke=read("backend/scripts/production_smoke.py");
  assert.match(smoke,/BASE = "https:\/\/commoditychain-1xwi\.onrender\.com"/);
  assert.match(smoke,/WS = "wss:\/\/commoditychain-1xwi\.onrender\.com\/ws\/prices"/);
});
