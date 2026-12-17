/**
 * عزل القطع اللاتينية جوه نص عربي.
 *
 * البيان العربي فيه أمثلة زي «مثال: [2, 3, 1] و [1] → YES». المتصفح بيرتّب
 * السطر كله من اليمين للشمال، فالأقواس والأسهم بتيجي في النص مكان غلط
 * («2, 3, 1] و1] YES →») — الطالب يقرا مصفوفة مش موجودة.
 *
 * الحل القياسي: نلف كل قطعة غير عربية فيها حروف لاتينية أو أقواس في <bdi>
 * (عزل اتجاهي)، فيفضل ترتيبها الداخلي صح جوه السطر العربي. القطع اللي مش
 * محتاجة عزل (مسافات، ترقيم، أرقام لوحدها) بتفضل زي ما هي عشان الترقيم
 * العربي ما يتغيّرش شكله.
 */

const NON_ARABIC_RUN = /[^\u0600-\u06FF]+/g;
// حروف لاتينية أو أقواس أو رموز مقارنة/حساب. الرموز لازمة: «1 ≤ الوزن ≤ 1,000»
// فيها أرقام ورموز بس، ومن غير عزل المتصفح بيحط 1,000 في مكان 1.
const NEEDS_ISOLATION = /[A-Za-z[\]{}<>≤≥=+*/^%→←]/;

/**
 * @param {string} text
 * @returns {{text:string, bidi:boolean}[]} قطع بالترتيب؛ bidi=true يعني اعزلها
 */
export function splitBidiRuns(text) {
  const value = typeof text === 'string' ? text : '';
  if (!value) return [];
  const out = [];
  let last = 0;
  for (const match of value.matchAll(NON_ARABIC_RUN)) {
    const chunk = match[0];
    // مسافات/ترقيم/أرقام لوحدها مش محتاجة عزل — سيبها في مكانها.
    if (!NEEDS_ISOLATION.test(chunk)) continue;
    if (match.index > last) out.push({ text: value.slice(last, match.index), bidi: false });
    out.push({ text: chunk, bidi: true });
    last = match.index + chunk.length;
  }
  if (last < value.length) out.push({ text: value.slice(last), bidi: false });
  return out;
}
