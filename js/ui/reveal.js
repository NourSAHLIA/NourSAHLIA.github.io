import { $$ } from '../utils.js';

let io;

// Cards fade/slide in when they scroll into view. Call reveal(cards) for cards added later
// (e.g. the project cards that arrive from the database).
export function reveal(cards) {
  cards.forEach((c, i) => {
    c.style.transitionDelay = (i % 3) * 0.1 + 's';
    io.observe(c);
  });
}

export function initReveal() {
  io = new IntersectionObserver(
    (es) => es.forEach((e) => e.target.classList.toggle('in', e.isIntersecting)),
    { threshold: 0.15 },
  );
  reveal($$('.card'));
}
