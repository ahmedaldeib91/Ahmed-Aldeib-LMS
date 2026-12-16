/* مولّد ملف PDF للشهادة داخل المتصفح (بدون مكتبات إضافية): يرسم الشهادة نفسها (CERTV.html) إلى صورة عبر SVG foreignObject
   بعد تضمين الخطوط والصور داخلها، ثم يضعها في صفحة A4 أفقية بـ pdf-lib. المخرج: Uint8Array. */
(function () {
  "use strict";
  const W = 1123, H = 794;
  const b64 = (buf) => { let s = ""; const a = new Uint8Array(buf); for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); };
  const dataUri = async (url) => { const r = await fetch(url, { mode: "cors", credentials: "omit" }); if (!r.ok) throw new Error("asset " + r.status); const blob = await r.blob(); return "data:" + (blob.type || "application/octet-stream") + ";base64," + b64(await blob.arrayBuffer()); };
  const libPdf = () => (window.PDFLib ? Promise.resolve(window.PDFLib) : new Promise((ok, no) => { const s = document.createElement("script"); s.src = "js/vendor/pdf-lib.min.js?v=1"; s.onload = () => ok(window.PDFLib); s.onerror = () => no(new Error("pdf-lib")); document.head.appendChild(s); }));

  /* @font-face بخطوط Google المستخدمة، مضمّنة كـ data URI (اللاتينية والعربية فقط) */
  async function fontCss(families) {
    const out = [];
    for (const fam of families) {
      const f = (window.CERTV.FONTS || []).find((x) => x[0] === fam); if (!f) continue;
      try {
        const css = await (await fetch("https://fonts.googleapis.com/css2?family=" + fam.replace(/ /g, "+") + ":wght@" + f[1] + "&display=swap", { mode: "cors" })).text();
        for (const m of css.matchAll(/\/\*\s*([\w-]+)\s*\*\/\s*(@font-face\s*\{[^}]*\})/g)) {
          if (!/^(latin|arabic)$/.test(m[1])) continue;
          const u = /url\((https:[^)]+)\)/.exec(m[2]); if (!u) continue;
          out.push(m[2].replace(u[0], "url(" + (await dataUri(u[1])) + ")"));
        }
      } catch (e) { /* يبقى الخط البديل */ }
    }
    return out.join("\n");
  }
  /* قواعد CSS الخاصة بالشهادة من أوراق الأنماط المحمّلة */
  function certCss() {
    const keep = /\.cert2|\.c2-|\.cert-revoked|\.cert-stamp/, out = [];
    for (const sh of document.styleSheets) {
      let rules; try { rules = sh.cssRules; } catch (e) { continue; }
      for (const r of rules) { if (r.type === 1 && keep.test(r.selectorText || "")) out.push(r.cssText); }
    }
    return out.join("\n");
  }

  async function render(rec, st, prog) {
    const CV = window.CERTV, host = document.createElement("div");
    host.style.cssText = "position:fixed;left:-99999px;top:0;width:" + W + "px;height:" + H + "px;overflow:hidden";
    host.innerHTML = CV.html(rec, st, prog); document.body.appendChild(host);
    try {
      const el = host.firstElementChild; el.style.cssText += ";width:" + W + "px;height:" + H + "px;max-width:none;aspect-ratio:auto;margin:0";
      const merged = CV.merge(st), fonts = Object.assign({}, CV.FDEF); Object.keys(merged.fonts || {}).forEach((k) => { if (merged.fonts[k]) fonts[k] = merged.fonts[k]; });
      for (const img of el.querySelectorAll("img")) { const s = img.getAttribute("src"); if (s && !/^data:/.test(s)) img.setAttribute("src", await dataUri(new URL(s, location.href).href)); img.removeAttribute("crossorigin"); }
      const css = (await fontCss([...new Set(Object.values(fonts))])) + "\n" + certCss();
      el.removeAttribute("class"); el.setAttribute("class", "cert2" + (rec.status === "revoked" ? " cert-revoked" : ""));
      const xml = new XMLSerializer().serializeToString(el);
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '"><foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml"><style>' + css.replace(/<\/style/gi, "<\\/style") + "</style>" + xml + "</div></foreignObject></svg>";
      const img = new Image(); img.decoding = "sync";
      await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error("render")); img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg); });
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      const SC = 2, cv = document.createElement("canvas"); cv.width = W * SC; cv.height = H * SC;
      const cx = cv.getContext("2d"); cx.fillStyle = "#fff"; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(img, 0, 0, cv.width, cv.height);
      return cv;
    } finally { host.remove(); }
  }
  async function pdfBytes(rec, st, prog) {
    const cv = await render(rec, st, prog), jpg = await new Promise((ok) => cv.toBlob(ok, "image/jpeg", 0.92));
    if (!jpg) throw new Error("canvas");
    const P = await libPdf(), doc = await P.PDFDocument.create(), page = doc.addPage([841.89, 595.28]), im = await doc.embedJpg(await jpg.arrayBuffer());
    page.drawImage(im, { x: 0, y: 0, width: 841.89, height: 595.28 });
    doc.setTitle("Certificate " + (rec.serial || "")); doc.setAuthor("Ahmed Aldeib"); doc.setSubject(String(rec.holder_name || ""));
    return doc.save();
  }
  window.CERTPDF = { render, pdfBytes };
})();
