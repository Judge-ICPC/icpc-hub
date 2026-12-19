import { useMemo, useState } from 'react';
import { useLanguage } from '../i18n/index.js';
import english, { arabic } from '../i18n/dict/cpLinter.js';
import { lintCompetitiveCode } from '../lib/cpCodeLinter.js';
import '../styles/cp-linter.css';

/**
 * بانل «فحص أخطاء ما قبل التسليم»: بيفحص كود المحرر الحالي في
 * المتصفح (cpCodeLinter) ويعرض أفخاخ TLE/WA الشائعة بسطرها
 * واقتراح إصلاح من سطر واحد. قابل للطي، والملخص ظاهر دايمًا.
 */
export default function PreSubmitLinter({ code, language }) {
  const lang = useLanguage();
  const labels = lang === 'ar' ? arabic : english;
  const label = (key, vars) => {
    let text = labels[key] ?? english[key] ?? key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) text = text.replace(`{${k}}`, String(v));
    }
    return text;
  };
  const [open, setOpen] = useState(false);

  const { findings, stats } = useMemo(
    () => lintCompetitiveCode(code, language),
    [code, language],
  );
  const total = findings.length;

  const ruleText = (f, kind) =>
    labels[`cpLinter.rule.${f.rule}.${kind}`] ?? english[`cpLinter.rule.${f.rule}.${kind}`] ?? f[kind];

  return (
    <section className="cp-linter" aria-label={label('cpLinter.title')}>
      <button
        type="button"
        className="cp-linter__head"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span>{label('cpLinter.title')}</span>
        <span className={`badge ${stats.highCount ? 'badge--danger' : stats.mediumCount ? 'badge--warn' : 'badge--muted'}`}>
          {total}
        </span>
        <span aria-hidden="true">{open ? '▾' : '▸'}</span>
      </button>

      {open && (
        <>
          {total === 0 ? (
            <p className="cp-linter__note">{label('cpLinter.empty')}</p>
          ) : (
            <ul className="cp-linter__list">
              {findings.map((f, i) => (
                <li key={`${f.rule}-${f.line}-${i}`} className="cp-linter__finding">
                  <div className="cp-linter__finding-head">
                    <span className={`cp-linter__badge cp-linter__badge--${f.severity}`}>
                      {label(`cpLinter.${f.severity}`)}
                    </span>
                    <span className="cp-linter__line num">{label('cpLinter.line', { n: f.line })}</span>
                  </div>
                  <p className="cp-linter__message">{ruleText(f, 'message')}</p>
                  <p className="cp-linter__fix">
                    <strong>{label('cpLinter.fix')}:</strong> {ruleText(f, 'suggestion')}
                  </p>
                </li>
              ))}
            </ul>
          )}
          {stats.truncated && <p className="cp-linter__note">{label('cpLinter.truncated')}</p>}
        </>
      )}
    </section>
  );
}
