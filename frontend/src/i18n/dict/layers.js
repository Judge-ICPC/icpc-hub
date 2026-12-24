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
  'admin', 'apiErrors', 'cfpostmortem', 'coach', 'community', 'data', 'duel', 'landing', 'legal',
  'live', 'login', 'problembank', 'profile', 'shell', 'solve', 'spacedReview', 'tools', 'workspace',
];

/** الصفحة (باسم الملف) → مجموعات القاموس اللي محتاجاها زيادة على طبقة الهيكل. */
export const ROUTE_GROUPS = {
  CfLab: ['cflab'],
  ForgotPassword: ['reset'],
  Leaderboard: ['people'],
  LearningPath: ['path'],
  LiveContest: ['practice'],
  Numbers: ['numbers'],
  PostMortem: ['path', 'postmortem', 'practice'],
  Practice: ['path', 'practice', 'reviews'],
  ProblemBank: ['path', 'practice', 'skillmap'],
  ProblemSolve: ['practice', 'reviews', 'submissions'],
  Profile: ['reviews'],
  PublicProfile: ['people', 'submissions'],
  ResetPassword: ['reset'],
  SavedProblems: ['practice'],
  SkillMap: ['postmortem', 'practice', 'skillmap'],
  Start: ['practice', 'reviews', 'start'],
  SubmissionReview: ['reviews', 'submissions'],
  Submissions: ['reviews', 'submissions'],
  TeamMode: ['reviews', 'teammode'],
  TeamTraining: ['teammode', 'teamtraining'],
  Tools: ['practice'],
};

/** اسم المجموعة → تحميلها عند الطلب (chunk مستقل). */
export const GROUP_LOADERS = {
  cflab: () => import('./cflab.js'),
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

/**
 * المجموعات اللي لسه محتاجة تتحمّل لما الواجهة تتحوّل لإنجليزي.
 *
 * ليه دالة لوحدها؟ لأن التحويل بيحصل بعد ما المستخدم لفّ صفحات بالعربي: كل
 * صفحة عربية بتفتكر مجموعاتها في wantedGroups من غير ما تنزّلها (مفيش لزوم
 * للإنجليزي وهو عربي). لحظة التحويل لازم كل اللي اتفتكر يتنزّل — مش بس لما
 * القاموس الأساسي يكون لسه مش محمّل.
 */
export function groupsMissing({ wanted = [], loaded = [] } = {}) {
  const loadedSet = new Set(loaded);
  return [...new Set(wanted)].filter((group) => !loadedSet.has(group) && Boolean(GROUP_LOADERS[group]));
}
