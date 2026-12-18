import React, { useEffect, useRef, useState } from 'react';
import { toWebpSrcSet, toWebpUrl } from './ProductVisual';

export const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

export const SPRING_SNAPPY = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 36,
  mass: 0.8,
};

const EASE_CSS = 'cubic-bezier(0.16, 1, 0.3, 1)';

// Shared single IntersectionObserver for all one-shot scroll reveals
type ObserverCallback = () => void;
let sharedObserver: IntersectionObserver | null = null;
const observerCallbacks = new WeakMap<Element, ObserverCallback>();

function observeOnce(el: Element, cb: ObserverCallback): () => void {
  if (typeof IntersectionObserver === 'undefined') {
    cb();
    return () => {};
  }
  if (!sharedObserver) {
    sharedObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const fn = observerCallbacks.get(entry.target);
            if (fn) {
              observerCallbacks.delete(entry.target);
              sharedObserver?.unobserve(entry.target);
              fn();
            }
          }
        }
      },
      { threshold: 0.01 },
    );
  }
  observerCallbacks.set(el, cb);
  sharedObserver.observe(el);
  return () => {
    observerCallbacks.delete(el);
    sharedObserver?.unobserve(el);
  };
}

// Shared passive scroll + rAF dispatcher (zero React re-renders during scroll)
const scrollListeners = new Set<() => void>();
let scrollRaf = 0;

function flushScroll() {
  scrollRaf = 0;
  for (const fn of scrollListeners) fn();
}

function handleWindowScroll() {
  if (!scrollRaf) {
    scrollRaf = window.requestAnimationFrame(flushScroll);
  }
}

export function subscribeScroll(fn: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  if (scrollListeners.size === 0) {
    window.addEventListener('scroll', handleWindowScroll, { passive: true });
    window.addEventListener('resize', handleWindowScroll, { passive: true });
  }
  scrollListeners.add(fn);
  return () => {
    scrollListeners.delete(fn);
    if (scrollListeners.size === 0) {
      window.removeEventListener('scroll', handleWindowScroll);
      window.removeEventListener('resize', handleWindowScroll);
      if (scrollRaf) {
        window.cancelAnimationFrame(scrollRaf);
        scrollRaf = 0;
      }
    }
  };
}

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  return reduced;
}

interface RevealProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  delay?: number;
  y?: number;
  duration?: number;
  className?: string;
}

/**
 * Compositor-only scroll reveal backed by a single shared IntersectionObserver.
 */
export function Reveal({
  children,
  delay = 0,
  y = 20,
  duration = 0.58,
  className = '',
  style,
  ...rest
}: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = usePrefersReducedMotion();
  const [visible, setVisible] = useState(reduced);

  useEffect(() => {
    if (reduced || visible || !ref.current) return;
    return observeOnce(ref.current, () => setVisible(true));
  }, [reduced, visible]);

  return (
    <div
      ref={ref}
      className={className}
      style={{
        opacity: visible ? 1 : 0,
        transform: visible ? 'translate3d(0, 0, 0)' : `translate3d(0, ${y}px, 0)`,
        transition: reduced
          ? undefined
          : `opacity ${duration}s ${EASE_CSS} ${delay}s, transform ${duration}s ${EASE_CSS} ${delay}s`,
        ...style,
      }}
      {...rest}
    >
      {children}
    </div>
  );
}

/**
 * Upward masked editorial headline reveal.
 * Renders immediately visible when `onMount` is true so above-the-fold LCP is never delayed.
 */
export function MaskText({
  children,
  delay = 0,
  className = '',
  onMount = false,
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
  onMount?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = usePrefersReducedMotion();
  const [visible, setVisible] = useState(reduced || onMount);

  useEffect(() => {
    if (onMount || reduced || visible || !ref.current) return;
    return observeOnce(ref.current, () => setVisible(true));
  }, [onMount, reduced, visible]);

  if (reduced || onMount) {
    return (
      <div className={className}>
        {children}
      </div>
    );
  }

  return (
    <div ref={ref} className="overflow-hidden">
      <div
        className={className}
        style={{
          opacity: visible ? 1 : 0.01,
          transform: visible ? 'translate3d(0, 0, 0)' : 'translate3d(0, 100%, 0)',
          transition: `opacity 0.72s ${EASE_CSS} ${delay}s, transform 0.72s ${EASE_CSS} ${delay}s`,
        }}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * Subtle magnetic pull wrapper for primary buttons using direct DOM transforms.
 */
export function MagneticButton({
  children,
  className = '',
  strength = 0.18,
}: {
  children: React.ReactNode;
  className?: string;
  strength?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = usePrefersReducedMotion();

  if (reduced) return <div className={`inline-block ${className}`}>{children}</div>;

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const dx = Math.max(-8, Math.min(8, (e.clientX - (rect.left + rect.width / 2)) * strength));
    const dy = Math.max(-6, Math.min(6, (e.clientY - (rect.top + rect.height / 2)) * strength));
    ref.current.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
  };

  const onLeave = () => {
    if (ref.current) ref.current.style.transform = 'translate3d(0, 0, 0)';
  };

  return (
    <div
      ref={ref}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      className={`inline-block transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${className}`}
    >
      {children}
    </div>
  );
}

/**
 * Scroll-linked vertical parallax image band driven by shared rAF scroll listener.
 */
export function ParallaxMedia({
  src,
  alt,
  className = '',
  imgClassName = '',
  children,
}: {
  src: string;
  alt: string;
  className?: string;
  imgClassName?: string;
  children?: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const picRef = useRef<HTMLElement>(null);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    if (reduced) return;
    const update = () => {
      const el = ref.current;
      const pic = picRef.current;
      if (!el || !pic) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 1;
      if (rect.bottom < 0 || rect.top > vh) return;
      const progress = Math.max(0, Math.min(1, (vh - rect.top) / (vh + rect.height)));
      const yPct = -9 + progress * 18;
      const scale = 1.14 - Math.sin(progress * Math.PI) * 0.05;
      pic.style.transform = `translate3d(0, ${yPct.toFixed(2)}%, 0) scale(${scale.toFixed(3)})`;
    };
    return subscribeScroll(update);
  }, [reduced]);

  const webpSrcSet = toWebpSrcSet(src);
  const webpSrc = toWebpUrl(src);

  return (
    <div ref={ref} className={`relative overflow-hidden ${className}`}>
      <picture
        ref={picRef}
        className="block w-full h-full will-change-transform"
        style={reduced ? undefined : { transform: 'scale(1.12)' }}
      >
        {(webpSrcSet || webpSrc) && (
          <source
            srcSet={webpSrcSet ?? webpSrc!}
            sizes={webpSrcSet ? '100vw' : undefined}
            type="image/webp"
          />
        )}
        <img
          src={src}
          alt={alt}
          width={1376}
          height={768}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className={`w-full h-full object-cover object-center ${imgClassName}`}
        />
      </picture>
      {children}
    </div>
  );
}

/**
 * Seamless infinite horizontal editorial ticker ribbon (RTL-safe, pauses on hover).
 */
export function KineticMarquee({
  items,
  className = '',
}: {
  items: string[];
  className?: string;
}) {
  return (
    <div
      dir="ltr"
      className={`w-full overflow-hidden select-none border-b border-white/10 bg-[#060709] text-white/85 ${className}`}
    >
      <div className="marquee-track py-3.5 text-[11px] sm:text-xs font-mono-num tracking-[0.18em] uppercase">
        {[0, 1].map((dup) => (
          <div key={dup} aria-hidden={dup === 1} className="flex items-center shrink-0">
            {items.map((label, idx) => (
              <span key={`${dup}-${idx}`} className="inline-flex items-center whitespace-nowrap">
                <span className="px-6 sm:px-8">{label}</span>
                <span aria-hidden="true" className="w-1.5 h-1.5 bg-[#C8102E] shrink-0" />
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Staggered grid wrapper for uniform collections.
 */
export function StaggerGroup({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
  stagger?: number;
}) {
  return <div className={className}>{children}</div>;
}

export function StaggerItem({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Reveal y={16} duration={0.48} className={className}>
      {children}
    </Reveal>
  );
}

/**
 * Pointer-tracking hairline spotlight container (zero React re-renders).
 */
export function SpotlightBox({
  children,
  tone = 'dark',
  className = '',
}: {
  children: React.ReactNode;
  tone?: 'dark' | 'light';
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    ref.current.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    ref.current.style.setProperty('--my', `${e.clientY - rect.top}px`);
  };

  return (
    <div
      ref={ref}
      onPointerMove={handlePointerMove}
      className={`${tone === 'dark' ? 'spotlight-dark' : 'spotlight-light'} ${className}`}
    >
      {children}
    </div>
  );
}

/**
 * Razor-thin 2px crimson scroll progress line anchored at the bottom edge of the header.
 */
export function ScrollProgressRule() {
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const update = () => {
      const bar = barRef.current;
      if (!bar) return;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = max > 0 ? Math.max(0, Math.min(1, window.scrollY / max)) : 0;
      bar.style.transform = `scaleX(${ratio.toFixed(4)})`;
    };
    return subscribeScroll(update);
  }, []);

  return (
    <div
      ref={barRef}
      aria-hidden="true"
      style={{ transform: 'scaleX(0)' }}
      className="h-[2px] w-full bg-[#C8102E] origin-left rtl:origin-right pointer-events-none transition-transform duration-100 ease-out"
    />
  );
}

/**
 * Smooth tabular-numeral counter supporting Persian/English locale formatting.
 */
export function AnimatedNumber({
  value,
  locale,
  prefix = '',
  suffix = '',
}: {
  value: number;
  locale: 'en' | 'fa';
  prefix?: string;
  suffix?: string;
}) {
  const formatted = new Intl.NumberFormat(locale === 'fa' ? 'fa-IR' : 'en-US').format(value);
  return (
    <span className="font-mono-num">
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

/**
 * Close modals/drawers cleanly with the Escape key.
 */
export function useEscapeKey(active: boolean, onEscape: () => void) {
  useEffect(() => {
    if (!active) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onEscape();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [active, onEscape]);
}

/**
 * Prevent background page scrolling while a drawer or modal is open.
 */
export function useBodyScrollLock(locked: boolean) {
  useEffect(() => {
    if (!locked) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [locked]);
}
