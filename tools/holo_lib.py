"""Shared helpers for tools/make-holograms.py: signed-distance modelling, meshing, slicing into
glowing lines, and packing points for the browser."""
import base64
import numpy as np
from scipy import ndimage
from skimage import measure

rng = np.random.default_rng(11)


# ---------- signed distance primitives (negative inside) ----------
def ellipsoid(P, c, r):
    q = (P - c) / r
    k0 = np.linalg.norm(q, axis=-1)
    k1 = np.linalg.norm(q / r, axis=-1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-9)


def rbox(P, c, h, rad=0.0):
    q = np.abs(P - c) - (np.array(h) - rad)
    return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - rad


def capsule(P, a, b, ra, rb=None):
    rb = ra if rb is None else rb
    a, b = np.array(a, float), np.array(b, float)
    pa, ba = P - a, b - a
    h = np.clip((pa @ ba) / (ba @ ba), 0, 1)
    return np.linalg.norm(pa - h[..., None] * ba, axis=-1) - (ra + (rb - ra) * h)


def cyl_z(P, c, r, z0, z1, rad=0.0):
    """Vertical (along z) rounded cylinder."""
    d = np.stack([np.hypot(P[..., 0] - c[0], P[..., 1] - c[1]) - r + rad,
                  np.abs(P[..., 2] - (z0 + z1) / 2) - (z1 - z0) / 2 + rad], -1)
    return np.minimum(d.max(-1), 0) + np.linalg.norm(np.maximum(d, 0), axis=-1) - rad


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def grid(lo, hi, step):
    axes = [np.arange(l, h + step / 2, step) for l, h in zip(lo, hi)]
    G = np.stack(np.meshgrid(*axes, indexing='ij'), -1)
    return G, np.array(lo, float), step


def mesh(sdf, origin, step, blur=0.0):
    """Marching cubes on an SDF grid (inside negative). Returns vertices, faces, outward face
    normals (from the SDF gradient, so their direction is always right)."""
    if blur:
        sdf = ndimage.gaussian_filter(sdf, blur)
    v, f, _, _ = measure.marching_cubes(sdf, 0.0, spacing=(step, step, step))
    g = np.stack(np.gradient(sdf, step), 0)
    c = v[f].mean(1)
    idx = (c / step).T
    fn = np.stack([ndimage.map_coordinates(g[k], idx, order=1, mode='nearest') for k in range(3)], 1)
    fn /= np.linalg.norm(fn, axis=1, keepdims=True) + 1e-12
    return v + origin, f, fn


# ---------- slicing a mesh into contour lines ----------
def slice_mesh(v, f, fn, axis, levels):
    """Intersect the mesh with planes coord[axis] = level. Returns segments (n,2,3) + normals."""
    tri = v[f]
    t = tri[..., axis]
    segs, norms = [], []
    for L in levels:
        s = t - L
        pos = s > 0
        cnt = pos.sum(1)
        m = (cnt == 1) | (cnt == 2)
        if not m.any():
            continue
        T, S, N = tri[m], s[m], fn[m]
        P = []
        for i, j in ((0, 1), (1, 2), (2, 0)):
            cross = (S[:, i] > 0) != (S[:, j] > 0)
            u = S[:, i] / np.where(cross, S[:, i] - S[:, j], 1)
            P.append((cross, T[:, i] + (T[:, j] - T[:, i]) * u[:, None]))
        out = np.zeros((len(T), 2, 3))
        k = np.zeros(len(T), int)
        for cross, pt in P:
            idx = np.where(cross)[0]
            out[idx, k[idx]] = pt[idx]
            k[idx] += 1
        segs.append(out)
        norms.append(N)
    return np.concatenate(segs), np.concatenate(norms)


def sample_segments(segs, spacing, jitter=0.0):
    L = np.linalg.norm(segs[:, 1] - segs[:, 0], axis=1)
    cum = np.cumsum(L)
    total = cum[-1]
    s = np.arange(rng.random() * spacing, total, spacing)
    i = np.searchsorted(cum, s)
    i = np.minimum(i, len(L) - 1)
    u = (s - (cum[i] - L[i])) / np.maximum(L[i], 1e-9)
    p = segs[i, 0] + (segs[i, 1] - segs[i, 0]) * u[:, None]
    if jitter:
        p += rng.normal(0, jitter, p.shape)
    return p, i


def polyline(points, spacing, closed=False, jitter=0.0):
    P = np.array(points, float)
    if closed:
        P = np.vstack([P, P[:1]])
    segs = np.stack([P[:-1], P[1:]], 1)
    return sample_segments(segs, spacing, jitter)[0]


def total_length(segs):
    return np.linalg.norm(segs[:, 1] - segs[:, 0], axis=1).sum()


# ---------- packing: 11/11/10-bit x/y/z in a uint32 + one byte weight|tag ----------
RANGE = 1.1


def pack(P, w, tag, n, az=None, fixed=0):
    """P in hologram units (|x|,|y|,|z| < 1.1). w 0..1, tag 0..3. Shuffled so any prefix is a fair
    sample (phones use fewer particles). az (optional): direction the surface faces around the
    vertical axis (atan2(nx, nz)), stored as a 6th byte so the browser can hide the far side."""
    P, w, tag = np.asarray(P), np.asarray(w), np.asarray(tag)
    if fixed:  # the first `fixed` points keep their order (other data indexes them)
        assert np.all(np.abs(P[:fixed]) < RANGE * 0.999)
        order = np.r_[np.arange(fixed), fixed + rng.permutation(len(P) - fixed)][:n]
        P, w, tag = P[order], w[order], tag[order]
        az = None if az is None else np.asarray(az)[order]
        keep = np.ones(len(P), bool)
        order = np.arange(len(P))
    keep = np.all(np.abs(P) < RANGE * 0.999, axis=1)
    P, w, tag = P[keep], w[keep], tag[keep]
    az = None if az is None else np.asarray(az)[keep]
    order = np.arange(len(P))[:n] if fixed else rng.permutation(len(P))[:n]
    P, w, tag = P[order], w[order], tag[order]
    q = lambda v, bits: np.round((v + RANGE) / (2 * RANGE) * (2**bits - 1)).astype(np.uint32)
    word = q(P[:, 0], 11) | (q(P[:, 1], 11) << 11) | (q(P[:, 2], 10) << 22)
    k = 5 if az is None else 6
    out = np.zeros((len(P), k), np.uint8)
    out[:, :4] = word.view(np.uint8).reshape(-1, 4)
    out[:, 4] = (np.clip(w, 0, 1) * 63).astype(np.uint8) | (tag.astype(np.uint8) << 6)
    if az is not None:
        out[:, 5] = np.round((az[order] % (2 * np.pi)) / (2 * np.pi) * 256).astype(int) % 256
    return base64.b64encode(out.tobytes()).decode(), len(P)


def unpack(b64, stride=5):
    d = np.frombuffer(base64.b64decode(b64), np.uint8).reshape(-1, stride)
    word = d[:, :4].copy().view(np.uint32).ravel()
    f = lambda v, bits: v / (2**bits - 1) * 2 * RANGE - RANGE
    P = np.stack([f(word & 2047, 11), f((word >> 11) & 2047, 11), f(word >> 22, 10)], 1)
    return P, (d[:, 4] & 63) / 63, d[:, 4] >> 6


def preview(P, w, path, yaw=0.0, tilt=0.0, size=600, scale=0.42, title=None, fade=0.12, az=None):
    """Quick additive render (perspective like hologram.js) to check a model."""
    import cv2
    ca, sa, cb, sb = np.cos(yaw), np.sin(yaw), np.cos(tilt), np.sin(tilt)
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    x1 = x * ca + z * sa
    z1 = -x * sa + z * ca
    y2 = y * cb - z1 * sb
    z2 = y * sb + z1 * cb
    s = 2.6 / (2.6 - z2)
    px = (size / 2 + x1 * s * size * scale).astype(int)
    py = (size / 2 - y2 * s * size * scale).astype(int)
    depth = fade + (1 - fade) * np.clip((z2 + 1) / 2, 0, 1) ** 1.6
    al = (0.3 + 0.7 * w) * depth * 0.55
    if az is not None:
        al = al * np.clip((np.cos(az + yaw) + 0.15) * 2.5, 0, 1)
    img = np.zeros((size, size, 3), np.float32)
    ok = (px >= 0) & (px < size) & (py >= 0) & (py < size)
    hue = np.clip((y2 + 1) / 2, 0, 1)
    col = np.stack([np.full_like(hue, 1.0), 0.75 + 0.15 * (1 - hue), 0.45 + 0.45 * hue], 1)  # BGR cyan→violet
    for c in range(3):
        np.add.at(img[..., c], (py[ok], px[ok]), (al * col[:, c])[ok])
    glow = cv2.GaussianBlur(img, (0, 0), 3) * 0.5
    out = np.clip((img + glow) * 255, 0, 255).astype(np.uint8)
    if title:
        cv2.putText(out, title, (10, 22), 0, 0.6, (200, 200, 200), 1)
    cv2.imwrite(path, out)


# ---------- z-buffer (visibility + shaded previews) ----------
def rotate_y(P, yaw):
    c, s = np.cos(yaw), np.sin(yaw)
    return np.c_[P[:, 0] * c + P[:, 2] * s, P[:, 1], -P[:, 0] * s + P[:, 2] * c]


def zbuffer(V, T, res, bounds, yaw=0.0):
    """Orthographic depth (+ triangle id) buffer looking down -z after turning by yaw."""
    R = rotate_y(V, yaw)
    (x0, x1), (y0, y1) = bounds
    W = int((x1 - x0) * res)
    H = int((y1 - y0) * res)
    Z = np.full((H, W), -np.inf)
    ID = np.full((H, W), -1)
    px = (R[:, 0] - x0) * res
    py = (y1 - R[:, 1]) * res
    for t, (a, b, c) in enumerate(T):
        xs, ys, zs = px[[a, b, c]], py[[a, b, c]], R[[a, b, c], 2]
        i0, i1 = max(int(xs.min()), 0), min(int(xs.max()) + 1, W - 1)
        j0, j1 = max(int(ys.min()), 0), min(int(ys.max()) + 1, H - 1)
        if i1 < i0 or j1 < j0:
            continue
        X, Y = np.meshgrid(np.arange(i0, i1 + 1) + 0.5, np.arange(j0, j1 + 1) + 0.5)
        det = (ys[1] - ys[2]) * (xs[0] - xs[2]) + (xs[2] - xs[1]) * (ys[0] - ys[2])
        if abs(det) < 1e-12:
            continue
        l1 = ((ys[1] - ys[2]) * (X - xs[2]) + (xs[2] - xs[1]) * (Y - ys[2])) / det
        l2 = ((ys[2] - ys[0]) * (X - xs[2]) + (xs[0] - xs[2]) * (Y - ys[2])) / det
        l3 = 1 - l1 - l2
        m = (l1 >= 0) & (l2 >= 0) & (l3 >= 0)
        z = l1 * zs[0] + l2 * zs[1] + l3 * zs[2]
        sub = Z[j0:j1 + 1, i0:i1 + 1]
        upd = m & (z > sub)
        sub[upd] = z[upd]
        ID[j0:j1 + 1, i0:i1 + 1][upd] = t
    return Z, ID


def visible_tris(V, T, bounds, yaws, res=12):
    vis = np.zeros(len(T), bool)
    for yaw in yaws:
        _, ID = zbuffer(V, T, res, bounds, yaw)
        vis[np.unique(ID[ID >= 0])] = True
    return vis


def shaded(V, T, path, bounds, yaw=0.0, res=20):
    import cv2
    Z, ID = zbuffer(V, T, res, bounds, yaw)
    R = rotate_y(V, yaw)
    n = np.cross(R[T[:, 1]] - R[T[:, 0]], R[T[:, 2]] - R[T[:, 0]])
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    L = np.array([0.3, 0.4, 0.86])
    shade = np.clip(np.abs(n @ L), 0, 1)
    img = np.where(ID >= 0, 40 + 200 * shade[np.maximum(ID, 0)], 0).astype(np.uint8)
    cv2.imwrite(path, img)


def visible_points(P, yaws, res=6, eps=0.35, bounds=None):
    """Fast visibility for dense geometry: a point is visible from a view if it is (nearly) the
    front-most point in its pixel. Returns a mask over P, true if seen from any of the views."""
    seen = np.zeros(len(P), bool)
    for yaw in yaws:
        R = rotate_y(P, yaw)
        x0, y0 = R[:, 0].min(), R[:, 1].min()
        ix = ((R[:, 0] - x0) * res).astype(int)
        iy = ((R[:, 1] - y0) * res).astype(int)
        W = ix.max() + 1
        key = iy * W + ix
        zmax = np.full(key.max() + 1, -np.inf)
        np.maximum.at(zmax, key, R[:, 2])
        seen |= R[:, 2] >= zmax[key] - eps
    return seen
