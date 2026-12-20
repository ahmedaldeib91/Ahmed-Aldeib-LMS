#!/usr/bin/env node
/* نسخة احتياطية لبيانات Supabase (جداول مخطط public) إلى ملف على جهازك.
   التشغيل (PowerShell):
     $env:SUPABASE_SERVICE_ROLE_KEY = "<المفتاح من لوحة Supabase → Settings → API>"
     $env:BACKUP_PASSPHRASE = "<عبارة سرية طويلة>"      # اختياري لكنه موصى به: يشفّر الملف AES-256-GCM
     node tools/backup-supabase.js
   المخرج: backups/supabase-YYYY-MM-DD.json (أو .json.enc مع العبارة). المجلد backups/ خارج Git.
   الاستعادة/الفك:  node tools/backup-supabase.js --decrypt backups/<file>.json.enc
   لا يحفظ المفتاح في أي ملف؛ يُقرأ من متغير البيئة فقط. لا يغيّر شيئاً في قاعدة البيانات (قراءة فقط).
   لا يشمل: ملفات التخزين (Storage) ولا جدول auth.users (كلمات المرور). */
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const URL_ = (process.env.SUPABASE_URL || "https://nniixkrejckzifrxyupm.supabase.co").replace(/\/$/, "");
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "", PASS = process.env.BACKUP_PASSPHRASE || "";
const PAGE = 1000;

function enc(buf) {
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), k = crypto.scryptSync(PASS, salt, 32);
  const c = crypto.createCipheriv("aes-256-gcm", k, iv), body = Buffer.concat([c.update(buf), c.final()]);
  return Buffer.concat([Buffer.from("PMBK1"), salt, iv, c.getAuthTag(), body]);
}
function dec(buf) {
  if (buf.subarray(0, 5).toString() !== "PMBK1") throw new Error("ملف غير معروف");
  const salt = buf.subarray(5, 21), iv = buf.subarray(21, 33), tag = buf.subarray(33, 49), k = crypto.scryptSync(PASS, salt, 32);
  const d = crypto.createDecipheriv("aes-256-gcm", k, iv); d.setAuthTag(tag);
  return Buffer.concat([d.update(buf.subarray(49)), d.final()]);
}
const H = () => ({ apikey: KEY, Authorization: "Bearer " + KEY });

async function main() {
  if (process.argv[2] === "--decrypt") {
    if (!PASS) throw new Error("ضع BACKUP_PASSPHRASE أولاً");
    const f = process.argv[3]; if (!f) throw new Error("حدد الملف");
    const out = f.replace(/\.enc$/, "");
    fs.writeFileSync(out, dec(fs.readFileSync(f))); console.log("تم الفك →", out); return;
  }
  if (!KEY) throw new Error("ضع SUPABASE_SERVICE_ROLE_KEY في متغير البيئة (لا تكتبه في ملف)");
  const spec = await (await fetch(URL_ + "/rest/v1/", { headers: H() })).json();
  const tables = Object.keys(spec.definitions || {}).sort();
  if (!tables.length) throw new Error("لم أجد جداول (تحقق من المفتاح)");
  const data = {}, counts = {};
  for (const t of tables) {
    const rows = [];
    for (let from = 0; ; from += PAGE) {
      const r = await fetch(URL_ + "/rest/v1/" + encodeURIComponent(t) + "?select=*", { headers: { ...H(), Range: from + "-" + (from + PAGE - 1), "Range-Unit": "items" } });
      if (!r.ok && r.status !== 206) { console.warn("تخطّي", t, r.status); break; }
      const part = await r.json(); rows.push(...part);
      if (part.length < PAGE) break;
    }
    data[t] = rows; counts[t] = rows.length; console.log(t.padEnd(36), rows.length);
  }
  const day = new Date().toISOString().slice(0, 10);
  const json = Buffer.from(JSON.stringify({ project: URL_, taken_at: new Date().toISOString(), counts, data }));
  fs.mkdirSync("backups", { recursive: true });
  const out = path.join("backups", "supabase-" + day + ".json" + (PASS ? ".enc" : ""));
  fs.writeFileSync(out, PASS ? enc(json) : json);
  console.log("\nتم الحفظ:", out, (fs.statSync(out).size / 1024).toFixed(0) + " KB", PASS ? "(مشفّر)" : "(غير مشفّر! ضع BACKUP_PASSPHRASE)");
}
main().catch((e) => { console.error("فشل:", e.message); process.exit(1); });
