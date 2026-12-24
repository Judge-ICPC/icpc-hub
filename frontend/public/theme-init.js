// Runs synchronously in <head> before first paint to prevent theme or RTL/LTR flash.
// Light mode ("light") is the platform default; dark mode applies only when explicitly chosen.
(function () {
  try {
    var root = document.documentElement;
    var storedTheme = window.localStorage.getItem('icpc.theme');
    var theme = storedTheme === 'dark' ? 'dark' : 'light';
    root.setAttribute('data-theme', theme);
    var metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#06090E' : '#F5F7FA');
    }
    // Sync language from localStorage (primary store in src/i18n/index.js) with sessionStorage fallback.
    var storedLang =
      window.localStorage.getItem('icpc.lang') || window.sessionStorage.getItem('icpc.lang');
    if (storedLang === 'en') {
      root.lang = 'en';
      root.dir = 'ltr';
    }
  } catch (e) {
    /* Storage restricted: keep static light + RTL defaults on <html> */
  }
})();
