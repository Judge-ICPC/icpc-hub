/**
 * مسودات الكود على الجهاز: مسودة لكل (مسألة، لغة) في localStorage.
 * مفيش أي حاجة بتروح للسيرفر — الكود ملكك لحد ما تسلّمه.
 */
const PREFIX = 'icpc.draft.';

const keyOf = (slug, language) => `${PREFIX}${slug}.${language}`;

function store() {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function loadDraft(slug, language) {
  const s = store();
  if (!s || !slug) return null;
  try {
    const raw = s.getItem(keyOf(slug, language));
    return typeof raw === 'string' && raw.length > 0 ? raw : null;
  } catch {
    return null;
  }
}

/** بيحفظ المسودة، أو بيمسحها لو بقت مطابقة للكود الابتدائي. */
export function saveDraft(slug, language, code, starter = '') {
  const s = store();
  if (!s || !slug) return false;
  try {
    if (!code || code === starter) s.removeItem(keyOf(slug, language));
    else s.setItem(keyOf(slug, language), code);
    return true;
  } catch {
    return false; // التخزين ممتلي أو مقفول — الكود لسه في المحرر
  }
}

export function clearDraft(slug, language) {
  const s = store();
  if (!s || !slug) return;
  try {
    s.removeItem(keyOf(slug, language));
  } catch {
    /* ignore */
  }
}
