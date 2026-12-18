import React, { forwardRef, useEffect, useRef, useState } from 'react';
import { Box, Card, TableRow } from '@mui/material';
import { keyframes } from '@emotion/react';

// ---------- Brand colours (maroon + gold) ----------
export const brand = {
  wine: '#2E0810',      // deepest background
  deep: '#45101C',
  dark: '#5C0F1B',
  main: '#8B1E2E',      // maroon
  light: '#B23A48',
  rose: '#F4D6DB',
  gold: '#E0B15C',
  goldLight: '#F3D9A4',
};

export const gradients = {
  maroon: `linear-gradient(135deg, ${brand.dark}, ${brand.main} 55%, ${brand.light})`,
  sidebar: `linear-gradient(180deg, ${brand.wine} 0%, ${brand.deep} 55%, ${brand.dark} 100%)`,
  gold: `linear-gradient(90deg, ${brand.goldLight}, ${brand.gold})`,
};

// ---------- Keyframes ----------
export const fadeUp = keyframes`
  from { opacity: 0; transform: translateY(18px); }
  to   { opacity: 1; transform: none; }
`;
export const fadeIn = keyframes`
  from { opacity: 0; }
  to   { opacity: 1; }
`;
export const scaleIn = keyframes`
  from { opacity: 0; transform: scale(0.94); }
  to   { opacity: 1; transform: none; }
`;
export const slideInLeft = keyframes`
  from { opacity: 0; transform: translateX(-16px); }
  to   { opacity: 1; transform: none; }
`;
// Infinite animations only touch opacity/transform, which the GPU composites without repainting
// (animating box-shadow or background-position repaints every frame).
const glowOpacity = keyframes`
  0%, 100% { opacity: 0.25; }
  50%      { opacity: 1; }
`;
export const sweep = keyframes`
  from { transform: translateX(-100%); }
  to   { transform: translateX(100%); }
`;

/**
 * Pulsing glow: a fixed shadow on a pseudo-element whose opacity pulses.
 * The element keeps `baseShadow`; the glow in `color` fades in and out on top.
 * The element must be positioned (relative/absolute) so the pseudo-element sits on it.
 */
export const pulseGlow = (color, baseShadow = '0 6px 18px rgba(139,30,46,0.45)', seconds = 4) => ({
  boxShadow: baseShadow,
  '&::after': {
    content: '""', position: 'absolute', inset: 0, borderRadius: 'inherit', pointerEvents: 'none',
    boxShadow: `0 6px 30px ${color}`,
    animation: `${glowOpacity} ${seconds}s ease-in-out infinite`,
    willChange: 'opacity',
  },
});
export const shimmer = keyframes`
  from { background-position: -200% 0; }
  to   { background-position: 200% 0; }
`;
export const growBar = keyframes`
  from { transform: scaleY(0); }
  to   { transform: scaleY(1); }
`;

/**
 * Entrance animation that starts after `delayMs`, for staggering items one after another.
 * fill-mode `backwards`: the first frame (invisible) applies during the delay, and once the
 * animation ends it lets go of the element. (`both` would keep holding `transform: none`,
 * which silently cancels hover transforms such as card lifts.) The keyframes end on the
 * element's natural state, so letting go causes no jump.
 */
export const enter = (delayMs = 0, animation = fadeUp, durationMs = 550) => ({
  animation: `${animation} ${durationMs}ms cubic-bezier(.2,.8,.2,1) ${delayMs}ms backwards`,
});

/** Stagger delay for the i-th row of a list, capped so long lists don't wait forever. */
export const stagger = (index, stepMs = 45, maxMs = 600) => Math.min(index * stepMs, maxMs);

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Animates a number from 0 to `target` (ease-out). Returns the current value. */
export function useCountUp(target, durationMs = 1000) {
  const [value, setValue] = useState(prefersReducedMotion() ? target : 0);
  const frame = useRef(null);
  useEffect(() => {
    const end = Number(target) || 0;
    if (prefersReducedMotion()) { setValue(end); return undefined; }
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / durationMs);
      setValue(end * (1 - Math.pow(1 - t, 3)));
      if (t < 1) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame.current);
  }, [target, durationMs]);
  return value;
}

// =====================================================================================
// Scroll reveal, marquee, sweep shine, pulse halo, icon settle, drawn underline, sparkle.
// Techniques only touch opacity/transform (and SVG stroke) so they stay cheap to render;
// the global prefers-reduced-motion rule in theme.jsx turns them off.
// =====================================================================================

export const marquee = keyframes`
  from { transform: translateX(0); }
  to   { transform: translateX(-50%); }
`;
/** Light streak for buttons: slides across once, then waits (40%..100% parked off to the right). */
export const sweepShine = keyframes`
  0%       { transform: translateX(-160%) skewX(-20deg); }
  40%, to  { transform: translateX(260%) skewX(-20deg); }
`;
export const pulseHalo = keyframes`
  0%, 100% { opacity: 0.35; transform: scale(0.96); }
  50%      { opacity: 0.8;  transform: scale(1.12); }
`;
/** Icon pops in large, overshoots small, then settles. */
export const iconSettle = keyframes`
  0%   { opacity: 0; transform: translateY(-10px) scale(2.2); }
  35%  { opacity: 1; transform: translateY(-4px) scale(1.5); }
  65%  { transform: scale(0.92); }
  82%  { transform: scale(1.06); }
  100% { opacity: 1; transform: none; }
`;
export const drawStroke = keyframes`
  from { stroke-dashoffset: 1; opacity: 0.3; }
  30%  { opacity: 1; }
  to   { stroke-dashoffset: 0; opacity: 1; }
`;
export const ripple = keyframes`
  from { opacity: 0.8; transform: translate(-50%, -50%) scale(1); }
  to   { opacity: 0;   transform: translate(-50%, -50%) scale(6); }
`;
export const sparkle = keyframes`
  0%, 100% { opacity: 0; transform: scale(0) rotate(0deg); }
  45%      { opacity: 1; transform: scale(1.25) rotate(90deg); }
  70%      { opacity: 0.8; transform: scale(0.6) rotate(180deg); }
  90%      { opacity: 0; transform: scale(0) rotate(270deg); }
`;

/**
 * True once the element has scrolled into view (10% visible, 40px early). Stays true, so the
 * reveal plays once. Falls back to visible where IntersectionObserver is unavailable.
 */
export function useInView({ threshold = 0.1, rootMargin = '40px' } = {}) {
  const ref = useRef(null);
  const [inView, setInView] = useState(typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    const el = ref.current;
    if (!el || inView) return undefined;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setInView(true); observer.disconnect(); }
    }, { threshold, rootMargin });
    observer.observe(el);
    return () => observer.disconnect();
  }, [inView, threshold, rootMargin]);
  return [ref, inView];
}

/** sx for a scroll-revealed element: hidden until in view, then the entrance animation. */
export const reveal = (inView, delayMs = 0, animation = fadeUp) =>
  inView ? enter(delayMs, animation) : { opacity: 0 };

const mergeRefs = (...refs) => (node) => refs.forEach((r) => {
  if (typeof r === 'function') r(node); else if (r) r.current = node;
});

/** Box that fades up when scrolled into view. */
export const Reveal = forwardRef(({ delay = 0, animation, sx, ...props }, outerRef) => {
  const [ref, inView] = useInView();
  return <Box ref={mergeRefs(ref, outerRef)} sx={{ ...reveal(inView, delay, animation), ...sx }} {...props} />;
});

/** Card that fades up when scrolled into view. */
export const RevealCard = forwardRef(({ delay = 0, sx, ...props }, outerRef) => {
  const [ref, inView] = useInView();
  return <Card ref={mergeRefs(ref, outerRef)} sx={{ ...reveal(inView, delay), ...sx }} {...props} />;
});

/** Table row that fades up when scrolled into view (rows in the same screen stagger slightly). */
export const RevealRow = forwardRef(({ index = 0, sx, ...props }, outerRef) => {
  const [ref, inView] = useInView({ threshold: 0 });
  return <TableRow ref={mergeRefs(ref, outerRef)} sx={{ ...reveal(inView, (index % 12) * 40), ...sx }} {...props} />;
});

/**
 * Endless horizontal ticker. The items are rendered twice and slid left by 50%, so the loop is
 * seamless. Pauses on hover. `secondsPerItem` keeps the speed similar for short and long lists.
 */
export function Marquee({ items, renderItem, secondsPerItem = 4, reverse = false, gap = 2, sx }) {
  if (!items?.length) return null;
  const duration = Math.max(12, items.length * secondsPerItem);
  const row = (copy) => items.map((item, i) => (
    <Box key={`${copy}-${i}`} aria-hidden={copy === 1} sx={{ flexShrink: 0, mr: gap }}>{renderItem(item, i)}</Box>
  ));
  return (
    <Box sx={{
      overflow: 'hidden', position: 'relative',
      maskImage: 'linear-gradient(90deg, transparent, #000 8%, #000 92%, transparent)',
      WebkitMaskImage: 'linear-gradient(90deg, transparent, #000 8%, #000 92%, transparent)',
      '&:hover .marquee-track': { animationPlayState: 'paused' },
      ...sx,
    }}>
      <Box className="marquee-track" sx={{
        display: 'flex', width: 'max-content', willChange: 'transform',
        animation: `${marquee} ${duration}s linear infinite`,
        animationDirection: reverse ? 'reverse' : 'normal',
      }}>
        {row(0)}{row(1)}
      </Box>
    </Box>
  );
}

/** Hand-drawn underline that draws itself under the text it wraps. */
export function DrawnUnderline({ children, color = brand.gold, delayMs = 600, thickness = 4 }) {
  return (
    <Box component="span" sx={{ position: 'relative', display: 'inline-block' }}>
      {children}
      <Box component="svg" aria-hidden viewBox="0 0 200 12" preserveAspectRatio="none" sx={{
        position: 'absolute', left: '-2%', bottom: '-0.2em', width: '104%', height: '0.34em',
        overflow: 'visible', pointerEvents: 'none',
      }}>
        {/* pathLength="1" lets the dash animation run from 1 to 0 whatever the real length is. */}
        <Box component="path"
          d="M2 8 C 40 2, 80 2, 110 6 S 170 11, 198 4"
          pathLength="1"
          fill="none" stroke={color} strokeWidth={thickness} strokeLinecap="round"
          sx={{
            strokeDasharray: 1,
            strokeDashoffset: 1,
            animation: `${drawStroke} 1.1s cubic-bezier(.65,0,.35,1) ${delayMs}ms forwards`,
          }}
        />
      </Box>
    </Box>
  );
}

/** Small four-point star that pops and spins in a loop. */
export function Sparkle({ size = 14, color = brand.goldLight, delay = 0, duration = 2.4, sx }) {
  return (
    <Box component="svg" aria-hidden viewBox="0 0 24 24" sx={{
      position: 'absolute', width: size, height: size, pointerEvents: 'none',
      animation: `${sparkle} ${duration}s ease-in-out ${delay}s infinite`,
      filter: `drop-shadow(0 0 4px ${brand.gold})`,
      ...sx,
    }}>
      <path d="M12 0 C13 8 16 11 24 12 C16 13 13 16 12 24 C11 16 8 13 0 12 C8 11 11 8 12 0 Z" fill={color} />
    </Box>
  );
}
