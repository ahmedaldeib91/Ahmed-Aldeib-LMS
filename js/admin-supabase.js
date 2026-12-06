/* إدارة النظام ← Supabase: الاستهلاك (قاعدة البيانات/التخزين/المستخدمون) مقابل الحصص، ورفع حدود رفع الملفات لكل Bucket.
   الأرقام حقيقية من admin_supabase_usage(). حصص الخطة تُحرَّر هنا (لا يمكن قراءة خطة Supabase من القاعدة)؛ استهلاك النقل (Egress) والدوال من لوحة Supabase. */
(function () {
  "use strict";
  let X = null, H = null, root = null;
  const S = { d: null, err: "", busy: false, msg: "" };
  const b = (...a) => X.b(...a), esc = (s) => X.esc(s), N = (n) => X.N(n);
  const MB = 1048576, GB = 1073741824;
  const bytes = (n) => { n = Number(n); if (!isFinite(n)) return "—"; const u = ["B", "KB", "MB", "GB", "TB"]; let i = 0; while (n >= 1024 && i < 4) { n /= 1024; i++; } return (i ? n.toFixed(i > 1 ? 2 : 1) : n) + " " + u[i]; };
  const PLANS = { free: "Free", pro: "Pro", team: "Team", enterprise: "Enterprise", custom: "Custom" };
  const DEF = { free: { db_bytes: 500 * MB, storage_bytes: GB, mau: 50000, egress_bytes: 5 * GB, fn_invocations: 500000 }, pro: { db_bytes: 8 * GB, storage_bytes: 100 * GB, mau: 100000, egress_bytes: 250 * GB, fn_invocations: 2000000 } };

  function meter(label, used, total, fmt) {
    const has = total > 0, pct = has ? Math.min(100, used / total * 100) : 0, left = has ? Math.max(0, total - used) : null;
    const col = pct >= 90 ? "#d33" : pct >= 70 ? "#e0a100" : "#1a9e5c";
    return `<div class="sy-card" style="margin:0"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><b>${label}</b><span class="sy-muted">${has ? N(Math.round(pct * 10) / 10) + "%" : "—"}</span></div>
      <div style="height:10px;background:rgba(128,128,128,.2);border-radius:6px;overflow:hidden;margin:10px 0"><div style="height:100%;width:${pct}%;background:${col}"></div></div>
      <div class="sy-muted" style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><span>${b("المستخدم", "Used")}: <b>${fmt(used)}</b></span><span>${b("الإجمالي", "Total")}: <b>${has ? fmt(total) : "—"}</b></span><span>${b("المتبقي", "Left")}: <b>${has ? fmt(left) : "—"}</b></span></div></div>`;
  }

  function html() {
    const d = S.d;
    if (S.err) return H.errBox ? H.errBox(S.err, "sb-reload") : `<div class="adm-empty">${esc(S.err)}</div>`;
    if (!d) return `<div class="adm-load" aria-busy="true"><span class="spin"></span> ${b("جارٍ التحميل…", "Loading…")}</div>`;
    const q = (d.quota && d.quota.quotas) || DEF.free, plan = (d.quota && d.quota.plan) || "free";
    const stor = (d.buckets || []).reduce((a, x) => a + Number(x.bytes || 0), 0);
    const nf = (d.buckets || []).reduce((a, x) => a + Number(x.files || 0), 0);
    const rows = (d.buckets || []).map((x) => `<tr><td><b>${esc(x.id)}</b>${x.public ? ` <span class="sy-muted">(${b("عام", "public")})</span>` : ""}</td><td>${N(x.files)}</td><td>${bytes(x.bytes)}</td><td>${x.limit ? bytes(x.limit) : b("بلا حد خاص", "No bucket cap")}</td>
      <td><span style="display:inline-flex;gap:6px;align-items:center"><input type="number" min="1" max="5120" step="1" value="${x.limit ? Math.round(x.limit / MB) : ""}" placeholder="MB" data-sbl="${esc(x.id)}" style="width:90px" aria-label="MB"> <button type="button" class="btn btn-line sm" data-sbset="${esc(x.id)}">${b("حفظ الحد", "Save limit")}</button></span></td></tr>`).join("");
    const trs = (d.tables || []).map((t) => `<tr><td>${esc(t.name)}</td><td>${N(t.rows)}</td><td>${bytes(t.bytes)}</td></tr>`).join("");
    const qi = (k, lbl, unit, div) => `<label style="display:flex;flex-direction:column;gap:4px">${lbl}<input type="number" min="0" step="any" data-sbq="${k}" value="${q[k] != null ? +(q[k] / div).toFixed(3) : ""}"> <span class="sy-muted">${unit}</span></label>`;
    return `${S.msg ? `<div class="sy-card" role="status" style="margin-bottom:12px">${esc(S.msg)}</div>` : ""}
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px">
        ${meter(b("قاعدة البيانات", "Database"), d.db_size_bytes, q.db_bytes, bytes)}
        ${meter(b("التخزين (الملفات)", "File storage"), stor, q.storage_bytes, bytes)}
        ${meter(b("المستخدمون النشطون (30 يومًا)", "Active users (30d)"), d.auth_active_30d, q.mau, (v) => N(v))}
      </div>
      <section class="sy-card" style="margin-top:14px"><h2>${b("ملخص", "Summary")}</h2>
        <p class="sy-muted">${b("إجمالي المستخدمين المسجّلين", "Registered users")}: <b>${N(d.auth_users)}</b> · ${b("جلسات حيّة", "Live sessions")}: <b>${N(d.sessions_live)}</b> · ${b("ملفات التخزين", "Stored files")}: <b>${N(nf)}</b> · ${b("الخطة المُدخلة", "Plan")}: <b>${PLANS[plan] || esc(plan)}</b></p>
        <p class="sy-muted" style="direction:ltr;text-align:start">${esc(String(d.version || "").slice(0, 80))}</p>
        <p class="sy-muted">${b("آخر تحديث", "Updated")}: ${H.dt(d.at)}</p></section>
      <section class="sy-card" style="margin-top:14px"><h2>${b("حدود رفع الملفات (Buckets)", "Upload limits (buckets)")}</h2>
        <div style="overflow-x:auto"><table class="adm-table"><thead><tr><th>Bucket</th><th>${b("ملفات", "Files")}</th><th>${b("الحجم", "Size")}</th><th>${b("الحد الحالي", "Current limit")}</th><th>${b("تغيير (ميجابايت)", "Change (MB)")}</th></tr></thead><tbody>${rows}</tbody></table></div>
        <p class="sy-muted">${b("تعديل «lesson-files» يحدّث قيد قاعدة البيانات أيضًا. ملاحظة: لدى Supabase حدّ عام للمشروع (Free = 50 ميجابايت للملف الواحد) يتجاوز حد الـBucket؛ لرفعه افتح Dashboard ← Storage ← Settings (يتطلب خطة Pro).", "Editing “lesson-files” also updates the DB constraint. Note: Supabase has a project-wide cap (Free = 50 MB per file) that overrides the bucket limit; raise it in Dashboard → Storage → Settings (needs Pro).")}</p></section>
      <section class="sy-card" style="margin-top:14px"><h2>${b("أكبر الجداول", "Largest tables")}</h2><div style="overflow-x:auto"><table class="adm-table"><thead><tr><th>${b("الجدول", "Table")}</th><th>${b("الصفوف", "Rows")}</th><th>${b("الحجم", "Size")}</th></tr></thead><tbody>${trs}</tbody></table></div></section>
      <section class="sy-card" style="margin-top:14px"><h2>${b("حصص الخطة (للحساب)", "Plan quotas (for calculation)")}</h2>
        <p class="sy-muted">${b("Supabase لا يتيح قراءة خطتك من قاعدة البيانات، فأدخل حصصك هنا ليُحسب المتبقي. النقل (Egress) واستدعاءات الدوال يُعرضان في Dashboard ← Settings ← Usage.", "Supabase doesn't expose your plan to the database; enter your quotas so the remainder is computed. Egress and function invocations live in Dashboard → Settings → Usage.")}</p>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin:10px 0">
          <label style="display:flex;flex-direction:column;gap:4px">${b("الخطة", "Plan")}<select id="sb-plan">${Object.keys(PLANS).map((k) => `<option value="${k}" ${k === plan ? "selected" : ""}>${PLANS[k]}</option>`).join("")}</select></label>
          ${qi("db_bytes", b("قاعدة البيانات", "Database"), "GB", GB)}${qi("storage_bytes", b("التخزين", "Storage"), "GB", GB)}${qi("mau", b("مستخدمون نشطون شهريًا", "MAU"), b("مستخدم", "users"), 1)}${qi("egress_bytes", b("النقل", "Egress"), "GB", GB)}${qi("fn_invocations", b("استدعاءات الدوال", "Function calls"), b("استدعاء", "calls"), 1)}</div>
        <button type="button" class="btn btn-primary" id="sb-saveq">${b("حفظ الحصص", "Save quotas")}</button>
        <button type="button" class="btn btn-line" id="sb-reload" style="margin-inline-start:8px">${H.sic("refresh", 15)} ${b("تحديث الأرقام", "Refresh")}</button>
        <a class="btn btn-line" style="margin-inline-start:8px" href="https://supabase.com/dashboard/project/nniixkrejckzifrxyupm/settings/billing/usage" target="_blank" rel="noopener">${b("الاستهلاك الكامل في Supabase ↗", "Full usage in Supabase ↗")}</a></section>`;
  }

  async function load() {
    S.err = ""; try { S.d = await H.rpcv("admin_supabase_usage"); } catch (e) { S.err = H.err(e); }
    draw();
  }
  function draw() { if (root) { const el = root.querySelector("#sb-body"); if (el) el.innerHTML = html(); } }

  async function onClick(e) {
    const t = e.target.closest("button,[data-sy]"); if (!t || S.busy) return;
    try {
      if (t.id === "sb-reload" || t.dataset.sy === "sb-reload") { S.d = null; S.msg = ""; draw(); return load(); }
      if (t.dataset.sbset) {
        const mb = Number(root.querySelector(`[data-sbl="${t.dataset.sbset}"]`).value);
        if (!(mb >= 1 && mb <= 5120)) { S.msg = b("أدخل قيمة بين 1 و5120 ميجابايت.", "Enter a value between 1 and 5120 MB."); return draw(); }
        S.busy = true; await H.rpcv("admin_set_bucket_limit", { p_bucket: t.dataset.sbset, p_bytes: Math.round(mb * MB) });
        S.msg = b("تم تحديث الحد.", "Limit updated."); S.busy = false; return load();
      }
      if (t.id === "sb-saveq") {
        const q = {}; root.querySelectorAll("[data-sbq]").forEach((i) => { const m = i.dataset.sbq, v = Number(i.value); q[m] = Math.round(v * (/_bytes$/.test(m) ? GB : 1)); });
        S.busy = true; await H.rpcv("admin_set_supabase_quotas", { p_plan: root.querySelector("#sb-plan").value, p_quotas: q });
        S.msg = b("تم حفظ الحصص.", "Quotas saved."); S.busy = false; return load();
      }
    } catch (er) { S.busy = false; S.msg = H.err(er); draw(); }
  }

  window.ASUPA = {
    init(ctx, h) { X = ctx; H = h; },
    view() { return `<header class="adm-head"><div><h1>Supabase</h1><p>${b("الاستهلاك والمتبقي وحدود رفع الملفات.", "Usage, remaining capacity and upload limits.")}</p></div></header><div id="sb-body">${html()}</div>`; },
    wire(el) { root = el; el.addEventListener("click", onClick); if (!S.d) load(); else draw(); }
  };
})();
