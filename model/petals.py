"""Draws photos of one shape filled with threads that lie side by side (satin stitch, or the blocks of a
bagh), with a line around it like the one she draws with a finger, and the true number of threads.
They test engine/ridges.js, which counts such threads with a small network of its own (rows.py).

    python3 petals.py ../data/petals 160              plain pixels (.raw) and truth.json, to build the counter with
    python3 petals.py ../data/petals2 160 500000      a second set from other seeds, to quote figures from
    python3 petals.py out/trust 400 1000000           a third one, to work out when to believe the reader (trust.mjs, trust.py)

Put "taskpolicy -b nice" in front, so that a laptop without a fan stays cool. JOBS is how many draw at a time.
"""

import json, os, struct, sys
from multiprocessing import Pool
import cv2
import numpy as np
import synth

SIDE = 720
synth.S = SIDE
synth.W = W = SIDE + 2 * synth.P
synth.YY, synth.XX = np.mgrid[0:W, 0:W].astype(np.float32)
SHAPES, GOT = ("petal", "leaf", "bar", "diamond", "fan"), {}


def one_shape(rng, w):
    """Group 0 is the shape to count, in the middle. The others are its neighbours."""
    kind = GOT["shape"]
    out = []
    mid = W / 2 + rng.normal(0, 25, 2)
    sp = w * rng.uniform(0.58, 0.92)
    wob = lambda: rng.normal(0, 0.025)
    a = rng.uniform(0, 6.283)
    d, e = np.array([np.cos(a), np.sin(a)]), np.array([-np.sin(a), np.cos(a)])
    H = rng.uniform(0.17, 0.4) * SIDE
    A = float(np.clip(H * rng.uniform(0.22, 0.6), 2.2 * w, 0.3 * SIDE))
    phi = np.deg2rad(rng.uniform(48, 90)) * (1 if rng.random() < 0.5 else -1)

    # threads one after another along the axis d, each at the angle phi to it
    def fill(g, c, H, A, a, phi, side=0, prof=None):
        d, step = np.array([np.cos(a), np.sin(a)]), sp / max(0.5, abs(np.sin(phi)))
        n = max(4, int(2 * H / step))
        u = np.array([np.cos(a + phi), np.sin(a + phi)])
        for i in range(n):
            s = 2 * (i + 0.5) / n - 1
            half = A * prof(s) * rng.uniform(0.95, 1.05) / max(0.5, abs(np.sin(phi)))
            L = max(half * (1 if side else 2), 1.8 * w)
            q = c + d * s * H + u * side * half * 0.5
            th = a + phi + wob() + (0.16 * s * rng_bend)
            out.append((*(q + rng.normal(0, 0.03 * w, 2)), th, L, w * rng.uniform(0.88, 1.12), g))

    rng_bend = rng.normal(0, 1)
    petal = lambda s: max(0.12, (1 - ((s - 0.25) / (0.78 if s > 0.25 else 1.32)) ** 2)) ** 0.55
    if kind == "petal":
        fill(0, mid, H, A, a, phi, prof=petal)
    if kind == "bar":
        fill(0, mid, H, A * 0.7, a, phi, prof=lambda s: 1)
    if kind == "diamond":
        fill(0, mid, H * 0.8, H * 0.8, a, np.pi / 2, prof=lambda s: max(0.1, 1 - abs(s)))
    if kind == "leaf":
        tilt = np.deg2rad(rng.uniform(38, 62))
        for side, g in ((1, 0), (-1, 0)):
            fill(g, mid, H, A * 0.8, a, tilt * side, side=1, prof=petal)
    if kind == "fan":
        R = float(rng.uniform(0.18, 0.32) * SIDE)
        r0 = max(0.22 * R, 2.2 * w)
        wide = rng.uniform(1.6, 5.6)
        n = max(6, int(wide * (r0 + 0.45 * (R - r0)) / sp))
        for i in range(n):
            t = a + wide * (i / n - 0.5) + wob()
            l = (R - r0) * rng.uniform(0.95, 1.05)
            q = mid + np.array([np.cos(t), np.sin(t)]) * (r0 + l / 2)
            out.append((*q, t, l, w * rng.uniform(0.88, 1.12), 0))
    # the petals beside it, touching or nearly
    if kind in ("petal", "leaf") and rng.random() < 0.5:
        for k in (-1, 1):
            b = a + k * rng.uniform(0.55, 0.8)
            root = mid - d * H * 1.05
            c = root + np.array([np.cos(b), np.sin(b)]) * H * 1.12
            fill(5 if GOT["same"] else 1, c, H, A * 0.8, b, phi if kind == "petal" else np.pi / 2, prof=petal)
    return [q for q in out if q[3] > 1.4 * q[4]]


def hold(im, lab, grp):
    GOT.update(lab=np.array(lab), grp=np.array(grp), clear=synth.seen(im, lab, grp))
    return {g: (1, 1) for g in np.unique(grp)}


def ring(rng, lab, w):
    """The outline of the shape, a little too big and not steady."""
    m = np.zeros((SIDE, SIDE), np.uint8)
    for x, y, t, L, v in lab:
        c, s = np.cos(t) * L * 0.48, np.sin(t) * L * 0.48
        cv2.line(m, (int(x - c), int(y - s)), (int(x + c), int(y + s)), 1, max(2, int(v * 1.3)))
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((int(3 * w) | 1,) * 2, np.uint8))
    r = int(rng.uniform(0.2, 1.1) * w) + 1
    m = cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1,) * 2))
    c = max(cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=cv2.contourArea)[
        :, 0
    ].astype(float)
    p = c[np.linspace(0, len(c), 34, endpoint=False).astype(int)] + rng.normal(0, 0.22 * w, (34, 2))
    return np.clip(p, 0, SIDE - 1).round(1).tolist()


def one(k):
    rng = np.random.default_rng(700_000_000 + FIRST + k)
    GOT.clear()
    GOT.update(shape=SHAPES[k % 5], same=rng.random() < 0.6)
    w = float(np.exp(rng.uniform(np.log(5.5), np.log(26))))
    im, _, _ = synth.patch(600_000_000 + FIRST + k, w, one_shape, None, True)
    # the shape fell outside the part of the cloth that is sewn
    if (GOT.get("grp") == 0).sum() < 6 if "grp" in GOT else True:
        return None
    mine = GOT["lab"][GOT["grp"] == 0]
    cv2.imwrite(f"{OUT}/{k:03d}.jpg", im[..., ::-1], [1, 92])
    rgba = np.dstack([im, np.full(im.shape[:2], 255, np.uint8)])
    open(f"{OUT}/{k:03d}.raw", "wb").write(struct.pack("<II", SIDE, SIDE) + rgba.tobytes())
    return dict(
        k=k,
        shape=SHAPES[k % 5],
        true=len(mine),
        w=round(float(np.median(mine[:, 4])), 1),
        clear=round(max(GOT["clear"][0][0], 0.6 * GOT["clear"][0][1]), 3),
        ring=ring(rng, mine, w),
        lab=mine[:, :4].round(1).tolist(),
    )


synth.parted = hold
# rows.py uses the shapes too, with its own folders
if __name__ in ("__main__", "__mp_main__"):
    OUT = sys.argv[1]
    FIRST = int(sys.argv[3]) if len(sys.argv) > 3 else 0

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    with Pool(int(os.environ.get("JOBS", 4))) as p:
        r = [q for q in p.map(one, range(int(sys.argv[2])), chunksize=4) if q]
    json.dump(r, open(f"{OUT}/truth.json", "w"))
    print(
        len(r),
        "photos, threads:",
        int(np.median([q["true"] for q in r])),
        "in the middle one, countable by eye:",
        sum(q["clear"] > 0.09 for q in r),
    )
