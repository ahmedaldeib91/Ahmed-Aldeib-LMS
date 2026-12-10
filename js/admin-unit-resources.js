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
      <p class="adm-hint">${b("تظهر للمتدرب المشترك دون اشتراط إكمال الدروس، وفقط عند النشر. لا يُنشأ أي مصدر تلقائيًا.", "Shown to subscribed learners without requiring the lessons first, and only when published.")}</p>
      <fieldset class="kr-fs"><legend>${b("الخريطة الذهنية", "Mind map")}</legend>
        <label for="kr-mt">${b("العنوان", "Title")}</label><input id="kr-mt" type="text" maxlength="200" value="${esc(mm.title || "")}">
        <label for="kr-mu">${b("رابط الصورة (https، صورة PNG/JPG/WebP)", "Image link (https, PNG/JPG/WebP)")}</label><input id="kr-mu" type="url" dir="ltr" maxlength="1000" placeholder="https://…" value="${esc(mm.url || "")}">
        <label for="kr-mj">${b("بيانات الخريطة المنظّمة (JSON) — بالمعيار الموحّد، وإن وُجدت تُعرض بدل الصورة", "Structured map data (JSON) — the unified standard; if present it replaces the image")}</label><textarea id="kr-mj" rows="7" dir="ltr" spellcheck="false" maxlength="380000" style="font-family:ui-monospace,Consolas,monospace;font-size:.8rem">${esc(mm.map ? JSON.stringify(mm.map, null, 1) : "")}</textarea>
        <div class="adm-fa" style="justify-content:flex-start"><button type="button" class="btn btn-line sm" id="kr-mt-tpl">${b("إدراج قالب", "Insert template")}</button><button type="button" class="btn btn-line sm" id="kr-mt-pv">${b("معاينة الخريطة", "Preview map")}</button></div><div id="kr-mv"></div>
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
    const TPL = { v: 1, center: { ar: "عنوان المجال", en: "Domain title", sub_ar: "المجال X · نسبة من الامتحان", sub_en: "Domain X" }, branches: [{ n: "1", icon: "book", ar: "الفرع الأول", en: "Branch one", items: [{ ar: "نقطة أولى", en: "First point" }, { ar: "نقطة ثانية", en: "Second point" }] }, { n: "2", icon: "target", ar: "الفرع الثاني", en: "Branch two", items: [{ ar: "نقطة", en: "Point" }] }] };
    const parseMap = () => { const t = $("#kr-mj", d).value.trim(); if (!t) return null; let o; try { o = JSON.parse(t); } catch (x) { throw new Error(b("JSON غير صالح: ", "Invalid JSON: ") + x.message); } if (!o || typeof o !== "object" || !o.center || !(o.center.ar || o.center.en) || !Array.isArray(o.branches) || o.branches.length < 1 || o.branches.length > 12 || o.branches.some((x) => !x || !(x.ar || x.en) || !Array.isArray(x.items))) throw new Error(b("البنية غير مطابقة: center وbranches (1–12 فرعًا لكلٍّ عنوان وitems).", "Structure mismatch: center and branches (1–12, each with a title and items).")); return o; };
    $("#kr-mt-tpl", d).onclick = () => { $("#kr-mj", d).value = JSON.stringify(TPL, null, 1); };
    $("#kr-mt-pv", d).onclick = () => { const err = $("#kr-err", d); err.textContent = ""; try { const o = parseMap(); if (!o) { err.textContent = b("لا توجد بيانات للمعاينة.", "Nothing to preview."); return; } window.MM.render($("#kr-mv", d), o, "ar"); } catch (x) { err.textContent = x.message; } };
    $("#kr-add", d).onclick = () => { list.insertAdjacentHTML("beforeend", cardRow({})); };
    $("#kr-mu", d).onchange = (e) => { const p = $("#kr-mp", d), v = e.target.value.trim(); if (/^https:\/\//i.test(v)) { p.src = v; p.style.display = "block"; } else p.style.display = "none"; };
    $("#krf", d).onsubmit = async (e) => {
      e.preventDefault(); const err = $("#kr-err", d); err.textContent = "";
      const bulk = $("#kr-bulk", d).value.split(/\r?\n/).map((l) => l.split("::")).filter((p) => p.length >= 2 && p[0].trim() && p.slice(1).join("::").trim()).map((p) => ({ q: p[0].trim(), a: p.slice(1).join("::").trim() }));
      const rows = [...list.querySelectorAll(".kr-card")].map((r) => ({ q: $(".kr-q", r).value.trim(), a: $(".kr-a", r).value.trim() })).filter((c) => c.q && c.a).concat(bulk);
      let mapObj = null; try { mapObj = parseMap(); } catch (x) { err.textContent = x.message; return; }
      const jobs = [], mt = $("#kr-mt", d).value.trim(), mu = $("#kr-mu", d).value.trim(), ft = $("#kr-ft", d).value.trim();
      if (mt || mu || mapObj) { if (!mt) { err.textContent = b("عنوان الخريطة الذهنية مطلوب.", "Mind map title is required."); return; } if (mu && !/^https:\/\/\S+$/i.test(mu)) { err.textContent = b("رابط الصورة يجب أن يبدأ بـ https://", "Image link must start with https://"); return; }
        if ($("#kr-mp2", d).checked && !mu && !mapObj) { err.textContent = b("أضف بيانات الخريطة أو رابط الصورة قبل النشر.", "Add the map data or image link before publishing."); return; }
        jobs.push({ unit_id: unitId, kind: "mindmap", title: mt, url: mu || null, map: mapObj, cards: [], required: $("#kr-mr", d).checked, status: $("#kr-mp2", d).checked ? "published" : "draft", ...(mm.id ? {} : { sort: 2 }), updated_at: new Date().toISOString() }); }
      if (ft || rows.length) { if (!ft) { err.textContent = b("عنوان البطاقات مطلوب.", "Flashcards title is required."); return; }
        if ($("#kr-fp", d).checked && !rows.length) { err.textContent = b("أضف بطاقة واحدة على الأقل قبل النشر.", "Add at least one card before publishing."); return; }
        jobs.push({ unit_id: unitId, kind: "flashcards", title: ft, url: null, cards: rows.slice(0, 300), required: $("#kr-fr", d).checked, status: $("#kr-fp", d).checked ? "published" : "draft", ...(fc.id ? {} : { sort: 1 }), updated_at: new Date().toISOString() }); }
      const btn = $("[type=submit]", d); btn.disabled = true;
      try {
        for (const j of jobs) { const { error: ue } = await X.db.from("unit_resources").upsert(j, { onConflict: "unit_id,kind" }); if (ue) throw ue; }
        /* حذف نوع تُرك فارغًا ولم يعد له محتوى */
        if (!mt && !mu && !mapObj && mm.id) await X.db.from("unit_resources").delete().eq("id", mm.id);
        if (!ft && !rows.length && fc.id) await X.db.from("unit_resources").delete().eq("id", fc.id);
        d.close(); X.toast(b("تم حفظ مصادر الوحدة.", "Unit resources saved.")); refresh();
      } catch (x) { err.textContent = String((x && x.message) || x); btn.disabled = false; }
    };
  }
  /* تبويب «الأنشطة» في إدارة الدورة: كل وحدة بخريطتها وبطاقاتها مع النشر والإلزام والمعاينة والتحرير */
  let TC = null;
  const chipSt = (r) => (!r ? `<span class="abadge ss-pending"><i></i>${b("غير مُنشأ", "None")}</span>` : r.status === "published" ? `<span class="abadge ss-active"><i></i>${b("ظاهرة للمتدربين", "Visible")}</span>` : `<span class="abadge ss-pending"><i></i>${b("مخفية عن المتدربين", "Hidden")}</span>`);
  async function paint() {
    const root = document.getElementById("ka-root"); if (!root || !TC) return;
    const us = X.unitsOf(TC).filter((u) => !(window.isIntroUnit && window.isIntroUnit(u.title))), ids = us.map((u) => u.course_id);
    const { data, error } = ids.length ? await X.db.from("unit_resources").select("id,unit_id,kind,title,required,status,cards,map,url").in("unit_id", ids) : { data: [] };
    if (error) { root.textContent = error.message || "error"; return; }
    const kinds = [["mindmap", b("الخريطة الذهنية", "Mind map")], ["flashcards", b("البطاقات التعليمية", "Flashcards")]];
    const rows = us.map((u) => kinds.map(([k, kl], i) => { const r = (data || []).find((x) => x.unit_id === u.course_id && x.kind === k), n = r ? (k === "flashcards" ? (Array.isArray(r.cards) ? r.cards.length : 0) + " " + b("بطاقة", "cards") : r.map ? b("خريطة منظّمة", "Structured map") : r.url ? b("صورة", "Image") : "—") : "—";
      return `<tr>${i === 0 ? `<td rowspan="2"><b>${esc(u.title)}</b></td>` : ""}<td>${kl}</td><td>${chipSt(r)}</td><td class="hide-m">${n}</td><td class="hide-m">${r ? (r.required ? b("مطلوبة", "Required") : b("اختيارية", "Optional")) : "—"}</td>
        <td class="col-a">${r ? `<button type="button" class="btn btn-line sm" data-ka="tg" data-id="${r.id}" data-st="${r.status}">${r.status === "published" ? b("إخفاء عن المتدربين", "Hide from learners") : b("إظهار للمتدربين", "Show to learners")}</button> <button type="button" class="btn btn-line sm" data-ka="rq" data-id="${r.id}" data-rq="${r.required ? 1 : 0}">${r.required ? b("جعلها اختيارية", "Make optional") : b("جعلها مطلوبة", "Make required")}</button> <a class="btn btn-line sm" href="#/resource/${r.id}">${b("معاينة", "Preview")}</a> ` : ""}<button type="button" class="btn btn-gold sm" data-ka="ed" data-u="${esc(u.course_id)}">${r ? b("تحرير", "Edit") : b("إضافة", "Add")}</button></td></tr>`; }).join("")).join("");
    root.innerHTML = `<section class="adm-list"><div class="adm-tblw"><table class="adm-tbl"><thead><tr><th>${b("الوحدة", "Module")}</th><th>${b("النوع", "Type")}</th><th>${b("الحالة", "Status")}</th><th class="hide-m">${b("المحتوى", "Content")}</th><th class="hide-m">${b("الإلزام", "Required")}</th><th class="col-a"><span class="sr">${b("إجراءات", "Actions")}</span></th></tr></thead><tbody>${rows || `<tr><td colspan="6">${b("أضف وحدات من تبويب الدروس والملفات أولًا.", "Add modules from the Lessons & files tab first.")}</td></tr>`}</tbody></table></div></section>
      <p class="hint">${b("تظهر الأنشطة للمتدرب في بطاقة «الأنشطة» داخل الدورة عند النشر فقط، وتُفتح له بعد إكماله دروس الوحدة. «مطلوبة» تعني اشتراطها قبل فتح اختبار الوحدة المرتبط. الخريطة الذهنية تُرسم من بيانات JSON بالمعيار الموحّد (تحرير ← بيانات الخريطة المنظّمة).", "Learners see activities in the course Activities card only when published, after finishing the module lessons. “Required” gates the linked module exam. Mind maps are drawn from JSON data in the unified standard (Edit → Structured map data).")}</p>`;
    root.onclick = async (e) => {
      const t = e.target.closest("[data-ka]"); if (!t) return; const a = t.dataset.ka;
      if (a === "ed") { const u = us.find((x) => x.course_id === t.dataset.u); open(t.dataset.u, u ? u.title : ""); return; }
      t.disabled = true; const patch = a === "tg" ? { status: t.dataset.st === "published" ? "draft" : "published" } : { required: t.dataset.rq !== "1" };
      const { error: ue } = await X.db.from("unit_resources").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", t.dataset.id);
      if (ue) { X.toast(ue.message || "error"); t.disabled = false; return; } X.toast(b("تم التحديث.", "Updated.")); paint();
    };
  }
  /* لوحة الأنشطة داخل وحدة (تبويب المحتوى التدريبي): بطاقتان — الخريطة الذهنية والبطاقات التعليمية — بالحالة والنشر والإلزام والتحرير */
  async function modPaint(el) {
    const uid = el.dataset.kaUnit, { data, error } = await X.db.from("unit_resources").select("id,kind,title,required,status,cards,map,url,sort").eq("unit_id", uid);
    if (error) { el.textContent = error.message || "error"; return; }
    const kinds = [["mindmap", b("الخريطة الذهنية", "Mind map")], ["flashcards", b("البطاقات التعليمية", "Flashcards")]].sort((x, y) => { const rx = (data || []).find((r) => r.kind === x[0]), ry = (data || []).find((r) => r.kind === y[0]), dx = rx ? rx.sort : x[0] === "flashcards" ? 1 : 2, dy = ry ? ry.sort : y[0] === "flashcards" ? 1 : 2; return dx - dy; });
    el.innerHTML = '<p class="hint">' + b("اسحب النشاط (⠿) وضعه قبل قرينه لتغيير ترتيب ظهوره للمتدرب.", "Drag an activity (⠿) before its peer to change the order learners see.") + '</p><div class="ka-two">' + kinds.map(([k, kl]) => { const r = (data || []).find((x) => x.kind === k), n = r ? (k === "flashcards" ? (Array.isArray(r.cards) ? r.cards.length : 0) + " " + b("بطاقة", "cards") : r.map ? b("خريطة منظّمة", "Structured map") : r.url ? b("صورة", "Image") : "—") : b("لم تُنشأ بعد", "Not created yet");
      return `<div class="ka-c" ${r ? `data-rid="${r.id}" data-rgroup="act:${esc(uid)}"` : ""}><h5>${r && window.REORD ? window.REORD.grip(b("اسحب لتغيير ترتيب النشاط (أو Alt + السهم)", "Drag to reorder (or Alt + arrow)")) + " " : ""}${kl}${r && window.REORD ? " " + window.REORD.mv(b("أعلى", "Up"), b("أسفل", "Down")) : ""}</h5><p>${chipSt(r)} <small>${n}${r ? " · " + (r.required ? b("مطلوبة", "Required") : b("اختيارية", "Optional")) : ""}</small></p><div class="adm-hbtns">${r ? `<button type="button" class="btn btn-line sm" data-ka="tg" data-id="${r.id}" data-st="${r.status}">${r.status === "published" ? b("إخفاء عن المتدربين", "Hide from learners") : b("إظهار للمتدربين", "Show to learners")}</button><button type="button" class="btn btn-line sm" data-ka="rq" data-id="${r.id}" data-rq="${r.required ? 1 : 0}">${r.required ? b("جعلها اختيارية", "Make optional") : b("جعلها مطلوبة", "Make required")}</button><a class="btn btn-line sm" href="#/resource/${r.id}" target="_blank" rel="noopener">${b("معاينة", "Preview")}</a>` : ""}<button type="button" class="btn btn-gold sm" data-ka="ed">${b("تحرير", "Edit")}</button></div></div>`; }).join("") + "</div>";
    el.onclick = async (e) => {
      const t = e.target.closest("[data-ka]"); if (!t) return; const a = t.dataset.ka;
      if (a === "ed") { open(uid, el.dataset.kaTitle || ""); return; }
      t.disabled = true; const patch = a === "tg" ? { status: t.dataset.st === "published" ? "draft" : "published" } : { required: t.dataset.rq !== "1" };
      const { error: ue } = await X.db.from("unit_resources").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", t.dataset.id);
      if (ue) { X.toast(ue.message || "error"); t.disabled = false; return; } X.toast(b("تم التحديث.", "Updated.")); modPaint(el);
    };
  }
  /* تبويبة «الاختبارات» داخل بطاقة الوحدة: اختبارات هذه الوحدة (قراءة) + اختصار لإدارة الأسئلة */
  async function exPaint(el) {
    const uid = el.dataset.kxUnit, { data, error } = await X.db.from("exams").select("id,title,kind,status").eq("unit_id", uid).neq("kind", "mistakes").order("created_at");
    if (error) { el.textContent = error.message || "error"; return; }
    const esc2 = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    el.innerHTML = (data || []).length ? '<ul class="b-lessons">' + data.map((e) => `<li class="b-lesson"><b>${esc2(e.title)}</b> <small>${e.kind === "full" ? b("شامل", "Full") : b("اختبار الوحدة", "Module exam")} · ${e.status === "published" ? b("منشور", "Published") : b("مسودة", "Draft")}</small> <button type="button" class="btn btn-line sm" data-k="kx_open" data-a="${esc2(e.id)}">${b("فتح / تعديل", "Open / edit")}</button></li>`).join("") + "</ul>" : `<p class="hint">${b("لا اختبار مرتبط بهذه الوحدة بعد.", "No exam is linked to this module yet.")}</p>`;
    el.insertAdjacentHTML("beforeend", `<div class="adm-hbtns"><button type="button" class="btn btn-gold sm" data-k="kx_new" data-a="${esc2(uid)}">+ ${b("إنشاء اختبار جديد", "Create new exam")}</button><button type="button" class="btn btn-line sm" data-k="quiz" data-a="${esc2(uid)}">${b("إدارة الأسئلة", "Manage questions")}</button></div>`);
  }
  const exPanel = () => { setTimeout(() => document.querySelectorAll(".kx-mod").forEach(exPaint), 0); return `<p class="hint" aria-busy="true">${b("جارٍ التحميل…", "Loading…")}</p>`; };
  if (window.REORD) window.REORD.on("act", async (ids) => {
    const res = await Promise.all(ids.map((id, i) => X.db.from("unit_resources").update({ sort: i + 1 }).eq("id", id)));
    if (res.some((r) => r && r.error)) { X.toast(b("تعذّر حفظ الترتيب.", "Could not save the order."), true); refresh(); return; }
    X.toast(b("تم حفظ ترتيب الأنشطة.", "Activity order saved."));
  });
  const panel = () => { setTimeout(() => document.querySelectorAll(".ka-mod").forEach(modPaint), 0); return `<p class="hint" aria-busy="true">${b("جارٍ التحميل…", "Loading…")}</p>`; };
  const refresh = () => { paint(); document.querySelectorAll(".ka-mod").forEach(modPaint); };
  function tab(cid) { TC = cid; setTimeout(paint, 0); return `<div id="ka-root"><p class="hint" aria-busy="true">${b("جارٍ التحميل…", "Loading…")}</p></div>`; }
  window.KRES = { init(ctx) { X = ctx; }, open, tab, panel, exPanel };
})();
