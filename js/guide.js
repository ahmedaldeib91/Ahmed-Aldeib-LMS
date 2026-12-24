/* كيفية استخدام الدورة (#/dashboard/c/<id>/guide): مسار تفاعلي يبيّن أين أنت، ومن أين تبدأ، وكيف تدرس.
   الحالة من بيانات المتدرب الحقيقية؛ قائمة «جلسة اليوم» تُحفظ على الجهاز فقط. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const N = (n) => Number(n || 0).toLocaleString("en-US");
  const ul = (a, cls) => `<ul class="gd-ul ${cls || ""}">${a.filter(Boolean).map((t) => `<li>${t}</li>`).join("")}</ul>`;
  const bar = (d, t) => (t ? `<div class="gd-bar"><i style="width:${Math.round((d / t) * 100)}%"></i></div>` : "");

  /* دورة الدراسة: كل زر يعرض شرح خطوته */
  const cycle = (ex, ai) => {
    const st = ex ? [
      ["اختبر", "ابدأ اختبار الوحدة دون فتح أي مرجع، وأجب عن كل الأسئلة حتى غير المتأكد منها."],
      ["راجع", "افتح المحاولة واقرأ سبب كل إجابة أخطأت فيها أو خمّنتها."],
      ["افهم", ai ? "اسأل المساعد الذكي عن المفهوم الذي تعثرت فيه، واكتب الفكرة بجملة من عندك." : "ارجع إلى مرجعك في المفهوم الذي تعثرت فيه، واكتب الفكرة بجملة من عندك."],
      ["أعد", "بعد يوم أو يومين ادخل «اختبر أخطاءك» حتى تفرغ القائمة."]
    ] : [
      ["شاهد الدرس", "شاهد الدرس كاملًا، وأوقفه عند كل فكرة جديدة واكتبها بكلماتك أنت."],
      ["اقرأ الملف", "اقرأ ملف الوحدة لتثبّت ما سمعت، وركّز على ما لم يتضح في الدرس."],
      ["طبّق", "راجع البطاقات التعليمية والخريطة الذهنية: حاول تذكّر الإجابة قبل قلب البطاقة." + (ai ? " وما لم تفهمه اسأل عنه المساعد الذكي." : "")],
      ["اختبر نفسك", "حلّ اختبار الوحدة دون مراجع، ثم راجع أخطاءك قبل الانتقال إلى الوحدة التالية."]
    ];
    return `<section class="gd-sec"><h3>${ex ? "كيف تتدرّب على كل وحدة" : "كيف تدرس كل وحدة"}</h3><p class="gd-hint">اضغط على الخطوة لتعرف ماذا تفعل فيها.</p>
      <div class="gd-cycle" role="tablist">${st.map((s, i) => `<button type="button" role="tab" data-cy="${i}" aria-selected="${!i}" class="${i ? "" : "on"}"><b>${i + 1}</b>${s[0]}</button>`).join("")}</div>
      ${st.map((s, i) => `<p class="gd-cyp" data-cyp="${i}"${i ? " hidden" : ""}>${s[1]}</p>`).join("")}</section>`;
  };

  /* o = { pid, base, ex, ai, nx:{href,title}|null, les:{done,total}, units:[{title,done,total,href}], ue:{done,total}, full:{done,total,locked}, attempts, ready, cert } */
  const html = (o) => {
    const go = (s, label) => `<a class="btn sm gd-go" href="${o.base}/${s}">${label} ←</a>`;
    const started = o.les.done > 0 || o.attempts > 0;
    const steps = [
      { t: "تعرّف على خطتك", done: started, s: "دقيقتان", b: ul(["افتح خطة الدراسة وانظر إلى الطريق كله من أوله إلى الشهادة.", "حدّد أيام دراستك ووقتها. ساعة ثابتة يوميًا أنفع من يوم طويل متقطع.", "لا تقفز بين الوحدات: اتبع الترتيب."]), a: go("plan", "افتح خطتي") },
      o.ex ? null : { t: "ادرس الوحدات واحدة واحدة", done: o.les.total > 0 && o.les.done >= o.les.total, s: `${N(o.les.done)} من ${N(o.les.total)} درسًا`, m: bar(o.les.done, o.les.total), b: ul(["في كل وحدة: <b>الدروس ← الملفات ← الأنشطة ← اختبار الوحدة</b>.", "فتح الدرس لا يكمله، فأنهِه فعلًا.", "ملفات PDF التي تنزّلها تحمل بريدك الإلكتروني علامةً مائية."]), a: go("content", "افتح المحتوى التدريبي") },
      { t: "اجتز اختبارات الوحدات", done: o.ue.total > 0 && o.ue.done >= o.ue.total, s: o.ue.total ? `${N(o.ue.done)} من ${N(o.ue.total)}` : "لا اختبارات منشورة بعد", m: bar(o.ue.done, o.ue.total), b: ul([o.ex ? "اختبر كل وحدة على حدة." : "يُفتح اختبار الوحدة بعد إكمال دروسها وأنشطتها المطلوبة.", "عدد الأسئلة والزمن ودرجة النجاح ظاهرة قبل البدء.", "إن لم تنجح: راجع المحاولة، ثم أعد دراسة ما أخطأت فيه قبل المحاولة التالية."]) +
        '<details class="gd-more"><summary>متصفح الاختبارات الآمن (تشترطه بعض الدورات)</summary>' + ul(["<b>Windows وMac:</b> ثبّت Safe Exam Browser من safeexambrowser.org، واستعمل شاشة واحدة فقط.", "<b>iPhone وiPad:</b> ثبّت Safe Exam Browser من App Store.", "<b>Android:</b> نزّل تطبيق Safe Exam من بطاقة الاختبار وثبّته.", "جرّب الدخول قبل موعد اختبارك. أجهزة Linux غير مدعومة."]) + "</details>", a: go("content", "إلى اختبارات الوحدات") },
      { t: "الاختبارات الشاملة", done: o.full.total > 0 && o.full.done >= o.full.total, s: !o.full.total ? "لا اختبارات منشورة بعد" : o.full.locked ? "🔒 مقفلة الآن" : `${N(o.full.done)} من ${N(o.full.total)}`, m: bar(o.full.done, o.full.total), b: ul(["تُفتح بعد " + (o.ex ? "اجتياز كل اختبارات الوحدات." : "إكمال كل الوحدات واجتياز اختباراتها."), "حلّها كأنك في الاختبار الحقيقي: جلسة واحدة، دون مراجع ودون مقاطعة.", "بعد كل محاولة عالج أضعف مجال فيك، ثم أعد المحاولة.", "<b>اختبر أخطاءك</b> يجمع ما أخطأت فيه: أفرغه قبل اختبارك الحقيقي."]), a: go("content", "إلى الاختبارات") + go("results", "نتائجي") },
      { t: "استلم شهادتك", done: o.cert, s: o.cert ? "جاهزة" : o.ready ? "يمكنك إصدارها الآن" : "في نهاية الطريق", b: ul(["<b>اكتب اسمك الصحيح</b> في «الملف والاشتراكات»، فهو الاسم الذي يظهر على شهادتك."]), a: go("cert", "افتح شهادتي") }
    ].filter(Boolean);
    let cur = steps.findIndex((s) => !s.done); if (o.cert || o.ready) cur = steps.length - 1;
    const now = o.cert ? { h: "مبارك! أتممت الدورة 🎓", p: "شهادتك جاهزة.", href: o.base + "/cert", l: "عرض شهادتي" }
      : o.ready ? { h: "بقيت خطوة واحدة 🎓", p: "يمكنك الحصول على شهادتك الآن.", href: o.base + "/cert", l: "احصل على الشهادة" }
      : !o.ex && o.nx ? { h: started ? "خطوتك الآن" : "ابدأ من هنا", p: esc(o.nx.title), href: o.nx.href, l: started ? "تابع الدراسة" : "ابدأ أول درس" }
      : { h: started ? "خطوتك الآن" : "ابدأ من هنا", p: cur >= 0 ? steps[cur].t : "واصل التدرّب على أخطائك", href: o.base + (cur === 0 ? "/plan" : "/content"), l: cur === 0 ? "افتح خطتي" : "إلى الاختبارات" };
    const units = o.ex || !o.units.length ? "" : `<section class="gd-sec"><h3>أين أنت في الوحدات</h3><p class="gd-hint">اضغط على أي وحدة لتفتحها.</p><div class="gd-units">${o.units.map((u, i) => { const k = u.total && u.done >= u.total ? "ok" : u.done ? "mid" : ""; return `<a class="gd-unit ${k}" href="${esc(u.href)}"><b>${k === "ok" ? "✓" : i + 1}</b><span>${esc(u.title)}<small>${N(u.done)} من ${N(u.total)} درسًا</small></span></a>`; }).join("")}</div></section>`;
    const day = o.ex ? ["أحلّ اختبارًا واحدًا بتركيز", "أراجع كل خطأ وأفهم سببه", "أفرغ جزءًا من «اختبر أخطاءك»"] : ["أراجع أخطاء الأمس (5 دقائق)", "أشاهد درسًا أو درسين وأدوّن بكلماتي", "أطبّق بالبطاقات أو الخريطة الذهنية", "أختبر نفسي فيما درست"];
    return `<div class="gd" data-pid="${esc(o.pid)}">
    <section class="gd-now"><small>${now.h}</small><h3>${now.p}</h3><a class="btn btn-gold" href="${esc(now.href)}">${now.l} ←</a></section>
    <section class="gd-sec"><h3>طريقك في الدورة</h3><p class="gd-hint">${N(steps.length)} مراحل. اضغط على أي مرحلة لتعرف ماذا تفعل فيها.</p>
      <ol class="gd-path">${steps.map((s, i) => `<li class="${i === cur ? "cur" : s.done ? "ok" : ""}"><details${i === cur ? " open" : ""}><summary><span class="gd-dot">${s.done ? "✓" : i + 1}</span><span class="gd-t">${s.t}<small>${s.s}${i === cur ? " · أنت هنا" : ""}</small></span></summary><div class="gd-body">${s.m || ""}${s.b}${s.a}</div></details></li>`).join("")}</ol></section>
    ${cycle(o.ex, o.ai)}
    ${units}
    <section class="gd-sec"><h3>جلسة اليوم</h3><p class="gd-hint">علّم ما أنجزته. تتجدد القائمة كل يوم.</p>
      <div class="gd-day">${day.map((t, i) => `<label><input type="checkbox" data-day="${i}"><span>${t}</span></label>`).join("")}</div>
      <p class="gd-cheer" hidden aria-live="polite">أحسنت، أنهيت جلسة اليوم. 👏</p></section>
    ${o.ai ? `<section class="gd-sec"><h3>لديك سؤال أثناء الدراسة؟</h3>${ul(["المساعد الذكي يجيب من مادة هذه الدورة ويذكر <b>مصادر</b> إجابته.", "اسأل سؤالًا محددًا، مثل: ما الفرق بين مفهومين؟ أو أعطني مثالًا."])}${go("ai", "اسأل المساعد")}</section>` : ""}
    <details class="gd-sec gd-legal"><summary>شروط الاستخدام</summary>${ul([
      "<b>حسابك شخصي:</b> لا تشارك بيانات الدخول مع أي شخص.",
      "<b>يُمنع نشر أي محتوى يخص الدورة</b> أو مشاركته أو بيعه: الفيديوهات والملفات والأسئلة والبطاقات والخرائط الذهنية، بأي وسيلة.",
      "<b>يُمنع نسخ النصوص</b> أو طباعتها أو إعادة كتابتها لتوزيعها.",
      "<b>يُمنع التقاط الشاشة</b> أو تسجيلها أو تصويرها بكاميرا.",
      "قد تسجّل المنصة محاولات النسخ والطباعة والتقاط الشاشة.",
      "<b>مخالفة هذه الشروط</b> قد تؤدي إلى إيقاف حسابك وإلغاء اشتراكك."], "gd-terms")}<p class="gd-note">باستخدامك المنصة فأنت توافق على هذه الشروط.</p></details>
  </div>`;
  };

  const bind = (root) => {
    const g = root && root.querySelector(".gd"); if (!g) return;
    g.querySelectorAll("[data-cy]").forEach((b) => (b.onclick = () => {
      g.querySelectorAll("[data-cy]").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-selected", x === b); });
      g.querySelectorAll("[data-cyp]").forEach((p) => (p.hidden = p.dataset.cyp !== b.dataset.cy));
    }));
    const key = "pmlms.day." + g.dataset.pid, today = new Date().toDateString(), boxes = [...g.querySelectorAll("[data-day]")], cheer = g.querySelector(".gd-cheer");
    let saved = []; try { const j = JSON.parse(localStorage.getItem(key) || "{}"); if (j.d === today) saved = j.v || []; } catch (e) {}
    const sync = () => { if (cheer) cheer.hidden = !boxes.every((x) => x.checked); };
    boxes.forEach((x, i) => { x.checked = !!saved[i]; x.onchange = () => { try { localStorage.setItem(key, JSON.stringify({ d: today, v: boxes.map((y) => y.checked) })); } catch (e) {} sync(); }; });
    sync();
  };

  window.GUIDE = { html, bind };
})();
