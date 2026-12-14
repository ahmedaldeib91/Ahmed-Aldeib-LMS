/* صورة المتدرب: تُقصّ مربعة وتُصغَّر في المتصفح ثم تُرفع إلى حاوية avatars الخاصة (<uid>/avatar.jpg). */
(function () {
  const BUCKET = "avatars", SIZE = 320, MAX_IN = 10 * 1024 * 1024, TTL = 50 * 60 * 1000;
  const C = () => window.CLOUD, uid = () => (C() && C().user ? C().user.id : "");
  let cache = { uid: "", url: "", t: 0 }, pending = null;
  const store = () => C().client.storage.from(BUCKET), path = () => uid() + "/avatar.jpg";

  function load() {
    const id = uid(); if (!id) return Promise.resolve("");
    if (cache.uid === id && Date.now() - cache.t < TTL) return Promise.resolve(cache.url);
    if (pending && pending.id === id) return pending.p;
    const p = (async () => {
      let url = "";
      try {
        const l = await store().list(id, { limit: 5 });
        if (l.error) return "";
        if ((l.data || []).some((f) => f.name === "avatar.jpg")) { const s = await store().createSignedUrl(path(), 3600); if (s.error) return ""; url = s.data.signedUrl; }
      } catch (e) { return ""; }
      if (uid() === id) cache = { uid: id, url, t: Date.now() };
      return url;
    })().finally(() => (pending = null));
    pending = { id, p }; return p;
  }

  const img = (url, cls) => { const i = document.createElement("img"); i.src = url; i.alt = ""; i.className = cls; i.decoding = "async"; return i; };
  /* تضع الصورة في دائرة اللوحة وفي زر الحساب بالترويسة؛ وتُبقي الحرف أو الأيقونة إن لم توجد */
  function apply(url) {
    document.querySelectorAll(".db-av, .av-prev").forEach((el) => {
      if (el.dataset.letter === undefined) el.dataset.letter = el.textContent;
      if (url) el.replaceChildren(img(url, "av-img")); else el.textContent = el.dataset.letter;
    });
    const a = document.querySelector('.hdr .actions a[href="#/dashboard"]');
    if (a) {
      const old = a.querySelector(".uav"), icon = a.querySelector("svg");
      if (old) old.remove();
      if (icon) icon.style.display = url ? "none" : "";
      if (url) a.prepend(img(url, "uav"));
    }
    const rm = document.getElementById("av-rm"); if (rm) rm.hidden = !url;
  }
  const paint = () => { if (!uid()) return; load().then(apply); };

  async function shrink(file) {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const side = Math.min(bmp.width, bmp.height), cv = document.createElement("canvas"); cv.width = cv.height = SIZE;
    const g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, SIZE, SIZE);
    g.imageSmoothingQuality = "high"; g.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
    bmp.close();
    return new Promise((res, rej) => cv.toBlob((x) => (x ? res(x) : rej(new Error("encode"))), "image/jpeg", 0.85));
  }

  const box = () => `<section class="db-box av-box"><span class="av-prev" aria-hidden="true">${(window.LMS && window.LMS.S.name ? window.LMS.S.name.trim()[0] : "؟").toUpperCase().replace(/[<&]/g, "")}</span>
    <div><h3>صورتك الشخصية</h3><p class="db-muted">JPG أو PNG أو WebP. تُقص مربعة تلقائيًا، ولا يراها غيرك وإدارة المنصة.</p>
    <div class="db-act"><label class="btn" for="av-file">اختيار صورة</label><input id="av-file" class="av-file" type="file" accept="image/jpeg,image/png,image/webp"><button type="button" class="btn alt" id="av-rm" hidden>حذف الصورة</button></div>
    <p class="db-msg" id="av-msg" role="status"></p></div></section>`;

  function bind(view) {
    const f = view.querySelector("#av-file"), rm = view.querySelector("#av-rm"), msg = view.querySelector("#av-msg");
    const say = (t, ok) => { if (msg) { msg.textContent = t; msg.className = "db-msg " + (ok ? "ok" : "bad"); } };
    if (f) f.onchange = async () => {
      const file = f.files && f.files[0]; f.value = ""; if (!file) return;
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return say("اختر صورة بصيغة JPG أو PNG أو WebP.");
      if (file.size > MAX_IN) return say("حجم الصورة أكبر من 10 ميغابايت.");
      say("جارٍ رفع الصورة…", true);
      let blob; try { blob = await shrink(file); } catch (e) { return say("تعذّرت قراءة هذه الصورة. جرّب صورة أخرى."); }
      const r = await store().upload(path(), blob, { contentType: "image/jpeg", upsert: true, cacheControl: "60" });
      if (r.error) return say("تعذّر رفع الصورة. تحقق من الاتصال وحاول مرة أخرى.");
      cache.t = 0; apply(await load()); say("تم حفظ صورتك.", true);
    };
    if (rm) rm.onclick = async () => {
      if (!window.confirm("حذف صورتك الشخصية؟")) return;
      const r = await store().remove([path()]);
      if (r.error) return say("تعذّر حذف الصورة. حاول مرة أخرى.");
      cache = { uid: uid(), url: "", t: Date.now() }; apply(""); say("حُذفت الصورة.", true);
    };
  }

  /* لوحة الإدارة: كل دائرة تحمل data-av تأخذ صورة صاحبها إن وُجدت (القراءة للمدير تسمح بها سياسة التخزين) */
  const seen = new Map();
  let timer = 0;
  async function admin() {
    const els = [...document.querySelectorAll(".av[data-av]:not([data-avd])")];
    if (!els.length || !uid()) return;
    els.forEach((e) => (e.dataset.avd = "1"));
    const now = Date.now(), ids = [...new Set(els.map((e) => e.dataset.av))].filter((id) => id && !(seen.has(id) && now - seen.get(id).t < TTL));
    for (let i = 0; i < ids.length; i += 100) {
      const part = ids.slice(i, i + 100);
      try {
        const r = await store().createSignedUrls(part.map((id) => id + "/avatar.jpg"), 3600);
        if (r.error) continue;
        part.forEach((id, k) => { const x = (r.data || [])[k]; seen.set(id, { t: now, url: x && !x.error ? x.signedUrl : "" }); });
      } catch (e) { /* تبقى الحروف */ }
    }
    els.forEach((e) => { const x = seen.get(e.dataset.av); if (x && x.url && e.isConnected) { const i = img(x.url, "av-img"), letter = e.textContent; i.onerror = () => (e.textContent = letter); e.replaceChildren(i); } });
  }
  new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(admin, 60); }).observe(document.body, { childList: true, subtree: true });

  window.AVATAR = { box, bind, paint };
})();
