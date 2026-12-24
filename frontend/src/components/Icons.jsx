/**
 * أيقونات SVG بمسارات Lucide الرسمية (ISC License — https://lucide.dev).
 * المسارات inline عشان الحزمة تفضل خفيفة من غير مكتبة runtime إضافية،
 * وبنفس الشبكة 24×24 وstroke موحّد عشان الشكل يبقى احترافي ومتّسق.
 */
const base = {
  width: 18,
  height: 18,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
};

export const IconGrid = (p) => (
  <svg {...base} {...p}>
    <rect width="7" height="7" x="3" y="3" rx="1" />
    <rect width="7" height="7" x="14" y="3" rx="1" />
    <rect width="7" height="7" x="14" y="14" rx="1" />
    <rect width="7" height="7" x="3" y="14" rx="1" />
  </svg>
);

export const IconCode = (p) => (
  <svg {...base} {...p}>
    <path d="m18 16 4-4-4-4" />
    <path d="m6 8-4 4 4 4" />
    <path d="m14.5 4-5 16" />
  </svg>
);

/** أيقونة GitHub — الاستثناء الوحيد: مليانة (fill) مش stroke، لأنها علامة رسمية. */
export const IconGithub = (p) => (
  <svg {...base} fill="currentColor" stroke="none" aria-hidden="true" {...p}>
    <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.007-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.287-1.23 3.287-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.81 5.625-5.475 5.048.39.375.57 1.09.57 2.2 0 1.595-.015 2.887-.015 3.284 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
  </svg>
);

export const IconGlobe = (p) => (
  <svg {...base} aria-hidden="true" {...p}>
    <circle cx="12" cy="12" r="10" />
    <path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" />
    <path d="M2 12h20" />
  </svg>
);

export const IconLinkedin = (p) => (
  <svg {...base} fill="currentColor" stroke="none" aria-hidden="true" {...p}>
    <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 1 1 0-4.124 2.062 2.062 0 0 1 0 4.124zM7.119 20.452H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
  </svg>
);

export const IconYoutube = (p) => (
  <svg {...base} fill="currentColor" stroke="none" aria-hidden="true" {...p}>
    <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
  </svg>
);

export const IconTelegram = (p) => (
  <svg {...base} fill="currentColor" stroke="none" aria-hidden="true" {...p}>
    <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" />
  </svg>
);

export const IconFacebook = (p) => (
  <svg {...base} fill="currentColor" stroke="none" aria-hidden="true" {...p}>
    <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
  </svg>
);

export const IconInstagram = (p) => (
  <svg {...base} fill="currentColor" stroke="none" aria-hidden="true" {...p}>
    <path d="M12 0C8.74 0 8.333.015 7.053.072 5.775.132 4.905.333 4.14.63c-.789.306-1.459.717-2.126 1.384S.935 3.35.63 4.14C.333 4.905.131 5.775.072 7.053.012 8.333 0 8.74 0 12s.015 3.667.072 4.947c.06 1.277.261 2.148.558 2.913.306.788.717 1.459 1.384 2.126.667.666 1.336 1.079 2.126 1.384.766.296 1.636.499 2.913.558C8.333 23.988 8.74 24 12 24s3.667-.015 4.947-.072c1.277-.06 2.148-.262 2.913-.558.788-.306 1.459-.718 2.126-1.384.666-.667 1.079-1.335 1.384-2.126.296-.765.499-1.636.558-2.913.06-1.28.072-1.687.072-4.947s-.015-3.667-.072-4.947c-.06-1.277-.262-2.149-.558-2.913-.306-.789-.718-1.459-1.384-2.126C21.319 1.347 20.651.935 19.86.63c-.765-.297-1.636-.499-2.913-.558C15.667.012 15.26 0 12 0zm0 2.16c3.203 0 3.585.016 4.85.071 1.17.055 1.805.249 2.227.415.562.217.96.477 1.382.896.419.42.679.819.896 1.381.164.422.36 1.057.413 2.227.057 1.266.07 1.646.07 4.85s-.015 3.585-.074 4.85c-.061 1.17-.256 1.805-.421 2.227-.224.562-.479.96-.899 1.382-.419.419-.824.679-1.38.896-.42.164-1.065.36-2.235.413-1.274.057-1.649.07-4.859.07-3.211 0-3.586-.015-4.859-.074-1.171-.061-1.816-.256-2.236-.421-.569-.224-.96-.479-1.379-.899-.421-.419-.69-.824-.9-1.38-.165-.42-.359-1.065-.42-2.235-.045-1.26-.061-1.649-.061-4.844 0-3.196.016-3.586.061-4.861.061-1.17.255-1.814.42-2.234.21-.57.479-.96.9-1.381.419-.419.81-.689 1.379-.898.42-.166 1.051-.361 2.221-.421 1.275-.045 1.65-.06 4.859-.06l.045.03zm0 3.678c-3.405 0-6.162 2.76-6.162 6.162 0 3.405 2.76 6.162 6.162 6.162 3.405 0 6.162-2.76 6.162-6.162 0-3.405-2.76-6.162-6.162-6.162zM12 16c-2.21 0-4-1.79-4-4s1.79-4 4-4 4 1.79 4 4-1.79 4-4 4zm7.846-10.405c0 .795-.646 1.44-1.44 1.44-.795 0-1.44-.646-1.44-1.44 0-.794.646-1.439 1.44-1.439.793-.001 1.44.645 1.44 1.439z" />
  </svg>
);

export const IconFileText = (p) => (
  <svg {...base} aria-hidden="true" {...p}>
    <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
    <path d="M14 2v4a2 2 0 0 0 2 2h4" />
    <path d="M10 9H8" />
    <path d="M16 13H8" />
    <path d="M16 17H8" />
  </svg>
);

export const IconTrophy = (p) => (
  <svg {...base} {...p}>
    <path d="M10 14.66V17a1 1 0 0 1-1 1 2 2 0 0 0-2 2v2" />
    <path d="M14 14.66V17a1 1 0 0 0 1 1 2 2 0 0 1 2 2v2" />
    <path d="M17.916 10H19.5A2.5 2.5 0 0 0 22 7.5V5a1 1 0 0 0-1-1h-3" />
    <path d="M4 22h16" />
    <path d="M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z" />
    <path d="M6.084 10H4.5A2.5 2.5 0 0 1 2 7.5V5a1 1 0 0 1 1-1h3" />
  </svg>
);

export const IconUsers = (p) => (
  <svg {...base} {...p}>
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <path d="M16 3.128a4 4 0 0 1 0 7.744" />
    <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
    <circle cx="9" cy="7" r="4" />
  </svg>
);

/** فريق/مجموعة بشكل أنعم — مناسب لاختيار دور المدرب. */
export const IconUsersRound = (p) => (
  <svg {...base} {...p}>
    <path d="M18 21a8 8 0 0 0-16 0" />
    <circle cx="10" cy="8" r="5" />
    <path d="M22 20c0-3.37-2-6.5-4-8a5 5 0 0 0-.45-8.3" />
  </svg>
);

export const IconUser = (p) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="8" r="5" />
    <path d="M20 21a8 8 0 0 0-16 0" />
  </svg>
);

/** قبعة تخرج — رمز الطالب/التدريب الأكاديمي. */
export const IconGraduationCap = (p) => (
  <svg {...base} {...p}>
    <path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z" />
    <path d="M22 10v6" />
    <path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5" />
  </svg>
);

export const IconSearch = (p) => (
  <svg {...base} {...p}>
    <path d="m21 21-4.34-4.34" />
    <circle cx="11" cy="11" r="8" />
  </svg>
);

export const IconCheck = (p) => (
  <svg {...base} {...p}>
    <path d="M20 6 9 17l-5-5" />
  </svg>
);

export const IconLock = (p) => (
  <svg {...base} {...p}>
    <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </svg>
);

export const IconFlame = (p) => (
  <svg {...base} {...p}>
    <path d="M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4" />
  </svg>
);

export const IconBolt = (p) => (
  <svg {...base} {...p}>
    <path d="M15.914 4a1.5 1.5 0 0 0-2.474-1.561l-9 9A1.5 1.5 0 0 0 5.5 14h4.002a.5.5 0 0 1 .471.666L8.086 20a1.5 1.5 0 0 0 2.475 1.56l9-9A1.5 1.5 0 0 0 18.5 10h-3.997a.5.5 0 0 1-.472-.667z" />
  </svg>
);

export const IconStar = (p) => (
  <svg {...base} {...p}>
    <path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.12 2.12 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.12 2.12 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.12 2.12 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.12 2.12 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.12 2.12 0 0 0 1.597-1.16z" />
  </svg>
);

export const IconTarget = (p) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="12" r="10" />
    <circle cx="12" cy="12" r="6" />
    <circle cx="12" cy="12" r="2" />
  </svg>
);

export const IconAlert = (p) => (
  <svg {...base} {...p}>
    <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" />
    <path d="M12 9v4" />
    <path d="M12 17h.01" />
  </svg>
);

export const IconClock = (p) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="12" r="10" />
    <path d="M12 6v6l4 2" />
  </svg>
);

/** تقويم — زرار «أضف للتقويم» في صفحة المسابقة. */
export const IconCalendar = (p) => (
  <svg {...base} {...p}>
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M8 3v4M16 3v4M3 10h18" />
  </svg>
);

/** دورة/تكرار — رابط «مراجعة اليوم» (المراجعة المتباعدة). */
export const IconRepeat = (p) => (
  <svg {...base} {...p}>
    <path d="m2 9 3-3 3 3" />
    <path d="M13 18H7a2 2 0 0 1-2-2V6" />
    <path d="m22 15-3 3-3-3" />
    <path d="M11 6h6a2 2 0 0 1 2 2v10" />
  </svg>
);

export const IconArrow = (p) => (
  <svg {...base} {...p}>
    <path d="m12 19-7-7 7-7" />
    <path d="M19 12H5" />
  </svg>
);

export const IconArrowUpRight = (p) => (
  <svg {...base} aria-hidden="true" {...p}>
    <path d="M7 7h10v10" />
    <path d="M7 17 17 7" />
  </svg>
);

export const IconPlay = (p) => (
  <svg {...base} {...p}>
    <path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z" />
  </svg>
);

export const IconSend = (p) => (
  <svg {...base} {...p}>
    <path d="M10.03 15.76a3 3 0 0 0-1.8-1.8l-5.71-2.08a1 1 0 0 1 .1-1.8l17-7a1 1 0 0 1 1.3 1.3l-7 17a1 1 0 0 1-1.86-.04z" />
    <path d="M20.7 3.3 9.34 14.66" />
  </svg>
);

export const IconSpark = (p) => (
  <svg {...base} {...p}>
    <path d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z" />
    <path d="M20 2v4" />
    <path d="M22 4h-4" />
    <circle cx="4" cy="20" r="2" />
  </svg>
);

export const IconLogout = (p) => (
  <svg {...base} {...p}>
    <path d="m16 17 5-5-5-5" />
    <path d="M21 12H9" />
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
  </svg>
);

export const IconBell = (p) => (
  <svg {...base} {...p}>
    <path d="M10.268 21a2 2 0 0 0 3.464 0" />
    <path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326" />
  </svg>
);

export const IconMenu = (p) => (
  <svg {...base} {...p}>
    <path d="M4 5h16" />
    <path d="M4 12h16" />
    <path d="M4 19h16" />
  </svg>
);

export const IconClose = (p) => (
  <svg {...base} {...p}>
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </svg>
);

export const IconShield = (p) => (
  <svg {...base} {...p}>
    <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
    <path d="m9 12 2 2 4-4" />
  </svg>
);

export const IconPlus = (p) => (
  <svg {...base} {...p}>
    <path d="M5 12h14" />
    <path d="M12 5v14" />
  </svg>
);

export const IconEye = (p) => (
  <svg {...base} {...p}>
    <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

export const IconWrench = (p) => (
  <svg {...base} {...p}>
    <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
  </svg>
);

/* ------------------------------------------------------------------
 * أيقونات Duotone من Phosphor (MIT — https://phosphoricons.com)
 * للبطاقات الاختيارية الغنية (نوع الحساب): طبقة تعبئة خفيفة + طبقة
 * أساس، فالشكل بيبان أعمق وأقرب لأيقونات المنتجات الجاهزة.
 * ------------------------------------------------------------------ */
const duo = {
  width: 18,
  height: 18,
  viewBox: '0 0 256 256',
  fill: 'currentColor',
};

/** طالب — شخص بقبعة تخرج (Phosphor student, duotone). */
export const IconStudentDuo = (p) => (
  <svg {...duo} {...p} aria-hidden="true">
    <path d="M224,64,128,96,32,64l96-32Z" opacity="0.2" />
    <path d="M226.53,56.41l-96-32a8,8,0,0,0-5.06,0l-96,32a8,8,0,0,0-5.4,6.75A5,5,0,0,0,24,64v80a8,8,0,0,0,16,0V75.1L73.59,86.29a64,64,0,0,0,20.65,88.05c-18,7.06-33.56,19.83-44.94,37.29a8,8,0,1,0,13.4,8.74C77.77,197.25,101.57,184,128,184s50.23,13.25,65.3,36.37a8,8,0,0,0,13.4-8.74c-11.38-17.46-27-30.23-44.94-37.29a64,64,0,0,0,20.65-88l44.12-14.7a8,8,0,0,0,0-15.18ZM176,120A48,48,0,1,1,89.35,91.55l36.12,12a8,8,0,0,0,5.06,0l36.12-12A47.89,47.89,0,0,1,176,120ZM128,87.57,57.3,64,128,40.43,198.7,64Z" />
  </svg>
);

/** مدرب — شخص قدام سبورة (Phosphor chalkboard-teacher, duotone). */
export const IconCoachDuo = (p) => (
  <svg {...duo} {...p} aria-hidden="true">
    <path d="M192,80v96H104a32,32,0,1,0-32-32H64V80Z" opacity="0.2" />
    <path d="M216,40H40A16,16,0,0,0,24,56V200a16,16,0,0,0,16,16H53.39a8,8,0,0,0,7.23-4.57,48,48,0,0,1,86.76,0,8,8,0,0,0,7.23,4.57H216a16,16,0,0,0,16-16V56A16,16,0,0,0,216,40ZM80,144a24,24,0,1,1,24,24A24,24,0,0,1,80,144Zm136,56H159.43a64.39,64.39,0,0,0-28.83-26.16,40,40,0,1,0-53.2,0A64.39,64.39,0,0,0,48.57,200H40V56H216ZM56,96V80a8,8,0,0,1,8-8H192a8,8,0,0,1,8,8v96a8,8,0,0,1-8,8H176a8,8,0,0,1,0-16h8V88H72v8a8,8,0,0,1-16,0Z" />
  </svg>
);

const duoStroke = {
  width: 18,
  height: 18,
  viewBox: '0 0 256 256',
  fill: 'none',
};

/** مصباح تلميح (Phosphor lightbulb, duotone). */
export const IconLightbulbDuo = (p) => (
  <svg {...duoStroke} {...p} aria-hidden="true">
    <path d="M176,232H80a8,8,0,0,1,0-16h96a8,8,0,0,1,0,16ZM128,24a72,72,0,0,0-48,125.63V176a16,16,0,0,0,16,16h64a16,16,0,0,0,16-16V149.63A72,72,0,0,0,128,24Z" fill="currentColor" opacity="0.2" />
    <path d="M128,24A72,72,0,0,0,80,149.63V176a16,16,0,0,0,16,16h64a16,16,0,0,0,16-16V149.63A72,72,0,0,0,128,24Z" stroke="currentColor" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" />
    <line x1="88" y1="224" x2="168" y2="224" stroke="currentColor" strokeWidth="16" strokeLinecap="round" />
    <path d="M112,136l16-32,16,32" stroke="currentColor" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" />
    <line x1="128" y1="136" x2="128" y2="192" stroke="currentColor" strokeWidth="16" strokeLinecap="round" />
  </svg>
);

/** كتاب مفتوح (Phosphor book-open, duotone) — للشروحات ومصادر المذاكرة. */
export const IconBookDuo = (p) => (
  <svg {...duoStroke} {...p} aria-hidden="true">
    <path d="M128,88a32,32,0,0,1,32-32h64a8,8,0,0,1,8,8V192a8,8,0,0,1-8,8H160a32,32,0,0,0-32,32Z" fill="currentColor" opacity="0.2" />
    <path d="M128,88a32,32,0,0,0-32-32H32a8,8,0,0,0-8,8V192a8,8,0,0,0,8,8H96a32,32,0,0,1,32,32Z" fill="currentColor" opacity="0.1" />
    <path d="M128,88a32,32,0,0,1,32-32h64a8,8,0,0,1,8,8V192a8,8,0,0,1-8,8H160a32,32,0,0,0-32,32" stroke="currentColor" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M24,192a8,8,0,0,0,8,8H96a32,32,0,0,1,32,32V88A32,32,0,0,0,96,56H32a8,8,0,0,0-8,8Z" stroke="currentColor" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** شبكة معرفة (Phosphor share-network, duotone) — لجراف المسائل والمسار. */
export const IconGraphDuo = (p) => (
  <svg {...duoStroke} {...p} aria-hidden="true">
    <circle cx="64" cy="128" r="32" fill="currentColor" opacity="0.22" />
    <circle cx="180" cy="64" r="32" fill="currentColor" opacity="0.22" />
    <circle cx="180" cy="192" r="32" fill="currentColor" opacity="0.22" />
    <line x1="92" y1="112" x2="152" y2="79" stroke="currentColor" strokeWidth="16" strokeLinecap="round" />
    <line x1="92" y1="144" x2="152" y2="177" stroke="currentColor" strokeWidth="16" strokeLinecap="round" />
    <circle cx="64" cy="128" r="32" stroke="currentColor" strokeWidth="16" />
    <circle cx="180" cy="64" r="32" stroke="currentColor" strokeWidth="16" />
    <circle cx="180" cy="192" r="32" stroke="currentColor" strokeWidth="16" />
  </svg>
);

/** حوار ونقاش (Phosphor chats, duotone). */
export const IconChatsDuo = (p) => (
  <svg {...duoStroke} {...p} aria-hidden="true">
    <path d="M88,184H168l40,32V112a8,8,0,0,0-8-8H184v48a8,8,0,0,1-8,8H88Z" fill="currentColor" opacity="0.2" />
    <path d="M176,40H32a8,8,0,0,0-8,8V184l40-32H176a8,8,0,0,0,8-8V48A8,8,0,0,0,176,40Z" stroke="currentColor" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M88,152v32a8,8,0,0,0,8,8h80l40,32V104a8,8,0,0,0-8-8H184" stroke="currentColor" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** كأس المسابقات (Phosphor trophy, duotone). */
export const IconTrophyDuo = (p) => (
  <svg {...duoStroke} {...p} aria-hidden="true">
    <path d="M56,48H200v64a72,72,0,0,1-144,0Z" fill="currentColor" opacity="0.2" />
    <path d="M56,48H200v64a72,72,0,0,1-144,0Z" stroke="currentColor" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M56,64H32A16,16,0,0,0,16,80v16a40,40,0,0,0,40,40" stroke="currentColor" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M200,64h24a16,16,0,0,1,16,16v16a40,40,0,0,1-40,40" stroke="currentColor" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" />
    <line x1="128" y1="184" x2="128" y2="224" stroke="currentColor" strokeWidth="16" strokeLinecap="round" />
    <line x1="88" y1="224" x2="168" y2="224" stroke="currentColor" strokeWidth="16" strokeLinecap="round" />
  </svg>
);

/** سيفان / مواجهة 1 ضد 1 (duotone). */
export const IconSwordDuo = (p) => (
  <svg {...duoStroke} {...p} aria-hidden="true">
    <polygon points="160,24 232,24 232,96 104,224 32,152" fill="currentColor" opacity="0.2" />
    <polyline points="148 44 216 44 216 112 104 224 32 152 148 44" stroke="currentColor" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" />
    <line x1="40" y1="104" x2="152" y2="216" stroke="currentColor" strokeWidth="16" strokeLinecap="round" />
    <line x1="32" y1="224" x2="68" y2="188" stroke="currentColor" strokeWidth="16" strokeLinecap="round" />
  </svg>
);

/** مؤشرات وإتقان المهارات (Phosphor chart-bar, duotone). */
export const IconChartDuo = (p) => (
  <svg {...duoStroke} {...p} aria-hidden="true">
    <rect x="156" y="40" width="52" height="176" rx="8" fill="currentColor" opacity="0.22" />
    <rect x="44" y="136" width="52" height="80" rx="8" stroke="currentColor" strokeWidth="16" strokeLinejoin="round" />
    <rect x="100" y="88" width="56" height="128" rx="8" stroke="currentColor" strokeWidth="16" strokeLinejoin="round" />
    <rect x="156" y="40" width="52" height="176" rx="8" stroke="currentColor" strokeWidth="16" strokeLinejoin="round" />
    <line x1="28" y1="216" x2="228" y2="216" stroke="currentColor" strokeWidth="16" strokeLinecap="round" />
  </svg>
);

/** تكرار متباعد (Phosphor arrows-clockwise, duotone). */
export const IconRepeatDuo = (p) => (
  <svg {...duoStroke} {...p} aria-hidden="true">
    <circle cx="128" cy="128" r="80" fill="currentColor" opacity="0.16" />
    <path d="M188,68A84,84,0,0,0,46,112" stroke="currentColor" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" />
    <polyline points="196 36 196 76 156 76" stroke="currentColor" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M68,188A84,84,0,0,0,210,144" stroke="currentColor" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" />
    <polyline points="60 220 60 180 100 180" stroke="currentColor" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** بوصلة البداية والتعلّم (Phosphor compass, duotone). */
export const IconCompassDuo = (p) => (
  <svg {...duoStroke} {...p} aria-hidden="true">
    <circle cx="128" cy="128" r="96" fill="currentColor" opacity="0.18" />
    <circle cx="128" cy="128" r="96" stroke="currentColor" strokeWidth="16" />
    <polygon points="172 84 144 144 84 172 112 112 172 84" stroke="currentColor" strokeWidth="16" strokeLinejoin="round" />
  </svg>
);
