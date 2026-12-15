import { $ } from '../utils.js';
import { TECH } from '../data/tech.js';

export function renderTechOrbit() {
  $('#orb').innerHTML = TECH.map(
    (t, i) => `<i class="t" style="--a:${i * 36}deg"><span>${t}</span></i>`,
  ).join('');
}
