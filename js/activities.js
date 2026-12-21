/* الأنشطة: بطاقتان للدورة (البطاقات التعليمية / الخرائط الذهنية) وداخل كل منهما بطاقة لكل وحدة. البيانات من RPC course_activities (حقيقية). */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const KINDS = {
    flashcards: { t: "البطاقات التعليمية", d: "بطاقات سؤال وجواب لمراجعة كل وحدة من الدورة.", ic: window.MM ? "" : "" },
    mindmap: { t: "الخرائط الذهنية", d: "خريطة ذهنية لكل وحدة (مجال) تلخّص مفاهيمها وترابطها.", ic: "" }
  };
  const SV = (p) => '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + p + "</svg>";
  KINDS.flashcards.ic = SV('<rect x="3" y="6" width="14" height="12" rx="2"/><path d="M7 3h13a1 1 0 0 1 1 1v11"/>');
  KINDS.mindmap.ic = SV('<circle cx="12" cy="12" r="2.5"/><circle cx="4.5" cy="5.5" r="1.8"/><circle cx="19.5" cy="5.5" r="1.8"/><circle cx="4.5" cy="18.5" r="1.8"/><circle cx="19.5" cy="18.5" r="1.8"/><path d="M6 7l4.5 3.5M18 7l-4.5 3.5M6 17l4.5-3.5M18 17l-4.5-3.5"/>');

  async function mount(host, pid) {
    host.innerHTML = '<p class="db-muted" aria-busy="true">جارٍ التحميل…</p>';
    let units;
    try { const { data, error } = await window.CLOUD.client.rpc("course_activities", { p_program: pid }); if (error) throw error; const pg = (window.PROGRAMS || []).find((p) => p.id === pid), hid = (pg && pg.meta && pg.meta.acts_hidden) || []; units = (data || []).filter((u) => !hid.includes(u.unit_id)); }
    catch (e) { host.innerHTML = '<div class="db-empty sm"><p>تعذّر تحميل الأنشطة الآن. تأكد من اشتراكك الكامل في الدورة وحاول مجددًا.</p></div>'; return; }
    const res = (u, k) => (u.resources || []).find((r) => r.kind === k);
    const home = () => {
      host.innerHTML = '<div class="ac-top">' + Object.keys(KINDS).map((k) => { const n = units.filter((u) => res(u, k)).length;
        return `<button type="button" class="ac-card" data-k="${k}"><span class="ac-ic">${KINDS[k].ic}</span><h4>${KINDS[k].t}</h4><p>${KINDS[k].d}</p><p><b>${n}</b> من ${units.length} وحدات جاهزة</p><span class="ac-go">افتح ←</span></button>`; }).join("") + "</div>";
      host.querySelectorAll("[data-k]").forEach((b) => (b.onclick = () => list(b.dataset.k)));
    };
    const list = (k) => {
      host.innerHTML = `<div class="ac-bar"><button type="button" class="btn alt sm" id="ac-b">→ الأنشطة</button><h3>${KINDS[k].t}</h3></div><div class="ac-grid">` + units.map((u, i) => {
        const r = res(u, k), name = `<h5>${esc(u.title)}</h5>`;
        if (!r) return `<div class="ac-unit soon">${name}<span class="ac-st">قريبًا — لم يُضف بعد</span></div>`;
        if (!r.ready) return `<div class="ac-unit">${name}<span class="ac-st">🔒 غير متاحة حاليًا</span></div>`;
        return `<div class="ac-unit ${r.done ? "done" : ""}">${name}<span class="ac-st">${r.done ? "✓ أنجزتها" : esc(r.title)}</span><a class="btn ${r.done ? "alt" : ""}" href="#/resource/${esc(r.id)}">${r.done ? "مراجعة" : "افتح"}</a></div>`;
      }).join("") + "</div>";
      host.querySelector("#ac-b").onclick = home;
    };
    home();
  }
  window.ACT = { mount };
})();
