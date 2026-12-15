import { $ } from '../utils.js';
import { MARQUEE_TOP, MARQUEE_BOTTOM } from '../data/skills-marquee.js';

export function renderMarquee() {
  $('#m1').innerHTML = [...MARQUEE_TOP, ...MARQUEE_TOP].map((x) => `<span>${x}</span>`).join('');
  $('#m2').innerHTML = [...MARQUEE_BOTTOM, ...MARQUEE_BOTTOM]
    .map((x) => `<span>${x}</span>`)
    .join('');
}
