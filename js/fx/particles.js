import { X } from './canvas.js';
import { state } from '../state.js';

export const P = [];

export function initParticles() {
  P.push(
    ...Array.from({ length: state.W < 700 ? 110 : 210 }, () => ({
      x: Math.random() * state.W,
      y: Math.random() * state.H,
      r: Math.random() * 1.4 + 0.5,
      a: Math.random() * 6.28,
      s: Math.random() * 0.25 + 0.06,
      g: 0,
    })),
  );
}

export function drawParticles(now) {
  P.forEach((p) => {
    p.a += 0.01;
    p.x += Math.sin(p.a) * 0.15;
    p.y -= p.s * 0.35;
    if (p.y < -5) p.y = state.H + 5;
    const yy = (((p.y - state.sy * 0.04 * p.r) % state.H) + state.H) % state.H,
      d = Math.hypot(p.x - state.mx, yy - state.my);
    if (d < 130) p.g = Math.max(p.g, (1 - d / 130) * 0.8);
    p.g *= 0.965;
    X.fillStyle = `hsla(${198 + p.g * 12},100%,${66 + p.g * 16}%,${Math.min(1, 0.22 + 0.2 * Math.sin(now * 0.002 + p.a * 5) + p.g)})`;
    X.beginPath();
    X.arc(p.x, yy, p.r * (1 + p.g * 1.4), 0, 6.283);
    X.fill();
    if (p.g > 0.12) {
      X.fillStyle = `hsla(195,100%,65%,${p.g * 0.14})`;
      X.beginPath();
      X.arc(p.x, yy, p.r * 9, 0, 6.283);
      X.fill();
    }
  });
}
