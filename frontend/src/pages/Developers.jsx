import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import PublicShell from '../components/PublicShell';
import {
  IconArrowUpRight,
  IconFacebook,
  IconFileText,
  IconGithub,
  IconGlobe,
  IconInstagram,
  IconLinkedin,
  IconTelegram,
  IconYoutube,
} from '../components/Icons';
import { ConstellationCanvas, BlurText } from '../components/MotionKit';
import { useLanguage } from '../i18n/index.js';
import { DEVELOPERS_CONTENT } from '../lib/developersContent.js';
import '../styles/developers.css';

const EASE_OUT = [0.22, 1, 0.36, 1];

const TEAM_STAGGER = {
  hidden: {},
  show: { transition: { staggerChildren: 0.14, delayChildren: 0.08 } },
};
const TEAM_ITEM = {
  hidden: { opacity: 0, y: 30, scale: 0.98 },
  show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.7, ease: EASE_OUT } },
};

const LINK_ICONS = {
  linkedin: IconLinkedin,
  youtube: IconYoutube,
  telegram: IconTelegram,
  facebook: IconFacebook,
  instagram: IconInstagram,
  cv: IconFileText,
};

/** الحروف الأولى من الاسم اللاتيني — بتظهر لو صورة GitHub ما حمّلتش. */
function initialsOf(latinName) {
  return String(latinName || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join('');
}

/** نفس إحساس كروت الـBento في الـlanding: توهج بيتبع المؤشر وميلان خفيف للكارت. */
function onCardPointerMove(e) {
  if (e.pointerType === 'touch') return;
  const rect = e.currentTarget.getBoundingClientRect();
  const px = e.clientX - rect.left;
  const py = e.clientY - rect.top;
  e.currentTarget.style.setProperty('--mx', `${px}px`);
  e.currentTarget.style.setProperty('--my', `${py}px`);
  const rx = ((py / Math.max(1, rect.height) - 0.5) * -4.4).toFixed(2);
  const ry = ((px / Math.max(1, rect.width) - 0.5) * 4.4).toFixed(2);
  e.currentTarget.style.setProperty('--rx', `${rx}deg`);
  e.currentTarget.style.setProperty('--ry', `${ry}deg`);
}

function onCardPointerLeave(e) {
  if (e.pointerType === 'touch') return;
  e.currentTarget.style.setProperty('--mx', '50%');
  e.currentTarget.style.setProperty('--my', '0%');
  e.currentTarget.style.setProperty('--rx', '0deg');
  e.currentTarget.style.setProperty('--ry', '0deg');
}

function BrandLogo({ link }) {
  const kindCls = `dev-card__brand-logo dev-card__brand-logo--${link.logoKind || 'square'}`;
  if (link.logoLight && link.logoDark) {
    return (
      <>
        <img className={`${kindCls} dev-card__brand-logo--on-dark`} src={link.logoDark} alt="" decoding="async" />
        <img className={`${kindCls} dev-card__brand-logo--on-light`} src={link.logoLight} alt="" decoding="async" />
      </>
    );
  }
  if (link.logo) {
    return <img className={kindCls} src={link.logo} alt="" decoding="async" />;
  }
  return <IconGlobe width={15} height={15} />;
}

function MemberCard({ member, leaderLabel, newTabHint, index, reduceMotion }) {
  const [failedAvatarUrl, setFailedAvatarUrl] = useState(null);
  const showAvatar = failedAvatarUrl !== member.avatarUrl;
  const showLatin = Boolean(member.latinName) && member.latinName !== member.name;
  const hasExtras = Boolean(member.bio || member.tags?.length || member.featuredLinks?.length || member.links?.length);

  return (
    <article
      className={`dev-card${member.leader ? ' dev-card--leader' : ''}${hasExtras ? ' dev-card--rich' : ''}`}
      style={{ '--ring': member.ring }}
      onPointerMove={onCardPointerMove}
      onPointerLeave={onCardPointerLeave}
    >
      <motion.div
        className="dev-card__avatar-wrap"
        initial={reduceMotion ? false : { scale: 0.75, opacity: 0 }}
        whileInView={reduceMotion ? undefined : { scale: 1, opacity: 1 }}
        viewport={{ once: true, amount: 'some' }}
        transition={{ type: 'spring', stiffness: 240, damping: 20, delay: 0.15 + index * 0.12 }}
      >
        <span className="dev-card__initials" aria-hidden="true">{initialsOf(member.latinName)}</span>
        {showAvatar && (
          <img
            className="dev-card__avatar"
            src={member.avatarUrl}
            alt=""
            width="112"
            height="112"
            decoding="async"
            onError={() => setFailedAvatarUrl(member.avatarUrl)}
          />
        )}
      </motion.div>
      {member.leader && <span className="dev-card__leader-badge">{leaderLabel}</span>}

      <h3 className="dev-card__name">{member.name}</h3>
      {showLatin && <p className="dev-card__latin" dir="ltr">{member.latinName}</p>}
      <p className="dev-card__title" dir="auto">{member.title}</p>
      {member.org && <p className="dev-card__org" dir="ltr">{member.org}</p>}

      {hasExtras && (
        <div className="dev-card__extras">
          {member.bio && <p className="dev-card__bio">{member.bio}</p>}

          {member.tags?.length > 0 && (
            <ul className="dev-card__tags" dir="ltr" aria-label={member.name}>
              {member.tags.map((tag) => (
                <li className="dev-card__tag" key={tag}>{tag}</li>
              ))}
            </ul>
          )}

          {member.featuredLinks?.length > 0 && (
            <div className="dev-card__featured" dir="ltr">
              {member.featuredLinks.map((link) => (
                <a
                  key={link.id}
                  className="dev-card__site"
                  href={link.url}
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  <BrandLogo link={link} />
                  <span className="dev-card__site-label">{link.label}</span>
                  <IconArrowUpRight width={13} height={13} className="dev-card__ext-arrow" />
                  <span className="sr-only"> ({newTabHint})</span>
                </a>
              ))}
            </div>
          )}

          {member.links?.length > 0 && (
            <div className="dev-card__socials" dir="ltr">
              {member.links.map((link) => {
                const LinkIcon = LINK_ICONS[link.id] ?? IconGlobe;
                return (
                  <a
                    key={link.id}
                    className="dev-card__social"
                    href={link.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    aria-label={`${link.label} (${newTabHint})`}
                    title={link.label}
                  >
                    <LinkIcon width={16} height={16} />
                  </a>
                );
              })}
            </div>
          )}
        </div>
      )}

      <a
        className="dev-card__github"
        href={member.profileUrl}
        target="_blank"
        rel="noreferrer noopener"
        dir="ltr"
      >
        <span className="dev-card__github-id">
          <IconGithub width={16} height={16} />
          <span>@{member.handle}</span>
        </span>
        <IconArrowUpRight width={15} height={15} className="dev-card__github-arrow" />
        <span className="sr-only"> ({newTabHint})</span>
      </a>
    </article>
  );
}

/**
 * صفحة المطورين — تعريف بفريق ICPC Hub التلاتة.
 *
 * المحتوى كله في lib/developersContent.js (عربي وإنجليزي بنفس الشكل)، مش في
 * قاموس الترجمة.
 */
export default function Developers() {
  const lang = useLanguage();
  const c = DEVELOPERS_CONTENT[lang] ?? DEVELOPERS_CONTENT.ar;
  const reduceMotion = useReducedMotion();

  function heroItem(delay) {
    if (reduceMotion) return {};
    return {
      initial: { opacity: 0, y: 18 },
      animate: { opacity: 1, y: 0 },
      transition: { duration: 0.62, delay, ease: EASE_OUT },
    };
  }

  return (
    <PublicShell>
      <header className="dev-hero">
        <span className="dev-hero__orb dev-hero__orb--a" aria-hidden="true" />
        <span className="dev-hero__orb dev-hero__orb--b" aria-hidden="true" />
        <ConstellationCanvas className="dev-constellation" />
        <div className="dev-hero__content">
          <motion.span className="dev-hero__badge" {...heroItem(0.02)}>{c.badge}</motion.span>
          <h1 className="dev-hero__title">
            <BlurText text={c.title} delay={0.08} />
          </h1>
          <motion.span
            className="dev-hero__rule"
            aria-hidden="true"
            initial={reduceMotion ? false : { scaleX: 0 }}
            animate={reduceMotion ? undefined : { scaleX: 1 }}
            transition={{ duration: 0.9, delay: 0.35, ease: EASE_OUT }}
          />
          <motion.p className="dev-hero__lead" {...heroItem(0.28)}>{c.lead}</motion.p>
          <motion.p className="dev-hero__meta" {...heroItem(0.4)}>{c.meta}</motion.p>
        </div>
      </header>

      <section aria-labelledby="dev-team-heading">
        <h2 className="sr-only" id="dev-team-heading">{c.teamHeading}</h2>
        <motion.ul
          className="dev-team"
          variants={TEAM_STAGGER}
          initial={reduceMotion ? false : 'hidden'}
          whileInView={reduceMotion ? undefined : 'show'}
          viewport={{ once: true, amount: 'some' }}
        >
          {c.members.map((member, index) => (
            <motion.li key={member.id} variants={reduceMotion ? undefined : TEAM_ITEM}>
              <MemberCard
                member={member}
                leaderLabel={c.leaderLabel}
                newTabHint={c.newTabHint}
                index={index}
                reduceMotion={reduceMotion}
              />
            </motion.li>
          ))}
        </motion.ul>
      </section>

      <motion.section
        className="dev-project"
        aria-labelledby="dev-project-title"
        initial={reduceMotion ? false : { opacity: 0, y: 26 }}
        whileInView={reduceMotion ? undefined : { opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 'some' }}
        transition={{ duration: 0.65, ease: EASE_OUT }}
      >
        <h2 className="dev-project__title" id="dev-project-title">{c.project.title}</h2>
        <p className="dev-project__intro">{c.project.intro}</p>
      </motion.section>
    </PublicShell>
  );
}
