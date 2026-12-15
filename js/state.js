import { $ } from './utils.js';

// Shared, mutable runtime values read by several modules
export const state = {
  W: 0,
  H: 0,
  sy: 0,
  hue: 200,
  th: 200,
  mx: -999,
  my: -999,
  roseGo: false,
  skip: false,
  heroAt: 0,
  gx: 0, // cursor direction seen from the avatar, -1..1 (the hologram bust looks there)
  gy: 0,
  blink: false,
};
export const av = $('#av');
export const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
export const mob = () => state.W < 900;
