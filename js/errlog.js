/* مُجمِّع أخطاء المتصفح: يسجّل أخطاء JavaScript وفشل تحميل الملفات والوعود المرفوضة وconsole.error
   في sessionStorage ليقرأها «فحص المنصة» في لوحة الإدارة (يُحمَّل أولًا قبل بقية الملفات). */
(function () {
  "use strict";
  var K = "pmlms.errlog";
  function get() { try { return JSON.parse(sessionStorage.getItem(K) || "[]"); } catch (e) { return []; } }
  function put(e) { try { var a = get(); a.push(e); sessionStorage.setItem(K, JSON.stringify(a.slice(-60))); } catch (x) {} }
  window.addEventListener("error", function (ev) {
    var t = ev.target;
    if (t && t !== window && (t.src || t.href)) { put({ t: Date.now(), k: "resource", m: "تعذّر تحميل: " + (t.src || t.href), h: location.hash }); return; }
    put({ t: Date.now(), k: "js", m: ev.message, f: String(ev.filename || "").split("/").slice(-2).join("/"), l: ev.lineno, c: ev.colno, h: location.hash });
  }, true);
  window.addEventListener("unhandledrejection", function (ev) { var r = ev.reason; put({ t: Date.now(), k: "promise", m: (r && r.message) || String(r), h: location.hash }); });
  var ce = console.error;
  console.error = function () { try { put({ t: Date.now(), k: "console", m: [].slice.call(arguments).map(function (a) { return (a && a.message) || String(a); }).join(" ").slice(0, 300), h: location.hash }); } catch (x) {} return ce.apply(console, arguments); };
  window.ERRLOG = { get: get, clear: function () { try { sessionStorage.removeItem(K); } catch (e) {} } };
})();
