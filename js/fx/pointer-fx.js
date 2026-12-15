import { X } from './canvas.js';
import { P } from './particles.js';
import { state } from '../state.js';
import { note, SC } from '../audio.js';

const S = [],
  Rp = [],
  Sp = [];
let drawing = null,
  acc = 0,
  ln = 3;

export function drawPointerFx(now) {
  X.lineCap = 'round';
  X.lineJoin = 'round';
  for (let k = S.length - 1; k >= 0; k--) {
    const s = S[k];
    while (s.length && now - s[0].t > 2600) s.shift();
    if (!s.length && s !== drawing) {
      S.splice(k, 1);
      continue;
    }
    for (let i = 1; i < s.length; i++) {
      const a = 1 - (now - s[i].t) / 2600;
      if (a <= 0) continue;
      X.beginPath();
      X.moveTo(s[i - 1].x, s[i - 1].y);
      X.lineTo(s[i].x, s[i].y);
      X.lineWidth = 16;
      X.strokeStyle = `hsla(205,100%,58%,${a * 0.16})`;
      X.stroke();
      X.lineWidth = 3.5;
      X.strokeStyle = `hsla(200,100%,72%,${a * 0.9})`;
      X.stroke();
    }
  }
  for (let k = Rp.length - 1; k >= 0; k--) {
    const r = Rp[k],
      a = (now - r.t) / 1200;
    if (a > 1) {
      Rp.splice(k, 1);
      continue;
    }
    X.lineWidth = 2;
    X.strokeStyle = `hsla(195,100%,70%,${(1 - a) * 0.9})`;
    X.beginPath();
    X.arc(r.x, r.y, 8 + a * 95, 0, 6.283);
    X.stroke();
    X.strokeStyle = `hsla(215,100%,70%,${(1 - a) * 0.5})`;
    X.beginPath();
    X.arc(r.x, r.y, 4 + a * 55, 0, 6.283);
    X.stroke();
    const g = X.createRadialGradient(r.x, r.y, 0, r.x, r.y, 40);
    g.addColorStop(0, `hsla(190,100%,80%,${(1 - a) * 0.6})`);
    g.addColorStop(1, 'hsla(200,100%,60%,0)');
    X.fillStyle = g;
    X.fillRect(r.x - 40, r.y - 40, 80, 80);
  }
  for (let k = Sp.length - 1; k >= 0; k--) {
    const p = Sp[k];
    p.x += p.vx;
    p.y += p.vy;
    p.vx *= 0.96;
    p.vy *= 0.96;
    p.l -= 0.018;
    if (p.l <= 0) {
      Sp.splice(k, 1);
      continue;
    }
    X.fillStyle = `hsla(195,100%,75%,${p.l})`;
    X.beginPath();
    X.arc(p.x, p.y, 1 + p.l * 1.6, 0, 6.283);
    X.fill();
  }
}

const isVoid = (e) => !e.target.closest('a,button,.card,nav');

export function initPointer() {
  addEventListener('pointerdown', (e) => {
    state.mx = e.clientX;
    state.my = e.clientY;
    if (!isVoid(e)) return;
    const now = performance.now();
    Rp.push({ x: state.mx, y: state.my, t: now });
    for (let i = 0; i < 22; i++) {
      const a = Math.random() * 6.283,
        v = 1 + Math.random() * 3;
      Sp.push({ x: state.mx, y: state.my, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 1 });
    }
    P.forEach((p) => {
      const d = Math.hypot(p.x - state.mx, p.y - state.my);
      if (d < 230) p.g = Math.max(p.g, 1 - d / 230);
    });
    note((Math.random() * SC.length) | 0);
    if (e.pointerType != 'touch') {
      drawing = [{ x: state.mx, y: state.my, t: now }];
      S.push(drawing);
      acc = 0;
    }
  });
  addEventListener('pointermove', (e) => {
    state.mx = e.clientX;
    state.my = e.clientY;
    if (!drawing || e.pointerType == 'touch') return;
    const l = drawing[drawing.length - 1],
      d = Math.hypot(state.mx - l.x, state.my - l.y);
    if (d > 3) {
      drawing.push({ x: state.mx, y: state.my, t: performance.now() });
      acc += d;
      if (acc > 110) {
        acc = 0;
        ln = (ln + (Math.random() < 0.6 ? 1 : -1) + SC.length) % SC.length;
        note(ln);
      }
    }
  });
  addEventListener('pointerup', () => (drawing = null));
  addEventListener('pointercancel', () => (drawing = null));
}
