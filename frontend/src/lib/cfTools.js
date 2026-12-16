/**
 * أدوات مساعدة لمركز الأدوات وتكامل Codeforces العميق.
 * مفصولة هنا عشان تتختبر بـ unit tests من غير DOM.
 */

const RANK_TONES = new Map([
  ['legendary grandmaster', 'gm'],
  ['international grandmaster', 'gm'],
  ['grandmaster', 'gm'],
  ['international master', 'master'],
  ['master', 'master'],
  ['candidate master', 'cm'],
  ['expert', 'expert'],
  ['specialist', 'specialist'],
  ['pupil', 'pupil'],
  ['newbie', 'newbie'],
]);

export function cfRankTone(rank) {
  const clean = String(rank ?? '').trim().toLowerCase();
  return RANK_TONES.get(clean) ?? 'unrated';
}

export function sanitizeOrigin(origin) {
  try {
    const u = new URL(String(origin || ''));
    if (u.protocol === 'http:' || u.protocol === 'https:') {
      return u.origin;
    }
  } catch {
    // fallback below
  }
  return 'https://icpc-hub.vercel.app';
}

/**
 * Bookmarklet بيفتح الصفحة الحالية على Codeforces جوه ICPC Hub بضغطة واحدة
 * من غير كوكيز أو سحب DOM أو إضافات متصفح.
 */
export function buildBookmarkletHref(origin = 'https://icpc-hub.vercel.app') {
  const base = sanitizeOrigin(origin);
  const script = `(function(){var u=location.href,o=${JSON.stringify(base)},m=u.match(/codeforces\\.com\\/(?:contest|gym)\\/(\\d+)/i)||u.match(/codeforces\\.com\\/problemset\\/problem\\/(\\d+)/i);if(m){window.open(o+'/cf-postmortem?contestId='+m[1],'_blank','noopener,noreferrer');return;}var p=u.match(/codeforces\\.com\\/(?:profile|submissions)\\/([A-Za-z0-9_.-]+)/i);if(p){window.open(o+'/tools?handle='+encodeURIComponent(p[1]),'_blank','noopener,noreferrer');return;}window.open(o+'/tools','_blank','noopener,noreferrer');})();`;
  return `javascript:${encodeURI(script)}`;
}

export function buildDnaSummaryText(dna) {
  if (!dna?.user?.handle) return '';
  const u = dna.user;
  const st = dna.stats ?? {};
  const lines = [
    `ICPC Hub · CF DNA (@${u.handle})`,
    `Rating: ${u.rating ?? 'Unrated'} (Max: ${u.maxRating ?? '—'} · ${u.rank || 'unrated'})`,
    `Solved (recent window): ${st.uniqueSolved ?? 0} · Acceptance: ${st.acceptanceRate ?? 0}% · Streak: ${st.activeStreakDays ?? 0}d`,
  ];
  if (Array.isArray(dna.weakTopics) && dna.weakTopics.length) {
    lines.push(`Priority topics: ${dna.weakTopics.map((w) => `${w.topic} (${w.solved}/${w.attempted})`).join(', ')}`);
  }
  if (Array.isArray(dna.missedUpsolves) && dna.missedUpsolves.length) {
    lines.push('Missed upsolves:');
    for (const m of dna.missedUpsolves.slice(0, 5)) {
      lines.push(`- ${m.contestId}${m.index} ${m.name} (${m.attempts} tries · ${m.url})`);
    }
  }
  if (Array.isArray(dna.recommendedBankProblems) && dna.recommendedBankProblems.length) {
    lines.push('ICPC Hub recommended bank problems:');
    for (const p of dna.recommendedBankProblems) {
      lines.push(`- ${p.title_en || p.title} [${p.topic} · ${p.difficulty}]`);
    }
  }
  return lines.join('\n');
}
