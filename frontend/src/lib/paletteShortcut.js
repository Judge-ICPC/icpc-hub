/**
 * يكتشف اختصار فتح لوحة البحث السريع:
 *   • Ctrl+K / ⌘K بأي لغة كيبورد (الكيبورد العربي بيبعت e.key='ن' لكن e.code='KeyK').
 *   • مفتاح `/` خارج حقول الإدخال والمحرر (اختصار سريع لا يعترضه Chrome).
 */
export function isEditableTarget(target) {
  if (!target || typeof target !== 'object') return false;
  const tag = String(target.tagName ?? '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  if (typeof target.closest === 'function' && target.closest('[contenteditable="true"], .cm-editor')) {
    return true;
  }
  return false;
}

export function isPaletteShortcut(e) {
  if (!e || e.altKey) return false;
  const isK = e.code === 'KeyK' || String(e.key ?? '').toLowerCase() === 'k';
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && isK) {
    return true;
  }
  if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.key === '/' && !isEditableTarget(e.target)) {
    return true;
  }
  return false;
}
