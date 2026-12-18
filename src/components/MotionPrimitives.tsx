import React, { useEffect, useRef, useState } from 'react';
import {
  animate,
  motion,
  useInView,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type HTMLMotionProps,
} from 'motion/react';

export const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

export const SPRING_SNAPPY = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 36,
  mass: 0.8,
};

interface RevealProps extends HTMLMotionProps<'div'> {
  children: React.ReactNode;
  delay?: number;
  y?: number;
  duration?: number;
  className?: string;
}

/**
 * Compositor-only scroll reveal that guarantees content is never stuck hidden
 * even on very tall mobile sections (`amount: 'some'`).
 */
export function Reveal({
  children,
  delay = 0,
  y = 20,
  duration = 0.58,
  className = '',
  ...rest
}: RevealProps) {
  const reduced = useReducedMotion();

  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 'some' }}
      transition={{ duration, delay, ease: EASE_OUT_EXPO }}
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

/**
 * Upward masked editorial headline reveal (Apple / luxury flagship feel).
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
  const reduced = useReducedMotion();
  if (reduced) return <div className={className}>{children}</div>;

  return (
    <div className="overflow-hidden">
      <motion.div
        initial={onMount ? { y: '36%', opacity: 1 } : { y: '104%', opacity: 0.01 }}
        {...(onMount
          ? { animate: { y: '0%', opacity: 1 } }
          : { whileInView: { y: '0%', opacity: 1 }, viewport: { once: true, amount: 'some' } })}
        transition={{ duration: onMount ? 0.48 : 0.78, delay, ease: EASE_OUT_EXPO }}
        className={className}
      >
        {children}
      </motion.div>
    </div>
  );
}

/**
 * Subtle spring-physics magnetic pull wrapper for flagship primary buttons.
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
  const reduced = useReducedMotion();
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const x = useSpring(rawX, { stiffness: 320, damping: 24, mass: 0.5 });
  const y = useSpring(rawY, { stiffness: 320, damping: 24, mass: 0.5 });

  if (reduced) return <div className={`inline-block ${className}`}>{children}</div>;

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    rawX.set(Math.max(-8, Math.min(8, dx * strength)));
    rawY.set(Math.max(-6, Math.min(6, dy * strength)));
  };

  const onLeave = () => {
    rawX.set(0);
    rawY.set(0);
  };

  return (
    <motion.div
      ref={ref}
      style={{ x, y }}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      className={`inline-block ${className}`}
    >
      {children}
    </motion.div>
  );
}

/**
 * Scroll-linked vertical parallax image band (compositor-only transform).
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
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start'],
  });
  const y = useTransform(scrollYProgress, [0, 1], ['-9%', '9%']);
  const scale = useTransform(scrollYProgress, [0, 0.5, 1], [1.14, 1.09, 1.14]);

  const webpSrc =
    src.startsWith('/src/assets/images/') && src.endsWith('.jpg') ? `${src.slice(0, -4)}.webp` : null;

  return (
    <div ref={ref} className={`relative overflow-hidden ${className}`}>
      <motion.picture
        style={reduced ? undefined : { y, scale }}
        className="block w-full h-full will-change-transform"
      >
        {webpSrc && <source srcSet={webpSrc} type="image/webp" />}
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
      </motion.picture>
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
  stagger = 0.055,
}: {
  children: React.ReactNode;
  className?: string;
  stagger?: number;
}) {
  const reduced = useReducedMotion();
  if (reduced) return <div className={className}>{children}</div>;

  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 'some' }}
      variants={{
        hidden: {},
        visible: { transition: { staggerChildren: stagger } },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const reduced = useReducedMotion();
  if (reduced) return <div className={className}>{children}</div>;

  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 16 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.48, ease: EASE_OUT_EXPO },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Pointer-tracking hairline spotlight container.
 * Updates CSS custom properties directly on the DOM node for 60fps hover glow
 * with zero React re-renders.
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
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 280,
    damping: 34,
    restDelta: 0.001,
  });

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX }}
      className="h-[2px] w-full bg-[#C8102E] origin-left rtl:origin-right pointer-events-none"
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
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 'some' });
  const reduced = useReducedMotion();
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    if (!inView || reduced || value <= 0) {
      setDisplay(value);
      return;
    }
    const startFrom = Math.max(1, Math.round(value * 0.72));
    const controls = animate(startFrom, value, {
      duration: 0.72,
      ease: EASE_OUT_EXPO,
      onUpdate: (latest) => setDisplay(Math.round(latest)),
    });
    return () => controls.stop();
  }, [inView, reduced, value]);

  const formatted = new Intl.NumberFormat(locale === 'fa' ? 'fa-IR' : 'en-US').format(display);

  return (
    <span ref={ref} className="font-mono-num">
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
