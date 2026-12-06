/* إدارة مصادر الوحدة (الخريطة الذهنية + بطاقات التعلّم) من لوحة المدير. تُحفظ في unit_resources (RLS: المدير فقط).
   لا يظهر شيء للمتدرب إلا بعد «النشر». الخريطة الذهنية: رابط صورة https؛ البطاقات: أزواج سؤال/جواب. */
(function () {
  "use strict";
  let X = null;
  const b = (...a) => X.b(...a), esc = (s) => X.esc(s), $ = (s, r) => X.$(s, r);
  const cardRow = (c) => `<div class="kr-card"><input type="text" class="kr-q" maxlength="1000" placeholder="${esc(b("السؤال / وجه البطاقة", "Question / front"))}" value="${esc(c.q || "")}"><input type="text" class="kr-a" maxlength="1000" placeholder="${esc(b("الجواب / ظهر البطاقة", "Answer / back"))}" value="${esc(c.a || "")}"><button type="button" class="btn btn-line sm" data-rm aria-label="${esc(b("حذف", "Remove"))}">✕</button></div>`;
  async function open(unitId, title) {
    const { data, error } = await X.db.from("unit_resources").select("*").eq("unit_id", unitId);
    if (error) { X.toast(error.message || "error"); return; }
    const mm = (data || []).find((r) => r.kind === "mindmap") || {}, fc = (data || []).find((r) => r.kind === "flashcards") || {};
    const cards = Array.isArray(fc.cards) ? fc.cards : [];
    const d = X.dialog(`<form class="adm-dlgf wide" id="krf"><h3>${b("مصادر التعلّم: ", "Learning resources: ")}${esc(title)}</h3>
      <p class="adm-hint">${b("تظهر في خريطة الرحلة للمتدرب بعد إكمال دروس الوحدة، وفقط عند النشر. لا يُنشأ أي مصدر تلقائيًا.", "Shown on the learner's journey map after the unit lessons are done, and only when published.")}</p>
      <fieldset class="kr-fs"><legend>${b("الخريطة الذهنية", "Mind map")}</legend>
        <label for="kr-mt">${b("العنوان", "Title")}</label><input id="kr-mt" type="text" maxlength="200" value="${esc(mm.title || "")}">
        <label for="kr-mu">${b("رابط الصورة (https، صورة PNG/JPG/WebP)", "Image link (https, PNG/JPG/WebP)")}</label><input id="kr-mu" type="url" dir="ltr" maxlength="1000" placeholder="https://…" value="${esc(mm.url || "")}">
        <img id="kr-mp" alt="" style="max-width:100%;max-height:180px;margin-top:8px;display:${mm.url ? "block" : "none"}" ${mm.url ? `src="${esc(mm.url)}"` : ""} referrerpolicy="no-referrer">
        <label class="chk"><input id="kr-mr" type="checkbox" ${mm.required ? "checked" : ""}> ${b("مطلوبة قبل اختبار الوحدة", "Required before the unit assessment")}</label>
        <label class="chk"><input id="kr-mp2" type="checkbox" ${mm.status === "published" ? "checked" : ""}> ${b("منشورة", "Published")}</label></fieldset>
      <fieldset class="kr-fs"><legend>${b("بطاقات التعلّم", "Learning flashcards")}</legend>
        <label for="kr-ft">${b("العنوان", "Title")}</label><input id="kr-ft" type="text" maxlength="200" value="${esc(fc.title || "")}">
        <div id="kr-cards">${cards.map(cardRow).join("")}</div>
        <div class="adm-fa" style="justify-content:flex-start"><button type="button" class="btn btn-line sm" id="kr-add">${b("+ بطاقة", "+ Card")}</button></div>
        <label for="kr-bulk">${b("لصق دفعة: سطر لكل بطاقة بالشكل  سؤال :: جواب", "Bulk paste: one card per line as  question :: answer")}</label><textarea id="kr-bulk" rows="3" maxlength="60000"></textarea>
        <label class="chk"><input id="kr-fr" type="checkbox" ${fc.required ? "checked" : ""}> ${b("مطلوبة قبل اختبار الوحدة", "Required before the unit assessment")}</label>
        <label class="chk"><input id="kr-fp" type="checkbox" ${fc.status === "published" ? "checked" : ""}> ${b("منشورة", "Published")}</label></fieldset>
      <p id="kr-err" class="adm-err" role="alert"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إغلاق", "Close")}</button><button type="submit" class="btn btn-gold sm">${b("حفظ", "Save")}</button></div></form>`);
    $("[data-close]", d).onclick = () => d.close();
    const list = $("#kr-cards", d);
    list.onclick = (e) => { const r = e.target.closest("[data-rm]"); if (r) r.closest(".kr-card").remove(); };
    $("#kr-add", d).onclick = () => { list.insertAdjacentHTML("beforeend", cardRow({})); };
    $("#kr-mu", d).onchange = (e) => { const p = $("#kr-mp", d), v = e.target.value.trim(); if (/^https:\/\//i.test(v)) { p.src = v; p.style.display = "block"; } else p.style.display = "none"; };
    $("#krf", d).onsubmit = async (e) => {
      e.preventDefault(); const err = $("#kr-err", d); err.textContent = "";
      const bulk = $("#kr-bulk", d).value.split(/\r?\n/).map((l) => l.split("::")).filter((p) => p.length >= 2 && p[0].trim() && p.slice(1).join("::").trim()).map((p) => ({ q: p[0].trim(), a: p.slice(1).join("::").trim() }));
      const rows = [...list.querySelectorAll(".kr-card")].map((r) => ({ q: $(".kr-q", r).value.trim(), a: $(".kr-a", r).value.trim() })).filter((c) => c.q && c.a).concat(bulk);
      const jobs = [], mt = $("#kr-mt", d).value.trim(), mu = $("#kr-mu", d).value.trim(), ft = $("#kr-ft", d).value.trim();
      if (mt || mu) { if (!mt) { err.textContent = b("عنوان الخريطة الذهنية مطلوب.", "Mind map title is required."); return; } if (mu && !/^https:\/\/\S+$/i.test(mu)) { err.textContent = b("رابط الصورة يجب أن يبدأ بـ https://", "Image link must start with https://"); return; }
        if ($("#kr-mp2", d).checked && !mu) { err.textContent = b("أضف رابط الصورة قبل النشر.", "Add the image link before publishing."); return; }
        jobs.push({ unit_id: unitId, kind: "mindmap", title: mt, url: mu || null, cards: [], required: $("#kr-mr", d).checked, status: $("#kr-mp2", d).checked ? "published" : "draft", sort: 1, updated_at: new Date().toISOString() }); }
      if (ft || rows.length) { if (!ft) { err.textContent = b("عنوان البطاقات مطلوب.", "Flashcards title is required."); return; }
        if ($("#kr-fp", d).checked && !rows.length) { err.textContent = b("أضف بطاقة واحدة على الأقل قبل النشر.", "Add at least one card before publishing."); return; }
        jobs.push({ unit_id: unitId, kind: "flashcards", title: ft, url: null, cards: rows.slice(0, 300), required: $("#kr-fr", d).checked, status: $("#kr-fp", d).checked ? "published" : "draft", sort: 2, updated_at: new Date().toISOString() }); }
      const btn = $("[type=submit]", d); btn.disabled = true;
      try {
        for (const j of jobs) { const { error: ue } = await X.db.from("unit_resources").upsert(j, { onConflict: "unit_id,kind" }); if (ue) throw ue; }
        /* حذف نوع تُرك فارغًا ولم يعد له محتوى */
        if (!mt && !mu && mm.id) await X.db.from("unit_resources").delete().eq("id", mm.id);
        if (!ft && !rows.length && fc.id) await X.db.from("unit_resources").delete().eq("id", fc.id);
        d.close(); X.toast(b("تم حفظ مصادر الوحدة.", "Unit resources saved."));
      } catch (x) { err.textContent = String((x && x.message) || x); btn.disabled = false; }
    };
  }
  window.KRES = { init(ctx) { X = ctx; }, open };
})();
