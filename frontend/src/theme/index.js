import { useSyncExternalStore } from 'react';

// Light mode is the default theme across ICPC Hub. Selection persists in localStorage.
// public/theme-init.js applies the theme synchronously before first paint.
export const THEME_KEY = 'icpc.theme';
export const THEMES = ['light', 'dark'];

export const ACCENT_KEY = 'icpc.accent';
export const ACCENTS = [
  { id: 'mint', label: 'نعناعي', dark: '#22d3ae', light: '#066b5b', onDark: '#04231d', onLight: '#ffffff' },
  { id: 'forest', label: 'زمردي', dark: '#34d399', light: '#15803d', onDark: '#04231d', onLight: '#ffffff' },
  { id: 'ocean', label: 'أزرق', dark: '#38bdf8', light: '#0369a1', onDark: '#05131c', onLight: '#ffffff' },
  { id: 'ember', label: 'كهرماني', dark: '#f59e0b', light: '#b45309', onDark: '#1a1003', onLight: '#ffffff' },
];

function readStored() {
  try {
    const v = globalThis.localStorage?.getItem(THEME_KEY);
    return v === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function readStoredAccent() {
  try {
    const v = globalThis.localStorage?.getItem(ACCENT_KEY);
    return ACCENTS.some((a) => a.id === v) ? v : 'mint';
  } catch {
    return 'mint';
  }
}

let current = readStored();
let currentAccent = readStoredAccent();
const listeners = new Set();
const accentListeners = new Set();

function applyAccent(accentId, theme) {
  if (typeof document === 'undefined') return;
  const style = document.documentElement.style;
  if (!accentId || accentId === 'mint') {
    style.removeProperty('--accent');
    style.removeProperty('--accent-strong');
    style.removeProperty('--accent-soft');
    style.removeProperty('--accent-line');
    style.removeProperty('--on-accent');
    return;
  }
  const preset = ACCENTS.find((a) => a.id === accentId);
  if (!preset) return;
  const isLight = theme === 'light';
  const hex = isLight ? preset.light : preset.dark;
  style.setProperty('--accent', hex);
  style.setProperty('--accent-strong', `color-mix(in srgb, ${hex} 84%, ${isLight ? '#000' : '#fff'})`);
  style.setProperty('--accent-soft', `color-mix(in srgb, ${hex} 14%, transparent)`);
  style.setProperty('--accent-line', `color-mix(in srgb, ${hex} 38%, transparent)`);
  style.setProperty('--on-accent', isLight ? preset.onLight : preset.onDark);
}

function applyTheme(theme) {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', theme);
  const metaTheme = document.querySelector?.('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', theme === 'dark' ? '#06090E' : '#F5F7FA');
  }
  applyAccent(currentAccent, theme);
}

applyTheme(current);

export function getAccent() {
  return currentAccent;
}

export function setAccent(next) {
  const valid = ACCENTS.some((a) => a.id === next) ? next : 'mint';
  if (valid === currentAccent) return;
  currentAccent = valid;
  try {
    globalThis.localStorage?.setItem(ACCENT_KEY, valid);
  } catch {
    /* ignore */
  }
  applyAccent(valid, current);
  accentListeners.forEach((fn) => fn());
}

function subscribeAccent(fn) {
  accentListeners.add(fn);
  return () => accentListeners.delete(fn);
}

export function useAccent() {
  return useSyncExternalStore(subscribeAccent, getAccent, getAccent);
}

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
