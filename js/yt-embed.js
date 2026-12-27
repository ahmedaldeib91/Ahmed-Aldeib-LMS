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

  /* عنوان الـ iframe: بلا أزرار يوتيوب ولا لوحة مفاتيحه؛ التحكم من شريط المنصة عبر enablejsapi */
  const src = (id) => "https://www.youtube-nocookie.com/embed/" + id + "?rel=0&playsinline=1&controls=0&disablekb=1&fs=0&iv_load_policy=3&modestbranding=1&autoplay=1&enablejsapi=1&origin=" + encodeURIComponent(location.origin);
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

  /* شريط تحكم المنصة: يغطي المشغّل بطبقة شفافة فلا يصل الضغط إلى عنوان الفيديو أو شعار يوتيوب أو المشاركة أو قائمة «نسخ الرابط» */
  const I = { play: "M8 5v14l11-7z", pause: "M6 5h4v14H6zM14 5h4v14h-4z", vol: "M4 9v6h4l5 4V5L8 9zM16 8.5a4.5 4.5 0 010 7z", next: "M6 5l9 7-9 7zM16 5h2.5v14H16z", mute: "M4 9v6h4l5 4V5L8 9zM15 9l6 6-1.4 1.4-6-6zM19.6 7.6L21 9l-6 6-1.4-1.4z", full: "M4 4h6v2H6v4H4zM14 4h6v6h-2V6h-4zM4 14h2v4h4v2H4zM18 14h2v6h-6v-2h4z" };
  const svg = (k) => '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="' + I[k] + '"/></svg>';
  const clock = (t) => { t = Math.max(0, Math.floor(t || 0)); const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), x = String(t % 60).padStart(2, "0"); return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + x; };
  const RATES = [1, 1.25, 1.5, 1.75, 2, 0.75];
  const btn = (act, inner, label) => '<button type="button" class="yt-b" data-a="' + act + '" aria-label="' + label + '" title="' + label + '">' + inner + "</button>";

  /* أشكال العلامة: إطار (الافتراضي) أو دائرة أو سهم أو رقم/كلمة. dir اتجاه السهم: down | up | left | right */
  const ARROW = '<svg viewBox="0 0 20 48"><path d="M8.4 2.6a1.6 1.6 0 013.2 0V33H18L10 48 2 33h6.4z"/></svg>';
  function markHtml(m) {
    const x = +m.x, y = +m.y, w = +m.w, h = +m.h, kind = m.kind || "box", ok = m.label === "✓" ? " ok" : "", tag = m.label ? '<b class="yt-tag' + ok + '" dir="auto">' + esc(m.label) + "</b>" : "";
    const pin = (dir, inner) => { const p = dir === "up" ? [x + w / 2, y + h] : dir === "right" ? [x, y + h / 2] : dir === "left" ? [x + w, y + h / 2] : [x + w / 2, y]; return '<span class="yt-pin ' + dir + '" style="left:' + p[0] * 100 + "%;top:" + p[1] * 100 + '%">' + inner + "</span>"; };
    /* علامة الصح للإجابة الصحيحة توضع بجانب السطر حتى لا تغطي نص الإجابة التي فوقها */
    const dir = ok ? "right" : ["up", "left", "right"].indexOf(m.dir) >= 0 ? m.dir : "down";
    if (kind === "arrow") return pin(dir, tag + ARROW);
    if (kind === "label") return tag ? pin(dir, tag) : "";
    return '<i class="yt-mark' + (kind === "circle" ? " circle" : "") + ok + '" style="left:' + x * 100 + "%;top:" + y * 100 + "%;width:" + w * 100 + "%;height:" + h * 100 + '%"></i>' + (tag ? pin(dir, tag) : "");
  }

  /* علامات التوضيح فوق الفيديو (جدول video_annotations): إطارات تظهر في وقت الشرح. القيم نسب من أبعاد الصورة 16:9.
     المسودّات (غير المنشورة) لا يعيدها الخادم إلا للمدير. أي خطأ في الجلب لا يؤثر على المشغّل. */
  function marks(box, bar, qm) {
    const c = window.CLOUD, id = box.getAttribute("data-yt"); let list = [], on = true, last = "", time = 0;
    try { on = localStorage.getItem("pmlms.marks") !== "0"; } catch (e) {}
    const layer = document.createElement("div"); layer.className = "yt-marks"; layer.setAttribute("aria-hidden", "true");
    box.insertBefore(layer, bar);
    /* طبقة العلامات تطابق مساحة الصورة نفسها حتى في ملء الشاشة (الحواف السوداء) */
    const fit = () => { const bw = box.clientWidth, bh = box.clientHeight, w = Math.min(bw, (bh * 16) / 9), h = (w * 9) / 16; layer.style.cssText = "left:" + (bw - w) / 2 + "px;top:" + (bh - h) / 2 + "px;width:" + w + "px;height:" + h + "px;font-size:" + Math.max(9, w / 42) + "px"; };
    if (window.ResizeObserver) new ResizeObserver(fit).observe(box); fit();
    const show = (t) => {
      time = t; const act = on ? list.filter((m) => t >= +m.t_start && t < +m.t_end) : [], key = act.map((m) => m.id).join(",");
      if (key === last) return; last = key;
      layer.innerHTML = act.map(markHtml).join("") + (act.some((m) => !m.published) ? '<b class="yt-draft">' + (ar() ? "مسودة — لا يراها المتدربون" : "Draft — hidden from learners") + "</b>" : "");
    };
    if (c && c.client && c.user) c.client.from("video_annotations").select("*").eq("video_id", id).order("t_start").then((r) => {
      if (!r || r.error || !r.data || !r.data.length || !box.isConnected) return; list = r.data;
      const b = document.createElement("button"); b.type = "button"; b.className = "yt-b yt-mk" + (on ? " on" : ""); b.textContent = ar() ? "علامات" : "Marks"; b.title = ar() ? "إظهار / إخفاء علامات التوضيح" : "Show / hide highlights"; b.setAttribute("aria-pressed", on);
      b.onclick = (e) => { e.stopPropagation(); on = !on; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); try { localStorage.setItem("pmlms.marks", on ? "1" : "0"); } catch (x) {} last = null; show(time); };
      bar.insertBefore(b, bar.querySelector('[data-a="rate"]')); last = null; show(time);
    }, () => {});
    return show;
  }

  /* ملء الشاشة على الصفحة كلها (لا على صندوق الفيديو) حتى يبقى بعد الانتقال التلقائي للدرس التالي */
  let fsOn = false, autoUntil = 0;
  const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
  function exitFull() {
    const was = fsOn; fsOn = false;
    document.querySelectorAll(".yt-box.yt-fs").forEach((b) => b.classList.remove("yt-fs", "yt-idle"));
    document.documentElement.classList.remove("yt-fson");
    if (was && fsEl() === document.documentElement) { const x = document.exitFullscreen || document.webkitExitFullscreen; try { const p = x.call(document); if (p) p.catch(() => {}); } catch (e) {} }
  }
  ["fullscreenchange", "webkitfullscreenchange"].forEach((n) => document.addEventListener(n, () => { if (fsOn && !fsEl()) exitFull(); }));
  /* مغادرة صفحة الفيديو تُنهي ملء الشاشة (المهلة تترك وقتًا لرسم الدرس التالي) */
  window.addEventListener("hashchange", () => { if (fsOn) setTimeout(() => { if (fsOn && !document.querySelector(".yt-box.yt-fs")) exitFull(); }, 1200); });

  function controls(box, send) {
    const t = (a, e) => (ar() ? a : e);
    const shield = document.createElement("div"); shield.className = "yt-shield";
    const bar = document.createElement("div"); bar.className = "yt-bar"; bar.dir = "ltr";
    bar.innerHTML = btn("play", svg("play"), t("تشغيل / إيقاف", "Play / pause")) + btn("next", svg("next"), t("الدرس التالي", "Next lesson")) + '<span class="yt-t">0:00</span><input class="yt-seek" type="range" min="0" max="1000" value="0" aria-label="' + t("موضع الفيديو", "Seek") + '"><span class="yt-d">0:00</span>' +
      btn("rate", "1×", t("السرعة", "Speed")) + btn("qual", "HD", t("جودة الفيديو", "Video quality")) + btn("mute", svg("vol"), t("كتم الصوت", "Mute")) + btn("full", svg("full"), t("ملء الشاشة", "Fullscreen"));
    const qm = document.createElement("div"); qm.className = "yt-qm"; qm.hidden = true; qm.dir = "ltr";
    /* تخطي 10 ثوانٍ: زرّان فوق الفيديو؛ الأيسر للخلف والأيمن للأمام كشريط التقدم */
    const jump = (dir) => { const el = document.createElement("button"), label = dir < 0 ? t("الرجوع 10 ثوانٍ", "Back 10 seconds") : t("التقديم 10 ثوانٍ", "Forward 10 seconds"); el.type = "button"; el.className = "yt-jump " + (dir < 0 ? "back" : "fwd"); el.title = label; el.setAttribute("aria-label", label);
      el.innerHTML = '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (dir < 0 ? '<path d="M4 5v5h5"/><path d="M4.6 10a8 8 0 1 1-.4 4"/>' : '<path d="M20 5v5h-5"/><path d="M19.4 10a8 8 0 1 0 .4 4"/>') + '<text x="12" y="15.6" text-anchor="middle" font-size="7.5" font-weight="800" fill="currentColor" stroke="none">10</text></svg>'; return el; };
    const back = jump(-1), fwd = jump(1);
    box.append(shield, back, fwd, bar, qm);
    const q = (s) => bar.querySelector(s), seek = q(".yt-seek"), mark = marks(box, bar, qm);
    const S = { state: -1, time: 0, dur: 0, rate: 1, muted: false, drag: false, levels: [], pick: "auto", cur: "" };
    const QN = { hd2160: "2160p", hd1440: "1440p", highres: "4320p", hd1080: "1080p", hd720: "720p", large: "480p", medium: "360p", small: "240p", tiny: "144p" };
    const qLabel = (l) => QN[l] || l;
    const paintQ = () => { const b = q('[data-a="qual"]'); b.textContent = S.pick === "auto" ? t("تلقائي", "Auto") : qLabel(S.pick); };
    const openQ = () => {
      if (!qm.hidden) { qm.hidden = true; return; }
      const ls = S.levels.filter((l) => l !== "auto" && QN[l]);
      if (!ls.length) send("getAvailableQualityLevels");
      qm.innerHTML = [["auto", t("تلقائي", "Auto")]].concat(ls.map((l) => [l, qLabel(l) + (S.cur === l && S.pick === "auto" ? " ✓" : "")]))
        .map((o) => '<button type="button" data-q="' + o[0] + '" class="' + (S.pick === o[0] ? "on" : "") + '">' + o[1] + "</button>").join("");
      qm.hidden = false;
    };
    qm.onclick = (e) => {
      const b = e.target.closest("[data-q]"); if (!b) return; e.stopPropagation();
      S.pick = b.dataset.q; qm.hidden = true; paintQ(); wake();
      /* يوتيوب قد يتجاهل الطلب أحيانًا؛ نطلبه بالطريقتين (قيمة واحدة ثم نطاق) */
      const lvl = S.pick === "auto" ? "default" : S.pick;
      send("setPlaybackQuality", [lvl]);
      send("setPlaybackQualityRange", [lvl, lvl]);
    };
    let hideT;
    const inFs = () => box.classList.contains("yt-fs");
    /* focus-visible: الضغط بالفأرة على زر لا يثبّت الشريط، ومستخدم لوحة المفاتيح يبقى الشريط أمامه */
    const wake = () => { box.classList.remove("yt-idle"); clearTimeout(hideT); hideT = setTimeout(() => { if (S.state === 1 && !bar.querySelector(":focus-visible")) box.classList.add("yt-idle"); }, 2800); };
    const toggle = () => { send(S.state === 1 ? "pauseVideo" : "playVideo"); wake(); };
    const go = (s) => { S.time = Math.max(0, Math.min(S.dur || 0, s)); send("seekTo", [S.time, true]); paint(); };
    const paint = () => { q(".yt-t").textContent = clock(S.time); q(".yt-d").textContent = clock(S.dur); if (!S.drag) seek.value = S.dur ? Math.round((S.time / S.dur) * 1000) : 0; seek.style.setProperty("--p", seek.value / 10 + "%"); mark(S.time); };
    const full = () => {
      if (inFs()) return exitFull();
      fsOn = true; box.classList.add("yt-fs"); document.documentElement.classList.add("yt-fson"); box.focus({ preventScroll: true });
      const r = document.documentElement, req = r.requestFullscreen || r.webkitRequestFullscreen; /* آيفون: تكبير داخل الصفحة فقط */
      if (req) try { const p = req.call(r); if (p) p.catch(() => {}); } catch (e) {}
      if (S.state === 1) { clearTimeout(hideT); box.classList.add("yt-idle"); }
    };
    back.onclick = () => { if (S.dur) go(S.time - 10); wake(); };
    fwd.onclick = () => { if (S.dur) go(S.time + 10); wake(); };
    shield.onclick = () => { if (!qm.hidden) { qm.hidden = true; return; } if (box.classList.contains("yt-idle")) wake(); else toggle(); };
    shield.ondblclick = full;
    box.oncontextmenu = (e) => e.preventDefault();
    /* في ملء الشاشة لا تظهر أدوات التحكم إلا بالنقر؛ الحركة تُبقيها فقط وهي ظاهرة */
    box.addEventListener("pointermove", () => { if (!(inFs() && box.classList.contains("yt-idle"))) wake(); });
    bar.onclick = (e) => {
      const b = e.target.closest("[data-a]"); if (!b) return; const a = b.dataset.a; wake();
      if (a === "play") toggle();
      else if (a === "full") full();
      else if (a === "next") box.dispatchEvent(new CustomEvent("yt:next"));
      else if (a === "mute") { S.muted = !S.muted; send(S.muted ? "mute" : "unMute"); b.innerHTML = svg(S.muted ? "mute" : "vol"); }
      else if (a === "qual") openQ();
      else if (a === "rate") { S.rate = RATES[(RATES.indexOf(S.rate) + 1) % RATES.length]; send("setPlaybackRate", [S.rate]); b.textContent = S.rate + "×"; }
    };
    seek.oninput = () => { S.drag = true; q(".yt-t").textContent = clock((seek.value / 1000) * S.dur); seek.style.setProperty("--p", seek.value / 10 + "%"); wake(); };
    seek.onchange = () => { S.drag = false; go((seek.value / 1000) * S.dur); };
    box.tabIndex = 0;
    box.onkeydown = (e) => {
      if (e.target !== box) return;
      const k = e.key.toLowerCase();
      if (k === " " || k === "k") toggle(); else if (k === "arrowright") go(S.time + 5); else if (k === "arrowleft") go(S.time - 5); else if (k === "f") full(); else if (k === "escape") exitFull(); else return;
      e.preventDefault(); wake();
    };
    /* تحديثات المشغّل */
    return (info) => {
      if (!info) return;
      if (typeof info.duration === "number" && info.duration > 0) S.dur = info.duration;
      if (typeof info.currentTime === "number" && !S.drag) S.time = info.currentTime;
      if (Array.isArray(info.availableQualityLevels) && info.availableQualityLevels.length) S.levels = info.availableQualityLevels;
      if (typeof info.playbackQuality === "string") S.cur = info.playbackQuality;
      if (typeof info.playerState === "number") {
        const before = S.state; S.state = info.playerState; const playing = S.state === 1;
        if (S.state === 0 && before !== 0) setTimeout(() => box.dispatchEvent(new CustomEvent("yt:ended")), 0);
        q('[data-a="play"]').innerHTML = svg(playing ? "pause" : "play");
        box.classList.toggle("yt-paused", !playing);
        if (playing) { box.classList.remove("yt-tap"); if (!(inFs() && box.classList.contains("yt-idle"))) wake(); if (!S.levels.length) send("getAvailableQualityLevels"); } else if (!inFs() || S.state === 2 || S.state === 0) box.classList.remove("yt-idle");
      }
      paint();
    };
  }

  function load(box) {
    if (box._ytOn) return; box._ytOn = true;
    const id = box.getAttribute("data-yt"); if (!id) return;
    const f = document.createElement("iframe");
    f.title = ar() ? "فيديو الدرس" : "Lesson video"; f.tabIndex = -1;
    /* بلا allow-popups ولا allow-top-navigation: لا يمكن لأي رابط داخل المشغّل فتح يوتيوب */
    f.setAttribute("sandbox", "allow-scripts allow-same-origin allow-presentation");
    f.allow = "autoplay; accelerometer; encrypted-media; gyroscope; picture-in-picture";
    f.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
    f.src = src(id);
    let timer, poll, tap, update = null, heard = false;
    const post = (o) => { try { f.contentWindow.postMessage(JSON.stringify(Object.assign({ id: 1, channel: "widget" }, o)), "https://www.youtube-nocookie.com"); } catch (x) {} };
    const send = (func, args) => post({ event: "command", func, args: args || [] });
    const stop = () => { clearTimeout(timer); clearTimeout(tap); clearInterval(poll); window.removeEventListener("message", onMsg); box._ytOn = false; };
    const onMsg = (e) => {
      if (!box.isConnected) return stop();
      if (e.source !== f.contentWindow) return;
      let d = e.data; try { if (typeof d === "string") d = JSON.parse(d); } catch (x) { return; }
      if (!d) return;
      if (!heard) { heard = true; clearInterval(poll); send("addEventListener", ["onError"]); send("addEventListener", ["onStateChange"]); }
      if (d.event === "onError") { stop(); const c = +d.info; fail(box, c === 100 ? "p100" : c === 101 || c === 150 ? "p101" : "p2"); }
      else if (update && d.event === "onStateChange") update({ playerState: +d.info });
      else if (update && (d.event === "infoDelivery" || d.event === "initialDelivery")) update(d.info);
    };
    window.addEventListener("message", onMsg);
    f.onload = () => {
      clearTimeout(timer); box.classList.add("yt-ready"); const l = box.querySelector(".yt-load"); if (l) l.remove();
      post({ event: "listening" }); let n = 0; poll = setInterval(() => { post({ event: "listening" }); if (++n > 20) clearInterval(poll); }, 400);
      /* إن منع المتصفح التشغيل التلقائي (خاصة الجوال): يُسمح بلمس المشغّل مباشرة لبدء التشغيل، ثم تعود الطبقة */
      tap = setTimeout(() => { if (!box.classList.contains("yt-playing-once")) box.classList.add("yt-tap"); }, 3500);
    };
    timer = setTimeout(() => { if (!box.classList.contains("yt-ready")) { stop(); fail(box, "timeout"); } }, 20000);
    box.appendChild(f);
    const paintState = controls(box, send);
    let at = null;
    update = (info) => { if (info && info.currentTime != null && info.currentTime !== at) { at = info.currentTime; window.dispatchEvent(new Event("lms:active")); } /* الفيديو يعمل = استخدام (js/idle.js) */
      if (info && info.playerState === 1) { box.classList.add("yt-playing-once"); clearTimeout(tap); } paintState(info); };
  }

  /* لا يُنشأ الـ iframe إلا عند ضغط المتدرب على زر التشغيل (مرة واحدة) */
  function mount(root) {
    (root || document).querySelectorAll(".yt-box[data-yt]:not([data-yt-m])").forEach((b) => {
      b.setAttribute("data-yt-m", "1");
      const btn = b.querySelector("[data-yt-play]");
      if (btn) btn.onclick = () => { b.innerHTML = spin(); load(b); };
      else load(b);
      /* الدرس التالي بعد انتهاء السابق: يبدأ من نفسه ويحتفظ بملء الشاشة */
      if (btn && Date.now() < autoUntil) {
        autoUntil = 0; btn.click();
        if (fsOn) { b.classList.add("yt-fs", "yt-idle"); b.focus({ preventScroll: true }); }
      }
    });
  }

  /* مدة الفيديو بالثواني من المشغّل نفسه (إطار مخفي بلا تشغيل)؛ صفر إن تعذّرت قراءتها */
  function duration(url) {
    const r = parse(url);
    if (!r.ok) return Promise.resolve(0);
    return new Promise((done) => {
      const O = "https://www.youtube-nocookie.com", f = document.createElement("iframe");
      f.setAttribute("sandbox", "allow-scripts allow-same-origin allow-presentation");
      f.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
      f.setAttribute("aria-hidden", "true"); f.tabIndex = -1;
      f.style.cssText = "position:fixed;left:-9999px;top:0;width:320px;height:180px;border:0";
      f.src = r.embedUrl + "?enablejsapi=1&origin=" + encodeURIComponent(location.origin);
      let poll, end;
      const finish = (s) => { clearInterval(poll); clearTimeout(end); window.removeEventListener("message", on); f.remove(); done(s); };
      const on = (e) => {
        if (e.source !== f.contentWindow) return;
        let d; try { d = JSON.parse(e.data); } catch (x) { return; }
        if (d && d.event === "onError") finish(0);
        else if (d && d.info && d.info.duration > 0) finish(Math.round(d.info.duration));
      };
      window.addEventListener("message", on);
      f.onload = () => { poll = setInterval(() => f.contentWindow && f.contentWindow.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), O), 300); };
      end = setTimeout(() => finish(0), 12000);
      document.body.appendChild(f);
    });
  }

  window.YTU = { parse, html, mount, duration, message: msg, exitFull, autoNext: () => { autoUntil = Date.now() + 8000; } };
})();
