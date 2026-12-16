import { useState } from 'react';
import { useT } from '../i18n/index.js';

const FEATURED_SPONSORS = [
  {
    name: 'TryHackMe',
    logo: 'https://icpc.batu.study/assets/sponsors/tryhackme.png',
    meta: 'Official Sponsor · Premium Vouchers',
  },
  {
    name: 'Altered Security',
    logo: 'https://icpc.batu.study/assets/sponsors/altered-security.png',
    meta: 'Official Sponsor · CRTP Voucher',
  },
  {
    name: 'Fondation Simafri',
    logo: 'https://icpc.batu.study/assets/sponsors/simafri.png',
    meta: 'Infrastructure Sponsor · Team VPS',
  },
  {
    name: 'Enzonic',
    logo: 'https://icpc.batu.study/assets/sponsors/7-enzonic-dark.png',
    meta: 'Infrastructure Sponsor · Cloud Server',
  },
  {
    name: 'Memgraph',
    logo: 'https://icpc.batu.study/assets/sponsors/memgraph-primary-logo-white.svg',
    meta: 'Official Sponsor · Enterprise License',
  },
  {
    name: 'Hayyak Technology',
    logo: 'https://icpc.batu.study/assets/sponsors/hayyak-gold-on-night.svg',
    meta: 'Official Sponsor · Website, AI Automation & Consulting',
  },
];

const OFFICIAL_SPONSORS = [
  { name: 'Gen.xyz', logo: 'https://icpc.batu.study/assets/sponsors/genxyz-logo.svg', meta: '.xyz Domains' },
  { name: 'Hackviser', logo: 'https://icpc.batu.study/assets/sponsors/hackviser.svg', meta: 'VIP & CAPT Discounts' },
  { name: 'GrowthBook', logo: 'https://icpc.batu.study/assets/sponsors/growthbook-white.svg', meta: 'Feature Flags & Analytics' },
  { name: 'SerpApi', logo: 'https://icpc.batu.study/assets/sponsors/serpapi.svg', meta: 'Search Credits' },
  { name: 'Browserless', logo: 'https://icpc.batu.study/assets/sponsors/browserless-white.svg', meta: 'Browser Units' },
  { name: 'Abliterator', logo: 'https://icpc.batu.study/assets/sponsors/abliterator-dark.svg', meta: 'Abliterator API Credits' },
  { name: 'OpenObserve', logo: 'https://icpc.batu.study/assets/sponsors/openobserve-logo-white.svg', meta: 'Enterprise Observability' },
  { name: 'Raycast', logo: 'https://icpc.batu.study/assets/sponsors/raycast-white.svg', meta: 'Raycast Pro Subscriptions' },
  { name: 'Nifty', logo: 'https://icpc.batu.study/assets/sponsors/nifty-white.svg', meta: 'Winning Team Workspaces' },
  { name: 'ClouDNS', logo: 'https://icpc.batu.study/assets/sponsors/cloudns-dark.svg', meta: 'Premium DNS' },
  { name: 'MojoAuth', logo: 'https://icpc.batu.study/assets/sponsors/mojoauth-white.svg', meta: 'Auth Licenses' },
  { name: 'SSOJet', logo: 'https://icpc.batu.study/assets/sponsors/ssojet-white.svg', meta: 'SSO Licenses' },
  { name: 'n8n', kind: 'n8n', meta: 'n8n Cloud Pro' },
  { name: 'Tin', kind: 'wordmark', meta: 'AI Credits' },
];

export const MARQUEE_SPONSORS = [
  ...FEATURED_SPONSORS,
  ...OFFICIAL_SPONSORS.slice(0, 6),
];

function N8nLogo() {
  return (
    <span className="lp-sponsor-wordmark lp-sponsor-wordmark--n8n" aria-label="n8n">
      <svg width="36" height="20" viewBox="0 0 36 20" fill="none" aria-hidden="true">
        <path d="M5 10h6m4 0h6m0 0 5-5m-5 5 5 5" stroke="#ea4b71" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="4" cy="10" r="2.7" stroke="#ea4b71" strokeWidth="2" />
        <circle cx="13" cy="10" r="2.7" stroke="#ea4b71" strokeWidth="2" />
        <circle cx="22" cy="10" r="2.7" stroke="#ea4b71" strokeWidth="2" />
        <circle cx="28" cy="5" r="2.7" stroke="#ea4b71" strokeWidth="2" />
        <circle cx="28" cy="15" r="2.7" stroke="#ea4b71" strokeWidth="2" />
      </svg>
      <span>n8n</span>
    </span>
  );
}

function SponsorMark({ sponsor }) {
  const [broken, setBroken] = useState(false);

  if (sponsor.kind === 'n8n') return <N8nLogo />;
  if (sponsor.kind === 'wordmark' || broken || !sponsor.logo) {
    return <span className="lp-sponsor-wordmark">{sponsor.name}</span>;
  }

  return (
    <img
      src={sponsor.logo}
      alt={sponsor.name}
      loading="lazy"
      decoding="async"
      onError={() => setBroken(true)}
    />
  );
}

/** شريط تمرير سلس لأهم رعاة الهاكاثون تحت مسرح الهيرو — في إطار داكن يحافظ على وضوح الشعارات. */
export function SponsorMarquee() {
  const t = useT();
  const track = [...MARQUEE_SPONSORS, ...MARQUEE_SPONSORS];

  return (
    <section className="lp-marquee" aria-label={t('رعاة وشركاء الهاكاثون')}>
      <div className="lp__container">
        <div className="lp-marquee__eyebrow">{t('مدعوم في هاكاثون JudgeCraft 2026 من')}</div>
      </div>
      <div className="lp-marquee__viewport" dir="ltr">
        <div className="lp-marquee__track">
          {track.map((sponsor, idx) => (
            <div
              className="lp-marquee__item"
              key={`${sponsor.name}-${idx}`}
              aria-hidden={idx >= MARQUEE_SPONSORS.length || undefined}
            >
              <SponsorMark sponsor={sponsor} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/**
 * واجهة رعاة وشركاء Judge Hackathon 2026 (JudgeCraft) في إطار obsidian داكن ثابت
 * عشان شعارات الرعاة البيضاء تفضل واضحة ومضيئة في الوضعين الفاتح والداكن.
 */
export default function HackathonSponsors() {
  const t = useT();
  const [batuBroken, setBatuBroken] = useState(false);

  return (
    <div className="lp-sponsors" id="sponsors">
      <div className="lp-sponsors__head">
        <div>
          <span className="lp-label">{t('رعاة وشركاء الهاكاثون')}</span>
          <h3 className="lp-sponsors__title">{t('بدعم رعاة وشركاء Judge Hackathon 2026')}</h3>
          <p className="lp-sponsors__sub">
            {t('بتنظيم لجنة DevSec في مجتمع BATU ICPC — 16 إلى 20 ديسمبر 2026')}
          </p>
        </div>
        <a
          className="lp-sponsors__link"
          href="https://icpc.batu.study/judge-hackathon"
          target="_blank"
          rel="noopener noreferrer"
        >
          {t('صفحة الهاكاثون الرسمية ↗')}
        </a>
      </div>

      <div className="lp-sponsors__partners" aria-label={t('المنظمون والشركاء')}>
        <div className="lp-sponsors__partner">
          <div className="lp-sponsors__partner-mark">
            {batuBroken ? (
              <span className="lp-sponsor-wordmark">BATU ICPC</span>
            ) : (
              <img
                src="https://icpc.batu.study/logo.svg"
                alt="BATU ICPC"
                loading="lazy"
                decoding="async"
                onError={() => setBatuBroken(true)}
              />
            )}
          </div>
          <div>
            <strong>BATU ICPC</strong>
            <span>{t('المنظّم الرسمي')}</span>
          </div>
        </div>

        <div className="lp-sponsors__partner">
          <div className="lp-sponsors__partner-mark">
            <span className="lp-sponsor-wordmark lp-sponsor-wordmark--partner">Hasr Digital</span>
          </div>
          <div>
            <strong>Hasr Digital</strong>
            <span>{t('شريك الإطلاق')}</span>
          </div>
        </div>
      </div>

      <div className="lp-sponsors__group-label">{t('الرعاة الرئيسيون والبنية التحتية')}</div>
      <div className="lp-sponsors__featured">
        {FEATURED_SPONSORS.map((sponsor) => (
          <div className="lp-sponsor lp-sponsor--featured" key={sponsor.name}>
            <div className="lp-sponsor__mark">
              <SponsorMark sponsor={sponsor} />
            </div>
            <div className="lp-sponsor__name">{sponsor.name}</div>
            <div className="lp-sponsor__meta" dir="ltr">{sponsor.meta}</div>
          </div>
        ))}
      </div>

      <div className="lp-sponsors__group-label">{t('رعاة ومنح الهاكاثون')}</div>
      <div className="lp-sponsors__grid">
        {OFFICIAL_SPONSORS.map((sponsor) => (
          <div className="lp-sponsor" key={sponsor.name}>
            <div className="lp-sponsor__mark">
              <SponsorMark sponsor={sponsor} />
            </div>
            <div className="lp-sponsor__name">{sponsor.name}</div>
            <div className="lp-sponsor__meta" dir="ltr">{sponsor.meta}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
