/* إدارة «المصطلحات المهنية» (مركز المعرفة): إضافة وتعديل وإخفاء وحذف كل مصطلح، من جدول glossary_terms.
   الأمان الفعلي في قاعدة البيانات (RLS: الكتابة is_admin فقط؛ الزوار يقرؤون المنشور فقط). الموقع يعرض الجدول، وإن كان فارغًا يعرض القائمة الثابتة js/glossary-data.js.
   زر «استيراد المصطلحات» ينسخ الـ200 المدمجة إلى الجدول مرة واحدة ليمكن تعديل كل واحد منها. */
(function () {
  "use strict";
  let X = null;
  const G = { rows: null, loading: false, q: "", g: "all", err: "" };
  const b = (...a) => X.b(...a), esc = (s) => X.esc(s);
  const groups = () => window.GLOSS_GROUPS || [];
  const gName = (k) => { const g = groups().find((x) => x.k === k); return g ? (X.isAr() ? g.ar : g.en) : k; };
  const norm = (s) => String(s || "").toLowerCase().replace(/[\u064B-\u0652\u0640]/g, "").replace(/[إأآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه");
  const errText = (e) => (e && e.code === "23505" ? b("هذا المصطلح (بالإنجليزية) موجود مسبقًا.", "This term (English) already exists.") : b("تعذّر الحفظ: ", "Could not save: ") + String((e && e.message) || e).slice(0, 140));

  async function load() {
    if (G.loading) return; G.loading = true; G.err = "";
    try {
      const r = await X.db.from("glossary_terms").select("id,group_key,term_en,term_ar,def_ar,def_en,is_published,created_at").order("created_at", { ascending: true }).limit(3000);
      if (r.error) throw r.error; G.rows = r.data || [];
    } catch (e) { G.err = String((e && e.message) || e); G.rows = G.rows || []; }
    G.loading = false; X.draw();
  }
  const reloadSite = async () => { try { if (window.CLOUD && window.CLOUD.loadGlossary) await window.CLOUD.loadGlossary(); } catch (e) {} };
  const staticList = () => window.GLOSSARY_STATIC || [];
  const shown = () => (G.rows || []).filter((x) => (G.g === "all" || x.group_key === G.g) && (!G.q || norm(x.term_ar + " " + x.term_en + " " + x.def_ar + " " + x.def_en).includes(norm(G.q))));

  function listHtml() {
    if (!G.rows) return `<p class="an-note">${b("جارٍ التحميل…", "Loading…")}</p>`;
    const rows = shown();
    if (!rows.length) return `<p class="an-note">${b("لا توجد مصطلحات مطابقة.", "No matching terms.")}</p>`;
    return `<div class="adm-tblw"><table class="adm-tbl"><thead><tr><th>${b("المصطلح", "Term")}</th><th class="hide-m">${b("التصنيف", "Group")}</th><th>${b("الحالة", "Status")}</th><th class="col-a">${b("إجراءات", "Actions")}</th></tr></thead><tbody>${rows.map((x) => `<tr><td><b lang="ar">${esc(x.term_ar)}</b><br><small dir="ltr">${esc(x.term_en)}</small></td><td class="hide-m">${esc(gName(x.group_key))}</td><td>${x.is_published ? `<span class="abadge st-active"><i></i>${b("منشور", "Published")}</span>` : `<span class="abadge st-suspended"><i></i>${b("مخفي", "Hidden")}</span>`}</td>
      <td class="col-a"><div class="adm-qa"><button type="button" class="btn btn-line sm" data-gl="edit" data-id="${esc(x.id)}" aria-label="${b("تعديل", "Edit")}" title="${b("تعديل", "Edit")}">${X.ic("edit", 15)}</button><button type="button" class="btn btn-line sm" data-gl="toggle" data-id="${esc(x.id)}">${x.is_published ? b("إخفاء", "Hide") : b("نشر", "Publish")}</button><button type="button" class="btn btn-line sm warn" data-gl="del" data-id="${esc(x.id)}" aria-label="${b("حذف", "Delete")}" title="${b("حذف", "Delete")}">${X.ic("trash", 15)}</button></div></td></tr>`).join("")}</tbody></table></div>`;
  }
  function view() {
    const total = G.rows ? G.rows.length : 0, canImport = G.rows && !G.rows.length && staticList().length;
    return `<div class="gl-adm"><p class="an-note">${b("كل مصطلح يمكن تعديله أو إخفاؤه أو حذفه، وإضافة مصطلحات جديدة. التغيير يظهر للزوار فورًا.", "Edit, hide or delete any term, or add new ones. Changes show to visitors immediately.")}${G.err ? ` <b class="adm-err">${esc(G.err)}</b>` : ""}</p>
      ${canImport ? `<div class="an-note"><b>${b("الجدول فارغ حاليًا", "The table is empty")}</b> — ${b("الموقع يعرض " + staticList().length + " مصطلحًا مدمجًا في الملف. استوردها مرة واحدة لتتمكن من تعديل كل مصطلح.", "the site shows " + staticList().length + " built-in terms. Import them once to edit each one.")} <button type="button" class="btn btn-gold sm" data-gl="import">${b("استيراد المصطلحات (" + staticList().length + ")", "Import terms (" + staticList().length + ")")}</button></div>` : ""}
      <div class="an-filter"><select id="gl-ag" aria-label="${esc(b("التصنيف", "Group"))}"><option value="all">${b("كل التصنيفات", "All groups")}</option>${groups().map((g) => `<option value="${esc(g.k)}" ${G.g === g.k ? "selected" : ""}>${esc(X.isAr() ? g.ar : g.en)}</option>`).join("")}</select><input id="gl-aq" type="search" placeholder="${esc(b("بحث في المصطلحات…", "Search terms…"))}" value="${esc(G.q)}" aria-label="${esc(b("بحث", "Search"))}"></div>
      <p class="an-note">${b("عدد المصطلحات: ", "Terms: ")}${X.N(total)}</p><div id="gl-alist">${listHtml()}</div></div>`;
  }
  function edit(x) {
    const ed = !!x;
    const d = X.dialog(`<form class="adm-dlgf" id="glf"><h3>${ed ? b("تعديل المصطلح", "Edit term") : b("إضافة مصطلح", "Add term")}</h3>
      <label for="g-ar">${b("المصطلح (عربي)", "Term (Arabic)")}</label><input id="g-ar" type="text" required maxlength="120" value="${esc(ed ? x.term_ar : "")}">
      <label for="g-en">${b("المصطلح (إنجليزي)", "Term (English)")}</label><input id="g-en" type="text" dir="ltr" required maxlength="120" value="${esc(ed ? x.term_en : "")}">
      <label for="g-g">${b("التصنيف", "Group")}</label><select id="g-g">${groups().map((g) => `<option value="${esc(g.k)}" ${(ed ? x.group_key : G.g !== "all" ? G.g : "basics") === g.k ? "selected" : ""}>${esc(X.isAr() ? g.ar : g.en)}</option>`).join("")}</select>
      <label for="g-da">${b("التعريف (عربي)", "Definition (Arabic)")}</label><textarea id="g-da" rows="4" required maxlength="2500">${esc(ed ? x.def_ar : "")}</textarea>
      <label for="g-de">${b("التعريف (إنجليزي)", "Definition (English)")}</label><textarea id="g-de" rows="4" dir="ltr" required maxlength="2500">${esc(ed ? x.def_en : "")}</textarea>
      <label class="chk"><input id="g-p" type="checkbox" ${!ed || x.is_published ? "checked" : ""}> ${b("منشور للزوار", "Published to visitors")}</label>
      <p id="g-e" class="adm-err" role="alert"></p><div class="adm-fa"><button type="button" class="btn btn-line sm" data-close>${b("إلغاء", "Cancel")}</button><button type="submit" class="btn btn-gold sm">${ed ? b("حفظ", "Save") : b("إضافة", "Add")}</button></div></form>`);
    X.$("[data-close]", d).onclick = () => d.close();
    X.$("#glf", d).onsubmit = async (ev) => {
      ev.preventDefault(); const err = X.$("#g-e", d); err.textContent = "";
      const row = { term_ar: X.$("#g-ar", d).value.trim(), term_en: X.$("#g-en", d).value.trim(), group_key: X.$("#g-g", d).value, def_ar: X.$("#g-da", d).value.trim(), def_en: X.$("#g-de", d).value.trim(), is_published: X.$("#g-p", d).checked };
      if (!row.term_ar || !row.term_en || !row.def_ar || !row.def_en) { err.textContent = b("املأ كل الحقول.", "Fill in all fields."); return; }
      const r = ed ? await X.db.from("glossary_terms").update({ ...row, updated_at: new Date().toISOString() }).eq("id", x.id) : await X.db.from("glossary_terms").insert(row);
      if (r.error) { err.textContent = errText(r.error); return; }
      d.close(); G.loading = false; await reloadSite(); await load(); X.toast(ed ? b("تم حفظ المصطلح.", "Term saved.") : b("تمت إضافة المصطلح.", "Term added."));
    };
  }
  async function importStatic() {
    const src = staticList(); if (!src.length || (G.rows && G.rows.length)) return;
    if (!(await X.confirmDlg(b("استيراد المصطلحات؟", "Import terms?"), b("ستُنسخ " + src.length + " مصطلحًا مدمجًا إلى الجدول لتتمكن من تعديلها. لا يتغير شيء على الموقع.", src.length + " built-in terms will be copied to the table so you can edit them. Nothing changes on the site."), b("استيراد", "Import"), false))) return;
    const base = Date.now() - src.length * 1000;
    const rows = src.map((t, i) => ({ group_key: t.g, term_en: t.en, term_ar: t.ar, def_ar: t.da, def_en: t.de, is_published: true, created_at: new Date(base + i * 1000).toISOString() }));
    for (let i = 0; i < rows.length; i += 100) {
      const r = await X.db.from("glossary_terms").insert(rows.slice(i, i + 100));
      if (r.error) { X.toast(errText(r.error), true); G.loading = false; await load(); return; }
    }
    G.loading = false; await reloadSite(); await load(); X.toast(b("تم استيراد المصطلحات.", "Terms imported."));
  }
  function bind() {
    document.addEventListener("input", (e) => { if (e.target && e.target.id === "gl-aq") { G.q = e.target.value; const l = document.getElementById("gl-alist"); if (l) l.innerHTML = listHtml(); } });
    document.addEventListener("change", (e) => { if (e.target && e.target.id === "gl-ag") { G.g = e.target.value; const l = document.getElementById("gl-alist"); if (l) l.innerHTML = listHtml(); } });
    document.addEventListener("click", async (e) => {
      const t = e.target.closest && e.target.closest("[data-gl]"); if (!t) return;
      const x = (G.rows || []).find((r) => r.id === t.dataset.id), a = t.dataset.gl;
      if (a === "edit" && x) edit(x);
      else if (a === "import") importStatic();
      else if (a === "toggle" && x) { const r = await X.db.from("glossary_terms").update({ is_published: !x.is_published, updated_at: new Date().toISOString() }).eq("id", x.id); if (r.error) return X.toast(errText(r.error), true); G.loading = false; await reloadSite(); load(); }
      else if (a === "del" && x) { if (!(await X.confirmDlg(b("حذف المصطلح؟", "Delete term?"), esc(x.term_ar) + " — " + b("سيُحذف نهائيًا من الموقع. يمكنك «إخفاؤه» بدل الحذف.", "It will be removed from the site for good. You can hide it instead."), b("حذف", "Delete"), true))) return; const r = await X.db.from("glossary_terms").delete().eq("id", x.id); if (r.error) return X.toast(errText(r.error), true); G.loading = false; await reloadSite(); load(); X.toast(b("تم حذف المصطلح.", "Term deleted.")); }
    });
  }
  window.AGLOSS = { init(ctx) { X = ctx; if (!AGLOSS_BOUND.v) { AGLOSS_BOUND.v = true; bind(); } }, view, edit, load, loaded: () => !!G.rows, count: () => (G.rows ? G.rows.length : staticList().length) };
  const AGLOSS_BOUND = { v: false };
})();
