import { $, $$ } from '../utils.js';

export function initNav() {
  const nv = $('#nv');
  $('#mb').onclick = () => nv.classList.toggle('open');
  $$('nav a').forEach((a) => (a.onclick = () => nv.classList.remove('open')));
}
