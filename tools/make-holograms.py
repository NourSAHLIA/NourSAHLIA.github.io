"""Builds js/data/holograms.js: the particle holograms of the hero loop.

    python3 tools/make-holograms.py     (needs: pip install numpy scipy scikit-image opencv-python)

Each model is sculpted as a signed-distance field, meshed (marching cubes) and sliced into glowing
contour lines, which are sampled into particles:
  BUST   3D head & shoulders like the reference hologram: the MakeHuman base mesh
         (tools/makehuman_base.obj, CC0), stylised and smoothed (closed eyes, round cranium),
         sliced into continuous lines with baked lighting, plus fine strokes (lids, lashes, brows,
         nostrils, lips). The browser draws it opaque with a depth buffer.
  PAD    game controller, wireframe grid (two sets of slices).
  QUEST  Meta Quest 3 headset: visor scanlines, front details, ribbon straps.
Run with --preview to also write PNG previews into tools/preview/.
"""
import os
import sys
import numpy as np
from holo_lib import (visible_tris, ellipsoid, rbox, capsule, cyl_z, smin, smax, grid, mesh, slice_mesh,
                      sample_segments, polyline, total_length, pack, preview, rng)

HERE = os.path.dirname(os.path.abspath(__file__))
N = 10000  # default particles per model
N_BUST = 15000
# drawn strokes on the bust besides the closed eyes (off: brows, nose and mouth come from the 3D
# shape alone)
DRAW_BROWS = False
DRAW_EYES = False  # eyelid / lash / crease strokes (off: the eyes come from the 3D shape)
DRAW_NOSE_MOUTH = False
N_BUST_SPARKLE = 3200  # extra particles along the bust's edges
N_QUEST = 14000
PREVIEW = '--preview' in sys.argv
if PREVIEW:
    os.makedirs(os.path.join(HERE, 'preview'), exist_ok=True)


# =============================================================== BUST =====
def load_makehuman():
    """MakeHuman base mesh (CC0): body triangles + the two eyeballs, in cm."""
    V, groups, cur = [], {}, None
    for line in open(os.path.join(HERE, 'makehuman_base.obj')):
        if line.startswith('v '):
            V.append([float(x) for x in line.split()[1:4]])
        elif line.startswith('g '):
            cur = line.split()[1]
        elif line.startswith('f '):
            groups.setdefault(cur, []).append([int(t.split('/')[0]) - 1 for t in line.split()[1:]])
    tri = lambda faces: np.array([[f[0], f[k], f[k + 1]] for f in faces for k in range(1, len(f) - 1)])
    return np.array(V) * 10, tri(groups['body']), tri(groups['helper-l-eye'] + groups['helper-r-eye'])


def feminine(V):
    """A light touch towards the references: slightly slimmer jaw and neck."""
    V = V.copy()
    y = V[:, 1]
    jaw = np.clip((70.5 - y) / 5.5, 0, 1) * np.clip((y - 60.5) / 3, 0, 1)
    V[:, 0] *= 1 - 0.07 * jaw
    top = np.clip((y - 71.0) / 8, 0, 1)
    V[:, 0] *= 1 + 0.05 * top  # a slightly fuller cranium
    V[:, 2] = (V[:, 2] + 1) * (1 + 0.04 * top) - 1
    V[:, 1] -= 0.38 * np.clip(62.0 - y, 0, 9.0)  # a longer, more slender neck
    sl = np.clip((60.0 - y) / 4, 0, 1)  # sloping shoulders, like the references
    V[:, 1] -= sl * 0.2 * np.maximum(np.abs(V[:, 0]) - 4.0, 0)
    neck = np.clip((61.5 - y) / 3, 0, 1) * np.clip((y - 54.0) / 3, 0, 1)
    V[:, [0, 2]] = V[:, [0, 2]] * (1 - 0.14 * neck)[:, None] + np.array([0, -0.5]) * 0.14 * neck[:, None]
    return V


def chain(segs, nrm):
    """Join slice segments into polylines (lists of points + normals)."""
    key = lambda p: (round(p[0], 4), round(p[1], 4), round(p[2], 4))
    nxt = {}
    for i, (a_, b_) in enumerate(segs):
        nxt.setdefault(key(a_), []).append((i, 1))
        nxt.setdefault(key(b_), []).append((i, 0))
    used = np.zeros(len(segs), bool)
    lines = []
    for i0 in range(len(segs)):
        if used[i0]:
            continue
        used[i0] = True
        pts, nn = [segs[i0][0], segs[i0][1]], [nrm[i0], nrm[i0]]
        for direction in (1, 0):  # grow forwards from the end, then backwards from the start
            while True:
                end = pts[-1] if direction else pts[0]
                cand = [(j, e) for j, e in nxt.get(key(end), []) if not used[j]]
                if not cand:
                    break
                j, e = cand[0]
                used[j] = True
                p_new = segs[j][e]
                if direction:
                    pts.append(p_new); nn.append(nrm[j])
                else:
                    pts.insert(0, p_new); nn.insert(0, nrm[j])
        lines.append((np.array(pts), np.array(nn)))
    return lines


def resample(P, Nn, spacing, smooth=2.0):
    """Smooth a polyline along its length, then resample it evenly."""
    from scipy.ndimage import gaussian_filter1d
    seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    if seg[-1] < spacing * 2:
        return None, None
    t = np.arange(0, seg[-1], spacing / 3)
    Q = np.stack([np.interp(t, seg, P[:, k]) for k in range(3)], 1)
    M = np.stack([np.interp(t, seg, Nn[:, k]) for k in range(3)], 1)
    if smooth:
        Q = gaussian_filter1d(Q, smooth * 3, axis=0, mode='nearest')
    idx = np.arange(0, len(t), 3)
    return Q[idx], M[idx]


def stylise(V):
    """Towards the references: shorter lower face, fuller round cranium, slimmer jaw, larger eyes,
    slightly smaller nose and mouth."""
    V = V.copy(); y = V[:, 1].copy()
    # shorter lower face (nose → chin), keeping the eyes where they are
    lf = (y < 70.5) & (y > 58)
    V[lf, 1] = 70.5 - (70.5 - y[lf]) * 0.94
    V[y <= 58, 1] = y[y <= 58] + (70.5 - 58) * 0.06
    y2 = V[:, 1]
    top = np.clip((y2 - 73.0) / 9, 0, 1)
    V[:, 0] *= 1 + 0.06 * top           # a fuller, rounder cranium
    V[:, 2] = (V[:, 2] + 1.5) * (1 + 0.05 * top) - 1.5
    jaw = np.clip((69.0 - y2) / 6, 0, 1) * np.clip((y2 - 60.0) / 2.5, 0, 1)
    V[:, 0] *= 1 - 0.1 * jaw
    # stylised features: larger eyes, a slightly smaller nose and mouth
    def local_scale(c, r, sx, sy, sz=1.0):
        d2 = ((V[:, 0] - c[0]) / r[0]) ** 2 + ((V[:, 1] - c[1]) / r[1]) ** 2 + ((V[:, 2] - c[2]) / r[2]) ** 2
        w = np.exp(-d2 * 2)
        for k, s_ in enumerate((sx, sy, sz)):
            V[:, k] = c[k] + (V[:, k] - c[k]) * (1 + (s_ - 1) * w)
    for ex in (-3.1, 3.1):
        local_scale((ex, 72.8, 12.5), (2.6, 2.0, 3.0), 1.12, 1.22, 1.0)
    local_scale((0, 64.2, 13.5), (3.2, 1.8, 3.0), 0.94, 1.0, 1.0)
    for cx_ in (-4.6, 4.6):  # softly fuller cheeks
        local_scale((cx_, 68.0, 10.5), (3.0, 3.5, 3.0), 1.05, 1.0, 1.03)
    # wider temples and cheekbones, so the face flows into the round cranium (like the reference)
    up_face = np.clip((V[:, 1] - 66.0) / 6, 0, 1) * np.clip((80.0 - V[:, 1]) / 4, 0, 1)
    V[:, 0] *= 1 + 0.08 * up_face
    return V


def solid_field(V, T, lo, hi, step, offset, blur, n=600000, rng=np.random.default_rng(3), cut=None,
                extra=None, k=1.5, open_y=(True, False)):
    """A smooth solid from a mesh with internal parts and openings (eye sockets, mouth): sample the
    surface densely, take the distance to it, call every voxel that can be reached from the grid
    border without coming closer than `offset` "outside", the rest "inside" (this also closes the
    openings), and build a signed distance from that. Optionally cut (smooth max) and smooth-union
    an analytic shape. Returns the single outer surface (marching cubes)."""
    from scipy.spatial import cKDTree
    from scipy import ndimage
    from skimage import measure
    tri = V[T]
    A = np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1) / 2
    kk = rng.choice(len(T), n, p=A / A.sum())
    u, v = rng.random(n), rng.random(n)
    f = u + v > 1
    u[f], v[f] = 1 - u[f], 1 - v[f]
    S = tri[kk, 0] + (tri[kk, 1] - tri[kk, 0]) * u[:, None] + (tri[kk, 2] - tri[kk, 0]) * v[:, None]
    axes = [np.arange(l_, h_, step) for l_, h_ in zip(lo, hi)]
    shape = [len(a_) for a_ in axes]
    G = np.stack(np.meshgrid(*axes, indexing='ij'), -1)
    d, _ = cKDTree(S).query(G.reshape(-1, 3), workers=-1, distance_upper_bound=3.0)
    d = np.minimum(d, 3.0).reshape(shape)
    free = d > offset
    lab, _ = ndimage.label(free)
    # seeds: the grid's sides, but not the y faces where the body runs on (open_y: bottom, top)
    faces = [lab[0], lab[-1], lab[:, :, 0], lab[:, :, -1]]
    if not open_y[0]:
        faces.append(lab[:, 0])
    if not open_y[1]:
        faces.append(lab[:, -1])
    border = np.unique(np.concatenate([f_.ravel() for f_ in faces]))
    border = border[border > 0]
    outside = np.isin(lab, border)
    # the open bottom of the grid (neck/body continue below) counts as inside
    sd = np.where(outside, d - offset, -np.maximum(ndimage.distance_transform_edt(~outside) * step, 0))
    if cut is not None:
        c_ = cut(G)
        h = np.clip(0.5 - 0.5 * (c_ - sd) / k, 0, 1)
        sd = c_ + (sd - c_) * h + k * h * (1 - h)  # smooth max
    if extra is not None:
        e = extra(G)
        h = np.clip(0.5 + 0.5 * (e - sd) / k, 0, 1)
        sd = e + (sd - e) * h - k * h * (1 - h)  # smooth min
    sd = ndimage.gaussian_filter(sd, blur)
    vv, ff, _, _ = measure.marching_cubes(sd, 0.0, spacing=(step,) * 3)
    vv += lo
    g = np.stack(np.gradient(sd, step), 0)
    c = (vv[ff].mean(1) - lo) / step
    fn = np.stack([ndimage.map_coordinates(g[i], c.T, order=1, mode='nearest') for i in range(3)], 1)
    fn /= np.linalg.norm(fn, axis=1, keepdims=True) + 1e-12
    return vv, ff, fn


def bust(N=N_BUST):
    """The avatar: an opaque-looking hologram bust like the references. A detailed smooth head
    (MakeHuman base mesh, stylised, closed eyes, smooth round cranium) and the shoulders, sliced
    into continuous horizontal lines whose brightness is baked from a soft front-top light plus a
    rim glow; fine strokes for the closed eyelids, lash flicks, lid creases, brows and nostrils.
    The browser hides everything behind the front surface (depth buffer)."""
    from scipy.spatial import cKDTree
    from collections import defaultdict
    V, Tb, Te = load_makehuman()
    V = stylise(feminine(V))
    c = V[Tb].mean(1)
    Th = Tb[(c[:, 1] > 56) & (np.abs(c[:, 0]) < 12)]
    Th = Th[visible_tris(V, Th, ((-13, 13), (54, 90)), np.linspace(-1.3, 1.3, 11), res=10)]
    cran = lambda G: smax(ellipsoid(G, (0, 75.6, 4.4), (8.95, 9.9, 9.4)), G[..., 2] - 10.5, 1.5)
    vh, fh, fnh = solid_field(V, np.vstack([Th, Te]), np.array([-11.0, 57.0, -13.5]),
                              np.array([11.0, 90.0, 19.5]), 0.14, 0.32, 0.9, extra=cran, k=1.4)
    Tbo = Tb[(c[:, 1] > 42) & (np.abs(c[:, 0]) < 18.5)]
    vb, fb, fnb = solid_field(V, Tbo, np.array([-19.0, 42.0, -12.0]), np.array([19.0, 63.0, 16.0]), 0.22, 0.45, 1.1, open_y=(True, True))

    def normals(v, f):
        n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
        return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)

    def orient(v, f, n):  # make normals point away from the body's axis / forwards on the face
        cc = v[f].mean(1)
        out = cc - np.c_[np.zeros(len(cc)), cc[:, 1], np.full(len(cc), 1.5)]
        return n * np.sign((n * out).sum(1, keepdims=True) + 1e-9)

    Lgt = np.array([0.15, 0.55, 1.0])
    Lgt /= np.linalg.norm(Lgt)
    lines = []  # (points, normals, weight array or scalar, is_start)
    inbust = lambda P: (P[:, 1] >= 46.0) & (np.abs(P[:, 0]) < 16.0)
    for (v, f, fn), lo_, hi_, gap in (((vh, fh, fnh), 61.0, 90.0, 0.4), ((vb, fb, fnb), 46.0, 61.0, 0.42)):
        segs, nrm = slice_mesh(v, f, fn, 1, np.arange(lo_, hi_, gap))
        keep = nrm[:, 2] > -0.85
        for P, Nn in chain(segs[keep], nrm[keep]):
            P, Nn = resample(P, Nn, 0.3, smooth=1.0)
            if P is None:
                continue
            m = inbust(P)
            for run in np.split(np.arange(len(P)), np.where(np.diff(m.astype(int)) != 0)[0] + 1):
                if m[run[0]] and len(run) > 2:
                    n_ = Nn[run] / (np.linalg.norm(Nn[run], axis=1, keepdims=True) + 1e-9)
                    lam = np.clip(n_ @ Lgt, 0, 1)
                    rim = (1 - np.abs(n_[:, 2])) ** 2
                    lines.append((P[run], n_, np.clip(0.2 + 0.62 * lam ** 1.2 + 0.45 * rim, 0, 1)))

    # ---- fine strokes on the face, laid onto the head surface ----

    vn = np.zeros_like(vh)
    for k in range(3):
        np.add.at(vn, fh[:, k], fnh)
    vn /= np.linalg.norm(vn, axis=1, keepdims=True) + 1e-12

    from scipy import ndimage as ndi
    dres, dx0, dy0 = 12.0, -11.0, 56.0
    ix = ((vh[:, 0] - dx0) * dres).astype(int)
    iy = ((vh[:, 1] - dy0) * dres).astype(int)
    Dm = np.full((ix.max() + 2, iy.max() + 2), -99.0)
    np.maximum.at(Dm, (ix, iy), vh[:, 2])
    Dm = ndi.grey_dilation(Dm, size=3)

    def onface(Q, lift=0.08):
        Q = np.array(Q, float)
        i = ((Q[:, 0] - dx0) * dres).clip(0, Dm.shape[0] - 1.001)
        j = ((Q[:, 1] - dy0) * dres).clip(0, Dm.shape[1] - 1.001)
        Q[:, 2] = ndi.map_coordinates(Dm, [i, j], order=1) + lift
        return Q

    def curve(pts, n=50):
        from scipy.interpolate import CubicSpline
        pts = np.array(pts, float)
        return CubicSpline(np.linspace(0, 1, len(pts)), pts, axis=0)(np.linspace(0, 1, n))

    strokes_dbg = []

    def stroke(Q, wt):
        strokes_dbg.append(np.asarray(Q, float))
        Q = onface(np.asarray(Q, float))
        strokes_dbg.append(Q)
        lines.append((Q, np.tile([0, 0, 1.0], (len(Q), 1)), np.full(len(Q), wt)))

    # eyelid rims: front-most boundary loop of each eye opening in the (visible) mesh
    cnt = defaultdict(int)
    for t in Th:
        for a_, b_ in ((0, 1), (1, 2), (2, 0)):
            cnt[tuple(sorted((t[a_], t[b_])))] += 1
    rim_v = np.unique([i for e, k in cnt.items() if k == 1 for i in e])
    R = V[rim_v]
    for sx in (-1, 1):
        m = (np.sign(R[:, 0]) == sx) & (np.abs(R[:, 0]) < 5.5) & (R[:, 1] > 71) & (R[:, 1] < 75) & (R[:, 2] > 13.4)
        E = R[m]
        print('  eye rim points', len(E))
        xi, xo = (E[:, 0].max(), E[:, 0].min()) if sx < 0 else (E[:, 0].min(), E[:, 0].max())
        cy = E[:, 1].mean()
        xs_ = np.linspace(xi, xo, 9)
        up, lo = [], []
        for x_ in xs_:
            near = E[np.abs(E[:, 0] - x_) < 0.35]
            if len(near) == 0:
                continue
            up.append((x_, near[:, 1].max(), near[:, 2].max()))
            lo.append((x_, near[:, 1].min(), near[:, 2].max()))
        up, lo = np.array(up), np.array(lo)
        d = np.sign(xo - xi)
        # open almond eye like the reference: upper lid (bright, doubled), lower lid, crease above,
        # an outer flick; inside the eye the surface lines simply continue (no iris, no circle)
        corner_i = (up[0] + lo[0]) / 2
        corner_o = (up[-1] + lo[-1]) / 2 + [0, 0.12, 0]  # outer corner a touch higher
        t_ = np.linspace(0, 1, 90)
        base = corner_i + (corner_o - corner_i) * t_[:, None]
        arch = np.sin(np.pi * t_ ** 0.8)  # upper lid peaks a little towards the inner corner
        U = base + np.c_[np.zeros_like(t_), 0.66 * arch, 0.1 * arch]
        L = base - np.c_[np.zeros_like(t_), 0.3 * np.sin(np.pi * t_ ** 1.15), np.zeros_like(t_)]
        if DRAW_EYES:
            stroke(U, 0.5)
            stroke(L, 0.32)
            oc = corner_o
            stroke(curve([U[-12], oc + [0.25 * d, 0.08, -0.1], oc + [0.75 * d, 0.36, -0.35]], 30), 0.44)  # flick
            crease = U[8:-14].copy()
            crease[:, 1] += 0.42 + 0.12 * np.sin(np.linspace(0, np.pi, len(crease)))
            stroke(crease, 0.26)
        # brow: thin outline (upper and lower edge meeting at the ends)
        # brow like the reference: a thin outlined shape, fuller at the inner end, tapering to a tail
        bi = np.array([xi - 0.1 * d, cy + 1.75, 13.5])
        bo = np.array([xo + 0.7 * d, cy + 1.5, 11.5])
        peak = np.array([xi + (xo - xi) * 0.62, cy + 2.4, 13.0])
        if DRAW_BROWS:
            top = curve([bi, peak + [0, 0.08, 0], bo], 80)
            bot = curve([bi + [0, -0.3, 0], peak + [0, -0.14, 0], bo], 80)
            stroke(top, 0.36)
            stroke(bot, 0.28)
            stroke(curve([bi, bi + [0.03 * d, -0.15, 0], bi + [0, -0.3, 0]], 10), 0.28)
    # nostrils + nose wings, around the nose tip (front-most point near the middle)
    mid = (np.abs(vh[:, 0]) < 0.4) & (vh[:, 1] > 64) & (vh[:, 1] < 71)
    tip = vh[mid][np.argmax(vh[mid][:, 2])]
    for sx in ((-1, 1) if DRAW_NOSE_MOUTH else ()):
        stroke(curve([tip + [0.2 * sx, -0.95, -0.6], tip + [0.75 * sx, -0.85, -0.9], tip + [0.95 * sx, -0.55, -1.0]], 16), 0.7)
        stroke(curve([tip + [1.05 * sx, -0.4, -1.3], tip + [1.35 * sx, -0.75, -1.8], tip + [1.05 * sx, -1.05, -1.6]], 16), 0.5)
    # mouth: a soft line where the lips meet (the shape itself comes from the surface)
    mm = (np.abs(vh[:, 0]) < 0.5) & (vh[:, 1] > tip[1] - 5.0) & (vh[:, 1] < tip[1] - 2.0) & (vh[:, 2] > 8)
    cand = vh[mm]
    ys_ = np.arange(tip[1] - 4.6, tip[1] - 2.4, 0.05)
    prof = np.array([cand[np.abs(cand[:, 1] - y_) < 0.08, 2].max() if (np.abs(cand[:, 1] - y_) < 0.08).any() else 0 for y_ in ys_])
    my = ys_[np.argmin(prof - np.linspace(prof[0], prof[-1], len(prof)))]
    if DRAW_NOSE_MOUTH:
        stroke(curve([(-1.7, my + 0.05, 14), (-0.6, my + 0.12, 14), (0, my + 0.04, 14), (0.6, my + 0.12, 14), (1.7, my + 0.05, 14)], 40), 0.55)

    if os.environ.get('HOLO_DEBUG'):
        np.savez('/tmp/strokes.npz', *strokes_dbg, vh=vh, fh=fh, vb=vb, fb=fb)
    P, w, az, tag = [], [], [], []
    for Q, Nn, wt in lines:
        P.append(Q)
        w.append(wt)
        az.append(np.arctan2(Nn[:, 0], Nn[:, 2]))
        t_ = np.zeros(len(Q), np.uint8)
        t_[0] = 1  # a new line starts here
        tag.append(t_)
    P, w, az, tag = map(np.concatenate, (P, w, az, tag))
    print(f'  bust: {len(lines)} lines, {len(P)} points')
    # centre the bust in the hero circle: the middle of its height sits on the circle's centre,
    # scaled so the shoulder corners stay inside the circle
    C = np.array([0, (P[:, 1].min() + P[:, 1].max()) / 2, 2.0])
    K = 1 / 27.0
    meta = {
        'eyes': [[0.0, 0.0], [0.0, 0.0]],
        'pivot': list(np.round(((np.array([0, 59.5, 0.0]) - C) * K), 4)),  # head turns about the neck
        'neck': [round((54.0 - C[1]) * K, 4), round((62.0 - C[1]) * K, 4)],
        'fixed': len(P), 'fe': 0, 'edges': np.zeros((0, 2), int),
    }
    return (P - C) * K, w, tag, meta, az


# ========================================================= CONTROLLER =====
def pad():
    """DualShock-style controller lying face up towards the viewer: +z = face, +y = shoulder edge."""
    G, origin, step = grid((-10, -9.5, -4.5), (10, 6.5, 5.2), 0.12)
    X, Y, Z = G[..., 0], G[..., 1], G[..., 2]
    body = rbox(G, (0, 1.2, -0.1), (5.6, 2.7, 1.55), 1.3)
    wing = np.minimum(ellipsoid(G, (-4.7, 0.7, 0.0), (3.1, 3.1, 1.75)),
                      ellipsoid(G, (4.7, 0.7, 0.0), (3.1, 3.1, 1.75)))
    grip = np.minimum(capsule(G, (-4.9, -0.4, -0.2), (-6.4, -5.9, -1.0), 2.25, 1.85),
                      capsule(G, (4.9, -0.4, -0.2), (6.4, -5.9, -1.0), 2.25, 1.85))
    sdf = smin(smin(body, wing, 1.2), grip, 1.6)
    top = lambda x, y: 1.45  # approximate face height for the controls
    # touchpad: a slightly raised panel in the middle
    sdf = smin(sdf, rbox(G, (0, 2.0, 1.4), (2.7, 1.65, 0.22), 0.2), 0.15)
    # thumbsticks: shaft + concave cap
    for sx in (-1, 1):
        c = (sx * 2.25, -1.55)
        shaft = cyl_z(G, c, 0.75, 0.5, 2.6, 0.1)
        cap = cyl_z(G, c, 1.15, 2.45, 3.0, 0.25)
        cap = smax(cap, -ellipsoid(G, (c[0], c[1], 3.75), (1.0, 1.0, 0.85)), 0.1)
        well = -cyl_z(G, c, 1.45, 1.0, 3.0, 0.3)  # ring-shaped recess around the stick
        sdf = smax(sdf, well, 0.25)
        sdf = np.minimum(sdf, np.minimum(shaft, cap))
    # d-pad: four arrow pads
    dc = np.array([-4.7, 0.7])
    for d in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        cc = dc + np.array(d) * 0.95
        h = (0.55, 0.36) if d[0] else (0.36, 0.55)
        sdf = np.minimum(sdf, rbox(G, (cc[0], cc[1], 1.75), (h[0], h[1], 0.32), 0.12))
    # face buttons
    bc = np.array([4.7, 0.7])
    for d in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        cc = bc + np.array(d) * 1.25
        sdf = np.minimum(sdf, cyl_z(G, cc, 0.52, 1.4, 2.15, 0.2))
    # shoulder buttons (L1/R1) and triggers (L2/R2)
    for sx in (-1, 1):
        sdf = smin(sdf, rbox(G, (sx * 4.5, 3.95, 0.25), (1.55, 0.42, 0.55), 0.3), 0.3)
        sdf = smin(sdf, rbox(G, (sx * 4.5, 3.9, -1.25), (1.4, 0.55, 0.75), 0.45), 0.3)
    # share / options / PS button
    for sx in (-1, 1):
        sdf = np.minimum(sdf, rbox(G, (sx * 3.05, 2.75, 1.4), (0.18, 0.4, 0.2), 0.12))
    sdf = np.minimum(sdf, cyl_z(G, (0, -1.0), 0.42, 1.0, 1.75, 0.15))
    v, f, fn = mesh(sdf, origin, step, blur=0.6)

    # wireframe: slices across x and across y
    a, na = slice_mesh(v, f, fn, 0, np.arange(-9.6, 9.6, 0.5))
    b, nb = slice_mesh(v, f, fn, 1, np.arange(-9.2, 6.2, 0.5))
    segs, nrm = np.concatenate([a, b]), np.concatenate([na, nb])
    keep = nrm[:, 2] > -0.5
    segs, nrm = segs[keep], nrm[keep]
    budget = int(N * 0.9)
    P, i = sample_segments(segs, total_length(segs) / budget)
    w = 0.35 + 0.35 * np.clip(nrm[i, 2], 0, 1)
    # crisp rims on the controls
    rims = []
    for sx in (-1, 1):
        c = np.array([sx * 2.25, -1.55])
        rims += [(c, 1.15, 3.0, 1.0), (c, 0.75, 3.0, 0.8), (c, 1.45, 1.55, 0.7)]
    for d in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        rims.append((np.array([4.7, 0.7]) + np.array(d) * 1.25, 0.52, 2.16, 1.0))
    rims.append((np.array([0, -1.0]), 0.42, 1.76, 0.9))
    extra = []
    for c, r, z, wt in rims:
        t = np.linspace(0, 2 * np.pi, int(r * 70), endpoint=False)
        extra.append((np.stack([c[0] + np.cos(t) * r, c[1] + np.sin(t) * r, np.full_like(t, z)], 1), wt))
    # d-pad cross outline and touchpad outline
    cross = [(-0.36, 1.5), (0.36, 1.5), (0.36, 0.36), (1.5, 0.36), (1.5, -0.36), (0.36, -0.36),
             (0.36, -1.5), (-0.36, -1.5), (-0.36, -0.36), (-1.5, -0.36), (-1.5, 0.36), (-0.36, 0.36)]
    extra.append((polyline([(x - 4.7, y + 0.7, 2.08) for x, y in cross], 0.05, True), 1.0))
    tp = [(-2.7, 0.35), (2.7, 0.35), (2.7, 3.65), (-2.7, 3.65)]
    extra.append((polyline([(x, y, 1.64) for x, y in tp], 0.06, True), 0.75))
    for q, wt in extra:
        P = np.vstack([P, q])
        w = np.r_[w, np.full(len(q), wt)]
    C = np.array([0, -1.0, 0.3])
    K = 1 / 9.6
    return (P - C) * K, w, np.zeros(len(P), np.uint8)


# ============================================================ QUEST 3 =====
def ribbon(curve, width, n_edge, n_fill, n_rib, up_fn, edge_w=0.95, fill_w=0.3, rib_w=0.45):
    """A soft strap along a 3D curve: two crisp edges, faint fabric lines and cross ribs."""
    t = np.linspace(0, 1, 600)
    C = curve(t)
    T = np.gradient(C, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    U = up_fn(C, T)
    U -= (U * T).sum(1, keepdims=True) * T
    U /= np.linalg.norm(U, axis=1, keepdims=True)
    seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]
    at = lambda s: (np.interp(s, seg, np.arange(len(C))) + 0.5).astype(int).clip(0, len(C) - 1)
    out, w = [], []
    s = rng.random(n_edge) * seg[-1]
    k = at(s)
    side = rng.choice([-1, 1], n_edge)
    out.append(C[k] + U[k] * (side * width / 2)[:, None]); w.append(np.full(n_edge, edge_w))
    s = rng.random(n_fill) * seg[-1]
    k = at(s)
    lane = rng.integers(-2, 3, n_fill) / 6
    out.append(C[k] + U[k] * (lane * width)[:, None]); w.append(np.full(n_fill, fill_w))
    ribs = np.arange(0.5, seg[-1], 1.4)
    s = rng.choice(ribs, n_rib)
    k = at(s)
    out.append(C[k] + U[k] * ((rng.random(n_rib) - 0.5) * width)[:, None]); w.append(np.full(n_rib, rib_w))
    return np.concatenate(out), np.concatenate(w)


def quest(N=N_QUEST):
    """Meta Quest 3, front towards +z, straps behind (-z). Units: cm."""
    G, origin, step = grid((-10.8, -6.2, -7.2), (10.8, 6.2, 4.4), 0.12)
    X, Y, Z = G[..., 0], G[..., 1], G[..., 2]
    Wp = G.copy()
    Wp[..., 2] = Z + 0.032 * X * X  # curved front: warp the box
    visor = rbox(Wp, (0, 0, 0.0), (9.2, 5.0, 2.9), 2.6)
    gasket = rbox(Wp, (0, -0.2, -3.6), (8.2, 4.3, 1.4), 2.4)
    gasket = smax(gasket, -ellipsoid(G, (0, -4.6, -4.0), (2.2, 2.4, 3.0)), 0.4)  # nose cut-out
    sdf = smin(visor, gasket, 0.6)
    PILLS = [(-4.7, -0.9), (0.0, -0.9), (4.7, -0.9)]
    zf = lambda x: 2.9 - 0.032 * x * x
    for x, y in PILLS:
        rec = capsule(G, (x, y - 1.35, zf(x) + 0.1), (x, y + 1.35, zf(x) + 0.1), 0.72)
        sdf = smax(sdf, -rec, 0.15)
    v, f, fn = mesh(sdf, origin, step, blur=0.5)
    segs, nrm = slice_mesh(v, f, fn, 1, np.arange(-6.0, 6.0, 0.24))
    keep = nrm[:, 2] > -0.75
    segs, nrm = segs[keep], nrm[keep]
    n_visor = int(N * 0.58)  # the visor body gets most of the particles
    P, i = sample_segments(segs, total_length(segs) / n_visor)
    behind = P[:, 2] < -2.4  # the gasket is darker in the real thing
    w = np.where(behind, 0.2, 0.3 + 0.25 * np.clip(nrm[i, 2], 0, 1))
    parts = [(P, w)]

    def front_curve(pts, spacing=0.05, closed=True, wt=1.0, dz=0.06):
        q = np.array(pts, float)
        q = np.c_[q[:, :2], zf(q[:, 0]) + dz]
        parts.append((polyline(q, spacing, closed), np.full(1, wt)))

    # front cover seam (rounded rectangle just inside the edge)
    t = np.linspace(0, 2 * np.pi, 220, endpoint=False)
    se = lambda a, b, e: np.c_[a * np.sign(np.cos(t)) * np.abs(np.cos(t)) ** (2 / e),
                               b * np.sign(np.sin(t)) * np.abs(np.sin(t)) ** (2 / e)]
    front_curve(se(8.7, 4.55, 3.6), wt=1.0, dz=-0.05)
    front_curve(se(9.25, 5.05, 3.6), wt=0.7, dz=-0.9)  # outer rim of the front
    # pills: outlines + two cameras each (+ depth sensor in the middle one)
    for x, y in PILLS:
        a = np.linspace(0, 2 * np.pi, 90, endpoint=False)
        pill = np.c_[x + 0.72 * np.cos(a), y + np.where(np.sin(a) > 0, 1.35, -1.35) + 0.72 * np.sin(a)]
        front_curve(pill, wt=1.0)
        for cy in (y + 0.75, y - 0.75):
            b = np.linspace(0, 2 * np.pi, 40, endpoint=False)
            r = 0.42 if x else 0.32
            front_curve(np.c_[x + r * np.cos(b), cy + r * np.sin(b)], wt=1.0, dz=-0.1)
            front_curve(np.c_[x + 0.15 * np.cos(b), cy + 0.15 * np.sin(b)], wt=0.9, dz=-0.1)
    # ∞ logo near the top
    a = np.linspace(0, 2 * np.pi, 120)
    d = 1 + np.sin(a) ** 2
    front_curve(np.c_[0.75 * np.cos(a) / d, 3.4 + 0.75 * np.sin(a) * np.cos(a) / d], wt=0.95)
    # side buttons / hinge dots
    for sx in (-1, 1):
        b = np.linspace(0, 2 * np.pi, 50, endpoint=False)
        parts.append((np.c_[np.full(50, sx * 9.25), 1.2 + 0.35 * np.cos(b), -1.2 + 0.35 * np.sin(b)], np.full(1, 0.8)))

    # rigid side arms from the visor to the hinges, then the soft straps
    arm = lambda sx: (lambda t: np.c_[sx * (9.0 + 0.4 * t), 1.6 + 0.4 * t, -1.6 - 7.4 * t])
    side_up = lambda C, T: np.tile([0.0, 1.0, 0.0], (len(C), 1))
    for sx in (-1, 1):
        q, ww = ribbon(arm(sx), 2.2, 420, 160, 60, side_up, 0.9, 0.3, 0.3)
        parts.append((q, ww))
        b = np.linspace(0, 2 * np.pi, 60, endpoint=False)  # hinge
        parts.append((np.c_[np.full(60, sx * 9.45), 2.0 + 0.6 * np.cos(b), -9.0 + 0.6 * np.sin(b)], np.full(1, 0.9)))
    back = lambda t: np.c_[9.4 * np.cos(np.pi * t), 2.0 - 3.2 * np.sin(np.pi * t),
                           -9.0 - 10.5 * np.sin(np.pi * t)]
    q, ww = ribbon(back, 3.4, 900, 500, 220, side_up)
    parts.append((q, ww))
    top_up = lambda C, T: np.tile([0.0, 0.0, 1.0], (len(C), 1))
    top = lambda t: np.c_[9.2 * np.cos(np.pi * t), 2.6 + 8.2 * np.sin(np.pi * t),
                          -10.5 - 2.5 * np.sin(np.pi * t)]
    q, ww = ribbon(top, 2.8, 700, 380, 160, top_up)
    parts.append((q, ww))

    P = np.concatenate([p for p, _ in parts])
    w = np.concatenate([np.broadcast_to(ww, len(p)) for p, ww in parts])
    C = np.array([0, 2.2, -8.0])
    K = 1 / 14.5
    return (P - C) * K, w, np.zeros(len(P), np.uint8)


if __name__ == '__main__':
    import re
    path = os.path.join(HERE, '..', 'js', 'data', 'holograms.js')
    old = open(path).read() if os.path.exists(path) else ''
    Pb, wb, tb, meta, azb = bust()
    Pq, wq, tq = quest()
    out = {}
    out['BUST'], n = pack(Pb, wb, tb, len(Pb), azb, fixed=meta['fixed'])
    import base64
    out['BUST_EDGES'] = base64.b64encode(meta['edges'].astype('<u2').tobytes()).decode()
    print(f"BUST: {n} particles ({meta['fixed']} nodes), {len(meta['edges'])} edges")
    # the controller is kept exactly as it is unless --pad is given (rebuilds it)
    m = re.search(r"export const PAD =\s*'([^']+)'", old)
    if m and '--pad' not in sys.argv:
        out['PAD'] = m.group(1)
        print('PAD: kept')
    else:
        Pp, wp, tp = pad()
        out['PAD'], n = pack(Pp, wp, tp, N)
        print(f'PAD: {n} particles')
    out['QUEST'], n = pack(Pq, wq, tq, N_QUEST)
    print(f'QUEST: {n} particles')
    with open(path, 'w') as f:
        f.write('// Generated by tools/make-holograms.py. Do not edit by hand.\n')
        f.write('// Per particle 5 bytes: x 11 bits | y 11 bits | z 10 bits (-1.1..1.1), then\n')
        f.write('// weight (low 6 bits, 0..63) | tag << 6 (bust: 1 = upper eyelid, 2 = iris).\n')
        f.write('// BUST has a 6th byte: the direction its surface faces (0..255 = 0..2π), to hide the far side.\n')
        eyes = [[float(a), float(b)] for a, b in meta['eyes']]
        f.write('// BUST: the first `nodes` particles are mesh vertices; BUST_EDGES = uint16 pairs of them\n')
        f.write('// (the first `fe` edges outline eyes, nose and lips).\n')
        f.write(f"export const BUST_META = {{ eyes: {eyes}, pivot: {[float(v) for v in meta['pivot']]}, "
                f"neck: {[float(v) for v in meta['neck']]}, nodes: {meta['fixed']}, fe: {meta['fe']} }};\n")
        for name in ('BUST', 'BUST_EDGES', 'PAD', 'QUEST'):
            f.write(f"export const {name} = '{out[name]}';\n")
    if PREVIEW:
        for name, P, w, views, az in (('bust', Pb, wb, [(0, 0), (0.45, 0), (-0.6, -0.05)], azb),
                                      ('quest', Pq, wq, [(0.55, -0.38), (-0.9, -0.35)], None)):
            for k, (yaw, tilt) in enumerate(views):
                preview(P, w, os.path.join(HERE, 'preview', f'{name}_{k}.png'), yaw=yaw, tilt=tilt,
                        fade=0.5 if name == 'quest' else 0.12, scale=0.5 if name == 'bust' else 0.42, az=az)
