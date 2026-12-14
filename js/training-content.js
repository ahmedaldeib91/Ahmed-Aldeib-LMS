/* المحتوى التدريبي للمتدرب: كل وحدة قابلة للطي (دروس ← ملفات ← أنشطة ← اختبار الوحدة) ثم الاختبارات الشاملة مقفلة حتى استيفاء كل المتطلبات.
   البيانات كلها من الدالة study_plan (حقيقية؛ الإنجاز من lesson_progress وunit_resource_progress وexam_attempts)، والقفل مفروض في الخادم (exam_start + مشغّل المحاولات). */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const N = (n) => Number(n || 0).toLocaleString("en-US");
  const fmt = (d) => { if (!d) return ""; const x = new Date(d); return isNaN(x) ? "" : x.toLocaleDateString("ar-EG-u-nu-latn", { day: "numeric", month: "short", year: "numeric" }); };
  /* وضع التضمين: الصفحة تُفتح داخل إطار «المحتوى التدريبي» بلا ترويسة ولا تذييل؛ الروابط خارج الدورة تُمرَّر للصفحة الأم */
  const EMB = /[?&]embed=1/.test(location.search);
  if (EMB) {
    document.documentElement.classList.add("embed");
    window.addEventListener("hashchange", () => { try { parent.postMessage({ t: "tc-nav", h: location.hash }, location.origin); } catch (e) { /* ignore */ } });
    document.addEventListener("click", (ev) => { const a = ev.target.closest && ev.target.closest("a[href^='#/dashboard'],a[href^='#/programs'],a[href^='#/exams'],a[href='#/']"); if (!a) return; ev.preventDefault(); try { parent.postMessage({ t: "tc-top", h: a.getAttribute("href") }, location.origin); } catch (e) { location.hash = a.getAttribute("href"); } }, true);
  }
  const KIND = { mindmap: "خريطة ذهنية", flashcards: "بطاقات تعليمية" };

  const row = (st, label, sub, href, lock, ind) => {
    const ic = st === "done" ? "✓" : st === "locked" ? "🔒" : st === "failed" ? "!" : st === "progress" ? "◐" : "○";
    const body = `<span class="tc-ck">${ic}</span><span class="tc-lb">${esc(label)}</span>${sub ? `<small>${esc(sub)}</small>` : ""}`;
    return `<li class="tc-it st-${st}${ind === "sec" ? " tc-sec" : ind ? " sub" : ""}">${href && !lock ? `<a href="${esc(href)}" data-emb="${esc(href)}">${body}</a>` : `<span class="tc-d"${lock ? ` title="${esc(lock)}"` : ""}>${body}</span>`}${lock ? `<p class="tc-lk">${esc(lock)}</p>` : ""}</li>`;
  };
  const exRow = (e) => {
    let st = e.status === "passed" ? "done" : e.status === "attempted" ? "failed" : e.status, lock = "";
    if (e.status === "locked") lock = e.lock_reason === "domain_tests" ? "تُفتح بعد إكمال كل وحدات الدورة واجتياز اختبارات الوحدات." : "أكمل دروس الوحدة وأنشطتها المطلوبة أولًا ليُفتح هذا الاختبار.";
    else if (e.closed && st !== "done") { lock = "أُغلق هذا الاختبار."; st = "locked"; }
    else if (e.not_open && st !== "done") { lock = "يفتح في " + fmt(e.available_from) + "."; st = "locked"; }
    else if (e.attempts_left === 0 && st !== "done") { lock = "استنفدت المحاولات المتاحة."; st = "locked"; }
    const best = e.best_pct == null ? "" : "أفضل نتيجة " + N(Math.round(e.best_pct)) + "٪ · نجاح " + N(e.pass_pct || 70) + "٪" + (e.attempts_used ? " · " + N(e.attempts_used) + " محاولة" : "");
    return row(st, e.title, best || (e.status === "progress" ? "محاولة قيد التنفيذ" : "لم تحاول بعد"), "#/exam/" + e.id, lock);
  };

  function render(host, d, pid, mis, cert) {
    const was = [...host.querySelectorAll(".tc-un")].map((x) => x.classList.contains("open"));
    const T = d.totals, units = d.units || [], exams = d.exams || [], nx = d.next || {};
    const byUnit = {}, loose = [], full = [];
    exams.forEach((e) => { if (e.kind === "full") full.push(e); else if (e.unit_id && units.some((u) => u.id === e.unit_id)) (byUnit[e.unit_id] = byUnit[e.unit_id] || []).push(e); else loose.push(e); });
    const reqTot = T.lessons_total + T.resources_total + T.domain_total, reqDone = T.lessons_done + T.resources_done + T.domain_passed, pct = reqTot ? Math.round((reqDone / reqTot) * 100) : 0;
    const fullLocked = full.length > 0 && full.some((e) => e.status === "locked");
    /* المتطلبات المتبقية لفتح الاختبارات الشاملة */
    const remain = [];
    units.forEach((u, i) => {
      const ls = (u.lessons || []).filter((l) => l.state !== "group" && l.required && l.state !== "done").length, rs = (u.resources || []).filter((r) => r.required && r.state !== "done").length, ex = (byUnit[u.id] || []).filter((e) => e.status !== "passed").length;
      const parts = []; if (ls) parts.push(N(ls) + " درس"); if (rs) parts.push(N(rs) + " نشاط مطلوب"); if (ex) parts.push("اجتياز اختبار الوحدة");
      if (parts.length) remain.push(`<li><b>${esc(u.title)}</b> — ${parts.join(" · ")}</li>`);
    });
    loose.filter((e) => e.status !== "passed").forEach((e) => remain.push(`<li><b>${esc(e.title)}</b> — اجتياز الاختبار</li>`));

    const unitHtml = units.map((u, i) => {
      const ex = byUnit[u.id] || [], les = (u.lessons || []).filter((l) => l.type !== "file"), fil = (u.lessons || []).filter((l) => l.type === "file"), res = u.resources || [];
      const lr = (l) => l.state === "group" ? `<li class="tc-grp">${esc(l.title)}</li>` : row(l.state === "new" ? "new" : l.state, l.title, l.completed_at ? "أُكمل " + fmt(l.completed_at) : l.mins ? DUR.text(DUR.find(u.id, l.idx) || l, "د") : "", "#/lesson/" + u.id + "/" + l.idx, "", l.lvl === 1 || (isSectionTitle(l.title) && "sec"));
      const done = u.lessons_done + res.filter((r) => r.state === "done").length + ex.filter((e) => e.status === "passed").length, total = u.lessons_total + res.length + ex.length, pc = total ? Math.round((done / total) * 100) : 0;
      const exDone = ex.length && ex.every((e) => e.status === "passed"), complete = u.complete && (!ex.length || exDone);
      const open = (nx.unit === u.id || (nx.type === "resource" && res.some((r) => r.id === nx.id)) || (nx.type === "exam" && ex.some((e) => e.id === nx.id))) || (!complete && !units.slice(0, i).some((p) => !(p.complete)) && false);
      const blk = (t, inner, k) => `<div class="tc-blk k-${k}"><h5>${t}</h5>${inner}</div>`;
      return `<section class="tc-un st-${complete ? "done" : done ? "progress" : "new"}${open ? " open" : ""}"><button type="button" class="tc-uh" aria-expanded="${open}" data-tg><b>${esc(u.title)}</b><small>${N(done)} من ${N(total)} · ${N(pc)}٪${DUR.total((DUR.course(u.id) || {}).lessons, "دقيقة") ? " · " + DUR.total(DUR.course(u.id).lessons, "دقيقة") : ""}</small><span class="tc-st">${complete ? "✓ مكتملة" : done ? "قيد التنفيذ" : "لم تبدأ"}</span><i class="tc-chev" aria-hidden="true"></i></button>
        <div class="tc-ub"><div class="tc-bar"><i style="width:${pc}%"></i></div>
          ${blk("دروس الوحدة | Module Lessons", `<ul class="tc-ls">${les.map(lr).join("") || '<li class="tc-none">لا دروس بعد.</li>'}</ul>`, "les")}
          ${fil.length ? blk("ملفات الوحدة | Module Files", `<ul class="tc-ls">${fil.map(lr).join("")}</ul>`, "fil") : ""}
          ${blk("أنشطة الوحدة | Module Activities", res.length ? `<ul class="tc-ls">${res.map((r) => row(r.state, r.title || KIND[r.kind] || r.kind, (KIND[r.kind] || "") + (r.required ? " · مطلوبة" : ""), "#/resource/" + r.id, r.state === "locked" ? "أكمل دروس هذه الوحدة المطلوبة لتُفتح الأنشطة." : "")).join("")}</ul>` : '<p class="tc-none">لا أنشطة (بطاقات تعليمية أو خريطة ذهنية) لهذه الوحدة بعد.</p>', "act")}
          ${blk("اختبار الوحدة | Module Assessment", ex.length ? `<ul class="tc-ls">${ex.map(exRow).join("")}</ul>` : '<p class="tc-none">لا يوجد اختبار مرتبط بهذه الوحدة.</p>', "exm")}
        </div></section>`;
    }).join("");
    const looseHtml = loose.length ? `<section class="tc-un open"><button type="button" class="tc-uh" aria-expanded="true" data-tg><span class="tc-badge">اختبارات</span><b>اختبارات المجالات</b><small>${N(loose.filter((e) => e.status === "passed").length)} من ${N(loose.length)}</small><span class="tc-st"></span><i class="tc-chev" aria-hidden="true"></i></button><div class="tc-ub"><ul class="tc-ls">${loose.map(exRow).join("")}</ul></div></section>` : "";
    const fullHtml = full.length ? `<section class="tc-un tc-full st-${fullLocked ? "locked" : "new"} open"><button type="button" class="tc-uh" aria-expanded="true" data-tg><span class="tc-badge">المرحلة النهائية</span><b>الاختبارات الشاملة | Comprehensive Assessments</b><small>${N(full.filter((e) => e.status === "passed").length)} من ${N(full.length)}</small><span class="tc-st">${fullLocked ? "🔒 مقفلة" : "✓ مفتوحة"}</span><i class="tc-chev" aria-hidden="true"></i></button>
      <div class="tc-ub">${fullLocked ? `<div class="tc-lockbox"><b>🔒 الاختبارات الشاملة مقفلة حاليًا</b><p>تُفتح تلقائيًا عند إكمال كل دروس الوحدات وأنشطتها المطلوبة واجتياز اختبار كل وحدة.</p><div class="tc-bar"><i style="width:${pct}%"></i></div><p><b>${N(pct)}٪</b> من المتطلبات مكتملة (${N(reqDone)} من ${N(reqTot)})</p>${remain.length ? `<p>المتبقي:</p><ul class="tc-rem">${remain.join("")}</ul>` : ""}</div>` : '<p class="tc-ok">🎉 أكملت كل المتطلبات، الاختبارات الشاملة مفتوحة الآن.</p>'}
        <ul class="tc-ls">${full.map(exRow).join("")}</ul></div></section>` : "";
    /* اختبر أخطاءك مرتان: الأول بعد اختبارات الوحدات وقبل الشاملة (أخطاء الوحدات)، والثاني بعد الشاملة (الأخطاء المجمّعة منها) */
    const fullTaken = full.length > 0 && full.every((e) => (e.attempts_used || 0) > 0 || e.status === "passed"), ml = mis || [], mPre = ml.find((e) => e.phase !== "post_full"), mPost = ml.find((e) => e.phase === "post_full");
    const misSec = (mx, post) => !mx ? "" : `<section class="tc-un tc-mis st-${mx.locked ? "locked" : "new"} open"><button type="button" class="tc-uh" aria-expanded="true" data-tg><span class="tc-badge">${post ? "بعد الشاملة" : "قبل الشاملة"}</span><b>${post ? "اختبر أخطاءك — من الاختبارات الشاملة | Test Your Mistakes" : "اختبر أخطاءك | Test Your Mistakes"}</b><small>${mx.locked ? "" : N(mx.question_count || 0) + " سؤال"}</small><span class="tc-st">${mx.locked ? "🔒 مقفل" : "✓ مفتوح"}</span><i class="tc-chev" aria-hidden="true"></i></button>
      <div class="tc-ub">${mx.locked ? `<p class="tc-lk">${post ? "يُفتح بعد إجراء كل الاختبارات الشاملة، ويجمع أخطاءك فيها." : "يُفتح بعد إكمال الوحدات واجتياز اختبارات الوحدات، وقبل الانتقال إلى الاختبارات الشاملة."}</p>` : `<p class="db-muted">${post ? "يجمع الأسئلة التي أخطأت فيها في الاختبارات الشاملة." : "يجمع الأسئلة التي أخطأت فيها في اختبارات الوحدات."}</p>`}
        <ul class="tc-ls">${exRow({ ...mx, status: mx.locked ? "locked" : mx.in_progress ? "progress" : "new", lock_reason: "domain_tests", best_pct: null, attempts_used: 0 }).replace("تُفتح بعد إكمال كل وحدات الدورة واجتياز اختبارات الوحدات.", post ? "يُفتح بعد إجراء الاختبارات الشاملة." : "يُفتح بعد اجتياز اختبارات الوحدات.")}</ul></div></section>`;
    const misPre = misSec(mPre, false), misPost = misSec(mPost, true);
    /* الشهادة: آخر عنصر في المسار. تظهر جاهزة عند إكمال كل المتطلبات والاختبارات الشاملة، أو فور إصدار المدير لها في أي وقت */
    const cr = cert && cert.rec, cOn = !(cert && cert.st && cert.st.enabled === false), allFull = !full.length || full.every((e) => e.status === "passed"), eligible = reqTot > 0 && reqDone >= reqTot && allFull && !remain.length;
    const certSec = !cOn && !cr ? "" : (() => {
      const rev = cr && cr.status === "revoked", ready = (cr && !rev) || eligible, st = rev ? "locked" : ready ? "done" : "locked";
      const inner = rev ? '<p class="tc-lk">هذه الشهادة ملغاة. تواصل مع الإدارة.</p>' : ready ? `<p class="tc-ok">🎓 ${cr ? "شهادتك جاهزة" + (cr.serial ? ' <small dir="ltr">' + esc(cr.serial) + "</small>" : "") : "أتممت الدورة، يمكنك الحصول على شهادتك الآن."}</p><ul class="tc-ls">${row("done", "شهادة إتمام الدورة", "عرض الشهادة وتنزيلها PDF", "#/certificate/" + pid, "")}</ul>` : `<p class="tc-lk">تُفتح الشهادة بعد إكمال كل الدروس والأنشطة واجتياز اختبارات الوحدات والاختبارات الشاملة (${N(pct)}٪ مكتمل).</p>`;
      return `<section class="tc-un tc-cert st-${st} open"><button type="button" class="tc-uh" aria-expanded="true" data-tg><span class="tc-badge">الختام</span><b>شهادة إتمام الدورة | Certificate</b><small></small><span class="tc-st">${ready && !rev ? "✓ جاهزة" : "🔒 مقفلة"}</span><i class="tc-chev" aria-hidden="true"></i></button><div class="tc-ub">${inner}</div></section>`;
    })();
    const noLessons = !d.lessons_enabled ? '<p class="db-muted">باقتك تشمل الاختبارات فقط، لذلك لا تتضمن دروسًا.</p>' : "";
    host.innerHTML = `<div class="tc"><div class="tc-top"><div class="tc-ring" style="--p:${pct}"><b>${N(pct)}٪</b><small>الإنجاز</small></div><div><p class="tc-t">المسار: الدروس ← الملفات ← الأنشطة ← اختبار الوحدة ← الاختبارات الشاملة</p><p class="db-muted" style="margin:4px 0 0">الإنجاز يُحسب من الأنشطة المكتملة فعليًا فقط؛ فتح الدرس لا يكمله.</p></div></div>${noLessons}${unitHtml}${looseHtml}${misPre}${fullHtml}${misPost}${certSec}</div>`;
    const ns = host.querySelectorAll(".tc-un"); if (was.length === ns.length) ns.forEach((x, i) => { x.classList.toggle("open", was[i]); const b = x.querySelector("[data-tg]"); if (b) b.setAttribute("aria-expanded", was[i]); });
    host.onclick = (ev) => { const t = ev.target.closest("[data-tg]"); if (!t || !host.contains(t)) return; const s = t.closest(".tc-un"), o = s.classList.toggle("open"); t.setAttribute("aria-expanded", o); };
  }

  async function load(list, pid) {
    const [{ data, error }, ex] = await Promise.all([window.CLOUD.client.rpc("study_plan", { p_program: pid }), window.CLOUD.client.rpc("exams_for_course", { p_course: pid }).then((r) => r, () => ({ data: [] }))]);
    if (error) throw error;
    let cert = null; try { const cl = window.CLOUD.client, uid = window.CLOUD.user && window.CLOUD.user.id; const [r, c] = await Promise.all([uid ? cl.from("certificates").select("serial,status").eq("user_id", uid).eq("course_id", pid).maybeSingle() : { data: null }, cl.from("certificate_settings").select("enabled").eq("course_id", pid).maybeSingle()]); cert = { rec: r.data || null, st: c.data || null }; } catch (e) {}
    if (list.isConnected) render(list, data, pid, (Array.isArray(ex && ex.data) ? ex.data : []).filter((e) => e.kind === "mistakes"), cert);
  }
  /* الصفحة بعمودين: القائمة (الدروس/الملفات/الأنشطة/الاختبارات) والعارض؛ النقر على أي عنصر يعرضه في العارض دون مغادرة الصفحة */
  async function mount(host, pid) {
    host.innerHTML = '<div class="tc-grid"><div class="tc-lst"><p class="db-muted" aria-busy="true" style="padding:24px 0">جارٍ تحميل المحتوى التدريبي…</p></div><aside class="tc-vw" hidden aria-label="العارض"><div class="tc-vh"><b id="tc-vt"></b><button type="button" class="btn alt sm" data-vc>✕ إغلاق</button></div><iframe class="tc-fr" title="المحتوى" allow="fullscreen; autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe></aside></div>';
    const list = host.querySelector(".tc-lst"), vw = host.querySelector(".tc-vw"), fr = vw.querySelector("iframe"); let cur = "", tm = 0;
    const base = location.href.split("#")[0].split("?")[0];
    const mark = (h) => { cur = h || cur; list.querySelectorAll(".tc-it.act").forEach((x) => x.classList.remove("act")); [...list.querySelectorAll("a[data-emb]")].filter((a) => a.dataset.emb === cur).forEach((a) => a.closest(".tc-it").classList.add("act")); };
    const refresh = () => { clearTimeout(tm); tm = setTimeout(() => load(list, pid).then(() => mark()).catch(() => {}), 900); };
    /* الاختبار يملأ الصفحة كاملة؛ بقية العناصر تبقى بجانب القائمة */
    const size = (h) => vw.classList.toggle("tc-max", String(h).indexOf("#/exam/") === 0);
    const open = (h, t) => { cur = h; size(h); vw.hidden = false; host.querySelector(".tc-grid").classList.add("tc-open"); document.body.classList.add("tc-lock"); vw.querySelector("#tc-vt").textContent = t || ""; fr.contentWindow.location.replace(base + "?embed=1" + h); mark(h); if (matchMedia("(min-width:1000px)").matches) vw.scrollIntoView({ block: "nearest" }); };
    const close = () => { vw.hidden = true; fr.contentWindow.location.replace("about:blank"); host.querySelector(".tc-grid").classList.remove("tc-open"); document.body.classList.remove("tc-lock"); cur = ""; mark(); refresh(); };
    host.addEventListener("click", (ev) => { const a = ev.target.closest("a[data-emb]"); if (a && list.contains(a)) { ev.preventDefault(); open(a.dataset.emb, (a.querySelector(".tc-lb") || {}).textContent); return; } if (ev.target.closest("[data-vc]")) close(); });
    const onMsg = (ev) => { if (ev.origin !== location.origin || !host.isConnected) { if (!host.isConnected) window.removeEventListener("message", onMsg); return; } const m = ev.data || {}; if (m.t === "tc-nav") { cur = m.h; size(m.h); mark(); refresh(); } else if (m.t === "tc-top") { close(); location.hash = m.h; } else if (m.t === "tc-close") close(); };
    window.addEventListener("message", onMsg);
    try { await load(list, pid); } catch (e) { console.warn("TCONT", e); if (list.isConnected) list.innerHTML = '<div class="db-empty sm"><p>تعذّر تحميل المحتوى التدريبي الآن. حدّث الصفحة وحاول مجددًا.</p></div>'; }
  }
  window.TCONT = { mount };
})();
