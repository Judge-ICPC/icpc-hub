/**
 * محتوى صفحة الأمان (/security) بنسختين: عربي وإنجليزي.
 *
 * ليه مش في قاموس الترجمة زي باقي الصفحات؟ لأن المحتوى هنا بنية (أقسام وبنود
 * وأدلة)، مش جملة-بجملة. النسختين في نفس الملف بنفس الشكل بالحرف، وفي اختبار
 * بيتأكد إن الشكل متطابق، فالترجمة ما تنقصش بند بالغلط.
 *
 * القاعدة اللي كتبنا بيها: كل بند هنا متأكد منه من الكود أو من الـAPI الحي.
 * اللي مش متطبق مكانه قسم «قيود معروفة»، مش بينهم.
 */

export const SECURITY_CONTENT = {
  ar: {
    badge: 'مكتوب من الكود، مش من النوايا',
    title: 'الأمان في ICPC Hub',
    lead:
      'الصفحة دي بتشرح الحماية اللي شغالة فعلًا في المنصة النهارده، وكل بند جنبه مكانه في الكود. آخر الصفحة فيه أوامر تقدر تجرّبها بنفسك. وأي حاجة لسه ناقصة مكتوبة بصراحة تحت «قيود معروفة».',
    meta: 'آخر مراجعة: 15 ديسمبر 2026 · الفحص اتعمل على الكود في الفرع الرئيسي وعلى الـAPI الحي',
    stats: [
      { value: '21', label: 'جدول في Neon Postgres، محمية خلف طبقة الـAPI' },
      { value: '8', label: 'حدود استخدام مستقلة على الـAPI' },
      { value: '0', label: 'مفاتيح سرية في الكود أو في تاريخ git' },
      { value: '444', label: 'اختبار API ووحدة بيمرّوا محليًا' },
    ],
    sections: [
      {
        num: '01',
        title: 'المصادقة والجلسات',
        intro:
          'المصادقة بتشتغل مباشرة على السيرفر فوق Neon Postgres: كلمات المرور بـ scrypt وملح عشوائي لكل حساب، وجلسات JWT (HS256) قصيرة العمر مع refresh tokens قابلة للإلغاء وتدوير عند كل تجديد.',
        rows: [
          {
            k: 'تشفير كلمات المرور بـ scrypt',
            v: 'كل كلمة مرور بتتخزن بملح عشوائي مستقل وتُقارن بـ timingSafeEqual، ومش بترجع في أي استجابة.',
            where: 'backend/src/lib/authService.js',
          },
          {
            k: 'التحقق من الجلسة في كل طلب',
            v: 'الـ API بيفحص توقيع JWT وصلاحيته ثم يقرأ الدور الفعلي للمستخدم من جدول users في قاعدة البيانات.',
            where: 'backend/src/lib/auth.js',
          },
          {
            k: 'قفل بعد 5 محاولات دخول',
            v: 'خمس محاولات فاشلة على نفس الإيميل وIP بتقفل الدخول 3 دقايق، والعدّاد في قاعدة البيانات عشان مايتوزّعش على نسخ السيرفر. القفل بيأخّر التحقق (ثانيتين كحد أقصى) مش بيرفضه: صاحب الحساب بيدخل بالباسورد الصح حتى وهو مقفول، والمحاولة الغلط بترجع 429.',
            where: 'backend/src/lib/rateLimit.js',
          },
          {
            k: 'تأخير تدريجي على الإيميل لوحده',
            v: 'لو حد بيوزّع المحاولات على IPs كتير، الإيميل نفسه بياخد تأخير متزايد بدل قفل كامل، عشان مايقدرش يقفل حساب حد.',
            where: 'backend/src/lib/rateLimit.js',
          },
          {
            k: 'مفيش كشف حسابات',
            v: 'التسجيل واستعادة كلمة المرور بيردّوا بنفس الرد في كل الحالات، فمش ممكن تعرف مين عنده حساب.',
            where: 'backend/src/routes/auth.js',
          },
          {
            k: 'تدوير refresh tokens وباسورد 10 حروف',
            v: 'الـ refresh token بيتخزن كـ hash في قاعدة البيانات، بيتلغي فورًا عند الاستخدام أو الخروج، والباسورد 10 حروف على الأقل.',
            where: 'backend/src/lib/authService.js',
          },
          {
            k: 'ردود المصادقة no-store',
            v: 'أي رد فيه توكن ممنوع يتخزن في أي كاش، والهيدرز بتقولها صريح.',
            where: 'backend/src/lib/cache.js',
          },
        ],
      },
      {
        num: '02',
        title: 'الصلاحيات والتحكم في الوصول',
        intro:
          'العميل مالوش أي اتصال مباشر بقاعدة البيانات أو مفتاح عام ليها. كل استعلام وكتابة بيعدّوا على طبقة الـ API بعد فحص requireAuth و requireRole وقواعد الملكية.',
        rows: [
          {
            k: 'عزل قاعدة البيانات خلف الـAPI',
            v: 'كل الـ 21 جدول في Neon Postgres متاحة للسيرفر بس عبر DATABASE_URL، ومفيش أي وصول مباشر من المتصفح.',
            where: 'backend/src/lib/db.js',
          },
          {
            k: 'الدور مش جاي من العميل',
            v: 'أي حقل role في طلب التسجيل بيتشال، والحساب بيبدأ طالب دايمًا. الترقية من الأدمن بس وبتتسجل في سجل التدقيق.',
            where: 'backend/src/routes/auth.js',
          },
          {
            k: 'التسليمات مالهاش تعديل من العميل',
            v: 'النتيجة والـ verdict بيتكتبوا من السيرفر ومحرك التصحيح بس، فمفيش حد يقدر يغيّر نتيجة تسليم من المتصفح.',
            where: 'backend/src/routes/submissions.js',
          },
          {
            k: 'التستات المخفية مش بتخرج',
            v: 'مسارات المسائل بترجّع العينات بس، والتستات المخفية بتتقري في السيرفر وقت التصحيح فقط.',
            where: 'backend/src/routes/problems.js',
          },
          {
            k: 'الحل المرجعي بعد القبول بس',
            v: 'قراءة الحل المرجعي مشروطة بوجود تسليم Accepted لنفس المستخدم أو كونه أدمن.',
            where: 'backend/src/routes/problems.js',
          },
          {
            k: 'مفيش مشاركة كود بدون إذن',
            v: 'صاحب التسليم هو اللي يفتح المشاركة لزمايله في الفريق (shared_with_team)، ومسائل المسابقات القادمة مقفولة حتى بدايتها.',
            where: 'backend/src/lib/submissionAccess.js',
          },
          {
            k: 'طلب مش من حقك بيرجع 404 مش 403',
            v: 'لو طلبت تسليم مش بتاعك، الرد «مش موجود» وبيتسجل محاولة IDOR. الرد نفسه مايأكدش إن الحاجة موجودة.',
            where: 'backend/src/routes/submissions.js',
          },
        ],
      },
      {
        num: '03',
        title: 'تنفيذ كود الطلاب',
        intro:
          'كود الطالب أخطر حاجة في منصة زي دي، فبينفّذ في حاوية مقفولة، والنتيجة اللي بترجع موقّعة.',
        rows: [
          {
            k: 'حاوية جديدة لكل تسليم',
            v: 'بتتشال بعد التسليم، من غير شبكة (--network none)، ونظام ملفات للقراءة بس، وبدون صلاحيات زيادة (--cap-drop ALL)، وبمستخدم غير root.',
            where: 'security/server.mjs',
          },
          {
            k: 'حدود موارد صريحة',
            v: 'سقف ذاكرة ووقت وعدد عمليات وحد لحجم المخرجات، وسقف زمني كلي 45 ثانية مهما كان عدد التستات.',
            where: 'security/runner.py',
          },
          {
            k: 'النتيجة موقّعة',
            v: 'الـrunner بيرد بتوقيع HMAC بمفتاح عشوائي لكل عملية، والسيرفر بيقبل بس التوقيع الصح. كود الطالب مش بيقدر يطبع Accepted مزوّر.',
            where: 'security/verify.mjs',
          },
          {
            k: 'الحاوية بتتقفل لما الطلب يتسحب',
            v: 'لو المستخدم قفل الصفحة أو الطلب انتهى، الحاوية بتتقتل فورًا.',
            where: 'security/server.mjs',
          },
          {
            k: 'محرك التصحيح بيتحدد من البيئة',
            v: 'عزل الحاوية ده بيشتغل لما المحرك يكون الـjudge بتاعنا على VPS، والكود جاهز. النشرة الحالية شغالة على Judge0 المستضاف، والفرق مشروح في «قيود معروفة».',
            where: 'backend/src/config.js',
          },
        ],
      },
      {
        num: '04',
        title: 'المدخلات والحقن',
        intro:
          'كل حاجة جاية من المتصفح بتتعامل كمدخل غير موثوق، من أول الفاليديشن لحد العرض على الشاشة.',
        rows: [
          {
            k: 'فاليديشن قبل أي لمس للداتابيز',
            v: 'كل مسار بيمر على schema واضح للطول والشكل والقيم المسموحة، وأي حقل زيادة بيتشال.',
            where: 'backend/src/lib/validate.js',
          },
          {
            k: 'استعلامات parameterized من غير SQL نصي',
            v: 'كل الاستعلامات عبر pg مع باراميترز ($1, $2…) وفحص صارم لأسماء الأعمدة والجداول، فمفيش حقن SQL.',
            where: 'backend/src/lib/db.js',
          },
          {
            k: 'مفيش تنفيذ أوامر بمدخل مستخدم',
            v: 'الـjudge بينادي Docker بقايمة أرچومنتس ثابتة، مفيش exec ولا shell.',
            where: 'security/server.mjs',
          },
          {
            k: 'حدود على حجم الطلب',
            v: 'جسم الطلب 96 كيلوبايت، الكود 64 كيلوبايت، والتستات ليها سقف. اللي أكبر من كده بيترفض بـ413.',
            where: 'backend/src/app.js',
          },
          {
            k: 'XSS: escape و CSP ومفيش innerHTML',
            v: 'React بيعمل escape لكل نص، ومفيش أي innerHTML في الكود، وCSP بتمنع أي سكربت خارجي أصلًا.',
            where: 'frontend/vercel.json',
          },
          {
            k: 'أخطاء من غير تفاصيل داخلية',
            v: 'أي خطأ بيرجع رسالة قصيرة ومعرّف طلب. مفيش stack ولا رسالة من قاعدة البيانات للعميل، وJSON مكسور بيرجع 400 مش 500.',
            where: 'backend/src/lib/errors.js',
          },
          {
            k: 'مفيش طلب بيعلّق على الداتابيز',
            v: 'كل استعلام له سقف زمني (8 ثواني، و2.5 ثانية لفحص الصحة). لو الداتابيز بطيت، الرد 503 برسالة «جرّب تاني» بدل ما الطلب يفضل معلّق لحد ما المنصة تقتله — و/healthz بيرد بسرعة عشان المراقبة تفرّق بين بطء ووقوع.',
            where: 'backend/src/lib/db.js',
          },
        ],
      },
      {
        num: '05',
        title: 'حدود الاستخدام',
        intro: 'كل حد هنا مطبّق في الكود ومتسجل في الهيدرز، والعدّادات في قاعدة البيانات عشان تكون واحدة على كل النسخ.',
        table: {
          head: ['الحاجة', 'الحد'],
          rows: [
            ['التسليم', '10 في الدقيقة لكل مستخدم'],
            ['محاولات الدخول', '5 فاشلة، وبعدها قفل 3 دقايق'],
            ['التسجيل', '5 حسابات في الساعة لكل IP'],
            ['المراجعات', '20 في الساعة لكل مستخدم'],
            ['عمليات الفرق', '15 في الساعة لكل مستخدم'],
            ['الحد العام', '120 طلب في الدقيقة لكل IP'],
            ['التصحيح', '600 دفعة في الساعة'],
            ['حجم الطلب', '96 كيلوبايت'],
          ],
        },
        note: 'لو قاعدة البيانات وقعت، العدّاد بيرجع للذاكرة: الحد بيخف، بس الموقع بيفضل شغال. اخترنا كده بوعي عشان عطل في الداتابيز ما يقفلش المنصة.',
      },
      {
        num: '06',
        title: 'رؤوس الحماية و CORS',
        intro: 'الرؤوس دي متأكدين منها لايف على الـAPI النهارده، مش من ملف الإعدادات بس.',
        table: {
          head: ['الرأس', 'القيمة'],
          rows: [
            ['Content-Security-Policy (API)', "default-src 'none'; frame-ancestors 'none'"],
            ['Content-Security-Policy (الواجهة)', "default-src 'self'; frame-ancestors 'none'; object-src 'none'"],
            ['Strict-Transport-Security', 'سنة كاملة، includeSubDomains، preload'],
            ['X-Frame-Options', 'DENY'],
            ['X-Content-Type-Options', 'nosniff'],
            ['Referrer-Policy', 'no-referrer'],
            ['CORS', 'دومين المنصة بس، من غير * ومن غير credentials'],
            ['HTTPS', 'أي طلب غير مشفّر بيترفض في الإنتاج'],
          ],
        },
        note: 'جربنا نداء من أوريجين غريب: مفيش Access-Control-Allow-Origin في الرد خالص، يعني المتصفح بيمنع القراءة.',
      },
      {
        num: '07',
        title: 'الأسرار والإعدادات',
        intro: 'مفيش سر في الكود، والسيرفر بيرفض يشتغل لو الإعدادات ناقصة بدل ما يشتغل نصّ شغل.',
        rows: [
          {
            k: 'كل المفاتيح في متغيرات البيئة',
            v: 'مفيش أي سر في الكود، والسيرفر بيقف لو DATABASE_URL أو JWT_SECRET ناقصين أو أي إعداد غلط.',
            where: 'backend/src/config.js',
          },
          {
            k: 'الاتصال بالقاعدة محصور في السيرفر',
            v: 'الواجهة بتكلم الـAPI بس، ومفاتيح قاعدة البيانات وتوقيع الجلسات موجودة على السيرفر فقط.',
            where: 'backend/src/lib/db.js',
          },
          {
            k: 'مفيش أسرار في تاريخ git',
            v: 'فحصنا الريبو: مفيش مفتاح حقيقي، و.env متجاهل من أول commit.',
            where: '.gitignore',
          },
          {
            k: 'اللوج بيمسح الأسرار',
            v: 'أي حقل زي password أو token أو authorization أو code بيتكتب [redacted] قبل ما يتسجل.',
            where: 'backend/src/lib/logger.js',
          },
        ],
      },
      {
        num: '08',
        title: 'التسجيل والمراقبة',
        intro: 'الحماية من غير رؤية مش حماية. كل حدث مهم بيسيب أثر.',
        rows: [
          {
            k: 'كل طلب متسجل',
            v: 'المسار والحالة والمدة والـIP ومعرّف طلب، من غير أي كود أو توكن.',
            where: 'backend/src/lib/logger.js',
          },
          {
            k: 'سجل تدقيق للأحداث الحساسة',
            v: 'تسجيل، دخول فاشل، تغيير دور، فتح تلميح، محاولة IDOR، كلهم في جدول التدقيق.',
            where: 'audit_log',
          },
          {
            k: 'أحداث أمنية بأسماء ثابتة',
            v: 'زي ratelimit.exceeded و submission.idor_attempt، وبتتبعت تنبيه لو الـwebhook متظبط.',
            where: 'backend/src/lib/logger.js',
          },
          {
            k: 'أخطاء السيرفر والواجهة',
            v: 'Sentry متوصل بالاتنين، والأخطاء بتروح بتفاصيلها للسيرفر بس.',
            where: 'backend/src/instrument.js',
          },
        ],
      },
    ],
    verify: {
      title: 'إزاي تتأكد بنفسك',
      intro: 'مش محتاج تثق في الصفحة. الأوامر دي بتشتغل من أي جهاز، والنتيجة اللي هتشوفها هي اللي إحنا بنشوفها.',
      lines: [
        '# 1) رؤوس الحماية على الـAPI',
        'curl -sI https://icpc-hub-api-tan.vercel.app/healthz \\',
        "  | grep -iE 'content-security|x-frame|strict-transport'",
        '',
        '# 2) أوريجين غريب مبيرجعش Access-Control-Allow-Origin',
        'curl -s -D- -o /dev/null \\',
        "  -H 'Origin: https://example.com' \\",
        '  https://icpc-hub-api-tan.vercel.app/api/problems \\',
        '  | grep -i access-control',
        '',
        '# 3) JSON مكسور = 400 برسالة نظيفة، مش 500',
        "curl -s -X POST -H 'content-type: application/json' -d '{' \\",
        '  https://icpc-hub-api-tan.vercel.app/api/auth/login',
        '',
        '# 4) رد تسجيل الدخول ممنوع يتخزن في كاش',
        "curl -sI -X POST -H 'content-type: application/json' \\",
        '  -d \'{"email":"a@b.c","password":"x"}\' \\',
        '  https://icpc-hub-api-tan.vercel.app/api/auth/login \\',
        '  | grep -i cache-control',
      ],
      tests: 'وفي الريبو: npm test في frontend لتستات الواجهة، npm test في backend لتستات الـAPI، وnpm run pentest لفحص هجومي ذاتي.',
    },
    known: {
      title: 'قيود معروفة',
      intro: 'دي الحاجات اللي لسه مش كاملة. بنكتبها هنا لأن الصدق أهم من الشكل، ومش بنخبيها لحد يكتشفها.',
      rows: [
        {
          k: 'التحكم في الصلاحيات داخل الـAPI بس',
          v: 'الانتقال لـ Neon Postgres شال طبقة RLS من القاعدة، فالمسؤولية كلها على ميدلوير requireAuth/requireRole وفحص الملكية في كل مسار.',
        },
        {
          k: 'التصحيح شغال على Judge0 المستضاف',
          v: 'يعني تستات المسائل، ومنها المخفي، بتتبعت لخدمة مش تحت سيطرتنا. البديل جاهز في الكود: الـjudge بتاعنا على VPS بنفس الحاوية المعزولة.',
        },
        {
          k: 'إيميلات التأكيد والاستعادة بتعتمد على Resend',
          v: 'بدون ضبط RESEND_API_KEY و EMAIL_FROM، السيرفر يشتغل في وضع جاف (dry run) ويفعّل الحسابات المسجلة تلقائيًا.',
        },
        {
          k: 'توكن الجلسة في localStorage',
          v: 'لو حصل XSS في أي مكان، التوكن ممكن يتقرا. مخفّف بـCSP ومفيش innerHTML في الكود، بس مش مستحيل. الحل الكامل كوكيز HttpOnly عبر باك إند واحد.',
        },
        {
          k: 'مفيش مصادقة ثنائية',
          v: 'الحسابات محمية بباسورد + قفل محاولات بس، ولسه مفيش دعم 2FA/TOTP.',
        },
        {
          k: 'حدود المعدل بتخف لو الداتابيز وقعت',
          v: 'بترجع للذاكرة، والحد بيبقى لكل نسخة لوحدها. الموقع بيفضل شغال، والحد بيخف.',
        },
        {
          k: 'الحماية من هجمات الحجم على المنصة المستضيفة',
          v: 'مفيش طبقة حماية عندنا من DDoS، الاعتماد على Vercel. ده مقبول لحجم الهاكاثون، ومش كافي لمنصة كبيرة.',
        },
      ],
    },
    foot: 'لو لقيت حاجة مش مذكورة هنا، ده نقص عندنا مش عندك. بلّغنا ونضيفها، ونصلحها.',
  },

  en: {
    badge: 'Written from the code, not from intent',
    title: 'Security at ICPC Hub',
    lead:
      'This page describes the protection that is actually running today, with the file that implements each item. At the end there are commands you can run yourself. Anything still missing is listed plainly under Known limitations.',
    meta: 'Last review: 15 December 2026 · Checked against the main branch and the live API',
    stats: [
      { value: '21', label: 'tables in Neon Postgres, isolated behind the API' },
      { value: '8', label: 'independent rate limits on the API' },
      { value: '0', label: 'secrets in the code or in git history' },
      { value: '444', label: 'API and unit tests passing locally' },
    ],
    sections: [
      {
        num: '01',
        title: 'Authentication and sessions',
        intro:
          'Authentication runs server-side over Neon Postgres: passwords hashed with per-user scrypt salts, short-lived HS256 JWTs, and rotating refresh tokens stored hashed and revocable.',
        rows: [
          {
            k: 'Password hashing with scrypt',
            v: 'Every password is stored with an independent random salt and compared with timingSafeEqual; hashes are never returned.',
            where: 'backend/src/lib/authService.js',
          },
          {
            k: 'Every request verifies the JWT and database role',
            v: 'The API validates the JWT signature and expiry, then loads the user\u2019s current role from the users table.',
            where: 'backend/src/lib/auth.js',
          },
          {
            k: 'Lockout after 5 login attempts',
            v: 'Five failed attempts on the same email and IP lock login for 3 minutes, and the counter lives in the database so it is shared across server instances. The lock delays verification (2 seconds max) instead of rejecting it: the account owner still gets in with the right password, and a wrong attempt returns 429.',
            where: 'backend/src/lib/rateLimit.js',
          },
          {
            k: 'Gradual delay on the email alone',
            v: 'If someone spreads attempts across many IPs, the email itself gets an increasing delay instead of a hard lock, so an attacker cannot lock a victim out.',
            where: 'backend/src/lib/rateLimit.js',
          },
          {
            k: 'No account enumeration',
            v: 'Registration and password reset return the same response in every case, so you cannot learn who has an account.',
            where: 'backend/src/routes/auth.js',
          },
          {
            k: 'Rotating refresh tokens and 10-character minimum',
            v: 'Refresh tokens are stored hashed in Postgres and rotated on use or revoked on logout; passwords require at least 10 characters.',
            where: 'backend/src/lib/authService.js',
          },
          {
            k: 'Auth responses are no-store',
            v: 'Any response carrying a token is marked so that no cache may store it.',
            where: 'backend/src/lib/cache.js',
          },
        ],
      },
      {
        num: '02',
        title: 'Authorization and access control',
        intro:
          'Clients have no direct database access and no public database key. Every read and write passes through the API after requireAuth, requireRole, and ownership checks.',
        rows: [
          {
            k: 'Database isolated behind the API',
            v: 'All 21 Neon Postgres tables are reachable only from the server via DATABASE_URL, with zero direct browser access.',
            where: 'backend/src/lib/db.js',
          },
          {
            k: 'The role never comes from the client',
            v: 'Any role field in a registration request is dropped and the account always starts as a student. Only an admin can promote, and every change is audited.',
            where: 'backend/src/routes/auth.js',
          },
          {
            k: 'Clients cannot write verdicts',
            v: 'Verdicts and scores are written server-side by the judge worker only, so nobody can forge a submission result from devtools.',
            where: 'backend/src/routes/submissions.js',
          },
          {
            k: 'Hidden tests never leave the server',
            v: 'Problem endpoints return sample tests only; hidden tests are read server-side during judging.',
            where: 'backend/src/routes/problems.js',
          },
          {
            k: 'Editorials only after acceptance',
            v: 'Reading an editorial requires an accepted submission from the same user or admin privileges.',
            where: 'backend/src/routes/problems.js',
          },
          {
            k: 'No code sharing without permission',
            v: 'Teammates can view or review a submission only when its owner enables shared_with_team, and upcoming contest problems stay sealed until start.',
            where: 'backend/src/lib/submissionAccess.js',
          },
          {
            k: 'Someone else\u2019s submission returns 404, not 403',
            v: 'Requesting a submission that is not yours returns not found and logs an IDOR attempt. The response never confirms the row exists.',
            where: 'backend/src/routes/submissions.js',
          },
        ],
      },
      {
        num: '03',
        title: 'Running student code',
        intro:
          'Student code is the riskiest part of a platform like this, so it runs in a locked container and the result that comes back is signed.',
        rows: [
          {
            k: 'A fresh container per submission',
            v: 'Removed after the run, with no network (--network none), a read-only filesystem, no extra capabilities (--cap-drop ALL), and a non-root user.',
            where: 'security/server.mjs',
          },
          {
            k: 'Explicit resource limits',
            v: 'Caps on memory, CPU time, process count and output size, plus a hard 45-second ceiling regardless of how many tests a problem has.',
            where: 'security/runner.py',
          },
          {
            k: 'The result is signed',
            v: 'The runner replies with an HMAC over a per-job random key, and the server accepts only a valid signature. Student code cannot print a forged Accepted.',
            where: 'security/verify.mjs',
          },
          {
            k: 'The container dies when the request is aborted',
            v: 'If the user closes the page or the request ends, the container is killed immediately.',
            where: 'security/server.mjs',
          },
          {
            k: 'The judge engine is set by environment',
            v: 'The container isolation above applies when the engine is our own judge on a VPS, and that code is ready. The current deployment runs on hosted Judge0; the difference is in Known limitations.',
            where: 'backend/src/config.js',
          },
        ],
      },
      {
        num: '04',
        title: 'Input and injection',
        intro:
          'Everything arriving from a browser is treated as untrusted, from validation through to rendering.',
        rows: [
          {
            k: 'Validation before anything touches the database',
            v: 'Every route parses a schema with length, shape and allowed values, and unknown fields are dropped.',
            where: 'backend/src/lib/validate.js',
          },
          {
            k: 'Parameterized queries, no string-built SQL',
            v: 'All queries go through pg with parameterized values ($1, $2…) and strict identifier allowlisting, so SQL injection has no route in.',
            where: 'backend/src/lib/db.js',
          },
          {
            k: 'No shell commands from user input',
            v: 'The judge calls Docker with a fixed argument list. There is no exec and no shell.',
            where: 'security/server.mjs',
          },
          {
            k: 'Request size limits',
            v: 'Request bodies are capped at 96 KB, submitted code at 64 KB, and tests have their own cap. Anything larger is refused with 413.',
            where: 'backend/src/app.js',
          },
          {
            k: 'XSS: escaping, CSP, no innerHTML',
            v: 'React escapes every string, there is no innerHTML anywhere in the code, and CSP blocks external scripts outright.',
            where: 'frontend/vercel.json',
          },
          {
            k: 'Errors without internals',
            v: 'Every error returns a short message and a request id. No stack traces and no database messages reach the client, and malformed JSON returns 400, not 500.',
            where: 'backend/src/lib/errors.js',
          },
          {
            k: 'No request hangs on the database',
            v: 'Every query has a time limit (8 seconds, and 2.5 seconds for the health check). If the database slows down the response is a 503 asking you to retry, instead of a request hanging until the platform kills it — and /healthz answers fast so monitoring can tell slow from down.',
            where: 'backend/src/lib/db.js',
          },
        ],
      },
      {
        num: '05',
        title: 'Rate limits',
        intro: 'Every limit below is enforced in code and reported in response headers, and the counters live in the database so they are shared across instances.',
        table: {
          head: ['What', 'Limit'],
          rows: [
            ['Submissions', '10 per minute per user'],
            ['Login attempts', '5 failures, then a 3-minute lockout'],
            ['Registration', '5 accounts per hour per IP'],
            ['Reviews', '20 per hour per user'],
            ['Team actions', '15 per hour per user'],
            ['Global', '120 requests per minute per IP'],
            ['Judging', '600 batches per hour'],
            ['Request size', '96 KB'],
          ],
        },
        note: 'If the database is down, counters fall back to memory: the limit gets weaker, but the site keeps serving. That was a deliberate choice so a database fault does not take the platform down.',
      },
      {
        num: '06',
        title: 'Security headers and CORS',
        intro: 'These headers were confirmed live on the API today, not just read from a config file.',
        table: {
          head: ['Header', 'Value'],
          rows: [
            ['Content-Security-Policy (API)', "default-src 'none'; frame-ancestors 'none'"],
            ['Content-Security-Policy (front end)', "default-src 'self'; frame-ancestors 'none'; object-src 'none'"],
            ['Strict-Transport-Security', 'one year, includeSubDomains, preload'],
            ['X-Frame-Options', 'DENY'],
            ['X-Content-Type-Options', 'nosniff'],
            ['Referrer-Policy', 'no-referrer'],
            ['CORS', 'the platform origin only, no wildcard, no credentials'],
            ['HTTPS', 'plain HTTP requests are refused in production'],
          ],
        },
        note: 'We called the API from a foreign origin: no Access-Control-Allow-Origin came back at all, so the browser blocks the read.',
      },
      {
        num: '07',
        title: 'Secrets and configuration',
        intro: 'There is no secret in the code, and the server refuses to start on incomplete configuration instead of running half-configured.',
        rows: [
          {
            k: 'Every key lives in environment variables',
            v: 'No secret appears in the code, and the server exits on startup if DATABASE_URL, JWT_SECRET, or any required setting is missing or invalid.',
            where: 'backend/src/config.js',
          },
          {
            k: 'Database access stays on the server',
            v: 'The front end only talks to the API; database credentials and JWT signing secrets remain server-side only.',
            where: 'backend/src/lib/db.js',
          },
          {
            k: 'No secrets in git history',
            v: 'No real key lives in the repository, and .env files have been ignored since the first commit.',
            where: '.gitignore',
          },
          {
            k: 'Logs redact secrets',
            v: 'Fields such as password, token, authorization and code are written as [redacted] before anything is logged.',
            where: 'backend/src/lib/logger.js',
          },
        ],
      },
      {
        num: '08',
        title: 'Logging and monitoring',
        intro: 'Protection without visibility is not protection. Every meaningful event leaves a trace.',
        rows: [
          {
            k: 'Every request is logged',
            v: 'Path, status, duration, IP and a request id, with no code and no token.',
            where: 'backend/src/lib/logger.js',
          },
          {
            k: 'Audit log for sensitive events',
            v: 'Registration, failed login, role change, hint unlock and IDOR attempts all land in the audit table.',
            where: 'audit_log',
          },
          {
            k: 'Security events with stable names',
            v: 'Events such as ratelimit.exceeded and submission.idor_attempt, with an optional alert webhook.',
            where: 'backend/src/lib/logger.js',
          },
          {
            k: 'Server and front-end errors',
            v: 'Sentry is wired into both, and error detail goes to the server only.',
            where: 'backend/src/instrument.js',
          },
        ],
      },
    ],
    verify: {
      title: 'Check it yourself',
      intro: 'You do not have to take this page\u2019s word for it. These commands run from any machine and print what we see.',
      lines: [
        '# 1) Security headers on the API',
        'curl -sI https://icpc-hub-api-tan.vercel.app/healthz \\',
        "  | grep -iE 'content-security|x-frame|strict-transport'",
        '',
        '# 2) A foreign origin gets no Access-Control-Allow-Origin',
        'curl -s -D- -o /dev/null \\',
        "  -H 'Origin: https://example.com' \\",
        '  https://icpc-hub-api-tan.vercel.app/api/problems \\',
        '  | grep -i access-control',
        '',
        '# 3) Malformed JSON returns 400, not 500',
        "curl -s -X POST -H 'content-type: application/json' -d '{' \\",
        '  https://icpc-hub-api-tan.vercel.app/api/auth/login',
        '',
        '# 4) Login responses must never be cached',
        "curl -sI -X POST -H 'content-type: application/json' \\",
        '  -d \'{"email":"a@b.c","password":"x"}\' \\',
        '  https://icpc-hub-api-tan.vercel.app/api/auth/login \\',
        '  | grep -i cache-control',
      ],
      tests: 'In the repository: npm test in frontend for the UI suite, npm test in backend for the API suite, and npm run pentest for a self-run attack check.',
    },
    known: {
      title: 'Known limitations',
      intro: 'These are the parts that are still not complete. They are listed here because honesty matters more than appearance, and we would rather say them than have someone find them.',
      rows: [
        {
          k: 'Authorization lives in the API layer only',
          v: 'Moving to Neon Postgres removed database-level RLS, so every route must consistently enforce requireAuth, requireRole, and ownership checks.',
        },
        {
          k: 'Judging runs on hosted Judge0',
          v: 'Problem tests, including hidden ones, are sent to a service outside our control. The alternative is already built: our own judge on a VPS with the same isolated container.',
        },
        {
          k: 'Email verification and reset depend on Resend',
          v: 'Without RESEND_API_KEY and EMAIL_FROM configured, the mailer runs in dry-run mode and newly registered accounts are activated automatically.',
        },
        {
          k: 'Session tokens live in localStorage',
          v: 'Any XSS anywhere could read the token. It is mitigated by CSP and by having no innerHTML in the code, but not eliminated. The full fix is HttpOnly cookies behind a single backend.',
        },
        {
          k: 'No two-factor authentication',
          v: 'Accounts are protected by a password plus attempt lockout; 2FA/TOTP is not implemented yet.',
        },
        {
          k: 'Rate limits weaken if the database is down',
          v: 'Counters fall back to per-instance memory. The site stays up, and the limit gets weaker.',
        },
        {
          k: 'Volumetric attack protection is the host\u2019s',
          v: 'We have no DDoS layer of our own and rely on Vercel. That is acceptable for a hackathon and not enough for a large platform.',
        },
      ],
    },
    foot: 'If you find something this page does not mention, that is our gap, not yours. Tell us and we will add it and fix it.',
  },
};

export default SECURITY_CONTENT;
