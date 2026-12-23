import { useEffect, useId, useRef } from 'react';
import {
  AnimatePresence,
  animate,
  motion,
  useInView,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from 'motion/react';

const SEED_COUNT = 36;
const TINT_DARK = '34, 211, 174';
const TINT_LIGHT = '13, 148, 136';
const CYAN = '6, 182, 212';

/**
 * شبكة رسم بياني خوارزمية متحركة لخلفية الهيرو (Graph Constellation):
 * عقد تطفو ببطء وحواف تتوهّج عند اقتراب المؤشر، مع احترام prefers-reduced-motion وتبديل الثيم.
 */
export function ConstellationCanvas({ className = 'lp-constellation' }) {
  const canvasRef = useRef(null);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    if (!canvas || !host) return undefined;

    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let width = 0;
    let height = 0;
    let rafId = 0;
    let onScreen = true;
    let cachedRect = null;
    let rectDirty = true;
    const pointer = { x: -9999, y: -9999, clientX: -9999, clientY: -9999, hasClient: false, active: false };

    const nodes = Array.from({ length: SEED_COUNT }, (_, i) => {
      const rx = ((i * 73 + 19) % 97) / 97;
      const ry = ((i * 41 + 31) % 89) / 89;
      const angle = ((i * 137.5) * Math.PI) / 180;
      const speed = 0.14 + (i % 5) * 0.04;
      return {
        nx: rx,
        ny: ry,
        x: 0,
        y: 0,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        r: 1.4 + (i % 3) * 0.55,
      };
    });

    function resize() {
      const rect = host.getBoundingClientRect();
      cachedRect = rect;
      rectDirty = false;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const nextW = Math.max(1, Math.round(rect.width));
      const nextH = Math.max(1, Math.round(rect.height));
      const nextCanvasW = Math.round(nextW * dpr);
      const nextCanvasH = Math.round(nextH * dpr);
      if (
        width === nextW &&
        height === nextH &&
        canvas.width === nextCanvasW &&
        canvas.height === nextCanvasH
      ) {
        return;
      }
      const prevW = width;
      const prevH = height;
      width = nextW;
      height = nextH;
      canvas.width = nextCanvasW;
      canvas.height = nextCanvasH;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      for (const n of nodes) {
        if (prevW === 0 || prevH === 0) {
          n.x = n.nx * width;
          n.y = n.ny * height;
        } else {
          n.x = (n.x / prevW) * width;
          n.y = (n.y / prevH) * height;
        }
      }
    }

    function syncPointerBounds() {
      if (!pointer.hasClient) {
        pointer.active = false;
        return;
      }
      if (!cachedRect || rectDirty) {
        cachedRect = canvas.getBoundingClientRect();
        rectDirty = false;
      }
      const rect = cachedRect;
      if (
        pointer.clientX < rect.left ||
        pointer.clientX > rect.right ||
        pointer.clientY < rect.top ||
        pointer.clientY > rect.bottom
      ) {
        pointer.active = false;
        return;
      }
      pointer.x = pointer.clientX - rect.left;
      pointer.y = pointer.clientY - rect.top;
      pointer.active = true;
    }

    function drawFrame() {
      syncPointerBounds();
      ctx.clearRect(0, 0, width, height);
      const isLight = document.documentElement.getAttribute('data-theme') !== 'dark';
      const rgb = isLight ? TINT_LIGHT : TINT_DARK;
      const linkDist = 132;
      const pointerDist = 175;
      const linkAlpha = isLight ? 0.18 : 0.22;
      const dotBase = isLight ? 0.28 : 0.34;

      // globalAlpha بدل بناء ألوان rgba جديدة لكل خط في كل فريم (GC أقل بكتير)
      ctx.lineWidth = 1;
      ctx.strokeStyle = `rgb(${rgb})`;
      ctx.fillStyle = `rgb(${rgb})`;

      for (let i = 0; i < nodes.length; i += 1) {
        const a = nodes[i];
        if (!reduceMotion) {
          a.x += a.vx;
          a.y += a.vy;
          if (a.x < 12 || a.x > width - 12) a.vx *= -1;
          if (a.y < 12 || a.y > height - 12) a.vy *= -1;
          a.x = Math.max(8, Math.min(width - 8, a.x));
          a.y = Math.max(8, Math.min(height - 8, a.y));
        }

        for (let j = i + 1; j < nodes.length; j += 1) {
          const b = nodes[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const d2 = dx * dx + dy * dy;
          if (d2 > linkDist * linkDist) continue;
          ctx.globalAlpha = (1 - Math.sqrt(d2) / linkDist) * linkAlpha;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }

        let focus = 0;
        if (pointer.active) {
          const pdx = a.x - pointer.x;
          const pdy = a.y - pointer.y;
          const pd = Math.hypot(pdx, pdy);
          if (pd < pointerDist) {
            focus = 1 - pd / pointerDist;
            ctx.globalAlpha = focus * (isLight ? 0.35 : 0.45);
            ctx.strokeStyle = `rgb(${CYAN})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(pointer.x, pointer.y);
            ctx.stroke();
            ctx.strokeStyle = `rgb(${rgb})`;
          }
        }

        ctx.globalAlpha = dotBase + focus * 0.52;
        ctx.beginPath();
        ctx.arc(a.x, a.y, a.r + focus * 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function loop() {
      if (!document.hidden && onScreen) drawFrame();
      if (!reduceMotion) {
        rafId = window.requestAnimationFrame(loop);
      }
    }

    function onPointerMove(e) {
      if (e.pointerType === 'touch') return;
      pointer.clientX = e.clientX;
      pointer.clientY = e.clientY;
      pointer.hasClient = true;
    }

    function onScroll() {
      rectDirty = true;
    }

    function onVisibilityChange() {
      if (!document.hidden && reduceMotion) drawFrame();
    }

    resize();
    if (reduceMotion) {
      drawFrame();
    } else {
      rafId = window.requestAnimationFrame(loop);
    }

    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
    ro?.observe(host);
    const io = typeof IntersectionObserver === 'function'
      ? new IntersectionObserver(
          ([entry]) => {
            onScreen = entry?.isIntersecting ?? true;
          },
          { rootMargin: '160px' },
        )
      : null;
    io?.observe(canvas);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      io?.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [reduceMotion]);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}

/**
 * كشف نصي ضبابي متدرّج كلمة بكلمة بدون تكسير الحروف العربية المتصلة.
 */
export function BlurText({ text, delay = 0, step = 0.045, className = '', ready = true }) {
  const reduceMotion = useReducedMotion();
  const str = String(text ?? '');
  if (reduceMotion || !str) {
    return className ? <span className={className}>{str}</span> : str;
  }

  const tokens = str.split(/(\s+)/);
  let wordIndex = 0;

  return (
    <span className={className || undefined}>
      {tokens.map((tok) => {
        if (!tok || /^\s+$/.test(tok)) return tok;
        const currentIdx = wordIndex;
        wordIndex += 1;
        return (
          <motion.span
            key={`${currentIdx}-${tok}`}
            className="lp-blur-word"
            style={{ display: 'inline-block' }}
            initial={{ opacity: 0, y: 12, filter: 'blur(6px)' }}
            animate={
              ready
                ? { opacity: 1, y: 0, filter: 'none' }
                : { opacity: 0, y: 12, filter: 'blur(6px)' }
            }
            transition={{
              duration: 0.48,
              delay: ready ? delay + currentIdx * step : 0,
              ease: [0.22, 1, 0.36, 1],
            }}
          >
            <span className="lp-blur-ink">{tok}</span>
          </motion.span>
        );
      })}
    </span>
  );
}

/**
 * حاوية مغناطيسية مرنة تجذب زر الـ CTA بلطف نحو المؤشر (مع إيقافها تحت تقليل الحركة).
 */
export function Magnetic({ children, strength = 0.22, max = 9, className = '' }) {
  const reduceMotion = useReducedMotion();
  const ref = useRef(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 280, damping: 20, mass: 0.25 });
  const sy = useSpring(y, { stiffness: 280, damping: 20, mass: 0.25 });

  if (reduceMotion) {
    return (
      <span className={className || undefined} style={{ display: 'inline-flex' }}>
        {children}
      </span>
    );
  }

  function handlePointerMove(e) {
    const el = ref.current;
    if (!el || e.pointerType === 'touch') return;
    const rect = el.getBoundingClientRect();
    const dx = (e.clientX - (rect.left + rect.width / 2)) * strength;
    const dy = (e.clientY - (rect.top + rect.height / 2)) * strength;
    x.set(Math.max(-max, Math.min(max, dx)));
    y.set(Math.max(-max, Math.min(max, dy)));
  }

  function handlePointerLeave() {
    x.set(0);
    y.set(0);
  }

  return (
    <motion.span
      ref={ref}
      className={className || undefined}
      style={{ x: sx, y: sy, display: 'inline-flex' }}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      {children}
    </motion.span>
  );
}

function formatTickValue(val, format) {
  const rounded = Math.round(val);
  return format ? rounded.toLocaleString('en-US') : String(rounded);
}

/**
 * عدّاد رقمي سلس يبدأ عند دخول العنصر في مجال الرؤية (مع احترام reduced-motion).
 */
export function NumberTicker({ value, format = true, className = '', ready = true, startAtValue = false }) {
  const num = Number(value);
  const finite = Number.isFinite(num);
  const reduceMotion = useReducedMotion();
  const ref = useRef(null);
  const isInView = useInView(ref, { once: true, amount: 0.3 });
  const prevRef = useRef(startAtValue && finite ? num : 0);

  useEffect(() => {
    const el = ref.current;
    if (!el || !finite) return undefined;
    if (reduceMotion) {
      el.textContent = formatTickValue(num, format);
      prevRef.current = num;
      return undefined;
    }
    if (!isInView || !ready) return undefined;

    const from = prevRef.current;
    const controls = animate(from, num, {
      duration: 0.85,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => {
        if (ref.current) ref.current.textContent = formatTickValue(latest, format);
      },
      onComplete: () => {
        prevRef.current = num;
      },
    });

    return () => controls.stop();
  }, [num, finite, format, isInView, ready, reduceMotion]);

  return (
    <span ref={ref} className={className || undefined}>
      {finite ? formatTickValue(reduceMotion || startAtValue ? num : 0, format) : '—'}
    </span>
  );
}

/**
 * عدّاد أرقام دوّار (Odometer) للساعات والمؤشرات على طريقة لوحة Fernly.
 */
export function OdometerDigits({ value, className = '' }) {
  const reduceMotion = useReducedMotion();
  const str = String(value ?? '');
  if (reduceMotion) {
    return (
      <span className={`mk-odo ${className}`.trim()} dir="ltr">
        {str}
      </span>
    );
  }

  return (
    <span className={`mk-odo ${className}`.trim()} dir="ltr" aria-label={str}>
      <span className="mk-odo__track" aria-hidden="true">
        {str.split('').map((ch, idx) => {
          if (ch >= '0' && ch <= '9') {
            const d = Number(ch);
            return (
              <span key={idx} className="mk-odo-col">
                <motion.span
                  className="mk-odo-reel"
                  initial={false}
                  animate={{ y: `${-d * 10}%` }}
                  transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                >
                  {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                    <span key={n} className="mk-odo-digit">{n}</span>
                  ))}
                </motion.span>
              </span>
            );
          }
          return (
            <span key={idx} className="mk-odo-sep">
              {ch}
            </span>
          );
        })}
      </span>
    </span>
  );
}

/**
 * مقياس قوس نصفي بتدرج وخطوط مائلة متبقية على طريقة Fernly.
 */
export function SemiGauge({ value = 0, secondary = 0, label = '', sublabel = '', className = '' }) {
  const reduceMotion = useReducedMotion();
  const ref = useRef(null);
  const isInView = useInView(ref, { once: true, amount: 0.25 });
  const rawId = useId();
  const patId = `mk-hatch-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const p1 = Math.max(0, Math.min(100, Number(value) || 0));
  const p2 = Math.max(0, Math.min(100 - p1, Number(secondary) || 0));
  const show = reduceMotion || isInView;
  const D = 'M32 120a98 98 0 0 1 196 0';

  return (
    <div ref={ref} className={`mk-gauge ${className}`.trim()}>
      <svg viewBox="0 0 260 142" className="mk-gauge__svg" aria-hidden="true">
        <defs>
          <pattern id={patId} patternUnits="userSpaceOnUse" width="8" height="8">
            <rect width="8" height="8" style={{ fill: 'var(--surface)' }} />
            <path d="M-2 2l4-4M0 8l8-8M6 10l4-4" style={{ stroke: 'rgba(var(--tint), 0.24)', strokeWidth: 2 }} />
          </pattern>
        </defs>
        <path
          d={D}
          pathLength={100}
          fill="none"
          strokeWidth={34}
          strokeLinecap="round"
          style={{ stroke: `url(#${patId})` }}
        />
        {p2 > 0 && (
          <motion.path
            d={D}
            pathLength={100}
            fill="none"
            strokeWidth={34}
            strokeLinecap="round"
            style={{ stroke: 'rgba(var(--tint), 0.26)' }}
            initial={false}
            animate={{
              strokeDasharray: show ? `${p1 + p2} 100` : '0 100',
              opacity: show ? 1 : 0,
            }}
            transition={{ duration: reduceMotion ? 0 : 1.05, ease: [0.65, 0, 0.35, 1], delay: 0.1 }}
          />
        )}
        <motion.path
          d={D}
          pathLength={100}
          fill="none"
          strokeWidth={34}
          strokeLinecap="round"
          style={{ stroke: 'var(--accent)' }}
          initial={false}
          animate={{
            strokeDasharray: show ? `${p1} 100` : '0 100',
            opacity: show && p1 > 0.4 ? 1 : 0,
          }}
          transition={{ duration: reduceMotion ? 0 : 1.15, ease: [0.65, 0, 0.35, 1], delay: 0.15 }}
        />
      </svg>
      <div className="mk-gauge__center">
        <strong className="num">
          <NumberTicker value={Math.round(p1)} />%
        </strong>
        {label && <span>{label}</span>}
        {sublabel && <small>{sublabel}</small>}
      </div>
    </div>
  );
}

const BALLOON_PRESETS = [
  { x: -70, drift: -22, color: '#059669', size: 31, rotate: -8 },
  { x: -36, drift: 14, color: '#0284c7', size: 35, rotate: 5 },
  { x: 0, drift: -5, color: '#d97706', size: 38, rotate: -2 },
  { x: 38, drift: 22, color: '#e11d48', size: 34, rotate: 7 },
  { x: 72, drift: 30, color: '#0d9488', size: 30, rotate: 10 },
];

/** خمس بالونات خفيفة للاحتفال بالقبول، بمدة 1.8 ثانية ومن غير أي layout shift. */
export function IcpcBalloonBurst({ triggerKey }) {
  const reduceMotion = useReducedMotion();
  if (reduceMotion || triggerKey === null || triggerKey === undefined) return null;

  return (
    <div className="mk-balloon-burst" aria-hidden="true">
      <AnimatePresence>
        {BALLOON_PRESETS.map((balloon, index) => (
          <motion.svg
            key={`${triggerKey}-${index}`}
            className="mk-balloon"
            viewBox="0 0 36 66"
            style={{ left: `calc(50% + ${balloon.x}px)`, width: balloon.size }}
            initial={{ opacity: 0, y: 12, x: 0, scale: 0.68, rotate: 0 }}
            animate={{
              opacity: [0, 1, 1, 0],
              y: -155,
              x: balloon.drift,
              scale: [0.68, 1, 1, 0.94],
              rotate: [0, balloon.rotate, balloon.rotate * -0.45, balloon.rotate * 0.3],
            }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.8, times: [0, 0.18, 0.72, 1], ease: [0.22, 1, 0.36, 1] }}
          >
            <path
              d="M18 2C8.6 2 3 10.2 3 20.2 3 31.8 10.5 42 18 42s15-10.2 15-21.8C33 10.2 27.4 2 18 2Z"
              fill={balloon.color}
            />
            <ellipse cx="11.5" cy="13" rx="3.8" ry="7" fill="rgba(255,255,255,0.56)" transform="rotate(24 11.5 13)" />
            <path d="m15 41 3 5 3-5" fill={balloon.color} />
            <path d="M18 46c-5 7 6 8 1 17" fill="none" stroke="var(--muted-2)" strokeWidth="1.2" strokeLinecap="round" />
          </motion.svg>
        ))}
      </AnimatePresence>
    </div>
  );
}
