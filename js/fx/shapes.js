// Point clouds for the hologram (y up, roughly inside a unit sphere, front = +z).
// The bust, controller and Quest are generated offline (tools/make-holograms.py → data/holograms.js)
// and decoded here; the neural network is built procedurally.
// Each generator returns a Float32Array of n*4 numbers: x, y, z, w.
// w = weight: ~1 for contour points (drawn bright and larger), ~0.3 for faint "filler" points,
// so the outline of every object stays crisp and recognisable.
const TAU = Math.PI * 2;
const rnd = Math.random;
const pick = (a) => a[(rnd() * a.length) | 0];
const sp = (v, m) => Math.sign(v) * Math.abs(v) ** m; // signed power → rounded-box surfaces
const se = (a, b, e, z, ox = 0, oy = 0) => {
  // superellipse outline: e=2 ellipse, e=4 rounded rectangle
  const t = rnd() * TAU;
  return [ox + a * sp(Math.cos(t), 2 / e), oy + b * sp(Math.sin(t), 2 / e), z];
};
const ball = (c, r) => {
  const a = rnd() * TAU;
  const b = Math.acos(2 * rnd() - 1);
  return [
    c[0] + r * Math.sin(b) * Math.cos(a),
    c[1] + r * Math.sin(b) * Math.sin(a),
    c[2] + r * Math.cos(b),
  ];
};

// parts: [share, () => [x,y,z], weight] — fills n points proportionally to the shares
function mix(n, parts, scale = 1, off = [0, 0, 0]) {
  const total = parts.reduce((s, p) => s + p[0], 0);
  const out = new Float32Array(n * 4);
  let i = 0;
  parts.forEach(([share, fn, w], k) => {
    const cnt = k === parts.length - 1 ? n - i : Math.round((n * share) / total);
    for (let j = 0; j < cnt && i < n; j++, i++) {
      const p = fn();
      out.set(
        [(p[0] + off[0]) * scale, (p[1] + off[1]) * scale, (p[2] + off[2]) * scale, w],
        i * 4,
      );
    }
  });
  return out;
}

// Evenly spaced points along a list of segments (crisp dotted lines instead of random noise).
// Returns a generator that hands out the precomputed points one by one.
function along(lines, count) {
  const len = lines.map(([p, q]) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]));
  const total = len.reduce((s, l) => s + l, 0);
  const out = [];
  lines.forEach(([p, q], k) => {
    const m = Math.max(2, Math.round((count * len[k]) / total));
    for (let j = 0; j < m; j++) {
      const s = (j + 0.5) / m;
      out.push([p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s, p[2] + (q[2] - p[2]) * s]);
    }
  });
  let i = 0;
  return () => out[i++ % out.length];
}
/* ------------------------------------------------------------- Neural network ---
   The classic 4-6-6-3 diagram, given volume: every layer is an arc of nodes bulging towards the
   viewer, framed by a faint layer ring. Nodes are glowing shells with a bright core and a halo;
   links are evenly dotted lines. Link points carry w = 0.5, which hologram.js uses to send a light
   pulse through the layers. */
const NET = (() => {
  const layers = [4, 6, 6, 3].map((k, l) => {
    const x = -0.95 + l * 0.633;
    const nodes = [];
    for (let j = 0; j < k; j++) {
      const y = (j - (k - 1) / 2) * 0.3;
      nodes.push([x, y, 0.32 * Math.cos((y / 0.9) * Math.PI * 0.5) - 0.12]);
    }
    return { x, k, nodes };
  });
  const edges = [];
  for (let l = 0; l < layers.length - 1; l++)
    layers[l].nodes.forEach((a) => layers[l + 1].nodes.forEach((b) => edges.push([a, b])));
  return { layers, nodes: layers.flatMap((L) => L.nodes), edges };
})();
const layerRing = () => {
  const L = pick(NET.layers);
  const p = se(0.2, (L.k * 0.3) / 2 + 0.08, 2, 0);
  return [L.x, p[1], p[0] + 0.02];
};
export function network(n) {
  return mix(
    n,
    [
      [19, () => ball(pick(NET.nodes), 0.075), 0.8],
      [8, () => ball(pick(NET.nodes), 0.028), 1],
      [
        5,
        () => {
          const [x, y, z] = pick(NET.nodes); // halo ring facing the viewer
          const a = rnd() * TAU;
          return [x + Math.cos(a) * 0.11, y + Math.sin(a) * 0.11, z];
        },
        0.4,
      ],
      [4, layerRing, 0.28],
      [64, along(NET.edges, Math.round(n * 0.64)), 0.5],
    ],
    0.95,
  );
}

/* ----------------------------------------------------- Generated models ---
   Decode a model from data/holograms.js into n particles (x, y, z, w). Each particle is 5 bytes:
   x 11 bits | y 11 bits | z 10 bits (mapped to -1.1..1.1), then weight (6 bits) | tag << 6.
   The tag rides on top of the weight: w + 2 = upper eyelid (blinks), w + 4 = iris (follows the
   cursor). With stride 6 a 6th byte gives the direction the surface faces (az, 0..2π), returned
   as out.az, so the renderer can hide the far side as the bust turns. */
export function decode(b64, n, stride = 5) {
  const bin = atob(b64);
  const m = bin.length / stride;
  n = Math.min(n, m);
  const out = new Float32Array(n * 4);
  const az = stride > 5 ? new Float32Array(n) : null;
  const R = 1.1;
  for (let i = 0; i < n; i++) {
    const k = (i % m) * stride;
    const word =
      (bin.charCodeAt(k) |
        (bin.charCodeAt(k + 1) << 8) |
        (bin.charCodeAt(k + 2) << 16) |
        (bin.charCodeAt(k + 3) << 24)) >>>
      0;
    const b = bin.charCodeAt(k + 4);
    out[i * 4] = ((word & 2047) / 2047) * 2 * R - R;
    out[i * 4 + 1] = (((word >>> 11) & 2047) / 2047) * 2 * R - R;
    out[i * 4 + 2] = ((word >>> 22) / 1023) * 2 * R - R;
    out[i * 4 + 3] = (b & 63) / 63 + 2 * (b >> 6);
    if (az) az[i] = (bin.charCodeAt(k + 5) / 256) * Math.PI * 2;
  }
  out.az = az;
  return out;
}

// Edge list of a generated mesh (uint16 index pairs) → Uint16Array [a0, b0, a1, b1, …]
export function decodeEdges(b64) {
  const bin = atob(b64);
  const out = new Uint16Array(bin.length / 2);
  for (let i = 0; i < out.length; i++)
    out[i] = bin.charCodeAt(i * 2) | (bin.charCodeAt(i * 2 + 1) << 8);
  return out;
}
