/**
 * طبقات القاموس: إيه اللي لازم يكون موجود من أول رسم، وإيه اللي بيوصل مع الصفحة.
 *
 * SHELL_GROUPS بتتحمّل مع التطبيق نفسه لأن هيكل الصفحة (Topbar، CommandPalette،
 * تسميات المسارات) بيستخدم نصوصها من أي صفحة. الباقي بيتحمّل مع الصفحة اللي
 * محتاجاه بس، فالزائر اللي فاتح صفحة مسألة مش بينزّل قاموس لوحة الأدمن.
 *
 * الاختبار i18n-routes.test.mjs بيعيد حساب الجدول ده من الكود نفسه، فأي نص
 * جديد في صفحة بيستخدم مجموعة مش مسجّلة هنا بيفشل الاختبار — قبل ما يوصل
 * للمستخدم على شكل نص عربي في واجهة إنجليزي.
 */

export const SHELL_GROUPS = [
  'admin', 'cfpostmortem', 'coach', 'community', 'data', 'duel', 'landing', 'legal',
  'live', 'login', 'problembank', 'profile', 'shell', 'solve', 'spacedReview', 'tools', 'workspace',
];

/** الصفحة (باسم الملف) → مجموعات القاموس اللي محتاجاها زيادة على طبقة الهيكل. */
export const ROUTE_GROUPS = {
  ForgotPassword: ['reset'],
  Leaderboard: ['people'],
  LearningPath: ['path', 'start'],
  LiveContest: ['practice'],
  Numbers: ['numbers'],
  PostMortem: ['path', 'postmortem', 'practice'],
  Practice: ['path', 'practice', 'reviews'],
  ProblemBank: ['skillmap'],
  ProblemSolve: ['practice', 'reviews', 'submissions'],
  Profile: ['practice', 'reviews'],
  PublicProfile: ['people', 'submissions'],
  ResetPassword: ['reset'],
  SkillMap: ['postmortem', 'practice', 'skillmap'],
  Start: ['practice', 'reviews', 'start'],
  SubmissionReview: ['reviews', 'submissions'],
  Submissions: ['reviews', 'submissions'],
  TeamMode: ['reviews', 'teammode', 'teamtraining'],
  TeamTraining: ['teammode', 'teamtraining'],
  Tools: ['practice'],
};

/** اسم المجموعة → تحميلها عند الطلب (chunk مستقل). */
export const GROUP_LOADERS = {
  numbers: () => import('./numbers.js'),
  path: () => import('./path.js'),
  people: () => import('./people.js'),
  postmortem: () => import('./postmortem.js'),
  practice: () => import('./practice.js'),
  reset: () => import('./reset.js'),
  reviews: () => import('./reviews.js'),
  skillmap: () => import('./skillmap.js'),
  start: () => import('./start.js'),
  submissions: () => import('./submissions.js'),
  teammode: () => import('./teammode.js'),
  teamtraining: () => import('./teamtraining.js'),
};
