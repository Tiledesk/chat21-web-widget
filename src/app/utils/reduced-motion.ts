/**
 * true when the user asked the system for less motion (prefers-reduced-motion: reduce).
 * The CSS animations already follow it (sass/animations.scss); this is for the motion made
 * in JavaScript: smooth scrolling, animated bars (WCAG 2.3.3, EN 301 549 9.2.3.3).
 */
export function prefersReducedMotion(): boolean {
  try {
    return typeof window !== 'undefined'
      && typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (e) {
    return false;
  }
}
