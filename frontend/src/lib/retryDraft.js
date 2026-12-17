/**
 * «حاول تاني بالكود ده»: من تسليم قديم (غالبًا WA) نرجّع الطالب لنفس المسألة
 * بنفس الكود ونفس اللغة، بدل ما يفتح المسألة ويلاقي المحرر فاضي ويكتب الحل
 * تاني من الأول.
 *
 * القرار كله في دالة واحدة عشان يبقى مُختبَر: مسار الـAPI بيرجّع كود التسليم
 * ولغته، واللغة لازم تكون واحدة من لغات المحرر وإلا المسودة هتتحفظ تحت مفتاح
 * مش هيتقري.
 */
import { languageKeys } from './languages.js';

export function retryTarget(submission, problem) {
  const slug = String(problem?.slug ?? submission?.problem?.slug ?? '').trim();
  const language = String(submission?.language ?? '').trim().toLowerCase();
  const code = typeof submission?.code === 'string' ? submission.code : '';
  if (!slug || !code.trim() || !languageKeys.includes(language)) return null;
  return {
    slug,
    language,
    code,
    path: `/problem/${encodeURIComponent(slug)}?lang=${language}`,
  };
}

/**
 * اللغة الابتدائية للمحرر: من `?lang=` في الرابط لو معروفة، وإلا الافتراضي.
 * قيم غريبة أو مش من لغات المحرر بتتطنّش بدل ما توقع الصفحة.
 */
export function initialLanguage(search, fallback = 'cpp') {
  const raw = typeof search === 'string' ? search : '';
  let value = '';
  try {
    value = new URLSearchParams(raw).get('lang') ?? '';
  } catch {
    value = '';
  }
  const language = value.trim().toLowerCase();
  return languageKeys.includes(language) ? language : fallback;
}
