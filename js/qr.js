/* مولّد رمز QR مستقل (بلا مكتبات خارجية ولا طلبات شبكة): وضع البايت، تصحيح الأخطاء M، الإصدارات 1–6 (حتى 106 بايت).
   الاستخدام: window.QR.svg("https://…", { size: 220 }) ← نص SVG جاهز للإدراج. */
(function () {
  "use strict";
  const DATA_CW = { 1: 16, 2: 28, 3: 44, 4: 64, 5: 86, 6: 108 };
  const BLOCKS = { 1: 1, 2: 1, 3: 1, 4: 2, 5: 2, 6: 4 };
  const EC_LEN = { 1: 10, 2: 16, 3: 26, 4: 18, 5: 24, 6: 16 };
  const ALIGN = { 2: 18, 3: 22, 4: 26, 5: 30, 6: 34 };

  /* حقل غالوا GF(256) بالمتعدد 0x11D */
  const EXP = new Array(512), LOG = new Array(256);
  (function () { let x = 1; for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11d; } for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]; })();
  const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

  function rsGen(n) {
    let g = [1];
    for (let i = 0; i < n; i++) { const next = new Array(g.length + 1).fill(0); for (let j = 0; j < g.length; j++) { next[j] ^= g[j]; next[j + 1] ^= mul(g[j], EXP[i]); } g = next; }
    return g;
  }
  function rsRemainder(data, n) {
    const g = rsGen(n), res = new Array(n).fill(0);
    for (const b of data) { const f = b ^ res.shift(); res.push(0); if (f) for (let i = 0; i < n; i++) res[i] ^= mul(g[i + 1], f); }
    return res;
  }

  function utf8(str) { return Array.from(new TextEncoder().encode(str)); }

  function encode(bytes) {
    let ver = 0;
    for (let v = 1; v <= 6; v++) if (bytes.length <= Math.floor((DATA_CW[v] * 8 - 12) / 8)) { ver = v; break; }
    if (!ver) throw new Error("QR: النص طويل");
    const bits = []; const put = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    put(4, 4); put(bytes.length, 8); bytes.forEach((b) => put(b, 8));
    const cap = DATA_CW[ver] * 8;
    for (let i = 0; i < 4 && bits.length < cap; i++) bits.push(0);
    while (bits.length % 8) bits.push(0);
    const cw = []; for (let i = 0; i < bits.length; i += 8) { let v = 0; for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j]; cw.push(v); }
    for (let pad = 0xec; cw.length < DATA_CW[ver]; pad ^= 0xec ^ 0x11) cw.push(pad);
    const nb = BLOCKS[ver], per = DATA_CW[ver] / nb, blocks = [], ecs = [];
    for (let i = 0; i < nb; i++) { const d = cw.slice(i * per, (i + 1) * per); blocks.push(d); ecs.push(rsRemainder(d, EC_LEN[ver])); }
    const out = [];
    for (let i = 0; i < per; i++) blocks.forEach((b) => out.push(b[i]));
    for (let i = 0; i < EC_LEN[ver]; i++) ecs.forEach((e) => out.push(e[i]));
    return { ver, codewords: out };
  }

  function build(ver, codewords, mask) {
    const size = 17 + 4 * ver;
    const m = Array.from({ length: size }, () => new Array(size).fill(false)), fn = Array.from({ length: size }, () => new Array(size).fill(false));
    const set = (x, y, dark) => { m[y][x] = dark; fn[y][x] = true; };
    for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    [[3, 3], [size - 4, 3], [3, size - 4]].forEach(([cx, cy]) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const x = cx + dx, y = cy + dy; if (x < 0 || y < 0 || x >= size || y >= size) continue; const d = Math.max(Math.abs(dx), Math.abs(dy)); set(x, y, d !== 2 && d !== 4); } });
    if (ALIGN[ver]) { const c = ALIGN[ver]; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(c + dx, c + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }
    /* حجز مناطق معلومات الصيغة ثم رسمها */
    const data = (0 << 3) | mask; let rem = data; for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const fmt = ((data << 10) | rem) ^ 0x5412, bit = (i) => ((fmt >>> i) & 1) !== 0;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
    set(8, size - 8, true);
    /* وضع البيانات بالتعرّج */
    let k = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) {
        const x = right - j, upward = ((right + 1) & 2) === 0, y = upward ? size - 1 - vert : vert;
        if (!fn[y][x] && k < codewords.length * 8) { m[y][x] = ((codewords[k >>> 3] >>> (7 - (k & 7))) & 1) !== 0; k++; }
      }
    }
    /* تطبيق القناع على وحدات البيانات فقط */
    const f = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0, (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0][mask];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fn[y][x] && f(x, y)) m[y][x] = !m[y][x];
    return m;
  }

  function penalty(m) {
    const n = m.length; let p = 0;
    const runs = (get) => { for (let a = 0; a < n; a++) { let run = 1; for (let b = 1; b < n; b++) { if (get(a, b) === get(a, b - 1)) { run++; if (run === 5) p += 3; else if (run > 5) p += 1; } else run = 1; } } };
    runs((a, b) => m[a][b]); runs((a, b) => m[b][a]);
    for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) { const c = m[y][x]; if (c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) p += 3; }
    const pat = [true, false, true, true, true, false, true, false, false, false, false], pat2 = pat.slice().reverse();
    const hit = (get, a, b, pt) => pt.every((v, i) => get(a, b + i) === v);
    for (let a = 0; a < n; a++) for (let b = 0; b <= n - 11; b++) { if (hit((r, c) => m[r][c], a, b, pat) || hit((r, c) => m[r][c], a, b, pat2)) p += 40; if (hit((r, c) => m[c][r], a, b, pat) || hit((r, c) => m[c][r], a, b, pat2)) p += 40; }
    let dark = 0; m.forEach((r) => r.forEach((v) => { if (v) dark++; }));
    p += Math.floor(Math.abs((dark * 100) / (n * n) - 50) / 5) * 10;
    return p;
  }

  function matrix(text) {
    const { ver, codewords } = encode(utf8(text));
    let best = null, bp = Infinity;
    for (let mask = 0; mask < 8; mask++) { const m = build(ver, codewords, mask); const p = penalty(m); if (p < bp) { bp = p; best = m; } }
    return best;
  }

  function svg(text, o) {
    o = o || {}; const m = matrix(text), n = m.length, q = o.margin == null ? 4 : o.margin, tot = n + 2 * q, size = o.size || 220;
    let d = "";
    for (let y = 0; y < n; y++) { let x = 0; while (x < n) { if (!m[y][x]) { x++; continue; } let s = x; while (x < n && m[y][x]) x++; d += "M" + (s + q) + " " + (y + q) + "h" + (x - s) + "v1h-" + (x - s) + "z"; } }
    const label = o.label || "QR";
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + tot + " " + tot + '" width="' + size + '" height="' + size + '" role="img" aria-label="' + label.replace(/"/g, "") + '" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="' + (o.bg || "#fff") + '"/><path d="' + d + '" fill="' + (o.fg || "#0A1530") + '"/></svg>';
  }

  window.QR = { svg, matrix };
})();
