// يولّد نسخة محرك العلامة المائية لخدمة التسليم من المصدر الوحيد js/pdf-wm-core.js
const fs = require("fs"), path = require("path"), root = path.join(__dirname, "..");
fs.copyFileSync(path.join(root, "js/pdf-wm-core.js"), path.join(root, "supabase/functions/pdf-deliver/wm-core.js"));
console.log("synced wm-core.js");
