/* رسوم توضيحية واقعية لخطوات التثبيت (SVG مضمّنة، بلا صور خارجية): أندرويد، آيفون، آيباد، Chrome/Edge على الحاسوب، Safari على ماك.
   كل رسم يحاكي واجهة الجهاز الفعلية ويحيط العنصر المطلوب نقره بحلقة نابضة. الواجهات بالإنجليزية كما تظهر في أغلب الأجهزة. */
(function () {
  "use strict";
  const ICON = "assets/pwa/icon-192.png";
  const F = 'font-family="Inter,Segoe UI,Roboto,sans-serif"';
  const ring = (x, y, r) => '<circle class="ia-ring" cx="' + x + '" cy="' + y + '" r="' + r + '" fill="rgba(31,123,255,.13)" stroke="#1f7bff" stroke-width="2.4" style="transform-origin:' + x + "px " + y + 'px"/>';
  const tx = (x, y, s, sz, fill, anchor, w) => '<text x="' + x + '" y="' + y + '" font-size="' + (sz || 10) + '" fill="' + (fill || "#1d2a3d") + '" text-anchor="' + (anchor || "start") + '" font-weight="' + (w || 500) + '" ' + F + ">" + s + "</text>";
  const icon = (x, y, s, r) => '<image href="' + ICON + '" x="' + x + '" y="' + y + '" width="' + s + '" height="' + s + '" preserveAspectRatio="xMidYMid slice" clip-path="inset(0 round ' + (r || s * 0.22) + 'px)"/>';
  const wrap = (vb, body, cls) => '<svg class="ia ' + (cls || "") + '" viewBox="' + vb + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-hidden="true" dir="ltr">' + body + "</svg>";
  const hero = (x, y, w, h) => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="#0b1b3a"/><rect x="' + (x + 12) + '" y="' + (y + 14) + '" width="' + w * 0.5 + '" height="7" rx="3.5" fill="#F0CC7A"/><rect x="' + (x + 12) + '" y="' + (y + 28) + '" width="' + w * 0.7 + '" height="5" rx="2.5" fill="rgba(255,255,255,.55)"/><rect x="' + (x + 12) + '" y="' + (y + 38) + '" width="' + w * 0.55 + '" height="5" rx="2.5" fill="rgba(255,255,255,.35)"/>';
  const lines = (x, y, w, n) => Array.from({ length: n }, (_, i) => '<rect x="' + x + '" y="' + (y + i * 12) + '" width="' + (w - (i % 2) * 28) + '" height="5" rx="2.5" fill="#dfe5ef"/>').join("");
  const dim = (x, y, w, h, rx) => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + (rx || 0) + '" fill="rgba(5,11,26,.5)"/>';

  /* ---------- هاتف ---------- */
  const phone = (inner) => '<rect x="2" y="2" width="196" height="276" rx="28" fill="#0f172a"/><rect x="8" y="8" width="184" height="264" rx="22" fill="#fff"/><rect x="80" y="12" width="40" height="9" rx="4.5" fill="#0f172a"/>' + inner;
  const status = '<text x="22" y="24" font-size="9" font-weight="700" fill="#0f172a" ' + F + ">9:41</text>";
  const homeBar = '<rect x="72" y="265" width="56" height="4" rx="2" fill="#0f172a"/>';

  function androidBar(dots) {
    return status + '<rect x="8" y="28" width="184" height="32" fill="#f1f4f9"/><rect x="16" y="33" width="136" height="22" rx="11" fill="#fff" stroke="#d5dce8"/>' + tx(28, 48, "ahmedaldeib.ly", 9, "#5b6778") + '<circle cx="171" cy="38" r="2.1" fill="#3a4a5e"/><circle cx="171" cy="44" r="2.1" fill="#3a4a5e"/><circle cx="171" cy="50" r="2.1" fill="#3a4a5e"/>' + (dots ? ring(171, 44, 14) : "");
  }
  function menuRows(x, y, w, rows, hi, rh) {
    return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + (rows.length * rh + 10) + '" rx="10" fill="#fff" stroke="#d5dce8" style="filter:drop-shadow(0 6px 10px rgba(5,11,26,.25))"/>' + rows.map((r, i) => (i === hi ? '<rect x="' + (x + 4) + '" y="' + (y + 5 + i * rh) + '" width="' + (w - 8) + '" height="' + rh + '" rx="6" fill="rgba(31,123,255,.16)" stroke="#1f7bff" stroke-width="1.6"/>' : "") + tx(x + 12, y + 5 + i * rh + rh * 0.66, r, 9.5, i === hi ? "#1459b8" : "#1d2a3d", "start", i === hi ? 700 : 500)).join("");
  }
  function homeScreen(id, withDock) {
    const slots = [];
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) slots.push([20 + c * 41, 40 + r * 47]);
    const target = slots[6];
    return '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1f7bff"/><stop offset="1" stop-color="#0b1b3a"/></linearGradient></defs><rect x="8" y="8" width="184" height="264" rx="22" fill="url(#' + id + ')"/>' + status.replace("#0f172a", "#fff") + slots.map((s, i) => (i === 6 ? "" : '<rect x="' + s[0] + '" y="' + s[1] + '" width="32" height="32" rx="8" fill="rgba(255,255,255,.28)"/>')).join("") + icon(target[0], target[1], 32, 8) + tx(target[0] + 16, target[1] + 45, "Ahmed Aldeib", 6.5, "#fff", "middle") + ring(target[0] + 16, target[1] + 16, 26) + (withDock ? '<rect x="22" y="226" width="156" height="32" rx="14" fill="rgba(255,255,255,.3)"/>' : "") + homeBar.replace("#0f172a", "#fff");
  }

  const androidArt = [
    () => wrap("0 0 200 280", phone(androidBar(true) + hero(8, 60, 184, 70) + lines(20, 144, 150, 6))),
    () => wrap("0 0 200 280", phone(androidBar(false) + hero(8, 60, 184, 70) + menuRows(78, 34, 108, ["New tab", "New incognito tab", "History", "Downloads", "Install app", "Share…", "Settings"], 4, 24))),
    () => wrap("0 0 200 280", phone(androidBar(false) + hero(8, 60, 184, 70) + dim(8, 28, 184, 244, 0) + '<rect x="8" y="150" width="184" height="122" rx="20" fill="#fff"/>' + icon(24, 166, 34, 8) + tx(68, 180, "Install app", 11, "#0f172a", "start", 700) + tx(68, 194, "Ahmed Aldeib", 8.5, "#5b6778") + tx(68, 205, "ahmedaldeib.ly", 8, "#8a97aa") + tx(100, 244, "Cancel", 10, "#1459b8", "middle", 600) + '<rect x="138" y="228" width="46" height="24" rx="12" fill="#1f7bff"/>' + tx(161, 244, "Install", 10, "#fff", "middle", 700) + ring(161, 240, 24) + homeBar)),
    () => wrap("0 0 200 280", phone("") + homeScreen("agA", true))
  ];

  /* ---------- آيفون ---------- */
  const iosShare = (x, y, c) => '<g transform="translate(' + (x - 7) + " " + (y - 9) + ')" fill="none" stroke="' + (c || "#1f7bff") + '" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M7 11V1M3.5 4.5L7 1l3.5 3.5"/><path d="M2.5 7.5v7a1.5 1.5 0 001.5 1.5h6a1.5 1.5 0 001.5-1.5v-7" transform="translate(0 0)"/></g>';
  function safariBottom(hi) {
    return '<rect x="8" y="224" width="184" height="48" fill="#f6f7fa"/><rect x="22" y="228" width="156" height="20" rx="10" fill="#e7eaf0"/>' + tx(100, 241.5, "ahmedaldeib.ly", 9, "#3a4a5e", "middle") + '<path d="M28 259l-5-5 5-5" fill="none" stroke="#9aa6b8" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M62 249l5 5-5 5" fill="none" stroke="#9aa6b8" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>' + iosShare(100, 255) + '<rect x="128" y="248" width="14" height="12" rx="2" fill="none" stroke="#1f7bff" stroke-width="1.6"/><rect x="164" y="248" width="12" height="12" rx="2.5" fill="none" stroke="#1f7bff" stroke-width="1.6"/>' + (hi ? ring(100, 253, 16) : "");
  }
  const sheetRows = (x, y, w, rows, hi, rh) => rows.map((r, i) => '<rect x="' + x + '" y="' + (y + i * rh) + '" width="' + w + '" height="' + (rh - 2) + '" rx="9" fill="' + (i === hi ? "rgba(31,123,255,.16)" : "#fff") + '"' + (i === hi ? ' stroke="#1f7bff" stroke-width="1.8"' : "") + "/>" + tx(x + 12, y + i * rh + (rh - 2) * 0.62, r, 9.5, i === hi ? "#1459b8" : "#0f172a", "start", i === hi ? 700 : 500) + (i === hi ? '<g transform="translate(' + (x + w - 26) + " " + (y + i * rh + 6) + ')" fill="none" stroke="#1459b8" stroke-width="1.6" stroke-linecap="round"><rect x="0" y="0" width="14" height="14" rx="3.5"/><path d="M7 4v6M4 7h6"/></g>' : "")).join("");
  const iphoneArt = [
    () => wrap("0 0 200 280", phone(status + hero(8, 30, 184, 76) + lines(20, 122, 150, 7) + safariBottom(true) + homeBar)),
    () => wrap("0 0 200 280", phone(status + hero(8, 30, 184, 76) + dim(8, 28, 184, 244, 0) + '<rect x="8" y="62" width="184" height="210" rx="20" fill="#eef0f5"/>' + icon(20, 74, 28, 7) + tx(56, 88, "Ahmed Aldeib", 10, "#0f172a", "start", 700) + tx(56, 100, "ahmedaldeib.ly", 8, "#6b778a") + '<rect x="18" y="116" width="164" height="124" rx="12" fill="#fff"/>' + sheetRows(22, 119, 156, ["Copy", "Add to Bookmarks", "Add to Home Screen", "Find on Page"], 2, 30) + homeBar)),
    () => wrap("0 0 200 280", phone(status + dim(8, 28, 184, 244, 0) + '<rect x="8" y="44" width="184" height="228" rx="20" fill="#eef0f5"/>' + tx(20, 66, "Cancel", 9.5, "#1f7bff") + tx(104, 66, "Add to Home Screen", 8.2, "#0f172a", "middle", 700) + tx(178, 66, "Add", 10, "#1f7bff", "end", 700) + ring(168, 62, 18) + '<rect x="18" y="82" width="164" height="70" rx="12" fill="#fff"/>' + icon(28, 94, 44, 10) + tx(82, 106, "Ahmed Aldeib", 10.5, "#0f172a", "start", 600) + '<line x1="80" y1="114" x2="176" y2="114" stroke="#e1e7f0"/>' + tx(82, 128, "https://ahmedaldeib.ly/", 8, "#8a97aa") + tx(24, 172, "An icon will be added to your Home Screen.", 7.5, "#6b778a") + homeBar)),
    () => wrap("0 0 200 280", phone("") + homeScreen("agI", true))
  ];

  /* ---------- آيباد ---------- */
  const pad = (inner) => '<rect x="2" y="2" width="296" height="216" rx="20" fill="#0f172a"/><rect x="9" y="9" width="282" height="202" rx="13" fill="#fff"/>' + inner;
  const padBar = (hi) => '<rect x="9" y="9" width="282" height="34" rx="13" fill="#f6f7fa"/>' + tx(22, 30, "9:41", 8, "#0f172a", "start", 700) + '<rect x="84" y="17" width="130" height="20" rx="10" fill="#e7eaf0"/>' + tx(149, 30.5, "ahmedaldeib.ly", 8.5, "#3a4a5e", "middle") + iosShare(250, 28) + '<rect x="266" y="21" width="12" height="12" rx="2.5" fill="none" stroke="#1f7bff" stroke-width="1.6"/>' + (hi ? ring(250, 27, 15) : "");
  const iphoneToPad = {
    1: () => wrap("0 0 300 220", pad(padBar(true) + hero(9, 43, 282, 70) + lines(24, 128, 220, 6))),
    2: () => wrap("0 0 300 220", pad(padBar(false) + hero(9, 43, 282, 70) + '<rect x="134" y="46" width="150" height="150" rx="14" fill="#eef0f5" style="filter:drop-shadow(0 8px 12px rgba(5,11,26,.3))"/><path d="M250 46l-6-7h12z" fill="#eef0f5"/>' + icon(144, 56, 24, 6) + tx(174, 69, "Ahmed Aldeib", 9, "#0f172a", "start", 700) + tx(174, 80, "ahmedaldeib.ly", 7, "#6b778a") + '<rect x="142" y="92" width="134" height="96" rx="10" fill="#fff"/>' + sheetRows(144, 94, 130, ["Copy", "Add to Bookmarks", "Add to Home Screen", "Find on Page"], 2, 23))),
    3: () => wrap("0 0 300 220", pad(padBar(false) + dim(9, 43, 282, 168, 0) + '<rect x="62" y="54" width="176" height="130" rx="14" fill="#eef0f5"/>' + tx(74, 74, "Cancel", 8.5, "#1f7bff") + tx(150, 74, "Add to Home Screen", 8.5, "#0f172a", "middle", 700) + tx(228, 74, "Add", 9, "#1f7bff", "end", 700) + ring(220, 71, 15) + '<rect x="74" y="88" width="152" height="60" rx="10" fill="#fff"/>' + icon(84, 96, 38, 8) + tx(130, 112, "Ahmed Aldeib", 9.5, "#0f172a", "start", 600) + tx(130, 128, "ahmedaldeib.ly", 7.5, "#8a97aa"))),
    4: () => wrap("0 0 300 220", '<defs><linearGradient id="agP" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1f7bff"/><stop offset="1" stop-color="#0b1b3a"/></linearGradient></defs><rect x="2" y="2" width="296" height="216" rx="20" fill="#0f172a"/><rect x="9" y="9" width="282" height="202" rx="13" fill="url(#agP)"/>' + [0, 1, 2, 3, 4, 5].map((i) => (i === 4 ? "" : '<rect x="' + (46 + (i % 6) * 38) + '" y="40" width="30" height="30" rx="8" fill="rgba(255,255,255,.28)"/>')).join("") + icon(46 + 4 * 38, 40, 30, 8) + tx(46 + 4 * 38 + 15, 88, "Ahmed Aldeib", 6, "#fff", "middle") + ring(46 + 4 * 38 + 15, 55, 24) + '<rect x="60" y="176" width="180" height="26" rx="12" fill="rgba(255,255,255,.3)"/>')
  };
  const ipadArt = [iphoneToPad[1], iphoneToPad[2], iphoneToPad[3], iphoneToPad[4]];

  /* ---------- حاسوب: Chrome / Edge ---------- */
  const win = (inner, title) => '<rect x="1" y="1" width="418" height="238" rx="12" fill="#fff" stroke="#c9d2e0"/><rect x="1" y="1" width="418" height="28" rx="12" fill="#dfe5ef"/><rect x="1" y="16" width="418" height="13" fill="#dfe5ef"/><circle cx="16" cy="15" r="4" fill="#ff6b5e"/><circle cx="30" cy="15" r="4" fill="#ffc531"/><circle cx="44" cy="15" r="4" fill="#2ccb4f"/><rect x="62" y="5" width="120" height="24" rx="8" fill="#f1f4f9"/>' + tx(76, 21, "Ahmed Aldeib", 8.5, "#3a4a5e") + '<rect x="1" y="29" width="418" height="30" fill="#f1f4f9"/><rect x="40" y="34" width="300" height="21" rx="10.5" fill="#fff" stroke="#d5dce8"/>' + tx(58, 48, "ahmedaldeib.ly", 9, "#5b6778") + inner;
  const dBar = (iconHi, dotsHi) => '<g transform="translate(318 38)" fill="none" stroke="#1f7bff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="0" y="2" width="14" height="10" rx="2"/><path d="M7 4.5v4M5 7l2 2 2-2M4 15h6" transform="translate(0 -3)"/></g>' + '<circle cx="402" cy="38" r="2" fill="#3a4a5e"/><circle cx="402" cy="44" r="2" fill="#3a4a5e"/><circle cx="402" cy="50" r="2" fill="#3a4a5e"/>' + (iconHi ? ring(325, 44, 14) : "") + (dotsHi ? ring(402, 44, 13) : "");
  const dPage = hero(1, 59, 418, 80) + lines(24, 154, 300, 5);
  const chromeArt = [
    () => wrap("0 0 420 240", win(dBar(true, false) + dPage)),
    () => wrap("0 0 420 240", win(dBar(false, true) + dPage + menuRows(266, 56, 140, ["New tab", "History", "Downloads", "Save and share  ›", "Find and edit  ›", "Settings"], 3, 22) + menuRows(118, 112, 144, ["Save page as…", "Create shortcut…", "Install page as app…", "Cast…"], 2, 22))),
    () => wrap("0 0 420 240", win(dBar(false, false) + dPage + dim(1, 29, 418, 210, 0) + '<rect x="100" y="60" width="220" height="130" rx="14" fill="#fff" style="filter:drop-shadow(0 8px 14px rgba(5,11,26,.35))"/>' + icon(116, 78, 40, 9) + tx(168, 94, "Install app?", 12, "#0f172a", "start", 700) + tx(168, 109, "Ahmed Aldeib", 9, "#5b6778") + tx(168, 121, "ahmedaldeib.ly", 8, "#8a97aa") + tx(222, 168, "Cancel", 10, "#1459b8", "middle", 600) + '<rect x="248" y="152" width="58" height="26" rx="13" fill="#1f7bff"/>' + tx(277, 169, "Install", 10.5, "#fff", "middle", 700) + ring(277, 165, 27))),
    () => wrap("0 0 420 240", '<defs><linearGradient id="agD" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1f7bff"/><stop offset="1" stop-color="#0b1b3a"/></linearGradient></defs><rect x="1" y="1" width="418" height="238" rx="12" fill="url(#agD)"/>' + icon(24, 24, 44, 10) + tx(46, 90, "Ahmed Aldeib", 8, "#fff", "middle") + ring(46, 46, 32) + '<rect x="1" y="208" width="418" height="31" rx="12" fill="rgba(5,11,26,.75)"/><rect x="1" y="208" width="418" height="12" fill="rgba(5,11,26,.75)"/>' + icon(180, 212, 22, 5) + '<rect x="212" y="214" width="16" height="16" rx="4" fill="rgba(255,255,255,.4)"/><rect x="146" y="214" width="16" height="16" rx="4" fill="rgba(255,255,255,.4)"/>')
  ];

  /* ---------- ماك: Safari ---------- */
  const mbar = (hi) => '<rect x="1" y="1" width="418" height="238" rx="12" fill="#eaf0fb"/><rect x="1" y="1" width="418" height="20" rx="12" fill="rgba(255,255,255,.85)"/><rect x="1" y="10" width="418" height="11" fill="rgba(255,255,255,.85)"/>' + tx(14, 15, "", 9) + tx(34, 15, "Safari", 9, "#0f172a", "start", 700) + (hi ? '<rect x="70" y="3" width="26" height="16" rx="4" fill="rgba(31,123,255,.2)"/>' : "") + tx(76, 15, "File", 9, hi ? "#1459b8" : "#0f172a", "start", hi ? 700 : 500) + tx(106, 15, "Edit", 9) + tx(134, 15, "View", 9) + tx(166, 15, "History", 9) + (hi ? ring(83, 11, 13) : "");
  const safariArt = [
    () => wrap("0 0 420 240", mbar(true) + '<rect x="40" y="40" width="340" height="170" rx="10" fill="#fff" stroke="#c9d2e0"/>' + hero(41, 70, 338, 70) + lines(60, 156, 260, 4)),
    () => wrap("0 0 420 240", mbar(false) + '<rect x="40" y="40" width="340" height="170" rx="10" fill="#fff" stroke="#c9d2e0"/>' + hero(41, 70, 338, 70) + menuRows(64, 24, 170, ["New Window", "New Tab", "Open File…", "Add to Dock…", "Close Window"], 3, 22)),
    () => wrap("0 0 420 240", mbar(false) + dim(1, 21, 418, 218, 0) + '<rect x="100" y="56" width="220" height="130" rx="14" fill="#fff" style="filter:drop-shadow(0 8px 14px rgba(5,11,26,.35))"/>' + icon(116, 74, 40, 9) + tx(168, 90, "Add to Dock", 12, "#0f172a", "start", 700) + tx(168, 105, "Ahmed Aldeib", 9, "#5b6778") + tx(168, 117, "ahmedaldeib.ly", 8, "#8a97aa") + tx(222, 164, "Cancel", 10, "#1459b8", "middle", 600) + '<rect x="248" y="148" width="58" height="26" rx="13" fill="#1f7bff"/>' + tx(277, 165, "Add", 10.5, "#fff", "middle", 700) + ring(277, 161, 27)),
    () => wrap("0 0 420 240", '<defs><linearGradient id="agM" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1f7bff"/><stop offset="1" stop-color="#0b1b3a"/></linearGradient></defs><rect x="1" y="1" width="418" height="238" rx="12" fill="url(#agM)"/><rect x="100" y="190" width="220" height="40" rx="14" fill="rgba(255,255,255,.35)"/>' + [0, 1, 2, 3, 4].map((i) => (i === 2 ? "" : '<rect x="' + (112 + i * 40) + '" y="196" width="28" height="28" rx="7" fill="rgba(255,255,255,.55)"/>')).join("") + icon(112 + 2 * 40, 196, 28, 7) + ring(112 + 2 * 40 + 14, 210, 24))
  ];

  const SETS = { android: androidArt, iphone: iphoneArt, ipad: ipadArt, chrome: chromeArt, safari: safariArt };
  window.INSTALL_ART = { get: (variant, i) => { const s = SETS[variant]; return s && s[i] ? s[i]() : ""; } };
})();
