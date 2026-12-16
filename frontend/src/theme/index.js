import { useSyncExternalStore } from 'react';

// الوضع الداكن هو الافتراضي (الشكل الأصلي). الاختيار بيتحفظ في localStorage.
// public/theme-init.js بيطبّق الاختيار قبل أول رسم، والملف ده بيكمّل بعد التحميل.
export const THEME_KEY = 'icpc.theme';
export const THEMES = ['dark', 'light'];

function readStored() {
  try {
    const v = globalThis.localStorage?.getItem(THEME_KEY);
    return v === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

let current = readStored();
const listeners = new Set();

function applyTheme(theme) {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', theme);
}

applyTheme(current);

export function getTheme() {
  return current;
}

function commitTheme(theme) {
  current = theme;
  try {
    globalThis.localStorage?.setItem(THEME_KEY, theme);
  } catch {
    /* storage may be blocked; the switch still works for this visit */
  }
  applyTheme(theme);
  listeners.forEach((fn) => fn());
}

function resolveOrigin(origin) {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  if (origin && Number.isFinite(origin.x) && Number.isFinite(origin.y)) {
    return { x: origin.x, y: origin.y };
  }
  if (origin && (origin.clientX || origin.clientY)) {
    return { x: origin.clientX, y: origin.clientY };
  }
  if (origin?.currentTarget?.getBoundingClientRect) {
    const r = origin.currentTarget.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  return { x: vw / 2, y: 0 };
}

export function setTheme(next, origin) {
  const theme = next === 'light' ? 'light' : 'dark';
  if (theme === current) return;

  const canAnimate =
    typeof document !== 'undefined' &&
    typeof document.startViewTransition === 'function' &&
    !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

  if (!canAnimate) {
    commitTheme(theme);
    return;
  }

  const { x, y } = resolveOrigin(origin);
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const endRadius = Math.hypot(Math.max(x, vw - x), Math.max(y, vh - y));
  const root = document.documentElement;
  root.setAttribute('data-vt', 'theme');

  try {
    const vt = document.startViewTransition(() => {
      commitTheme(theme);
    });
    vt.ready
      .then(() => {
        root.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${endRadius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 520,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            pseudoElement: '::view-transition-new(root)',
          },
        );
      })
      .catch(() => {});
    vt.finished.finally(() => {
      if (root.getAttribute('data-vt') === 'theme') root.removeAttribute('data-vt');
    });
  } catch {
    if (root.getAttribute('data-vt') === 'theme') root.removeAttribute('data-vt');
    commitTheme(theme);
  }
}

export function toggleTheme(origin) {
  setTheme(current === 'dark' ? 'light' : 'dark', origin);
}

function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function useTheme() {
  return useSyncExternalStore(subscribe, getTheme, getTheme);
}
