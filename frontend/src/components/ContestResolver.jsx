import { useCallback, useEffect, useMemo, useState } from 'react';
import { LayoutGroup, motion, useReducedMotion } from 'motion/react';
import { useLanguage } from '../i18n/index.js';
import english, { arabic } from '../i18n/dict/resolver.js';
import { resolverStandings } from '../lib/contestResolverState.js';
import '../styles/contest-resolver.css';

/** Present a completed Resolver payload, one reveal at a time. */
export default function ContestResolver({ payload, onClose }) {
  const language = useLanguage();
  const labels = language === 'ar' ? arabic : english;
  const label = (key) => labels['resolver.' + key];
  const reduceMotion = useReducedMotion();
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const total = payload.revealEvents.length;
  const rows = useMemo(() => resolverStandings(payload, step), [payload, step]);
  const codes = Object.keys(payload.initialStandings[0]?.cells ?? {});
  const next = payload.revealEvents[step];
  const last = payload.revealEvents[step - 1];
  const activeKey = next?.participantKey ?? last?.participantKey;

  useEffect(() => {
    setStep(0);
    setPlaying(false);
  }, [payload]);

  const advance = useCallback(() => {
    setStep((n) => Math.min(total, n + 1));
  }, [total]);

  useEffect(() => {
    if (!playing || step >= total) return undefined;
    const timer = setTimeout(() => {
      advance();
      if (step + 1 >= total) setPlaying(false);
    }, (reduceMotion ? 800 : 1400) / speed);
    return () => clearTimeout(timer);
  }, [playing, step, total, speed, advance, reduceMotion]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.repeat || event.target?.closest?.('button, input, select, textarea, [contenteditable]')) return;
      if ((event.code === 'Space' || event.key === 'ArrowRight') && step < total) {
        event.preventDefault();
        setPlaying(false);
        advance();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [advance, step, total]);

  const reset = () => { setPlaying(false); setStep(0); };
  const skip = () => { setPlaying(false); setStep(total); };
  return (
    <section className="card contest-resolver" aria-label={label('title')}>
      <header className="contest-resolver__head">
        <div><h2>{label('title')}</h2><p>{payload.contest.title}</p></div>
        {onClose && <button type="button" className="btn btn--ghost" onClick={onClose}>{label('close')}</button>}
      </header>
      <div className="contest-resolver__controls">
        <button type="button" className="btn btn--primary" disabled={step >= total}
          onClick={() => { setPlaying(false); advance(); }}>{label('next')}</button>
        <button type="button" className="btn btn--secondary" disabled={step >= total}
          onClick={() => setPlaying((value) => !value)}>{label(playing ? 'pause' : 'play')}</button>
        <button type="button" className="btn btn--ghost"
          onClick={() => setSpeed((value) => value === 1 ? 2 : 1)}>{label('speed')}: {speed}x</button>
        <button type="button" className="btn btn--ghost" onClick={reset}>{label('reset')}</button>
        <button type="button" className="btn btn--ghost" onClick={skip}>{label('skip')}</button>
        <span className="num" aria-live="polite">{step} / {total}</span>
      </div>
      <div className="table-wrap">
        <LayoutGroup>
          <table className="table scoreboard">
            <thead><tr>
              <th>#</th><th>{label('team')}</th><th>{label('solved')}</th><th>{label('penalty')}</th>
              {codes.map((code) => <th key={code}>{code}</th>)}
            </tr></thead>
            <tbody>
              {rows.map((row) => (
                <motion.tr key={row.key} layout={reduceMotion ? false : 'position'}
                  className={row.key === activeKey ? 'contest-resolver__active' : ''}>
                  <td className="num">{row.rank}</td><th scope="row">{row.displayName}</th>
                  <td className="num">{row.solved}</td><td className="num">{row.penalty}</td>
                  {codes.map((code) => {
                    const cell = row.cells[code] ?? { status: 'untried', attempts: 0 };
                    const revealed = last?.participantKey === row.key && String(last.problemIndex) === code;
                    const kind = cell.status === 'solved' ? 'ac' : cell.status === 'tried' ? 'wa' : 'empty';
                    return (
                      <td key={code}>
                        <span className={'contest-resolver__cell contest-resolver__cell--' +
                          (cell.frozenAttempts ? 'frozen' : kind) + (revealed ? ' contest-resolver__revealed' : '')}>
                          {cell.frozenAttempts ? '? (' + cell.frozenAttempts + ')' :
                            cell.status === 'solved' ? cell.time : cell.status === 'tried' ? '−' + cell.attempts : '—'}
                        </span>
                      </td>
                    );
                  })}
                </motion.tr>
              ))}
            </tbody>
          </table>
        </LayoutGroup>
      </div>
      {step >= total && (
        <section className="contest-resolver__podium">
          <h3>{label('podium')}</h3>
          <ol>{rows.slice(0, 3).map((row) => <li key={row.key}>{row.displayName} · {row.solved} / {row.penalty}</li>)}</ol>
        </section>
      )}
    </section>
  );
}
