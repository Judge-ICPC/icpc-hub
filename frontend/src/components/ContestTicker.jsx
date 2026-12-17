import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listContests } from '../lib/endpoints.js';
import { contestTicker, tickerClock, tickerIsLow } from '../lib/contestTicker.js';
import { IconClock } from './Icons';
import { useT } from '../i18n/index.js';

/**
 * مؤقت المسابقة في الشريط العلوي.
 *
 * بيظهر بس لو فيه مسابقة شغالة دلوقتي، أو مسابقة هتبدأ خلال ٢٤ ساعة — غير
 * كده بيسيب الشريط فاضي. الضغط عليه بيروح لصفحة المسابقات.
 *
 * البيانات بتتحمّل مرة كل ٥ دقايق في الذاكرة (مش مع كل صفحة)، والفشل صامت:
 * لو الـAPI وقع الشريط ما بيظهرش، مش بيقعد يبلّغ عن خطأ في كل صفحة.
 */
const CACHE_TTL_MS = 5 * 60 * 1000;
let cache = { at: 0, items: [] };
let inFlight = null;

async function loadContests() {
  if (cache.items.length && Date.now() - cache.at < CACHE_TTL_MS) return cache.items;
  // طلب واحد مشترك: الشريط بيتعمله mount مرتين في بعض الحالات (StrictMode)،
  // ومن غير ده كل mount بيبعت نداء لوحده.
  if (inFlight) return inFlight;
  inFlight = listContests()
    .then((data) => {
      const items = Array.isArray(data?.items) ? data.items : [];
      cache = { at: Date.now(), items };
      return items;
    })
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

export default function ContestTicker() {
  const t = useT();
  const [contests, setContests] = useState(() => cache.items);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let alive = true;
    loadContests()
      .then((items) => {
        if (alive) setContests(items);
      })
      .catch(() => {
        /* الشريط رفاهية — الفشل ما بيمنعش أي حاجة في الصفحة */
      });
    return () => {
      alive = false;
    };
  }, []);

  const ticker = contestTicker({ contests, now });
  const key = ticker ? `${ticker.state}:${ticker.id}` : '';

  useEffect(() => {
    if (!key) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [key]);

  if (!ticker) return null;

  return (
    <Link
      to="/contest"
      className={'topbar__ticker' + (ticker.state === 'running' && tickerIsLow(ticker) ? ' is-low' : '')}
      title={ticker.title ? `${ticker.title} — ${t('المسابقات')}` : t('المسابقات')}
    >
      <IconClock width={14} height={14} />
      <span className="num" dir="ltr">
        {tickerClock(ticker.secondsLeft)}
      </span>
      <span className="topbar__ticker-label">
        {ticker.state === 'running' ? t('فاضل في المسابقة') : t('بتبدأ بعد')}
      </span>
    </Link>
  );
}
