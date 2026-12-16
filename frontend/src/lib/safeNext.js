/**
 * أدوات آمنة لمسار العودة بعد تسجيل الدخول (?next=...) ومنع أي Open Redirect،
 * وتحديد الصفحة الرئيسية للعمل (Workspace) لكل دور.
 */

const AUTH_PATHS_RE = /^\/(?:login|forgot-password|reset-password|confirm-email)(?:[/?#]|$)/i;
const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]/;

export function safeNextPath(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (CONTROL_CHARS_RE.test(trimmed)) return null;
  if (!trimmed.startsWith('/')) return null;
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return null;
  if (AUTH_PATHS_RE.test(trimmed)) return null;
  return trimmed;
}

export function workspaceHomeFor(role) {
  if (role === 'admin') return '/admin';
  if (role === 'coach') return '/coach';
  return '/problems';
}
