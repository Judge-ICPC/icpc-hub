/**
 * رسايل السيرفر — بتتولد عربي في backend/src وبتوصل للواجهة زي ما هي،
 * والصفحات بتعرضها عبر t(). من غير المجموعة دي بتطلع عربي في واجهة إنجليزي.
 *
 * المجموعة بتحمّل مع طبقة الهيكل لأن أي صفحة ممكن تستقبل أي رسالة منهم.
 * الاختبار i18n-coverage.test.mjs بيقرا رسايل الـbackend نفسه ويتأكد إن
 * كل رسالة ليها ترجمة هنا.
 */
export default {
  'الدور لازم يكون student أو coach': 'Role must be student or coach',
  'تغيير الدور مش من هنا — اطلب دور مدرب من ملفك، والأدمن هو اللي يوافق.': 'The role is not changed here — request the coach role from your profile, and an admin approves it.',
  'المسار ده مش موجود': 'That path does not exist',
  'مش موجود': 'Not found',
  'الطلب مش صالح': 'The request is not valid',
  'حصل خطأ في السيرفر': 'A server error occurred',
  'خدمة البيانات مش متاحة دلوقتي، جرّب تاني بعد شوية':
    'The data service is unavailable right now, try again in a moment',
  // مهلة على الداتابيز (503 upstream_timeout) — غير «مش متاحة»: البطء مش وقوع.
  'خدمة البيانات بطيئة دلوقتي، جرّب تاني بعد شوية':
    'The data service is slow right now, try again in a moment',
  'الطلبات لازم تكون على HTTPS': 'Requests must use HTTPS',
  'لازم application/json': 'application/json is required',

  'كلمة المرور مطلوبة لتأكيد الحذف.': 'Your password is required to confirm deletion.',
  'مش قادرين نتأكد من الإيميل، سجّل الدخول تاني وجرّب.':
    "We couldn't verify the email — sign in again and retry.",
  'لو الإيميل ده محتاج تأكيد، رسالة جديدة في الطريق.':
    'If this email needs confirmation, a new message is on its way.',
  'الحساب ده مسجّل بحساب خارجي ومالوش كلمة مرور بعد — استخدم "نسيت كلمة المرور" لتعيين كلمة مرور أولًا ثم احذف الحساب.':
    'This account signs in with an external provider and has no password yet — use "Forgot password" to set one, then delete the account.',
  'الدور مش معروف': 'Unknown role',
  'مفيش حاجة تتعدّل': 'Nothing to update',
  'وقت النهاية لازم يكون بعد وقت البداية': 'The end time must be after the start time',
  'shared لازم يكون true أو false': 'shared must be true or false',
  'الـ handle غير صالح': 'That handle is not valid',
  'مفيش طالب بالـ handle ده': 'No student with that handle',

  'الحل بيظهر بعد ما تحل المسألة': 'The solution appears after you solve the problem',
  'الحل بيموت أثناء التشغيل. الأسباب الشائعة: فهرس بره الحدود، قسمة على صفر، أو قراءة بعد نهاية المدخلات.':
    'The solution crashes while running. Common causes: an index out of bounds, division by zero, or reading past the end of the input.',
  'الكود مش بيتصرّف. اقرأ رسالة المترجم من أول سطر، عادةً الخطأ الحقيقي هو الأول.':
    'The code does not compile. Read the compiler message from the first line — the real error is usually the first one.',
  'محتاج تحديد الموضوع': 'A topic is required',
  'المصادر مش متاحة دلوقتي': 'Resources are unavailable right now',
  'لازم تحدد submission_id': 'submission_id is required',
  'لازم تحدد submission_id بصيغة UUID صحيحة': 'submission_id must be a valid UUID',
  'اختر عملية صالحة في ستوديو Codeforces API': 'Select a valid action in Codeforces API Studio',
  'التسليم اتسجل وجاري التصحيح': 'The submission is recorded and being judged',
  'مراجعة الكود مش متاحة دلوقتي — جرّب تاني بعد شوية.':
    'Code review is not available right now — try again in a moment.',

  // مسح الفريق (DELETE /api/teams/:id و DELETE /api/admin/teams/:id).
  'الفريق مش موجود': 'That team does not exist',
  'مسح الفريق لصاحب الفريق أو الأدمن بس': 'Only the team owner or an admin can delete a team',
  'أدمن بس': 'Admins only',
  'اكتب اسم الفريق في confirm عشان نتأكد إنك قاصد':
    'Type the team name in confirm so we know you mean it',
};
