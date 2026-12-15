import { X } from './canvas.js';
import { state, mob } from '../state.js';
import { rn } from '../utils.js';

export function drawDna() {
  const al =
    Math.min(1, Math.max(0, (state.sy - state.H * 0.3) / (state.H * 0.5))) * (mob() ? 0.3 : 1);
  if (al < 0.02) return;
  const n = mob() ? 44 : 70,
    Rr = mob() ? 58 : Math.min(120, state.W * 0.09),
    cx = state.W / 2,
    rot = state.sy * 0.006 + performance.now() * 0.0003;
  const c0 = `hsl(${state.hue},95%,68%)`,
    c1 = `hsl(${state.hue + 60},95%,72%)`,
    cr = `hsl(${state.hue + 30},90%,80%)`;
  for (let i = 0; i < n; i++) {
    const y = -60 + ((state.H + 120) * i) / n,
      ph = i * 0.34 + rot;
    for (let s = 0; s < 2; s++) {
      const q = ph + s * Math.PI,
        x = cx + Math.cos(q) * Rr,
        d = (Math.sin(q) + 1) / 2;
      X.fillStyle = s ? c1 : c0;
      for (let k = 0; k < 5; k++) {
        X.globalAlpha = (0.2 + 0.8 * d) * al * (0.5 + rn(i * 9 + k + s * 50) * 0.5);
        const z = 0.8 + d * 1.6;
        X.fillRect(
          x + (rn(i * 5 + k + s * 99) - 0.5) * 12,
          y + (rn(i * 7 + k + s * 33) - 0.5) * 12,
          z,
          z,
        );
      }
    }
    if (i % 3 == 0) {
      const x1 = cx + Math.cos(ph) * Rr,
        x2 = cx + Math.cos(ph + Math.PI) * Rr;
      X.fillStyle = cr;
      for (let k = 1; k < 8; k++) {
        X.globalAlpha = 0.4 * al;
        X.fillRect(x1 + ((x2 - x1) * k) / 8, y + Math.sin(ph) * 2, 1.3, 1.3);
      }
    }
  }
  X.globalAlpha = 1;
}
