/* اختبارات المحاكاة لدى المتدرب. التصحيح والوقت والصلاحيات كلها في الخادم (exam_start / exam_save / exam_submit / exam_review)،
   والإجابات الصحيحة لا تصل إلى المتصفح أثناء الاختبار. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const N = (n) => Number(n).toLocaleString("en-US");
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const C = () => window.CLOUD;
  let active = null; /* المحاولة الجارية: لتنظيف المؤقتات والمستمعات عند مغادرة الصفحة */
  /* مغادرة الاختبار بأي طريقة (رجوع المتصفح/رابط) تحفظ الإجابات أولًا ثم تنظّف المؤقتات */
  const stop = () => { if (active) { if (active.flush) active.flush().catch(() => {}); if (active.cleanup) active.cleanup(); } active = null; };
  /* بعد الخروج/التسليم نعود إلى سياق الدورة نفسها لا إلى قائمة كل الدورات */
  const courseExams = (ex) => (ex && ex.program ? "#/dashboard/c/" + ex.program.id + "/exams" : "#/dashboard");
  const leaveExam = (ex) => { if (ex && ex._try) { ex._close(); return; } if (window.NAV.EMB) { try { parent.postMessage({ t: "tc-close" }, location.origin); return; } catch (e) { /* ignore */ } } window.NAV.back(courseExams(ex)); };
  window.addEventListener("hashchange", () => { if (active && !/^#\/exam\//.test(location.hash)) stop(); });
  const toast = (m) => { let t = $("#ex-toast"); if (!t) { t = document.createElement("div"); t.id = "ex-toast"; t.className = "adm-toast"; t.setAttribute("role", "status"); document.body.appendChild(t); } t.textContent = m; t.className = "adm-toast show"; clearTimeout(toast.t); toast.t = setTimeout(() => (t.className = "adm-toast"), 3500); };
  /* مراجعة الإجابات قد تشترط SEB (حسب إعداد الدورة)؛ تُرسل بيانات المتصفح ويُسجَّل المنع للمدير */
  const isSebErr = (e) => /seb (required|invalid)/.test(String((e && e.message) || e));
  const sebDenied = (ex, scope) => { if (ex && ex.program) C().client.rpc("seb_log_denied", { p_course: ex.program.id, p_scope: scope, p_title: ex.title, p_ua: navigator.userAgent }).then(() => {}, () => {}); };
  async function fetchReview(attempt, ex) {
    const r = await C().client.rpc("exam_review", { p_attempt: attempt, p_seb: window.SEB ? await window.SEB.payload() : null });
    if (r.error && isSebErr(r.error) && window.SEB) { r.seb = true; sebDenied(ex, "review"); }
    return r;
  }
  const REVIEW_WHY = "مراجعة الأسئلة والإجابات في هذه الدورة متاحة داخل Safe Exam Browser فقط.";
  const showReviewGate = (host) => { if (!host) return; let g = host.querySelector(".seb-rv"); if (!g) { g = document.createElement("div"); g.className = "seb-rv"; host.appendChild(g); } g.innerHTML = window.SEB.gateHtml({}, REVIEW_WHY); g.scrollIntoView({ block: "nearest" }); };
  const errMsg = (e) => { const m = String((e && e.message) || e); return ({ "complete unit lessons first": "أكمل الدروس ومصادر الوحدة المطلوبة (الخريطة الذهنية والبطاقات) أولاً ليُفتح هذا الاختبار.", "no access": "لا تملك اشتراكًا فعّالًا في هذه الدورة.", "no attempts left": "استنفدت عدد المحاولات المسموحة.", "not open yet": "الاختبار لم يُفتح بعد.", closed: "أُغلق الاختبار.", "exam not available": "الاختبار غير متاح.", "exam has no questions": "الاختبار بلا أسئلة بعد.", "account suspended": "حسابك موقوف.", "seb required": "هذا الاختبار يُفتح عبر Safe Exam Browser فقط.", "seb invalid": "تعذّر التحقق من Safe Exam Browser المعتمد؛ استخدم ملف الإعداد الرسمي من المنصة.", "complete domain exams first": "الاختبارات الشاملة تُفتح بعد اجتياز كل اختبارات المجالات بدرجة النجاح." })[m] || m; };

  /* ---------- أدوات الاختبار: نافذة عائمة قابلة للسحب، الآلة الحاسبة، اللوحة البيضاء ---------- */
  function toolWin(id, title, html, wire, btn, host) {
    const w = document.createElement("div"); w.className = "ex-float ex-f-" + id; w.hidden = true; w.setAttribute("role", "dialog"); w.setAttribute("aria-label", title);
    w.innerHTML = `<div class="ex-fh"><b>${title}</b><button type="button" class="ex-fx" aria-label="إغلاق">×</button></div><div class="ex-fb">${html}</div>`; host.appendChild(w); wire(w);
    const show = (v) => { w.hidden = !v; btn.setAttribute("aria-pressed", String(v)); btn.classList.toggle("on", v); if (v) { w.style.zIndex = 70 + (++toolWin.z || (toolWin.z = 1)); } };
    btn.onclick = () => show(w.hidden); $(".ex-fx", w).onclick = () => show(false);
    let dx = 0, dy = 0, drag = false; const fh = $(".ex-fh", w);
    fh.addEventListener("pointerdown", (e) => { if (e.target.closest("button")) return; drag = true; const r = w.getBoundingClientRect(); dx = e.clientX - r.left; dy = e.clientY - r.top; fh.setPointerCapture(e.pointerId); });
    fh.addEventListener("pointermove", (e) => { if (!drag) return; w.style.left = Math.max(0, Math.min(window.innerWidth - 80, e.clientX - dx)) + "px"; w.style.top = Math.max(0, Math.min(window.innerHeight - 40, e.clientY - dy)) + "px"; w.style.right = "auto"; w.style.insetInlineStart = "auto"; });
    fh.addEventListener("pointerup", () => (drag = false));
    w.addEventListener("pointerdown", () => { w.style.zIndex = 70 + (++toolWin.z || (toolWin.z = 1)); });
  }
  /* حاسبة: محلّل تعبيرات آمن (بلا eval): + - * / ^ وأقواس ودوال */
  function calcEval(src) {
    const t = src.replace(/×/g, "*").replace(/÷/g, "/").replace(/π/g, "(" + Math.PI + ")").replace(/√/g, "sqrt").replace(/\s+/g, ""); let p = 0;
    const FN = { sqrt: Math.sqrt, sin: (x) => Math.sin((x * Math.PI) / 180), cos: (x) => Math.cos((x * Math.PI) / 180), tan: (x) => Math.tan((x * Math.PI) / 180), log: Math.log10, ln: Math.log };
    const peek = () => t[p], num = () => { const m = /^\d*\.?\d+(e[+-]?\d+)?/i.exec(t.slice(p)); if (!m) throw new Error("x"); p += m[0].length; return parseFloat(m[0]); };
    function prim() { let c = peek(); if (c === "(") { p++; const v = expr(); if (peek() !== ")") throw new Error("x"); p++; return v; } const m = /^(sqrt|sin|cos|tan|log|ln)/.exec(t.slice(p)); if (m) { p += m[0].length; const a = prim(); return FN[m[0]](a); } return num(); }
    function unary() { if (peek() === "-") { p++; return -unary(); } if (peek() === "+") { p++; return unary(); } return pow(); }
    function pow() { let b = prim(); while (peek() === "%") { p++; b /= 100; } if (peek() === "^") { p++; return Math.pow(b, unary()); } return b; }
    function term() { let v = unary(); while (peek() === "*" || peek() === "/") { const o = t[p++], r = unary(); v = o === "*" ? v * r : v / r; } return v; }
    function expr() { let v = term(); while (peek() === "+" || peek() === "-") { const o = t[p++], r = term(); v = o === "+" ? v + r : v - r; } return v; }
    const v = expr(); if (p !== t.length || !isFinite(v)) throw new Error("x"); return v;
  }
  const calcHtml = (kind) => { const sci = kind === "scientific", keys = (sci ? ["sin(", "cos(", "tan(", "log(", "ln(", "√(", "π", "^", "(", ")"] : []).map((k) => `<button type="button" class="ck sc" data-k="${k}">${k.replace("(", "")}</button>`).join(""); return `<input class="cd" type="text" dir="ltr" readonly value="0" aria-live="polite"><div class="cg ${sci ? "sci" : ""}">${keys}${["C", "⌫", "%", "÷", "7", "8", "9", "×", "4", "5", "6", "-", "1", "2", "3", "+", "±", "0", ".", "="].map((k) => `<button type="button" class="ck ${/[÷×\-+=]/.test(k) ? "op" : ""} ${k === "=" ? "eq" : ""}" data-k="${k}">${k}</button>`).join("")}</div>`; };
  const calcWire = () => (w) => { const d = $(".cd", w); let ex = "", done = false; const show = () => (d.value = ex || "0");
    w.addEventListener("click", (e) => { const b = e.target.closest(".ck"); if (!b) return; const k = b.dataset.k;
      if (k === "C") { ex = ""; done = false; } else if (k === "⌫") ex = ex.slice(0, -1); else if (k === "=") { try { const v = calcEval(ex || "0"); ex = String(Math.round(v * 1e10) / 1e10); done = true; } catch (z) { ex = ""; d.value = "خطأ"; return; } }
      else if (k === "±") { ex = ex.startsWith("-") ? ex.slice(1) : "-" + ex; } else { if (done && /[0-9.π(]/.test(k)) ex = ""; done = false; ex += k; }
      show(); }); show(); };
  const wbHtml = () => `<div class="wt"><button type="button" class="wb on" data-c="#111827" style="--c:#111827" aria-label="أسود"></button><button type="button" class="wb" data-c="#dc2626" style="--c:#dc2626" aria-label="أحمر"></button><button type="button" class="wb" data-c="#2563eb" style="--c:#2563eb" aria-label="أزرق"></button><button type="button" class="wt-b" data-w="2">رفيع</button><button type="button" class="wt-b" data-w="5">سميك</button><button type="button" class="wt-b" data-e="1">ممحاة</button><button type="button" class="wt-b" data-clr="1">مسح الكل</button></div><canvas class="wc" width="720" height="440" aria-label="لوحة رسم"></canvas>`;
  const wbWire = (w) => { const cv = $(".wc", w), g = cv.getContext("2d"); let col = "#111827", lw = 2, er = false, dn = false, lx = 0, ly = 0; g.lineCap = "round"; g.lineJoin = "round";
    const pos = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * cv.width, ((e.clientY - r.top) / r.height) * cv.height]; };
    cv.addEventListener("pointerdown", (e) => { dn = true; [lx, ly] = pos(e); cv.setPointerCapture(e.pointerId); g.beginPath(); g.arc(lx, ly, (er ? 12 : lw) / 2, 0, 7); g.fillStyle = er ? "#fff" : col; g.fill(); });
    cv.addEventListener("pointermove", (e) => { if (!dn) return; const [x, y] = pos(e); g.strokeStyle = er ? "#fff" : col; g.lineWidth = er ? 18 : lw; g.beginPath(); g.moveTo(lx, ly); g.lineTo(x, y); g.stroke(); lx = x; ly = y; });
    ["pointerup", "pointercancel"].forEach((n) => cv.addEventListener(n, () => (dn = false)));
    w.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.c) { col = b.dataset.c; er = false; $$(".wb", w).forEach((x) => x.classList.toggle("on", x === b)); } else if (b.dataset.w) { lw = +b.dataset.w; er = false; } else if (b.dataset.e) { er = true; $$(".wb", w).forEach((x) => x.classList.remove("on")); } else if (b.dataset.clr) { g.clearRect(0, 0, cv.width, cv.height); g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); } });
    g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); };

  /* ---------- عرض السؤال (مشترك بين المتدرب والمعاينة) ---------- */
  const hasEn = (q) => !!((q.stem_en && String(q.stem_en).trim()) || (Array.isArray(q.options_en) && q.options_en.some((x) => x && String(x).trim())) || (q.options_en && !Array.isArray(q.options_en) && [...(q.options_en.left || []), ...(q.options_en.right || [])].some((x) => x && String(x).trim())));
  /* ترجمة آلية عند الضغط للأسئلة التي لا نص إنجليزي محفوظ لها: تُحمى مصطلحات PMI بالرموز ثم تُستبدل بمقابلها الإنجليزي المعتمد، وتُخزَّن الترجمة محليًا. */
  const MT = (() => {
    const cache = {}, key = (t) => { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return "pmlms.mt2." + h; };
    /* تطبيع إملائي للمطابقة: ألف/همزات، ياء/ألف مقصورة، تاء مربوطة/هاء، تشكيل */
    const NORM = (t) => String(t).replace(/[\u064B-\u0652\u0640]/g, "").replace(/[\u0623\u0625\u0622\u0671]/g, "\u0627").replace(/\u0649/g, "\u064A").replace(/\u0629/g, "\u0647");
    let TL = null;
    const terms = () => { if (TL) return TL; const seen = {}, list = []; (window.PMI_TERMS || []).forEach(([ar, en]) => { const w = NORM(ar).replace(/\s*\(.*?\)\s*/g, " ").trim(); if (w.length < 3 || seen[w]) return; seen[w] = 1; list.push([w, en.replace(/\s*\((?!.*\))/, "")]); });
      TL = list.sort((x, y) => y[0].length - x[0].length).map(([w, en]) => ({ re: new RegExp("(^|[^\\u0621-\\u064A])([\\u0648\\u0641\\u0628\\u0644\\u0643]?)(?:\\u0627\\u0644)?" + w.replace(/^\u0627\u0644/, "").split(/\s+/).map((x) => x.replace(/^\u0627\u0644/, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+(?:\\u0627\\u0644)?") + "(?![\\u0621-\\u064A])", "g"), en })); return TL; };
    async function one(text) {
      text = String(text == null ? "" : text); if (!text.trim() || !/[\u0600-\u06FF]/.test(text)) return text;
      const k = key(text); if (cache[k]) return cache[k]; try { const c = localStorage.getItem(k); if (c) return (cache[k] = c); } catch (x) {}
      /* نبحث عن المصطلحات في نسخة مطبَّعة الحروف (بنفس الأطوال) ثم نستبدلها في النص الأصلي برموز تُعاد لاحقًا إلى المقابل الإنجليزي المعتمد */
      let orig = text.replace(/[ً-ْـ]/g, ""), N = orig.replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه"), taken = new Array(N.length).fill(false), reps = [], marks = [];
      terms().forEach(({ re, en }) => { re.lastIndex = 0; let m; while ((m = re.exec(N))) { const st = m.index + m[1].length + m[2].length, en2 = m.index + m[0].length; if (en2 <= st) { re.lastIndex++; continue; } let hit = false; for (let q = st; q < en2; q++) if (taken[q]) { hit = true; break; } if (hit) continue; for (let q = st; q < en2; q++) taken[q] = true; reps.push({ st, en2, en }); } });
      reps.sort((x, y) => y.st - x.st); reps.reverse(); const order = reps.slice(); let src = orig; reps.sort((x, y) => y.st - x.st).forEach((r) => { const id = order.indexOf(r); marks[id] = r.en; src = src.slice(0, r.st) + " XQ" + id + "X " + src.slice(r.en2); });
      const parts = src.match(/[^\n]{1,1500}(\s|$)|\n/g) || [src]; let out = "";
      for (const p of parts) { if (p === "\n") { out += "\n"; continue; } const r = await fetch("https://translate.googleapis.com/translate_a/single?client=gtx&sl=ar&tl=en&dt=t&q=" + encodeURIComponent(p)); if (!r.ok) throw new Error("mt " + r.status); const j = await r.json(); out += (j[0] || []).map((x) => x[0]).join(""); }
      marks.forEach((en, n) => { out = out.replace(new RegExp("\\s*XQ\\s*" + n + "\\s*X\\s*", "gi"), " " + en + " "); });
      out = out.replace(/\s{2,}/g, " ").replace(/\s+([,.;:?!)])/g, "$1").trim(); cache[k] = out; try { localStorage.setItem(k, out); } catch (x) {} return out;
    }
    const arr = (a) => Promise.all((a || []).map((x) => one(optT(x))));
    const optT = (o) => (o && typeof o === "object" ? o.text || o.label || "" : o == null ? "" : o);
    /* يملأ stem_en / options_en / explanation_en على نسخة السؤال في الذاكرة؛ يعيد true عند النجاح */
    return async function ensure(q) {
      try {
        const jobs = [];
        if (!(q.stem_en && String(q.stem_en).trim())) jobs.push(one(q.stem).then((v) => (q.stem_en = v)));
        if (q.explanation && !(q.explanation_en && String(q.explanation_en).trim())) jobs.push(one(q.explanation).then((v) => (q.explanation_en = v)));
        if (q.options && !Array.isArray(q.options) && (q.options.left || q.options.right)) { if (!q.options_en) jobs.push(Promise.all([arr(q.options.left), arr(q.options.right)]).then(([l, r]) => (q.options_en = { left: l, right: r }))); }
        else if (Array.isArray(q.options) && !(Array.isArray(q.options_en) && q.options_en.some((x) => x && String(x).trim()))) jobs.push(arr(q.options).then((v) => (q.options_en = v)));
        await Promise.all(jobs); q._mt = true; return true;
      } catch (x) { return false; }
    };
  })();
  /* ---------- أسئلة المطابقة: سحب الخيار وإفلاته على العنصر (الفأرة واللمس) أو النقر ثم النقر ---------- */
  const slotHtml = (R, j, E, live) => (j != null && j >= 0 && R[j] != null ? `<span class="ex-chip" ${live ? `role="button" tabindex="0" data-chip="${j}" data-in` : ""}>${esc(R[j])}</span>` : `<span class="mt-ph">${E ? "Drop here" : "أفلت الإجابة هنا"}</span>`);
  // ترتيب عرض الخيارات يختلف عن ترتيب العناصر (وثابت للسؤال الواحد) كي لا يكشف الموضعُ الإجابة
  const mixed = (q, n) => { let h = 7; for (const c of String(q.id || q.stem)) h = (h * 31 + c.charCodeAt(0)) >>> 0; const a = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { h = (h * 1103515245 + 12345) >>> 0; const j = (h >>> 8) % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } if (n > 1 && a.every((v, i) => v === i)) a.push(a.shift()); return a; };
  // خياران يحملان النص نفسه (مثل «سجل المخاطر» مرتين) متكافئان: المهم الفئة لا ترتيب الخيار المكرر
  const sameRight = (q, a, b) => a === b || (a != null && b != null && q.options && q.options.right && String(q.options.right[a] ?? "").trim() !== "" && String(q.options.right[a]).trim() === String(q.options.right[b] ?? "").trim());
  function matchHtml(q, ans, reveal, E) {
    const at = (side, k) => (E && q.options_en && !Array.isArray(q.options_en) && (q.options_en[side] || [])[k] && String(q.options_en[side][k]).trim()) || q.options[side][k];
    const L = q.options.left.map((x, k) => at("left", k)), R = q.options.right.map((x, k) => at("right", k)), map = {}; (Array.isArray(ans) ? ans : []).forEach((p) => (map[p[0]] = p[1]));
    const live = !reveal && !q._review, reuse = R.length < L.length, used = new Set(Object.values(map));
    const pool = live ? `<div class="mt-pool" aria-label="${E ? "Choices" : "الخيارات"}">${mixed(q, R.length).map((j) => `<button type="button" class="ex-chip" data-chip="${j}" ${!reuse && used.has(j) ? "hidden" : ""}>${esc(R[j])}</button>`).join("")}</div>` : "";
    const rows = L.map((l, k) => { const cp = reveal ? (q.correct.find((p) => p[0] === k) || [])[1] : undefined, mine = map[k];
      const note = (q._review ? `<small class="m-mine ${reveal && mine != null ? (sameRight(q, mine, cp) ? "ok" : "bad") : ""}">${E ? "Your answer" : "إجابتك"}: ${mine != null ? esc(R[mine]) : E ? "none" : "بلا إجابة"}${reveal && mine != null ? (sameRight(q, mine, cp) ? " ✓" : " ✗") : ""}</small>` : "") + (reveal ? `<b class="kc-ok">${E ? "Correct" : "الصحيح"}: ${esc(R[cp] || "")}</b>` : "");
      return `<li data-k="${k}"><span class="mt-q">${esc(l)}</span><select data-ml="${k}" aria-label="${esc(l)}" hidden><option value="-1">—</option>${R.map((r, j) => `<option value="${j}" ${mine === j ? "selected" : ""}>${esc(r)}</option>`).join("")}</select>${live ? `<div class="mt-slot" role="button" tabindex="0" aria-label="${esc(l)}">${slotHtml(R, mine, E, true)}</div>` : ""}${note}</li>`; }).join("");
    return `${live ? `<p class="hint">${E ? "Drag each choice onto its matching item (or tap the choice, then the item)." : "اسحب كل خيار وأفلته على العنصر المناسب (أو انقر الخيار ثم انقر العنصر)."}</p>` : ""}<div class="mt ${live ? "is-live" : ""}" data-mt data-reuse="${reuse ? 1 : 0}" data-en="${E ? 1 : 0}">${pool}<ul class="ex-match">${rows}</ul></div>`;
  }
  function wireMatching(box, changed) {
    if (!box || !box.classList.contains("is-live")) return;
    const reuse = box.dataset.reuse === "1", E = box.dataset.en === "1", sels = $$("select[data-ml]", box), pool = $(".mt-pool", box), R = [];
    $$("[data-chip]", pool).forEach((c) => (R[+c.dataset.chip] = c.textContent));
    let pick = null, drag = null, skip = false;
    const mark = () => $$("[data-chip]", box).forEach((c) => c.classList.toggle("on", !!pick && +c.dataset.chip === pick.j && (c.closest("li") ? +c.closest("li").dataset.k : null) === pick.from));
    const paint = () => { sels.forEach((s, k) => { s.parentNode.querySelector(".mt-slot").innerHTML = slotHtml(R, +s.value, E, true); }); const used = new Set(sels.map((s) => +s.value)); $$("[data-chip]", pool).forEach((c) => (c.hidden = !reuse && used.has(+c.dataset.chip))); mark(); };
    // to = رقم العنصر، أو null لإعادة الخيار إلى القائمة
    const move = (p, to) => { if (to === p.from) return; const old = to == null ? -1 : +sels[to].value; if (!reuse) sels.forEach((s) => { if (+s.value === p.j) s.value = -1; }); if (p.from != null) sels[p.from].value = to != null && !reuse && old >= 0 ? old : -1; if (to != null) sels[to].value = p.j; pick = null; paint(); changed && changed(); };
    const read = (c) => ({ j: +c.dataset.chip, from: c.closest("li") ? +c.closest("li").dataset.k : null });
    const under = (x, y) => { const el = document.elementFromPoint(x, y); return { li: el && el.closest("li[data-k]"), pool: !!(el && el.closest(".mt-pool")) }; };
    const over = (li) => $$("li[data-k]", box).forEach((x) => x.classList.toggle("over", x === li));
    const end = () => { document.removeEventListener("pointermove", onMove); document.removeEventListener("pointerup", onUp); document.removeEventListener("pointercancel", end); if (drag && drag.ghost) { drag.ghost.remove(); drag.el.classList.remove("dragging"); } over(null); drag = null; };
    function onMove(e) {
      if (!drag) return; if (!box.isConnected) return end();
      if (!drag.ghost) { if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return; const r = drag.el.getBoundingClientRect(), g = document.createElement("span"); g.className = "ex-chip mt-ghost"; g.textContent = drag.el.textContent; g.dir = E ? "ltr" : "rtl"; g.style.width = r.width + "px"; (box.closest("dialog") || document.body).appendChild(g); const o = g.getBoundingClientRect(); drag.ghost = g; drag.ox = o.left + r.width / 2; drag.oy = o.top + o.height / 2; drag.el.classList.add("dragging"); }
      drag.ghost.style.transform = `translate(${e.clientX - drag.ox}px,${e.clientY - drag.oy}px)`; over(under(e.clientX, e.clientY).li);
    }
    function onUp(e) { const d = drag; if (!d) return; const moved = !!d.ghost; end(); if (!moved) return; skip = true; setTimeout(() => (skip = false), 0); const t = under(e.clientX, e.clientY); if (t.li && box.contains(t.li)) move(d.p, +t.li.dataset.k); else if (t.pool && d.p.from != null) move(d.p, null); }
    box.addEventListener("pointerdown", (e) => { const c = e.target.closest("[data-chip]"); if (!c || e.button) return; drag = { el: c, p: read(c), x: e.clientX, y: e.clientY }; document.addEventListener("pointermove", onMove); document.addEventListener("pointerup", onUp); document.addEventListener("pointercancel", end); });
    const press = (t) => {
      const c = t.closest("[data-chip]"), li = t.closest("li[data-k]");
      if (!li) { if (c) { const p = read(c); pick = pick && pick.j === p.j && pick.from === null ? null : p; mark(); } else if (pick && pick.from != null && t.closest(".mt-pool")) move(pick, null); return; }
      const k = +li.dataset.k;
      if (pick && !(c && pick.from === k)) return move(pick, k);
      if (c) move(read(c), null); // نقرة على خيار موضوع تعيده إلى القائمة
    };
    box.addEventListener("click", (e) => { if (!skip) press(e.target); });
    box.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && !e.target.matches("button")) { e.preventDefault(); press(e.target); } });
  }
  /* عارض صورة السؤال: تكبير وتصغير وسحب، مع علامة مائية شفافة على الصورة نفسها */
  const zm = (src, cls) => `<div class="zmw ${cls || ""}" data-zmw><div class="zm-vp"><div class="zm-in"><img src="${esc(src)}" alt="" draggable="false"><i class="zm-wm a" aria-hidden="true"></i><i class="zm-wm b" aria-hidden="true"></i></div></div><div class="zm-bar" role="group" aria-label="التحكم في حجم الصورة"><button type="button" data-zm="out" aria-label="تصغير الصورة">−</button><button type="button" data-zm="in" aria-label="تكبير الصورة">+</button><button type="button" data-zm="reset" aria-label="الحجم الأصلي">⟲</button></div></div>`;
  if (!window.__zmInit) {
    window.__zmInit = true;
    const st = (w) => w._z || (w._z = { s: 1, x: 0, y: 0 });
    const paint = (w) => { const z = st(w), vp = w.querySelector(".zm-vp"), inn = w.querySelector(".zm-in"), W = vp.clientWidth, H = vp.clientHeight; z.s = Math.min(5, Math.max(1, z.s)); z.x = Math.min(0, Math.max(W * (1 - z.s), z.x)); z.y = Math.min(0, Math.max(H * (1 - z.s), z.y)); inn.style.transform = `translate(${z.x}px,${z.y}px) scale(${z.s})`; w.classList.toggle("zoomed", z.s > 1.001); };
    const zoomAt = (w, f, px, py) => { const z = st(w), ns = Math.min(5, Math.max(1, z.s * f)), k = ns / z.s; z.x = px - (px - z.x) * k; z.y = py - (py - z.y) * k; z.s = ns; paint(w); };
    document.addEventListener("click", (e) => { const b = e.target.closest("[data-zm]"); if (!b || !b.closest("[data-zmw]")) return; const w = b.closest("[data-zmw]"), vp = w.querySelector(".zm-vp"), a = b.dataset.zm; if (a === "reset") { w._z = { s: 1, x: 0, y: 0 }; paint(w); } else zoomAt(w, a === "in" ? 1.4 : 1 / 1.4, vp.clientWidth / 2, vp.clientHeight / 2); });
    document.addEventListener("wheel", (e) => { const vp = e.target.closest && e.target.closest(".zm-vp"); if (!vp || !(e.ctrlKey || e.metaKey)) return; e.preventDefault(); const r = vp.getBoundingClientRect(); zoomAt(vp.closest("[data-zmw]"), e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    document.addEventListener("dblclick", (e) => { const vp = e.target.closest && e.target.closest(".zm-vp"); if (!vp) return; const w = vp.closest("[data-zmw]"), z = st(w), r = vp.getBoundingClientRect(); if (z.s > 1.001) { w._z = { s: 1, x: 0, y: 0 }; paint(w); } else zoomAt(w, 2.5, e.clientX - r.left, e.clientY - r.top); });
    const ptr = new Map(); let pinch = 0;
    document.addEventListener("pointerdown", (e) => { const vp = e.target.closest && e.target.closest(".zm-vp"); if (!vp) return; ptr.set(e.pointerId, { vp, x: e.clientX, y: e.clientY }); try { vp.setPointerCapture(e.pointerId); } catch (z) { /* ignore */ } if (ptr.size === 2) { const [a, c] = [...ptr.values()]; pinch = Math.hypot(a.x - c.x, a.y - c.y); } });
    document.addEventListener("pointermove", (e) => { const p = ptr.get(e.pointerId); if (!p) return; const w = p.vp.closest("[data-zmw]"), z = st(w), dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (ptr.size === 2) { const [a, c] = [...ptr.values()], d = Math.hypot(a.x - c.x, a.y - c.y), r = p.vp.getBoundingClientRect(); if (pinch) zoomAt(w, d / pinch, (a.x + c.x) / 2 - r.left, (a.y + c.y) / 2 - r.top); pinch = d; }
      else if (z.s > 1.001) { z.x += dx; z.y += dy; paint(w); } });
    const end = (e) => { ptr.delete(e.pointerId); pinch = 0; };
    document.addEventListener("pointerup", end); document.addEventListener("pointercancel", end);
    window.addEventListener("resize", () => document.querySelectorAll("[data-zmw]").forEach(paint));
  }
  function qHtml(q, ans, i, reveal, en) {
    const E = !!en && hasEn(q), oAt = (k) => (E && Array.isArray(q.options_en) && q.options_en[k] && String(q.options_en[k]).trim()) || q.options[k];
    const mAt = (side, k) => (E && q.options_en && !Array.isArray(q.options_en) && (q.options_en[side] || [])[k] && String(q.options_en[side][k]).trim()) || q.options[side][k];
    const sE = !!q.scenario && E && q.scenario.body_en && String(q.scenario.body_en).trim();
    const sc = q.scenario ? `<div class="ex-scen"><h3>${esc(sE && q.scenario.title_en && String(q.scenario.title_en).trim() ? q.scenario.title_en : q.scenario.title)}</h3><div class="article" ${sE ? 'dir="ltr" lang="en"' : ""}>${C().cleanHtml((sE ? q.scenario.body_en : q.scenario.body) || "")}</div>${q.scenario.image_url ? zm(q.scenario.image_url, "ex-img") : ""}</div>` : "";
    const img = q.image_url && q.qtype !== "hotspot" ? zm(q.image_url, "ex-img") : "";
    let body = "";
    if (q.qtype === "matching") {
      body = matchHtml(q, ans, reveal, E);
    } else if (q.qtype === "hotspot") {
      const regs = reveal ? (q.correct || []).map((r) => (r.type === "rect" ? `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"/>` : r.type === "circle" ? `<ellipse cx="${r.x}" cy="${r.y}" rx="${r.r}" ry="${r.r}"/>` : `<polygon points="${r.pts.map((p) => p.join(",")).join(" ")}"/>`)).join("") : "";
      body = `<div class="x-hs ex-hs" data-hs><img src="${esc(q.image_url)}" alt="" draggable="false"><i class="zm-wm a" aria-hidden="true"></i><i class="zm-wm b" aria-hidden="true"></i><svg viewBox="0 0 1 1" preserveAspectRatio="none">${regs}</svg>${ans && ans.x != null ? `<i class="ex-pin" style="left:${ans.x * 100}%;top:${ans.y * 100}%"></i>` : ""}</div><small>${E ? "Click the correct position on the image." : "انقر على الموضع الصحيح في الصورة."}</small>`;
    } else {
      const multi = q.qtype === "mcq_multi", sel = new Set(Array.isArray(ans) ? ans : []);
      body = (multi ? `<p class="hint">${E ? "Select all correct answers." : "اختر كل الإجابات الصحيحة."}</p>` : "") + q.options.map((o, k) => `<label class="opt ${reveal && (q.correct || []).includes(k) ? "right" : ""} ${q._review && sel.has(k) ? (reveal ? ((q.correct || []).includes(k) ? "mine-ok" : "wrong") : "mine") : ""}"><input type="${multi ? "checkbox" : "radio"}" name="q${i}" value="${k}" ${sel.has(k) ? "checked" : ""}> <span>${esc(oAt(k))}</span>${q._review && sel.has(k) ? `<em class="opt-tag mine">${E ? "Your answer" : "إجابتك"}${reveal ? ((q.correct || []).includes(k) ? " ✓" : " ✗") : ""}</em>` : ""}${reveal && (q.correct || []).includes(k) ? `<em class="opt-tag ok">${E ? "✓ Correct answer" : "✓ الإجابة الصحيحة"}</em>` : ""}</label>`).join("");
    }
    let stt = "";
    if (q._review) { const un = ans == null || (Array.isArray(ans) && !ans.length), got = q._got, pts = +q.points, kd = un ? "none" : got == null ? "" : got >= pts - 1e-6 ? "ok" : got > 0 ? "part" : "bad", T = { none: ["⚠ لم تجب عن هذا السؤال", "⚠ Not answered"], ok: ["✓ إجابتك صحيحة", "✓ Your answer is correct"], part: ["◐ إجابتك صحيحة جزئيًا", "◐ Partly correct"], bad: ["✗ إجابتك خاطئة", "✗ Your answer is wrong"] }; stt = kd ? `<div class="rv-st ${kd}">${T[kd][E ? 1 : 0]}${reveal && (kd === "bad" || kd === "part" || kd === "none") && q.qtype !== "matching" && q.qtype !== "hotspot" ? ' <small>' + (E ? "see the correct answer below" : "الإجابة الصحيحة موضّحة أدناه") + "</small>" : ""}</div>` : ""; }
    const stem = E && q.stem_en && String(q.stem_en).trim() ? q.stem_en : q.stem, expl = E && q.explanation_en && String(q.explanation_en).trim() ? q.explanation_en : q.explanation;
    return `${sc ? '<div class="ex-sw">' : ""}${sc}<div class="ex-q" ${E ? 'dir="ltr" lang="en"' : ""}><div class="crumbs">${E ? "Question " + N(i + 1) + " · " + N(q.points) + (+q.points === 1 ? " point" : " points") : "السؤال " + N(i + 1) + " · " + N(q.points) + " درجة"}${q.domain ? " · " + esc(q.domain) : ""}</div>${stt}<h2 class="ex-stem">${esc(stem)}</h2>${img}${body}${reveal && expl ? `<p class="hint" style="white-space:pre-line">${esc(expl)}</p>` : ""}${reveal && q.explanation_image && /^https?:\/\//i.test(q.explanation_image) ? `${zm(q.explanation_image, "ex-img ex-expl-img")}` : ""}</div>${sc ? "</div>" : ""}`;
  }
  function readAnswer(q, root) {
    if (q.qtype === "matching") return $$("select[data-ml]", root).map((s) => [+s.dataset.ml, +s.value]).filter((p) => p[1] >= 0);
    if (q.qtype === "hotspot") return null;
    return $$("input:checked", root).map((x) => +x.value);
  }

  /* ---------- قائمة الاختبارات للمتدرب ---------- */
  async function mountList(view) {
    const host = document.createElement("section"); host.className = "sec"; host.innerHTML = `<div class="wrap narrow"><h2>اختبارات دوراتي</h2><div id="ex-list"><p aria-busy="true">جارٍ التحميل…</p></div></div>`; view.appendChild(host); const box = $("#ex-list", host);
    if (!C() || !C().enabled || !C().user) { box.innerHTML = `<p>سجّل الدخول لعرض اختبارات دوراتك.</p><a class="btn btn-gold" href="#/login">تسجيل الدخول</a>`; return; }
    const progs = (window.PROGRAMS || []).filter((p) => !p.soon), all = [];
    await Promise.all(progs.map(async (p) => { const { data } = await C().client.rpc("exams_for_course", { p_course: p.id }); (data || []).forEach((e) => all.push({ ...e, program: p })); }));
    if (!box.isConnected) return;
    const KO = [["mistakes", "اختبر أخطاءك", "↻"], ["domain", "اختبارات المجالات", "✓"], ["full", "الاختبارات الشاملة", "★"]];
    const item = (e) => `<li class="${e.kind === "mistakes" ? "ex-mist" : ""}${e.locked ? " ex-lockd" : ""}"><a href="#/exam/${e.id}"><span class="bico">${e.locked ? "🔒" : KO.find((k) => k[0] === e.kind)[2]}</span><span><b>${esc(e.title)}${e.kind === "mistakes" ? " (" + N(e.question_count) + ")" : ""}</b><small>${N(e.question_count)} سؤال · ${e.duration_min ? N(e.duration_min) + " دقيقة" : e.seconds_per_question ? N(e.seconds_per_question) + " ث/سؤال" : "بلا مدة"}${e.locked ? " · تُفتح بعد اجتياز اختبارات المجالات (" + N(e.domain_passed || 0) + "/" + N(e.domain_total || 0) + ")" : e.attempts_used ? " · أفضل نتيجة " + N(e.best_pct || 0) + "%" : ""}${e.in_progress ? " · محاولة جارية" : ""}</small></span></a></li>`;
    /* مجموعة الاختبارات (config.group) تظهر بندًا واحدًا يُفتح على اختباراتها */
    const grouped = (l) => { const seen = new Set(); return l.map((e) => { if (!e.group) return item(e); if (seen.has(e.group)) return ""; seen.add(e.group); const g = l.filter((x) => x.group === e.group); return `<li class="ex-grp"><details><summary><b>${esc(e.group)}</b><small>${N(g.length)} ${g.length > 10 ? "اختبارًا" : "اختبارات"}</small></summary><ul class="clist">${g.map(item).join("")}</ul></details></li>`; }).join(""); };
    const byProg = progs.map((p) => ({ p, es: all.filter((e) => e.program.id === p.id) })).filter((x) => x.es.length);
    box.innerHTML = byProg.length ? byProg.map(({ p, es }) => `<section class="ex-prog" data-pid="${esc(p.id)}"><h3>${esc((p.name && p.name.ar) || p.code)} <small>${esc(p.code || "")}</small></h3>${KO.map(([k, t]) => { const l = es.filter((e) => e.kind === k); return l.length ? `<h4 class="ex-kh">${t}</h4><ul class="clist">${grouped(l)}</ul>` : ""; }).join("")}</section>`).join("") : `<p>لا توجد اختبارات متاحة لك حاليًا. تتطلب الدورات المقيّدة اشتراكًا فعّالًا.</p>`;
  }
  async function findExam(id) {
    const progs = (window.PROGRAMS || []).filter((p) => !p.soon); let found = null;
    await Promise.all(progs.map(async (p) => { const { data } = await C().client.rpc("exams_for_course", { p_course: p.id }); const e = (data || []).find((x) => x.id === id); if (e) found = { ...e, program: p }; })); return found;
  }

  /* ---------- صفحة الاختبار ---------- */
  async function take(id) {
    stop(); const view = $("#view"); view.dir = "rtl"; view.lang = "ar";
    if (!C() || !C().enabled || !C().user) { view.innerHTML = `<div class="welcome panel"><h2>سجّل الدخول للدخول إلى الاختبار</h2><a class="btn" href="#/login">تسجيل الدخول</a></div>`; return; }
    view.innerHTML = `<div class="welcome panel"><p aria-busy="true">جارٍ التحميل…</p></div>`;
    const nv = window.NAV.seq, ex = await findExam(id);
    if (window.NAV.stale(nv)) return; /* غادر المستخدم قبل وصول الرد */
    window.NAV.up = courseExams(ex);
    if (!ex) { view.innerHTML = `<div class="welcome panel"><h2>الاختبار غير متاح</h2><p>قد لا يكون منشورًا أو لا تملك اشتراكًا فعّالًا في دورته.</p><a class="btn" href="#/exams">كل الاختبارات</a></div>`; return; }
    document.title = ex.title + " | " + (window.SITE ? window.SITE.name : ""); if (window.COURSE_COLOR && ex.program) window.COURSE_COLOR.apply(view, ex.program.id); if (window.LMS && LMS.addCrumbs) setTimeout(() => LMS.addCrumbs(["exam", id], ex.title), 0);
    const left = ex.max_attempts ? ex.max_attempts - ex.attempts_used : null;
    view.innerHTML = `<div class="wrap" style="max-width:820px;padding-block:32px"><div class="crumbs"><a href="${courseExams(ex)}">اختبارات الدورة</a> / ${esc(ex.program.code)}</div><h1 class="ex-title">${esc(ex.title)}</h1><p>${esc(ex.description || "")}</p>
      <ul class="facts"><li>${N(ex.question_count)} سؤال</li><li>${ex.duration_min ? N(ex.duration_min) + " دقيقة (يُحتسب الوقت في الخادم)" : ex.seconds_per_question ? N(ex.seconds_per_question) + " ثانية لكل سؤال (المجموع " + N(Math.ceil((ex.seconds_per_question * ex.question_count) / 60)) + " دقيقة تقريبًا)" : "بلا مدة"}</li><li>درجة النجاح ${N(ex.pass_pct)}٪</li>${left !== null ? `<li>المحاولات المتبقية: ${N(Math.max(0, left))}</li>` : ""}</ul>
      ${introNotes(ex)}
      <div id="ex-info"></div><div class="row"><button class="btn" id="ex-go" ${(left !== null && left <= 0 && !ex.in_progress) || (ex.locked && !ex.in_progress) ? "disabled" : ""}>${ex.in_progress ? "متابعة المحاولة" : ex.locked ? "🔒 مقفل" : "ابدأ الاختبار"}</button>${ex.last_attempt ? `<button class="btn alt" id="ex-last">عرض آخر نتيجة</button>` : ""}</div></div>`;
    /* Safe Exam Browser: إن كان الاختبار يتطلبه وليس المتصفح SEB تظهر بطاقة التحويل ويُعطَّل زر البدء */
    const sebBox = $("#ex-info");
    const sebGate = (info, why) => { sebBox.innerHTML = window.SEB.gateHtml(info, why); $("#ex-go").disabled = true; };
    if (window.SEB) window.SEB.requirement(id).then((r) => { if (!r || !r.required) return; if (window.SEB.inSEB()) sebBox.innerHTML = '<p class="seb-ok">✅ أنت داخل Safe Exam Browser — الاختبار محمي.</p>'; else { sebGate(r); sebDenied(ex, "start"); } });
    $("#ex-go").onclick = async () => {
      $("#ex-go").disabled = true;
      try { const { data, error } = await C().client.rpc("exam_start", { p_exam: id, p_seb: window.SEB ? await window.SEB.payload() : null }); if (error) throw error; if (window.NAV.stale(nv)) return; run(view, data, ex); } catch (e) { const m = String((e && e.message) || e); if (/seb (required|invalid)/.test(m)) { sebGate({}, errMsg(e)); sebDenied(ex, "start"); } else { toast(errMsg(e)); $("#ex-go").disabled = false; } }
    };
    const lb = $("#ex-last"); if (lb) lb.onclick = async () => { const { data, seb } = await fetchReview(ex.last_attempt, ex); if (window.NAV.stale(nv)) return; if (seb) return showReviewGate($("#ex-info")); if (data) reviewView(view, data, ex); else toast("المراجعة غير متاحة لهذا الاختبار."); };
    const pr = ex.protection; void pr;
    /* تحذير الحماية قبل البدء: نقرأ إعداد الحماية من نتيجة البدء، لكن نعرض تنبيهًا عامًا هنا إن وُجد */
    $("#ex-info").innerHTML = (ex.locked ? `<p class="db-lockbox">🔒 هذا الاختبار الشامل يُفتح بعد اجتياز كل اختبارات المجالات في الدورة بدرجة النجاح (أنجزت ${N(ex.domain_passed || 0)} من ${N(ex.domain_total || 0)}). <a href="#/dashboard">ارجع إلى اختباراتي</a></p>` : "") + `<p class="hint">قد يكون محتوى هذا الاختبار محميًا: تُسجَّل مغادرة الصفحة، وقد تظهر علامة مائية باسمك. لا تشارك الأسئلة.</p>`;
  }
  /* ملاحظات للمتدرب قبل بدء الاختبار، حسب نوعه */
  function introNotes(ex) {
    const timed = !!(ex.duration_min || ex.seconds_per_question), li = [];
    const mins = ex.duration_min ? ex.duration_min : ex.seconds_per_question ? Math.ceil((ex.seconds_per_question * ex.question_count) / 60) : 0;
    if (timed) li.push(`مدة الاختبار ${N(mins)} دقيقة تقريبًا (${ex.seconds_per_question ? N(ex.seconds_per_question) + " ثانية لكل سؤال" : "مدة محددة"})، ويُحتسب الوقت في الخادم ويستمر حتى لو خرجت من الصفحة.`);
    li.push("تُحفظ إجاباتك تلقائيًا أثناء الاختبار، ويمكنك التنقل بين الأسئلة ووضع علامة «للمراجعة» على أي سؤال والعودة إليه قبل التسليم.");
    if (ex.kind === "domain" && timed) li.push("عند انتهاء الوقت يظهر لك تنبيه بأن الوقت المقرر انتهى، لكن يمكنك إكمال الاختبار وتسليمه. حاول إنهاءه ضمن الوقت المقرر لتتدرّب على إدارة الوقت.");
    if (ex.kind === "full" && timed) li.push("<b>عند انتهاء الوقت يُغلق الاختبار تلقائيًا</b> ولا يمكنك إكماله: تُسلَّم الأسئلة التي أجبت عنها، وتُحتسب الأسئلة التي لم تجب عنها بدرجة صفر ضمن الدرجة الكلية للاختبار. لذلك وزّع وقتك، ولا تُطل على سؤال واحد.");
    if (ex.kind === "full") li.push("هذا اختبار شامل يحاكي الاختبار الحقيقي: جيّب كل الأسئلة قبل انتهاء الوقت، فالسؤال غير المجاب يساوي صفرًا.");
    if (ex.kind === "mistakes" && timed) li.push("عند انتهاء الوقت يظهر لك تنبيه، لكن يمكنك إكمال الاختبار وتسليمه.");
    if (ex.kind === "mistakes") li.push("يضم هذا الاختبار الأسئلة التي أخطأت فيها أو لم تجب عنها سابقًا، لتراجعها وتثبّت فهمها.");
    li.push(`درجة النجاح ${N(ex.pass_pct)}٪.` + (ex.kind === "full" ? " ويظهر لك بعد التسليم تقرير أداء حسب المجالات المعرفية." : ""));
    li.push("زر «حفظ والخروج» يحفظ تقدمك لتتابع لاحقًا، لكن المؤقت يستمر في العد." );
    li.push("تأكد من استقرار الإنترنت وتفرّغ لبقية الوقت قبل البدء، ولا تشارك الأسئلة مع أحد.");
    return `<section class="panel ex-notes" style="margin-block:14px"><h3>ملاحظات قبل البدء</h3><ul>${li.map((x) => `<li>${x}</li>`).join("")}</ul></section>`;
  }
  function run(view, P, ex) {
    const S = P.settings || {}, pr = S.protection || {}, qs = P.questions, offset = new Date(P.server_now).getTime() - Date.now(), deadline = P.deadline ? new Date(P.deadline).getTime() : null;
    const KIND = S.kind || (ex && ex.kind) || ""; const TRY = !!(ex && ex._try), TL = S.tools || {}, ST = { i: 0, answers: P.answers || {}, events: [], dirty: false, submitted: false, en: {} }; const timers = [], handlers = [];
    /* علامات المراجعة: تخص المتدرب، تُحفظ في متصفحه لكل محاولة ولا تؤثر في الدرجة */
    const FK = "ex-flags:" + P.attempt_id; let flags; try { flags = new Set(JSON.parse(localStorage.getItem(FK) || "[]")); } catch (e) { flags = new Set(); }
    const on = (t, ev, fn, o) => { t.addEventListener(ev, fn, o); handlers.push(() => t.removeEventListener(ev, fn, o)); };
    view.innerHTML = `<div class="wrap exam-wrap ${pr.block_copy ? "ex-nocopy" : ""}" id="ex"><header class="ex-head"><h1 class="ex-title">${esc(S.title || ex.title)}</h1><div class="ex-tools no-print"><button type="button" class="ex-tb ex-exit" id="ex-exit">💾 <span>حفظ والخروج</span></button>${TL.calculator ? `<button type="button" class="ex-tb" id="ex-bcalc" aria-pressed="false">🧮 <span>الآلة الحاسبة</span></button>` : ""}${TL.whiteboard ? `<button type="button" class="ex-tb" id="ex-bwb" aria-pressed="false">✏️ <span>اللوحة البيضاء</span></button>` : ""}</div><div class="ex-timer" id="ex-t" aria-live="off">${deadline ? "--:--" : "بلا مدة"}</div></header>
      ${S.instructions ? `<details class="ex-ins"><summary>تعليمات الاختبار</summary><p>${esc(S.instructions)}</p></details>` : ""}<div class="ex-body"><aside class="ex-pal" id="ex-pal" aria-label="الأسئلة"></aside><div class="ex-qwrap"><section id="ex-qs" class="panel"></section><div class="ex-stamp" aria-hidden="true"></div>${pr.watermark ? `<div class="ex-wm" aria-hidden="true"></div>` : ""}</div></div>
      <div class="ex-foot"><span class="ex-t2" id="ex-t2" aria-hidden="true"></span><button class="btn alt" id="ex-prev">→ السابق</button><button class="btn alt" id="ex-next">التالي ←</button><button class="btn amber" id="ex-sub">إنهاء وتسليم الاختبار</button></div></div>`;
    window.scrollTo(0, 0);
    if (pr.watermark) { const who = esc(((window.LMS && window.LMS.S && window.LMS.S.name) || "") + " · " + ((C().user && C().user.email) || "") + " · " + P.attempt_id.slice(0, 8)); const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='360' height='200'><text x='20' y='120' transform='rotate(-24 180 100)' font-size='15' fill='rgba(20,40,80,.13)' font-family='sans-serif'>${who}</text></svg>`; $(".ex-wm").style.backgroundImage = `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`; }
    const keep = () => { const q = qs[ST.i]; if (!q) return; const root = $("#ex-qs"); if (q.qtype !== "hotspot") { const a = readAnswer(q, root); if (a.length) ST.answers[q.id] = a; else delete ST.answers[q.id]; ST.dirty = true; } };
    const paintPal = () => { const nf = qs.filter((q) => flags.has(q.id)).length; $("#ex-pal").innerHTML = qs.map((q, k) => `<button type="button" class="${k === ST.i ? "on" : ""} ${ST.answers[q.id] && (ST.answers[q.id].length || ST.answers[q.id].x != null) ? "done" : ""} ${flags.has(q.id) ? "flag" : ""}" data-go="${k}" ${flags.has(q.id) ? `aria-label="السؤال ${N(k + 1)}، معلَّم للمراجعة"` : ""}>${N(k + 1)}</button>`).join("") + (nf ? `<button type="button" class="ex-nf" data-nf>🚩 التالي المعلَّم (${N(nf)})</button>` : ""); };
    const paintQ = () => { const q = qs[ST.i], tr = TL.translate ? `<div class="ex-trrow"><button type="button" class="ex-tr ${ST.en[q.id] ? "on" : ""}" id="ex-tr">🌐 ${ST.en[q.id] ? "عرض بالعربية" : "Translate to English"}</button>${q._mt && ST.en[q.id] ? `<small class="ex-mt"> ترجمة آلية تقريبية · machine translation</small>` : ""}</div>` : ""; const on1 = flags.has(q.id), fl = `<div class="ex-flagrow"><button type="button" class="ex-flag ${on1 ? "on" : ""}" id="ex-flag" aria-pressed="${on1}">🚩 ${on1 ? "إزالة العلامة" : "وضع علامة للمراجعة"}</button></div>`; $("#ex-qs").innerHTML = fl + tr + qHtml(q, ST.answers[q.id], ST.i, false, ST.en[q.id]); paintPal(); $("#ex-prev").disabled = ST.i === 0; $("#ex-next").disabled = ST.i === qs.length - 1; wireQ(); };
    const wireQ = () => { const q = qs[ST.i], root = $("#ex-qs"); root.onchange = () => { keep(); paintPal(); }; const trb = $("#ex-tr", root); if (trb) trb.onclick = async () => { keep(); if (!ST.en[q.id] && !hasEn(q)) { trb.disabled = true; trb.textContent = "⏳ Translating…"; if (!(await MT(q))) { trb.disabled = false; trb.textContent = "تعذّرت الترجمة، أعد المحاولة"; return; } } ST.en[q.id] = !ST.en[q.id]; ST.events.push({ t: "translate", q: q.id, at: Date.now() }); ST.dirty = true; paintQ(); };
      $("#ex-flag", root).onclick = () => { keep(); if (!flags.delete(q.id)) flags.add(q.id); try { localStorage.setItem(FK, JSON.stringify([...flags])); } catch (e) {} paintQ(); };
      wireMatching($("[data-mt]", root), () => root.dispatchEvent(new Event("change")));
      const hs = $("[data-hs]", root); if (hs) hs.onclick = (e) => { const r = hs.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height; ST.answers[q.id] = { x: Math.round(x * 10000) / 10000, y: Math.round(y * 10000) / 10000 }; ST.dirty = true; paintQ(); }; };
    const save = async () => { if (TRY || !ST.dirty || ST.submitted) return; ST.dirty = false; const ev = ST.events.splice(0); try { const { data } = await C().client.rpc("exam_save", { p_attempt: P.attempt_id, p_answers: ST.answers, p_events: ev }); if (data && data.closed) { ST.submitted = true; cleanup(); toast("انتهى وقت الاختبار وتم تسليمه."); if (/^#\/exam\//.test(location.hash)) leaveExam(ex); } } catch (e) { ST.dirty = true; ST.events.unshift(...ev); } };
    const submit = async (auto) => {
      if (ST.submitted) return; keep(); if (!auto && !confirm((flags.size ? "لديك " + N(flags.size) + " سؤال معلَّم للمراجعة. " : "") + "هل تريد تسليم الاختبار الآن؟ لا يمكن التعديل بعد التسليم.")) return; ST.submitted = true; $("#ex-sub").disabled = true;
      if (TRY) { cleanup(); const res = tryResult(qs, ST.answers, ex); if (ex.onResult) ex.onResult(res); resultView(view, res, ex); return; }
      try { const { data, error } = await C().client.rpc("exam_submit", { p_attempt: P.attempt_id, p_answers: ST.answers, p_events: ST.events.splice(0) }); if (error) throw error; cleanup(); resultView(view, data, ex); } catch (e) { ST.submitted = false; $("#ex-sub").disabled = false; toast(errMsg(e)); }
    };
    const tick = () => { if (!deadline) return; const left = Math.max(0, Math.floor((deadline - (Date.now() + offset)) / 1000)), m = Math.floor(left / 60), s = left % 60, t = $("#ex-t"); if (t) { t.textContent = String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0"); t.classList.toggle("warn", left <= 300); const t2 = $("#ex-t2"); if (t2) { t2.textContent = t.textContent; t2.classList.toggle("warn", left <= 300); } } if (left === 300 || left === 60) toast("متبقي " + (left === 300 ? "5 دقائق" : "دقيقة واحدة")); if (left <= 0) { if (KIND === "domain" || KIND === "mistakes") { if (!ST.over) { ST.over = true; alert("انتهى الوقت المقرر لهذا الاختبار. يمكنك متابعة الإجابة وتسليم الاختبار عندما تنتهي."); } } else { toast("انتهى الوقت: سُلِّمت الأسئلة التي أجبت عنها، وتُحتسب غير المجابة بدرجة صفر."); submit(true); } } };
    function cleanup() { timers.forEach(clearInterval); handlers.forEach((f) => f()); document.body.classList.remove("ex-active"); window.onbeforeunload = null; active = null; }
    document.body.classList.add("ex-active"); tick(); timers.push(setInterval(tick, 1000), setInterval(save, 15000));
    $("#ex-pal").onclick = (e) => { const b = e.target.closest("[data-go],[data-nf]"); if (!b) return; keep(); if (b.dataset.go) ST.i = +b.dataset.go; else { for (let s = 1; s <= qs.length; s++) { const k = (ST.i + s) % qs.length; if (flags.has(qs[k].id)) { ST.i = k; break; } } } paintQ(); save(); };
    $("#ex-prev").onclick = () => { keep(); ST.i--; paintQ(); save(); }; $("#ex-next").onclick = () => { keep(); ST.i++; paintQ(); save(); }; $("#ex-sub").onclick = () => submit(false);
    if (pr.block_copy) { const warn = (e) => { e.preventDefault(); toast("نسخ محتوى الاختبار غير مسموح."); ST.events.push({ t: "copy", at: Date.now() }); ST.dirty = true; }; ["copy", "cut", "contextmenu", "selectstart", "dragstart"].forEach((ev) => on(document, ev, (e) => { if (e.target.closest && e.target.closest("#ex") && !e.target.closest("select,input,textarea")) warn(e); })); }
    if (pr.warn_leave) { on(document, "visibilitychange", () => { if (document.hidden) { ST.events.push({ t: "hidden", at: Date.now() }); ST.dirty = true; } else toast("تنبيه: غادرتَ صفحة الاختبار وسُجّل ذلك في المحاولة."); }); on(window, "blur", () => { ST.events.push({ t: "blur", at: Date.now() }); ST.dirty = true; }); window.onbeforeunload = (e) => { e.preventDefault(); e.returnValue = ""; }; }
    if (TL.calculator) toolWin("calc", "الآلة الحاسبة", calcHtml(TL.calculator), calcWire(TL.calculator), $("#ex-bcalc"), $("#ex"));
    if (TL.whiteboard) toolWin("wb", "اللوحة البيضاء", wbHtml(), wbWire, $("#ex-bwb"), $("#ex"));
    on(document, "visibilitychange", () => { if (document.hidden) { keep(); ST.dirty = true; save(); } });
    $("#ex-exit").onclick = async () => { if (!confirm(TRY ? (ex._visitor ? "الخروج من الاختبار؟ لن تُحتسب إجاباتك." : "الخروج من تجربة الاختبار؟ لا يُحفظ شيء.") : "سيُحفظ تقدمك في هذا الاختبار ويمكنك العودة لمتابعته" + (deadline ? "، لكن المؤقت يستمر ويُسلَّم الاختبار تلقائيًا عند انتهاء الوقت." : ".") + " هل تريد الخروج الآن؟")) return; keep(); ST.dirty = true; await save(); if (ST.submitted) return; cleanup(); if (!TRY) toast("تم حفظ تقدمك. تابع الاختبار من اختبارات الدورة."); leaveExam(ex); };
    active = { cleanup, flush: async () => { if (ST.submitted) return; keep(); ST.dirty = true; await save(); } }; paintQ();
  }
  /* تقرير الأداء بعد التسليم: مقياس بأربع فئات + أداء كل مجال + توصيات. الفئات للإرشاد فقط وليست قرار توظيف */
  const BANDS = [["needs", "بحاجة إلى تحسين", "#b91c1c"], ["below", "دون المستوى", "#d97706"], ["good", "جيد", "#2563eb"], ["top", "ممتاز", "#15803d"]];
  function bandCuts(ex) { const c = Math.max(50, Math.min(+ex.pass_pct || 70, 85)); return [50, c, 85]; }
  function bandOf(pct, cuts) { return pct >= cuts[2] ? 3 : pct >= cuts[1] ? 2 : pct >= cuts[0] ? 1 : 0; }
  /* مؤشر نضج الفرد في إدارة المشاريع (استرشادي): مستوياته بحدود فئات الأداء نفسها */
  const LEVELS = [
    ["مبتدئ", "تعرف بعض المفاهيم، لكن اختياراتك في المواقف العملية لم تستقر بعد. ابدأ بأساسيات إدارة المشاريع ثم أعد الاختبار."],
    ["متطور", "لديك أساس جيد، وتحتاج إلى تدريب أكثر على ترتيب الأولويات واختيار التصرف الأنسب في المواقف."],
    ["ممارس", "تتصرف بصورة سليمة في أغلب المواقف. ركّز على المجالات الأضعف لتصل إلى المستوى المتقدم."],
    ["متقدم", "تحلل المواقف وتختار التصرف المناسب بثبات. حافظ على مستواك وطبّقه في مشاريعك."]];
  const levelOf = (pct, ex) => LEVELS[bandOf(pct, bandCuts(ex))][0];
  /* التوصية بالشهادة حسب سنوات الخبرة التي ذكرها الزائر */
  function certHtml(exp) {
    if (!exp) return "";
    const pmp = exp === "ge3", code = pmp ? "PMP®" : "CAPM®";
    return `<div class="panel" style="margin-block:12px"><p>${pmp ? "خبرتك 3 سنوات فأكثر" : "خبرتك أقل من 3 سنوات"}، لذلك <b>نوصيك بشهادة ${code}</b>. تأكد من استيفاء شروط التقدّم المعتمدة لدى PMI.</p><a class="btn" href="#/program/${pmp ? "pmp" : "capm"}">تعرّف على برنامج ${code}</a></div>`;
  }
  function maturityHtml(pct, dom, count, cuts, exp) {
    const at = bandOf(pct, cuts);
    const steps = LEVELS.map((l, i) => `<li style="flex:1;min-width:90px;text-align:center;padding:10px 6px;border-radius:12px;border:2px solid ${BANDS[i][2]};${i === at ? `background:${BANDS[i][2]};color:#fff;font-weight:700` : "opacity:.6"}"${i === at ? ' aria-current="true"' : ""}>${i + 1}. ${l[0]}</li>`).join("");
    const byDom = count >= 30 && dom.length ? `<ul class="xr-next">${dom.map((d) => `<li><bdi dir="auto">${esc(d.k)}</bdi>: <b>${LEVELS[bandOf(d.pct, cuts)][0]}</b></li>`).join("")}</ul>` : count < 30 ? '<p class="hint">لمعرفة مستواك في كل مجال اختبر 30 سؤالًا أو أكثر.</p>' : "";
    return `<section class="panel xr-mat"><h3>مؤشر نضجك التقريبي في إدارة المشاريع: <span style="color:${BANDS[at][2]}">${LEVELS[at][0]}</span></h3><ol style="display:flex;flex-wrap:wrap;gap:8px;list-style:none;padding:0;margin-block:12px">${steps}</ol><p>${LEVELS[at][1]}</p>${byDom}${certHtml(exp)}<p class="ex-notes"><b>تنبيه:</b> هذا قياس تقريبي واسترشادي لنضجك الشخصي، مبني على ${N(count)} سؤالًا في هذا الاختبار وحده، وليس شهادة ولا مقياسًا معتمدًا. كلما زاد عدد الأسئلة كان المؤشر أقرب إلى الواقع.</p></section>`;
  }
  const BAND_MSG = [
    "لديك نقاط ضعف كثيرة في هذا الاختبار. ادرس وحدات المجال من جديد ثم أعد الاختبار.",
    "أداؤك دون المستوى المطلوب. راجع أخطاءك جيدًا ثم أعد الاختبار قبل الانتقال إلى الاختبار التالي.",
    "أداؤك جيد. راجع أخطاءك ثم انتقل إلى الاختبار التالي.",
    "أداؤك ممتاز. راجع أخطاءك القليلة ثم انتقل إلى الاختبار التالي.",
  ];
  function reportHtml(R, ex) {
    const cuts = bandCuts(ex), pct = Math.max(0, Math.min(100, +R.pct || 0)), bi = bandOf(pct, cuts), col = BANDS[bi][2], pass = !!R.passed;
    const segs = [[0, cuts[0]], [cuts[0], cuts[1]], [cuts[1], cuts[2]], [cuts[2], 100]];
    const rng = (i) => (i === 0 ? "أقل من " + N(cuts[0]) + "٪" : i === 3 ? N(cuts[2]) + "٪ فأكثر" : N(segs[i][0]) + "٪ إلى أقل من " + N(segs[i][1]) + "٪");
    const gauge = `<div class="xr-gauge" role="img" aria-label="نتيجتك ${N(pct)}٪ — ${BANDS[bi][1]}"><div class="xr-segs">${segs.map((g, i) => `<span style="flex:${Math.max(g[1] - g[0], 0.0001)};background:${BANDS[i][2]}"></span>`).join("")}</div><i class="xr-pass" style="right:${Math.min(+ex.pass_pct || 70, 100)}%" title="درجة النجاح"></i><b class="xr-mark" style="right:${pct}%;border-color:${col}"><em>أنت</em></b><div class="xr-lbl">${segs.map((g, i) => `<span style="flex:${Math.max(g[1] - g[0], 0.0001)};color:${BANDS[i][2]}">${BANDS[i][1]}</span>`).join("")}</div></div>`;
    const dom = (R.domain_scores && ex.kind !== "domain") ? Object.entries(R.domain_scores).map(([k, v]) => ({ k, pct: v.max ? Math.round((v.got / v.max) * 1000) / 10 : 0, got: v.got, max: v.max })) : [];
    const domHtml = dom.length ? `<h3>أداؤك حسب المجالات المعرفية</h3><p class="hint">حُسب أداؤك في كل مجال بالفئات نفسها، لتعرف نقاط قوتك والمجالات التي تحتاج إلى تطوير.</p><div class="xr-doms">${dom.map((d) => { const b2 = bandOf(d.pct, cuts); return `<div class="xr-dom"><div class="xr-dh"><b><bdi dir="auto">${esc(d.k)}</bdi></b><span class="xr-chip" style="background:${BANDS[b2][2]}">${BANDS[b2][1]}</span></div><div class="bar-p"><i style="width:${Math.round(d.pct)}%;background:${BANDS[b2][2]}"></i></div><small>${N(d.got)} من ${N(d.max)} · ${N(Math.round(d.pct))}٪</small></div>`; }).join("")}</div>` : "";
    const weak = dom.filter((d) => bandOf(d.pct, cuts) <= 1).sort((a, c) => a.pct - c.pct), strong = dom.filter((d) => bandOf(d.pct, cuts) === 3);
    const left = ex.max_attempts ? ex.max_attempts - ((+ex.attempts_used || 0) + 1) : null, canRetry = !ex._try && ex.id && (left === null || left > 0);
    const isDom = ex.kind === "domain", area = String(ex.title || "").replace(/^\s*اختبار\s+/, "");
    const visitorNext = `<ul class="xr-next"><li>${BAND_MSG[bi]}</li>${weak.length ? `<li>ركّز مراجعتك على: <b>${weak.map((d) => `<bdi dir="auto">${esc(d.k)}</bdi>`).join("، ")}</b>.</li>` : ""}${strong.length ? `<li>نقاط قوتك: <b>${strong.map((d) => `<bdi dir="auto">${esc(d.k)}</bdi>`).join("، ")}</b>.</li>` : ""}<li>راجع أخطاءك وشرحها من «مراجعة الإجابات»، ثم أعد الاختبار.</li></ul>`;
    const next = `<ul class="xr-next"><li>${BAND_MSG[bi]}</li>${weak.length ? `<li>ركّز مراجعتك على: <b>${weak.slice(0, 4).map((d) => `<bdi dir="auto">${esc(d.k)}</bdi>`).join("، ")}</b>.</li>` : ""}${strong.length ? `<li>نقاط قوتك: <b>${strong.slice(0, 4).map((d) => `<bdi dir="auto">${esc(d.k)}</bdi>`).join("، ")}</b>، حافظ عليها.</li>` : ""}${isDom ? `<li>هذا التقييم يخص <b><bdi dir="auto">${esc(area)}</bdi></b> فقط، ولا يعكس أداءك في بقية المجالات؛ ستظهر نتيجة كل مجال في اختباره الخاص.</li>` : ""}<li>استمر في التدرّب على الاختبارات حتى تبلغ نتيجة ممتازة (${N(cuts[2])}٪ فأكثر).</li><li>بعد اجتياز الاختبار انتقل إلى الاختبار التالي في مسارك، وراجع الأسئلة التي أخطأت فيها من «مراجعة الإجابات».</li></ul>`;
    const who = (!ex._visitor && window.LMS && window.LMS.S && window.LMS.S.name) || "", dt = new Date().toLocaleDateString("ar-u-nu-latn", { year: "numeric", month: "long", day: "numeric" });
    return `<div class="xr"><header class="xr-hd"><div><h1 class="ex-title">${esc(ex.title)}</h1><small>تقرير الأداء${who ? " · " + esc(who) : ""} · ${esc(dt)}</small></div><div class="xr-st xr-st-${pass ? "ok" : "no"}">${pass ? "ناجح" : "لم تجتز بعد"}</div></header>
      <section class="panel xr-main"><div class="xr-score"><div class="score ${pass ? "pass" : "fail"}">${N(pct)}٪</div><p>${N(R.score)} من ${N(R.max_score)} درجة · درجة النجاح ${N(+ex.pass_pct || 70)}٪</p></div>
        <h3>${isDom ? `أداؤك في <bdi dir="auto">${esc(area)}</bdi>` : "أداؤك العام"}: <span style="color:${col}">${BANDS[bi][1]}</span></h3>${gauge}
        <details class="xr-how"><summary>ماذا يعني هذا المقياس؟</summary><p>${isDom ? "هذا الاختبار خاص بمجال واحد، فيُقيَّم أداؤك في هذا المجال وحده" : "يقيّم المقياس أداءك العام في الاختبار"} بأربع فئات تعكس نسبة الأسئلة التي أجبت عنها إجابة صحيحة. الفئات للإرشاد فقط، لتعرف أين تحتاج إلى مزيد من الاستعداد، ولا تُستخدم لأي غرض آخر كقرارات التوظيف.</p><ul class="xr-leg">${BANDS.map((b2, i) => `<li><i style="background:${b2[2]}"></i><b>${b2[1]}</b> <small>(${rng(i)})</small><span>${BAND_MSG[i]}</span></li>`).join("")}</ul>
        <h4>كيف تُحسب نتيجتك؟</h4><p>لكل سؤال درجته المحددة (ولكل سؤال فرعي داخل السيناريو درجته الخاصة)، وتُحسب نتيجتك النهائية من مجموع الدرجات التي حصلت عليها. وتحدد النسبة المئوية الفئة التي يقع فيها أداؤك.</p></details></section>
      ${ex._visitor ? maturityHtml(pct, dom, (R._items || []).length, cuts, ex.experience) : ""}
      ${domHtml ? `<section class="panel xr-dm">${domHtml}</section>` : ""}
      ${R.can_review ? `<section class="panel xr-weak" id="xr-weak" hidden></section>` : ""}
      <section class="panel xr-nx"><h3>ماذا يمكنك أن تفعل بعد ذلك؟</h3>${ex._visitor ? visitorNext : next}</section>
      <div class="row xr-act no-print">${ex._visitor ? `<button class="btn" id="ex-rev">مراجعة الأسئلة مع الشرح</button><button type="button" class="btn alt" id="ex-done">إعادة الاختبار</button><a class="btn alt" href="#/">الرئيسية</a><button type="button" class="btn alt" onclick="window.print()">🖨 طباعة التقرير</button></div></div>` : `${R.can_review ? `<button class="btn" id="ex-rev">مراجعة الإجابات</button>` : ""}${canRetry ? `<a class="btn alt" href="#/exam/${esc(ex.id)}">إعادة الاختبار</a>` : ""}<button type="button" class="btn" id="ex-done">العودة إلى الدورة</button><a class="btn alt" href="${courseExams(ex)}">اختبارات الدورة</a><button type="button" class="btn alt" onclick="window.print()">🖨 طباعة التقرير</button></div></div>`}`;
  }
  /* نقاط ضعف المتدرب: من إجاباته الخاطئة وغير المجابة يُستخرج لكل سؤال «الخلاصة» من شرحه كنصيحة (Tips & Tricks) تُعرض في التقرير */
  async function weakPaint(R, ex) {
    try {
      let items = R._items; if (!items) { const { data, error } = await fetchReview(R.attempt_id, ex); if (error) return; items = data; }
      const box = $("#xr-weak"); if (!box || !Array.isArray(items)) return;
      const miss = items.filter((it) => { const un = it.user_answer == null || (Array.isArray(it.user_answer) && !it.user_answer.length); return it.got != null && (un || it.got < (+it.points || 1) - 1e-6); });
      if (!miss.length) { box.hidden = false; box.innerHTML = `<h3>نقاط ضعفك ونصائح</h3><p class="hint">لم تُخطئ في أي سؤال. أحسنت، واصل التدرّب للحفاظ على مستواك.</p>`; return; }
      const tip = (e) => { e = String(e || ""); let m = e.match(/الخلاصة\s*:?\s*([\s\S]*?)(?:\n\s*\n|🧠|$)/); if (!m) m = e.match(/الإجابة الصحيحة\s*:?\s*([\s\S]*?)(?:\n|$)/); return m ? m[1].replace(/👉|🎯/g, "").replace(/\s+/g, " ").trim() : ""; };
      const short = (t) => { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > 120 ? t.slice(0, 120) + "…" : t; };
      const cap = ex._visitor ? miss.length : 6, mine = (it) => (ex._visitor ? (Array.isArray(it.user_answer) ? it.user_answer.map((k) => (it.options || [])[k]).filter(Boolean).join(" / ") : "") || "لم تجب" : "");
      const rows = miss.slice(0, cap).map((it) => { const t = ex._visitor ? "" : tip(it.explanation), ok = it.qtype === "mcq_single" || it.qtype === "mcq_multi" || !it.qtype ? (it.correct || []).map((k) => (it.options || [])[k]).filter(Boolean) : []; return `<li><b><bdi dir="auto">${esc(short(it.stem))}</bdi></b>${mine(it) ? `<small>إجابتك: <bdi dir="auto">${esc(mine(it))}</bdi></small>` : ""}${ok.length ? `<small>الإجابة الصحيحة: <bdi dir="auto">${esc(ok.join(" / "))}</bdi></small>` : ""}${t ? `<span class="xr-tip">💡 <bdi dir="auto">${esc(t)}</bdi></span>` : ""}</li>`; }).join("");
      box.hidden = false; box.innerHTML = `<h3>نقاط ضعفك ونصائح لتجاوزها</h3><p class="hint">أخطأت أو تركت ${N(miss.length)} ${miss.length === 1 ? "سؤالًا" : "أسئلة"}. ${ex._visitor ? "هذه أخطاؤك، وتجد شرح كل سؤال في المراجعة." : "هذه أهم الأسئلة مع الفكرة التي تفيدك في أمثالها، وراجع بقيتها من «مراجعة الإجابات»."}</p><ul class="xr-wk">${rows}</ul>${miss.length > cap ? `<p class="hint">وتوجد ${N(miss.length - cap)} أسئلة أخرى في «مراجعة الإجابات».</p>` : ""}`;
    } catch (e) { /* القسم اختياري ولا يعطّل التقرير */ }
  }
  function resultView(view, R, ex) {
    view.innerHTML = `<div class="wrap" style="max-width:860px;padding-block:32px">${R.show_score ? reportHtml(R, ex) : `<h1 class="ex-title">${esc(ex.title)}</h1><div class="panel result"><p>تم تسليم الاختبار.</p><div class="row" style="justify-content:center">${R.can_review ? `<button class="btn" id="ex-rev">مراجعة الإجابات</button>` : ""}<button type="button" class="btn" id="ex-done">العودة إلى الدورة</button><a class="btn alt" href="${courseExams(ex)}">اختبارات الدورة</a></div></div>`}</div>`;
    $("#ex-done").onclick = () => leaveExam(ex);
    if (R.show_score && R.can_review) weakPaint(R, ex);
    const rb = $("#ex-rev"); if (rb) rb.onclick = async () => { if (ex._visitor) ex._report = () => resultView(view, R, ex); if (R._try) return reviewView(view, R._items, ex); const { data, error, seb } = await fetchReview(R.attempt_id, ex); if (!rb.isConnected) return; if (seb) return showReviewGate(view.firstElementChild); if (error) return toast(errMsg(error)); reviewView(view, data, ex); };
  }
  /* مراجعة الإجابات: سؤال واحد في كل صفحة مع لوحة ملوّنة (صحيح/خاطئ/بلا إجابة) وتنقّل حتى نهاية المراجعة */
  function reviewView(view, items, ex) {
    let i = 0; const pts = (it) => +it.points || 1, st = (it) => { const un = it.user_answer == null || (Array.isArray(it.user_answer) && !it.user_answer.length); return un ? "no" : it.got == null ? "" : it.got >= pts(it) - 1e-6 ? "ok" : it.got > 0 ? "part" : "bad"; };
    const cnt = { ok: 0, part: 0, bad: 0, no: 0 }; items.forEach((it) => { const k = st(it); if (cnt[k] != null) cnt[k]++; });
    const sum = items.some((it) => it.got != null) ? `<p class="hint xr-rvsum">✓ صحيحة: <b>${N(cnt.ok)}</b> · ✗ خاطئة: <b>${N(cnt.bad + cnt.part)}</b> · ⚠ بلا إجابة: <b>${N(cnt.no)}</b></p>` : "";
    view.innerHTML = `<div class="ex-stamp" aria-hidden="true"></div><div class="wrap exam-wrap" style="max-width:980px;padding-block:32px">${ex._visitor ? "" : `<div class="crumbs"><a href="${courseExams(ex)}">اختبارات الدورة</a> / مراجعة</div>`}<h1 class="ex-title">${esc(ex.title)} — مراجعة الإجابات</h1>${sum}<div class="ex-body"><aside class="ex-pal" id="rv-pal" aria-label="الأسئلة"></aside><section id="rv-q" class="panel"></section></div><div class="ex-foot"><button class="btn alt" id="rv-prev">→ السابق</button><button class="btn alt" id="rv-next">التالي ←</button>${ex._visitor ? `<button type="button" class="btn amber" id="rv-end">العودة إلى التقرير</button>` : `<a class="btn amber" id="rv-end" href="${courseExams(ex)}">إنهاء المراجعة</a>`}</div></div>`;
    const paint = () => {
      const it = items[i];
      $("#rv-pal").innerHTML = items.map((x, k) => `<button type="button" class="${k === i ? "on" : ""} rv-${st(x) || "x"}" data-go="${k}" aria-label="السؤال ${N(k + 1)}">${N(k + 1)}</button>`).join("");
      $("#rv-q").innerHTML = `<div class="ex-trrow"><button type="button" class="ex-tr ${it._en ? "on" : ""}" id="rv-tr">🌐 ${it._en ? "عرض بالعربية" : "Translate to English"}</button></div>${qHtml({ ...it, correct: it.correct || [], explanation: it.explanation || "", _review: true, _got: it.got }, it.user_answer, i, !!it.correct, it._en)}<p>${it.got != null ? "درجتك: " + N(it.got) + " من " + N(it.points) : ""}</p><p class="hint" style="text-align:center">${N(i + 1)} / ${N(items.length)}</p>`;
      $$("#rv-q input,#rv-q select").forEach((x) => (x.disabled = true)); $("#rv-prev").disabled = i === 0; $("#rv-next").disabled = i === items.length - 1; $("#rv-next").style.display = i === items.length - 1 ? "none" : "";
    };
    view.onclick = async (e) => {
      const go = e.target.closest("#rv-pal [data-go]"); if (go) { i = +go.dataset.go; paint(); window.scrollTo(0, 0); return; }
      if (e.target.closest("#rv-prev")) { i = Math.max(0, i - 1); paint(); window.scrollTo(0, 0); return; }
      if (e.target.closest("#rv-next")) { i = Math.min(items.length - 1, i + 1); paint(); window.scrollTo(0, 0); return; }
      if (ex._visitor && e.target.closest("#rv-end")) { view.onclick = null; ex._report(); window.scrollTo(0, 0); return; }
      const b = e.target.closest("#rv-tr"); if (!b) return; const it = items[i];
      if (!it._en && !hasEn(it)) { b.disabled = true; b.textContent = "⏳ Translating…"; if (!(await MT(it))) { b.disabled = false; b.textContent = "تعذّرت الترجمة، أعد المحاولة"; return; } }
      it._en = !it._en; paint();
    };
    paint();
  }
  /* تجربة المدير: يُشغَّل الاختبار بالواجهة نفسها التي يراها المتدرب (مؤقت، لوحة أسئلة، أدوات، سيناريو ثابت، تسليم ونتيجة ومراجعة)
     لكن بلا أي محاولة أو حفظ أو قراءة من الخادم، والتصحيح يتم محليًا بالدرجات المعتمدة للأسئلة. */
  const sameSet = (a, c) => a.length === c.length && a.every((x) => c.includes(x));
  const inReg = (r, x, y) => (r.type === "rect" ? x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h : r.type === "circle" ? (x - r.x) ** 2 + (y - r.y) ** 2 <= r.r * r.r : (() => { let o = false; const P = r.pts || []; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { if (P[i][1] > y !== P[j][1] > y && x < ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) o = !o; } return o; })());
  function scoreQ(q, a) {
    if (a == null) return 0;
    if (q.qtype === "matching") { const m = q.correct || []; return Array.isArray(a) && m.length && a.length === m.length && m.every((p) => a.some((z) => z[0] === p[0] && sameRight(q, z[1], p[1]))) ? 1 : 0; }
    if (q.qtype === "hotspot") return a.x != null && (q.correct || []).some((r) => inReg(r, a.x, a.y)) ? 1 : 0;
    return Array.isArray(a) && a.length && sameSet(a.slice().sort(), (q.correct || []).slice().sort()) ? 1 : 0;
  }
  function tryResult(qs, answers, ex) {
    let score = 0, max = 0; const dom = {}, items = qs.map((q) => { const pts = +q.points || 1, got = scoreQ(q, answers[q.id]) * pts; score += got; max += pts; if (q.domain) { const d = dom[q.domain] || (dom[q.domain] = { got: 0, max: 0 }); d.got += got; d.max += pts; } return { ...q, user_answer: answers[q.id], points: pts, got }; });
    const pct = max ? Math.round((score / max) * 1000) / 10 : 0;
    return { _try: true, _items: items, show_score: ex.show_score !== false, passed: pct >= (+ex.pass_pct || 0), pct, score, max_score: max, can_review: ex.show_answers !== false, attempt_id: "try", domain_scores: Object.keys(dom).length ? dom : null };
  }
  function tryout(exam, qsIn) {
    stop(); let qs = qsIn.filter((q) => exam.mode === "cbt" || q.qtype !== "hotspot");
    if (!qs.length) { toast("لا أسئلة في هذا الاختبار لتجربته."); return; }
    if (exam.shuffle_questions) { const g = new Map(); qs.forEach((q) => { const k = q.scenario_id || q.id; if (!g.has(k)) g.set(k, []); g.get(k).push(q); }); const arr = [...g.values()]; for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } qs = arr.flat(); }
    const ov = document.createElement("div"); ov.id = "ex-tryov"; ov.style.cssText = "position:fixed;inset:0;z-index:9000;overflow:auto;background:" + (getComputedStyle(document.body).backgroundColor || "#fff");
    ov.innerHTML = `<div style="position:sticky;top:0;z-index:9100;display:flex;gap:12px;align-items:center;justify-content:space-between;padding:8px 16px;background:#b45309;color:#fff;font-weight:700"><span>🧪 تجربة المدير: هكذا يراه المتدرب تمامًا، ولا تُسجَّل أي محاولة أو نتيجة</span><button type="button" class="btn alt" id="ex-tryx">إغلاق التجربة</button></div><div id="ex-tryv" dir="rtl" lang="ar"></div>`;
    document.body.appendChild(ov); const view = $("#ex-tryv", ov);
    const close = () => { try { if (active) active.cleanup(); } catch (e) { /* ignore */ } document.body.classList.remove("ex-active"); ov.remove(); };
    const ex = { ...exam, program: null, _try: true, _close: close }; $("#ex-tryx", ov).onclick = close;
    ov.addEventListener("click", (e) => { const a = e.target.closest && e.target.closest('a[href^="#/"]'); if (a) { e.preventDefault(); close(); } });
    if (window.COURSE_COLOR && exam.course_id) window.COURSE_COLOR.apply(view, exam.course_id);
    const secs = exam.duration_min ? exam.duration_min * 60 : exam.seconds_per_question ? exam.seconds_per_question * qs.length : 0, now = Date.now();
    run(view, { attempt_id: "try-" + now, server_now: new Date(now).toISOString(), deadline: secs ? new Date(now + secs * 1000).toISOString() : null, answers: {}, settings: { title: exam.title, instructions: exam.instructions || "", tools: exam.tools || {}, protection: {} }, questions: qs }, ex);
  }
  /* اختبار الزائر: الواجهة والتقرير نفسهما، بلا حساب ولا حفظ. onLeave يعيد صفحة مقدمة الاختبار */
  function trial(view, exam, qs, onLeave) {
    stop();
    const secs = exam.duration_min ? exam.duration_min * 60 : 0, now = Date.now();
    const gone = () => { if (location.hash.indexOf("#/trial") === 0) return; window.removeEventListener("hashchange", gone); if (active) active.cleanup(); view.onclick = null; };
    window.addEventListener("hashchange", gone);
    const ex = { ...exam, program: null, kind: "trial", _try: true, _visitor: true, _close: () => { window.removeEventListener("hashchange", gone); if (active) active.cleanup(); view.onclick = null; onLeave(); } };
    run(view, { attempt_id: "trial-" + now, server_now: new Date(now).toISOString(), deadline: secs ? new Date(now + secs * 1000).toISOString() : null, answers: {}, settings: { title: exam.title, instructions: exam.instructions || "", tools: exam.tools || {}, protection: {} }, questions: qs }, ex);
  }
  /* معاينة المدير: عرض الأسئلة مع الإجابات الصحيحة بلا تسجيل أي محاولة */
  function preview(exam, qs, X) {
    const d = X.dialog(`<div class="adm-dlgf wide ex-prev"><h3>${esc(exam.title)} <small>(معاينة — لا تُسجَّل نتيجة)</small></h3><p>${N(qs.length)} سؤال · ${exam.duration_min ? N(exam.duration_min) + " دقيقة" : "بلا مدة"} · نجاح ${N(exam.pass_pct)}٪ · ${exam.mode === "cbt" ? "CBT" : exam.mode === "practice" ? "تدريب" : "اختبار"}</p>
      ${qs.filter((q) => exam.mode === "cbt" || q.qtype !== "hotspot").map((q, i) => `<div class="panel" style="margin-block:10px">${qHtml(q, null, i, true)}</div>`).join("") || "<p>لا أسئلة.</p>"}${qs.some((q) => exam.mode !== "cbt" && q.qtype === "hotspot") ? `<p class="hint">استُبعدت أسئلة النقر والتحديد لأن نمط الاختبار ليس CBT.</p>` : ""}<div class="adm-fa"><form method="dialog"><button class="btn btn-gold sm">إغلاق</button></form></div></div>`); d.classList.add("wide");
  }
  async function review(attemptId, examId) {
    stop(); const view = $("#view"); view.dir = "rtl"; view.lang = "ar";
    if (!C() || !C().enabled || !C().user) { view.innerHTML = `<div class="welcome panel"><h2>سجّل الدخول لمراجعة الاختبار</h2><a class="btn" href="#/login">تسجيل الدخول</a></div>`; return; }
    view.innerHTML = `<div class="welcome panel"><p aria-busy="true">جارٍ التحميل…</p></div>`;
    const nv = window.NAV.seq, ex = (await findExam(examId)) || { title: "الاختبار" }; const { data, error, seb } = await fetchReview(attemptId, ex);
    if (window.NAV.stale(nv)) return;
    if (seb) { view.innerHTML = `<div class="wrap" style="max-width:820px;padding-block:32px">${window.SEB.gateHtml({}, REVIEW_WHY)}<p><a class="btn alt" href="#/dashboard">لوحتي</a></p></div>`; return; }
    if (error || !data) { view.innerHTML = `<div class="welcome panel"><h2>المراجعة غير متاحة</h2><p>لا تتيح إعدادات هذا الاختبار مراجعة الإجابات.</p><a class="btn" href="#/dashboard">لوحتي</a></div>`; return; }
    document.title = ex.title + " | " + (window.SITE ? window.SITE.name : ""); if (window.COURSE_COLOR && ex.program) window.COURSE_COLOR.apply(view, ex.program.id);
    reviewView(view, data, ex); if (window.LMS && LMS.addCrumbs) setTimeout(() => LMS.addCrumbs(["exam", examId], ex.title + " — مراجعة"), 0);
  }
  window.EXAMS = { levelOf, mountList, take, review, preview, tryout, trial, matching: (el, q) => { el.innerHTML = matchHtml(q, null, false, false); wireMatching($("[data-mt]", el)); }, flush: () => (active && active.flush ? active.flush() : Promise.resolve()) };
})();
