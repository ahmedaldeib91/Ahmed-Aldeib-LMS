#!/usr/bin/env python3
"""
جلب نصوص (ترجمات) فيديوهات الدروس على YouTube وتحويلها إلى ملف SQL يضيفها
كمصادر معرفة نصية للمساعد الذكي (غير معتمدة وغير مفهرسة حتى تراجعها).

المتطلبات (مرة واحدة):   pip install youtube-transcript-api

الخطوات:
 1) شغّل في Supabase SQL Editor الاستعلام الموجود في tools/video-transcripts.sql
    وانسخ ناتجه (JSON) إلى ملف، مثلاً lessons.json
 2) python tools/video-transcripts.py lessons.json out.sql
 3) افتح out.sql والصقه في Supabase SQL Editor ونفّذه (آمن للتكرار: لا يكرّر مصدراً موجوداً)
 4) راجع المصادر في لوحة المساعد الذكي ← اعتمد ← معالجة

صيغة lessons.json: قائمة عناصر
 {"course":"capm","unit":"capm-pm101","idx":3,"title":"عنوان الدرس","vid":"ID_FROM_YOUTUBE"}
"""
import json
import re
import sys
import time

try:
    from youtube_transcript_api import YouTubeTranscriptApi
except ImportError:
    sys.exit("ثبّت المكتبة أولاً:  pip install youtube-transcript-api")

# تصحيحات آلية بسيطة لأسماء الشهادات (راجع النص بعدها يدوياً)
FIXES = [("الكاب إم", "CAPM"), ("كاب إم", "CAPM")]


def tag(prefix, text):
    """علامة اقتباس بالدولار لا تظهر داخل النص."""
    n = 0
    while True:
        t = "$%s%d$" % (prefix, n)
        if t not in text:
            return t
        n += 1


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    src, out = sys.argv[1], sys.argv[2]
    items = json.load(open(src, encoding="utf-8"))
    api = YouTubeTranscriptApi()
    rows, failed = [], []
    for it in items:
        try:
            parts = api.fetch(it["vid"], languages=["ar", "en"])
            text = " ".join(p.text.replace("\n", " ") for p in parts)
            for a, b in FIXES:
                text = text.replace(a, b)
            text = re.sub(r"\s+", " ", text).strip()
            if len(text) < 20:
                raise ValueError("نص قصير جداً")
            body = "نص فيديو الدرس: %s\n\n%s" % (it["title"], text)
            tt, tb = tag("t", it["title"]), tag("b", body)
            rows.append("(%s,%s,%d,'[فيديو] '||%s%s%s,%s%s%s)" % (
                json.dumps(it["course"]).replace('"', "'"),
                json.dumps(it["unit"]).replace('"', "'"),
                int(it["idx"]), tt, it["title"], tt, tb, body, tb))
            print("OK  ", it["vid"], len(text))
        except Exception as e:  # بدون ترجمة، خاص، محظور...
            failed.append((it.get("vid"), str(e)[:80]))
            print("FAIL", it.get("vid"), str(e)[:80])
        time.sleep(1)
    if rows:
        sql = (
            "insert into public.ai_knowledge_sources (course_id,unit_id,lesson_idx,kind,title,body,char_count)\n"
            "select v.c,v.u,v.i,'text',left(v.t,200),v.b,length(v.b) from (values\n"
            + ",\n".join(rows)
            + "\n) as v(c,u,i,t,b)\n"
            "where not exists (select 1 from public.ai_knowledge_sources s where s.course_id=v.c "
            "and s.unit_id=v.u and s.lesson_idx=v.i and s.title like '[فيديو]%')\n"
            "returning id,course_id,unit_id,lesson_idx,char_count;\n"
        )
        open(out, "w", encoding="utf-8").write(sql)
    print("\nتم: %d | فشل: %d | الملف: %s" % (len(rows), len(failed), out if rows else "-"))


if __name__ == "__main__":
    main()
