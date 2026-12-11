/* صفحة تثبيت التطبيق (#/install) — وحدة مستقلة (PWA، المرحلة 2).
   تكشف النظام والمتصفح وتعرض التعليمات المناسبة فقط، وزر التثبيت الحقيقي حيث يدعمه المتصفح (beforeinstallprompt)،
   وخطوات يدوية لآيفون/آيباد (بلا زر وهمي)، ورمز QR حقيقي يُولَّد محليًا (js/qr.js). تعتمد على window.PWA (js/pwa.js). */
(function () {
  "use strict";
  const ua = navigator.userAgent || "";
  const touch = (navigator.maxTouchPoints || 0) > 1;

  function detect() {
    const ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && touch);
    const ios = /iPhone|iPod/.test(ua) || ipad;
    const android = /Android/i.test(ua);
    const os = ios ? "ios" : android ? "android" : /Windows/.test(ua) ? "windows" : /Mac/.test(ua) ? "mac" : /Linux|CrOS/.test(ua) ? "linux" : "other";
    const inApp = /FBAN|FBAV|FB_IAB|Instagram|Line\/|MicroMessenger|Snapchat|musical_ly|TikTok|Twitter|Telegram|; wv\)/i.test(ua);
    let browser = "other";
    if (/EdgA|EdgiOS|Edg\//.test(ua)) browser = "edge";
    else if (/SamsungBrowser/i.test(ua)) browser = "samsung";
    else if (/OPR\/|OPiOS|Opera/i.test(ua)) browser = "opera";
    else if (/Firefox|FxiOS/i.test(ua)) browser = "firefox";
    else if (/Chrome|CriOS/i.test(ua)) browser = "chrome";
    else if (/Safari/i.test(ua)) browser = "safari";
    return { os, ios, ipad, android, inApp, browser, group: ios ? "ios" : android ? "android" : "desktop" };
  }

  const P = {
    share: '<path d="M12 15V3"/><path d="M8 7l4-4 4 4"/><path d="M5 11v8a2 2 0 002 2h10a2 2 0 002-2v-8"/>',
    plus: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/>',
    dots: '<circle cx="12" cy="5" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="12" cy="19" r="1.7"/>',
    install: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M12 7v5M9.5 10l2.5 2.5 2.5-2.5M8 20h8"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    open: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18"/>',
    phone: '<rect x="7" y="2" width="10" height="20" rx="2.5"/><path d="M11 18h2"/>',
    monitor: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 012-2h9"/>',
    bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0116 0"/>',
    full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    warn: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>'
  };
  const ic = (n, s, cls) => '<svg class="ic ' + (cls || "") + '" width="' + (s || 22) + '" height="' + (s || 22) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (P[n] || "") + "</svg>";

  let L = "ar", D = null, tab = "android", msg = "";
  const t = (a, e) => (L === "ar" ? a : e);
  const installUrl = () => location.origin + "/install/";
  const pwa = () => window.PWA || { state: () => ({}), install: async () => "unavailable" };

  /* الخطوات حسب المجموعة والمتصفح: [أيقونة، نص عربي، نص إنجليزي] */
  function steps(g, br, d) {
    const own = d.group === g;
    if (g === "android") {
      if (own && d.inApp) return { note: [t("أنت داخل متصفح تطبيق آخر. افتح الرابط في Chrome أولًا ثم اتبع الخطوات.", "You are inside another app's browser. Open this link in Chrome first, then follow the steps."), "warn"], list: [["copy", "انسخ رابط الصفحة من قائمة التطبيق", "Copy the page link from the app menu"], ["globe", "الصقه في متصفح Chrome وافتحه", "Paste it into Chrome and open it"], ["dots", "اضغط ⋮ ثم «تثبيت التطبيق»", "Tap ⋮ then “Install app”"], ["check", "أكّد التثبيت", "Confirm the installation"]] };
      if (own && br === "samsung") return { list: [["menu", "اضغط زر القائمة ≡ أسفل الشاشة", "Tap the ≡ menu button at the bottom"], ["plus", "اختر «إضافة الصفحة إلى» ثم «الشاشة الرئيسية»", "Choose “Add page to” then “Home screen”"], ["check", "اضغط «إضافة» للتأكيد", "Tap “Add” to confirm"], ["open", "افتح التطبيق من الشاشة الرئيسية", "Open the app from your home screen"]] };
      if (own && br === "firefox") return { list: [["dots", "اضغط ⋮ في أعلى المتصفح", "Tap ⋮ at the top of the browser"], ["install", "اختر «تثبيت» أو «إضافة إلى الشاشة الرئيسية»", "Choose “Install” or “Add to Home screen”"], ["check", "أكّد التثبيت", "Confirm the installation"], ["open", "افتح التطبيق من الشاشة الرئيسية", "Open the app from your home screen"]] };
      return { list: [["dots", "اضغط ⋮ في أعلى المتصفح", "Tap ⋮ at the top of the browser"], ["install", "اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»", "Choose “Install app” or “Add to Home screen”"], ["check", "أكّد بالضغط على «تثبيت»", "Confirm by tapping “Install”"], ["open", "افتح التطبيق من الشاشة الرئيسية", "Open the app from your home screen"]] };
    }
    if (g === "ios") {
      if (own && d.inApp) return { note: [t("أنت داخل متصفح تطبيق آخر ولا يدعم الإضافة. انسخ الرابط وافتحه في Safari.", "You are inside another app's browser, which cannot add to the home screen. Copy the link and open it in Safari."), "warn"], list: [["copy", "انسخ رابط الصفحة", "Copy the page link"], ["globe", "افتح Safari والصق الرابط", "Open Safari and paste the link"], ["share", "اضغط زر المشاركة", "Tap the Share button"], ["plus", "اختر «إضافة إلى الشاشة الرئيسية» ثم «إضافة»", "Choose “Add to Home Screen” then “Add”"]] };
      const share = d.ipad ? ["share", "اضغط زر المشاركة في أعلى الشاشة بجانب شريط العنوان", "Tap the Share button at the top, next to the address bar"] : ["share", "اضغط زر المشاركة في أسفل الشاشة (مربع وسهم لأعلى)", "Tap the Share button at the bottom (square with an up arrow)"];
      const res = { list: [share, ["plus", "مرّر للأسفل واختر «إضافة إلى الشاشة الرئيسية»", "Scroll down and choose “Add to Home Screen”"], ["check", "اضغط «إضافة» في أعلى النافذة", "Tap “Add” at the top of the sheet"], ["open", "افتح التطبيق من الشاشة الرئيسية", "Open the app from your home screen"]] };
      if (own && br !== "safari") res.note = [t("يُفضَّل استخدام Safari. إن لم تجد الخيار في متصفحك الحالي فافتح الرابط في Safari.", "Safari is recommended. If you do not see the option in your current browser, open the link in Safari."), "globe"];
      return res;
    }
    /* سطح المكتب */
    if (own && d.os === "mac" && br === "safari") return { list: [["menu", "من شريط القائمة اختر «ملف»", "From the menu bar choose “File”"], ["plus", "اختر «إضافة إلى Dock»", "Choose “Add to Dock”"], ["check", "أكّد بالضغط على «إضافة»", "Confirm by clicking “Add”"], ["open", "افتح التطبيق من Dock أو Launchpad", "Open the app from the Dock or Launchpad"]], note: [t("يتطلب Safari 17 أو أحدث على macOS Sonoma أو أحدث.", "Requires Safari 17 or later on macOS Sonoma or later."), "globe"] };
    if (own && br === "firefox") return { note: [t("Firefox لا يدعم تثبيت المواقع كتطبيقات على الحاسوب. استخدم Chrome أو Edge، أو ثبّت التطبيق على هاتفك عبر رمز QR.", "Firefox does not support installing sites as apps on desktop. Use Chrome or Edge, or install on your phone with the QR code."), "warn"], list: [["globe", "افتح هذه الصفحة في Chrome أو Edge", "Open this page in Chrome or Edge"], ["install", "اضغط أيقونة التثبيت في شريط العنوان", "Click the install icon in the address bar"], ["check", "أكّد بالضغط على «تثبيت»", "Confirm by clicking “Install”"]] };
    if (own && br === "edge") return { list: [["install", "اضغط أيقونة التثبيت في يمين شريط العنوان", "Click the install icon at the right of the address bar"], ["dots", "أو من القائمة ⋯ اختر «التطبيقات» ثم «تثبيت هذا الموقع كتطبيق»", "Or open the ⋯ menu, choose “Apps” then “Install this site as an app”"], ["check", "أكّد بالضغط على «تثبيت»", "Confirm by clicking “Install”"], ["open", "افتح التطبيق من قائمة ابدأ أو سطح المكتب", "Open the app from the Start menu or desktop"]] };
    return { list: [["install", "اضغط أيقونة التثبيت في يمين شريط العنوان", "Click the install icon at the right of the address bar"], ["dots", "أو من القائمة ⋮ اختر «حفظ ومشاركة» ثم «تثبيت الصفحة كتطبيق»", "Or open the ⋮ menu, choose “Save and share” then “Install page as app”"], ["check", "أكّد بالضغط على «تثبيت»", "Confirm by clicking “Install”"], ["open", "افتح التطبيق من قائمة التطبيقات أو سطح المكتب", "Open the app from your apps list or desktop"]] };
  }

  function statusBlock() {
    const s = pwa().state(), d = D;
    let k = "manual", title, text, action = "";
    if (s.standalone) { k = "on"; title = t("أنت تستخدم التطبيق الآن", "You are using the app"); text = t("المنصة مفتوحة كتطبيق مثبَّت على هذا الجهاز.", "The platform is open as an installed app on this device."); }
    else if (s.installed) { k = "done"; title = t("يبدو أن التطبيق مثبَّت على هذا الجهاز", "The app appears to be installed on this device"); text = t("افتحه من الشاشة الرئيسية أو قائمة التطبيقات. إن حذفته سابقًا فاتبع خطوات التثبيت أدناه.", "Open it from your home screen or apps list. If you removed it earlier, follow the steps below."); }
    else if (s.canInstall) { k = "ready"; title = t("جاهز للتثبيت", "Ready to install"); text = t("اضغط الزر لتثبيت المنصة كتطبيق على جهازك بنقرة واحدة.", "Tap the button to install the platform as an app in one step."); action = '<button type="button" class="btn amber" id="inst-go">' + ic("install", 20) + " " + t("ثبّت التطبيق الآن", "Install the app now") + "</button>"; }
    else if (d.ios) { title = t("التثبيت على آيفون وآيباد يدويًا", "Installing on iPhone and iPad is manual"); text = t("لا يوفّر iOS زر تثبيت للمواقع. اتبع الخطوات القصيرة أدناه (مشاركة ← إضافة إلى الشاشة الرئيسية).", "iOS does not offer an install button for websites. Follow the short steps below (Share → Add to Home Screen)."); }
    else if (!s.supported) { k = "warn"; title = t("هذا المتصفح لا يدعم التثبيت التلقائي", "This browser does not support automatic install"); text = t("جرّب Chrome أو Edge، أو اتبع الخطوات اليدوية أدناه إن وُجدت لمتصفحك.", "Try Chrome or Edge, or follow the manual steps below if they exist for your browser."); }
    else if (d.group === "desktop" && (d.browser === "chrome" || d.browser === "edge")) { title = t("ثبّت من شريط عنوان المتصفح", "Install from the browser address bar"); text = t("ابحث عن أيقونة التثبيت في يمين شريط العنوان (كما في الرسم أدناه) أو استخدم قائمة المتصفح. إن لم تظهر فحدّث الصفحة مرة واحدة.", "Look for the install icon at the right of the address bar (as drawn below) or use the browser menu. If it is missing, reload the page once."); }
    else { title = t("اتبع الخطوات لتثبيت التطبيق", "Follow the steps to install the app"); text = t("لم يعرض المتصفح نافذة التثبيت بعد. يمكنك التثبيت يدويًا من قائمة المتصفح كما في الخطوات أدناه.", "The browser has not offered the install prompt yet. You can install manually from the browser menu as shown below."); }
    const icon = k === "on" || k === "done" ? "check" : k === "warn" ? "warn" : k === "ready" ? "install" : "phone";
    return '<div class="inst-st inst-' + k + '" role="status" aria-live="polite"><span class="inst-sti">' + ic(icon, 28) + '</span><div class="inst-stt"><h2>' + title + "</h2><p>" + text + "</p>" + (msg ? '<p class="inst-msg">' + msg + "</p>" : "") + "</div>" + (action ? '<div class="inst-sta">' + action + "</div>" : "") + "</div>";
  }

  function panelBlock() {
    const g = tab, br = D.group === g ? D.browser : g === "android" ? "chrome" : g === "ios" ? "safari" : "chrome";
    const r = steps(g, br, D);
    const own = D.group === g, art = window.INSTALL_ART;
    let v = "";
    if (g === "android") v = own && (D.inApp || br === "samsung" || br === "firefox") ? "" : "android";
    else if (g === "ios") v = own && D.inApp ? "" : D.ipad ? "ipad" : "iphone";
    else v = own && br === "firefox" ? "" : own && D.os === "mac" && br === "safari" ? "safari" : "chrome";
    const note = r.note ? '<p class="inst-note">' + ic(r.note[1], 18) + "<span>" + r.note[0] + "</span></p>" : "";
    return note + '<ol class="inst-steps">' + r.list.map((s, i) => { const shot = v && art ? art.get(v, i) : ""; return '<li class="inst-step"><span class="inst-n">' + (i + 1) + '</span><span class="inst-si">' + ic(s[0], 26) + "</span><p>" + t(s[1], s[2]) + "</p>" + (shot ? '<div class="inst-shot inst-shot-' + v + '">' + shot + "</div>" : "") + "</li>"; }).join("") + "</ol>";
  }

  function tabsBlock() {
    const tabs = [["android", "phone", t("أندرويد", "Android")], ["ios", "phone", t("آيفون / آيباد", "iPhone / iPad")], ["desktop", "monitor", t("حاسوب", "Desktop")]];
    return '<div class="inst-tabs" role="tablist" aria-label="' + t("نوع الجهاز", "Device type") + '">' + tabs.map((x) => '<button type="button" role="tab" class="inst-tab' + (tab === x[0] ? " on" : "") + '" data-tab="' + x[0] + '" aria-selected="' + (tab === x[0]) + '">' + ic(x[1], 20) + "<span>" + x[2] + "</span>" + (D.group === x[0] ? '<em class="inst-me">' + t("جهازك", "Your device") + "</em>" : "") + "</button>").join("") + "</div>";
  }

  function qrBlock() {
    let svg = "";
    try { svg = window.QR ? window.QR.svg(installUrl(), { size: 188, label: t("رمز QR لصفحة التثبيت", "QR code for the install page") }) : ""; } catch (e) { svg = ""; }
    return '<aside class="inst-qr"><h3>' + t("ثبّتها على هاتفك", "Install it on your phone") + "</h3><p>" + t("وجّه كاميرا هاتفك نحو الرمز لفتح صفحة التثبيت.", "Point your phone camera at the code to open the install page.") + '</p><div class="inst-qrc">' + svg + '</div><p class="inst-url" dir="ltr">' + installUrl().replace(/^https?:\/\//, "") + '</p><button type="button" class="btn btn-line" id="inst-copy">' + ic("copy", 18) + " " + t("نسخ الرابط", "Copy link") + "</button></aside>";
  }

  function whyBlock() {
    const items = [["full", t("شاشة كاملة", "Full screen"), t("تُفتح المنصة بلا شريط المتصفح مثل أي تطبيق.", "The platform opens without browser bars, like any app.")], ["bolt", t("وصول أسرع", "Faster access"), t("أيقونة على شاشتك الرئيسية تفتح مباشرة على المنصة.", "An icon on your home screen that opens straight to the platform.")], ["user", t("حسابك كما هو", "Same account"), t("نفس تسجيل الدخول والدورات والنتائج، بلا أي تغيير.", "Same login, courses and results, nothing changes.")]];
    return '<ul class="inst-why">' + items.map((x) => "<li>" + ic(x[0], 26) + "<div><h3>" + x[1] + "</h3><p>" + x[2] + "</p></div></li>").join("") + "</ul>";
  }

  function faqBlock() {
    const q = [[t("لا يظهر زر التثبيت، لماذا؟", "I do not see an install button. Why?"), t("يعرضه المتصفح فقط عند توفر شروط التثبيت، وقد لا يعرضه إن كان التطبيق مثبَّتًا أو إن رفضت النافذة مؤخرًا. استخدم الخطوات اليدوية أعلاه، وهي تعمل دائمًا.", "The browser shows it only when install conditions are met, and may hide it if the app is already installed or you recently dismissed it. Use the manual steps above, which always work.")], [t("هل يشغل التطبيق مساحة كبيرة؟", "Does the app take up much space?"), t("لا. هو اختصار للمنصة نفسها ويحفظ ملفات واجهة خفيفة فقط، ولا يحفظ أسئلة الاختبارات ولا بيانات حسابك.", "No. It is a shortcut to the platform itself and stores only light interface files, never exam questions or your account data.")], [t("كيف أحذف التطبيق؟", "How do I remove the app?"), t("مثل أي تطبيق: اضغط مطولًا على أيقونته واختر الحذف، أو من إعدادات المتصفح على الحاسوب. حسابك على المنصة لا يتأثر.", "Like any app: long-press its icon and remove it, or use the browser settings on desktop. Your platform account is not affected.")]];
    return '<div class="faq inst-faq">' + q.map((x) => '<div class="faq-i"><button type="button" class="faq-q" aria-expanded="false"><span>' + x[0] + '</span></button><div class="faq-a"><p>' + x[1] + "</p></div></div>").join("") + "</div>";
  }

  function html(lang) {
    L = lang === "en" ? "en" : "ar"; D = detect(); tab = D.group; msg = "";
    const hd = '<section class="phead"><div class="wrap"><h1>' + t("ثبّت تطبيق المنصة", "Install the platform app") + '</h1><p class="lead">' + t("افتح منصة أحمد الديب من شاشتك الرئيسية كتطبيق كامل على أندرويد وآيفون وآيباد وويندوز وماك، بلا متجر تطبيقات.", "Open the Ahmed Aldeib platform from your home screen as a full app on Android, iPhone, iPad, Windows and Mac, with no app store.") + "</p></div></section>";
    return hd + '<section class="sec inst"><div class="wrap narrow"><div id="inst-status">' + statusBlock() + '</div><div class="inst-grid"><div class="inst-main"><div id="inst-tabs">' + tabsBlock() + '</div><div id="inst-panel" class="inst-panel" role="tabpanel">' + panelBlock() + "</div></div>" + qrBlock() + "</div>" + whyBlock() + '<h2 class="inst-h2">' + t("أسئلة سريعة", "Quick questions") + "</h2>" + faqBlock() + dataBlock() + "</div></section>";
  }

  /* حالة بيانات التطبيق المخزنة على الجهاز + مسحها (ملفات المنصة الثابتة فقط، لا بيانات حسابك) */
  function dataBlock() {
    const s = pwa().state(); if (!s.supported) return "";
    return '<h2 class="inst-h2">' + t("بيانات التطبيق على جهازك", "App data on your device") + '</h2><div class="inst-data" id="inst-data"><p>' + t("يخزّن التطبيق ملفات المنصة الثابتة فقط (التصميم والأكواد والصور) ليفتح أسرع. لا تُخزَّن الدروس ولا الاختبارات ولا الإجابات ولا بيانات حسابك، وتبقى الدورات متاحة بالاتصال بالإنترنت.", "The app stores only static platform files (design, code, images) to open faster. Lessons, exams, answers and your account data are never stored, and courses stay available online.") + '</p><p class="inst-dm" id="inst-dm" aria-live="polite"></p><div class="inst-dbtn"><button type="button" class="btn btn-line sm" id="inst-upd">' + t("البحث عن تحديث", "Check for updates") + '</button><button type="button" class="btn btn-line sm" id="inst-clr">' + t("مسح بيانات التطبيق", "Clear app data") + '</button></div></div>';
  }
  async function wireData(view) {
    const dm = view.querySelector("#inst-dm"); if (!dm) return;
    const show = async () => { const r = await pwa().cacheStatus(); if (!r) { dm.textContent = t("التطبيق لم يبدأ التخزين بعد.", "The app has not started storing files yet."); return; } const n = r.caches.reduce((a, c) => a + c.entries, 0); dm.textContent = t("عدد الملفات المخزنة: ", "Stored files: ") + n; };
    show();
    const u = view.querySelector("#inst-upd"); if (u) u.onclick = async () => { u.disabled = true; const st = await pwa().checkUpdate(); dm.textContent = st.updateReady ? t("يتوفر إصدار جديد، ستظهر لك رسالة التحديث.", "A new version is available; you will see the update prompt.") : t("أنت على آخر إصدار.", "You are on the latest version."); u.disabled = false; };
    const c = view.querySelector("#inst-clr"); if (c) c.onclick = async () => { c.disabled = true; await pwa().clearCaches(); await show(); c.disabled = false; };
  }

  let root = null, wired = false;
  function refresh() {
    if (!root || !root.isConnected || !root.querySelector("#inst-status")) return;
    const st = root.querySelector("#inst-status"); st.innerHTML = statusBlock(); wireStatus(st);
  }
  function wireStatus(st) {
    const go = st.querySelector("#inst-go");
    if (go) go.onclick = async () => {
      go.disabled = true; const r = await pwa().install();
      msg = r === "accepted" ? t("تم التثبيت بنجاح. ستجد التطبيق على جهازك.", "Installed successfully. You will find the app on your device.") : r === "dismissed" ? t("أُلغي التثبيت. يمكنك المحاولة في أي وقت.", "Installation was cancelled. You can try again any time.") : t("تعذّر بدء التثبيت الآن. استخدم الخطوات اليدوية أدناه.", "Could not start the install now. Use the manual steps below.");
      refresh();
    };
  }
  function bind(view) {
    root = view; wireStatus(view.querySelector("#inst-status"));
    bind2(view); wireData(view);
    const cp = view.querySelector("#inst-copy");
    if (cp) cp.onclick = async () => { let ok = false; try { await navigator.clipboard.writeText(installUrl()); ok = true; } catch (e) { const ta = document.createElement("textarea"); ta.value = installUrl(); document.body.appendChild(ta); ta.select(); try { ok = document.execCommand("copy"); } catch (x) {} ta.remove(); } cp.lastChild.textContent = " " + (ok ? t("تم النسخ", "Copied") : t("انسخه يدويًا", "Copy manually")); setTimeout(() => { cp.lastChild.textContent = " " + t("نسخ الرابط", "Copy link"); }, 2200); };
    if (!wired && window.PWA) { wired = true; window.PWA.onChange(refresh); }
  }
  function bind2(view) { view.querySelectorAll(".inst-tab").forEach((b) => b.onclick = () => { tab = b.dataset.tab; view.querySelector("#inst-tabs").innerHTML = tabsBlock(); view.querySelector("#inst-panel").innerHTML = panelBlock(); bind2(view); }); }

  /* ---- نقاط الدخول إلى صفحة التثبيت من بقية المنصة (المرحلة 3) ---- */
  const lg = () => ((document.documentElement.lang || "ar").slice(0, 2) === "en" ? "en" : "ar");
  const tt = (a, e) => (lg() === "ar" ? a : e);
  const std = () => !!(window.PWA && window.PWA.isStandalone());
  const BKEY = "pmlms.pwa.banner";
  const dismissed = () => { try { return localStorage.getItem(BKEY) === "1"; } catch (e) { return false; } };
  /* زر في الرأس: أيقونة فقط على الحاسوب ومعها نص في قائمة الجوال؛ يختفي داخل التطبيق المثبَّت */
  function navBtn(li) { if (std()) return ""; const l = tt("ثبّت التطبيق", "Install the app"); return '<a class="lang inst-hd' + (li ? ' li' : '') + '" href="#/install" title="' + l + '" aria-label="' + l + '">' + ic("install", 18) + '<span class="lbl">' + l + "</span></a>"; }
  function footLink() { return std() ? "" : '<a href="#/install">' + tt("ثبّت التطبيق", "Install the app") + "</a>"; }
  function hint() { if (std()) return ""; return '<p class="inst-hint">' + ic("phone", 18) + '<a href="#/install">' + tt("ثبّت التطبيق على جهازك للدخول بنقرة واحدة", "Install the app on your device for one-tap access") + "</a></p>"; }
  /* بانر لوحة المتدرب: يُخفى بعد الإغلاق أو إذا كان التطبيق مثبَّتًا */
  function banner() {
    const s = window.PWA ? window.PWA.state() : {};
    if (std() || s.installed || dismissed()) return "";
    return '<div class="inst-bn" role="region" aria-label="' + tt("تثبيت التطبيق", "Install the app") + '"><span class="inst-bni">' + ic("install", 22) + "</span><p><b>" + tt("ثبّت تطبيق المنصة", "Install the platform app") + "</b><span>" + tt("افتح دوراتك من شاشتك الرئيسية بنقرة واحدة وبشاشة كاملة.", "Open your courses from your home screen in one tap, full screen.") + '</span></p><button type="button" class="btn amber sm" data-inst-go>' + tt("ثبّت الآن", "Install now") + '</button><button type="button" class="inst-bnx" data-inst-close aria-label="' + tt("إغلاق", "Close") + '">×</button></div>';
  }
  document.addEventListener("click", async (e) => {
    const x = e.target.closest && e.target.closest("[data-inst-close],[data-inst-go]"); if (!x) return;
    if (x.hasAttribute("data-inst-close")) { try { localStorage.setItem(BKEY, "1"); } catch (er) {} const b = x.closest(".inst-bn"); if (b) b.remove(); return; }
    if (window.PWA && window.PWA.canInstall()) { const r = await window.PWA.install(); if (r === "accepted") { const b = x.closest(".inst-bn"); if (b) b.remove(); } } else location.hash = "#/install";
  });

  window.INSTALL = { html, bind, detect, navBtn, footLink, hint, banner };
})();
