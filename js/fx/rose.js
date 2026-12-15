import { X } from './canvas.js';
import { P } from './particles.js';
import { av, reduce, state } from '../state.js';
import { rn } from '../utils.js';

// A rose of ~3000 particles: 8 layers of petals (outer → inner), each layer turned by the golden
// angle. Petal rims are denser/brighter, so the outline reads as overlapping petals.
const PETALS = [8, 7, 7, 6, 6, 5, 4, 3]; // petals per layer
const HUES = [335, 325, 315, 300, 280, 255, 225, 200]; // pink outside → cyan-white heart
const PER = 380; // particles per layer
const GOLD = 2.4;
const clamp = (v) => Math.min(1, Math.max(0, v));

const RS = PETALS.flatMap((k, l) =>
  [...Array(PER)].map((_, j) => {
    const i = l * PER + j;
    const phi = rn(i * 3) * 6.2832;
    const edge = Math.pow(Math.sin(Math.PI * (((phi * k) / 6.2832) % 1)), 0.65); // petal lobe profile
    const rim = rn(i * 3 + 1) < 0.45;
    const s = rim ? 1 - rn(i * 3 + 2) * 0.05 : 0.3 + 0.7 * Math.sqrt(rn(i * 3 + 2));
    return { l, phi, edge, s, h: rn(i * 7 + 5) };
  }),
);
let t0 = null,
  roseDone = reduce,
  bl = 0;

export function initRose() {
  if (reduce) av.classList.add('on');
}

export function drawRose(ts) {
  if (roseDone) return;
  if (state.skip) {
    av.classList.add('on');
    roseDone = true;
    return;
  }
  if (!state.roseGo) return; // waits for the intro to hand over
  if (t0 == null) t0 = ts;
  const t = (ts - t0) / 1000;
  if (t > 3.1) av.classList.add('on');
  const r = av.getBoundingClientRect(),
    cx = r.left + r.width / 2,
    cy = r.top + r.height / 2,
    R = r.width * 0.34,
    o = Math.min(1, t / 3.1),
    eo = 1 - Math.pow(1 - o, 3),
    d = Math.max(0, (t - 3.3) / 1.7);
  if (d >= 1) {
    roseDone = true;
    return;
  }
  if (t > 3.3 && !bl) {
    bl = 1;
    P.forEach((p) => {
      if (Math.hypot(p.x - cx, p.y - cy) < R * 2.6) p.g = 1;
    });
  }
  const gr = X.createRadialGradient(cx, cy, 0, cx, cy, R * (0.5 + eo * 0.7));
  gr.addColorStop(0, `hsla(310,100%,78%,${0.5 * (1 - d)})`);
  gr.addColorStop(1, 'hsla(200,100%,60%,0)');
  X.fillStyle = gr;
  X.fillRect(cx - R * 2, cy - R * 2, R * 4, R * 4);
  const open = PETALS.map((_, l) => 1 - Math.pow(1 - clamp(o * 1.25 - l * 0.07), 3)); // outer petals open first
  const fade = (1 - d) * Math.min(1, t * 1.5) * 0.9;
  let layer = -1;
  RS.forEach((p) => {
    const e = open[p.l];
    const Rl = R * (1.05 - p.l * 0.11) * (0.12 + 0.88 * e) * (1 + d * (0.8 + p.h * 1.8));
    const a = p.phi + p.l * GOLD + e * 0.9 + t * 0.15;
    const rho = Rl * p.edge * p.s;
    if (p.l !== layer) {
      layer = p.l;
      X.fillStyle = `hsl(${HUES[layer]},100%,${70 + layer * 3}%)`;
    }
    X.globalAlpha = (0.2 + 0.8 * p.s * p.s) * fade;
    const z = 1.1 + p.h * 1.2;
    X.fillRect(
      cx + Math.cos(a) * rho,
      cy + Math.sin(a) * rho * (0.7 + 0.3 * e) - p.l * 0.05 * R * e - d * d * R * 0.6 * p.h,
      z,
      z,
    );
  });
  X.globalAlpha = 1;
}
