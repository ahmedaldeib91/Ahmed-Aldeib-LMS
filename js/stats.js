/* صفحة «إحصائيات» شهادات PMI: كرة أرضية ثلاثية الأبعاد (Canvas، إسقاط متعامد) وجدول الدول.
   الأعداد في js/stats-data.js. حدود الدول من world-atlas (Natural Earth، ملكية عامة) وتُحمَّل عند فتح الصفحة فقط. */
(function () {
  "use strict";
  const ATLAS = "https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json";
  const CERTS = [["capm", "CAPM"], ["pmp", "PMP"], ["rmp", "PMI-RMP"], ["acp", "PMI-ACP"], ["pmocp", "PMI-PMOCP"], ["pmicp", "PMI-CP"], ["pba", "PMI-PBA"], ["sp", "PMI-SP"], ["pgmp", "PgMP"], ["pfmp", "PfMP"], ["cpmai", "PMI-CPMAI"], ["cspp", "CSPP"]];
  /* رمز PMI الثلاثي + الرمز الثنائي (للاسم العربي) + الرقم في ملف الخريطة (ISO 3166-1) */
  const ISO = ("AFGAF004 ALAAX248 ALBAL008 DZADZ012 ASMAS016 ANDAD020 AGOAO024 AIAAI660 ATAAQ010 ATGAG028 ARGAR032 ARMAM051 ABWAW533 AUSAU036 AUTAT040 AZEAZ031 " +
    "BHSBS044 BHRBH048 BGDBD050 BRBBB052 BLRBY112 BELBE056 BLZBZ084 BENBJ204 BMUBM060 BTNBT064 BOLBO068 BESBQ535 BIHBA070 BWABW072 BVTBV074 BRABR076 IOTIO086 BRNBN096 BGRBG100 BFABF854 BDIBI108 " +
    "CPVCV132 KHMKH116 CMRCM120 CANCA124 CYMKY136 CAFCF140 TCDTD148 CHLCL152 CHNCN156 CXRCX162 CCKCC166 COLCO170 COMKM174 COGCG178 CODCD180 COKCK184 CRICR188 CIVCI384 HRVHR191 CUBCU192 CUWCW531 CYPCY196 CZECZ203 " +
    "DNKDK208 DJIDJ262 DMADM212 DOMDO214 ECUEC218 EGYEG818 SLVSV222 GNQGQ226 ERIER232 ESTEE233 SWZSZ748 ETHET231 FLKFK238 FROFO234 FJIFJ242 FINFI246 FRAFR250 GUFGF254 PYFPF258 ATFTF260 " +
    "GABGA266 GMBGM270 GEOGE268 DEUDE276 GHAGH288 GIBGI292 GRCGR300 GRLGL304 GRDGD308 GLPGP312 GUMGU316 GTMGT320 GGYGG831 GINGN324 GNBGW624 GUYGY328 HTIHT332 HMDHM334 VATVA336 HNDHN340 HKGHK344 HUNHU348 " +
    "ISLIS352 INDIN356 IDNID360 IRNIR364 IRQIQ368 IRLIE372 IMNIM833 ISRIL376 ITAIT380 JAMJM388 JPNJP392 JEYJE832 JORJO400 KAZKZ398 KENKE404 KIRKI296 XKOXK000 KWTKW414 KGZKG417 " +
    "LAOLA418 LVALV428 LBNLB422 LSOLS426 LBRLR430 LBYLY434 LIELI438 LTULT440 LUXLU442 MACMO446 MDGMG450 MWIMW454 MYSMY458 MDVMV462 MLIML466 MLTMT470 MHLMH584 MTQMQ474 MRTMR478 MUSMU480 MYTYT175 MEXMX484 FSMFM583 MDAMD498 MCOMC492 MNGMN496 MNEME499 MSRMS500 MARMA504 MOZMZ508 MMRMM104 " +
    "NAMNA516 NRUNR520 NPLNP524 NLDNL528 ANTAN530 NCLNC540 NZLNZ554 NICNI558 NERNE562 NGANG566 NIUNU570 NFKNF574 PRKKP408 MKDMK807 MNPMP580 NORNO578 OMNOM512 PAKPK586 PLWPW585 PSEPS275 PANPA591 PNGPG598 PRYPY600 PERPE604 PHLPH608 PCNPN612 POLPL616 PRTPT620 PRIPR630 QATQA634 " +
    "REURE638 ROURO642 RUSRU643 RWARW646 BLMBL652 SHNSH654 KNAKN659 LCALC662 MAFMF663 VCTVC670 SPMPM666 WSMWS882 SMRSM674 STPST678 SAUSA682 SENSN686 SRBRS688 SYCSC690 SLESL694 SGPSG702 SXMSX534 SVKSK703 SVNSI705 SLBSB090 SOMSO706 ZAFZA710 SGSGS239 KORKR410 SSDSS728 ESPES724 LKALK144 SDNSD729 SURSR740 SJMSJ744 SWESE752 CHECH756 SYRSY760 " +
    "TWNTW158 TJKTJ762 TZATZ834 THATH764 TLSTL626 TGOTG768 TKLTK772 TONTO776 TTOTT780 TUNTN788 TURTR792 TKMTM795 TCATC796 TUVTV798 UGAUG800 UKRUA804 AREAE784 GBRGB826 USAUS840 UMIUM581 URYUY858 UZBUZ860 VUTVU548 VENVE862 VNMVN704 VGBVG092 VIRVI850 WLFWF876 ESHEH732 YEMYE887 ZMBZM894 ZWEZW716").split(/\s+/)
    .reduce((m, s) => (m[s.slice(0, 3)] = { a2: s.slice(3, 5), num: s.slice(5) }, m), {});
  const AR_FIX = { PSE: "فلسطين", HKG: "هونغ كونغ", MAC: "ماكاو" };
  const fmt = (n) => Number(n).toLocaleString("en-US");
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  let lang = "ar", atlasP = null, stop = null, cur = "capm", icon = null;
  const codeOf = () => CERTS.find((x) => x[0] === cur)[1];
  const b = (a, e) => (lang === "en" ? e : a);

  function rows(cert) {
    const d = (window.PMI_STATS || {})[cert];
    if (!d) return [];
    let dn = null;
    try { dn = new Intl.DisplayNames([lang === "en" ? "en" : "ar"], { type: "region" }); } catch (e) {}
    const names = d.names || {};
    return Object.keys(d.counts).map((c) => {
      const i = ISO[c];
      let name = lang !== "en" && AR_FIX[c];
      if (!name && i && dn) { try { const x = dn.of(i.a2); if (x && x !== i.a2) name = x; } catch (e) {} }
      if (c === "UNK" || c === "ZZZ") name = b("غير محدد", "Unknown");
      return { c, n: d.counts[c], name: name || names[c] || c, num: i && i.num };
    }).filter((r) => r.n > 0).sort((x, y) => y.n - x.n);
  }

  function html(l, ic) {
    icon = ic;
    const code = codeOf();
    lang = l;
    const d = (window.PMI_STATS || {})[cur], list = rows(cur);
    const total = list.reduce((a, r) => a + r.n, 0), ly = list.findIndex((r) => r.c === "LBY");
    const date = d ? new Date(d.date + "T12:00:00").toLocaleDateString(lang === "en" ? "en-GB" : "ar-LY-u-nu-latn", { day: "numeric", month: "long", year: "numeric" }) : "";
    const facts = [[fmt(total), b("إجمالي حاملي شهادة " + code, "Total " + code + " holders")], [fmt(list.length), b("دولة وإقليمًا فيها حاملون للشهادة", "Countries and territories with holders")],
      [list[0] ? fmt(list[0].n) : "—", list[0] ? b("أعلى دولة: ", "Top country: ") + list[0].name : ""], [ly >= 0 ? fmt(list[ly].n) : "0", ly >= 0 ? b("في ليبيا — المرتبة " + (ly + 1) + " عالميًا", "In Libya — ranked " + (ly + 1) + " worldwide") : b("في ليبيا", "In Libya")]];
    return `<section class="phead dark"><div class="wrap"><h1>${b("شهادات PMI حول العالم", "PMI Certifications Around the World")}</h1><p class="lead">${b("أعداد الحاصلين على شهادات معهد إدارة المشاريع (PMI) في كل دولة. اختر الشهادة لتعرف مدى انتشارها وترتيب الدول فيها.", "How many people hold each Project Management Institute (PMI) certification, country by country. Pick a certification to see its reach and the country ranking.")}</p></div></section>
    <section class="pst-sec"><div class="wrap">
      <div class="pst-tabs" role="tablist" aria-label="${b("الشهادة", "Certification")}">${CERTS.map(([id, code]) => { const on = !!(window.PMI_STATS || {})[id]; return `<button type="button" role="tab" data-cert="${id}" class="${id === cur ? "on" : ""}" aria-selected="${id === cur}" ${on ? "" : "disabled"}><bdi>${code}</bdi>${on ? "" : `<small>${b("قريبًا", "Soon")}</small>`}</button>`; }).join("")}</div>
      <div class="pst-facts">${facts.map((f) => `<div><b dir="ltr">${f[0]}</b><small>${esc(f[1])}</small></div>`).join("")}</div>
      <div class="pst-grid">
        <div class="pst-globe" id="pst-globe">
          <canvas id="pst-canvas" role="img" aria-label="${b("كرة أرضية تبيّن عدد حاملي " + code + " في كل دولة؛ الأرقام كاملة في الجدول المجاور.", "Globe showing " + code + " holders per country; all figures are in the table.")}"></canvas>
          <div class="pst-total"><small>${b("حاملو " + code + " حول العالم", code + " holders worldwide")}</small><b dir="ltr">${fmt(total)}</b></div>
          <div class="pst-tip" id="pst-tip" hidden></div>
          <p class="pst-load" id="pst-load">${b("جارٍ تحميل الخريطة…", "Loading the map…")}</p>
          <div class="pst-ctl"><button type="button" data-z="in" aria-label="${b("تكبير", "Zoom in")}">+</button><button type="button" data-z="out" aria-label="${b("تصغير", "Zoom out")}">−</button><button type="button" data-z="spin" aria-label="${b("إيقاف أو تشغيل الدوران", "Pause or resume rotation")}">${ic("play", 16)}</button></div>
          <p class="pst-hint">${b("اسحب لتدوير الكرة، وكبّرها لإظهار أرقام الدول الصغيرة.", "Drag to rotate the globe; zoom in to show smaller countries.")}</p>
        </div>
        <div class="pst-list"><input type="search" id="pst-q" placeholder="${b("ابحث عن دولة…", "Search a country…")}" aria-label="${b("ابحث عن دولة", "Search a country")}">
          <ol id="pst-ol">${list.map((r, i) => `<li data-n="${esc(r.name.toLowerCase())}"><button type="button" data-c="${r.c}"><i>${i + 1}</i><span>${esc(r.name)}</span><b dir="ltr">${fmt(r.n)}</b></button></li>`).join("")}</ol></div>
      </div>
      <p class="pst-note">${b("المصدر: السجل العام للشهادات في معهد إدارة المشاريع (pmi.org)، بتاريخ ", "Source: PMI's public Certification Registry (pmi.org), as of ")}${date}. ${b("تشمل الأعداد الشهادات السارية والمنتهية، ولا تشمل من اختاروا عدم الظهور في السجل، لذا قد يكون العدد الفعلي أكبر. " + code + " علامة تجارية لمعهد إدارة المشاريع، وهذه الصفحة غير صادرة عنه.", "Includes active and retired credentials and excludes holders who opted out of the registry, so actual numbers may be higher. " + code + " is a mark of the Project Management Institute; this page is not published by PMI.")}</p>
    </div></section>`;
  }

  /* ---------- البيانات الجغرافية ---------- */
  const R = Math.PI / 180;
  const vec = (lon, lat) => { const c = Math.cos(lat * R); return [c * Math.sin(lon * R), Math.sin(lat * R), c * Math.cos(lon * R)]; };
  function decode(topo) {
    const s = topo.transform.scale, t = topo.transform.translate;
    const arcs = topo.arcs.map((a) => { let x = 0, y = 0; return a.map((p) => [(x += p[0]) * s[0] + t[0], (y += p[1]) * s[1] + t[1]]); });
    const ring = (ids) => {
      const out = [];
      ids.forEach((i) => { const a = i < 0 ? arcs[~i].slice().reverse() : arcs[i]; a.forEach((p, k) => { if (k || !out.length) out.push(p); }); });
      const thin = out.filter((p, k) => !k || k === out.length - 1 || k % 2 === 0 || out.length < 60);
      return thin.map((p) => vec(p[0], p[1]));
    };
    return topo.objects.countries.geometries.filter((g) => g.arcs && g.id !== "010").map((g) => {
      const polys = g.type === "Polygon" ? [g.arcs] : g.arcs;
      const rings = [];
      polys.forEach((p) => p.forEach((r) => rings.push(ring(r))));
      const big = rings.reduce((a, r) => (r.length > a.length ? r : a), rings[0]);
      const c = big.reduce((a, v) => [a[0] + v[0], a[1] + v[1], a[2] + v[2]], [0, 0, 0]), len = Math.hypot(...c) || 1;
      return { num: g.id || (g.properties && g.properties.name === "Kosovo" ? "000" : ""), rings, c: c.map((x) => x / len) };
    });
  }
  const atlas = () => atlasP || (atlasP = fetch(ATLAS).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(decode).catch((e) => { atlasP = null; throw e; }));

  /* ---------- الكرة ---------- */
  function mount(root) {
    if (stop) stop();
    const box = root.querySelector("#pst-globe"), cv = root.querySelector("#pst-canvas");
    if (!box || !cv) return;
    const ctx = cv.getContext("2d"), tip = root.querySelector("#pst-tip"), load = root.querySelector("#pst-load");
    root.querySelectorAll("[data-cert]:not(:disabled)").forEach((x) => x.onclick = () => { if (x.dataset.cert === cur) return; cur = x.dataset.cert; const y = window.scrollY; root.innerHTML = html(lang, icon); mount(root); window.scrollTo(0, y); });
    const list = rows(cur), byNum = {}, byCode = {};
    list.forEach((r) => { if (r.num) byNum[r.num] = r; byCode[r.c] = r; });
    const max = list.length ? list[0].n : 1;
    const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    let geo = null, W = 0, H = 0, rad = 0, zoom = 1, lon = 20, lat = 22, spin = !reduce, raf = 0, dirty = true, last = 0;
    let drag = null, pinch = null, hover = null, sel = null, target = null, shapes = [];
    const pts = new Map();

    const size = () => {
      const w = box.clientWidth, h = box.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
      if (!w || !h) return;
      W = w; H = h; cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); dirty = true;
    };
    /* دوران النقطة: خط الطول ثم دائرة العرض؛ z>0 يعني الوجه الظاهر */
    let sl = 0, cl = 1, sp = 0, cp = 1;
    const rot = (v) => { const x = v[0] * cl - v[2] * sl, z = v[0] * sl + v[2] * cl; return [x, v[1] * cp - z * sp, v[1] * sp + z * cp]; };
    const colour = (n) => { const t = Math.log(n + 1) / Math.log(max + 1); return `hsl(${48 - t * 20}, ${62 + t * 30}%, ${36 + t * 28}%)`; };

    function path(rings) {
      const p = new Path2D(), cx = W / 2, cy = H / 2;
      let any = false;
      for (const ring of rings) {
        const q = ring.map(rot);
        if (!q.some((v) => v[2] > 0)) continue;
        any = true;
        q.forEach((v, i) => {
          let x = v[0], y = v[1];
          if (v[2] <= 0) { const m = Math.hypot(x, y) || 1; x /= m; y /= m; }
          if (i) p.lineTo(cx + x * rad, cy - y * rad); else p.moveTo(cx + x * rad, cy - y * rad);
        });
        p.closePath();
      }
      return any ? p : null;
    }

    function draw() {
      const cx = W / 2, cy = H / 2;
      rad = Math.min(W, H) * 0.41 * zoom;
      sl = Math.sin(lon * R); cl = Math.cos(lon * R); sp = Math.sin(lat * R); cp = Math.cos(lat * R);
      ctx.clearRect(0, 0, W, H);
      let g = ctx.createRadialGradient(cx, cy, rad * 0.96, cx, cy, rad * 1.18);
      g.addColorStop(0, "rgba(56,200,255,.45)"); g.addColorStop(1, "rgba(56,200,255,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, rad * 1.18, 0, 7); ctx.fill();
      g = ctx.createRadialGradient(cx - rad * 0.35, cy - rad * 0.4, rad * 0.1, cx, cy, rad);
      g.addColorStop(0, "#1d5aa8"); g.addColorStop(0.65, "#0e3366"); g.addColorStop(1, "#071a38");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, rad, 0, 7); ctx.fill();
      /* خطوط الطول والعرض */
      ctx.strokeStyle = "rgba(160,205,255,.13)"; ctx.lineWidth = 1;
      const line = (f) => { ctx.beginPath(); let pen = false; for (let t = 0; t <= 360; t += 4) { const v = rot(f(t)); if (v[2] > 0) { if (pen) ctx.lineTo(cx + v[0] * rad, cy - v[1] * rad); else ctx.moveTo(cx + v[0] * rad, cy - v[1] * rad); pen = true; } else pen = false; } ctx.stroke(); };
      for (let a = -60; a <= 60; a += 30) line((t) => vec(t, a));
      for (let a = 0; a < 180; a += 30) line((t) => (t <= 180 ? vec(a, t - 90) : vec(a + 180, 270 - t)));
      shapes = [];
      if (geo) {
        ctx.lineJoin = "round";
        for (const k of geo) {
          const p = path(k.rings);
          if (!p) continue;
          const r = byNum[k.num];
          ctx.fillStyle = r ? colour(r.n) : "#33507a"; ctx.fill(p, "evenodd");
          const hi = r && (r === hover || r === sel);
          ctx.strokeStyle = hi ? "#fff" : "rgba(5,11,26,.55)"; ctx.lineWidth = hi ? 1.8 : 0.6; ctx.stroke(p);
          shapes.push({ p, r });
        }
      }
      /* ظل الكرة يعطيها العمق */
      g = ctx.createRadialGradient(cx - rad * 0.3, cy - rad * 0.35, rad * 0.35, cx, cy, rad);
      g.addColorStop(0, "rgba(255,255,255,.07)"); g.addColorStop(0.7, "rgba(0,6,20,0)"); g.addColorStop(1, "rgba(0,6,20,.55)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, rad, 0, 7); ctx.fill();
      if (geo) labels(cx, cy);
    }

    /* رقم كل دولة ظاهرة؛ الأكبر أولًا، وما يتزاحم يظهر عند التكبير */
    function labels(cx, cy) {
      const placed = [], seen = {};
      const vis = [];
      for (const k of geo) { const r = byNum[k.num]; if (!r || seen[r.c]) continue; seen[r.c] = 1; const v = rot(k.c); if (v[2] > 0.22) vis.push([r, v]); }
      vis.sort((a, z) => (z[0] === sel) - (a[0] === sel) || z[0].n - a[0].n);
      ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.direction = "ltr";
      ctx.font = `700 ${W < 480 ? 10 : 11}px "IBM Plex Sans Arabic", Inter, sans-serif`;
      for (const [r, v] of vis) {
        const x = cx + v[0] * rad, y = cy - v[1] * rad, t = fmt(r.n), w = ctx.measureText(t).width + 10, h = 16;
        const lift = 6 + 26 * Math.sqrt(r.n / max), ty = y - lift;
        if (x < 0 || x > W || ty < 0 || y > H) continue;
        if (placed.some((q) => Math.abs(q[0] - x) < (q[2] + w) / 2 && Math.abs(q[1] - ty) < h)) continue;
        placed.push([x, ty, w]);
        ctx.strokeStyle = "rgba(240,204,122,.9)"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, ty); ctx.stroke();
        ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x, y, 2, 0, 7); ctx.fill();
        ctx.fillStyle = r === sel ? "#F0CC7A" : "rgba(5,11,26,.86)"; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - w / 2, ty - h / 2, w, h, 5) : ctx.rect(x - w / 2, ty - h / 2, w, h); ctx.fill();
        ctx.fillStyle = r === sel ? "#1a1204" : "#fff"; ctx.fillText(t, x, ty + 0.5);
      }
    }

    function frame(t) {
      if (!cv.isConnected) return stop();
      raf = requestAnimationFrame(frame);
      const dt = Math.min(60, t - last || 16); last = t;
      if (target) {
        const dl = ((target[0] - lon + 540) % 360) - 180, da = target[1] - lat;
        lon += dl * 0.12; lat += da * 0.12; dirty = true;
        if (Math.abs(dl) < 0.2 && Math.abs(da) < 0.2) target = null;
      } else if (spin && !drag && !hover && !document.hidden) { lon += dt * 0.006; dirty = true; }
      if (dirty) { dirty = false; draw(); }
    }

    const pos = (e) => { const q = cv.getBoundingClientRect(); return [e.clientX - q.left, e.clientY - q.top]; };
    function pick(x, y) {
      const dpr = cv.width / W || 1;
      for (let i = shapes.length - 1; i >= 0; i--) if (ctx.isPointInPath(shapes[i].p, x * dpr, y * dpr, "evenodd")) return shapes[i].r || null;
      return null;
    }
    function showTip(r, x, y) {
      if (!r) { tip.hidden = true; return; }
      tip.innerHTML = `<b>${esc(r.name)}</b><span><bdi>${fmt(r.n)}</bdi> ${codeOf()}</span>`;
      tip.hidden = false;
      tip.style.left = Math.max(60, Math.min(W - 60, x)) + "px"; tip.style.top = Math.max(52, y - 12) + "px";
    }
    const setZoom = (z) => { zoom = Math.max(0.8, Math.min(6, z)); dirty = true; };

    cv.onpointerdown = (e) => {
      cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, pos(e)); target = null;
      if (pts.size === 2) { const [a, z] = [...pts.values()]; pinch = [Math.hypot(a[0] - z[0], a[1] - z[1]), zoom]; drag = null; }
      else drag = { p: pos(e), moved: 0 };
    };
    cv.onpointermove = (e) => {
      const p = pos(e);
      if (pts.has(e.pointerId)) pts.set(e.pointerId, p);
      if (pinch && pts.size === 2) { const [a, z] = [...pts.values()]; setZoom(pinch[1] * Math.hypot(a[0] - z[0], a[1] - z[1]) / pinch[0]); return; }
      if (drag) {
        const dx = p[0] - drag.p[0], dy = p[1] - drag.p[1], k = 57.3 / (rad || 1);
        drag.moved += Math.abs(dx) + Math.abs(dy); drag.p = p;
        lon -= dx * k; lat = Math.max(-80, Math.min(80, lat + dy * k)); dirty = true; tip.hidden = true;
        return;
      }
      if (e.pointerType === "mouse") { const r = pick(p[0], p[1]); if (r !== hover) { hover = r; dirty = true; } showTip(r, p[0], p[1]); }
    };
    cv.onpointerup = cv.onpointercancel = (e) => {
      pts.delete(e.pointerId); if (pts.size < 2) pinch = null;
      if (drag && drag.moved < 6) { const p = pos(e), r = pick(p[0], p[1]); sel = r; showTip(r, p[0], p[1]); dirty = true; }
      drag = null;
    };
    cv.onpointerleave = () => { if (!drag) { hover = null; tip.hidden = true; dirty = true; } };
    /* التكبير بالعجلة مع Ctrl فقط كي لا تُحبس الصفحة عند التمرير */
    cv.addEventListener("wheel", (e) => { if (!e.ctrlKey) return; e.preventDefault(); setZoom(zoom * (e.deltaY < 0 ? 1.12 : 0.89)); }, { passive: false });
    root.querySelectorAll("[data-z]").forEach((x) => x.onclick = () => { if (x.dataset.z === "spin") { spin = !spin; hover = null; } else setZoom(zoom * (x.dataset.z === "in" ? 1.35 : 0.74)); });

    const ol = root.querySelector("#pst-ol"), q = root.querySelector("#pst-q");
    q.oninput = () => { const v = q.value.trim().toLowerCase(); ol.querySelectorAll("li").forEach((li) => { li.hidden = !!v && !li.dataset.n.includes(v); }); };
    ol.onclick = (e) => {
      const btn = e.target.closest("button[data-c]"); if (!btn) return;
      const r = byCode[btn.dataset.c], k = geo && geo.find((x) => x.num === r.num);
      ol.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === btn));
      sel = r; spin = false; tip.hidden = true; dirty = true;
      if (k) {
        target = [Math.atan2(k.c[0], k.c[2]) / R, Math.max(-80, Math.min(80, Math.asin(k.c[1]) / R))];
        setZoom(Math.max(zoom, 2));
        if (box.getBoundingClientRect().bottom < 120 || box.getBoundingClientRect().top < 0) box.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
      }
    };

    const ro = window.ResizeObserver ? new ResizeObserver(size) : null;
    if (ro) ro.observe(box); else window.addEventListener("resize", size);
    size();
    stop = () => { cancelAnimationFrame(raf); if (ro) ro.disconnect(); else window.removeEventListener("resize", size); stop = null; };
    raf = requestAnimationFrame(frame);
    atlas().then((k) => { geo = k; load.hidden = true; dirty = true; }).catch(() => { load.textContent = b("تعذّر تحميل الخريطة. الأعداد كاملة في الجدول.", "The map could not be loaded. All figures are in the table."); });
  }

  window.STATS = { html, mount, ISO };
})();
