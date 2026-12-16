/* عرض الشهادة (تصميم أفقي A4 مطابق للنموذج المعتمد): يُستخدم في صفحة المتدرب ومعاينة المدير والطباعة.
   كل دورة لها لون إطار خارجي مختلف، ويمكن ضبط الألوان والنصوص والشعار والختم والتواقيع من لوحة الإدارة ← الشهادات ← الإعدادات.
   النصوص تقبل {hours} {course} {name} {date} وسطرًا جديدًا. القيمة none تُخفي الصورة. */
(function () {
  "use strict";
  /* ألوان الإطار الخارجي الافتراضية لكل دورة (يمكن تغييرها لكل دورة) */
  const COLORS = { pmp: "#363d94", capm: "#0f766e", rmp: "#7c2d92", acp: "#b45309", cp: "#0e7490", pmocp: "#9f1239" };
  const PALETTE = ["#363d94", "#0f766e", "#7c2d92", "#b45309", "#0e7490", "#9f1239", "#1d4ed8", "#166534"];
  const DEF = {
    enabled: true, auto_issue: false, require_domain_exams: false, show_hours: true, show_serial: true,
    title: "CERTIFICATE OF COMPLETION", intro_text: "THIS IS TO CERTIFY THAT", body_text: "Has earned {hours} contact hours by completing the\n{course}",
    frame_color: "#b0122f", name_color: "#b0122f",
    logo_url: "assets/cert/logo.webp", stamp_url: "assets/cert/stamp.webp",
    sig1_img: "assets/cert/sign-juma.webp", sig1_name: "ENG.Juma Elallus", sig1_title: "General Manager",
    sig2_img: "assets/cert/sign-ahmed.webp", sig2_name: "ENG.Ahmed Aldeib", sig2_title: "INSTRUCTOR"
  };
  /* خطوط الشهادة المتاحة (Google Fonts تُحمَّل عند الحاجة) */
  const FONTS = [["Bebas Neue", "400"], ["Lora", "400;700"], ["Syne", "700"], ["Playfair Display", "400;700"], ["Cinzel", "400;700"], ["Cormorant Garamond", "500;700"], ["Montserrat", "400;700"], ["Poppins", "400;600"], ["Oswald", "400;600"], ["Merriweather", "400;700"], ["Raleway", "400;700"], ["Roboto Slab", "400;700"], ["Libre Baskerville", "400;700"], ["Great Vibes", "400"], ["Dancing Script", "400;700"], ["Allura", "400"], ["Amiri", "400;700"], ["Cairo", "400;700"], ["Tajawal", "400;700"], ["Reem Kufi", "400;700"], ["Aref Ruqaa", "400;700"]];
  const FDEF = { title: "Bebas Neue", intro: "Lora", name: "Syne", body: "Lora", course: "Lora", on: "Lora", no: "Lora", sg1n: "Lora", sg1t: "Lora", sg2n: "Lora", sg2t: "Lora" };
  const loaded = new Set(["Bebas Neue", "Lora", "Syne", "Playfair Display"]);
  function loadFonts(names) {
    const need = [...new Set(names)].filter((n) => n && !loaded.has(n) && FONTS.some((f) => f[0] === n)); if (!need.length) return;
    need.forEach((n) => loaded.add(n));
    const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "https://fonts.googleapis.com/css2?" + need.map((n) => "family=" + n.replace(/ /g, "+") + ":wght@" + FONTS.find((f) => f[0] === n)[1]).join("&") + "&display=swap"; document.head.appendChild(l);
  }
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const merge = (st) => { const o = Object.assign({}, DEF); Object.keys(st || {}).forEach((k) => { if (st[k] !== null && st[k] !== undefined && st[k] !== "") o[k] = st[k]; }); return o; };
  const url = (serial) => location.origin + location.pathname + "#/verify/" + encodeURIComponent(serial);
  const hashColor = (id) => { let h = 0; String(id).split("").forEach((c) => (h = (h * 31 + c.charCodeAt(0)) >>> 0)); return PALETTE[h % PALETTE.length]; };
  const colorOf = (id, st) => (st && st.border_color) || (window.COURSE_COLOR ? window.COURSE_COLOR.of(id) : COLORS[id] || hashColor(id));
  const MON = ["Jan.", "Feb.", "Mar.", "Apr.", "May", "Jun.", "Jul.", "Aug.", "Sep.", "Oct.", "Nov.", "Dec."];
  const enDate = (d) => { d = new Date(d || Date.now()); const n = d.getDate(), sfx = n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"; return n + sfx + " " + MON[d.getMonth()] + " " + d.getFullYear(); };
  const defCourseLabel = (prog) => { const code = String((prog && (prog.code || prog.id)) || "").replace(/[®™]/g, "").toUpperCase(); return code + "® Preparation Course" + (prog && prog.id === "pmp" ? "- Earn " + (prog.hours || 35) + " PDUs" : ""); };
  const cno = (n) => String(n == null ? "" : n).padStart(3, "0");
  /* rec: {holder_name, serial, cert_no, issued_at, hours, status}; st: إعدادات الدورة؛ prog: عنصر من PROGRAMS */
  function html(rec, st, prog) {
    const s = merge(st), hours = rec.hours != null ? rec.hours : prog && prog.hours, course = s.course_label || defCourseLabel(prog), date = enDate(rec.issued_at);
    const fonts = Object.assign({}, FDEF); Object.keys(s.fonts || {}).forEach((k) => { if (s.fonts[k]) fonts[k] = s.fonts[k]; }); loadFonts(Object.values(fonts));
    const fv = Object.keys(fonts).map((k) => `--f-${k}:'${String(fonts[k]).replace(/[^A-Za-z0-9 ]/g, "")}'`).join(";");
    const fill = (t) => esc(t).replace(/\{hours\}/g, esc(hours)).replace(/\{course\}/g, '<span class="c2-course">' + esc(course) + "</span>").replace(/\{name\}/g, esc(rec.holder_name)).replace(/\{date\}/g, esc(date)).replace(/\n/g, "<br>");
    const img = (u, cls) => (u && u !== "none" ? `<img class="${cls}" src="${esc(u)}" alt="" crossorigin="anonymous">` : "");
    const sg = (im, nm, tt, k) => `<div class="c2-sg">${img(im, "c2-sig")}<span class="c2-sn" style="font-family:var(--f-${k}n)">${esc(nm)}</span><span class="c2-st" style="font-family:var(--f-${k}t)">${esc(tt)}</span></div>`;
    const color = colorOf(prog && prog.id, st);
    return `<div class="cert2${rec.status === "revoked" ? " cert-revoked" : ""}" style="--cb:${esc(color)};--cf:${esc(s.frame_color)};--cn:${esc(s.name_color)};${fv}"><div class="c2-frame">
      ${img(s.logo_url, "c2-logo")}
      <h1 class="c2-title">${fill(s.title)}</h1><p class="c2-intro">${fill(s.intro_text)}</p>
      <div class="c2-name">${esc(rec.holder_name)}</div><div class="c2-line"></div>
      <p class="c2-body">${fill(s.body_text)}</p><p class="c2-on">On<b>${esc(date)}</b></p>
      ${rec.serial || rec.cert_no != null ? `<p class="c2-no">Certificate No.${esc(rec.serial || cno(rec.cert_no))}</p>` : ""}
      <div class="c2-foot">${sg(s.sig1_img, s.sig1_name, s.sig1_title, "sg1")}${img(s.stamp_url, "c2-stamp")}${sg(s.sig2_img, s.sig2_name, s.sig2_title, "sg2")}</div>
      ${s.show_serial && rec.serial ? `<small class="c2-serial" dir="ltr">Verify: ${esc(url(rec.serial))}</small>` : ""}${rec.status === "revoked" ? `<div class="cert-stamp">REVOKED</div>` : ""}</div></div>`;
  }
  window.CERTV = { FONTS, FDEF, loadFonts, DEF, merge, html, url, esc, colorOf, enDate, defCourseLabel, COLORS };
})();
