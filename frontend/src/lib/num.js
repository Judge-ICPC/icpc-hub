/**
 * رقم بفواصل الآلاف زي اللاندنج والدخول (1,028 مش 1028).
 * الأرقام اللاتينية متعارف عليها في الواجهة المصرية، والفاصلة بتفرق في الأرقام الكبيرة.
 */
export function fmtNum(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n.toLocaleString('en-US') : '—';
}
