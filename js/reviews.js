/* تقييمات الدورات: نموذج المتدرب في لوحته (نجوم + تعليق)، وقسم «آراء المتدربين» في الصفحة الرئيسية (الظاهر منها فقط). */
(function () {
  "use strict";
  const C = () => window.CLOUD;
  const lang = () => (window.HOME && window.HOME.lang ? window.HOME.lang() : "ar");
  const b = (ar, en) => (lang() === "en" ? en : ar);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const progOf = (id) => (window.PROGRAMS || []).find((p) => p.id === id);
  const pname = (id) => { const p = progOf(id); return p ? (p.name && (p.name.ar || p.name.en)) || p.code || id : id; };
  const stars = (n) => '<span class="crv-st" role="img" aria-label="' + n + ' / 5">' + [1, 2, 3, 4, 5].map((i) => '<i class="' + (i <= Math.round(n) ? "on" : "") + '">★</i>').join("") + "</span>";

  /* ---------- لوحة المتدرب ---------- */
  const programs = (subs) => [...new Set((subs || []).filter((s) => s.scope !== "exams").map((s) => s.program_id))];
    const STAR = '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg>';
  const box = (pid) => (pid ? '<section class="crv-pro" id="crv-box" aria-labelledby="crv-t"><header class="crv-ph"><span class="crv-pi">' + STAR + '</span><div><h3 id="crv-t">رأيك يصنع الفرق</h3><p>قيّم هذه الدورة وشاركنا توصياتك لتطويرها. قد يظهر تعليق التقييم في الصفحة الرئيسية بعد موافقة الإدارة، أما التوصيات فتصل إلى الإدارة فقط.</p></div></header><div id="rv-body" data-pid="' + esc(pid) + '" aria-busy="true"><p class="db-muted">جارٍ التحميل…</p></div></section>' : "");

  function form(pid, r) {
    const v = r ? r.rating : 0;
    const note = !r ? "" : r.visible ? "تقييمك ظاهر في الصفحة الرئيسية." : r.comment ? "تقييمك محفوظ وينتظر موافقة الإدارة ليظهر في الصفحة الرئيسية." : "تقييمك محفوظ (أضف تعليقًا ليكون مؤهلًا للظهور).";
    return '<form class="crv-f" data-pid="' + esc(pid) + '" data-v="' + v + '"><h4 class="crv-fh">تقييمك للدورة</h4>' +
      '<div class="crv-pick" role="radiogroup" aria-label="التقييم">' + [1, 2, 3, 4, 5].map((i) => '<button type="button" class="crv-s' + (i <= v ? " on" : "") + '" role="radio" aria-checked="' + (i === v) + '" data-v="' + i + '" aria-label="' + i + ' من 5">★</button>').join("") + "</div>" +
      '<textarea maxlength="600" rows="3" placeholder="اكتب رأيك في الدورة (اختياري)">' + esc(r && r.comment ? r.comment : "") + '</textarea>' +
      '<p class="db-msg" role="status">' + esc(note) + '</p><button class="btn sm" type="submit">' + (r ? "تحديث تقييمي" : "إرسال التقييم") + "</button></form>";
  }

  const EMO = { like: ["👍", "أعجبني"], heart: ["❤️", "شكرًا لك"], clap: ["👏", "تشجيع"], idea: ["💡", "فكرة مفيدة"], star: ["🌟", "ممتاز"], pray: ["🙏", "شكرًا"] };
  const FST = { new: "وصلت للإدارة", reviewing: "قيد المراجعة", done: "تم الأخذ بها" };
  const fdate = (d) => { try { return new Date(d).toLocaleDateString("en-GB"); } catch (e) { return ""; } };
  const fitem = (x) => '<li class="cfb-i"><div class="cfb-h"><small>' + esc(fdate(x.created_at)) + '</small><span class="cfb-s s-' + esc(x.status) + '">' + esc(FST[x.status] || "") + "</span>" + (x.reaction && EMO[x.reaction] ? '<span class="cfb-e" title="' + esc(EMO[x.reaction][1]) + '" aria-label="' + esc(EMO[x.reaction][1]) + '">' + EMO[x.reaction][0] + "</span>" : "") + '</div><p dir="auto">' + esc(x.body) + "</p>" + (x.reply ? '<div class="cfb-r"><b>رد المدرب</b><p dir="auto">' + esc(x.reply) + "</p></div>" : "") + "</li>";
  const fblock = (pid, list) => '<div class="cfb" data-pid="' + esc(pid) + '"><h5 class="crv-fh">توصياتك ونصائحك لتحسين الدورة</h5><form class="cfb-f"><textarea maxlength="1500" rows="3" placeholder="اكتب أي توصية أو نصيحة لتطوير هذه الدورة…"></textarea><p class="db-msg" role="status"></p><button class="btn sm alt" type="submit">إرسال التوصية</button></form><ul class="cfb-l">' + list.map(fitem).join("") + "</ul></div>";

  async function bind(view, D) {
    const host = view.querySelector("#rv-body"); if (!host) return;
    const c = C(); if (!c || !c.user) return;
    const pids = host.dataset.pid ? [host.dataset.pid] : programs(D && D.subs);
    let mine = {};
    try {
      const r = await c.client.from("course_reviews").select("program_id,rating,comment,visible").eq("user_id", c.user.id);
      if (r.error) throw r.error; (r.data || []).forEach((x) => (mine[x.program_id] = x));
    } catch (e) { host.innerHTML = '<p class="db-warn">تعذّر تحميل تقييماتك الآن. حدّث الصفحة وحاول مجددًا.</p>'; host.removeAttribute("aria-busy"); return; }
    if (!host.isConnected) return;
    let fb = {};
    try { const r = await c.client.from("course_feedback").select("id,program_id,body,status,reaction,reply,created_at").eq("user_id", c.user.id).order("created_at", { ascending: false }); (r.data || []).forEach((x) => (fb[x.program_id] = fb[x.program_id] || []).push(x)); } catch (e) { /* تبقى النماذج */ }
    host.innerHTML = pids.map((id) => '<div class="crv-cols"><div class="crv-pane">' + form(id, mine[id]) + '</div><div class="crv-pane">' + fblock(id, fb[id] || []) + "</div></div>").join(""); host.removeAttribute("aria-busy");
    host.onclick = (e) => {
      const s = e.target.closest(".crv-s"); if (!s) return;
      const f = s.closest("form"), v = +s.dataset.v; f.dataset.v = v;
      f.querySelectorAll(".crv-s").forEach((x) => { x.classList.toggle("on", +x.dataset.v <= v); x.setAttribute("aria-checked", String(+x.dataset.v === v)); });
    };
    host.onsubmit = async (e) => {
      e.preventDefault();
      if (e.target.classList.contains("cfb-f")) {
        const f = e.target, msg = f.querySelector(".db-msg"), btn = f.querySelector("button"), ta = f.querySelector("textarea"), pid = f.closest(".cfb").dataset.pid, t = ta.value.trim();
        if (t.length < 5) { msg.textContent = "اكتب توصية من 5 أحرف على الأقل."; msg.className = "db-msg bad"; return; }
        btn.disabled = true; msg.textContent = "جارٍ الإرسال…"; msg.className = "db-msg";
        const r = await c.client.rpc("submit_course_feedback", { p_program: pid, p_body: t });
        btn.disabled = false;
        if (r.error) { msg.textContent = /rate limit/.test(r.error.message || "") ? "وصلت للحد اليومي من التوصيات لهذه الدورة. حاول غدًا." : /not subscribed/.test(r.error.message || "") ? "يمكنك إرسال التوصيات للدورات المشترك بها فقط." : "تعذّر الإرسال. حاول مرة أخرى."; msg.className = "db-msg bad"; return; }
        ta.value = ""; msg.textContent = "شكرًا لك! وصلت توصيتك إلى الإدارة."; msg.className = "db-msg ok";
        f.nextElementSibling.insertAdjacentHTML("afterbegin", fitem({ body: t, status: "new", created_at: new Date().toISOString() }));
        return;
      }
      const f = e.target, msg = f.querySelector(".db-msg"), btn = f.querySelector("button[type=submit]"), v = +f.dataset.v;
      if (!v) { msg.textContent = "اختر عدد النجوم أولًا."; msg.className = "db-msg bad"; return; }
      btn.disabled = true; msg.textContent = "جارٍ الحفظ…"; msg.className = "db-msg";
      const { data, error } = await c.client.rpc("submit_course_review", { p_program: f.dataset.pid, p_rating: v, p_comment: f.querySelector("textarea").value });
      btn.disabled = false;
      if (error) { msg.textContent = /not subscribed/.test(error.message || "") ? "يمكنك تقييم الدورات المشترك بها فقط." : "تعذّر حفظ التقييم. حاول مرة أخرى."; msg.className = "db-msg bad"; return; }
      const hasC = !!f.querySelector("textarea").value.trim(); btn.textContent = "تحديث تقييمي";
      msg.textContent = data && data.visible ? "تم الحفظ. تقييمك ظاهر في الصفحة الرئيسية." : hasC ? "شكرًا لك! تم حفظ تقييمك وسيظهر في الصفحة الرئيسية بعد موافقة الإدارة." : "شكرًا لك! تم حفظ تقييمك."; msg.className = "db-msg ok";
    };
  }

  /* ---------- الصفحة الرئيسية ---------- */
  const section = () => '<section class="sec" id="reviews" hidden aria-labelledby="rv-h"><div class="wrap"><header class="sec-h"><p class="eyebrow">' + b("آراء المتدربين", "Learner Reviews") + '</p><h2 id="rv-h">' + b("ماذا يقول متدربونا", "What our learners say") + '</h2><p class="crv-sum" id="crv-sum"></p></header><div class="crv-grid" id="crv-grid"></div></div></section>';

  let cache = null;
  async function home(view) {
    const sec = view.querySelector("#reviews"); if (!sec) return;
    const c = C();
    try {
      if (!cache && c && c.enabled && c.client) { const r = await c.client.rpc("public_course_reviews", { p_limit: 9 }); if (!r.error && r.data) cache = r.data; }
    } catch (e) { /* يبقى القسم مخفيًا */ }
    if (!cache || !cache.items || !cache.items.length || !sec.isConnected) return;
    view.querySelector("#crv-sum").innerHTML = stars(cache.avg) + " <b>" + esc(cache.avg) + "</b> / 5 · " + esc(cache.count) + " " + b("تقييم", "reviews");
    view.querySelector("#crv-grid").innerHTML = cache.items.map((x) => '<figure class="crv-card">' + stars(x.rating) + "<blockquote dir=\"auto\">" + esc(x.comment) + '</blockquote><figcaption><b>' + esc(x.name || b("متدرب", "Learner")) + "</b><small>" + esc(pname(x.program_id)) + "</small></figcaption></figure>").join("");
    sec.hidden = false;
  }

  window.REVIEWS = { box, bind, section, home, stars, pname };
})();
