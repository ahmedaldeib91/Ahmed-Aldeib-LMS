/* السمة: فاتح / داكن / تلقائي (حسب نظام الجهاز). تُحفظ في localStorage وتُطبَّق قبل رسم الصفحة (انظر السكربت في head).
   الأنماط الداكنة في css/dark.css (مُولَّد من styles.css بواسطة tools/gen-dark.js). */
(function () {
  "use strict";
  const KEY = "pmlms.theme", mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  const pref = () => { let v = "light"; try { v = localStorage.getItem(KEY) || "light"; } catch (e) {} return ["light", "dark", "system"].includes(v) ? v : "light"; };
  const resolved = (p) => ((p || pref()) === "system" ? (mq && mq.matches ? "dark" : "light") : p || pref());
  const SUN = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  const MOON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
  const AUTO = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>';
  function apply(p) {
    const t = resolved(p), root = document.documentElement;
    root.classList.add("theme-anim"); root.dataset.theme = t; root.style.colorScheme = t === "dark" ? "dark" : "light";
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute("content", t === "dark" ? "#050B1A" : "#050B1A");
    clearTimeout(apply._t); apply._t = setTimeout(() => root.classList.remove("theme-anim"), 450);
    document.querySelectorAll("[data-theme-ic]").forEach((e) => (e.innerHTML = t === "dark" ? MOON : SUN));
    document.querySelectorAll("[data-theme-opt]").forEach((e) => { const on = e.dataset.themeOpt === (p || pref()); e.classList.toggle("on", on); e.setAttribute("aria-checked", on); });
  }
  function set(p) { try { localStorage.setItem(KEY, p); } catch (e) {} apply(p); }
  if (mq && mq.addEventListener) mq.addEventListener("change", () => { if (pref() === "system") apply("system"); });
  /* زر القائمة المنسدلة في الترويسة */
  function html(ar) {
    const L = ar ? { l: "فاتح", d: "داكن", s: "تلقائي (حسب الجهاز)", t: "المظهر" } : { l: "Light", d: "Dark", s: "Auto (system)", t: "Theme" };
    return `<div class="theme-wrap"><button class="lang theme-btn" id="theme-btn" type="button" aria-haspopup="menu" aria-expanded="false" aria-label="${L.t}" title="${L.t}"><span data-theme-ic>${resolved() === "dark" ? MOON : SUN}</span></button>
      <div class="theme-menu" id="theme-menu" role="menu" hidden><button type="button" role="menuitemradio" data-theme-opt="light">${SUN}<span>${L.l}</span></button><button type="button" role="menuitemradio" data-theme-opt="dark">${MOON}<span>${L.d}</span></button><button type="button" role="menuitemradio" data-theme-opt="system">${AUTO}<span>${L.s}</span></button></div></div>`;
  }
  function bind() {
    const btn = document.getElementById("theme-btn"), menu = document.getElementById("theme-menu"); if (!btn || !menu) return;
    const wrap = btn.parentNode, home = () => { if (menu.parentNode !== wrap) wrap.appendChild(menu); };
    const close = () => { menu.hidden = true; btn.setAttribute("aria-expanded", "false"); home(); };
    /* على الجوال تُنقل القائمة إلى body لتظهر كورقة سفلية فوق كل شيء (القائمة الجانبية تقصّ العناصر الثابتة بداخلها) */
    btn.onclick = (e) => { e.stopPropagation(); const o = menu.hidden; if (o && window.innerWidth < 960) document.body.appendChild(menu); else home(); menu.hidden = !o; btn.setAttribute("aria-expanded", o ? "true" : "false"); };
    menu.querySelectorAll("[data-theme-opt]").forEach((o) => (o.onclick = (e) => { e.stopPropagation(); set(o.dataset.themeOpt); close(); }));
    apply(pref());
  }
  document.addEventListener("click", (e) => { if (!e.target.closest(".theme-wrap, .theme-menu")) { const m = document.getElementById("theme-menu"), b = document.getElementById("theme-btn"); if (m && !m.hidden) { m.hidden = true; b && b.setAttribute("aria-expanded", "false"); if (b && m.parentNode !== b.parentNode) b.parentNode.appendChild(m); } } });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") { const m = document.getElementById("theme-menu"); if (m && !m.hidden) { m.hidden = true; const b = document.getElementById("theme-btn"); b && (b.setAttribute("aria-expanded", "false"), b.focus()); } } });
  window.THEME = { get: pref, resolved, set, apply, html, bind };
})();
