import { publicProfileUrl } from './profileShare.js';

/**
 * لينك نقاش المسألة — ومنشور بعينه.
 *
 * صفحة المجتمع بتعرض «أحدث النقاشات» وكل واحد منها لينك للمسألة، بس اللينك
 * كان بيروح لأول الصفحة مش للنقاش، فالقارئ يدوّر على السؤال اللي ضغط عليه.
 * الدالة نقيّة عشان تتختبر، والصفحة بتستخدم نفس الصيغة في التمرير.
 */
export function discussionHref(problemSlug, postId) {
  const slug = String(problemSlug ?? '').trim();
  if (!slug) return null;
  const base = `/problem/${encodeURIComponent(slug)}`;
  const post = String(postId ?? '').trim();
  return post ? `${base}#post-${encodeURIComponent(post)}` : `${base}#discussion`;
}

/** hash اللي الصفحة تدوّر عليه: منشور بعينه، وإلا قسم النقاش كله. */
export function discussionHash(hash) {
  const value = String(hash ?? '').trim().replace(/^#/, '');
  if (!value) return null;
  if (value === 'discussion') return { kind: 'section', id: 'discussion' };
  if (value.startsWith('post-')) {
    const id = value.slice(5);
    return id ? { kind: 'post', id: `post-${id}` } : null;
  }
  return null;
}

/**
 * لينك بروفايل كاتب المنشور — اسم المؤلف في المجتمع والنقاش كان نص جامد.
 *
 * الـ API بيرجّع `author.handle` أصلًا؛ لو العضو ملوش handle (حساب قديم)
 * بيرجع null والاسم يفضل نص زي ما هو.
 */
export function authorProfileHref(author) {
  return publicProfileUrl(author?.handle ?? '');
}
