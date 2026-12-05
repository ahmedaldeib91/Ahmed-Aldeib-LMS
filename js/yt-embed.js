/* YTU — الأداة المركزية لروابط يوتيوب (المحلل، التحقق، الـ embed، المشغّل). تُستخدم في لوحة الإدارة وصفحة الدرس.
   ملاحظة: إخفاء الرابط ليس ضمانًا لحماية الفيديو؛ الصلاحيات تحمي صفحة الدرس في المنصة فقط. */
(function () {
  "use strict";
  const ID = /^[A-Za-z0-9_-]{11}$/;
  const HOSTS = { "youtu.be": 1, "youtube.com": 1, "www.youtube.com": 1, "m.youtube.com": 1, "youtube-nocookie.com": 1, "www.youtube-nocookie.com": 1 };
  const ar = () => (document.documentElement.lang || "ar").slice(0, 2) !== "en";
  const MSG = {
    empty: ["الرابط فارغ.", "The link is empty."],
    invalid_video_url: ["الرابط غير صالح. الصق رابط يوتيوب كاملًا يبدأ بـ https://", "Invalid link. Paste a full YouTube link starting with https://"],
    external_video_domain: ["الرابط ليس من يوتيوب. المسموح فقط روابط youtube.com أو youtu.be", "Not a YouTube link. Only youtube.com or youtu.be links are allowed."],
    invalid_video_id: ["لم نجد معرّف فيديو صحيحًا في الرابط (11 حرفًا). تأكد من نسخ رابط فيديو وليس قناة أو قائمة تشغيل.", "No valid video ID found (11 characters). Make sure it is a video link, not a channel or playlist."],
    p2: ["الفيديو غير متاح أو لا يمكن تشغيله هنا.", "This video cannot be played here."],
    p100: ["الفيديو غير موجود أو محذوف أو خاص.", "The video was not found, was removed, or is private."],
    p101: ["الفيديو غير متاح للتشغيل هنا: قد يكون محذوفًا أو خاصًا أو صاحبه عطّل التضمين أو مقيّد في منطقتك.", "This video cannot be played here: it may be deleted, private, embedding-disabled or region-restricted."],
    timeout: ["تعذّر تحميل المشغّل. تحقق من الاتصال بالإنترنت ثم أعد المحاولة.", "The player could not load. Check your connection and try again."]
  };
  const msg = (k) => (MSG[k] || MSG.invalid_video_url)[ar() ? 0 : 1];
  const err = (code) => ({ ok: false, code, error: msg(code) });

  /* parse(url) → { ok, id, kind, embedUrl, watchUrl } أو { ok:false, code, error } */
  function parse(raw) {
    const s = String(raw == null ? "" : raw).trim();
    if (!s) return err("empty");
    if (s.length > 500 || /[\s<>"'\\]/.test(s) || !/^https?:\/\//i.test(s)) return err("invalid_video_url");
    let u; try { u = new URL(s); } catch (e) { return err("invalid_video_url"); }
    if (u.username || u.password || u.port) return err("invalid_video_url");
    const h = u.hostname.toLowerCase();
    if (!HOSTS[h]) return err("external_video_domain");
    let id = null, kind = "watch", m;
    if (h === "youtu.be") { m = u.pathname.match(/^\/([^/]+)\/?$/); id = m && m[1]; }
    else if (u.pathname === "/watch") id = u.searchParams.get("v");
    else if ((m = u.pathname.match(/^\/(shorts|live|embed|v)\/([^/]+)\/?$/))) { kind = m[1]; id = m[2]; }
    if (!id || !ID.test(id)) return err("invalid_video_id");
    return { ok: true, id, kind, embedUrl: "https://www.youtube-nocookie.com/embed/" + id, watchUrl: "https://www.youtube.com/watch?v=" + id };
  }

  /* عنوان الـ iframe: معلمات مسموحة فقط؛ enablejsapi لقراءة أخطاء المشغّل لا غير */
  const src = (id) => "https://www.youtube-nocookie.com/embed/" + id + "?rel=0&playsinline=1&controls=1&iv_load_policy=3&modestbranding=1&autoplay=1&enablejsapi=1&origin=" + encodeURIComponent(location.origin);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const spin = () => '<div class="yt-load" role="status" aria-live="polite"><span class="yt-spin" aria-hidden="true"></span><span>' + (ar() ? "جارٍ تحميل الفيديو…" : "Loading video…") + "</span></div>";

  /* غلاف المنصة قبل التشغيل: صورة الفيديو وزر تشغيل خاص بنا، فلا تظهر عبارات يوتيوب ("Watch on YouTube") ولا عنوان القناة */
  const poster = (id) => '<button type="button" class="yt-poster" data-yt-play aria-label="' + (ar() ? "تشغيل الفيديو" : "Play video") + '"><img src="https://i.ytimg.com/vi/' + id + '/hqdefault.jpg" alt="" loading="lazy" decoding="async"><span class="yt-play" aria-hidden="true"></span></button>';

  /* قالب الحاوية؛ يُفعَّل بـ mount(root). لا يظهر أي نص للرابط */
  function html(url) {
    const p = parse(url);
    if (!p.ok) return '<div class="yt-box yt-err" role="alert"><div class="yt-msg"><p>' + esc(p.error) + "</p></div></div>";
    return '<div class="yt-box' + (p.kind === "shorts" ? " yt-v" : "") + '" data-yt="' + p.id + '">' + poster(p.id) + "</div>";
  }

  function fail(box, code) {
    box.classList.add("yt-err"); box.classList.remove("yt-ready");
    box.innerHTML = '<div role="alert" class="yt-msg"><p>' + esc(msg(code)) + '</p><button type="button" class="btn btn-line sm" data-yt-retry>' + (ar() ? "إعادة المحاولة" : "Retry") + "</button></div>";
    box.querySelector("[data-yt-retry]").onclick = () => { box.classList.remove("yt-err"); box.innerHTML = spin(); load(box); };
  }

  function load(box) {
    if (box._ytOn) return; box._ytOn = true;
    const id = box.getAttribute("data-yt"); if (!id) return;
    const f = document.createElement("iframe");
    f.title = ar() ? "فيديو الدرس" : "Lesson video"; f.src = src(id);
    f.allow = "accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen";
    f.allowFullscreen = true; f.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
    let timer;
    const stop = () => { clearTimeout(timer); window.removeEventListener("message", onMsg); box._ytOn = false; };
    const onMsg = (e) => {
      if (e.source !== f.contentWindow) return;
      let d = e.data; try { if (typeof d === "string") d = JSON.parse(d); } catch (x) { return; }
      if (d && d.event === "onError") { stop(); const c = +d.info; fail(box, c === 100 ? "p100" : c === 101 || c === 150 ? "p101" : "p2"); }
    };
    window.addEventListener("message", onMsg);
    f.onload = () => {
      clearTimeout(timer); box.classList.add("yt-ready"); const l = box.querySelector(".yt-load"); if (l) l.remove();
      try { f.contentWindow.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), "https://www.youtube-nocookie.com"); } catch (x) {}
    };
    timer = setTimeout(() => { if (!box.classList.contains("yt-ready")) { stop(); fail(box, "timeout"); } }, 20000);
    box.appendChild(f);
  }

  /* لا يُنشأ الـ iframe إلا عند ضغط المتدرب على زر التشغيل (مرة واحدة) */
  function mount(root) {
    (root || document).querySelectorAll(".yt-box[data-yt]:not([data-yt-m])").forEach((b) => {
      b.setAttribute("data-yt-m", "1");
      const btn = b.querySelector("[data-yt-play]");
      if (btn) btn.onclick = () => { b.innerHTML = spin(); load(b); };
      else load(b);
    });
  }

  window.YTU = { parse, html, mount, message: msg };
})();
