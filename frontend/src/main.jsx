import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import ErrorBoundary from './components/ErrorBoundary';
import { initMonitoring } from './lib/monitoring.js';
import { registerServiceWorker } from './lib/pwa.js';
import { prefetchPages } from './lib/prefetch.js';
import { getLanguage, loadDictionary, needsEnglishDict } from './i18n/index.js';
import './styles/global.css';
import './styles/motion-polish.css';

// الرصد قبل أول رندر: أي خطأ من أول لحظة بيتسجّل. لو مفيش DSN بيرجع false
// والواجهة بتكمل عادي.
initMonitoring();

// قاموس الترجمة بيتطلب فورًا مع باقي الحزم (مش بعد الرندر)، والرندر بيستناه
// لو الواجهة إنجليزي. اللي بيستخدم عربي مابيطلبوش خالص.
const startApp = () => {
  ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
      <BrowserRouter>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </BrowserRouter>
    </React.StrictMode>,
  );
};

if (needsEnglishDict(getLanguage())) loadDictionary().finally(startApp);
else startApp();

// الـ service worker بعد ما الصفحة تخلص تحميل، عشان مايزاحمش أول رسم:
// بيكاش هيكل التطبيق والمسائل اللي بتتفتح، فالمنصة تفضل مقروءة لو النت قطع
// في القاعة. في التطوير بيتسجّل صامت (pwa.js بيرجّع null) عشان الكاش مايكسرش
// التحديث السريع.
if (typeof window !== 'undefined') {
  const start = () => {
    registerServiceWorker();
    // تسخين حزم الصفحات في وقت الفراغ: الـ service worker بيكاش أي ملف بيتطلب،
    // فبعد أول زيارة أونلاين الصفحات الأساسية كلها بتشتغل أوفلاين.
    const warm = () => prefetchPages();
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(warm, { timeout: 9000 });
    else setTimeout(warm, 6000);
  };
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
}
