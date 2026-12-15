import { X } from './canvas.js';
import { state, av, mob } from '../state.js';
import { network, decode } from './shapes.js';
import { QUEST, PAD, BUST, BUST_META } from '../data/holograms.js';

// Hero loop (edit ORDER to rearrange): photo → avatar → photo → Quest → photo → neural net →
// photo → game controller → … 'photo' is the picture in the disc; a number is a particle hologram:
// 0 Quest, 1 neural network, 2 controller, 3 avatar (3D holographic bust).
// A hologram segment = gather (IN) → hold → disperse (OUT): the photo fades out while the
// particles gather, and back in while they disperse.
const ORDER = ['photo', 3, 'photo', 0, 'photo', 1, 'photo', 2];
const IN = 1.8;
const OUT = 1.8;
const REST = 5; // seconds for a photo turn
// per hologram: hold (s), camera yaw + swing (rad) and tilt, gain = brightness, fade = how much
// the far side dims (0..1, lower = dimmer); pulse = links light up in sequence;
// face = the bust: an opaque particle hologram (depth buffer); gentle sway, the head turns and
// tilts towards the cursor
// n = particles on desktop / phones; dot = particle size
const VIEW = [
  { hold: 5, yaw: 0.55, sw: 0.2, tilt: -0.38, gain: 0.95, fade: 0.5, n: [14000, 5600], dot: 0.9 },
  {
    hold: 4.6,
    yaw: 0.2,
    sw: 0.45,
    tilt: -0.12,
    gain: 0.9,
    fade: 0.12,
    n: [9000, 4200],
    dot: 1,
    pulse: true,
  },
  { hold: 5, yaw: 0, sw: 0.45, tilt: -0.42, gain: 1, fade: 0.2, n: [9000, 4200], dot: 1 },
  {
    hold: 6,
    yaw: 0,
    sw: 0.14,
    tilt: 0,
    gain: 1.2,
    fade: 0.25,
    n: [30000, 30000],
    dot: 0.95,
    face: true,
  },
];
const SWEEP = 2.6; // seconds for the bright scan band to travel bottom → top
const PULSE = 1.7; // seconds for the network signal to cross the layers
const COL = Array.from({ length: 10 }, (_, i) => `hsl(${185 + i * 8},100%,74%)`); // cyan → violet by height

const clamp = (v) => Math.min(1, Math.max(0, v));
const ease = (v) => 1 - Math.pow(1 - v, 3);
const SEG = [];
let CYCLE = 0;
for (const o of ORDER) {
  const len = typeof o === 'number' ? IN + VIEW[o].hold + OUT : REST;
  SEG.push({ o, a: CYCLE, len });
  CYCLE += len;
}

const { pivot: PIV, neck: NECK } = BUST_META;
// the bust's particles lie along horizontal slices of the model (data in order; tag bit 1 marks the
// start of a slice)
const HEAD_YAW = 0.45; // how far the head turns towards the cursor (rad)
const HEAD_PITCH = 0.24;
let P = null;
let SX = null; // screen position + visibility of the bust's particles, for drawing its lines
let SY = null;
let SV = null;
let SZ = null; // depth of each bust particle (for the depth buffer)
let SE = null; // how settled each bust particle is (0 flying → 1 in place)
let SA = null; // bust particle brightness, size and colour (drawn after the depth test)
let SS = null;
let SC = null;
let ZB = null; // depth buffer (bust only)
let ZW = 0;
let SH = null;
let holo = false;
let gx = 0; // smoothed gaze of the bust
let gy = 0;

function setup() {
  const k = mob() ? 1 : 0;
  const n = VIEW.map((v) => v.n[k]);
  SH = [decode(QUEST, n[0]), network(n[1]), decode(PAD, n[2]), decode(BUST, n[3], 6)];
  const nb = SH[3].length / 4;
  SX = new Float32Array(nb);
  SY = new Float32Array(nb);
  SV = new Float32Array(nb);
  SZ = new Float32Array(nb);
  SE = new Float32Array(nb);
  SA = new Float32Array(nb);
  SS = new Float32Array(nb);
  SC = new Uint8Array(nb);
  P = Array.from({ length: Math.max(...n) }, () => {
    const a = Math.random() * 6.283;
    const u = Math.sqrt(Math.random());
    return {
      d: Math.random() * 0.6,
      dx: Math.cos(a) * u,
      dy: Math.sin(a) * u,
      z: 1 + Math.random() * 1,
    };
  });
}

export function drawHologram(now) {
  if (!state.heroAt || state.sy > state.H) return;
  if (!P) setup();
  const t = Math.max(0, (now - state.heroAt) / 1000); // heroAt can be a hair later than this frame's timestamp
  const u = t % CYCLE;
  const seg = SEG.find((s) => u >= s.a && u < s.a + s.len);
  const lt = u - seg.a;
  const isObj = typeof seg.o === 'number';
  const v = isObj ? VIEW[seg.o] : null;
  const show = isObj && lt < IN + v.hold;
  if (show !== holo) {
    holo = show;
    av.classList.toggle('holo', show);
  }
  if (!isObj) return;

  const r = av.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  const S = r.width * 0.44;
  gx += (state.gx - gx) * 0.08;
  gy += (state.gy - gy) * 0.08;
  const a = v.yaw + v.sw * Math.sin(t * (v.face ? 0.4 : 0.55));
  const tilt = v.tilt;
  // head turn (bust only): rotation about the neck pivot, blended in over the neck
  const headYaw = gx * HEAD_YAW;
  const headPitch = gy * HEAD_PITCH;
  const chy = Math.cos(headYaw);
  const shy = Math.sin(headYaw);
  const chp = Math.cos(headPitch);
  const shp = Math.sin(headPitch);
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  const cb = Math.cos(tilt);
  const sb = Math.sin(tilt);
  const pts = SH[seg.o];
  const count = pts.length / 4; // each hologram uses its own number of particles
  const AZ = pts.az;
  const out = lt >= IN + v.hold;
  const sweep = -1.2 + ((t / SWEEP) % 1) * 2.4;
  const pulse = -1.15 + ((t / PULSE) % 1) * 2.3;
  for (let i = 0; i < count; i++) {
    const p = P[i];
    const k = i * 4;
    let x = pts[k];
    let y = pts[k + 1];
    let z = pts[k + 2];
    let w = pts[k + 3];
    let vis = 1;
    if (v.face) {
      w %= 2; // drop the tag bit (line start)
      const b = clamp((y - NECK[0]) / (NECK[1] - NECK[0]));
      if (b > 0) {
        const rx = x - PIV[0];
        const ry = y - PIV[1];
        const rz = z - PIV[2];
        const x1 = rx * chy + rz * shy; // yaw
        const z1 = -rx * shy + rz * chy;
        const y2 = ry * chp - z1 * shp; // pitch (cursor below → look down)
        const z2 = ry * shp + z1 * chp;
        x += (x1 + PIV[0] - x) * b;
        y += (y2 + PIV[1] - y) * b;
        z += (z2 + PIV[2] - z) * b;
      }
      // hide the far side: the surface's facing, turned with the head and the camera
      vis = Math.cos(AZ[i] + a + headYaw * b) > -0.5 ? 1 : 0; // quick cut of the far back; the depth buffer does the rest
      SV[i] = 0;
      SA[i] = 0;
      if (vis <= 0) continue;
    }
    const x1 = x * ca + z * sa; // turn, then tilt
    const z1 = -x * sa + z * ca;
    const y2 = y * cb - z1 * sb;
    const z2 = y * sb + z1 * cb;
    const s = 2.6 / (2.6 - z2);
    const e = out ? 1 - ease(clamp((lt - IN - v.hold - p.d) / 1.1)) : ease(clamp((lt - p.d) / 1.1));
    const hx = cx + x1 * s * S;
    const hy = cy - y2 * s * S;
    const px = cx + p.dx * S * 0.9 + (hx - cx - p.dx * S * 0.9) * e; // disc ⇄ hologram
    const py = cy + p.dy * S * 0.9 + (hy - cy - p.dy * S * 0.9) * e;
    if (v.face) {
      SX[i] = px;
      SY[i] = py;
      SZ[i] = z2;
      SV[i] = vis * e;
      SE[i] = e;
    }
    const depth = v.fade + (1 - v.fade) * Math.pow(clamp((z2 + 1) / 2), 1.6); // far side fades
    const band = Math.exp(-((y2 - sweep) ** 2) / 0.006); // scan band sweeping up the object
    let al = vis * e * depth * (0.3 + 0.7 * w) * (0.85 + 0.15 * Math.sin(py * 0.35 - t * 6)); // shimmer
    al *= 1 + 0.9 * band;
    let sz = v.dot * p.z * (0.65 + 0.6 * w) * (0.8 + 0.4 * s);
    if (v.face) sz *= Math.min(1, Math.max(0.5, S / 200)); // dense bust: smaller dots on small screens
    if (v.pulse && w === 0.5) {
      const g = Math.exp(-((pts[k] - pulse) ** 2) / 0.006);
      al *= 0.65 + 2.2 * g;
      sz *= 1 + 0.6 * g;
    }
    const ci = Math.min(9, Math.max(0, ((y2 + 1) * 5) | 0));
    if (v.face) {
      // the bust is drawn after its depth test (below)
      SA[i] = Math.min(1, al * v.gain);
      SS[i] = sz;
      SC[i] = ci;
      continue;
    }
    X.fillStyle = COL[ci];
    X.globalAlpha = Math.min(1, al * v.gain);
    X.fillRect(px, py, sz, sz);
    if (w > 0.7) {
      X.globalAlpha = al * 0.07 * v.gain; // soft glow on contour points
      X.fillRect(px - sz * 1.5, py - sz * 1.5, sz * 4, sz * 4);
    }
  }
  X.globalAlpha = 1;
  if (v.face) {
    depthTest(count, cx, cy, S);
    drawBust(pts, count);
  }
}

// Depth buffer for the bust: every particle stamps its depth into a small window of cells (wide
// enough to cover the gap between two lines); a particle is drawn only if nothing is in front of
// it. So the hologram reads as an opaque surface: no hidden line shows through, in any pose.
const CELL = 2; // px
const EPS = 0.045; // depth tolerance (≈ 1 cm on the model)
function depthTest(count, cx, cy, S) {
  const half = Math.ceil((S * 1.6) / CELL);
  const W = half * 2 + 1;
  if (!ZB || ZW !== W) {
    ZB = new Float32Array(W * W);
    ZW = W;
  }
  ZB.fill(-1e9);
  const ox = cx - half * CELL;
  const oy = cy - half * CELL;
  const ry = Math.max(1, Math.round((S * 0.022) / CELL)); // ≈ one line gap
  for (let i = 0; i < count; i++) {
    if (SV[i] <= 0 || SE[i] < 0.85) continue; // only particles (nearly) in place build the surface
    const gx0 = ((SX[i] - ox) / CELL) | 0;
    const gy0 = ((SY[i] - oy) / CELL) | 0;
    const z = SZ[i];
    for (let dy = -ry; dy <= ry; dy++) {
      const gy1 = gy0 + dy;
      if (gy1 < 0 || gy1 >= W) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const gx1 = gx0 + dx;
        if (gx1 < 0 || gx1 >= W) continue;
        const k = gy1 * W + gx1;
        if (z > ZB[k]) ZB[k] = z;
      }
    }
  }
  for (let i = 0; i < count; i++) {
    if (SV[i] <= 0) continue;
    const gx0 = ((SX[i] - ox) / CELL) | 0;
    const gy0 = ((SY[i] - oy) / CELL) | 0;
    if (gx0 < 0 || gy0 < 0 || gx0 >= W || gy0 >= W) continue;
    if (SZ[i] < ZB[gy0 * W + gx0] - EPS) SV[i] = 0; // hidden behind the front surface
  }
}

// the bust's particles: hidden ones (behind the front surface) fade out as they settle, so while
// flying in they all show, and once in place only the front surface is seen
const COLB = Array.from({ length: 10 }, (_, i) => `hsl(${206 - i * 1.6},100%,${68 + i * 1.6}%)`);
function drawBust(pts, count) {
  for (let i = 0; i < count; i++) {
    if (SA[i] <= 0.003) continue;
    let al = SA[i];
    if (SV[i] <= 0) al *= (1 - SE[i]) ** 2;
    if (al <= 0.003) continue;
    const sz = SS[i];
    X.fillStyle = COLB[SC[i]];
    X.globalAlpha = al;
    X.fillRect(SX[i] - sz / 2, SY[i] - sz / 2, sz, sz);
    if (pts[i * 4 + 3] % 2 > 0.7) {
      X.globalAlpha = al * 0.08; // soft glow on the brightest particles
      X.fillRect(SX[i] - sz * 2, SY[i] - sz * 2, sz * 4, sz * 4);
    }
  }
  X.globalAlpha = 1;
}
