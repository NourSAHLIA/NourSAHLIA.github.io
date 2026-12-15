import { av, state } from '../state.js';

// Where the cursor is, seen from the avatar (-1..1). The hologram bust turns its head and
// moves its irises towards it (see fx/hologram.js).
export function updateEyes() {
  const r = av.getBoundingClientRect();
  state.gx = Math.max(-1, Math.min(1, (state.mx - r.left - r.width / 2) / (state.W * 0.3)));
  state.gy = Math.max(-1, Math.min(1, (state.my - r.top - r.height / 2) / (state.H * 0.3)));
}

export function initBlink() {
  setInterval(() => {
    state.blink = true;
    setTimeout(() => (state.blink = false), 140);
  }, 3800);
}
