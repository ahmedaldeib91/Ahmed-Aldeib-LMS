/* عارض مصادر الوحدة للمتدرب: #/resource/<id> — الخريطة الذهنية (صورة) وبطاقات التعلّم (قلب/تنقّل).
   الوصول والمحتوى عبر unit_resource_get فقط (يتحقق من الاشتراك الكامل وإكمال دروس الوحدة)؛ الإنجاز عبر unit_resource_complete (مرة واحدة لكل متدرب). */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const MSG = { "complete unit lessons first": "أكمل دروس هذه الوحدة المطلوبة أولًا لتُفتح الخريطة الذهنية والبطاقات.", "no access": "لا تملك اشتراكًا كاملًا فعّالًا في هذه الدورة.", "not found": "هذا المصدر غير متاح.", "not authenticated": "سجّل الدخول أولًا." };
  const msg = (e) => { const m = String((e && e.message) || e); return Object.keys(MSG).find((k) => m.includes(k)) ? MSG[Object.keys(MSG).find((k) => m.includes(k))] : "تعذّر فتح المصدر الآن. حاول مجددًا."; };

  async function view(id) {
    const v = document.getElementById("view"); if (!v) return;
    v.innerHTML = '<div class="rsv"><p class="db-muted" aria-busy="true">جارٍ التحميل…</p></div>';
    let r; const nv = window.NAV.seq;
    try { const { data, error } = await window.CLOUD.client.rpc("unit_resource_get", { p_id: id }); if (error) throw error; r = data; }
    catch (e) { if (window.NAV.stale(nv)) return; v.innerHTML = `<div class="rsv"><div class="db-empty"><h3>${esc(msg(e))}</h3><a class="btn" href="#/dashboard">لوحتي</a></div></div>`; return; }
    if (window.NAV.stale(nv)) return;
    const back = "#/dashboard/c/" + esc(r.program || "") + "/plan";
    v.innerHTML = `<div class="rsv"><div class="rv-h"><a class="btn alt sm" href="#/dashboard/c/${esc(r.program || "")}/activities">→ الأنشطة</a><a class="btn alt sm" href="${back}">خطة الدراسة</a><h2>${esc(r.title)}</h2></div><p class="db-muted" style="margin:0">${esc(r.unit_title)} · ${r.kind === "mindmap" ? "الخريطة الذهنية" : "بطاقات التعلّم"}${r.required ? " · مطلوبة" : ""}</p><div id="rv-body"></div><p id="rv-st" class="db-muted" role="status" aria-live="polite"></p></div>`;
    const body = v.querySelector("#rv-body"), st = v.querySelector("#rv-st");
    let done = !!r.done, nx = null;
    const finish = async (btn) => {
      btn.disabled = true;
      try { const { error } = await window.CLOUD.client.rpc("unit_resource_complete", { p_id: r.id }); if (error) throw error; done = true; btn.outerHTML = nx ? `<a class="btn" href="${esc(nx.href)}">✓ تم الإنجاز — ${esc(nx.label)} ←</a>` : `<a class="btn" href="${back}">✓ تم الإنجاز — العودة إلى الخطة</a>`; st.textContent = "سُجّل إنجازك لهذا المصدر."; }
      catch (e) { btn.disabled = false; st.textContent = msg(e); }
    };
    const doneBtn = (en) => done ? (nx ? `<a class="btn" href="${esc(nx.href)}">✓ أُنجزت سابقًا — ${esc(nx.label)} ←</a>` : `<a class="btn alt" href="${back}">✓ أُنجزت سابقًا — العودة إلى الخطة</a>`) : `<button type="button" class="btn" id="rv-done" ${en ? "" : "disabled"}>أنهيت المراجعة</button>`;
    if (r.kind === "mindmap" && r.map && window.MM) {
      const adm = !!(window.CLOUD && window.CLOUD.isAdmin && window.CLOUD.isAdmin());
      body.innerHTML = `<div class="rv-tools"><span id="rv-d">${doneBtn(true)}</span>${adm ? '<button type="button" class="btn alt sm" id="rv-pdf">تحميل PDF (صفحة واحدة)</button>' : ""}</div><div id="rv-m"></div>`;
      window.MM.render(body.querySelector("#rv-m"), r.map);
      const pb = body.querySelector("#rv-pdf"); if (pb) pb.onclick = () => window.MM.pdf(r.map);
    } else if (r.kind === "mindmap") {
      body.innerHTML = `<div class="rv-tools"><button type="button" class="btn alt sm" id="rv-z">تكبير / تصغير</button><span id="rv-d">${doneBtn(false)}</span></div><div class="rv-mm" id="rv-m"><img alt="${esc(r.title)}" referrerpolicy="no-referrer" draggable="false"></div>`;
      const img = body.querySelector("img"), box = body.querySelector("#rv-m");
      img.onload = () => { const b = body.querySelector("#rv-done"); if (b) b.disabled = false; };
      img.onerror = () => { box.innerHTML = `<p class="db-warn">تعذّر عرض الصورة هنا.</p>${/^https:\/\//.test(r.url || "") ? `<a class="btn alt" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">فتح الخريطة في نافذة جديدة ↗</a>` : ""}`; const b = body.querySelector("#rv-done"); if (b) b.disabled = false; };
      img.src = r.url || "";
      body.querySelector("#rv-z").onclick = () => box.classList.toggle("zoom");
    } else {
      let cards = (r.cards || []).slice(), i = 0; const seen = new Set();
      body.innerHTML = '<div class="rv-fc"><div class="rv-pr" id="rv-p"></div><button type="button" class="rv-card" id="rv-c" aria-label="اقلب البطاقة"><div class="rv-in"><div class="rv-f"></div><div class="rv-b"></div></div></button><div class="rv-tools"><button type="button" class="btn alt sm" id="rv-prev">السابقة</button><button type="button" class="btn alt sm" id="rv-flip">اقلب</button><button type="button" class="btn alt sm" id="rv-next">التالية</button><button type="button" class="btn alt sm" id="rv-sh">ترتيب عشوائي</button></div><div id="rv-d">' + doneBtn(false) + "</div></div>";
      const c = body.querySelector("#rv-c"), f = c.querySelector(".rv-f"), bk = c.querySelector(".rv-b"), p = body.querySelector("#rv-p");
      const draw = () => { c.classList.remove("flip"); const k = cards[i] || { q: "", a: "" }; f.innerHTML = "<div><small>السؤال</small>" + esc(k.q) + "</div>"; bk.innerHTML = "<div><small>الجواب</small>" + esc(k.a) + "</div>"; seen.add(k.q + "|" + k.a);
        p.innerHTML = `<b>${i + 1}</b> / ${cards.length} · شاهدت ${seen.size}`; const b = body.querySelector("#rv-done"); if (b) b.disabled = seen.size < cards.length; };
      const go = (d2) => { i = (i + d2 + cards.length) % cards.length; draw(); };
      c.onclick = () => c.classList.toggle("flip"); body.querySelector("#rv-flip").onclick = () => c.classList.toggle("flip");
      body.querySelector("#rv-prev").onclick = () => go(-1); body.querySelector("#rv-next").onclick = () => go(1);
      body.querySelector("#rv-sh").onclick = () => { for (let k = cards.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [cards[k], cards[j]] = [cards[j], cards[k]]; } i = 0; draw(); };
      v.onkeydown = (e) => { if (e.target.closest && e.target.closest("input,textarea")) return; if (e.key === "ArrowLeft") go(1); else if (e.key === "ArrowRight") go(-1); else if (e.key === " " && e.target === c) { e.preventDefault(); c.classList.toggle("flip"); } };
      if (!cards.length) { body.innerHTML = '<p class="db-muted">لا توجد بطاقات بعد.</p>'; return; }
      draw();
    }
    body.addEventListener("click", (e) => { const b = e.target.closest("#rv-done"); if (b) finish(b); });
    /* مسار الوحدة: السابق/التالي (الدروس ← الملفات ← البطاقات ← الخريطة ← إكمال الوحدة) */
    if (window.UPATH && r.program) window.UPATH.plan(r.program).then((d) => {
      if (location.hash.indexOf(id) < 0) return; d.program = d.program || r.program; const a = window.UPATH.around(d, r.id); if (!a) return; nx = a.next;
      const box = v.querySelector(".rsv"), dd = v.querySelector("#rv-d"); if (dd && done) dd.innerHTML = `<a class="btn" href="${esc(nx.href)}">✓ أُنجزت سابقًا — ${esc(nx.label)} ←</a>`;
      if (box) box.insertAdjacentHTML("beforeend", `<nav class="rv-path no-print" aria-label="مسار الوحدة"><span class="db-muted">${esc(a.unit.title)} · النشاط ${a.i + 1} من ${a.n}</span>${a.prev ? `<a class="btn alt" href="${esc(a.prev.href)}">→ ${esc(a.prev.label)}</a>` : ""}<a class="btn" href="${esc(a.next.href)}">${esc(a.next.label)} ←</a></nav>`);
    }).catch(() => {});
  }
  window.RES = { view };
})();
