import { useEffect, useState } from 'react';
import AppShell from '../components/AppShell';
import { AutopsyPanel, CfLabConnectionState, DnaPanel, GraveyardPanel } from '../components/CfLabPanels';
import TeamChemistryPanel from '../components/TeamChemistryPanel';
import {
  getCodeforcesMe, getCfLabAutopsy, getCfLabContests, getCfLabDna, getCfLabGraveyard,
} from '../lib/endpoints.js';
import { useT } from '../i18n/index.js';
import '../styles/cflab.css';

export default function CfLab() {
  const t = useT();
  const [state, setState] = useState('loading');
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState(null);
  const [contestId, setContestId] = useState('');
  const [mode, setMode] = useState('');
  const [report, setReport] = useState(null);
  const [reportState, setReportState] = useState('idle');
  const [scenario, setScenario] = useState('zero_wa_penalty');

  useEffect(() => {
    let active = true;
    setState('loading');
    async function load() {
      try {
        const me = await getCodeforcesMe();
        if (!active) return;
        if (!me?.linked || !me.lastSyncedAt) {
          setState(me?.linked ? 'unsynced' : 'unlinked');
          return;
        }
        const [dna, graveyard, contests] = await Promise.all([
          getCfLabDna(), getCfLabGraveyard(), getCfLabContests(),
        ]);
        if (!active) return;
        setData({ dna, graveyard, contests });
        setContestId(contests.length ? String(contests[0].contestId) : '');
        setMode('');
        setState('ready');
      } catch {
        if (active) setState('error');
      }
    }
    load();
    return () => { active = false; };
  }, [revision]);

  useEffect(() => {
    if (!contestId || state !== 'ready') return undefined;
    let active = true;
    setReport(null);
    setReportState('loading');
    getCfLabAutopsy(contestId, mode).then((result) => {
      if (!active) return;
      setReport(result);
      setReportState('ready');
    }).catch(() => { if (active) setReportState('error'); });
    return () => { active = false; };
  }, [contestId, mode, state]);

  const contest = data?.contests.find((c) => String(c.contestId) === contestId);
  return (
    <AppShell title={t('مختبر Codeforces')} crumb="مختبر Codeforces">
      <div className="page-head">
        <div className="page-head__text">
          <h1 className="page-title">{t('مختبر Codeforces')}</h1>
          <p className="page-sub">{t('افهم أنماط أخطائك وخطط لإعادة الحل وراجع أداءك في المسابقات.')}</p>
        </div>
      </div>
      <div className="cf-lab">
        {state === 'loading' && <p role="status">{t('جاري التحميل…')}</p>}
        {(state === 'unlinked' || state === 'unsynced') && <CfLabConnectionState linked={state === 'unsynced'} t={t} />}
        {state === 'error' && (
          <div className="card cf-lab__empty" role="alert">
            <p>{t('تعذر تحميل تحليلات Codeforces.')}</p>
            <button type="button" className="btn btn--secondary" onClick={() => setRevision((n) => n + 1)}>{t('حاول مرة أخرى')}</button>
          </div>
        )}
        {state === 'ready' && data && (
          <>
            <DnaPanel dna={data.dna} t={t} />
            <GraveyardPanel graveyard={data.graveyard} t={t} />
            <section className="card cf-lab__section">
              <h2>{t('تحليل المسابقة ومحاكي ماذا لو')}</h2>
              {!data.contests.length ? <p className="card__hint">{t('لا توجد مشاركات مسابقات متزامنة بعد.')}</p> : (
                <>
                  <div className="cf-lab__filters">
                    <label>
                      <span>{t('اختر مسابقة Codeforces')}</span>
                      <select value={contestId} onChange={(e) => { setContestId(e.target.value); setMode(''); }}>
                        {data.contests.map((c) => <option key={c.contestId} value={c.contestId}>#{c.contestId} · {c.solvedCount}/{c.submissionCount}</option>)}
                      </select>
                    </label>
                    {contest?.participantTypes.length > 1 && (
                      <label>
                        <span>{t('نوع المشاركة')}</span>
                        <select value={mode || report?.mode || 'CONTESTANT'} onChange={(e) => setMode(e.target.value)}>
                          {contest.participantTypes.map((type) => <option key={type} value={type}>{type}</option>)}
                        </select>
                      </label>
                    )}
                  </div>
                  {reportState === 'loading' && <p role="status">{t('جاري التحميل…')}</p>}
                  {reportState === 'error' && <p role="alert">{t('تعذر تحميل تحليل المسابقة.')}</p>}
                  {reportState === 'ready' && <AutopsyPanel report={report} scenario={scenario} onScenario={setScenario} t={t} />}
                </>
              )}
            </section>
            <TeamChemistryPanel />
          </>
        )}
      </div>
    </AppShell>
  );
}
