const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

function load(file) {
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname,"../src",file),"utf8"),
    { compilerOptions: { target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS, jsx:ts.JsxEmit.ReactJSX } }).outputText;
  const mod = { exports:{} };
  new Function("require","module","exports",code)(require,mod,mod.exports);
  return mod.exports;
}

const { AnswerText } = load("components/AnswerText.tsx");
const { NAV_GROUPS,currentRoute,isActiveRoute } = load("lib/navigation.ts");
const render = text => renderToStaticMarkup(React.createElement(AnswerText,{text}));

test("analyst answer renders emphasis, paragraphs and inline code",()=>{
  const html = render("**Takeaway:** Compare oil and INR.\n\nUse \x60WTI\x60.");
  assert.match(html, /<strong>Takeaway:<\/strong>/);
  assert.match(html, /<code>WTI<\/code>/);
  assert.equal((html.match(/<p>/g)||[]).length,2);
});

test("analyst answer supports headings and simple lists",()=>{
  const html=render("## Factors\n- Supply\n- Demand\n\n2. Imports\n3. Currency");
  assert.match(html,/<strong>Factors<\/strong>/);
  assert.match(html,/<ul><li>Supply<\/li><li>Demand<\/li><\/ul>/);
  assert.match(html,/<ol start="2"><li>Imports<\/li><li>Currency<\/li><\/ol>/);
});

test("untrusted AI output cannot generate HTML, links or executable markup",()=>{
  const html=render('**<img src=x onerror=alert(1)>**\n<script>alert(1)</script>\n[click](javascript:alert(1))');
  assert.match(html,/&lt;img/);
  assert.match(html,/&lt;script&gt;/);
  assert.doesNotMatch(html,/<(?:script|img|a)\b/);
  assert.match(html,/\[click\]/);
});

test("navigation includes every existing page exactly once",()=>{
  const routes=NAV_GROUPS.flatMap(g=>g.items);
  assert.equal(routes.length,14);
  assert.equal(new Set(routes.map(r=>r.href)).size,14);
  for (const r of routes) assert.equal(currentRoute(r.href)?.href,r.href);
  assert.equal(currentRoute("/not-found"),undefined);
  assert.equal(isActiveRoute("/india","/indiana"),false);
  assert.equal(isActiveRoute("/","/india"),false);
  assert.equal(isActiveRoute("/india","/india/details"),true);
});
