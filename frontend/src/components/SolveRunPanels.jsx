import { useEffect, useRef, useState } from 'react';
import { useT } from '../i18n/index.js';
import { IconCheck } from './Icons';

/** زرار نسخ بخطوة واحدة: «نسخ» ← «تم النسخ ✓» لثانيتين. */
export function CopyButton({ text, className = '', label = null, doneLabel = null }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(String(text ?? ''));
    } catch {
      // متصفح قديم أو صفحة غير آمنة: نسخة احتياطية بـ textarea مؤقتة
      const area = document.createElement('textarea');
      area.value = String(text ?? '');
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      try {
        document.execCommand('copy');
      } catch {
        /* ignore */
      }
      document.body.removeChild(area);
    }
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1800);
  };

  return (
    <button type="button" className={`copy-btn ${copied ? 'copy-btn--done' : ''} ${className}`.trim()} onClick={copy}>
      {copied ? doneLabel ?? t('تم النسخ ✓') : label ?? t('نسخ')}
    </button>
  );
}

const CASE_LABEL = {
  pass: 'نجحت',
  ran: 'اتشغل بنجاح',
  wrong_answer: 'إجابة غلط',
  time_limit: 'تجاوز الوقت',
  memory_limit: 'تجاوز الذاكرة',
  runtime_error: 'خطأ تنفيذ',
  internal_error: 'خطأ في المحرّك',
};

const isGood = (status) => status === 'pass' || status === 'ran';

function Block({ label, text, tone }) {
  const t = useT();
  return (
    <div className={`runcase__block ${tone ? `runcase__block--${tone}` : ''}`}>
      <div className="runcase__label">{label}</div>
      <pre dir="ltr">{text === '' ? t('مفيش مخرجات') : text}</pre>
    </div>
  );
}

/** نتيجة تجربة الكود: كارت لكل حالة (عينة أو مدخل مخصص) بالزمن والذاكرة والمقارنة. */
export function RunResult({ result }) {
  const t = useT();
  if (!result) return null;

  if (result.verdict === 'CE') {
    return (
      <div className="runres">
        <div className="runres__summary runres__summary--bad">{t('خطأ ترجمة')}</div>
        <pre className="runcase__compile" dir="ltr">{result.compile_output}</pre>
      </div>
    );
  }

  const custom = result.mode === 'custom';
  const allGood = result.cases.length > 0 && result.cases.every((c) => isGood(c.status));

  return (
    <div className="runres">
      <div className={`runres__summary ${allGood ? 'runres__summary--ok' : 'runres__summary--bad'}`}>
        {allGood && <IconCheck width={15} height={15} />}
        {custom
          ? t(CASE_LABEL[result.cases[0]?.status] ?? 'خطأ في المحرّك')
          : t('{p} من {n} عينات نجحت', { p: result.passed, n: result.total })}
        <span className="runres__meta num">
          {Number.isFinite(result.runtime_ms) ? `${result.runtime_ms}ms` : ''}
          {Number.isFinite(result.memory_kb) ? ` · ${(result.memory_kb / 1024).toFixed(1)}MB` : ''}
        </span>
      </div>
      {result.cases.map((c, i) => {
        const good = isGood(c.status);
        return (
          <div className={`runcase ${good ? 'runcase--ok' : 'runcase--bad'}`} key={c.ordinal ?? i}>
            <div className="runcase__head">
              <span className="runcase__title">
                {custom ? t('مدخل مخصص') : t('العينة #{n}', { n: i + 1 })}
              </span>
              <span className={`runcase__pill ${good ? 'runcase__pill--ok' : 'runcase__pill--bad'}`}>
                {t(CASE_LABEL[c.status] ?? 'خطأ في المحرّك')}
              </span>
              <span className="runcase__stat num">
                {Number.isFinite(c.time_ms) ? `${c.time_ms}ms` : '—'}
                {Number.isFinite(c.memory_kb) && c.memory_kb > 0 ? ` · ${(c.memory_kb / 1024).toFixed(1)}MB` : ''}
              </span>
            </div>
            {(!good || custom) && (
              <div className="runcase__grid">
                <Block label={t('مدخل (stdin)')} text={c.input_preview} />
                <Block label={t('مخرجات برنامجك')} text={c.stdout_preview} tone={good ? undefined : 'bad'} />
                {!custom && <Block label={t('المتوقع')} text={c.expected_preview ?? ''} tone="ok" />}
              </div>
            )}
            {c.stderr_preview && (
              <div className="runcase__grid runcase__grid--one">
                <Block label={t('أخطاء البرنامج (stderr)')} text={c.stderr_preview} tone="bad" />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
