/* إدارة تقييمات الدورات (إدارة النظام): عرض كل التقييمات وإظهار/إخفاء أي تقييم من الصفحة الرئيسية. */
(function () {
  "use strict";
  let X = null, H = null, root = null;
  const R = { rows: null, err: "", loading: false, f: "all", busy: "" };
  const b = (...a) => X.b(...a), esc = (s) => X.esc(s), N = (n) => X.N(n);
  const pname = (id) => (window.REVIEWS ? window.REVIEWS.pname(id) : id);
  const stars = (n) => (window.REVIEWS ? window.REVIEWS.stars(n) : String(n));

  async function load() {
    R.loading = true; R.err = ""; paint();
    try { R.rows = await H.rpcv("admin_course_reviews"); } catch (e) { R.err = H.err(e); }
    R.loading = false; paint();
  }
  function body() {
    if (R.loading && !R.rows) return H.loading();
    if (R.err) return H.errBox(R.err, "load");
    const all = R.rows || [], vis = all.filter((r) => r.visible), avg = all.length ? (all.reduce((a, r) => a + r.rating, 0) / all.length).toFixed(1) : "—";
    const rows = all.filter((r) => R.f === "all" || (R.f === "visible" ? r.visible : !r.visible));
    const tabs = [["all", b("الكل", "All"), all.length], ["visible", b("ظاهرة", "Visible"), vis.length], ["hidden", b("مخفية", "Hidden"), all.length - vis.length]];
    return `<div class="an-nums"><div><b>${N(all.length)}</b><small>${b("تقييم", "Reviews")}</small></div><div><b>${avg}</b><small>${b("المتوسط", "Average")}</small></div><div><b>${N(vis.length)}</b><small>${b("ظاهر في الرئيسية", "Shown on Home")}</small></div></div>
      <div class="adm-tabs" role="group" aria-label="${b("تصفية", "Filter")}">${tabs.map(([k, l, n]) => `<button type="button" class="${R.f === k ? "on" : ""}" data-rf="${k}">${l} (${N(n)})</button>`).join("")}</div>
      ${rows.length ? `<div class="an-tw"><table class="an-tb"><thead><tr><th>${b("المتدرب", "Learner")}</th><th>${b("الدورة", "Course")}</th><th>${b("التقييم", "Rating")}</th><th>${b("التعليق", "Comment")}</th><th>${b("التاريخ", "Date")}</th><th>${b("الصفحة الرئيسية", "Home page")}</th></tr></thead><tbody>${rows.map((r) => `<tr><td><b>${esc(r.full_name || "—")}</b><br><small dir="ltr">${esc(r.email || "")}</small></td><td>${esc(pname(r.program_id))}</td><td>${stars(r.rating)}</td><td class="crv-ac" dir="auto">${r.comment ? esc(r.comment) : `<span class="sy-muted">${b("بلا تعليق (لا يظهر)", "No comment (not shown)")}</span>`}</td><td>${esc(new Date(r.updated_at || r.created_at).toLocaleDateString("en-GB"))}</td><td><button type="button" class="btn ${r.visible ? "btn-line" : ""} sm" data-rid="${esc(r.id)}" data-show="${r.visible ? "0" : "1"}" ${R.busy === r.id || !r.comment ? "disabled" : ""}>${r.visible ? b("إخفاء", "Hide") : b("إظهار", "Show")}</button></td></tr>`).join("")}</tbody></table></div>` : `<p class="an-note">${b("لا توجد تقييمات في هذا العرض.", "No reviews in this view.")}</p>`}`;
  }
  function paint() { const el = root && root.querySelector("#rvw-body"); if (el) el.innerHTML = body(); }
  function view(o) {
    const emb = !!(o && o.embedded);
    return `<header class="adm-head${emb ? " sy-emb" : ""}"><div>${emb ? "" : `<h1>${b("تقييمات الدورات", "Course Reviews")}</h1>`}<p>${b("آراء المتدربين في دوراتهم. أظهِر ما تريد عرضه في الصفحة الرئيسية وأخفِ البقية. أي تعديل من المتدرب على تعليقه يخفيه حتى تراجعه.", "Learners' reviews of their courses. Show the ones you want on the home page and hide the rest. A learner editing a comment hides it again until you review it.")}</p></div><button type="button" class="btn btn-line sm" data-sy="load">${b("تحديث", "Refresh")}</button></header><section class="sy-card" id="rvw-body">${body()}</section>`;
  }
  async function toggle(id, show) {
    R.busy = id; paint();
    try { await H.rpcv("admin_set_review_visible", { p_id: id, p_visible: show }); const r = (R.rows || []).find((x) => x.id === id); if (r) r.visible = show; X.toast(show ? b("ظهر التقييم في الصفحة الرئيسية.", "Review is now shown on the home page.") : b("أُخفي التقييم من الصفحة الرئيسية.", "Review hidden from the home page.")); }
    catch (e) { X.toast(H.err(e), true); }
    R.busy = ""; paint();
  }
  function wire(el) {
    root = el; if (!R.rows && !R.loading) load(); else paint();
    el.addEventListener("click", (e) => {
      const f = e.target.closest("[data-rf]"); if (f) { R.f = f.dataset.rf; paint(); return; }
      if (e.target.closest("[data-sy='load']")) { load(); return; }
      const t = e.target.closest("[data-rid]"); if (t && !t.disabled) toggle(t.dataset.rid, t.dataset.show === "1");
    });
  }
  window.AREVIEWS = { init(ctx, h) { X = ctx; H = h; }, view, wire };
})();
