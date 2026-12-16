import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { crossedThreshold, formatClock, readPracticeSession, remainingSeconds } from '../lib/practice.js';
import { IconClock } from './Icons';
import { useT } from '../i18n/index.js';
import '../styles/practice.css';

/**
 * شريط صغير فوق صفحة المسألة بيقول للطالب إن فيه محاكاة شغالة والوقت المتبقي
 * فيها، عشان ما ينساش إنه جوه جولة وهو بيحل. بيقرا من التخزين المحلي بس.
 *
 * الوقت بيتحدّث كل ثانية، فالشريط نفسه **مش** منطقة حيّة (role="timer"):
 * لو كان role="status" قارئ الشاشة كان بيعلن «12:34 متبقي» كل ثانية وما
 * يخلّصش. بدله بنعلن مرة واحدة عند ٥ دقايق وعند دقيقة، وده اللي الطالب
 * محتاج يعرفه فعلًا.
 */
const WARN_FIVE_MINUTES = 300;
const WARN_ONE_MINUTE = 60;

export default function PracticeTicker() {
  const t = useT();
  const [session, setSession] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const [announcement, setAnnouncement] = useState('');
  const previousLeft = useRef(null);

  useEffect(() => {
    setSession(readPracticeSession(typeof window === 'undefined' ? null : window.localStorage));
  }, []);

  useEffect(() => {
    if (!session || session.finishedAt) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [session]);

  const left = session && !session.finishedAt ? remainingSeconds(session, now) : null;

  useEffect(() => {
    if (left === null || left <= 0) return;
    const previous = previousLeft.current;
    previousLeft.current = left;
    if (previous === null) return;
    if (crossedThreshold(previous, left, WARN_FIVE_MINUTES)) {
      setAnnouncement(t('فاضل ٥ دقايق في المحاكاة — الوقت المتبقي {time}.', { time: formatClock(left) }));
    } else if (crossedThreshold(previous, left, WARN_ONE_MINUTE)) {
      setAnnouncement(t('فاضل دقيقة واحدة في المحاكاة.'));
    }
  }, [left, t]);

  if (!session || session.finishedAt || left === null || left <= 0) return null;

  return (
    <>
      <div className={'pr-ticker' + (left < WARN_FIVE_MINUTES ? ' is-low' : '')} role="timer" aria-live="off">
        <IconClock width={15} height={15} />
        <span>{t('{time} متبقي في المحاكاة', { time: formatClock(left) })}</span>
        <Link to="/practice">{t('ارجع للمحاكاة')}</Link>
      </div>
      <p className="sr-only" role="status" aria-live="polite">{announcement}</p>
    </>
  );
}
