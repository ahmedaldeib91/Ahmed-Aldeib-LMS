/* فحص الأجهزة الحقيقية (إدارة النظام): قائمة خطوات يجرّبها المدير بنفسه على أندرويد وآيفون وسطح المكتب،
   لكل خطوة النتيجة المتوقعة وحالة (لم تُجرَّب / نجحت / فشلت) تُحفظ في هذا المتصفح فقط (localStorage)، مع نسخ تقرير نصي.
   لا اتصال بالخادم ولا بيانات متدربين. */
(function () {
  "use strict";
  let X = null;
  const KEY = "pmlms.devcheck.v1";
  /* [المعرّف، المنصة، الخطوة عربي، الخطوة إنجليزي، المتوقع عربي، المتوقع إنجليزي] */
  const ITEMS = [
    ["a1", "android", "افتح الموقع في Chrome ثم صفحة التثبيت (#/install).", "Open the site in Chrome, then the install page (#/install).", "يظهر زر «تثبيت التطبيق» أو خطوات التثبيت المصوّرة.", "The Install button or illustrated steps show."],
    ["a2", "android", "ثبّت التطبيق من الزر أو من قائمة Chrome ← تثبيت التطبيق.", "Install from the button or Chrome menu → Install app.", "تظهر أيقونة المنصة على الشاشة الرئيسية.", "The app icon appears on the home screen."],
    ["a3", "android", "افتح التطبيق من الأيقونة.", "Open the app from its icon.", "يفتح بملء الشاشة بلا شريط عنوان المتصفح.", "Opens full screen without the browser bar."],
    ["a4", "android", "سجّل الدخول بالبريد وكلمة المرور داخل التطبيق.", "Sign in with email/password inside the app.", "يدخل ويفتح لوحتي.", "Signs in and opens the dashboard."],
    ["a5", "android", "سجّل الدخول بحساب Google (إن كان مفعّلًا).", "Sign in with Google (if enabled).", "يعود إلى التطبيق مسجَّلًا؛ إن فتح المتصفح بدلًا منه سجّل ذلك.", "Returns to the app signed in; note it if it opens the browser instead."],
    ["a6", "android", "من الملف الشخصي فعّل «إشعارات الجهاز» ووافق على الإذن.", "In Profile, enable device notifications and allow permission.", "تظهر الحالة «مفعّلة».", "Status shows enabled."],
    ["a7", "android", "من صفحة الإشعارات والإعلانات اضغط «تجربة لي فقط» وأغلق التطبيق.", "From Notifications & Announcements press Test to me only, then close the app.", "يصل إشعار على شاشة الهاتف؛ الضغط عليه يفتح التطبيق على الصفحة المحدّدة.", "A notification arrives; tapping it opens the app on the target page."],
    ["a8", "android", "افتح التطبيق وانظر الجرس.", "Open the app and check the bell.", "عدّاد غير المقروء ثم القائمة تعرض الإشعار، وفتحه يعلّمه مقروءًا.", "Unread badge, list shows it, opening marks it read."],
    ["a9", "android", "أوقف الإنترنت وافتح التطبيق.", "Turn off internet and open the app.", "تظهر صفحة «لا يوجد اتصال» ثم يعود الموقع عند عودة الإنترنت.", "Offline page shows, site returns when online."],
    ["i1", "ios", "افتح الموقع في Safari (لا Chrome) ثم #/install.", "Open the site in Safari (not Chrome), then #/install.", "تظهر خطوات آيفون المصوّرة.", "iPhone illustrated steps show."],
    ["i2", "ios", "زر المشاركة ← إضافة إلى الشاشة الرئيسية.", "Share → Add to Home Screen.", "تظهر الأيقونة على الشاشة الرئيسية.", "The icon appears on the home screen."],
    ["i3", "ios", "افتح التطبيق من الأيقونة وسجّل الدخول.", "Open from the icon and sign in.", "يفتح بملء الشاشة ويبقى مسجَّلًا بعد إغلاقه وإعادة فتحه.", "Opens full screen and stays signed in after reopening."],
    ["i4", "ios", "من الملف الشخصي فعّل «إشعارات الجهاز» (يتطلب iOS 16.4+ والتطبيق مثبّتًا).", "In Profile enable device notifications (needs iOS 16.4+ and installed app).", "تظهر نافذة الإذن ثم الحالة «مفعّلة».", "Permission prompt then status enabled."],
    ["i5", "ios", "أرسل «تجربة لي فقط» وأغلق التطبيق.", "Send Test to me only and close the app.", "يصل الإشعار ويفتح التطبيق عند الضغط.", "Notification arrives and opens the app."],
    ["d1", "desktop", "افتح الموقع في Chrome أو Edge: أيقونة التثبيت في شريط العنوان.", "Open in Chrome/Edge: install icon in the address bar.", "يمكن تثبيته كتطبيق مستقل.", "Can be installed as a standalone app."],
    ["d2", "desktop", "سجّل الدخول وتحقّق من الجرس في الرأس.", "Sign in and check the bell in the header.", "الجرس ظاهر ولا يزاحم أزرار الرأس عند عرض 1240–1399.", "Bell visible and does not crowd the header at 1240–1399."],
    ["d3", "desktop", "أرسل «تجربة لي فقط».", "Send Test to me only.", "يصل إشعار نظام التشغيل ويظهر في الجرس.", "OS notification arrives and shows in the bell."],
    ["x1", "all", "سجّل خروجًا ثم تحقّق أن الجرس يختفي.", "Sign out and check the bell disappears.", "لا جرس للزائر غير المسجَّل.", "No bell for signed-out visitors."],
    ["x2", "all", "حدّث الموقع بعد رفع إصدار جديد.", "Reload after a new release.", "يظهر شريط «يتوفر إصدار جديد» ويحدّث عند الضغط.", "The update bar shows and updates on tap."]
  ];
  const PL = { android: ["أندرويد", "Android"], ios: ["آيفون (iOS)", "iPhone (iOS)"], desktop: ["سطح المكتب", "Desktop"], all: ["كل الأجهزة", "All devices"] };
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { return {}; } };
  const save = (s) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} };
  const b = (...a) => X.b(...a), esc = (s) => X.esc(s), N = (n) => X.N(n);

  function view() {
    const st = load(), done = ITEMS.filter((i) => st[i[0]] === "ok").length, bad = ITEMS.filter((i) => st[i[0]] === "no").length;
    const groups = Object.keys(PL).map((p) => `<section class="sy-card dc-g"><h2>${esc(b(...PL[p]))}</h2><ul class="dc-l">${ITEMS.filter((i) => i[1] === p).map((i) => {
      const v = st[i[0]] || "";
      return `<li class="dc-i ${v}"><div class="dc-t"><b>${esc(b(i[2], i[3]))}</b><small>${esc(b("المتوقع: ", "Expected: "))}${esc(b(i[4], i[5]))}</small></div><div class="dc-b" role="group" aria-label="${esc(b("النتيجة", "Result"))}"><button type="button" data-dc="${i[0]}:ok" aria-pressed="${v === "ok"}">${b("نجحت", "Pass")}</button><button type="button" data-dc="${i[0]}:no" aria-pressed="${v === "no"}">${b("فشلت", "Fail")}</button></div></li>`;
    }).join("")}</ul></section>`).join("");
    return `<header class="adm-head"><div><h1>${b("فحص الأجهزة الحقيقية", "Real-device checks")}</h1><p>${b("جرّب الخطوات بنفسك على أجهزتك وسجّل النتيجة. تُحفظ في هذا المتصفح فقط.", "Run the steps yourself on your devices and record the result. Saved in this browser only.")}</p></div></header>
      <div class="sy-card dc-top"><b id="dc-sum">${N(done)} / ${N(ITEMS.length)} ${b("نجحت", "passed")}${bad ? ` · ${N(bad)} ${b("فشلت", "failed")}` : ""}</b><span><button type="button" class="btn btn-line sm" data-dc="copy">${b("نسخ التقرير", "Copy report")}</button> <button type="button" class="btn btn-line sm" data-dc="reset">${b("مسح النتائج", "Clear results")}</button></span></div>${groups}`;
  }

  function report() {
    const st = load(), L = { ok: "✔", no: "✘", "": "·" };
    return b("تقرير فحص الأجهزة", "Device check report") + " " + new Date().toISOString().slice(0, 10) + "\n" + ITEMS.map((i) => `${L[st[i[0]] || ""]} [${b(...PL[i[1]])}] ${b(i[2], i[3])}`).join("\n");
  }

  function wire(el) {
    el.addEventListener("click", async (e) => {
      const t = e.target.closest("[data-dc]"); if (!t) return;
      const k = t.dataset.dc;
      if (k === "copy") { try { await navigator.clipboard.writeText(report()); X.toast(b("تم نسخ التقرير.", "Report copied.")); } catch (z) { X.toast(b("تعذّر النسخ.", "Could not copy."), true); } return; }
      if (k === "reset") { if (await X.confirmDlg(b("مسح النتائج", "Clear results"), b("سيُمسح تسجيل نتائج هذا المتصفح فقط.", "Only this browser's recorded results are cleared."), b("مسح", "Clear"), true)) { save({}); el.innerHTML = view(); } return; }
      const [id, v] = k.split(":"), st = load();
      if (st[id] === v) delete st[id]; else st[id] = v;
      save(st); const y = window.scrollY; el.innerHTML = view(); window.scrollTo(0, y);
    });
  }
  window.ADEVCHECK = { init(ctx) { X = ctx; }, view, wire: (el) => { el.innerHTML = view(); wire(el); } };
})();
