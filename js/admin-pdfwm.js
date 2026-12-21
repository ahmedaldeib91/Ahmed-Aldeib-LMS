/* لوحة المدير: ضبط موضع علامة بريد المتدرب المائية لكل ملف PDF (قائمة الملفات + محرّر مرئي بالسحب + تحقق قبل الاعتماد).
   الإعدادات تُخزَّن في pdf_watermark_configs وتُكتب عبر admin_pdf_watermark_save فقط؛ لا تُفعَّل للمتدربين إلا بعد «اعتماد». */
(function () {
  "use strict";
  let X = null;
  const b = (...a) => X.b(...a), esc = (s) => X.esc(s), ic = (...a) => X.ic(...a), W = () => window.PDFWM, SAMPLE = "trainee@example.com";
  const F = { files: [], cfgs: {}, units: {}, only: null, err: "", loading: false };
  let host = null, E = null;
  const fmtD = (t) => { try { return new Date(t).toLocaleString(X.isAr() ? "ar-u-nu-latn" : "en-GB", { dateStyle: "medium", timeStyle: "short" }); } catch (e) { return ""; } };
  const unitName = (u) => { const t = F.units[u]; return t || u; };

  /* ---------- القائمة ---------- */
  async function loadList() {
    F.loading = true; F.err = ""; paintList();
    try {
      const [f, c, u] = await Promise.all([X.db.from("lesson_files").select("id,unit,lesson_idx,file_name,mime_type,storage_path,size_bytes,source").eq("mime_type", "application/pdf").order("unit").order("lesson_idx").order("sort_order"), X.db.from("pdf_watermark_configs").select("*"), X.db.from("course_units").select("course_id,title")]);
      if (f.error) throw f.error; if (c.error) throw c.error;
      F.files = (f.data || []).filter((r) => !F.only || F.only.includes(r.unit)); F.cfgs = {}; (c.data || []).forEach((r) => (F.cfgs[r.file_id] = r)); F.units = {}; ((u && u.data) || []).forEach((r) => (F.units[r.course_id] = r.title));
    } catch (e) { F.err = b("تعذّر تحميل ملفات PDF.", "Could not load the PDF files."); }
    F.loading = false; paintList();
  }
  function badge(r) { return !r ? `<span class="pw-st st-def">${b("افتراضي", "Default")}</span>` : r.approved ? `<span class="pw-st st-ok" title="${esc(fmtD(r.approved_at))}">${b("معتمد", "Approved")}</span>` : `<span class="pw-st st-dr">${b("مسودة (غير مفعّل)", "Draft (inactive)")}</span>`; }
  function paintList() {
    const l = host && host.isConnected ? host.querySelector("#pw-list") : null; if (!l) return;
    if (F.loading) { l.innerHTML = `<p class="sy-muted" aria-busy="true">${b("جارٍ التحميل…", "Loading…")}</p>`; return; }
    if (F.err) { l.innerHTML = `<div class="adm-empty sm" role="alert"><p>${esc(F.err)}</p><button type="button" class="btn btn-line sm" data-pw="reload">${b("إعادة المحاولة", "Retry")}</button></div>`; return; }
    if (!F.files.length) { l.innerHTML = `<div class="adm-empty sm">${ic("clipboard", 28)}<p>${b("لا توجد ملفات PDF في دروس هذه الدورة بعد. أرفق ملفًا من الدرس ← الملفات.", "No PDF files in this course yet. Attach one from a lesson → Files.")}</p></div>`; return; }
    l.innerHTML = `<div class="ov-tw"><table class="ov-tbl"><thead><tr><th>${b("الملف", "File")}</th><th>${b("الموقع", "Location")}</th><th>${b("الحالة", "Status")}</th><th>${b("آخر تحديث", "Last updated")}</th><th></th></tr></thead><tbody>${F.files.map((f) => { const r = F.cfgs[f.id]; return `<tr><td class="pn"><b dir="auto">${esc(f.file_name)}</b></td><td>${esc(unitName(f.unit))}<small>${b("الدرس ", "Lesson ")}${(f.lesson_idx || 0) + 1}</small></td><td>${badge(r)}</td><td>${r ? esc(fmtD(r.updated_at)) : "—"}</td><td><button type="button" class="btn btn-line sm" data-pw="edit" data-id="${esc(f.id)}">${b("ضبط العلامة", "Configure")}</button></td></tr>`; }).join("")}</tbody></table></div>`;
  }
  /* ضبط العلامة لملفات دورة واحدة (تبويب «الملفات» في إدارة الدورة)؛ units = معرّفات وحداتها */
  function mount(h, units) {
    host = h; if (!host) return; F.only = units || null; F.files = [];
    host.innerHTML = `<section class="sy-card pw"><div class="sy-ch"><h3>${b("موضع العلامة المائية على ملفات PDF", "Watermark placement on PDF files")}</h3><button type="button" class="btn btn-line sm" data-pw="reload">${ic("loop", 16)} ${b("تحديث", "Refresh")}</button></div>
      <p class="sy-muted">${b("تُختم ملفات PDF عند التنزيل ببريد المتدرب. لكل ملف موضعه المستقل. الملف بلا إعداد معتمد يستخدم الافتراضي: أسفل اليسار فوق صندوق الاسم والتوقيع مباشرة، خط 7.5pt رمادي فاتح بشفافية 70%، من الصفحة الثانية (الغلاف مستثنى). لا يُفعَّل أي موضع مخصّص قبل اعتمادك له.", "PDF files are stamped with the trainee's email on download. Each file has its own position. A file without an approved setting uses the default: bottom-left just above the name/signature box, 7.5pt light grey at 70% opacity, from page 2 (cover excluded). No custom position is active until you approve it.")}</p><div id="pw-list"></div></section>`;
    host.onclick = (e) => { const t = e.target.closest("[data-pw]"); if (!t) return; if (t.dataset.pw === "reload") loadList(); else if (t.dataset.pw === "edit") openEditor(F.files.find((f) => f.id === t.dataset.id)); };
    loadList();
  }
  /* مراقبة تسليم ملفات دورة واحدة (تحت ضبط العلامة) */
  function mountDelivery(host, units) {
    if (!host) return;
    host.innerHTML = `<section class="sy-card pw" id="pw-dl"><div class="sy-ch"><h3>${b("تسليم ملفات هذه الدورة (آخر 7 أيام)", "This course's file delivery (last 7 days)")}</h3></div><div id="pw-dlb" class="sy-muted">${b("جارٍ التحميل…", "Loading…")}</div></section>`;
    X.db.rpc("admin_file_delivery_summary_units", { p_units: units || [], p_days: 7 }).then((r) => { const el = host.querySelector("#pw-dlb"); if (!el) return; const d = r && (r.data !== undefined ? r.data : r); if (!d || !d.by_source) { el.textContent = b("تعذّر تحميل الملخص.", "Could not load the summary."); return; }
      el.innerHTML = (d.by_source.length ? `<div class="ov-tw"><table class="ov-tbl"><thead><tr><th>${b("المصدر", "Source")}</th><th>${b("الطلبات", "Requests")}</th><th>${b("ناجح", "OK")}</th><th>${b("فاشل", "Failed")}</th><th>${b("بعلامة مائية", "Watermarked")}</th><th>${b("متوسط الزمن (مل‌ث)", "Avg ms")}</th></tr></thead><tbody>${d.by_source.map((s) => `<tr><td>${esc(s.source === "gdrive" ? "Google Drive" : s.source === "supabase" ? "Supabase" : s.source)}</td><td>${X.N(s.total)}</td><td>${X.N(s.ok)}</td><td>${X.N(s.failed)}</td><td>${X.N(s.watermarked)}</td><td>${s.avg_ms == null ? "—" : X.N(s.avg_ms)}</td></tr>`).join("")}</tbody></table></div>` : `<p>${b("لا طلبات تنزيل خلال آخر 7 أيام.", "No downloads in the last 7 days.")}</p>`) + (d.errors.length ? `<p class="hint">${b("أسباب الفشل: ", "Failure reasons: ")}${d.errors.map((x) => esc(x.error_code || "?") + " (" + esc(x.source) + ") × " + X.N(x.n)).join(" · ")}</p>` : ""); }).catch(() => { const el = host.querySelector("#pw-dlb"); if (el) el.textContent = b("تعذّر تحميل الملخص.", "Could not load the summary."); });
  }

  /* ---------- المحرّر ---------- */
  const q = (s) => E.el.querySelector(s);
  async function openEditor(file) {
    if (!file || E) return;
    const el = document.createElement("div"); el.className = "pw-modal"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", b("ضبط العلامة المائية", "Configure watermark"));
    const row = F.cfgs[file.id] || null;
    E = { file, el, row, cfg: W().norm(row), doc: null, n: 0, page: 1, scale: 1, vw: 612, vh: 792, measure: null, tw: 0, v: null, actual: false, bytes: null, busy: false, token: 0, prev: document.activeElement };
    if (!row) E.cfg = W().norm(null);
    el.innerHTML = `<div class="pw-box"><header class="pw-h"><b dir="auto">${esc(file.file_name)}</b><span class="pw-pill" id="pw-state"></span><button type="button" class="btn btn-line sm" data-pe="close" aria-label="${b("إغلاق", "Close")}">✕</button></header>
      <div class="pw-body"><div class="pw-left"><div class="pw-stage" id="pw-stage"><canvas id="pw-cv"></canvas><div class="pw-zone" id="pw-zone"><span>${b("صندوق الاسم والتوقيع (تقديري)", "Name & signature box (estimate)")}</span></div><div class="pw-wm" id="pw-wm" tabindex="0" role="application" aria-label="${b("العلامة المائية: اسحبها أو استخدم الأسهم", "Watermark: drag it or use the arrow keys")}"></div><p class="pw-load" id="pw-load">${b("جارٍ تحميل الملف…", "Loading the file…")}</p></div>
        <div class="pw-nav"><button type="button" class="btn btn-line sm" data-pe="prev">‹</button><label>${b("الصفحة", "Page")} <input type="number" id="pw-pg" min="1" value="1"> / <span id="pw-n">—</span></label><button type="button" class="btn btn-line sm" data-pe="next">›</button><span class="sy-muted" id="pw-dim"></span><label class="pw-tg"><input type="checkbox" id="pw-actual"> ${b("معاينة الختم الفعلي", "Preview the real stamp")}</label></div><div class="pw-thumbs" id="pw-thumbs"></div></div>
        <div class="pw-right" id="pw-ctl"></div></div>
      <footer class="pw-f"><div id="pw-val" class="pw-val" role="status" aria-live="polite"></div><div class="pw-fb"><button type="button" class="btn btn-gold" data-pe="best">${b("الموضع المثالي", "Best position")}</button><button type="button" class="btn btn-line" data-pe="validate">${b("تحقق من التداخل", "Check overlap")}</button><button type="button" class="btn btn-line" data-pe="reset">${b("استعادة الافتراضي", "Reset to default")}</button><button type="button" class="btn btn-line" data-pe="draft">${b("حفظ كمسودة", "Save draft")}</button><button type="button" class="btn" data-pe="approve" disabled>${b("اعتماد وتفعيل", "Approve & activate")}</button></div></footer></div>`;
    document.body.appendChild(el); document.documentElement.classList.add("pw-lock"); E.el = el;
    el.addEventListener("click", onClick); el.addEventListener("input", onInput); el.addEventListener("change", onInput); el.addEventListener("keydown", onKey);
    const wm = q("#pw-wm"); wm.addEventListener("pointerdown", dragStart);
    ctl(); state(); q('[data-pe="close"]').focus();
    try {
      const [L, JS, meas] = await Promise.all([W().libPdf(), W().libJs(), W().measurer()]); E.measure = meas;
      E.bytes = await (await window.CLOUD.deliverBytes(file, true)).arrayBuffer(); E.doc = await JS.getDocument({ data: E.bytes.slice(0), isEvalSupported: false }).promise; E.n = E.doc.numPages;
      E.page = Math.min(Math.max(E.cfg.preview_page, 1), E.n); q("#pw-n").textContent = E.n; q("#pw-pg").max = E.n; q("#pw-load").hidden = true; await showPage(); thumbs();
    } catch (x) { q("#pw-load").textContent = b("تعذّر فتح الملف للمعاينة. تأكد أنه PDF سليم وغير محمي بكلمة مرور.", "Could not open the file for preview. Make sure it is a valid, non-password-protected PDF."); }
  }
  function close() { if (!E) return; E.token++; try { E.doc && E.doc.destroy(); } catch (e) { /* ignore */ } E.el.remove(); document.documentElement.classList.remove("pw-lock"); const p = E.prev; E = null; if (p && p.focus) p.focus(); }
  const state = () => { const r = E.row, s = q("#pw-state"); s.className = "pw-pill " + (!r ? "st-def" : r.approved ? "st-ok" : "st-dr"); s.textContent = !r ? b("افتراضي", "Default") : r.approved ? b("معتمد", "Approved") : b("مسودة", "Draft"); };
  function ctl() {
    const c = E.cfg, custom = c.mode === "custom", n = (id, lbl, v, min, max, step, dis) => `<label class="pw-fld"><span>${lbl}</span><input type="number" id="${id}" value="${v}" min="${min}" max="${max}" step="${step}" ${dis ? "disabled" : ""}></label>`;
    q("#pw-ctl").innerHTML = `<h4>${b("إعدادات الموضع", "Position settings")}</h4>
      <label class="pw-fld"><span>${b("نمط التموضع", "Positioning mode")}</span><select id="pc-mode"><option value="default" ${custom ? "" : "selected"}>${b("افتراضي: أسفل اليسار فوق الصندوق", "Default: bottom-left above the box")}</option><option value="custom" ${custom ? "selected" : ""}>${b("مخصّص (إحداثيات)", "Custom (coordinates)")}</option></select></label>
      <div class="pw-2">${n("pc-x", b("الموضع الأفقي X (%)", "Horizontal X (%)"), c.x_pct, 0, 100, 0.1, !custom)}${n("pc-y", b("الموضع الرأسي Y (% من الأسفل)", "Vertical Y (% from bottom)"), c.y_pct, 0, 100, 0.1, !custom)}</div>
      <div class="pw-2">${n("pc-box", b("ارتفاع صندوق الاسم والتوقيع (pt)", "Name/signature box height (pt)"), c.box_height_pt, 0, 400, 1)}${n("pc-gap", b("المسافة فوق الصندوق (pt)", "Distance above the box (pt)"), c.gap_pt, 0, 200, 0.5, custom)}</div>
      <div class="pw-2">${n("pc-fs", b("حجم الخط (pt)", "Font size (pt)"), c.font_size, 4, 40, 0.5)}<label class="pw-fld"><span>${b("لون الخط", "Font colour")}</span><input type="color" id="pc-col" value="${esc(c.color)}"></label></div>
      <label class="pw-fld"><span>${b("الشفافية (الظهور)", "Opacity")}: <b id="pc-opv">${Math.round(c.opacity * 100)}%</b></span><input type="range" id="pc-op" min="10" max="100" step="1" value="${Math.round(c.opacity * 100)}"></label>
      <div class="pw-2"><label class="pw-fld"><span>${b("محاذاة النص", "Text alignment")}</span><select id="pc-al"><option value="left" ${c.align === "left" ? "selected" : ""}>${b("يسار", "Left")}</option><option value="center" ${c.align === "center" ? "selected" : ""}>${b("وسط", "Center")}</option><option value="right" ${c.align === "right" ? "selected" : ""}>${b("يمين", "Right")}</option></select></label>${n("pc-mar", b("هامش الصفحة (pt)", "Page margin (pt)"), c.margin_pt, 0, 200, 1)}</div>
      <div class="pw-2">${n("pc-rot", b("الدوران (درجة)", "Rotation (°)"), c.rotation, -180, 180, 1)}${n("pc-pp", b("صفحة المعاينة", "Preview page"), c.preview_page, 1, 9999, 1)}</div>
      <label class="pw-fld"><span>${b("تدوير العلامة (اسحب الشريط)", "Rotate the watermark (drag the slider)")}</span><input type="range" id="pc-rotr" min="-180" max="180" step="1" value="${Math.round(c.rotation)}"></label>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">${[[0, b("أفقي", "Flat")], [45, "45°"], [-45, "−45°"], [90, b("عمودي", "Vertical")]].map(([v, t]) => `<button type="button" class="btn btn-line sm" data-pe="rot" data-v="${v}">${t}</button>`).join("")}</div>
      <label class="pw-tg"><input type="checkbox" id="pc-cov" ${c.exclude_cover ? "checked" : ""}> ${b("استثناء صفحة الغلاف (الأولى)", "Exclude the cover page (first)")}</label>
      <label class="pw-fld"><span>${b("صفحات أخرى مستثناة من الختم", "Other pages excluded from the stamp")}</span><input type="text" id="pc-xp" dir="ltr" maxlength="200" inputmode="numeric" placeholder="5, 8-10" value="${esc(c.exclude_pages || "")}"></label>
      <p class="sy-muted pw-hint">${b("أرقام صفحات تفصلها فواصل، والمدى بشرطة: مثل 5, 8-10 (تبدأ الصفحات من 1). لا تُختم هذه الصفحات عند تنزيل المتدرب.", "Comma-separated page numbers; ranges with a dash, e.g. 5, 8-10 (pages start at 1). These pages are not stamped on trainee downloads.")}</p>
      <p class="sy-muted pw-hint">${b("اسحب العلامة على المعاينة أو استخدم الأسهم (Shift = خطوة أكبر). تُطبَّق النسب على كل الصفحات بأحجامها واتجاهاتها المختلفة. المربع المتقطع في الأسفل هو صندوق الاسم والتوقيع؛ اضبط ارتفاعه ليطابق ملفك.", "Drag the watermark on the preview or use the arrow keys (Shift = bigger step). Percentages apply to every page whatever its size or orientation. The dashed box at the bottom is the name/signature box; set its height to match your file.")}</p>`;
  }
  function geom() { const c = E.cfg, tw = E.measure ? E.measure(SAMPLE, c.font_size) : 80; E.tw = tw; return { tw, pos: W().layout(c, E.vw, E.vh, tw) }; }
  function renderOverlay() {
    if (!E || !E.measure) return; const c = E.cfg, s = E.scale, { pos } = geom(), wm = q("#pw-wm"), zone = q("#pw-zone");
    wm.hidden = E.actual; wm.textContent = SAMPLE; wm.style.cssText = `left:${pos.x * s}px;top:${(E.vh - pos.y) * s - c.font_size * s * 0.8}px;font-size:${c.font_size * s}px;color:${c.color};opacity:${c.opacity};transform:rotate(${-c.rotation}deg);transform-origin:0 80%`;
    zone.style.height = c.box_height_pt * s + "px"; zone.hidden = E.actual;
  }
  async function showPage() {
    if (!E || !E.doc) return; const my = ++E.token, p = await E.doc.getPage(E.page), vp1 = p.getViewport({ scale: 1 }); E.vw = vp1.width; E.vh = vp1.height;
    const stage = q("#pw-stage"), mw = Math.min(stage.parentElement.clientWidth - 4 || 560, 640), sc = Math.min(mw / vp1.width, 700 / vp1.height); E.scale = sc;
    const vp = p.getViewport({ scale: sc }), cv = q("#pw-cv"), dpr = Math.min(window.devicePixelRatio || 1, 2); cv.width = Math.round(vp.width * dpr); cv.height = Math.round(vp.height * dpr); cv.style.width = vp.width + "px"; cv.style.height = vp.height + "px"; stage.style.width = vp.width + "px"; stage.style.height = vp.height + "px";
    const src = E.actual && E.stamped ? await (await W().libJs()).getDocument({ data: E.stamped.slice(0), isEvalSupported: false }).promise.then((d) => d.getPage(E.page)) : p;
    await src.render({ canvasContext: cv.getContext("2d"), viewport: src.getViewport({ scale: sc * dpr }) }).promise; if (my !== E.token) return;
    q("#pw-pg").value = E.page; q("#pw-dim").textContent = Math.round(E.vw) + "×" + Math.round(E.vh) + " pt · " + (E.vw > E.vh ? b("أفقية", "landscape") : b("عمودية", "portrait")) + (E.page === 1 && E.cfg.exclude_cover ? " · " + b("الغلاف: لا يُختم", "cover: not stamped") : W().parsePages(E.cfg.exclude_pages).has(E.page) ? " · " + b("مستثناة: لا تُختم", "excluded: not stamped") : "");
    renderOverlay();
  }
  async function thumbs() {
    const box = q("#pw-thumbs"); if (!box || !E.doc) return; const cnt = Math.min(E.n, 12); box.innerHTML = "";
    for (let i = 1; i <= cnt; i++) { const bt = document.createElement("button"); bt.type = "button"; bt.className = "pw-th"; bt.dataset.pe = "goto"; bt.dataset.p = i; bt.setAttribute("aria-label", b("الصفحة ", "Page ") + i); const cv = document.createElement("canvas"); bt.appendChild(cv); bt.insertAdjacentHTML("beforeend", `<i>${i}</i>`); box.appendChild(bt);
      try { const p = await E.doc.getPage(i), v = p.getViewport({ scale: 70 / Math.max(p.getViewport({ scale: 1 }).width, 1) }); cv.width = v.width; cv.height = v.height; await p.render({ canvasContext: cv.getContext("2d"), viewport: v }).promise; } catch (e) { /* ignore */ } if (!E) return; }
  }
  const goto = (p) => { if (!E || !E.doc) return; E.page = Math.max(1, Math.min(E.n, p)); E.stamped = E.actual ? E.stamped : null; showPage(); };

  /* ---------- تفاعل ---------- */
  function invalidate() { E.v = null; q("#pw-val").innerHTML = ""; q('[data-pe="approve"]').disabled = true; }
  function onInput(e) {
    const id = e.target.id; if (!id || !E) return;
    if (id === "pw-pg") { if (e.type === "change") goto(+e.target.value || 1); return; }
    if (id === "pw-actual") { E.actual = e.target.checked; actualPreview(); return; }
    if (id === "pw-rev" || !id.startsWith("pc-")) return;
    const c = E.cfg, v = e.target.type === "checkbox" ? e.target.checked : e.target.value, num = (min, max) => Math.max(min, Math.min(max, Number(v) || 0));
    switch (id) { case "pc-mode": c.mode = v; ctl(); break; case "pc-x": c.x_pct = num(0, 100); break; case "pc-y": c.y_pct = num(0, 100); break; case "pc-box": c.box_height_pt = num(0, 400); break; case "pc-gap": c.gap_pt = num(0, 200); break;
      case "pc-fs": c.font_size = num(4, 40); break; case "pc-col": c.color = v; break; case "pc-op": c.opacity = num(10, 100) / 100; q("#pc-opv").textContent = Math.round(c.opacity * 100) + "%"; break; case "pc-al": c.align = v; break; case "pc-mar": c.margin_pt = num(0, 200); break;
      case "pc-rot": c.rotation = num(-180, 180); q("#pc-rotr").value = c.rotation; break; case "pc-rotr": c.rotation = num(-180, 180); q("#pc-rot").value = c.rotation; break; case "pc-pp": c.preview_page = Math.max(1, Math.round(Number(v) || 1)); if (e.type === "change" && E.doc) goto(Math.min(c.preview_page, E.n)); break; case "pc-cov": c.exclude_cover = !!v; break; case "pc-xp": c.exclude_pages = String(v).replace(/[^0-9,\-]/g, "").slice(0, 200); if (e.type === "change") { e.target.value = c.exclude_pages; showPage(); } break; default: return; }
    E.stamped = null; if (E.actual) { E.actual = false; q("#pw-actual").checked = false; showPage(); } invalidate(); renderOverlay();
  }
  /* السحب: يحوّل موضع المؤشر إلى نسب من الصفحة (نقطة ارتكاز حسب المحاذاة) ويحوّل النمط إلى «مخصّص» */
  let drag = null;
  function anchorOf(pos) { const c = E.cfg; return { ax: c.align === "center" ? pos.x + E.tw / 2 : c.align === "right" ? pos.x + E.tw : pos.x, ay: pos.y }; }
  function dragStart(e) { if (!E || !E.measure) return; e.preventDefault(); const st = q("#pw-stage").getBoundingClientRect(), a = anchorOf(geom().pos); drag = { dx: (e.clientX - st.left) / E.scale - a.ax, dy: (E.vh - (e.clientY - st.top) / E.scale) - a.ay }; e.target.setPointerCapture && e.target.setPointerCapture(e.pointerId); const wm = q("#pw-wm"); wm.classList.add("drag"); wm.addEventListener("pointermove", dragMove); wm.addEventListener("pointerup", dragEnd); wm.addEventListener("pointercancel", dragEnd); }
  function dragMove(e) { if (!drag || !E) return; const st = q("#pw-stage").getBoundingClientRect(), X0 = (e.clientX - st.left) / E.scale - drag.dx, Y0 = E.vh - (e.clientY - st.top) / E.scale - drag.dy; setAnchor(X0, Y0); }
  function dragEnd() { const wm = q("#pw-wm"); drag = null; wm.classList.remove("drag"); wm.removeEventListener("pointermove", dragMove); wm.removeEventListener("pointerup", dragEnd); wm.removeEventListener("pointercancel", dragEnd); }
  function setAnchor(ax, ay) { const c = E.cfg, was = c.mode; c.mode = "custom"; c.x_pct = Math.round(Math.max(0, Math.min(100, ax / E.vw * 100)) * 100) / 100; c.y_pct = Math.round(Math.max(0, Math.min(100, ay / E.vh * 100)) * 100) / 100; if (was !== "custom") ctl(); else { q("#pc-x").value = c.x_pct; q("#pc-y").value = c.y_pct; } invalidate(); renderOverlay(); }
  function onKey(e) {
    if (e.key === "Escape") { if (E) close(); return; }
    if (e.target.id !== "pw-wm" || !/^Arrow/.test(e.key)) return; e.preventDefault();
    const st = e.shiftKey ? 2 : 0.25, a = anchorOf(geom().pos), dx = e.key === "ArrowLeft" ? -st : e.key === "ArrowRight" ? st : 0, dy = e.key === "ArrowUp" ? st : e.key === "ArrowDown" ? -st : 0;
    setAnchor(a.ax + dx * E.vw / 100, a.ay + dy * E.vh / 100);
  }
  async function actualPreview() {
    if (!E.actual) { showPage(); return; }
    try { E.stamped = await W().stamp(E.bytes.slice(0), Object.assign({}, E.cfg), SAMPLE); } catch (x) { E.actual = false; q("#pw-actual").checked = false; X.toast(b("تعذّر توليد المعاينة الفعلية.", "Could not generate the real preview."), true); }
    showPage();
  }

  /* ---------- التحقق قبل الاعتماد (لا تداخل مع المحتوى أو صندوق التوقيع) ---------- */
  async function validate() {
    if (!E || !E.doc || !E.measure || E.busy) return; E.busy = true; const out = q("#pw-val"), c = E.cfg, issues = [], warns = [], my = ++E.token; out.textContent = b("جارٍ فحص الصفحات…", "Checking pages…");
    const tw = E.measure(SAMPLE, c.font_size), idx = [], xp = W().parsePages(c.exclude_pages); for (let i = c.exclude_cover && E.n > 1 ? 2 : 1; i <= E.n; i++) if (!xp.has(i)) idx.push(i);
    const pick = idx.length > 80 ? idx.filter((_, k) => k % Math.ceil(idx.length / 80) === 0) : idx, hitPages = [], boxPages = [], farPages = [], clampPages = []; let min = 1e9;
    for (let k = 0; k < pick.length; k++) {
      const i = pick[k]; out.textContent = b("جارٍ فحص الصفحات… ", "Checking pages… ") + (k + 1) + "/" + pick.length;
      try {
        const p = await E.doc.getPage(i), v1 = p.getViewport({ scale: 1 }), vw = v1.width, vh = v1.height, pos = W().layout(c, vw, vh, tw), bb = W().bbox(c, pos.x, pos.y, tw);
        if (c.mode === "custom") { const ax = c.x_pct / 100 * vw, ay = c.y_pct / 100 * vh, ex = c.align === "center" ? ax - tw / 2 : c.align === "right" ? ax - tw : ax; if (Math.abs(ex - pos.x) > 0.5 || Math.abs(ay - pos.y) > 0.5) clampPages.push(i); }
        if (bb.y0 < c.box_height_pt - 0.01) boxPages.push(i); else { const d = bb.y0 - c.box_height_pt; min = Math.min(min, d); if (d > 24) farPages.push(i); }
        const s = 1.2, vp = p.getViewport({ scale: s }), cv = document.createElement("canvas"); cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height); const g = cv.getContext("2d", { willReadFrequently: true }); g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height);
        await p.render({ canvasContext: g, viewport: vp }).promise;
        const x0 = Math.max(0, Math.floor(bb.x0 * s) - 1), x1 = Math.min(cv.width, Math.ceil(bb.x1 * s) + 1), y0 = Math.max(0, Math.floor((vh - bb.y1) * s) - 1), y1 = Math.min(cv.height, Math.ceil((vh - bb.y0) * s) + 1);
        if (x1 > x0 && y1 > y0) { const d = g.getImageData(x0, y0, x1 - x0, y1 - y0).data; let dark = 0; for (let o = 0; o < d.length; o += 4) if (d[o] * 0.3 + d[o + 1] * 0.59 + d[o + 2] * 0.11 < 215) dark++; if (dark > 6) hitPages.push(i); }
      } catch (x) { warns.push(b("تعذّر فحص الصفحة ", "Could not check page ") + i); }
      if (my !== E.token) { E.busy = false; return; }
    }
    const list = (a) => a.slice(0, 12).join(", ") + (a.length > 12 ? "…" : "");
    if (boxPages.length) issues.push(b("العلامة تتقاطع مع منطقة الاسم والتوقيع في الصفحات: ", "The watermark intersects the name/signature box area on pages: ") + list(boxPages));
    if (hitPages.length) warns.push(b("تداخل محتمل مع محتوى الصفحة في: ", "Possible overlap with page content on: ") + list(hitPages));
    if (farPages.length) warns.push(b("العلامة تبعد أكثر من 24pt فوق الصندوق في: ", "The watermark sits more than 24pt above the box on: ") + list(farPages));
    if (clampPages.length) warns.push(b("حُصر الموضع داخل الهامش في: ", "Position was clamped inside the margin on: ") + list(clampPages));
    E.v = { ok: !issues.length, issues, warns, checked: pick.length, total: idx.length, gap: min === 1e9 ? null : Math.round(min * 10) / 10, rev: false }; E.busy = false; showVal();
  }
  /* ---------- الموضع المثالي: أقل تداخل مع محتوى الصفحات، فوق صندوق الاسم والتوقيع، والأقرب إلى أسفل اليسار ---------- */
  async function suggest() {
    if (!E || !E.doc || !E.measure || E.busy) return; E.busy = true; const out = q("#pw-val"), c = E.cfg, my = ++E.token;
    q('[data-pe="approve"]').disabled = true; E.v = null;
    const xp = W().parsePages(c.exclude_pages), idx = []; for (let i = c.exclude_cover && E.n > 1 ? 2 : 1; i <= E.n; i++) if (!xp.has(i)) idx.push(i);
    const step = Math.max(1, Math.ceil(idx.length / 24)), pick = idx.filter((_, k) => k % step === 0), pages = [], S = 0.8;
    for (let k = 0; k < pick.length; k++) {
      out.textContent = b("جارٍ البحث عن أفضل موضع… ", "Looking for the best position… ") + (k + 1) + "/" + pick.length;
      try {
        const p = await E.doc.getPage(pick[k]), v1 = p.getViewport({ scale: 1 }), vp = p.getViewport({ scale: S }), cv = document.createElement("canvas"); cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
        const g = cv.getContext("2d", { willReadFrequently: true }); g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); await p.render({ canvasContext: g, viewport: vp }).promise;
        const d = g.getImageData(0, 0, cv.width, cv.height).data, w = cv.width, h = cv.height, sum = new Uint32Array((w + 1) * (h + 1));
        /* جدول تراكمي للبكسلات غير الفاتحة: عدّ أي مستطيل بأربع قراءات */
        for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { const o = (y * w + x) * 4; if (d[o] * 0.3 + d[o + 1] * 0.59 + d[o + 2] * 0.11 < 215) row++; sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row; } }
        pages.push({ vw: v1.width, vh: v1.height, w, h, sum });
      } catch (x) { /* صفحة تعذّر رسمها تُتجاهل */ }
      if (my !== E.token) { E.busy = false; return; }
    }
    E.busy = false;
    if (!pages.length) { out.textContent = b("تعذّر فحص الصفحات.", "Could not check the pages."); return; }
    const tw = E.measure(SAMPLE, c.font_size), ref = pages[0];
    let best = null;
    for (const align of ["left", "center", "right"]) {
      const x_pct = align === "center" ? 50 : align === "right" ? 100 - c.margin_pt / ref.vw * 100 : c.margin_pt / ref.vw * 100;
      const base = Object.assign({}, c, { mode: "custom", align, x_pct, y_pct: 50 }), p0 = W().layout(base, ref.vw, ref.vh, tw), drop = 0.5 * ref.vh - W().bbox(base, p0.x, p0.y, tw).y0;
      for (let y0 = c.box_height_pt + c.gap_pt; y0 < ref.vh - c.font_size - 4; y0 += Math.max(3, ref.vh * 0.01)) {
        const cand = Object.assign(base, { y_pct: Math.round((y0 + drop) / ref.vh * 10000) / 100, x_pct: Math.round(x_pct * 100) / 100 });
        let hits = 0, ink = 0, bad = false;
        for (const pg of pages) {
          const pos = W().layout(cand, pg.vw, pg.vh, tw), bb = W().bbox(cand, pos.x, pos.y, tw);
          if (bb.y0 < c.box_height_pt - 0.01) { bad = true; break; }
          const x0 = Math.max(0, Math.floor(bb.x0 * S)), x1 = Math.min(pg.w, Math.ceil(bb.x1 * S)), t = Math.max(0, Math.floor((pg.vh - bb.y1) * S)), u = Math.min(pg.h, Math.ceil((pg.vh - bb.y0) * S)), W1 = pg.w + 1;
          if (x1 <= x0 || u <= t) continue;
          const n = pg.sum[u * W1 + x1] - pg.sum[t * W1 + x1] - pg.sum[u * W1 + x0] + pg.sum[t * W1 + x0];
          if (n > 4) hits++; ink += n / ((x1 - x0) * (u - t));
        }
        if (bad) continue;
        const score = hits / pages.length * 1000 + ink / pages.length * 200 + (y0 - c.box_height_pt) / ref.vh * 20 + (align === "left" ? 0 : align === "right" ? 1 : 2);
        if (!best || score < best.score) best = { score, hits, align, x_pct: cand.x_pct, y_pct: cand.y_pct };
      }
    }
    if (!best) { out.textContent = b("لا يوجد موضع فوق صندوق الاسم والتوقيع؛ قلّل ارتفاع الصندوق أو حجم الخط.", "No room above the name/signature box; reduce the box height or font size."); return; }
    Object.assign(c, { mode: "custom", align: best.align, x_pct: best.x_pct, y_pct: best.y_pct });
    E.stamped = null; if (E.actual) { E.actual = false; q("#pw-actual").checked = false; showPage(); } ctl(); invalidate(); renderOverlay();
    X.toast(best.hits ? b("اخترت أقل المواضع تداخلًا؛ راجع التنبيهات.", "Picked the position with the least overlap; check the notices.") : b("وُجد موضع خالٍ من المحتوى.", "Found a clear position."));
    await validate();
  }

  function showVal() {
    const v = E.v, out = q("#pw-val"), ap = q('[data-pe="approve"]'); if (!v) { out.innerHTML = ""; ap.disabled = true; return; }
    const head = `<b>${v.ok && !v.warns.length ? "✓ " + b("لا تداخل: العلامة فوق صندوق الاسم والتوقيع مباشرة ولا تمسّ المحتوى.", "No overlap: the watermark sits right above the name/signature box and touches no content.") : v.ok ? b("لا تقاطع مع الصندوق، مع تنبيهات:", "No collision with the box, with notices:") : b("لا يمكن الاعتماد:", "Cannot approve:")}</b> <small>(${v.checked}/${v.total} ${b("صفحة مفحوصة", "pages checked")}${v.gap != null ? " · " + b("المسافة فوق الصندوق ", "gap above box ") + v.gap + "pt" : ""})</small>`;
    out.innerHTML = `<div class="pw-vr ${v.ok && !v.warns.length ? "ok" : v.ok ? "wn" : "er"}">${head}${v.issues.map((t) => `<p class="er">✕ ${esc(t)}</p>`).join("")}${v.warns.map((t) => `<p class="wn">! ${esc(t)}</p>`).join("")}${v.ok && v.warns.length ? `<label class="pw-tg"><input type="checkbox" id="pw-rev" ${v.rev ? "checked" : ""}> ${b("راجعت التنبيهات في المعاينة وأؤكد صلاحية الموضع", "I reviewed the notices in the preview and confirm the position")}</label>` : ""}</div>`;
    const r = out.querySelector("#pw-rev"); if (r) r.onchange = () => { v.rev = r.checked; showVal(); };
    ap.disabled = !(v.ok && (!v.warns.length || v.rev));
  }

  /* ---------- حفظ / اعتماد / استعادة ---------- */
  async function save(approve) {
    if (!E || E.busy) return; const c = E.cfg;
    if (approve && !(E.v && E.v.ok)) return X.toast(b("شغّل «تحقق من التداخل» أولًا.", "Run \"Check overlap\" first."), true);
    if (!approve && E.row && E.row.approved && !confirm(b("الحفظ كمسودة يلغي الإعداد المعتمد الحالي وتُطبَّق الإعدادات الافتراضية للمتدربين حتى تعتمد من جديد. متابعة؟", "Saving as a draft deactivates the currently approved setting; trainees get the defaults until you approve again. Continue?"))) return;
    E.busy = true; document.querySelectorAll(".pw-fb .btn").forEach((x) => (x.disabled = true));
    try {
      const body = Object.assign({}, c, { file_id: E.file.id, approve: !!approve, ref_width_pt: Math.round(E.vw * 100) / 100, ref_height_pt: Math.round(E.vh * 100) / 100, preview_page: Math.max(1, Math.round(c.preview_page)) });
      const { data, error } = await X.db.rpc("admin_pdf_watermark_save", { p: body }); if (error) throw error;
      E.row = data; F.cfgs[E.file.id] = data; state(); paintList(); X.toast(approve ? b("تم الاعتماد: الإعداد فعّال الآن لتنزيلات المتدربين.", "Approved: the setting is now active for trainee downloads.") : b("حُفظت المسودة (غير مفعّلة).", "Draft saved (inactive)."));
    } catch (x) { X.toast(b("تعذّر الحفظ: ", "Could not save: ") + ((x && x.message) || ""), true); }
    E.busy = false; document.querySelectorAll(".pw-fb .btn").forEach((x) => (x.disabled = false)); showVal();
  }
  async function reset() {
    if (!E) return; if (E.row) { if (!confirm(b("حذف الإعداد المخصّص لهذا الملف والعودة للافتراضي؟", "Delete this file's custom setting and return to the default?"))) return; const { error } = await X.db.rpc("admin_pdf_watermark_reset", { p_file: E.file.id }); if (error) return X.toast(b("تعذّر الحذف.", "Could not delete."), true); delete F.cfgs[E.file.id]; E.row = null; state(); paintList(); }
    E.cfg = W().norm(null); E.stamped = null; ctl(); invalidate(); showPage();
  }
  function onClick(e) {
    const t = e.target.closest("[data-pe]"); if (!t) return; const a = t.dataset.pe;
    if (a === "rot") { q("#pc-rot").value = t.dataset.v; onInput({ target: q("#pc-rot"), type: "change" }); return; }
    if (a === "close") close(); else if (a === "prev") goto(E.page - 1); else if (a === "next") goto(E.page + 1); else if (a === "goto") goto(+t.dataset.p);
    else if (a === "best") suggest(); else if (a === "validate") validate(); else if (a === "draft") save(false); else if (a === "approve") save(true); else if (a === "reset") reset();
  }
  window.APDFWM = { init(ctx) { X = ctx; }, mount, mountDelivery, _test: { get E() { return E; } } };
})();
