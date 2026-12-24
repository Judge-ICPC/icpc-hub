/**
 * محتوى صفحة المطورين (/developers) بنسختين: عربي وإنجليزي.
 *
 * الصفحة تعريف بفريق ICPC Hub التلاتة. كل عضو له الاسم والـtitle ورابط GitHub،
 * مع حقول إضافية موثّقة من المواقع الشخصية العلنية (أحمد من 7lf.dev،
 * ومعتز من m3tz.is-a.dev وapp-nu-smoky-74.vercel.app).
 *
 * صور GitHub بتشير مباشرةً إلى avatars.githubusercontent.com/u/<id>?s=240&v=4
 * عشان تتوافق مع Content-Security-Policy (img-src) بدون redirect، وشعارات
 * المواقع محفوظة محليًا تحت public/brand/ ('self').
 */

const AHMED_FEATURED_LINKS = [
  {
    id: 'website',
    label: '7lf.dev',
    url: 'https://7lf.dev',
    logo: '/brand/7lf-logo.webp',
    logoKind: 'wide',
  },
  {
    id: 'wasla',
    label: 'Wasla Tech',
    url: 'https://waslatech.tech',
    logoLight: '/brand/wasla-logo-light.svg',
    logoDark: '/brand/wasla-logo-dark.svg',
    logoKind: 'square',
  },
];

const AHMED_SOCIAL_LINKS = [
  { id: 'linkedin', label: 'LinkedIn', url: 'https://www.linkedin.com/in/ahmed-eid-440a8a307' },
  { id: 'youtube', label: 'YouTube (Wasla Tech)', url: 'https://www.youtube.com/@wasla_tech_official' },
  { id: 'telegram', label: 'Telegram', url: 'https://t.me/Zarzor2006' },
  { id: 'facebook', label: 'Facebook', url: 'https://www.facebook.com/Zarzor7H' },
];

const AHMED_TAGS = ['Local LLMs', 'RAG', 'Voice AI', 'Next.js', 'Python', 'FastAPI'];

const MOATAZ_FEATURED_LINKS = [
  {
    id: 'mo3taz',
    label: 'mo3taz.me',
    url: 'https://mo3taz.me',
  },
  {
    id: 'm3tz',
    label: 'm3tz.is-a.dev',
    url: 'https://m3tz.is-a.dev',
    logoLight: '/brand/m3tz-logo-light.svg',
    logoDark: '/brand/m3tz-logo-dark.svg',
    logoKind: 'square',
  },
  {
    id: 'moataz-portfolio-v2',
    label: 'M&M Portfolio',
    url: 'https://app-nu-smoky-74.vercel.app',
  },
];

const MOATAZ_SOCIAL_LINKS = [
  { id: 'linkedin', label: 'LinkedIn', url: 'https://www.linkedin.com/in/moataz-mohamed-342b32399' },
  { id: 'instagram', label: 'Instagram', url: 'https://www.instagram.com/moataz_____mohamed' },
  { id: 'facebook', label: 'Facebook', url: 'https://www.facebook.com/share/1Dj97JqdS8/' },
  { id: 'cv', label: 'Online CV', url: 'https://sharecv.technolympus.com/p/moataz-mohamed' },
];

const MOATAZ_TAGS = ['React', 'Next.js', 'TypeScript', 'React Native', 'Supabase', 'PostgreSQL'];

export const DEVELOPERS_CONTENT = {
  ar: {
    badge: 'فريق تطوير ICPC Hub',
    title: 'المطورون',
    lead: 'تعرّف على الفريق المكون من ثلاثة مطورين خلف منصة ICPC Hub.',
    meta: 'هاكاثون JudgeCraft 2026 · مجتمع BATU ICPC · Wasla Tech',
    teamHeading: 'أعضاء الفريق',
    leaderLabel: 'قائدة الفريق',
    newTabHint: 'يفتح في نافذة جديدة',
    members: [
      {
        id: 'mariam',
        leader: true,
        name: 'مريم الشربيني',
        latinName: 'Maryam Elsherbiny',
        handle: 'mariammostafa123-mm',
        profileUrl: 'https://github.com/mariammostafa123-mm',
        avatarUrl: 'https://avatars.githubusercontent.com/u/257830678?s=240&v=4',
        ring: '#2F6FD0',
        title: 'Front-End Web Developer | Python & C++ Programmer | UI/UX Designer',
      },
      {
        id: 'ahmed',
        leader: false,
        name: 'أحمد عيد',
        latinName: 'Ahmed Eid (ALF)',
        handle: 'alf-2006',
        profileUrl: 'https://github.com/alf-2006',
        avatarUrl: 'https://avatars.githubusercontent.com/u/134521856?s=240&v=4',
        ring: '#2E9E5B',
        title: 'AI Engineer & Full-Stack Developer',
        org: 'Team Leader · Wasla Tech',
        bio: 'طالب IT في جامعة برج العرب التكنولوجية بالإسكندرية. يبني أنظمة ذكاء اصطناعي (Local LLMs و RAG والصوت) وتطبيقات ويب متكاملة.',
        tags: AHMED_TAGS,
        featuredLinks: AHMED_FEATURED_LINKS,
        links: AHMED_SOCIAL_LINKS,
      },
      {
        id: 'moataz',
        leader: false,
        name: 'معتز محمد',
        latinName: 'Moataz Mohamed',
        handle: 'moatazsmohamed',
        profileUrl: 'https://github.com/moatazsmohamed',
        avatarUrl: 'https://avatars.githubusercontent.com/u/324441066?s=240&v=4',
        ring: '#EAB308',
        title: 'Full-Stack Developer',
        org: 'Arabic-first products · BATU IT Student',
        bio: 'طالب تكنولوجيا المعلومات بجامعة برج العرب التكنولوجية بالإسكندرية. يبني منتجات ويب وموبايل عربية بالكامل من قاعدة البيانات والـ API حتى التصميم والنشر.',
        tags: MOATAZ_TAGS,
        featuredLinks: MOATAZ_FEATURED_LINKS,
        links: MOATAZ_SOCIAL_LINKS,
      },
    ],
    project: {
      title: 'عن المشروع',
      intro:
        'منصة متكاملة للتدريب على البرمجة التنافسية وتنظيم المسابقات، طُوّرت لتقديمها في هاكاثون JudgeCraft 2026 من مجتمع BATU ICPC.',
    },
  },
  en: {
    badge: 'ICPC Hub Core Team',
    title: 'Developers',
    lead: 'Meet the three developers behind ICPC Hub.',
    meta: 'JudgeCraft 2026 · BATU ICPC · Wasla Tech',
    teamHeading: 'Team members',
    leaderLabel: 'Team Leader',
    newTabHint: 'opens in a new tab',
    members: [
      {
        id: 'mariam',
        leader: true,
        name: 'Maryam Elsherbiny',
        latinName: 'Maryam Elsherbiny',
        handle: 'mariammostafa123-mm',
        profileUrl: 'https://github.com/mariammostafa123-mm',
        avatarUrl: 'https://avatars.githubusercontent.com/u/257830678?s=240&v=4',
        ring: '#2F6FD0',
        title: 'Front-End Web Developer | Python & C++ Programmer | UI/UX Designer',
      },
      {
        id: 'ahmed',
        leader: false,
        name: 'Ahmed Eid (ALF)',
        latinName: 'Ahmed Eid (ALF)',
        handle: 'alf-2006',
        profileUrl: 'https://github.com/alf-2006',
        avatarUrl: 'https://avatars.githubusercontent.com/u/134521856?s=240&v=4',
        ring: '#2E9E5B',
        title: 'AI Engineer & Full-Stack Developer',
        org: 'Team Leader · Wasla Tech',
        bio: 'IT student at BATU, Alexandria. Builds AI systems (Local LLMs, RAG, Voice AI) and full-stack web apps.',
        tags: AHMED_TAGS,
        featuredLinks: AHMED_FEATURED_LINKS,
        links: AHMED_SOCIAL_LINKS,
      },
      {
        id: 'moataz',
        leader: false,
        name: 'Moataz Mohamed',
        latinName: 'Moataz Mohamed',
        handle: 'moatazsmohamed',
        profileUrl: 'https://github.com/moatazsmohamed',
        avatarUrl: 'https://avatars.githubusercontent.com/u/324441066?s=240&v=4',
        ring: '#EAB308',
        title: 'Full-Stack Developer',
        org: 'Arabic-first products · BATU IT Student',
        bio: 'IT student at BATU, Alexandria. Builds Arabic-first web and mobile products end to end — from database schema and APIs to UI and deployment.',
        tags: MOATAZ_TAGS,
        featuredLinks: MOATAZ_FEATURED_LINKS,
        links: MOATAZ_SOCIAL_LINKS,
      },
    ],
    project: {
      title: 'About the project',
      intro:
        'An all-in-one competitive programming training and contest platform, built as a submission for JudgeCraft 2026 by the BATU ICPC community.',
    },
  },
};

export default DEVELOPERS_CONTENT;
