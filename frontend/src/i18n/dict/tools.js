/** قاموس صفحة الأدوات وتكامل Codeforces — المفتاح هو النص العربي. */
export default {
  // رسايل عميل Codeforces (lib/codeforces.js) — بتظهر في صفحة الأدوات.
  'رد Codeforces مش مقروء. جرّب تاني.': 'The Codeforces response could not be read. Try again.',
  'Codeforces رجّعت خطأ.': 'Codeforces returned an error.',
  'المسابقة مش موجودة على Codeforces.': 'That contest does not exist on Codeforces.',

  'لوحة التحكم': 'Dashboard',
  'يوم': 'day',
  'الأدوات': 'Tools',
  'استكشف الأدوات': 'Explore Tools',
  'كل الأدوات': 'All tools',
  'مركز الأدوات وتكامل Codeforces': 'Tools Studio & Codeforces Hub',
  'مركز أدوات التدريب وتكامل Codeforces': 'Training Tools & Codeforces Integration',
  'حلل حسابك على Codeforces واربط نقط ضعفك بمسائل البنك، ادخل على مسابقاتك الخاصة بـ API الرسمي الموقّع، ووثّق حسابك من غير كلمة مرور.':
    'Analyze your Codeforces profile and map weak topics to our problem bank, inspect private Mashups via official signed API requests, and verify your handle without passwords.',
  'من غير كلمة مرور ولا كوكيز': 'Zero passwords or cookies',
  'توقيع SHA-512 رسمي': 'Official SHA-512 signing',
  'ربط تلقائي مع بنك المسائل': 'Auto-bridge to problem bank',
  'بصمة Codeforces وخطة التعلّم': 'CF DNA & Bank Bridge',
  'ستوديو API الرسمي (مسابقات خاصة)': 'Official API Studio (Private Mashups)',
  'توثيق الحساب والمرافق السريع': 'Verify Handle & Bookmarklet',
  'اسم المستخدم على Codeforces': 'Codeforces handle',
  'مثال: tourist أو الـ handle بتاعك': 'e.g. tourist or your CF handle',
  'حلّل الحساب': 'Analyze handle',
  'جاري التحليل…': 'Analyzing…',
  'جرّب سريع:': 'Quick try:',
  'حسابي الموثّق': 'My verified handle',
  'موثّق': 'Verified',
  'نسخ ملخص الفريق': 'Copy team summary',
  'افتح في محلّل الجولات': 'Open in Post-Mortem',
  'التقييم الحالي': 'Current rating',
  'أعلى تقييم': 'Peak rating',
  'حلول فريدة': 'Unique solved',
  'من آخر 250 تسليم': 'From latest 250 submissions',
  'متوسط صعوبة الحل': 'Avg solved difficulty',
  'سلسلة النشاط': 'Active streak',
  'مسابقة مصنفة': 'rated contests',
  'تشخيص أسباب الرفض': 'Verdict pathology',
  'أغلب الأخطاء Wrong Answer — جرّب كتابة اختبارات حدّية (n=1، قيم سالبة، overflow) قبل التسليم.':
    'Most failures are Wrong Answer — write boundary tests (n=1, negatives, 64-bit overflow) before submitting.',
  'أغلب الأخطاء Time Limit — راجع التعقيد الزمني واستخدم fast I/O وتجنب النسخ غير الضروري.':
    'Most failures are Time Limit Exceeded — audit asymptotic complexity, enable fast I/O, and avoid redundant copies.',
  'أغلب الأخطاء Memory Limit — قلل أبعاد المصفوفات أو بدّل int64 بـ int32 عند الإمكان.':
    'Most failures are Memory Limit Exceeded — trim DP array dimensions or switch 64-bit ints to 32-bit where safe.',
  'أغلب الأخطاء Runtime Error — افحص حدود المصفوفات والقسمة على صفر وعمق الـ recursion.':
    'Most failures are Runtime Error — check array bounds, division by zero, and recursion depth limits.',
  'فيه أخطاء ترجمة متكررة — جرب التجميع محليًا على العينة الأول قبل الإرسال.':
    'Frequent Compilation Errors detected — compile locally against samples before submitting.',
  'نسبة القبول متوازنة — حافظ على مراجعة الحلول والأفكار الصعبة بعد كل جولة.':
    'Balanced acceptance rate — keep reviewing edge cases and upsolving tough problems after rounds.',
  'منحنى التقييم في آخر المسابقات': 'Recent contest rating curve',
  'أكبر قفزة': 'Best gain',
  'أكبر هبوط': 'Sharpest drop',
  'الحساب ده غير مصنّف أو لسه مالوش جولات مقيمة على Codeforces.':
    'This handle is unrated or has no rated contests on Codeforces yet.',
  'جسر التدريب مع بنك ICPC Hub': 'Auto-Upsolve Bridge -> ICPC Hub Bank',
  'أولويات التدريب حسب آخر تسليماتك على Codeforces — متربطة تلقائيًا بمسائل البنك:':
    'Priority training topics inferred from your recent CF submissions — matched directly to our curated bank:',
  'مفيش مسائل مقترحة حاليًا من البنك.': 'No bank recommendations available right now.',
  'مسائل فاتتك في الـ Upsolve': 'Missed Upsolve Queue',
  'حاول تاني ↗': 'Retry on CF ↗',
  'برافو — مفيش مسائل مفتوحة من غير حل في آخر تسليماتك!':
    'Clean sheet — no unresolved attempts found in your recent submissions!',
  'اكتب أي handle على Codeforces (مثل tourist أو Benq) وهتشوف تشخيص أخطائه، المسائل اللي وقفت قدامه، وخطة تدريب جاهزة من بنك المنصة.':
    'Enter any Codeforces handle (such as tourist or Benq) to inspect verdict pathology, missed upsolves, and a tailored practice queue from our problem bank.',
  'المفاتيح بتتوقّع في السيرفر بـ SHA-512 (مواصفة Codeforces الرسمية) لطلب واحد فقط من غير تخزين في قاعدة البيانات ولا المتصفح — وتقدر تمسحها في أي لحظة.':
    'Your API key and secret are signed with SHA-512 per request (Codeforces spec) and NEVER persisted to our database, logs, or browser storage — clear anytime.',
  'احصل على API Key من Codeforces ↗': 'Create Codeforces API Key ↗',
  'نوع الطلب': 'Operation',
  'مسابقات Gym و Mashups': 'Private Gym & Mashups',
  'تحليل مسابقة خاصة': 'Inspect private contest',
  'الأصدقاء المتصلين': 'Online friends',
  'إظهار أو إخفاء الـ Secret': 'Toggle API secret visibility',
  'بحث باسم المسابقة أو الرقم (اختياري)': 'Filter by contest name or ID (optional)',
  'مثال: Mashup أو 104': 'e.g. Mashup or 104',
  'رقم المسابقة الخاصة / Mashup': 'Private contest / Mashup ID',
  'مثال: 540123': 'e.g. 540123',
  'فلتر الـ handles (اختياري)': 'Filter handles (optional)',
  'مثال: member1, member2': 'e.g. member1, member2',
  'تشغيل الطلب الموقّع': 'Run signed API request',
  'جاري التنفيذ…': 'Executing…',
  'مسح المفاتيح من الذاكرة': 'Wipe keys from memory',
  'تم مسح المفاتيح من ذاكرة الجلسة.': 'API keys cleared from session memory.',
  'عدد النتائج': 'Total matching',
  'افتح تسليماتها': 'Inspect submissions',
  'إجمالي التسليمات': 'Total submissions',
  'المقبولة': 'Accepted',
  'افتح في المحلّل الكامل': 'Open in Post-Mortem',
  'مسائل الجولة': 'Contest problems',
  'الوقت': 'Time',
  'متصل الآن': 'Online now',
  'كل الأصدقاء': 'All friends',
  'تحليل DNA': 'Analyze DNA',
  'توثيق حساب Codeforces بدون كلمة مرور': 'Zero-trust Codeforces verification',
  'ربط موثّق بالـ Challenge-Response': 'Challenge-response ownership proof',
  'سجّل دخولك الأول على ICPC Hub عشان تربط شارة التوثيق بحسابك.':
    'Sign in to ICPC Hub first to link your verified Codeforces badge to your account.',
  'حسابك على Codeforces موثّق ومربوط': 'Your Codeforces account is verified and linked',
  'حلّل بصمتي دلوقتي': 'Analyze my CF DNA',
  'فك ربط الحساب': 'Unlink account',
  'أدخل اسم حسابك على Codeforces لتوليد كود تحقق مؤقت (15 دقيقة):':
    'Enter your Codeforces handle to generate a short-lived (15 min) verification challenge code:',
  'إنشاء كود التحقق': 'Generate challenge code',
  '1. انسخ الكود ده:': '1. Copy this challenge code:',
  'نسخ الكود': 'Copy code',
  '2. حطّه مؤقتًا في خانة First Name أو Organization في إعدادات Codeforces ثم احفظ:':
    '2. Temporarily paste it into First Name or Organization in Codeforces social settings and save:',
  'فتح إعدادات Codeforces ↗': 'Open Codeforces settings ↗',
  '3. بعد الحفظ على Codeforces اضغط تحقق:': '3. Once saved on Codeforces, click verify:',
  'تحقّق واربُط الحساب': 'Verify & link handle',
  'تم توثيق الحساب بنجاح! تقدر تشيل الكود من بروفايل Codeforces الآن.':
    'Handle verified and linked! You can safely remove the challenge code from your Codeforces profile now.',
  'المرافق السريع (Codeforces Bookmarklet)': 'One-click CF Companion Bookmarklet',
  'افتح أي مسابقة أو بروفايل على Codeforces واضغط الاختصار ده في شريط المفضلة — بيتعرف على رقم المسابقة أو الـ handle من الرابط فقط ويفتحه فورًا في ICPC Hub.':
    'Open any Codeforces contest or profile page and click this bookmarklet — it reads only the URL contest ID or handle and opens it straight inside ICPC Hub.',
  'اسحب الزر ده لشريط المفضلة': 'Drag this pill to your Bookmarks Bar',
  'نسخ كود الاختصار': 'Copy bookmarklet URI',
  'مش بيقرأ أي كوكيز أو صفحات محمية — بيقرأ رابط الصفحة الحالية بس.':
    'Reads only the current URL — never inspects cookies or bypasses protected pages.',
  'أدوات المنصة المتكاملة': 'Complete ICPC Hub Toolkit',
  'تحليل جولة Codeforces': 'Codeforces Post-Mortem',
  'المراجعة المتباعدة': 'Spaced Review',
  'خريطة زمنية للتسليمات، جزاء ICPC (+20)، محاكي ماذا لو، ورادار كيمياء الفريق.':
    'Attempt timeline, ICPC +20 penalty math, What-If simulator, and Team Chemistry Radar.',
  'لوحة ترتيب ICPC حقيقية مع مؤقت الجولة وتجميد النتائج قبل النهاية.':
    'Real-time ICPC contest scoreboard with live clock and scoreboard freeze.',
  'تحدي 1 ضد 1': '1v1 Problem Duel',
  'منافسة مباشرة بين متسابقين على نفس المسألة بأسرع وقت قبول.':
    'Head-to-head real-time coding race to first Accepted verdict on a shared problem.',
  'حلقات إتقان تفاعلية عبر 9 موضوعات ICPC من تسليماتك الفعلية.':
    'Interactive SVG mastery rings across all 9 ICPC topics built from real submissions.',
  'ترشيح ذكي لأضعف موضوع عندك مع مسائل متدرجة من البنك.':
    'Personalized roadmap identifying your weakest topic with curated bank progression.',
  'جدول مراجعة ذكي للمسائل اللي حليتها عشان تفضل في ذاكرتك.':
    'Spaced-repetition review queue for solved problems to lock in key patterns.',
  'افتح الأداة': 'Open tool',
  'الحكم': 'Verdict',
};
