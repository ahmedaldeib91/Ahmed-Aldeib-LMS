/* مدن كل دولة: «العربي:English». القيمة المخزنة هي الاسم العربي.
   حقل المدينة في كل النماذج يتحول إلى قائمة حسب الدولة المختارة، مع «مدينة أخرى» للكتابة اليدوية.
   حقل الإدخال الأصلي يبقى (مخفيًا) حاملًا للقيمة، فلا يتغير كود الحفظ. */
(function () {
  const C = {
    "ليبيا": "طرابلس:Tripoli|بنغازي:Benghazi|مصراتة:Misrata|الزاوية:Zawiya|البيضاء:Al Bayda|سبها:Sabha|سرت:Sirte|طبرق:Tobruk|درنة:Derna|الخمس:Khoms|زليتن:Zliten|ترهونة:Tarhuna|بني وليد:Bani Walid|صبراتة:Sabratha|صرمان:Surman|زوارة:Zuwara|العجيلات:Ajaylat|الجميل:Al Jumayl|رقدالين:Regdalin|زلطن:Zaltan|غريان:Gharyan|الأصابعة:Al Asabaa|يفرن:Yafran|الزنتان:Zintan|الرجبان:Rujban|جادو:Jadu|نالوت:Nalut|غدامس:Ghadames|ككلة:Kikla|القلعة:Al Qalaa|مزدة:Mizda|الشقيقة:Ash Shaqiqah|الرياينة:Riyayna|الحوامد:Al Hawamid|كاباو:Kabaw|الحرابة:Al Haraba|وازن:Wazin|بدر (تيجي):Badr / Tiji|جنزور:Janzour|تاجوراء:Tajoura|سوق الجمعة:Suq al Jumaa|عين زارة:Ain Zara|أبو سليم:Abu Salim|حي الأندلس:Hay al Andalus|قصر بن غشير:Qasr bin Ghashir|السواني:Swani|العزيزية:Aziziya|الماية:Al Maya|الزهراء:Az Zahra|ورشفانة:Warshefana|القره بوللي:Garabulli|مسلاتة:Msallata|قصر الأخيار:Qasr al Akhyar|تاورغاء:Tawergha|أجدابيا:Ajdabiya|المرج:Al Marj|شحات:Shahat|سوسة:Susa|القبة:Al Qubah|توكرة:Tocra|قمينس:Qaminis|سلوق:Suluq|الأبيار:Al Abyar|امساعد:Musaid|الجغبوب:Jaghbub|مرادة:Marada|البريقة:Brega|رأس لانوف:Ras Lanuf|السدرة:Es Sider|الكفرة:Kufra|جالو:Jalu|أوجلة:Awjila|تازربو:Tazirbu|هون:Hun|ودان:Waddan|سوكنة:Sokna|زلة:Zella|الفقهاء:Al Fuqaha|براك الشاطئ:Brak al Shati|إدري:Idri|أوباري:Ubari|مرزق:Murzuq|غات:Ghat|القطرون:Qatrun|تراغن:Traghan|أم الأرانب:Umm al Aranib|زويلة:Zawila|الجفرة:Al Jufra",
    "مصر": "القاهرة:Cairo|الإسكندرية:Alexandria|الجيزة:Giza|بورسعيد:Port Said|السويس:Suez|الإسماعيلية:Ismailia|المنصورة:Mansoura|طنطا:Tanta|الزقازيق:Zagazig|دمنهور:Damanhour|المحلة الكبرى:El Mahalla|شبين الكوم:Shibin El Kom|بنها:Banha|كفر الشيخ:Kafr El Sheikh|دمياط:Damietta|الفيوم:Fayoum|بني سويف:Beni Suef|المنيا:Minya|أسيوط:Asyut|سوهاج:Sohag|قنا:Qena|الأقصر:Luxor|أسوان:Aswan|الغردقة:Hurghada|شرم الشيخ:Sharm El Sheikh|مرسى مطروح:Marsa Matrouh|العريش:Arish",
    "تونس": "تونس:Tunis|صفاقس:Sfax|سوسة:Sousse|القيروان:Kairouan|بنزرت:Bizerte|قابس:Gabes|أريانة:Ariana|قفصة:Gafsa|المنستير:Monastir|بن عروس:Ben Arous|المهدية:Mahdia|نابل:Nabeul|مدنين:Medenine|جربة:Djerba|جرجيس:Zarzis|بن قردان:Ben Guerdane|تطاوين:Tataouine|توزر:Tozeur|باجة:Beja|جندوبة:Jendouba|الكاف:Kef|سيدي بوزيد:Sidi Bouzid|القصرين:Kasserine",
    "الجزائر": "الجزائر:Algiers|وهران:Oran|قسنطينة:Constantine|عنابة:Annaba|البليدة:Blida|باتنة:Batna|سطيف:Setif|تلمسان:Tlemcen|بجاية:Bejaia|تيزي وزو:Tizi Ouzou|بسكرة:Biskra|ورقلة:Ouargla|غرداية:Ghardaia|الوادي:El Oued|سكيكدة:Skikda|مستغانم:Mostaganem|الشلف:Chlef|بشار:Bechar|تمنراست:Tamanrasset|أدرار:Adrar",
    "المغرب": "الرباط:Rabat|الدار البيضاء:Casablanca|فاس:Fez|مراكش:Marrakesh|طنجة:Tangier|أكادير:Agadir|مكناس:Meknes|وجدة:Oujda|القنيطرة:Kenitra|تطوان:Tetouan|سلا:Sale|آسفي:Safi|الجديدة:El Jadida|الناظور:Nador|العيون:Laayoune|بني ملال:Beni Mellal",
    "السودان": "الخرطوم:Khartoum|أم درمان:Omdurman|بحري:Bahri|بورتسودان:Port Sudan|ود مدني:Wad Madani|كسلا:Kassala|الأبيض:El Obeid|نيالا:Nyala|الفاشر:El Fasher|عطبرة:Atbara|دنقلا:Dongola|القضارف:Gedaref|الدمازين:Damazin|كوستي:Kosti",
    "موريتانيا": "نواكشوط:Nouakchott|نواذيبو:Nouadhibou|كيفة:Kiffa|روصو:Rosso|كيهيدي:Kaedi|الزويرات:Zouerat|أطار:Atar|النعمة:Nema",
    "السعودية": "الرياض:Riyadh|جدة:Jeddah|مكة المكرمة:Makkah|المدينة المنورة:Madinah|الدمام:Dammam|الخبر:Khobar|الظهران:Dhahran|الأحساء:Al Ahsa|الطائف:Taif|تبوك:Tabuk|بريدة:Buraydah|عنيزة:Unaizah|خميس مشيط:Khamis Mushait|أبها:Abha|حائل:Hail|نجران:Najran|جازان:Jazan|الجبيل:Jubail|ينبع:Yanbu|الباحة:Al Baha|سكاكا:Sakaka|عرعر:Arar",
    "الإمارات": "أبوظبي:Abu Dhabi|دبي:Dubai|الشارقة:Sharjah|عجمان:Ajman|العين:Al Ain|رأس الخيمة:Ras Al Khaimah|الفجيرة:Fujairah|أم القيوين:Umm Al Quwain",
    "قطر": "الدوحة:Doha|الريان:Al Rayyan|الوكرة:Al Wakrah|الخور:Al Khor|أم صلال:Umm Salal|لوسيل:Lusail|مسيعيد:Mesaieed|الشمال:Al Shamal",
    "الكويت": "مدينة الكويت:Kuwait City|حولي:Hawalli|السالمية:Salmiya|الفروانية:Farwaniya|الأحمدي:Ahmadi|الجهراء:Jahra|مبارك الكبير:Mubarak Al-Kabeer|الفحيحيل:Fahaheel",
    "البحرين": "المنامة:Manama|المحرق:Muharraq|الرفاع:Riffa|مدينة عيسى:Isa Town|مدينة حمد:Hamad Town|سترة:Sitra",
    "عُمان": "مسقط:Muscat|صلالة:Salalah|صحار:Sohar|نزوى:Nizwa|صور:Sur|البريمي:Buraimi|عبري:Ibri|الرستاق:Rustaq|الدقم:Duqm",
    "اليمن": "صنعاء:Sanaa|عدن:Aden|تعز:Taiz|الحديدة:Hodeidah|إب:Ibb|المكلا:Mukalla|ذمار:Dhamar|مأرب:Marib|سيئون:Seiyun",
    "العراق": "بغداد:Baghdad|البصرة:Basra|الموصل:Mosul|أربيل:Erbil|السليمانية:Sulaymaniyah|كركوك:Kirkuk|النجف:Najaf|كربلاء:Karbala|الحلة:Hillah|الناصرية:Nasiriyah|العمارة:Amarah|الرمادي:Ramadi|بعقوبة:Baqubah|الديوانية:Diwaniyah|الكوت:Kut|دهوك:Duhok|تكريت:Tikrit|السماوة:Samawah",
    "سوريا": "دمشق:Damascus|حلب:Aleppo|حمص:Homs|حماة:Hama|اللاذقية:Latakia|طرطوس:Tartus|دير الزور:Deir ez-Zor|الرقة:Raqqa|الحسكة:Hasakah|إدلب:Idlib|درعا:Daraa|السويداء:Suwayda|القنيطرة:Quneitra",
    "لبنان": "بيروت:Beirut|طرابلس:Tripoli|صيدا:Sidon|صور:Tyre|زحلة:Zahle|جونيه:Jounieh|بعلبك:Baalbek|النبطية:Nabatieh|جبيل:Byblos",
    "الأردن": "عمّان:Amman|إربد:Irbid|الزرقاء:Zarqa|العقبة:Aqaba|السلط:Salt|مادبا:Madaba|الكرك:Karak|معان:Maan|جرش:Jerash|عجلون:Ajloun|المفرق:Mafraq|الطفيلة:Tafilah",
    "فلسطين": "القدس:Jerusalem|غزة:Gaza|رام الله:Ramallah|نابلس:Nablus|الخليل:Hebron|بيت لحم:Bethlehem|جنين:Jenin|طولكرم:Tulkarm|قلقيلية:Qalqilya|أريحا:Jericho|خان يونس:Khan Yunis|رفح:Rafah|دير البلح:Deir al-Balah",
    "الصومال": "مقديشو:Mogadishu|هرجيسا:Hargeisa|كيسمايو:Kismayo|بوصاصو:Bosaso|بيدوا:Baidoa|جروي:Garowe",
    "جيبوتي": "جيبوتي:Djibouti|علي صبيح:Ali Sabieh|تاجورة:Tadjoura|دخيل:Dikhil|أوبوك:Obock",
    "جزر القمر": "موروني:Moroni|موتسامودو:Mutsamudu|فومبوني:Fomboni",
    "تركيا": "إسطنبول:Istanbul|أنقرة:Ankara|إزمير:Izmir|بورصة:Bursa|أنطاليا:Antalya|غازي عنتاب:Gaziantep|قونية:Konya|أضنة:Adana|مرسين:Mersin|قيصري:Kayseri"
  };
  window.CITIES = C;
  const PAIRS = [["aco", "aci"], ["cp-c", "cp-t"], ["db-co", "db-ci"], ["n-co", "n-ci"], ["ac-c", "ac-ci"]], OTHER = "__other";

  function bind(sel, inp) {
    if (inp.dataset.cities) return;
    inp.dataset.cities = "1";
    const ar = document.documentElement.lang !== "en", req = inp.required, t = (a, e) => (ar ? a : e);
    const list = document.createElement("select");
    list.id = inp.id + "-list"; list.autocomplete = "off";
    inp.before(list);
    const label = document.querySelector('label[for="' + inp.id + '"]'); if (label) label.htmlFor = list.id;
    const opt = (v, text) => { const o = document.createElement("option"); o.value = v; o.textContent = text; list.appendChild(o); };
    const manual = (on) => { inp.hidden = !on; inp.style.display = on ? "" : "none"; inp.required = on && req; };
    const fill = () => {
      const cities = C[sel.value], cur = inp.value.trim();
      list.textContent = "";
      /* دولة بلا قائمة: كتابة يدوية كالسابق */
      if (sel.value && !cities) { list.hidden = true; list.style.display = "none"; list.required = false; manual(true); if (label) label.htmlFor = inp.id; return; }
      list.hidden = false; list.style.display = ""; list.required = req; if (label) label.htmlFor = list.id;
      opt("", sel.value ? t("اختر المدينة", "Select city") : t("اختر الدولة أولًا", "Select country first"));
      const names = (cities || "").split("|").filter(Boolean).map((x) => x.split(":"));
      names.forEach(([a, e]) => opt(a, t(a, e)));
      if (cities) opt(OTHER, t("مدينة أخرى…", "Other city…"));
      const known = names.some(([a]) => a === cur);
      list.value = known ? cur : cur && cities ? OTHER : "";
      manual(list.value === OTHER);
    };
    sel.addEventListener("change", () => { inp.value = ""; fill(); });
    list.addEventListener("change", () => { const other = list.value === OTHER; inp.value = other ? "" : list.value; manual(other); if (other) inp.focus(); });
    fill();
  }
  function scan() {
    PAIRS.forEach(([c, t]) => { const sel = document.getElementById(c), inp = document.getElementById(t); if (sel && inp) bind(sel, inp); });
  }
  if (typeof MutationObserver === "function") new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true });
})();
