/* ترتيب بالسحب والإفلات في لوحة المدرب: يمسك المدرب عنصرًا (اختبار / نشاط / ملف مرفق …) ويضعه قبل قرينه من الصنف نفسه.
   العنصر: [data-rid][data-rgroup="<نوع>:<سياق>"] وبداخله مقبض [data-rgrip]؛ لا يُسمح بالإفلات إلا داخل المجموعة نفسها.
   لوحة المفاتيح/اللمس: أزرار [data-rmv="-1|1"] أو Alt+سهم على المقبض. الحفظ يتم عبر REORD.on(<نوع>, async (ids, group) => …). */
(function () {
  "use strict";
  const H = {}; let drag = null;
  const items = (el) => [...el.parentElement.children].filter((x) => x.matches && x.matches("[data-rid]") && x.dataset.rgroup === el.dataset.rgroup);
  const clear = () => document.querySelectorAll(".rord-b,.rord-a,.rord-yb,.rord-ya,.rord-drag").forEach((x) => x.classList.remove("rord-b", "rord-a", "rord-yb", "rord-ya", "rord-drag"));
  const kindOf = (el) => String(el.dataset.rgroup || "").split(":")[0];
  async function commit(el, why) {
    const fn = H[kindOf(el)]; if (!fn) return;
    try { await fn(items(el).map((x) => x.dataset.rid), el.dataset.rgroup, why); } catch (e) { /* المعالج يعرض الخطأ ويعيد الرسم */ }
  }
  const place = (t, e) => { /* قبل/بعد حسب موضع المؤشر: عمودي للقوائم، وأفقي (مع اتجاه RTL) للشبكات */
    const r = t.getBoundingClientRect(), pr = t.parentElement, grid = getComputedStyle(pr).display === "grid", rtl = getComputedStyle(t).direction === "rtl";
    if (grid && r.width < pr.clientWidth * 0.8) { const mid = r.left + r.width / 2; return { before: rtl ? e.clientX > mid : e.clientX < mid, axis: "x" }; }
    return { before: e.clientY < r.top + r.height / 2, axis: "y" };
  };
  document.addEventListener("dragstart", (e) => {
    const g = e.target.closest && e.target.closest("[data-rgrip]"); if (!g) return; const it = g.closest("[data-rid]"); if (!it) return;
    drag = it; e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", it.dataset.rid); e.dataTransfer.setDragImage(it, 20, 20); } catch (x) { /* ignore */ }
    setTimeout(() => it.classList.add("rord-drag"), 0);
  });
  document.addEventListener("dragover", (e) => {
    if (!drag) return; const t = e.target.closest && e.target.closest("[data-rid]"); if (!t || t === drag || t.dataset.rgroup !== drag.dataset.rgroup || t.parentElement !== drag.parentElement) return;
    e.preventDefault(); e.dataTransfer.dropEffect = "move"; document.querySelectorAll(".rord-b,.rord-a,.rord-yb,.rord-ya").forEach((x) => x.classList.remove("rord-b", "rord-a", "rord-yb", "rord-ya"));
    const p = place(t, e); t.classList.add(p.axis === "x" ? (p.before ? "rord-b" : "rord-a") : (p.before ? "rord-yb" : "rord-ya"));
  });
  document.addEventListener("drop", (e) => {
    if (!drag) return; const t = e.target.closest && e.target.closest("[data-rid]"); if (!t || t === drag || t.dataset.rgroup !== drag.dataset.rgroup || t.parentElement !== drag.parentElement) return;
    e.preventDefault(); const p = place(t, e), el = drag; drag = null; clear();
    t.parentElement.insertBefore(el, p.before ? t : t.nextSibling); commit(el, "drag");
  });
  document.addEventListener("dragend", () => { drag = null; clear(); });
  function move(el, d) { const l = items(el), i = l.indexOf(el), j = i + d; if (j < 0 || j >= l.length) return; el.parentElement.insertBefore(el, d < 0 ? l[j] : l[j].nextSibling); const f = el.querySelector("[data-rgrip]"); if (f) f.focus(); commit(el, "key"); }
  document.addEventListener("click", (e) => { const b = e.target.closest && e.target.closest("[data-rmv]"); if (!b) return; const it = b.closest("[data-rid]"); if (it) { e.preventDefault(); move(it, +b.dataset.rmv); } });
  document.addEventListener("keydown", (e) => { const g = e.target.closest && e.target.closest("[data-rgrip]"); if (!g || !e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return; const it = g.closest("[data-rid]"); if (it) { e.preventDefault(); move(it, e.key === "ArrowUp" ? -1 : 1); } });
  const grip = (label) => `<span class="rord-grip" data-rgrip draggable="true" tabindex="0" role="button" aria-label="${label || "اسحب لإعادة الترتيب (أو Alt + السهم)"}" title="${label || "اسحب لإعادة الترتيب"}">⠿</span>`;
  const mv = (up, dn) => `<span class="rord-mv"><button type="button" class="rord-btn" data-rmv="-1" aria-label="${up || "أعلى"}">↑</button><button type="button" class="rord-btn" data-rmv="1" aria-label="${dn || "أسفل"}">↓</button></span>`;
  window.REORD = { on: (k, fn) => { H[k] = fn; }, grip, mv };
})();
