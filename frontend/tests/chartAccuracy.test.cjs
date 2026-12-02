const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, "../src/lib/utils.ts"), "utf8"),
  { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } }).outputText;
const mod = { exports: {} };
new Function("module", "exports", code)(mod, mod.exports);
const { getSparklinePath } = mod.exports;
const data = (...prices) => prices.map((price,i)=>({timestamp:String(i),price}));
test("flat sparkline uses a centered line",()=>assert.equal(getSparklinePath(data(10,10,10),100,40),"M0.0,20.0L50.0,20.0L100.0,20.0"));
test("direction and endpoints reflect observed prices",()=> {
  assert.equal(getSparklinePath(data(10,20),100,40),"M0.0,40.0L100.0,0.0");
  assert.equal(getSparklinePath(data(20,10),100,40),"M0.0,0.0L100.0,40.0");
});
test("missing or invalid points do not create a path",()=> {
  for(const values of [[],[10],[10,NaN],[Infinity,20]]) assert.equal(getSparklinePath(data(...values),100,40),"");
});
