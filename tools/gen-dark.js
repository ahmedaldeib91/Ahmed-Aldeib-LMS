/* يولّد css/dark.css (السمة الداكنة) من css/styles.css تلقائيًا:
   كل قاعدة فيها خلفية فاتحة أو نص/حد داكن تُقابَل بنسخة داكنة تحت html[data-theme="dark"].
   التشغيل بعد أي تعديل على styles.css:  node tools/gen-dark.js */
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..");
const src = fs.readFileSync(path.join(ROOT, "css/styles.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const SKIP_SEL = [/^\.cert/, /^\.c2-/, /\.cert2/, /^\.ex-stamp/, /^#adm-print/, /^\.dl-pdf/, /^\.dlp-/, /^\.cert-wrap/, /^\.dg-pdf/, /^\.cert-print/];

/* ---------- ألوان ---------- */
function parseColor(t) {
  t = t.trim().toLowerCase(); let m;
  if (t === "white") return { r: 255, g: 255, b: 255, a: 1 };
  if ((m = t.match(/^#([0-9a-f]{3,8})$/))) { let h = m[1]; if (h.length === 3 || h.length === 4) h = h.split("").map((c) => c + c).join(""); if (h.length === 6 || h.length === 8) return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1 }; }
  if ((m = t.match(/^rgba?\(([^)]+)\)$/))) { const p = m[1].split(/[,\s\/]+/).filter(Boolean).map(parseFloat); if (p.length >= 3) return { r: p[0], g: p[1], b: p[2], a: p[3] == null ? 1 : p[3] }; }
  return null;
}
function rgb2hsl({ r, g, b }) { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let h = 0, s = 0; const l = (mx + mn) / 2; if (mx !== mn) { const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; } return { h, s, l }; }
const hsl = (h, s, l, a) => `hsl(${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 1000) / 10}%${a != null && a < 1 ? " / " + a : ""})`;
/* خلفية فاتحة -> داكنة */
function darkBg(c) { const { h, s, l } = rgb2hsl(c); if (l < 0.88 || c.a < 0.6) return null; if (s < 0.2) { const L = l >= 0.995 ? 0.145 : l >= 0.97 ? 0.115 : 0.18; return hsl(222, 0.38, L, c.a); } return hsl(h, Math.min(0.5, s * 0.55), 0.17, c.a); }
/* نص داكن -> فاتح */
function lightText(c) { const { h, s, l } = rgb2hsl(c); if (l >= 0.42) return null; if (s > 0.35) return hsl(h, Math.min(0.85, s), 0.66, c.a); return hsl(222, Math.min(0.3, s), Math.max(0.78, 0.93 - l * 0.45), c.a); }
/* حد فاتح -> داكن */
function darkBorder(c) { const { l } = rgb2hsl(c); if (l < 0.76 || c.a < 0.6) return null; return hsl(222, 0.28, 0.24, c.a); }

const COLOR_RE = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|\bwhite\b/g;
function mapColors(value, fn) { let changed = false; const out = value.replace(COLOR_RE, (tok) => { const c = parseColor(tok); if (!c || c.a === 0) return tok; const n = fn(c); if (n) { changed = true; return n; } return tok; }); return changed ? out : null; }
function transformDecl(prop, value) {
  const p = prop.toLowerCase().trim(), imp = /!important/i.test(value), v = value.replace(/!important/i, "").trim();
  let out = null;
  if (/^background(-color)?$/.test(p)) { if (/url\(/.test(v) && !/gradient/.test(v) && !/^#|^rgb|^white/i.test(v.trim())) out = mapColors(v, darkBg); else out = mapColors(v, darkBg); }
  else if (p === "background-image") out = /gradient/.test(v) ? mapColors(v, darkBg) : null;
  else if (p === "color") { if (/^var\(--ink\)$/.test(v)) out = "#eef3ff"; else if (/^var\(--ink-2\)$/.test(v)) out = "#e1e9fa"; else out = mapColors(v, lightText); }
  else if (/^border(-top|-bottom|-left|-right|-inline-start|-inline-end|-block-start|-block-end)?(-color)?$/.test(p) || /^outline(-color)?$/.test(p)) out = mapColors(v, darkBorder);
  if (!out) return null;
  return p + ":" + out + (imp ? " !important" : "");
}

/* ---------- تحليل CSS ---------- */
function scan(s, i, stopChars) { let depthP = 0, q = null; for (; i < s.length; i++) { const c = s[i]; if (q) { if (c === "\\") i++; else if (c === q) q = null; continue; } if (c === '"' || c === "'") { q = c; continue; } if (c === "(") depthP++; else if (c === ")") depthP--; else if (depthP === 0 && stopChars.includes(c)) return i; } return -1; }
function parse(s) {
  const items = []; let i = 0;
  while (i < s.length) {
    const brace = scan(s, i, "{;"); if (brace < 0) break;
    if (s[brace] === ";") { i = brace + 1; continue; }
    const prelude = s.slice(i, brace).trim(); let depth = 1, j = brace + 1, q = null;
    for (; j < s.length && depth; j++) { const c = s[j]; if (q) { if (c === "\\") j++; else if (c === q) q = null; continue; } if (c === '"' || c === "'") q = c; else if (c === "{") depth++; else if (c === "}") depth--; }
    const body = s.slice(brace + 1, j - 1); i = j;
    if (/^@(media|supports)/i.test(prelude)) { if (/print/i.test(prelude) || /prefers-reduced-motion/i.test(prelude)) continue; items.push({ at: prelude, children: parse(body) }); }
    else if (/^@/.test(prelude)) continue;
    else items.push({ sel: prelude, body });
  }
  return items;
}
function declsOf(body) { const out = []; let i = 0; while (i < body.length) { const e = scan(body, i, ";"), end = e < 0 ? body.length : e, d = body.slice(i, end).trim(); i = end + 1; const k = d.indexOf(":"); if (k > 0) out.push([d.slice(0, k), d.slice(k + 1)]); } return out; }
function splitSel(sel) { const out = []; let depth = 0, cur = ""; for (const c of sel) { if (c === "(" || c === "[") depth++; if (c === ")" || c === "]") depth--; if (c === "," && !depth) { out.push(cur.trim()); cur = ""; } else cur += c; } if (cur.trim()) out.push(cur.trim()); return out; }
const PFX = 'html[data-theme="dark"]';
function prefix(sel) { if (/^(:root|\*|html\b)/.test(sel)) { if (/^html\b/.test(sel)) return PFX + sel.slice(4); return null; } if (/^body\b/.test(sel)) return PFX + " " + sel; return PFX + " " + sel; }
function emit(items) {
  let out = "";
  for (const it of items) {
    if (it.at) { const inner = emit(it.children); if (inner) out += it.at + "{" + inner + "}\n"; continue; }
    const sels = splitSel(it.sel).filter((s) => !SKIP_SEL.some((re) => re.test(s)) && !/@/.test(s)); if (!sels.length) continue;
    const raw = declsOf(it.body), bgDecl = raw.filter(([p, v]) => /^background(-color|-image)?$/i.test(p.trim()) && !/^s*(none|transparent|inherit|initial|unset)s*(!important)?s*$/i.test(v)), bgDark = bgDecl.some(([p, v]) => transformDecl(p, v)), bgKept = bgDecl.length > 0 && !bgDark;
    /* خلفية ملوّنة/داكنة تبقى كما هي: لا نغيّر نص/حدود هذه القاعدة */
    const ds = raw.filter(([p]) => !(bgKept && !/^background/i.test(p.trim()))).map(([p, v]) => transformDecl(p, v)).filter(Boolean); if (!ds.length) continue;
    const ps = sels.map(prefix).filter(Boolean); if (!ps.length) continue;
    out += ps.join(",") + "{" + ds.join(";") + "}\n";
  }
  return out;
}

const VARS = `html[data-theme="dark"]{color-scheme:dark;--bg:#0a1226;--white:#111b33;--card:#111b33;--text:#d9e2f2;--muted:#9aa9c2;--line:#25324f;--ink2:#c9d4e8;--shadow:0 1px 2px rgba(0,0,0,.4),0 10px 30px rgba(0,0,0,.45)}
html[data-theme="dark"] body{background:var(--bg);color:var(--text)}
html[data-theme="dark"] :is(h1,h2,h3,h4):not(.cert2 *){color:#eef3ff}
html[data-theme="dark"] :is(input,select,textarea){color-scheme:dark}
html[data-theme="dark"] ::placeholder{color:#7d8ba6}
html[data-theme="dark"] .cert2,html[data-theme="dark"] .cert2 *{color-scheme:light}
html[data-theme="dark"] ::-webkit-scrollbar{background:#0a1226}html[data-theme="dark"] ::-webkit-scrollbar-thumb{background:#2a3a5c;border-radius:8px}
`;
const EXTRA = `/* تعديلات يدوية ثابتة */
html[data-theme="dark"] :is(.btn-gold,.btn.amber,.btn-gold:hover,.btn.amber:hover){color:#050B1A!important}
html[data-theme="dark"] .theme-btn{color:#fff}
html[data-theme="dark"] .cert2 h1.c2-title{color:#0f2447}
html[data-theme="dark"] .aim-chart .gr{stroke:#24304a}html[data-theme="dark"] .aim-chart .ax{stroke:#3a4866}html[data-theme="dark"] .aim-chart .tk{fill:#9fb0c9}
html[data-theme="dark"] .aim-chip.on{color:#fff}html[data-theme="dark"] .aim-tip{background:#e6ecf8;color:#0b1b3a}
`;
const css = "/* ملف مُولَّد تلقائيًا من css/styles.css بواسطة tools/gen-dark.js. لا تعدّله يدويًا؛ ضع التعديلات الخاصة في أسفل الملف extra-dark.css */\n" + VARS + emit(parse(src)) + EXTRA;
fs.writeFileSync(path.join(ROOT, "css/dark.css"), css);
console.log("dark.css bytes:", css.length, "rules:", (css.match(/\}\n/g) || []).length);
