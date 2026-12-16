/* إدارة التغذية الراجعة (إدارة النظام): توصيات المتدربين لتحسين الدورات، مرتّبة لكل دورة، مع الرد على صاحب التوصية
   ووضع ردّ فعل (إيموجي) وتحديد الحالة. */
(function () {
  "use strict";
  let X = null, H = null, root = null;
  const R = { rows: null, err: "", loading: false, prog: "all", st: "all", busy: "", open: null };
  const b = (...a) => X.b(...a), esc = (s) => X.esc(s), N = (n) => X.N(n);
  const EMO = { like: ["👍", "أعجبني", "Like"], heart: ["❤️", "حب", "Love"], clap: ["👏", "تشجيع", "Applause"], idea: ["💡", "فكرة مفيدة", "Helpful idea"], star: ["🌟", "ممتاز", "Excellent"], pray: ["🙏", "شكرًا", "Thanks"] };
  const ST = { new: ["جديدة", "New"], reviewing: ["قيد المراجعة", "Reviewing"], done: ["تم الأخذ بها", "Done"] };
  const pname = (id) => (window.REVIEWS ? window.REVIEWS.pname(id) : id);
  const fdt = (d) => { try { return new Date(d).toLocaleDateString("en-GB"); } catch (e) { return ""; } };

  async function load() {
    R.loading = true; R.err = ""; paint();
    try { R.rows = await H.rpcv("admin_course_feedback"); } catch (e) { R.err = H.err(e); }
    R.loading = false; paint();
  }
  function card(f) {
    const open = R.open === f.id, busy = R.busy === f.id;
    return `<article class="afb-c st-${esc(f.status)}" data-fid="${esc(f.id)}"><header class="afb-h"><div><b>${esc(f.full_name || "—")}</b> <small dir="ltr">${esc(f.email || "")}</small></div><small>${esc(fdt(f.created_at))}</small></header>
      <p class="afb-b" dir="auto">${esc(f.body)}</p>
      <div class="afb-row"><div class="afb-emo" role="group" aria-label="${b("ردّ فعل", "Reaction")}">${Object.entries(EMO).map(([k, v]) => `<button type="button" class="afb-e ${f.reaction === k ? "on" : ""}" data-emo="${k}" aria-pressed="${f.reaction === k}" title="${esc(b(v[1], v[2]))}" aria-label="${esc(b(v[1], v[2]))}" ${busy ? "disabled" : ""}>${v[0]}</button>`).join("")}</div>
        <label class="afb-sl"><span>${b("الحالة", "Status")}</span><select data-stsel ${busy ? "disabled" : ""}>${Object.entries(ST).map(([k, v]) => `<option value="${k}" ${f.status === k ? "selected" : ""}>${b(v[0], v[1])}</option>`).join("")}</select></label></div>
      ${f.reply && !open ? `<div class="afb-rp"><b>${b("ردّك", "Your reply")}</b><p dir="auto">${esc(f.reply)}</p><button type="button" class="btn btn-line sm" data-edit="1">${b("تعديل الرد", "Edit reply")}</button></div>` : `<div class="afb-rf"><textarea maxlength="1500" rows="2" placeholder="${esc(b("اكتب ردًا على المتدرب…", "Write a reply to the learner…"))}" aria-label="${b("الرد", "Reply")}">${esc(f.reply || "")}</textarea><button type="button" class="btn sm" data-save="1" ${busy ? "disabled" : ""}>${b("حفظ الرد", "Save reply")}</button></div>`}</article>`;
  }
  function body() {
    if (R.loading && !R.rows) return H.loading();
    if (R.err) return H.errBox(R.err, "load");
    const all = R.rows || [], ids = [...new Set([...(window.PROGRAMS || []).map((p) => p.id), ...all.map((f) => f.program_id)])];
    const cnt = (id) => all.filter((f) => (id === "all" || f.program_id === id)), newN = (id) => cnt(id).filter((f) => f.status === "new").length;
    const rows = all.filter((f) => (R.prog === "all" || f.program_id === R.prog) && (R.st === "all" || f.status === R.st));
    const chips = [["all", b("كل الدورات", "All courses")], ...ids.map((id) => [id, pname(id)])].map(([id, l]) => `<button type="button" class="afb-ch ${R.prog === id ? "on" : ""}" data-fp="${esc(id)}">${esc(l)} <em>${N(cnt(id).length)}</em>${newN(id) ? `<i class="afb-new" title="${b("جديدة", "New")}">${N(newN(id))}</i>` : ""}</button>`).join("");
    const sts = [["all", b("الكل", "All")], ...Object.entries(ST).map(([k, v]) => [k, b(v[0], v[1])])].map(([k, l]) => `<button type="button" class="${R.st === k ? "on" : ""}" data-fs="${k}">${l}</button>`).join("");
    return `<div class="afb-chips" role="group" aria-label="${b("الدورات", "Courses")}">${chips}</div><div class="adm-tabs" role="group" aria-label="${b("الحالة", "Status")}">${sts}</div>
      ${rows.length ? `<div class="afb-list">${rows.map(card).join("")}</div>` : `<p class="an-note">${b("لا توصيات في هذا العرض.", "No feedback in this view.")}</p>`}`;
  }
  function paint() { const el = root && root.querySelector("#afb-body"); if (el) el.innerHTML = body(); }
  function view(o) {
    const emb = !!(o && o.embedded);
    return `<header class="adm-head${emb ? " sy-emb" : ""}"><div>${emb ? "" : `<h1>${b("إدارة التغذية الراجعة", "Feedback Management")}</h1>`}<p>${b("توصيات ونصائح المتدربين لتحسين دوراتهم، منظّمة لكل دورة. ردّ على صاحب التوصية وضع عليها ردّ فعل، ويصله ذلك في لوحته.", "Learners' suggestions for improving their courses, organised per course. Reply to the author and add a reaction; they see it in their dashboard.")}</p></div><button type="button" class="btn btn-line sm" data-sy="load">${b("تحديث", "Refresh")}</button></header><section class="sy-card" id="afb-body">${body()}</section>`;
  }
  async function save(id, patch) {
    const f = (R.rows || []).find((x) => x.id === id); if (!f) return;
    const next = Object.assign({ reply: f.reply || null, reaction: f.reaction || null, status: f.status }, patch);
    R.busy = id; paint();
    try {
      await H.rpcv("admin_respond_feedback", { p_id: id, p_reply: next.reply, p_reaction: next.reaction, p_status: next.status });
      Object.assign(f, { reply: next.reply, reaction: next.reaction, status: next.status }); if (patch.reply !== undefined) R.open = null;
      X.toast(b("تم الحفظ.", "Saved."));
    } catch (e) { X.toast(H.err(e), true); }
    R.busy = ""; paint();
  }
  function wire(el) {
    root = el; if (!R.rows && !R.loading) load(); else paint();
    el.addEventListener("click", (e) => {
      if (e.target.closest("[data-sy='load']")) { load(); return; }
      const p = e.target.closest("[data-fp]"); if (p) { R.prog = p.dataset.fp; paint(); return; }
      const s = e.target.closest("[data-fs]"); if (s) { R.st = s.dataset.fs; paint(); return; }
      const c = e.target.closest("[data-fid]"); if (!c) return; const id = c.dataset.fid, f = (R.rows || []).find((x) => x.id === id);
      const em = e.target.closest("[data-emo]"); if (em) { save(id, { reaction: f && f.reaction === em.dataset.emo ? null : em.dataset.emo }); return; }
      if (e.target.closest("[data-edit]")) { R.open = id; paint(); return; }
      if (e.target.closest("[data-save]")) save(id, { reply: c.querySelector("textarea").value });
    });
    el.addEventListener("change", (e) => { const t = e.target.closest("[data-stsel]"), c = t && t.closest("[data-fid]"); if (c) save(c.dataset.fid, { status: t.value }); });
  }
  window.AFEEDBACK = { init(ctx, h) { X = ctx; H = h; }, view, wire };
})();
