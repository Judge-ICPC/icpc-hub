import { useCallback, useEffect, useState } from 'react';
import { useLanguage } from '../i18n/index.js';
import english, { arabic } from '../i18n/dict/chemistry.js';
import { getTeamChemistry, setTeamChemistryOptIn } from '../lib/endpoints.js';
import { safeHref } from '../lib/safeHref.js';
import '../styles/chemistry.css';

const PILLARS = ['implementation', 'graphs_ds', 'dp_greedy', 'math_geo'];
const CF_PROFILE = 'https://codeforces.com/profile/';

function fillClass(score) {
  if (score >= 60) return '';
  if (score >= 35) return ' chemistry__fill--mid';
  return ' chemistry__fill--weak';
}

/**
 * قسم Team Chemistry في CF Lab: تبديل opt-in صريح، ملف الأعمدة
 * الأربعة بتاعي، شركاء متوافقين مرتبين بدرجة التكامل، وثلاثيات
 * متوازنة مقترحة. الرد من السيرفر عام بس (handle/rating/rank).
 */
export default function TeamChemistryPanel() {
  const lang = useLanguage();
  const labels = lang === 'ar' ? arabic : english;
  const label = (key) => labels[key] ?? english[key] ?? key;

  const [state, setState] = useState('loading'); // loading | ready | not-linked | error
  const [data, setData] = useState(null);
  const [optIn, setOptIn] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const report = await getTeamChemistry();
      setData(report);
      setOptIn(Boolean(report?.me?.openForTeam));
      setState('ready');
    } catch (err) {
      setState(err?.status === 404 ? 'not-linked' : 'error');
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const toggleOptIn = async () => {
    setSaving(true);
    try {
      const next = !optIn;
      const result = await setTeamChemistryOptIn(next);
      setOptIn(Boolean(result?.openForTeam ?? next));
      setData((prev) => (prev ? { ...prev, me: { ...prev.me, openForTeam: Boolean(result?.openForTeam ?? next) } } : prev));
    } catch {
      setState('error');
    } finally {
      setSaving(false);
    }
  };

  const pillarLabel = (pillar) => label(`chemistry.pillar.${pillar}`);
  const partners = data?.partners ?? [];
  const trios = data?.trios ?? [];

  return (
    <section className="card cf-lab__section" aria-label={label('chemistry.title')}>
      <h2>{label('chemistry.title')}</h2>
      <p className="card__hint">{label('chemistry.subtitle')}</p>

      {state === 'loading' && <p role="status">{label('chemistry.loading')}</p>}
      {state === 'not-linked' && <p role="status">{label('chemistry.notLinked')}</p>}
      {state === 'error' && <p role="alert">{label('chemistry.loadError')}</p>}

      {state === 'ready' && data && (
        <>
          <div className="chemistry__optin">
            <button
              type="button"
              className={`btn btn--sm ${optIn ? 'btn--primary' : 'btn--secondary'}`}
              aria-pressed={optIn}
              onClick={toggleOptIn}
              disabled={saving}
            >
              {optIn ? label('chemistry.optInOn') : label('chemistry.optInOff')}
            </button>
            <span>{label('chemistry.optIn')}</span>
          </div>

          <h3 style={{ marginTop: 16 }}>{label('chemistry.mine')}</h3>
          <p className="card__hint">
            {data.me?.handle ? (
              <a className="chemistry__handle" href={safeHref(CF_PROFILE + encodeURIComponent(data.me.handle))} target="_blank" rel="noreferrer">
                @{data.me.handle}
              </a>
            ) : null}
            {data.me?.rating != null ? ` · ${label('chemistry.rating')} ${data.me.rating}` : ''}
            {data.me?.rank ? ` · ${data.me.rank}` : ''}
          </p>
          <p className="card__hint">{label('chemistry.solvedProfile')}</p>
          <div className="chemistry__pillars">
            {PILLARS.map((pillar) => {
              const score = data.me?.pillars?.[pillar] ?? 0;
              return (
                <div key={pillar} className="chemistry__pillar-row">
                  <span>{pillarLabel(pillar)}</span>
                  <span className="chemistry__track" aria-hidden="true">
                    <span className={`chemistry__fill${fillClass(score)}`} style={{ width: `${score}%` }} />
                  </span>
                  <span className="num">{score}</span>
                </div>
              );
            })}
          </div>

          <h3 style={{ marginTop: 18 }}>{label('chemistry.partners')}</h3>
          {partners.length === 0 ? (
            <p className="card__hint">{label('chemistry.noPartners')}</p>
          ) : (
            <div className="chemistry__partners">
              {partners.map((p) => (
                <article key={p.handle} className="chemistry__partner">
                  <div className="chemistry__partner-head">
                    <a className="chemistry__handle" href={safeHref(CF_PROFILE + encodeURIComponent(p.handle))} target="_blank" rel="noreferrer">
                      @{p.handle}
                    </a>
                    <span className="badge badge--muted">
                      {label('chemistry.score')}: {p.complementarityScore}
                    </span>
                    <span className="chemistry__meta">
                      {p.rating != null ? `${label('chemistry.rating')} ${p.rating}` : ''}
                      {p.rank ? ` · ${p.rank}` : ''}
                    </span>
                  </div>
                  {(p.topStrengths ?? []).length > 0 && (
                    <div className="chemistry__chips">
                      <span className="chemistry__meta">{label('chemistry.strengths')}:</span>
                      {(p.topStrengths ?? []).map((s) => (
                        <span key={s} className="badge badge--muted">{pillarLabel(s)}</span>
                      ))}
                    </div>
                  )}
                  {(p.coveredGaps ?? []).length > 0 && (
                    <div className="chemistry__chips">
                      <span className="chemistry__meta">{label('chemistry.covers')}:</span>
                      {(p.coveredGaps ?? []).map((g) => (
                        <span key={g} className="badge badge--easy">{pillarLabel(g)}</span>
                      ))}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}

          {trios.length > 0 && (
            <>
              <h3 style={{ marginTop: 18 }}>{label('chemistry.trios')}</h3>
              {trios.map((trio, i) => (
                <article key={`${trio.handles.join('+')}-${i}`} className="chemistry__trio">
                  <div className="chemistry__partner-head">
                    {(trio.handles ?? []).map((h) => (
                      <a key={h} className="chemistry__handle" href={safeHref(CF_PROFILE + encodeURIComponent(h))} target="_blank" rel="noreferrer">
                        @{h}
                      </a>
                    ))}
                    <span className="badge badge--muted">
                      {label('chemistry.trioScore')}: {trio.score}
                    </span>
                  </div>
                  <div className="chemistry__pillars">
                    {PILLARS.map((pillar) => {
                      const score = trio.coverage?.[pillar] ?? 0;
                      return (
                        <div key={pillar} className="chemistry__pillar-row">
                          <span>{pillarLabel(pillar)}</span>
                          <span className="chemistry__track" aria-hidden="true">
                            <span className={`chemistry__fill${fillClass(score)}`} style={{ width: `${score}%` }} />
                          </span>
                          <span className="num">{score}</span>
                        </div>
                      );
                    })}
                  </div>
                </article>
              ))}
            </>
          )}
        </>
      )}
    </section>
  );
}
