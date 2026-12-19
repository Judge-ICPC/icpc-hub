// اختبارات القاموس الإنجليزي: بنثبّت اللغة على إنجليزي قبل ما i18n يتحمّل.
// العربي هو الافتراضي في التطبيق، بس الملف ده بيختبر واجهة الإنجليزي.
globalThis.localStorage = {
  getItem: (key) => (key === 'icpc.lang' ? 'en' : null),
  setItem() {},
  removeItem() {},
};
