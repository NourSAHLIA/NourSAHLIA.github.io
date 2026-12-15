import { X } from './canvas.js';
import { state, av, reduce } from '../state.js';
import { $ } from '../utils.js';
import { whoosh } from '../audio.js';

// Opening scene (seconds). Edit to retime.
const FORM = 2.4; // particles fly in and form the name (centre of the screen)
const TO_QUOTE = 4.4; // name dissolves and re-forms as the quote
const CUE = 6.6; // the "Scroll" cue appears; the scene then waits for the visitor
const REL = { travel: 2.5, rose: 4.0 }; // after the first scroll: streams → bud travels → rose blooms
const TRAVEL = 1.5; // seconds the bud needs to reach the avatar spot

const clamp = (v) => Math.min(1, Math.max(0, v));
const ease = (v) => 1 - Math.pow(1 - v, 3);
const inOut = (v) => (v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2);
const shuffle = (a) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

const COL = Array.from({ length: 12 }, (_, i) => `hsl(${190 + (60 * i) / 11},100%,76%)`);
const cue = $('#cue');
let active = false;
let pts = null;
let t0 = 0;
let tr = null; // time of the first scroll
let cx0 = 0;
let cy0 = 0;

function wrap(text, font, max) {
  const g = document.createElement('canvas').getContext('2d');
  g.font = font;
  const lines = [];
  let cur = '';
  for (const w of text.split(/\s+/)) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && g.measureText(next).width > max) {
      lines.push(cur);
      cur = w;
    } else cur = next;
  }
  return [...lines, cur];
}

// Draw centred text on an offscreen canvas and return its filled pixels as [dx, dy] from the text
// centre. The grid step adapts so that about `cap` particles cover the text (bigger text → wider grid).
function raster(lines, font, size, cap) {
  const c = document.createElement('canvas');
  const g = c.getContext('2d', { willReadFrequently: true });
  g.font = font;
  const w = Math.ceil(Math.max(...lines.map((l) => g.measureText(l).width))) + 16;
  const lh = size * 1.22;
  const h = Math.ceil(lh * lines.length + size * 0.4);
  c.width = w;
  c.height = h;
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#fff';
  lines.forEach((l, i) => g.fillText(l, w / 2, size * 0.2 + lh * (i + 0.5)));
  const d = g.getImageData(0, 0, w, h).data;
  const on = (x, y) => d[(y * w + x) * 4 + 3] > 110;
  let area = 0;
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (on(x, y)) area += 4;
  const step = Math.max(2, Math.ceil(Math.sqrt(area / cap)));
  const pts = [];
  for (let y = 0; y < h; y += step)
    for (let x = 0; x < w; x += step) if (on(x, y)) pts.push([x - w / 2, y - h / 2]);
  if (!pts.length) throw new Error('empty text sample');
  return { pts, step };
}

// One particle pool that plays: scattered → name → quote → (on scroll) bud.
// The quote uses the name's font and size; it only steps down if the screen is too short for it.
function sample() {
  const fam = getComputedStyle($('h1')).fontFamily;
  const CAP = state.W < 700 ? 3500 : 7000;
  const ns = Math.max(44, Math.min(120, state.W * 0.085));
  const name = raster([$('h1').textContent.trim()], `700 ${ns}px ${fam}`, ns, CAP);
  const text = $('.q').textContent.trim();
  let qs = ns;
  let lines = wrap(text, `700 ${qs}px ${fam}`, state.W * 0.88);
  while (lines.length * qs * 1.22 > state.H * 0.6 && qs > 26) {
    qs -= 4;
    lines = wrap(text, `700 ${qs}px ${fam}`, state.W * 0.88);
  }
  const quote = raster(lines, `700 ${qs}px ${fam}`, qs, CAP);
  const N = Math.min(CAP, Math.max(name.pts.length, quote.pts.length));
  shuffle(name.pts);
  shuffle(quote.pts);
  return Array.from({ length: N }, (_, i) => {
    const n = name.pts[i % name.pts.length];
    const q = quote.pts[i % quote.pts.length];
    const a = Math.random() * 6.283;
    const u = Math.sqrt(Math.random());
    return {
      nx: n[0] + (Math.random() - 0.5) * 1.2, // spot in the name
      ny: n[1] + (Math.random() - 0.5) * 1.2,
      qx: q[0], // spot in the quote
      qy: q[1],
      sx: Math.random() * state.W, // scattered start
      sy: Math.random() * state.H,
      d: Math.random(), // formation delay
      d2: Math.random() * 0.7, // name → quote delay
      gd: Math.random() * 0.9, // gather delay
      ph: Math.random() * 6.283,
      sw: Math.random() < 0.5 ? -1 : 1, // swirl direction
      ux: Math.cos(a) * u, // spot inside the bud
      uy: Math.sin(a) * u,
      zn: name.step * 0.42 + Math.random() * 0.6, // dot size follows the grid pitch
      zq: quote.step * 0.42 + Math.random() * 0.6,
    };
  });
}

function finish() {
  active = false;
  pts = null;
  document.body.classList.remove('intro');
  cue.classList.add('gone');
  state.heroAt = performance.now(); // starts the hologram cycle
}

export function skipIntro() {
  if (!active) return;
  state.skip = true; // rose.js shows the avatar right away
  finish();
}

function trigger(e) {
  if (!active || !pts || e?.deltaY < 0) return;
  const t = (performance.now() - t0) / 1000;
  if (tr === null) {
    tr = t;
    cue.classList.add('gone');
    whoosh();
  } else if (t - tr > 2.5) skipIntro(); // a second scroll later on skips the rest
}

export async function initIntro() {
  if (reduce) {
    state.skip = true;
    document.body.classList.remove('intro');
    cue.classList.add('gone');
    return;
  }
  active = true;
  if (scrollY > 60) return skipIntro(); // page restored mid-scroll
  const w0 = innerWidth;
  for (const ev of ['wheel', 'touchmove', 'keydown'])
    addEventListener(ev, trigger, { passive: true });
  cue.onclick = trigger;
  addEventListener('resize', () => innerWidth !== w0 && skipIntro());
  await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]);
  if (!active) return;
  try {
    cx0 = state.W / 2;
    cy0 = state.H / 2;
    pts = sample();
    t0 = performance.now();
  } catch {
    skipIntro(); // never block the page if sampling fails
  }
}

export function drawIntro(now) {
  if (!active) return;
  if (av.classList.contains('on')) return finish(); // avatar revealed → show the rest of the UI
  if (!pts) return;
  const t = (now - t0) / 1000;
  const e = tr === null ? -1 : t - tr;
  if (tr === null && t > CUE) cue.classList.add('show');
  const r = av.getBoundingClientRect();
  const ax = r.left + r.width / 2;
  const ay = r.top + r.height / 2;
  const R = r.width * 0.1;
  const k = inOut(clamp((e - REL.travel) / TRAVEL));
  const bx = cx0 + (ax - cx0) * k;
  const by = cy0 + (ay - cy0) * k;
  if (e > REL.rose) state.roseGo = true;
  const fade = 1 - clamp((e - REL.rose) / 1.0);
  const { mx, my } = state;
  for (const p of pts) {
    const f1 = ease(clamp((t - p.d) / FORM));
    const f2 = ease(clamp((t - TO_QUOTE - p.d2) / 1.6));
    const g = inOut(clamp((e - p.gd) / 1.4));
    const swirl = Math.sin(Math.PI * f2) * 0.25 * p.sw;
    const wob = (1 - f1) * 16;
    let x = p.sx + (cx0 + p.nx - p.sx) * f1 + Math.sin(t * 1.7 + p.ph) * wob;
    let y = p.sy + (cy0 + p.ny - p.sy) * f1 + Math.cos(t * 1.3 + p.ph) * wob;
    x += (p.qx - p.nx) * f2 - (p.qy - p.ny) * swirl;
    y += (p.qy - p.ny) * f2 + (p.qx - p.nx) * swirl;
    const dx = x - mx; // cursor gently pushes the text particles
    const dy = y - my;
    const dd = dx * dx + dy * dy;
    if (dd < 6400) {
      const d = Math.sqrt(dd) || 1;
      const push = (1 - d / 80) ** 2 * 26;
      x += (dx / d) * push;
      y += (dy / d) * push;
    }
    let al = (0.12 + 0.88 * f1) * 0.95;
    if (g > 0) {
      const gx = bx + p.ux * R;
      const gy = by + p.uy * R;
      const bend = Math.sin(Math.PI * g) * 0.3 * p.sw;
      const x2 = x + (gx - x) * g - (gy - y) * bend;
      y = y + (gy - y) * g + (gx - x) * bend;
      x = x2;
      al = al * (1 - g) + 0.9 * g;
    }
    al *= fade;
    X.fillStyle = COL[Math.min(11, Math.max(0, ((x / state.W) * 12) | 0))]; // blue → violet across the screen
    X.globalAlpha = al;
    const z = p.zn + (p.zq - p.zn) * f2;
    X.fillRect(x, y, z, z);
    X.globalAlpha = al * 0.07;
    X.fillRect(x - z * 2, y - z * 2, z * 5, z * 5);
  }
  X.globalAlpha = 1;
  if (e > 1.2) {
    // glow of the bud while the particles merge
    const a = clamp((e - 1.2) / 1.2) * fade;
    const gr = X.createRadialGradient(bx, by, 0, bx, by, R * 3.2);
    gr.addColorStop(0, `rgba(190,230,255,${0.5 * a})`);
    gr.addColorStop(1, 'rgba(80,140,255,0)');
    X.fillStyle = gr;
    X.fillRect(bx - R * 3.2, by - R * 3.2, R * 6.4, R * 6.4);
  }
  if (e > REL.rose + 1.1) pts = null;
}
