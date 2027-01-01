"""Draws pictures of hand embroidery together with a list of where every stitch is.

The counter learns only from these drawings. No real photo is used for training, so every real photo is a fair
test.
Each picture is 256 x 256. A stitch is (centre x, centre y, angle, length, thread width).

    python3 synth.py 20000 out/train          draw a training set
    python3 synth.py 800 out/val 0            draw a separate set to choose settings on (different seeds)
    python3 synth.py sheet out/sheet.jpg      look at 24 of them
"""

import os, sys, time
from functools import partial

os.environ.setdefault("OPENCV_LOG_LEVEL", "ERROR")
import cv2
import numpy as np

# picture size, and the margin drawn around it so that a tilt never shows an empty corner
S, P = 256, 24
W = S + 2 * P
YY, XX = np.mgrid[0:W, 0:W].astype(np.float32)
cv2.setNumThreads(1)
# ROUND=3 draws what rounds 1 to 3 learned from, ROUND=4 what round 4 did
ROUND = int(os.environ.get("ROUND", "5"))

GROUND = [
    (0, 0.85, 0.72),
    (2, 0.9, 0.5),
    (176, 0.8, 0.55),
    (12, 0.7, 0.4),
    (115, 0.75, 0.3),
    (0, 0, 0.1),
    (18, 0.25, 0.92),
    (0, 0, 0.95),
    (105, 0.3, 0.85),
    (75, 0.6, 0.35),
    (165, 0.35, 0.9),
    (28, 0.4, 0.85),
]
THREAD = [
    (22, 0.85, 0.98),
    (26, 0.8, 0.95),
    (12, 0.9, 0.98),
    (0, 0.02, 0.97),
    (62, 0.7, 0.6),
    (88, 0.65, 0.6),
    (172, 0.85, 0.85),
    (160, 0.7, 0.95),
    (115, 0.6, 0.65),
    (135, 0.55, 0.6),
    (0, 0.9, 0.85),
    (100, 0.5, 0.85),
    (0, 0, 0.15),
    (20, 0.3, 0.9),
]


_photos = None


def photo(rng):
    """A piece of an ordinary picture that has no embroidery in it (scikit-image's sample pictures)."""
    global _photos
    if _photos is None:
        import skimage

        d = os.path.join(os.path.dirname(skimage.__file__), "data")
        names = "astronaut.png brick.png camera.png cell.png chelsea.png coffee.png coins.png grass.png gravel.png moon.png motorcycle_left.png page.png retina.jpg rocket.jpg text.png ihc.png".split()
        _photos = [
            cv2.imread(os.path.join(d, n))[..., ::-1] for n in names if os.path.exists(os.path.join(d, n))
        ]
    p = _photos[rng.integers(len(_photos))]
    k = int(min(p.shape[:2]) * rng.uniform(0.25, 0.95))
    y, x = int(rng.integers(0, p.shape[0] - k + 1)), int(rng.integers(0, p.shape[1] - k + 1))
    q = (
        cv2.resize(
            p[y : y + k, x : x + k].copy(),
            (W, W),
            interpolation=cv2.INTER_AREA if k > W else cv2.INTER_LINEAR,
        ).astype(np.float32)
        / 255
    )
    if rng.random() < 0.5:
        q = q[..., rng.permutation(3)]
    return np.ascontiguousarray(
        np.clip(q * (0.6 + 0.6 * pick(rng, GROUND) if rng.random() < 0.4 else 1), 0, 1), np.float32
    )


def rgb(h, s, v):
    return (
        cv2.cvtColor(
            np.uint8([[[h % 180, 255 * np.clip(s, 0, 1), 255 * np.clip(v, 0, 1)]]]), cv2.COLOR_HSV2RGB
        )[0, 0].astype(np.float32)
        / 255
    )


def pick(rng, table):
    if rng.random() < 0.35:
        return rgb(rng.uniform(0, 180), rng.uniform(0, 1), rng.uniform(0.12, 1))
    h, s, v = table[rng.integers(len(table))]
    return rgb(h + rng.normal(0, 4), s + rng.normal(0, 0.1), v + rng.normal(0, 0.1))


def noise1d(rng, n, k):
    x = rng.normal(size=max(3, int(k)))
    return np.interp(np.linspace(0, len(x) - 1, n), np.arange(len(x)), x)


def field(rng, k, amp):
    return cv2.resize(rng.normal(size=(k, k)).astype(np.float32), (W, W), interpolation=cv2.INTER_CUBIC) * amp


# ---- where the stitches go: each function returns [cx, cy, angle, length, width, colour group] ----
def leaves(rng, w):
    """Pairs of leaves with a middle vein, the commonest phulkari motif."""
    out = []
    for g in range(int(rng.integers(3, 10))):
        ax = rng.uniform(0, 6.283)
        p = rng.uniform(-20, W + 20, 2)
        n = int(rng.integers(5, 17))
        phi = np.deg2rad(rng.uniform(20, 78))
        L = w * rng.uniform(3, 8)
        sp = w * rng.uniform(0.72, 1.4) / max(0.42, np.sin(phi))
        d = np.array([np.cos(ax), np.sin(ax)])
        taper = rng.random() < 0.4
        for side in (1, -1) if rng.random() < 0.75 else (1,):
            for i in range(n):
                th = ax + side * phi + rng.normal(0, 0.06)
                l = (
                    L
                    * np.clip(rng.normal(1, 0.1), 0.55, 1.4)
                    * ((np.sin(np.pi * (i + 0.8) / (n + 0.6)) ** 0.6) if taper else 1)
                )
                r = p + d * sp * (i + rng.normal(0, 0.1))
                out.append(
                    (
                        *(r + np.array([np.cos(th), np.sin(th)]) * l * 0.5),
                        th,
                        l,
                        w * rng.uniform(0.8, 1.18),
                        g * 2 + (side < 0),
                    )
                )
    return out


def star(rng, w):
    """Flowers with pointed petals, each half filled with slanting stitches."""
    out = []
    g = 0
    R = w * rng.uniform(6, 13)
    n = int(rng.choice([4, 5, 6, 8, 8, 12]))
    step = R * rng.uniform(2.05, 2.6)
    a0 = rng.uniform(0, 6.283)
    o = rng.uniform(0, step, 2)
    hw = min(np.tan(np.pi / n) * 0.5, 0.42) * rng.uniform(0.75, 1.05)
    phi = np.deg2rad(rng.uniform(28, 65))
    sp = w * rng.uniform(0.8, 1.3) / np.sin(phi)
    one = rng.random() < 0.6
    for gy in range(int(W / step) + 2):
        for gx in range(int(W / step) + 2):
            c = o + np.array([gx - 1, gy - 1]) * step
            for k in range(n):
                a = a0 + 6.283 * k / n
                d = np.array([np.cos(a), np.sin(a)])
                g += 0 if one else 1
                for side in (1, -1):
                    for i in range(int(R / sp)):
                        s = (i + 0.6) * sp / R
                        if s > 0.97:
                            continue
                        edge = hw * R * (s / 0.5 if s < 0.5 else (1 - s) / 0.5)
                        th = a + side * phi + rng.normal(0, 0.05)
                        l = max(1.6 * w, edge / np.sin(phi) * rng.uniform(0.9, 1.1))
                        r = c + d * (s * R)
                        out.append(
                            (
                                *(r + np.array([np.cos(th), np.sin(th)]) * l * 0.5),
                                th,
                                l,
                                w * rng.uniform(0.85, 1.12),
                                g + (side < 0) * 1000 * (rng.random() < 0),
                            )
                        )
        g += 1
    return out


def bagh(rng, w):
    """Cloth covered edge to edge with squares of parallel stitches."""
    out = []
    a = w * rng.uniform(3.6, 9)
    th0 = rng.uniform(0, 3.1416)
    n = int(W * 1.5 / a) + 1
    sp = w * rng.uniform(0.85, 1.25)
    m = max(2, int(a / sp))
    turn = rng.random() < 0.75
    cols = int(rng.integers(1, 5))
    u, v = np.array([np.cos(th0), np.sin(th0)]), np.array([-np.sin(th0), np.cos(th0)])
    fill = rng.uniform(0.82, 0.98)
    keep = rng.uniform(0.55, 1)
    for i in range(-n // 2, n // 2 + 1):
        for j in range(-n // 2, n // 2 + 1):
            c = np.array([W / 2, W / 2]) + u * i * a + v * j * a
            if not (-a < c[0] < W + a and -a < c[1] < W + a) or rng.random() > keep:
                continue
            rot = turn and (i + j) % 2
            e, f = (v, u) if rot else (u, v)
            th = th0 + (np.pi / 2 if rot else 0)
            g = (i * 2 + j * 3) % cols
            for k in range(m):
                q = c + f * ((k + 0.5) / m - 0.5) * a * fill
                out.append(
                    (
                        q[0],
                        q[1],
                        th + rng.normal(0, 0.035),
                        a * fill * rng.uniform(0.9, 1.04),
                        a * fill / m / sp * w * rng.uniform(0.85, 1.1),
                        g,
                    )
                )
    return out


def shapes(rng, w):
    """Diamonds, circles and petals filled with parallel stitches, so the lengths change along the shape."""
    out = []
    for g in range(int(rng.integers(1, 7))):
        c = rng.uniform(0, W, 2)
        A, H = w * rng.uniform(2.2, 9), w * rng.uniform(3, 12)
        th = rng.uniform(0, 3.1416)
        tilt = rng.uniform(-0.7, 0.7)
        kind = rng.integers(3)
        sp = w * rng.uniform(0.75, 1.3)
        f = np.array([-np.sin(th), np.cos(th)])
        e = np.array([np.cos(th + tilt), np.sin(th + tilt)])
        split = rng.random() < 0.3
        for k in range(-int(H / sp), int(H / sp) + 1):
            s = k * sp / H
            half = A * (
                (1 - abs(s))
                if kind == 0
                else np.sqrt(max(0, 1 - s * s)) if kind == 1 else (1 - abs(s)) ** 0.6
            )
            if half * 2 < 1.5 * w:
                continue
            q = c + f * k * sp
            for part in (-0.5, 0.5) if split and half > 3 * w else (0,):
                l = half * (1 if part else 2) * rng.uniform(0.93, 1.05)
                out.append(
                    (
                        *(q + e * half * part),
                        th + tilt + rng.normal(0, 0.035),
                        l,
                        w * rng.uniform(0.85, 1.12),
                        g,
                    )
                )
    return out


def packed(rng, w):
    """Leaves and bars filled so tightly that hardly any cloth shows."""
    out = []
    for g in range(int(rng.integers(1, 5))):
        c = rng.uniform(0, W, 2)
        a = rng.uniform(0, 6.283)
        d = np.array([np.cos(a), np.sin(a)])
        phi = np.deg2rad(rng.uniform(12, 90))
        H = w * rng.uniform(4, 16)
        A = w * rng.uniform(3, 8)
        sp = w * rng.uniform(0.55, 0.85) / max(0.35, np.sin(phi))
        n = int(2 * H / sp)
        leaf = rng.random() < 0.6
        for i in range(n):
            s = 2 * (i + 0.5) / n - 1
            l = A * ((1 - s * s) ** 0.5 if leaf else 1) * rng.uniform(0.93, 1.07)
            th = a + phi + rng.normal(0, 0.04)
            out.append((*(c + d * s * H), th, max(l, 1.6 * w), w * rng.uniform(0.85, 1.15), g))
    return out


def rows(rng, w):
    """Bands of slanting or upright stitches."""
    out = []
    ax = rng.uniform(0, 6.283)
    d = np.array([np.cos(ax), np.sin(ax)])
    nrm = np.array([-d[1], d[0]])
    phi = np.deg2rad(rng.uniform(40, 110))
    L = w * rng.uniform(2.4, 7)
    sp = w * rng.uniform(0.8, 1.5) / max(0.5, np.sin(phi))
    row = L * np.sin(phi) * rng.uniform(0.95, 1.35)
    flip = rng.random() < 0.4
    o = np.array([W / 2, W / 2]) + rng.uniform(-60, 60, 2)
    nb = int(rng.integers(1, 9))
    g = 0
    for b in range(nb):
        g += rng.random() < 0.5
        m = int(rng.integers(6, 36))
        off = rng.uniform(-60, 60)
        ph = -phi if flip and b % 2 else phi
        for i in range(m):
            c = o + nrm * (b - nb / 2) * row + d * (sp * (i - m / 2 + rng.normal(0, 0.1)) + off)
            out.append(
                (
                    c[0],
                    c[1],
                    ax + ph + rng.normal(0, 0.05),
                    L * np.clip(rng.normal(1, 0.09), 0.6, 1.35),
                    w * rng.uniform(0.8, 1.18),
                    g,
                )
            )
    return out


def running(rng, w):
    """Running stitch: dashes along lines and curves, with cloth showing between them."""
    out = []
    n = int(rng.integers(2, 12))
    ax = rng.uniform(0, 6.283)
    gap = w * rng.uniform(1.8, 6)
    L = w * rng.uniform(1.8, 5.5)
    space = rng.uniform(0.25, 1.1)
    bend = rng.normal(0, 0.006) if rng.random() < 0.6 else 0
    o = np.array([W / 2, W / 2]) + rng.uniform(-50, 50, 2)
    d = np.array([np.cos(ax), np.sin(ax)])
    nrm = np.array([-d[1], d[0]])
    for b in range(n):
        s = -W * 0.8 + rng.uniform(0, L * 2)
        y = (b - n / 2) * gap
        while s < W * 0.8:
            l = L * np.clip(rng.normal(1, 0.12), 0.6, 1.5)
            a = bend * (s + l / 2)
            c = o + d * (s + l / 2) + nrm * (y + bend * (s + l / 2) ** 2 / 2)
            out.append((c[0], c[1], ax + a + rng.normal(0, 0.05), l, w * rng.uniform(0.85, 1.15), b // 3))
            s += l * (1 + space)
    return out


def fans(rng, w):
    """Rounds of stitches that all point at the middle."""
    out = []
    w *= 0.8
    for g in range(int(rng.integers(1, 7))):
        c = rng.uniform(0, W, 2)
        R = w * rng.uniform(4, 9)
        r0 = R * rng.uniform(0.1, 0.4)
        arc = rng.choice([6.283, 6.283, 3.1416])
        n = int(arc * R * rng.uniform(0.5, 0.85) / w / 1.2)
        a0 = rng.uniform(0, 6.283)
        for i in range(n):
            th = a0 + arc * i / max(1, n) + rng.normal(0, 0.025)
            l = (R - r0) * np.clip(rng.normal(1, 0.07), 0.6, 1.3)
            out.append(
                (
                    *(c + np.array([np.cos(th), np.sin(th)]) * (r0 + l / 2)),
                    th,
                    l,
                    w * rng.uniform(0.8, 1.12),
                    g,
                )
            )
    return out


def arms(rng, w):
    """A grid of flowers whose arms are two slanting bands meeting at a middle line, with strips of bare cloth
    between flowers."""
    out = []
    n = int(rng.choice([4, 4, 4, 6, 8]))
    band = w * rng.uniform(2.2, 4.2)
    R = band * rng.uniform(2.2, 4)
    phi = np.deg2rad(rng.uniform(32, 62))
    a0 = rng.uniform(0, 6.283)
    step = R * rng.uniform(1.75, 2.5)
    sp = w * rng.uniform(0.82, 1.35) / np.sin(phi)
    o = rng.uniform(0, step, 2)
    shift = rng.choice([0, 0, 0.5])
    rot = np.pi / n if rng.random() < 0.3 else 0
    alt = rng.random() < 0.7
    tip = rng.random() < 0.5
    u, v = np.array([np.cos(a0), np.sin(a0)]), np.array([-np.sin(a0), np.cos(a0)])
    m = int(W / step) + 2
    for i in range(-m, m + 1):
        for j in range(-m, m + 1):
            c = np.array([W / 2, W / 2]) + o - step / 2 + u * (i + shift * (j % 2)) * step + v * j * step
            if not (-R < c[0] < W + R and -R < c[1] < W + R):
                continue
            for k in range(n):
                a = a0 + 6.283 * k / n + rot
                d = np.array([np.cos(a), np.sin(a)])
                r0 = band * 0.35 / np.tan(np.pi / n) if n > 4 else 0
                for side in (1, -1):
                    for q in range(int((R - r0) / sp)):
                        s = r0 + (q + 0.5) * sp
                        l = (
                            band
                            / np.sin(phi)
                            * (1 if not tip or s < R * 0.7 else max(0.45, (R - s) / (R * 0.3)))
                            * rng.uniform(0.92, 1.08)
                        )
                        th = a + side * phi + rng.normal(0, 0.04)
                        out.append(
                            (
                                *(c + d * s + np.array([np.cos(th), np.sin(th)]) * l * 0.5),
                                th,
                                l,
                                w * rng.uniform(0.85, 1.12),
                                (j % 2 if alt else 0),
                            )
                        )
    return out


def steps(rng, w):
    """Diamonds and squares made of rows of side-by-side stitches, a line of bare cloth between one row and
    the next."""
    out = []
    a0 = rng.uniform(0, 6.283)
    D = w * rng.uniform(7, 15)
    L = w * rng.uniform(2.6, 5.5)
    gap = w * rng.uniform(0.25, 0.9)
    slant = rng.uniform(-0.5, 0.5)
    sp = w * rng.uniform(0.85, 1.3)
    u, v = np.array([np.cos(a0), np.sin(a0)]), np.array([-np.sin(a0), np.cos(a0)])
    o = rng.uniform(0, D, 2)
    n = int(W / D) + 2
    two = rng.random() < 0.6
    kind = rng.random() < 0.75
    edge = w * rng.uniform(0.3, 1.6)
    for i in range(-n, n + 1):
        for j in range(-n, n + 1):
            c = np.array([W / 2, W / 2]) + o - D / 2 + u * (i + 0.5 * (j % 2)) * 2 * D + v * j * D
            if not (-D < c[0] < W + D and -D < c[1] < W + D):
                continue
            y = -D + L / 2 + edge
            while y < D - L / 2:
                half = (D - abs(y) - edge) if kind else D * 0.9 - edge
                for q in range(-int(half / sp), int(half / sp) + 1):
                    x = q * sp
                    th = a0 + np.pi / 2 + slant * (np.sign(x) if two else 1) + rng.normal(0, 0.04)
                    out.append(
                        (
                            *(c + u * x + v * y),
                            th,
                            L * rng.uniform(0.93, 1.07),
                            w * rng.uniform(0.85, 1.12),
                            (0 if x < 0 or not two else 1) + 2 * (j % 2),
                        )
                    )
                y += L * np.cos(slant) + gap
    return out


def wheels(rng, w):
    """Round flowers, half rounds and fans of long stitches that meet in the middle, so close that they touch
    at the rim."""
    out = []
    R = w * rng.uniform(4.5, 13)
    step = R * rng.uniform(2.05, 3)
    a0 = rng.uniform(0, 6.283)
    tight = rng.uniform(0.82, 1.6)
    hole = rng.uniform(0.06, 0.32) if rng.random() < 0.4 else rng.uniform(0, 0.06)
    arc = [6.283, 6.283, 6.283, 3.1416, rng.uniform(1.2, 2.6)][rng.integers(5)]
    short = rng.uniform(0.6, 0.85) if rng.random() < 0.15 else 1
    two = rng.random() < 0.2
    if rng.random() < 0.55:
        o = rng.uniform(0, step, 2)
        m = int(W / step) + 2
        mid = [o + np.array([i + 0.5 * (j % 2), j]) * step for j in range(-1, m) for i in range(-1, m)]
    else:
        mid = [rng.uniform(0, W, 2) for _ in range(int(rng.integers(1, 5)))]
    for g, c in enumerate(mid):
        if not (-R < c[0] < W + R and -R < c[1] < W + R):
            continue
        Rg = R * rng.uniform(0.88, 1.12)
        n = max(5, int(arc * Rg / (w * tight)))
        t0 = a0 if arc < 6 else rng.uniform(0, 6.283)
        for i in range(n):
            th = t0 + arc * (i + rng.normal(0, 0.13)) / n
            r0 = Rg * hole * rng.uniform(0.8, 1.2)
            l = (Rg * (short if i % 2 else 1) - r0) * np.clip(rng.normal(1, 0.05), 0.75, 1.2)
            out.append(
                (
                    *(c + np.array([np.cos(th), np.sin(th)]) * (r0 + l / 2)),
                    th,
                    l,
                    w * rng.uniform(0.8, 1.15),
                    g * 2 + (two and i * 4 // n % 2),
                )
            )
        # a sequin or a knot in the middle
        if hole > 0.06 and rng.random() < 0.5:
            out.append((*c, 0, Rg * hole * rng.uniform(0.7, 1.1), 0, -1))
    return out


def daisy(rng, w):
    """Flowers whose petals are filled with a few long stitches lying along the petal."""
    out = []
    R = w * rng.uniform(6, 13)
    step = R * rng.uniform(2.1, 3)
    n = int(rng.integers(4, 11))
    m = int(rng.integers(2, 8))
    sp = w * rng.uniform(0.8, 1.25)
    o = rng.uniform(0, step, 2)
    k = int(W / step) + 2
    r0 = max(m * sp * n / 6.283 * rng.uniform(0.5, 1), R * 0.08)
    close = rng.uniform(0.2, 0.9)
    if r0 > R * 0.6:
        m = 2
        r0 = R * 0.2
    for g, (i, j) in enumerate((i, j) for j in range(-1, k) for i in range(-1, k)):
        c = o + np.array([i + 0.5 * (j % 2), j]) * step
        a0 = rng.uniform(0, 6.283)
        for q in range(n):
            for e in range(m):
                v = (e - (m - 1) / 2) * sp
                x = 2 * v / max(1, m * sp)
                a = a0 + 6.283 * q / n
                f = np.array([-np.sin(a), np.cos(a)])
                d = np.array([np.cos(a), np.sin(a)])
                l = (R - r0) * (1 - 0.55 * x * x) * rng.uniform(0.93, 1.07)
                th = a + close * v / R + rng.normal(0, 0.03)
                out.append(
                    (
                        *(c + d * (r0 + l / 2) + f * v * (1 - 0.3 * close)),
                        th,
                        l,
                        w * rng.uniform(0.85, 1.12),
                        g * 2 + (q % 2 if n % 2 == 0 and g % 3 == 0 else 0),
                    )
                )
        if rng.random() < 0.4:
            out.append((*c, 0, r0 * rng.uniform(0.6, 1), 0, -1))
    return out


def holed(rng, w):
    """Squares, diamonds and rounds of parallel stitches with a bare place in the middle, often with a sequin
    on it."""
    out = []
    a = w * rng.uniform(8, 19)
    gap = w * rng.uniform(0.4, 3)
    step = a + gap
    a0 = rng.uniform(0, 6.283)
    u, v = np.array([np.cos(a0), np.sin(a0)]), np.array([-np.sin(a0), np.cos(a0)])
    kind = rng.integers(3)
    sp = w * rng.uniform(0.8, 1.3)
    rh = a * rng.uniform(0.1, 0.27)
    o = rng.uniform(0, step, 2)
    k = int(W / step) + 2
    turn = rng.random() < 0.4
    cols = int(rng.integers(1, 4))
    disc = rng.random() < 0.6
    for i in range(-k, k + 1):
        for j in range(-k, k + 1):
            c = np.array([W / 2, W / 2]) + o - step / 2 + u * i * step + v * j * step
            if not (-a < c[0] < W + a and -a < c[1] < W + a):
                continue
            th = a0 + (0.7854 if kind == 0 else 0) + (1.5708 if turn and (i + j) % 2 else 0)
            d, f = np.array([np.cos(th), np.sin(th)]), np.array([-np.sin(th), np.cos(th)])
            H = a / 1.4142 if kind == 0 else a / 2
            g = (i + 2 * j) % cols
            for q in range(-int(H / sp), int(H / sp) + 1):
                s = q * sp
                half = H - abs(s) if kind == 0 else a / 2 if kind == 1 else np.sqrt(max(0, H * H - s * s))
                h = np.sqrt(max(0, rh * rh - s * s)) + (w * 0.3 if abs(s) < rh else 0)
                for x0, x1 in ((-half, -h), (h, half)) if h else ((-half, half),):
                    if x1 - x0 > 1.5 * w:
                        l = (x1 - x0) * rng.uniform(0.95, 1.05)
                        out.append(
                            (
                                *(c + f * s + d * (x0 + x1) / 2),
                                th + rng.normal(0, 0.035),
                                l,
                                w * rng.uniform(0.85, 1.12),
                                g,
                            )
                        )
            if disc:
                out.append((*c, 0, rh * rng.uniform(0.55, 0.95), 0, -1))
    return out


def brick(rng, w):
    """Darning: side-by-side lines of stitches, each line broken at its own places. Covers the cloth, a round
    or a diamond."""
    out = []
    a0 = rng.uniform(0, 6.283)
    d, f = np.array([np.cos(a0), np.sin(a0)]), np.array([-np.sin(a0), np.cos(a0)])
    sp = w * rng.uniform(0.85, 1.35)
    L = w * rng.uniform(3, 9)
    gap = w * rng.uniform(0.1, 0.8)
    shift = rng.choice([0.5, 0.3333, 0.25, 0])
    wild = rng.random() < 0.4
    c = np.array([W / 2, W / 2]) + rng.uniform(-40, 40, 2)
    H = W if rng.random() < 0.4 else w * rng.uniform(7, 16)
    kind = rng.integers(2)
    band = L * rng.uniform(1, 4) if rng.random() < 0.5 else 1e9
    for j in range(-int(H / sp), int(H / sp) + 1):
        y = j * sp
        half = H if H == W else H - abs(y) if kind else np.sqrt(max(0, H * H - y * y))
        x = -half + ((rng.uniform(-1, 0) if wild else -((j * shift) % 1)) * L)
        while x < half:
            l = L * np.clip(rng.normal(1, 0.08), 0.6, 1.4)
            x0, x1 = max(x, -half), min(x + l, half)
            if x1 - x0 > 1.6 * w:
                m = (x0 + x1) / 2
                out.append(
                    (
                        *(c + f * y + d * m),
                        a0 + rng.normal(0, 0.03),
                        x1 - x0,
                        w * rng.uniform(0.85, 1.12),
                        int((m + 999) // band) % 4 if band < 1e8 else 0,
                    )
                )
            x += l + gap
    return out


def backs(rng, w):
    """The wrong side of flat work. Every long stitch in front leaves one short dash behind, so dashes stand
    in lines along the edges of the shapes, now and then two side by side, with a longer jump here and
    there."""
    out = []
    L = w * rng.uniform(1.6, 3)
    step = L * rng.uniform(1.25, 3)
    gap = w * rng.uniform(2.6, 8)
    wob = rng.uniform(0.04, 0.32)
    pair = rng.uniform(0, 0.3)
    a0 = rng.uniform(0, 6.283)
    c0 = np.array([W / 2, W / 2]) + rng.uniform(-90, 90, 2)
    u, v = np.array([np.cos(a0), np.sin(a0)]), np.array([-np.sin(a0), np.cos(a0)])
    lines = []
    kind = rng.integers(4)
    every = int(rng.integers(1, 5))
    n = int(W / gap) + 2
    # straight lines, broken where one shape ends
    if kind == 0:
        for j in range(-n, n + 1):
            s = -W + rng.uniform(0, 3 * step)
            while s < W:
                l = step * rng.integers(4, 26)
                lines.append((c0 + v * j * gap + u * s, a0, l, j // every))
                s += l + step * rng.uniform(0.6, 4)
    # arrow heads, one inside the next
    elif kind == 1:
        half = rng.uniform(0.5, 1.1)
        l = step * rng.integers(5, 22)
        for j in range(-n, n + 1):
            [
                lines.append(
                    (
                        c0 + u * j * gap / np.sin(half) + v * k * rng.uniform(0.2, 0.8) * step,
                        a0 + k * half,
                        l * rng.uniform(0.8, 1.15),
                        j // every,
                    )
                )
                for k in (-1, 1)
            ]
    # squares and angles, one inside the next
    elif kind == 2:
        for i in range(-2, 3):
            for j in range(-2, 3):
                m = int(rng.integers(2, 6))
                c = c0 + (u * i + v * j) * (2 * m + 2) * gap
                for q in range(1, m + 1):
                    [
                        lines.append((c + (d * f + e * -1) * q * gap, a, 2 * q * gap, q // every))
                        for d, e, a, f in (
                            (v, u, a0, 1),
                            (v, u, a0, -1),
                            (u, v, a0 + 1.5708, 1),
                            (u, v, a0 + 1.5708, -1),
                        )
                        if rng.random() < 0.85
                    ]
    else:  # both ways at once
        for j in range(-n, n + 1):
            lines.append((c0 + v * j * gap * 1.6 - u * W, a0, 2 * W, 0))
            j % 3 == 0 and lines.append((c0 + u * j * gap * 1.6 - v * W, a0 + 1.5708, 2 * W, 1))
    for p, a, l, g in lines:
        d, f = np.array([np.cos(a), np.sin(a)]), np.array([-np.sin(a), np.cos(a)])
        s = rng.uniform(0, step)
        while s < l:
            k = L * np.clip(rng.normal(1, 0.2), 0.75, 1.7)
            b = w * rng.uniform(0.7, 1.15)
            c = p + d * s + f * rng.normal(0, 0.22 * w)
            th = a + rng.normal(0, wob)
            out.append((*c, th, max(k, 1.5 * b), b, g))
            if rng.random() < pair:
                m = c + d * rng.uniform(-0.7, 0.7) * k + f * rng.choice([-1, 1]) * w * rng.uniform(0.75, 1.2)
                out.append((*m, th + rng.normal(0, 0.12), max(1.5 * b, k * rng.uniform(0.6, 1.1)), b, g))
            s += step * np.clip(rng.normal(1, 0.22), 0.55, 2)
    out = [(*q[:5], q[5] % 4) for q in out if -20 < q[0] < W + 20 and -20 < q[1] < W + 20]
    # a jump to the next place
    for _ in range(int(rng.integers(0, 6)) if out else 0):
        q = out[rng.integers(len(out))]
        out.append(
            (
                q[0] + rng.normal(0, 2 * w),
                q[1] + rng.normal(0, 2 * w),
                q[2] + rng.normal(0, 0.7),
                w * rng.uniform(4, 11),
                w * rng.uniform(0.9, 1.7),
                q[5],
            )
        )
    return out


def shadows(rng, img, st, w):
    """The stitches of the other side, showing faintly through thin cloth."""
    m = np.zeros((W, W), np.float32)
    turn = rng.choice([-1, 1]) * rng.uniform(0.5, 1.5708)
    far = w * rng.uniform(2.5, 7)
    for q in st[:: int(rng.integers(1, 3))]:
        d = np.array([np.cos(q[2] + turn), np.sin(q[2] + turn)]) * far
        p = np.array(q[:2])
        cv2.line(
            m,
            tuple(int(z) for z in p),
            tuple(int(z) for z in p + d),
            1.0,
            max(1, int(w * rng.uniform(0.5, 1.1))),
            cv2.LINE_AA,
        )
    m = np.clip(cv2.GaussianBlur(m, (0, 0), w * rng.uniform(0.2, 0.8)) * (1 + field(rng, 30, 0.5)), 0, 1)[
        ..., None
    ] * rng.uniform(0.06, 0.42)
    img[:] = img * (1 - m) + pick(rng, THREAD) * rng.uniform(0.25, 0.9) * m


def traces(rng, img, w):
    """The pattern traced on the cloth before sewing: broad mottled lines of ink that show on the back."""
    m = np.zeros((W, W), np.float32)
    a = rng.uniform(0, 6.283)
    th = max(1, int(w * rng.uniform(0.6, 2)))
    gap = w * rng.uniform(5, 16)
    for k in range(int(rng.integers(1, 5))):
        p = rng.uniform(-20, W + 20, 2)
        pts = [p]
        turn = rng.uniform(0.5, 2.2)
        for j in range(int(rng.integers(3, 14))):
            p = p + gap * rng.uniform(0.6, 1.6) * np.array(
                [
                    np.cos(a + turn * (j % 2) + rng.normal(0, 0.1)),
                    np.sin(a + turn * (j % 2) + rng.normal(0, 0.1)),
                ]
            )
            pts.append(p)
        cv2.polylines(m, [np.int32(pts)], bool(rng.random() < 0.3), 1.0, th, cv2.LINE_AA)
        a += rng.uniform(0, 1.6)
    m = np.clip(cv2.GaussianBlur(m, (0, 0), rng.uniform(0.6, 2.2)) * (1 + field(rng, 60, 0.45)), 0, 1)[
        ..., None
    ] * rng.uniform(0.15, 0.75)
    img[:] = img * (1 - m) + np.clip(img * rng.uniform(0.25, 0.7) + rng.uniform(-0.05, 0.12, 3), 0, 1) * m


def odd(rng):
    """Things that are not sewn but look a little like it: stripes and folds, piles of cloth, rows of goods on
    a shelf, beads. None of it is ever counted."""
    img = cloth(rng)
    a = rng.uniform(0, 3.1416) if rng.random() < 0.5 else rng.normal(0, 0.08)
    c, s = np.cos(a), np.sin(a)
    x, y = XX * c + YY * s, -XX * s + YY * c
    p = float(np.exp(rng.uniform(np.log(5), np.log(34))))
    kind = rng.integers(4)
    deep = rng.uniform(0.15, 0.7)
    y = y + rng.uniform(0, 1.4) * p * np.sin(x / rng.uniform(25, 120) + rng.uniform(0, 6))
    edge = np.concatenate(
        [
            [-2 * W],
            -2 * W
            + np.cumsum(p * np.clip(rng.normal(1, rng.uniform(0, 0.45), int(5 * W / p) + 4), 0.35, 2.4)),
        ]
    )
    i = np.clip(np.searchsorted(edge, y) - 1, 0, len(edge) - 2)
    v = 2 * (y - edge[i]) / (edge[i + 1] - edge[i]) - 1
    many = [pick(rng, THREAD if rng.random() < 0.6 else GROUND) for _ in range(int(rng.integers(1, 7)))]
    # stripes, folds, a pile of folded cloth
    if kind < 2:
        col = (
            np.array([many[k] for k in rng.integers(0, len(many), len(edge))], np.float32)[i]
            * (1 + rng.normal(0, 0.1, len(edge)))[i][..., None]
        )
        k = rng.uniform(1.5, 6)
        lit = 1 - deep * np.abs(v) ** k + rng.uniform(-0.2, 0.2) * v
        part = col * np.float32(lit)[..., None]
        if kind == 1:
            lo, hi = np.sort(rng.uniform(-0.1, 1.1, 2)) * W
            m = np.float32((XX * c + YY * s > lo) & (XX * c + YY * s < max(hi, lo + 60)))[..., None]
            img = img * (1 - m) + part * m
        else:
            img = part
        img = img * (1 + field(rng, int(rng.integers(3, 30)), 0.08))[..., None]
    # goods in rows, or beads on a string
    else:
        wide = p * rng.uniform(0.8, 2.6)
        j = np.floor(x / wide + 0.5 * (i % 2) * (rng.random() < 0.3)).astype(int)
        u = 2 * (x / wide + 0 - np.floor(x / wide)) - 1
        j = np.floor(x / wide).astype(int)
        some = rng.integers(0, len(many), 4099)
        key = (j * 131 + i * 977) % 4099
        r = np.maximum(np.abs(u), np.abs(v)) if kind == 2 else np.sqrt(u * u + v * v)
        lim = rng.uniform(0.6, 0.97)
        m = np.float32(np.clip((lim - r) * p / 3, 0, 1) * (rng.random(4099) < rng.uniform(0.5, 1))[key])[
            ..., None
        ]
        lit = (
            1
            - deep * np.clip(r, 0, 1) ** 3
            + rng.uniform(0, 0.5) * np.exp(-((u + 0.3) ** 2 + (v + 0.3) ** 2) / 0.08)
        ) * (1 + rng.normal(0, 0.12, 4099))[key]
        img = img * (1 - m) + np.array(many, np.float32)[some[key]] * np.float32(lit)[..., None] * m
    return np.ascontiguousarray(np.clip(img, 0, 1.2), np.float32)


def loose(rng, w):
    return [
        (*rng.uniform(0, W, 2), rng.uniform(0, 3.1416), w * rng.uniform(2.2, 9), w * rng.uniform(0.8, 1.2), g)
        for g in range(int(rng.integers(3, 26)))
    ]


LAYOUTS, ODDS = (leaves, arms, steps, star, bagh, shapes, packed, rows, running, fans, loose), (
    0.19,
    0.15,
    0.08,
    0.1,
    0.1,
    0.1,
    0.06,
    0.09,
    0.07,
    0.03,
    0.03,
)
# since round 4, after looking at real phulkari from other hands, and at its back
LAYOUTS4, ODDS4 = LAYOUTS + (wheels, daisy, holed, brick, backs), (
    0.12,
    0.1,
    0.05,
    0.07,
    0.05,
    0.07,
    0.06,
    0.07,
    0.05,
    0.02,
    0.02,
    0.12,
    0.04,
    0.05,
    0.03,
    0.08,
)
if ROUND > 4:
    ODDS4 = (0.12, 0.09, 0.05, 0.07, 0.05, 0.06, 0.05, 0.07, 0.06, 0.02, 0.02, 0.12, 0.04, 0.05, 0.03, 0.1)
# ONLY=backs draws nothing but backs
if os.environ.get("ONLY"):
    LAYOUTS4 = tuple(globals()[k] for k in os.environ["ONLY"].split(","))
    ODDS4 = (1 / len(LAYOUTS4),) * len(LAYOUTS4)


# ---- the cloth, the thread, and everything that is not a stitch ----
def cloth(rng):
    img = np.ones((W, W, 3), np.float32) * pick(rng, GROUND)
    a = rng.uniform(0, 3.1416)
    x, y = XX * np.cos(a) + YY * np.sin(a), -XX * np.sin(a) + YY * np.cos(a)
    p = rng.uniform(2, 7)
    flat = 0.3 if rng.random() < 0.5 else 1
    if rng.random() < 0.15:
        m = np.sin(x * rng.uniform(0.05, 0.5)) > rng.uniform(-0.6, 0.6)
        m = m ^ (np.sin(y * rng.uniform(0.05, 0.5)) > 0) if rng.random() < 0.4 else m
        img[m] = img[m] * 0.4 + pick(rng, GROUND) * 0.6
    amp = rng.uniform(0, 0.13) * flat
    img *= (
        1
        + amp * np.sin(6.283 * x / p) * np.sin(6.283 * y / p)
        + flat * rng.uniform(0, 0.05) * np.interp(x, np.linspace(-W, 2 * W, 900), rng.normal(size=900))
        + flat * rng.uniform(0, 0.05) * np.interp(y, np.linspace(-W, 2 * W, 900), rng.normal(size=900))
    )[..., None]
    if rng.random() < 0.42:
        weave(rng, img)
    if rng.random() < 0.38:
        prints(rng, img)
    if rng.random() < 0.3:  # creases
        for _ in range(int(rng.integers(1, 4))):
            b = rng.uniform(0, 3.1416)
            img *= (
                1
                + rng.uniform(-0.25, 0.2)
                * np.exp(-(((XX * np.cos(b) + YY * np.sin(b) - rng.uniform(0, W)) / rng.uniform(4, 25)) ** 2))
            )[..., None]
    return img * (1 + field(rng, int(rng.integers(3, 9)), 0.06))[..., None]


def weave(rng, img):
    """Cloth whose own yarns can be seen, over and under. From close up they look a little like stitches, and
    they must never be counted."""
    p = float(np.exp(rng.uniform(np.log(2.6), np.log(15))))
    q = p * rng.uniform(0.75, 1.35)
    a = rng.uniform(0, 3.1416)
    c, s = np.cos(a), np.sin(a)
    x, y = XX * c + YY * s + 2 * W, -XX * s + YY * c + 2 * W
    t = np.linspace(0, 5 * W, 700)
    wob = rng.uniform(0, 0.5) * p
    x = x + np.interp(y, t, noise1d(rng, 700, rng.uniform(20, 300))) * wob * 0.5
    y = y + np.interp(x, t, noise1d(rng, 700, rng.uniform(20, 300))) * wob * 0.5
    i, j = np.floor(x / p), np.floor(y / q)
    u, v = 2 * (x / p - i) - 1, 2 * (y / q - j) - 1
    kind = rng.random()
    over = (i + j) % 2 < 1 if kind < 0.7 else (i + j) % 4 < 2 if kind < 0.9 else (i + 2 * j) % 5 < 1
    k, b = rng.uniform(0.4, 1), rng.uniform(0.1, 0.8)
    m = np.where(
        over,
        np.sqrt(np.clip(1 - k * u * u, 0, 1)) * (1 - b * v * v),
        np.sqrt(np.clip(1 - k * v * v, 0, 1)) * (1 - b * u * u) * rng.uniform(0.75, 1),
    )
    yarn = np.interp(np.where(over, i, j + 400), np.arange(1200), rng.normal(0, rng.uniform(0, 0.09), 1200))
    # two-colour cloth
    if rng.random() < 0.15:
        img[over] = img[over] * 0.5 + pick(rng, GROUND) * 0.5
    img *= (1 + rng.uniform(0.12, 0.8) * (m - m.mean()) + yarn)[..., None]
    np.clip(img, 0, 1.2, out=img)


def prints(rng, img):
    """A design that is only printed: ink dots, outlines and flat shapes. None of it counts as a stitch."""
    ov = img.copy()
    ink = tuple(
        float(v) for v in (rgb(0, 0, rng.uniform(0.05, 0.3)) if rng.random() < 0.6 else pick(rng, THREAD))
    )
    kind = rng.choice(4, p=(0.4, 0.27, 0.28, 0.05))
    for _ in range(int(rng.integers(1, 7))):
        c = rng.uniform(0, W, 2)
        r = rng.uniform(12, 90)
        n = int(rng.choice([3, 4, 4, 6, 8, 40]))
        a0 = rng.uniform(0, 6.283)
        pts = np.array(
            [
                c
                + r
                * (1 if n > 8 or k % 2 == 0 or rng.random() < 0.5 else 0.6)
                * np.array([np.cos(a0 + 6.283 * k / n), np.sin(a0 + 6.283 * k / n)])
                for k in range(n)
            ]
        )
        if kind == 0:
            q = np.vstack(
                [
                    np.linspace(
                        pts[i],
                        pts[(i + 1) % n],
                        max(2, int(np.linalg.norm(pts[i] - pts[(i + 1) % n]) / rng.uniform(6, 13))),
                    )
                    for i in range(n)
                ]
            )
            rad = int(rng.integers(1, 5))
            [cv2.circle(ov, (int(u), int(v)), rad, ink, -1, cv2.LINE_AA) for u, v in q]
        elif kind == 1:
            cv2.polylines(ov, [np.int32(pts)], True, ink, int(rng.integers(1, 5)), cv2.LINE_AA)
        elif kind == 2:
            cv2.fillPoly(ov, [np.int32(pts)], tuple(float(v) for v in pick(rng, THREAD)), cv2.LINE_AA)
        else:
            [
                cv2.line(
                    ov,
                    *(
                        tuple(
                            int(v)
                            for v in c
                            + np.array([np.cos(a0), np.sin(a0)]) * s * r
                            + np.array([-np.sin(a0), np.cos(a0)]) * k * rng.uniform(4, 9)
                        )
                        for s in (-1, 1)
                    ),
                    ink,
                    int(rng.integers(1, 4)),
                    cv2.LINE_AA,
                )
                for k in range(-4, 5)
            ]
    m = rng.uniform(0.45, 0.95)
    img[:] = img * (1 - m) + ov * m


def style(rng):
    y = dict(
        twist=rng.uniform(0.03, 0.28) if rng.random() < 0.45 else 0,
        pitch=rng.uniform(0.8, 2.4),
        skew=rng.choice([-1, 1]) * rng.uniform(0.4, 1.2),
        fibre=rng.uniform(0.03, 0.3),
        rim=rng.uniform(0.02, 0.55),
        side=rng.uniform(-0.25, 0.25),
        sheen=rng.uniform(0, 0.55),
        power=rng.uniform(2.2, 8),
        bend=rng.uniform(0, 0.16),
        hole=rng.uniform(0, 0.6),
        dark=rng.uniform(0, 0.5),
        aniso=rng.uniform(0, 0.35),
        phase=rng.uniform(0, 3.1416),
        sh=(rng.uniform(-2, 2), rng.uniform(-2, 2)),
        jit=rng.uniform(0.03, 0.14),
    )
    # untwisted silk, as in phulkari: neighbours melt together, and only a soft edge, the sheen and the ends
    # tell them apart
    if rng.random() < 0.5:
        y.update(
            twist=0,
            rim=rng.uniform(0.04, 0.28),
            dark=rng.uniform(0.05, 0.34),
            hole=rng.uniform(0, 0.5),
            side=rng.uniform(-0.2, 0.2),
            power=rng.uniform(1.8, 5),
            jit=rng.uniform(0.03, 0.09),
            bend=rng.uniform(0.02, 0.2),
            strands=rng.uniform(0.03, 0.17),
        )
    return y


def style4(rng):
    """Thread as it really looks up close: uneven wool, floss that shines where it dives into the cloth, and
    floss so smooth that no eye could part the stitches."""
    y = style(rng)
    k = rng.random()
    if k < 0.28:
        y.update(
            fuzz=rng.uniform(0.08, 0.3),
            twist=y["twist"] * 0.6,
            fibre=rng.uniform(0.12, 0.4),
            rim=rng.uniform(0.1, 0.5),
            sheen=rng.uniform(0, 0.2),
            hole=rng.uniform(0, 0.35),
            jit=rng.uniform(0.04, 0.16),
            bend=rng.uniform(0.05, 0.3),
        )
    elif k < 0.55:
        y.update(bead=rng.uniform(0.15, 0.8), power=rng.uniform(2.5, 9), hole=rng.uniform(0.1, 0.6))
    elif k < 0.69:
        f = rng.uniform(0.1, 1)
        y.update(
            twist=0,
            rim=0.09 * f * rng.random(),
            dark=0.09 * f * rng.random(),
            hole=0.14 * f * rng.random(),
            side=rng.uniform(-0.04, 0.04) * f,
            jit=0.004 + 0.03 * f * rng.random(),
            strands=rng.uniform(0.04, 0.2),
            power=rng.uniform(2, 7),
            spread=rng.uniform(1.2, 2.2),
        )
    if ROUND < 5:
        return y
    # smooth in the middle, bright where it goes down into the cloth
    if y.get("spread") and rng.random() < 0.5:
        y.update(bead=rng.uniform(0.2, 0.9))
    # cotton sewn with two or more strands: the furrow between them is not the end of a stitch
    if not y.get("spread") and rng.random() < 0.16:
        y.update(groove=(int(rng.choice([2, 2, 2, 3, 4])), rng.uniform(0.12, 0.6)), twist=y["twist"] * 0.5)
    return y


def parted(im, lab, grp):
    """For each colour group: how much darker or lighter the line between a stitch and its neighbour is than
    the stitch itself, in the finished picture. Where that is
    under about a tenth, both in the middle and near the tips, nobody could count the stitches (set by eye on
    a sheet of groups sorted by this figure)."""
    if ROUND > 4:
        return seen(im, lab, grp)
    g = im.astype(np.float32) @ np.float32([0.3, 0.59, 0.11])
    x, y, t, L, w = lab.T
    c, s = np.cos(t), np.sin(t)

    def at(p, v):
        r = 0
        q = np.linspace(-0.07, 0.07, 5)
        return np.mean(
            [
                g[
                    np.clip(np.int32(y + s * (p + e) * L + c * v * w), 0, S - 1),
                    np.clip(np.int32(x + c * (p + e) * L - s * v * w), 0, S - 1),
                ]
                for e in q
            ],
            0,
        )

    def dip(p):
        mid = at(p, 0)
        return np.maximum(
            *(
                np.abs(
                    mid
                    - np.where(
                        np.abs(at(p, z * 0.5) - mid) > np.abs(at(p, z * 0.62) - mid),
                        at(p, z * 0.5),
                        at(p, z * 0.62),
                    )
                )
                for z in (-1, 1)
            )
        ) / np.maximum(mid, 25)

    m, e = np.maximum(dip(0), np.maximum(dip(-0.2), dip(0.2))), np.maximum(dip(-0.42), dip(0.42))
    return {k: (float(np.median(m[grp == k])), float(np.median(e[grp == k]))) for k in np.unique(grp)}


def seen(im, lab, grp):
    """The same question, asked better (round 5). The light across every stitch is averaged along its length
    and then over its group, so grain and stray fibres cancel out and only a line that
    really runs between the stitches is left. Before this, pictures of very smooth thread were called
    uncountable as a whole, though most of them could be counted, and some smooth bands kept their marks.
    Returns for each group how much the line stands out in the middle and at the better of the two ends. Under
    .09 nobody could count them (set by eye on sheets of groups sorted by this figure)."""
    g = im.astype(np.float32) @ np.float32([0.3, 0.59, 0.11])
    x, y, t, L, w = lab.T
    c, s = np.cos(t), np.sin(t)
    V = np.linspace(-1.1, 1.1, 23)

    def across(P):
        return np.mean(
            [
                [
                    g[
                        np.clip(np.int32(y + s * p * L + c * v * w), 0, S - 1),
                        np.clip(np.int32(x + c * p * L - s * v * w), 0, S - 1),
                    ]
                    for v in V
                ]
                for p in P
            ],
            0,
        ).T

    def line(q):
        own = np.maximum(q[:, 9:14].mean(1, keepdims=True), 25)
        e = (q - own) / own
        a = np.abs(np.median(e, 0))
        two = a[3:8].max(), a[15:20].max()
        step = np.median(np.abs(np.stack([e[:, :3].mean(1), e[:, 20:].mean(1)])))
        # a dark or light line beside each stitch, or a clear change of shade from one to the next
        return float(max(*two, 0.8 * step))

    m, a, b = (
        across(np.linspace(-0.28, 0.28, 9)),
        across(np.linspace(-0.44, -0.36, 3)),
        across(np.linspace(0.36, 0.44, 3)),
    )
    return {k: (line(m[grp == k]), max(line(a[grp == k]), line(b[grp == k]))) for k in np.unique(grp)}


def draw(rng, img, ids, k, st, col, y):
    cx, cy, th, L, w = st
    r = int(L / 2 + w * y.get("spread", 1)) + 4
    x0, x1, y0, y1 = max(0, int(cx) - r), min(W, int(cx) + r), max(0, int(cy) - r), min(W, int(cy) + r)
    if x1 - x0 < 3 or y1 - y0 < 3:
        return 0
    c, s = np.cos(th), np.sin(th)
    X, Y = XX[y0:y1, x0:x1] - cx, YY[y0:y1, x0:x1] - cy
    u, v = X * c + Y * s, -X * s + Y * c
    t = np.minimum(np.abs(2 * u / L), 1.6)
    v = v + y["bend"] * rng.normal() * w * (t * t - 0.4)
    h = (
        w
        / 2
        * np.sqrt(np.clip(1 - t ** y["power"], 0, 1))
        * (1 + 0.06 * np.sin(u / w * 2.1 + rng.uniform(0, 6)))
    )
    # floss lies flat and wide, over the edge of its neighbour
    if y.get("spread"):
        h = h * y["spread"]
    if y.get("fuzz"):
        h = h * (
            1
            + y["fuzz"] * np.interp(u / L, np.linspace(-0.6, 0.6, 40), noise1d(rng, 40, max(4, 1.3 * L / w)))
        )
    a = np.clip(h - np.abs(v) + 0.5, 0, 1) * (t < 1)
    sub = img[y0:y1, x0:x1]
    us, vs = u - (y["sh"][0] * c + y["sh"][1] * s), v - (-y["sh"][0] * s + y["sh"][1] * c)
    sub *= (
        1
        - y["dark"] * rng.uniform(0.6, 1) * np.clip(h + 1.5 - np.abs(vs), 0, 1) * (np.abs(2 * us / L) < 1.06)
    )[..., None]
    if y["hole"]:
        sub *= (1 - y["hole"] * np.exp(-((np.abs(u) - L / 2) ** 2 + v * v) / (0.32 * w * w + 1)))[..., None]
    q = np.clip(2 * v / (w * y.get("spread", 1)), -1.2, 1.2)
    fb = np.interp(
        q + 0.12 * np.sin(u / L * 3 + rng.uniform(0, 6)),
        np.linspace(-1.35, 1.35, 48),
        noise1d(rng, 48, rng.uniform(4, 12)),
    )
    if y.get("strands"):
        fb = fb * 0.5 + np.interp(q, np.linspace(-1.35, 1.35, 64), noise1d(rng, 64, rng.uniform(12, 26))) * y[
            "strands"
        ] / max(0.02, y["fibre"])
    lum = (
        (1 - y["rim"] * q * q + y["side"] * q)
        * (1 + y["fibre"] * fb)
        * (
            1
            - 0.15 * t * t
            + y["sheen"]
            * np.exp(-(((u / L - rng.normal(0, 0.12)) / 0.2) ** 2))
            * abs(np.sin(th - y["phase"]))
        )
        * (1 + y["aniso"] * np.cos(2 * (th - y["phase"])))
        * (1 + rng.normal(0, y["jit"]))
    )
    if y.get("bead"):
        lum = lum * (
            1 + y["bead"] * rng.uniform(0.4, 1) * np.exp(-(((t - 0.84) / 0.1) ** 2)) * (1 - 0.6 * q * q)
        )
    if y.get("groove"):
        n, deep = y["groove"]
        lum = lum * (
            1
            - deep
            * rng.uniform(0.6, 1)
            * (np.abs(q) < 0.98)
            * np.exp(-(((np.abs((q * n / 2 + (0 if n % 2 == 0 else 0.5) + 0.5) % 1 - 0.5)) / 0.16) ** 2))
            * (1 - 0.5 * t**4)
        )
    if y["twist"]:
        lum = lum * (1 + y["twist"] * np.sin(6.283 * (u / (w * y["pitch"]) + q * 0.5 * y["skew"])))
    a3 = a[..., None]
    sub[:] = sub * (1 - a3) + np.clip(col * lum[..., None], 0, 1.25) * a3
    m = a > 0.5
    ids[y0:y1, x0:x1][m] = k
    return int(m.sum())


def clutter(rng, img, ids, cols, w):
    """Sequins, beads, loose thread, a needle, a finger, a hoop: things a real photo has that are not
    stitches."""
    f3 = lambda c: tuple(float(v) for v in c)
    if rng.random() < 0.3:
        for _ in range(int(rng.integers(1, 7))):
            c = rng.uniform(0, W, 2)
            R = w * rng.uniform(0.6, 2.2)
            m = ((XX - c[0]) ** 2 + ((YY - c[1]) * rng.uniform(1, 1.5)) ** 2) < R * R
            img[m] = (
                (np.array([0.92, 0.82, 0.4]) if rng.random() < 0.6 else pick(rng, THREAD))
                * rng.uniform(0.6, 1.15)
                * (1 + field(rng, 7, 0.14))[m][:, None]
            )
            ids[m] = -1
            if rng.random() < 0.7:
                a = rng.uniform(0, 3.14)
                d = np.array([np.cos(a), np.sin(a)]) * R
                cv2.line(
                    img,
                    tuple(np.int32(c - d)),
                    tuple(np.int32(c + d)),
                    f3(cols[0] * 0.85),
                    max(1, int(w * rng.uniform(0.25, 0.6))),
                    cv2.LINE_AA,
                )
    if rng.random() < 0.22:  # a loose thread
        for _ in range(int(rng.integers(1, 3))):
            p = rng.uniform(-20, W + 20, (4, 2))
            t = np.linspace(0, 1, 60)[:, None]
            b = (1 - t) ** 3 * p[0] + 3 * (1 - t) ** 2 * t * p[1] + 3 * (1 - t) * t * t * p[2] + t**3 * p[3]
            th = max(1, int(w * rng.uniform(0.3, 0.9)))
            c = cols[rng.integers(len(cols))]
            before = np.zeros((W, W), np.uint8)
            cv2.polylines(before, [np.int32(b)], False, 1, th, cv2.LINE_AA)
            cv2.polylines(img, [np.int32(b + 1.5)], False, f3(c * 0.35), th, cv2.LINE_AA)
            cv2.polylines(img, [np.int32(b)], False, f3(c * 0.9), th, cv2.LINE_AA)
            cv2.polylines(
                img, [np.int32(b - 0.5)], False, f3(np.clip(c * 1.2, 0, 1)), max(1, th // 3), cv2.LINE_AA
            )
            ids[before > 0] = -1
    if rng.random() < 0.1:  # the needle
        p, a, l = rng.uniform(0, W, 2), rng.uniform(0, 6.283), rng.uniform(60, 260)
        q = p + l * np.array([np.cos(a), np.sin(a)])
        th = max(2, int(w * rng.uniform(0.25, 0.6)))
        m = np.zeros((W, W), np.uint8)
        cv2.line(m, tuple(np.int32(p)), tuple(np.int32(q)), 1, th)
        ids[m > 0] = -1
        cv2.line(img, tuple(np.int32(p + 2)), tuple(np.int32(q + 2)), (0.15, 0.13, 0.12), th, cv2.LINE_AA)
        cv2.line(
            img,
            tuple(np.int32(p)),
            tuple(np.int32(q)),
            f3(np.ones(3) * rng.uniform(0.6, 0.9)),
            th,
            cv2.LINE_AA,
        )
        cv2.line(img, tuple(np.int32(p - 0.5)), tuple(np.int32(q - 0.5)), (1, 1, 0.97), 1, cv2.LINE_AA)
    # a finger or the hoop at the edge
    if rng.random() < 0.1:
        a = rng.uniform(0, 6.283)
        R = rng.uniform(35, 110)
        c = np.array([W / 2, W / 2]) + np.array([np.cos(a), np.sin(a)]) * (W / 2 + R * rng.uniform(0.1, 0.7))
        d = np.sqrt((XX - c[0]) ** 2 + ((YY - c[1]) * rng.uniform(0.6, 1.2)) ** 2)
        m = np.clip((R - d) / 4 + 0.5, 0, 1)[..., None]
        skin = rgb(rng.uniform(6, 16), rng.uniform(0.3, 0.65), rng.uniform(0.3, 0.92))
        img[:] = img * (1 - m) + skin * (1 - 0.35 * (d / R)[..., None] ** 2) * m
        ids[m[..., 0] > 0.5] = -1


def camera(rng, img, w):
    k = rng.random()
    most = float(np.clip(0.17 * w, 0.6, 1.9))
    if k < 0.75:
        img = cv2.GaussianBlur(img, (0, 0), rng.uniform(0.3, most))
    elif k < 0.87:
        n = int(rng.integers(2, max(3, int(w * 0.6))))
        K = np.zeros((n, n), np.float32)
        cv2.line(K, (0, int(rng.integers(n))), (n - 1, int(rng.integers(n))), 1)
        img = cv2.filter2D(img, -1, K / K.sum())
    if rng.random() < 0.15:
        m = np.clip(field(rng, 3, 1)[:S, :S] + 0.3, 0, 1)[..., None]
        img = img * (1 - m) + cv2.GaussianBlur(img, (0, 0), rng.uniform(1, 1.6) * most) * m
    # a phone's own sharpening
    if rng.random() < 0.3:
        img = img + rng.uniform(0.2, 1.1) * (img - cv2.GaussianBlur(img, (0, 0), rng.uniform(1, 2.5)))
    img = np.clip(img * rng.uniform(0.72, 1.22) * (1 + rng.normal(0, 0.06, 3)), 0, 1.15)
    img = np.clip(img, 0, 1) ** rng.uniform(0.75, 1.35)
    s = rng.uniform(0, 0.028)
    img = img + rng.normal(0, 1, img.shape) * s * np.sqrt(np.clip(img, 0.05, 1))
    return np.uint8(np.clip(img, 0, 1) * 255)


def patch(seed, w0=None, lay=None, worse=None, new=False):
    """One picture, its stitches (n x 5) and the half-size map of where thread covers the cloth.
    w0, lay and worse are only for photos.py: a set thread width, a set layout, and a way to spoil the picture
    so that nobody could count it. new: the patterns and threads added in round 4."""
    LAYOUTS, ODDS = (LAYOUTS4, ODDS4) if new else (globals()["LAYOUTS"], globals()["ODDS"])
    rng = np.random.default_rng(seed)
    kind = rng.random()
    img = photo(rng) if kind < 0.075 else cloth(rng)
    sewn = kind > 0.045 and rng.random() > 0.05
    other = new and ROUND > 4 and not lay and rng.random() < 0.045
    sewn = sewn and not other
    img = odd(rng) if other else img
    w = float(
        np.exp(
            rng.uniform(np.log(4.8), np.log(14))
            if rng.random() < 0.88
            else rng.uniform(np.log(14), np.log(24))
        )
    )
    st = []
    ids = np.full((W, W), -1, np.int32)
    cols = [pick(rng, THREAD) for _ in range(5)]
    w = w0 or w
    sewn = sewn or bool(lay)
    if lay:
        img = cloth(rng)
    if sewn:
        lay1 = lay or LAYOUTS[rng.choice(len(LAYOUTS), p=ODDS)]
        st = lay1(rng, w)
        if rng.random() < 0.3:
            st2 = LAYOUTS[rng.choice(len(LAYOUTS), p=ODDS)](rng, w * rng.uniform(0.75, 1.3))
            st = st + [(*q[:5], q[5] + 7 if q[5] != -1 else -1) for q in st2][:90]
        # often only part of the cloth is sewn
        r = 1.0 if rng.random() < 0.55 else rng.uniform(0.35, 0.95)
        if r < 1:
            a = rng.uniform(0, 6.283)
            lim = rng.uniform(-0.2, 0.45) * W
            st = [q for q in st if (q[0] - W / 2) * np.cos(a) + (q[1] - W / 2) * np.sin(a) < lim]
        discs = [q for q in st if q[5] == -1]
        st = [
            q
            for q in st
            if q[5] != -1 and -q[3] < q[0] < W + q[3] and -q[3] < q[1] < W + q[3] and q[3] > 1.4 * q[4]
        ][:420]
        k = rng.uniform(0, 1.6) ** 1.5
        st = [
            (
                q[0] + rng.normal(0, 0.07 * k * w),
                q[1] + rng.normal(0, 0.07 * k * w),
                q[2] + rng.normal(0, 0.045 * k),
                q[3] * np.clip(rng.normal(1, 0.07 * k), 0.6, 1.5),
                q[4] * np.clip(rng.normal(1, 0.06 * k), 0.7, 1.4),
                q[5],
            )
            for q in st
        ]
    if ROUND > 4 and sewn and st and lay1 is backs:
        if rng.random() < 0.35:
            weave(rng, img)
        if rng.random() < 0.4:
            traces(rng, img, w)
    if sewn and st and lay1 is backs and rng.random() < 0.75:
        shadows(rng, img, st, w)
    y = style4(rng) if new else style(rng)
    # where nobody could count, there are no marks, and the network learns to keep quiet
    if worse is None and st and not w0:
        k = rng.random()
        worse = "blur" if k < 0.045 else "satin" if k < (0.09 if new else 0.07) else None
        blind = worse is not None
    else:
        blind = False
    if worse == "satin":
        y.update(
            strands=0,
            rim=0,
            side=0,
            dark=0,
            hole=0,
            jit=0.01,
            twist=0,
            bend=0,
            fibre=rng.uniform(0.15, 0.3),
            power=8,
        )
    order = range(len(st)) if rng.random() < 0.5 else range(len(st) - 1, -1, -1)
    area = np.zeros(max(1, len(st)))
    shade = {}
    for k in order:
        g = st[k][5]
        if g not in shade:
            shade[g] = np.clip(
                cols[int(g) % len(cols)] if rng.random() < 0.93 else pick(rng, THREAD), 0, 1
            ) * rng.uniform(0.8, 1.12)
        area[k] = draw(rng, img, ids, k, st[k][:5], shade[g], y)
    if st and rng.random() < 0.65:
        m = np.float32(ids >= 0)
        img = (
            img
            * (
                1
                - (1 - m)
                * rng.uniform(0.1, 0.75)
                * np.clip(cv2.GaussianBlur(m, (0, 0), w * rng.uniform(0.2, 0.6)) * 1.6, 0, 1)
            )[..., None]
        )
    if st and rng.random() < 0.55:  # stray fibres
        ov = img.copy()
        for k in rng.integers(0, len(st), int(rng.integers(15, 130))):
            cx, cy, th, L, ww, g = st[k]
            a = th + rng.normal(0, 0.5)
            l = L * rng.uniform(0.2, 0.7)
            q = rng.normal(0, ww * 0.5, 2)
            c = np.clip(shade.get(g, cols[0]) * rng.uniform(0.7, 1.5), 0, 1)
            d = np.array([np.cos(a), np.sin(a)]) * l / 2
            m = np.array([cx, cy]) + q
            cv2.line(
                ov, tuple(np.int32(m - d)), tuple(np.int32(m + d)), tuple(float(z) for z in c), 1, cv2.LINE_AA
            )
        a = rng.uniform(0.1, 0.45)
        img = img * (1 - a) + ov * a
    # sequins and knots that belong to the pattern
    if sewn and discs:
        dc = pick(rng, THREAD) if rng.random() < 0.5 else np.array([0.92, 0.82, 0.4]) * rng.uniform(0.6, 1.1)
        for q in discs:
            R = max(2.0, q[3])
            d2 = (XX - q[0]) ** 2 + (YY - q[1]) ** 2
            m = d2 < R * R
            img[m] = (
                dc
                * rng.uniform(0.75, 1.2)
                * (1 + 0.25 * (1 - d2[m] / (R * R)) + field(rng, 7, 0.1)[m])[:, None]
            )
            ids[m] = -1
            if rng.random() < 0.5:
                cv2.circle(
                    img,
                    (int(q[0]), int(q[1])),
                    max(1, int(R * 0.22)),
                    tuple(float(v) for v in cols[0] * 0.5),
                    -1,
                    cv2.LINE_AA,
                )
    clutter(rng, img, ids, cols, w)
    img = (
        img
        * (1 + field(rng, 3, 0.11 if ROUND < 5 or not new or rng.random() < 0.7 else rng.uniform(0.15, 0.3)))[
            ..., None
        ]
    )
    # a slightly tilted phone, a little nearer when it would look past the edge of the drawing
    A = np.eye(2) + rng.normal(0, 0.07, (2, 2))
    A *= max(1, np.abs(np.linalg.inv(A)).sum(1).max() * S / (W - 2)) if INSIDE else 1
    b = np.array([W / 2, W / 2]) - np.linalg.inv(A) @ np.array([S / 2, S / 2])
    M = np.hstack([A, (-A @ b)[:, None]]).astype(np.float32)
    img = cv2.warpAffine(np.float32(img), M, (S, S), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    vis = np.bincount(ids[ids >= 0].ravel(), minlength=len(area))
    lab = []
    grp = []
    for k, (cx, cy, th, L, ww, g) in enumerate(st):
        c = A @ (np.array([cx, cy]) - b)
        if 1 <= c[0] < S - 1 and 1 <= c[1] < S - 1 and area[k] > 0 and vis[k] > 0.33 * L * ww * 0.85:
            d = A @ np.array([np.cos(th), np.sin(th)])
            n = np.linalg.norm(d)
            lab.append((c[0], c[1], np.arctan2(d[1], d[0]), L * n, ww * abs(np.linalg.det(A)) / n))
            grp.append(g)
    if worse == "blur":
        img = cv2.GaussianBlur(img, (0, 0), w * rng.uniform(0.38, 0.8))
    out = camera(rng, img, w)
    # a small part of a photo taken from further away, enlarged
    if not w0 and w > 5.5 and rng.random() < 0.28:
        q = 1 / rng.uniform(1.15, min(3.2, w / 3.6)) if w / 3.6 > 1.15 else 1
        f = cv2.resize(out, None, fx=q, fy=q, interpolation=cv2.INTER_AREA)
        f = cv2.imdecode(cv2.imencode(".jpg", f, [1, int(rng.integers(55, 96))])[1], 1)
        out = cv2.resize(f, (S, S), interpolation=cv2.INTER_CUBIC if rng.random() < 0.7 else cv2.INTER_LINEAR)
    out = cv2.imdecode(cv2.imencode(".jpg", out, [1, int(rng.integers(45, 97))])[1], 1)
    mask = cv2.resize(
        cv2.warpAffine(np.float32(ids >= 0), M, (S, S)), (S // 2, S // 2), interpolation=cv2.INTER_AREA
    )
    # since round 5 very smooth thread is judged like any other, and blurred dashes that stand apart still
    # count
    if blind and (ROUND < 5 or (worse == "blur" and lay1 not in (backs, running, loose))):
        lab = []
    if new and lab:
        far = parted(out, np.array(lab, np.float32), np.array(grp))
        lab = [q for q, g in zip(lab, grp) if max(far[g][0], 0.6 * far[g][1]) > 0.09]
    return out, np.array(lab, np.float32).reshape(-1, 5), np.uint8(mask * 255)


def marks(im, lab, f=0.4, col=(255, 255, 255)):
    im = im.copy()
    [
        cv2.line(
            im,
            (int(x - L * f * np.cos(t)), int(y - L * f * np.sin(t))),
            (int(x + L * f * np.cos(t)), int(y + L * f * np.sin(t))),
            col,
            1,
            cv2.LINE_AA,
        )
        for x, y, t, L, _ in lab
    ]
    return im


CAP, NEW = 420, ROUND > 3
# until 27 December, 16:40, the strip past the edge of the drawing was filled with its mirror image, whose
# stitches carry no marks: rounds 1 to 4 learned from that. EDGE=1 draws it so again
INSIDE = os.environ.get("EDGE") != "1"


def make(n, first, out, procs=9):
    """Writes out/X.npy (pictures), Y.npy (stitches, NaN where empty) and M.npy (thread)."""
    from multiprocessing import Pool

    os.makedirs(out, exist_ok=True)
    o = lambda f, d, s: np.lib.format.open_memmap(f"{out}/{f}.npy", "w+", d, s)
    X, Y, M = (
        o("X", np.uint8, (n, S, S, 3)),
        o("Y", np.float32, (n, CAP, 5)),
        o("M", np.uint8, (n, S // 2, S // 2)),
    )
    Y[:] = np.nan
    t = time.time()
    c = np.zeros(n)
    with Pool(procs) as p:
        for i, (a, l, m) in enumerate(p.imap(partial(patch, new=NEW), range(first, first + n), chunksize=32)):
            X[i], M[i], c[i] = a, m, len(l)
            Y[i, : len(l)] = l[:CAP]
    print(
        f"{n} pictures in {time.time() - t:.0f} s, stitches: middle {np.median(c):.0f}, most {c.max():.0f}, none in {(c == 0).mean():.1%}",
        flush=True,
    )


if __name__ == "__main__":
    if sys.argv[1] == "sheet":
        t = time.time()
        r = [
            patch(s, new=NEW)
            for s in range(
                int(sys.argv[3]) if len(sys.argv) > 3 else 0,
                (int(sys.argv[3]) if len(sys.argv) > 3 else 0) + 24,
            )
        ]
        print(f"{(time.time() - t) / 24 * 1000:.0f} ms each", [len(l) for _, l, _ in r])
        g = [np.vstack([a, marks(a, l)]) for a, l, _ in r]
        cv2.imwrite(sys.argv[2], np.vstack([np.hstack(g[i : i + 8]) for i in (0, 8, 16)])[..., ::-1], [1, 88])
    else:
        make(int(sys.argv[1]), int(sys.argv[3]) if len(sys.argv) > 3 else 1_000_000, sys.argv[2])
