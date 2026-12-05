// node supabase/tests/pdf_deliver_core.test.js  — engine parity + stamping behaviour (no network)
const fs = require("fs"), path = require("path"), assert = require("assert"), root = path.join(__dirname, "../..");
globalThis.window = globalThis;
const PDFLib = (() => { const m = { exports: {} }; new Function("module", "exports", "self", "window", fs.readFileSync(path.join(root, "js/vendor/pdf-lib.min.js"), "utf8") + "\n;module.exports=module.exports&&Object.keys(module.exports).length?module.exports:(typeof PDFLib!=='undefined'?PDFLib:window.PDFLib)")(m, m.exports, globalThis, globalThis); return globalThis.PDFLib || m.exports; })();
assert.strictEqual(fs.readFileSync(path.join(root, "js/pdf-wm-core.js"), "utf8"), fs.readFileSync(path.join(root, "supabase/functions/pdf-deliver/wm-core.js"), "utf8"), "wm-core.js copy differs: run node scripts/sync-wm-core.js");
require(path.join(root, "supabase/functions/pdf-deliver/wm-core.js"));
const core = globalThis.PDFWMCore;
(async () => {
  const d = await PDFLib.PDFDocument.create(); for (const [w, h] of [[595, 842], [595, 842], [842, 595]]) d.addPage([w, h]);
  const orig = await d.save(), origCopy = Buffer.from(orig);
  const out = await core.stamp(PDFLib, orig, null, "trainee@example.com");
  assert.ok(Buffer.from(orig).equals(origCopy), "original bytes must be untouched");
  const r = await PDFLib.PDFDocument.load(out); assert.strictEqual(r.getPageCount(), 3);
  const has = (doc, i) => !!doc.getPages()[i].node.Contents();   // blank test pages have no content stream until stamped
  const pages = r.getPages();
  assert.ok(!has(r, 0), "cover must be excluded");
  assert.ok(has(r, 1) && has(r, 2), "other pages stamped");
  const c2 = await core.stamp(PDFLib, orig, { mode: "custom", x_pct: 50, y_pct: 50, exclude_cover: false }, "a@b.co");
  assert.ok(has(await PDFLib.PDFDocument.load(c2), 0), "exclude_cover=false stamps the cover");
  console.log("OK pdf_deliver_core: parity, original untouched, cover excluded, per-file config respected");
})().catch((e) => { console.error(e); process.exit(1); });
