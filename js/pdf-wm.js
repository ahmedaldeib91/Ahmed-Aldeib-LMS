/* علامة بريد المتدرب المائية على ملفات PDF للدروس: الهندسة (الموضع) + الختم بـ pdf-lib + تنزيل المتدرب.
   الإعداد لكل ملف في جدول pdf_watermark_configs (يُفعَّل فقط بعد اعتماد المدير؛ بدونه تُطبَّق الافتراضات).
   المكتبتان (pdf-lib للختم وpdf.js للمعاينة) محليتان في js/vendor وتُحمَّلان عند الحاجة فقط. */
(function () {
  "use strict";
  const K = window.PDFWMCore, DEF = K.DEF, norm = K.norm, layout = K.layout, bbox = K.bbox, clean = K.clean;
  const loaded = {};
  const script = (src) => loaded[src] || (loaded[src] = new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.async = true; s.onload = res; s.onerror = () => { delete loaded[src]; rej(new Error("load " + src)); }; document.head.appendChild(s); }));
  const libPdf = () => (window.PDFLib ? Promise.resolve(window.PDFLib) : script("js/vendor/pdf-lib.min.js?v=1").then(() => window.PDFLib));
  const libJs = () => (window.pdfjsLib ? Promise.resolve(window.pdfjsLib) : script("js/vendor/pdf.min.js?v=1").then(() => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = "js/vendor/pdf.worker.min.js?v=1"; return window.pdfjsLib; }));

  async function measurer() {
    const L = await libPdf(), d = await L.PDFDocument.create(), f = await d.embedFont(L.StandardFonts.Helvetica);
    return (t, s) => f.widthOfTextAtSize(clean(t), s);
  }
  const stamp = async (bytes, cfgRow, text) => K.stamp(await libPdf(), bytes, cfgRow, text);
  async function configFor(fileId) {
    const C = window.CLOUD;
    try { const { data } = await C.client.from("pdf_watermark_configs").select("*").eq("file_id", fileId).eq("approved", true).maybeSingle(); return data || null; } catch (e) { return null; }
  }
  const isPdf = (name, mime) => mime === "application/pdf" || /\.pdf$/i.test(name || "");
  /* التنزيل صار على الخادم (pdf-deliver) عبر CLOUD.deliverFile؛ لا يُجلب الأصل في المتصفح للمتدربين. */
  const download = (f) => window.CLOUD.deliverFile(f);
  window.PDFWM = { DEF, norm, parsePages: K.parsePages, layout, bbox, stamp, measurer, download, libPdf, libJs, isPdf };
})();
