import { $$ } from '../utils.js';
import { state } from '../state.js';

export function initScrollSpy() {
  const secs = $$('.sec'),
    links = $$('nav .l a');
  function track() {
    const m = innerHeight * 0.5;
    secs.forEach((s, i) => {
      const r = s.getBoundingClientRect();
      if (r.top <= m && r.bottom > m) {
        state.th = +s.dataset.h;
        links.forEach((a, j) => a.classList.toggle('on', j == i));
      }
    });
  }
  addEventListener('scroll', track, { passive: true });
  track();
}
