import { useEffect, useRef, useState } from 'react';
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

// Entrance keyframes end on `transform: none` (not translate(0)), so an element that keeps its
// final frame does not become the containing block for position: fixed/sticky descendants.

/**
 * Entrance animation that starts after `delayMs`, for staggering items one after another.
 * Elements start invisible and end visible (animation-fill-mode: both).
 */
export const enter = (delayMs = 0, animation = fadeUp, durationMs = 550) => ({
  animation: `${animation} ${durationMs}ms cubic-bezier(.2,.8,.2,1) ${delayMs}ms both`,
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
