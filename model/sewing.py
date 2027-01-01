"""Draws a sewing video whose right answer is known, to test the speed step. It is a drawing, and the app says
so wherever it is used.

    python3 sewing.py ../samples/sewing.mp4                       5 stitches in the minute (the sample in the app)
    python3 sewing.py ../data/video/v3.mp4 --seed 3 --vary        other thread, cloth, pace and movement, for testing
"""

import argparse, json
import cv2
import numpy as np
import synth
from synth import rgb

ap = argparse.ArgumentParser()
ap.add_argument("out")
ap.add_argument("--seed", type=int, default=1)
ap.add_argument("--n", type=int, default=5)
ap.add_argument("--done", type=int, default=31)
ap.add_argument("--shake", type=float, default=1)
ap.add_argument("--fps", type=int, default=12)
ap.add_argument("--sec", type=int, default=60)
ap.add_argument("--vary", action="store_true")
a = ap.parse_args()
cv2.setNumThreads(1)
rng = np.random.default_rng(a.seed)
B = 1240
synth.W = B
synth.YY, synth.XX = np.mgrid[0:B, 0:B].astype(np.float32)
VW, VH = 960, 720
hue, sat, val, hue2 = 24, 0.85, 0.98, 0
w = 24.0
if a.vary:
    a.n = int(rng.integers(3, 11))
    a.done = int(rng.integers(16, 37))
    a.shake = float(rng.uniform(0.6, 2))
    a.sec = int(rng.integers(45, 76))
    a.fps = 3
    hue, sat, val = [
        (24, 0.85, 0.98),
        (160, 0.7, 0.9),
        (60, 0.75, 0.7),
        (12, 0.9, 0.98),
        (0, 0.05, 0.97),
        (110, 0.7, 0.8),
    ][a.seed % 6]
    hue2 = [0, 25, 115, 60, 150, 8][a.seed % 6]
    w = float(rng.uniform(17, 26))

# one flower of four arms, sewn arm by arm, about 48 stitches
st = []
C = np.array([B / 2, B / 2 - 10])
step = w * 1.38
for q in range(4):
    ax = np.pi / 2 * q - np.pi / 2
    d = np.array([np.cos(ax), np.sin(ax)])
    p = np.array([-d[1], d[0]])
    for side in (-1, 1):
        for i in range(6):
            r = 62 + i * step + rng.normal(0, 2.5)
            th = ax + side * np.deg2rad(47 + rng.normal(0, 3))
            L = 104 * rng.normal(1, 0.06)
            m = C + d * r + p * side * 45 + rng.normal(0, 2, 2)
            st.append((m[0], m[1], th, L, w * rng.normal(1, 0.06)))
want = min(48, a.done + a.n)
a.n = want - a.done
st = st[:want]
base = np.ones((B, B, 3), np.float32) * rgb(hue2, 0.82 if hue2 else 0.82, 0.78 if hue2 < 30 else 0.5)
base *= (
    1 + cv2.resize(rng.normal(size=(9, 9)).astype(np.float32), (B, B), interpolation=cv2.INTER_CUBIC) * 0.035
)[..., None]
tx = np.sin(synth.XX * 6.283 / 5.2) * np.sin(synth.YY * 6.283 / 5.2)
base *= (1 + 0.05 * tx + rng.normal(0, 0.02, (B, B)))[..., None]
base = np.float32(base)
# a faint printed guide
for r in (40, 262):
    cv2.circle(
        base,
        tuple(np.int32(C)),
        r,
        tuple(float(v) for v in rgb(hue2, 0.8, 0.5 if hue2 < 30 else 0.3)),
        2,
        cv2.LINE_AA,
    )
y = dict(
    twist=0.05,
    pitch=1.4,
    skew=0.8,
    fibre=0.16,
    rim=0.32,
    side=0.1,
    sheen=0.3,
    power=4.0,
    bend=0.05,
    hole=0.35,
    dark=0.34,
    aniso=0.1,
    phase=0.6,
    sh=(1.2, 1.6),
    jit=0.05,
)
col = rgb(hue, sat, val)
ids = np.full((B, B), -1, np.int32)
img = base.copy()
snaps = []
for k in range(want):
    if k >= a.done:
        snaps.append(np.array(img, np.float32))
    synth.draw(rng, img, ids, k, st[k], col, y)
snaps.append(np.array(img, np.float32))
skin = np.float32(rgb(11, 0.5, 0.72 if not a.vary else [0.72, 0.5, 0.85][a.seed % 3]))


# a rounded finger from p to q, with shade and a nail at q
def finger(im, p, q, r):
    pad = int(r + 34)
    x0, y0 = np.maximum(0, np.int32(np.minimum(p, q)) - pad)
    x1, y1 = np.minimum(B, np.int32(np.maximum(p, q)) + pad)
    if x1 - x0 < 4 or y1 - y0 < 4:
        return
    o = np.array([x0, y0])
    v = im[y0:y1, x0:x1]
    m = np.zeros(v.shape[:2], np.uint8)
    cv2.line(m, tuple(int(z) for z in p - o), tuple(int(z) for z in q - o), 255, int(2 * r), cv2.LINE_AA)
    sh = cv2.warpAffine(m, np.float32([[1, 0, 9], [0, 1, 12]]), (m.shape[1], m.shape[0]))
    v *= 1 - 0.45 * (cv2.blur(cv2.blur(sh, (19, 19)), (19, 19)) / 255.0).astype(np.float32)[..., None]
    d = cv2.distanceTransform(m, cv2.DIST_L2, 3) / r
    al = (m / 255.0).astype(np.float32)[..., None]
    shade = np.clip(0.55 + 0.5 * np.sqrt(np.clip(d, 0, 1)), 0, 1.04)[..., None]
    v[:] = v * (1 - al) + (skin * shade) * al
    u = (q - p) / np.linalg.norm(q - p)
    n = np.int32(q + u * r * 0.25)
    cv2.ellipse(
        im,
        tuple(int(v) for v in n),
        (int(r * 0.55), int(r * 0.42)),
        float(np.degrees(np.arctan2(u[1], u[0]))),
        0,
        360,
        tuple(float(v) for v in np.clip(skin * 1.16, 0, 1)),
        -1,
        cv2.LINE_AA,
    )


fps, N = a.fps, a.fps * a.sec
vw = cv2.VideoWriter(a.out, cv2.VideoWriter_fourcc(*"avc1"), fps, (VW, VH))
ease = lambda v: float(np.clip(v, 0, 1) ** 2 * (3 - 2 * np.clip(v, 0, 1)))
grain = [np.float32(rng.normal(0, 0.006, (VH, VW, 3))) for _ in range(6)]
long = np.ones(a.n) if not a.vary else rng.uniform(0.7, 1.4, a.n)
starts = np.concatenate([[0], np.cumsum(long / long.sum() * a.sec)])
sway = [synth.noise1d(rng, N, 9) for _ in range(4)]
jump = a.sec * rng.uniform(0.4, 0.6)
jd = rng.normal(0, 24, 2) * a.shake
ja = rng.normal(0, 0.035) * a.shake
ends = []
seen = []
for f in range(N):
    t = f / fps
    k = int(min(a.n - 1, np.searchsorted(starts, t, "right") - 1))
    v = (t - starts[k]) / (starts[k + 1] - starts[k])
    s = st[a.done + k]
    d = np.array([np.cos(s[2]), np.sin(s[2])]) * s[3] / 2
    P0, P1 = np.array(s[:2]) - d, np.array(s[:2]) + d
    im = (snaps[k + 1] if v > 0.86 else snaps[k]).copy()
    # the thread is being drawn across
    if 0.3 < v <= 0.86:
        g = ease((v - 0.3) / 0.5)
        pad = int(w * 2 + s[3])
        x0, y0 = np.maximum(0, np.int32(s[:2]) - pad)
        x1, y1 = np.minimum(B, np.int32(s[:2]) + pad)
        o = np.array([x0, y0])
        m = np.zeros((y1 - y0, x1 - x0), np.uint8)
        cv2.line(
            m,
            tuple(int(z) for z in P0 - d * 0.1 - o),
            tuple(int(z) for z in P0 + (P1 - P0) * g - o),
            255,
            int(w * 1.5),
            cv2.LINE_AA,
        )
        al = (m / 255.0).astype(np.float32)[..., None]
        im[y0:y1, x0:x1] = im[y0:y1, x0:x1] * (1 - al) + snaps[k + 1][y0:y1, x0:x1] * al
    away = P1 + np.array([250, 330])
    tip = (
        away * (1 - ease(v / 0.2)) + P0 * ease(v / 0.2)
        if v < 0.22
        else (
            P0 * (1 - ease((v - 0.22) / 0.3)) + P1 * ease((v - 0.22) / 0.3)
            if v < 0.86
            else P1 * (1 - ease((v - 0.86) / 0.14)) + away * ease((v - 0.86) / 0.14)
        )
    )
    nd = np.array([0.74, 0.67])
    eye = tip + nd * 128
    cv2.line(im, tuple(np.int32(tip + 4)), tuple(np.int32(eye + 4)), (0.2, 0.06, 0.07), 6, cv2.LINE_AA)
    cv2.line(im, tuple(np.int32(tip)), tuple(np.int32(eye)), (0.78, 0.8, 0.83), 6, cv2.LINE_AA)
    cv2.line(im, tuple(np.int32(tip - 1)), tuple(np.int32(eye - 1)), (1, 1, 1), 2, cv2.LINE_AA)
    cd = np.array(st[a.done + k - 1][:2]) if v < 0.3 else P0
    b0, b1, b2 = cd, eye + np.array([-90, 60 + 50 * np.sin(v * 5)]), eye
    u = np.linspace(0, 1, 40)[:, None]
    bz = (1 - u) ** 2 * b0 + 2 * u * (1 - u) * b1 + u * u * b2
    for off, c, th in ((3, col * 0.35, 9), (0, col * 0.92, 8), (-1, np.clip(col * 1.15, 0, 1), 3)):
        cv2.polylines(
            im, [np.int32(bz + off)], False, tuple(float(z) for z in c), max(2, int(th * w / 24)), cv2.LINE_AA
        )
    finger(im, eye + np.array([330, 230]), eye + np.array([16, 26]), 44)
    finger(im, eye + np.array([260, 420]), eye + np.array([-14, 62]), 47)
    finger(im, np.array([60.0, B - 60]), np.array([318.0, B - 372]), 56)
    j = ease((t - jump) / 0.8)
    ang = 0.012 * a.shake * sway[2][f] + ja * j
    sc = 1 + 0.01 * a.shake * sway[3][f]
    R = np.array([[np.cos(ang), -np.sin(ang)], [np.sin(ang), np.cos(ang)]]) * sc * 0.93
    o = np.array([VW / 2, VH / 2]) - R @ C + np.array([sway[0][f], sway[1][f]]) * 5 * a.shake + jd * j
    fr = cv2.warpAffine(
        im,
        np.hstack([R, o[:, None]]).astype(np.float32),
        (VW, VH),
        flags=cv2.INTER_LINEAR,
        borderMode=cv2.BORDER_REFLECT,
    )
    fr = cv2.GaussianBlur(fr, (0, 0), 0.9) * (1 + 0.02 * np.sin(t * 0.7)) + grain[f % 6]
    vw.write(np.uint8(np.clip(fr, 0, 1) * 255)[..., ::-1])
    # most of the new stitch lies on the cloth now: this is the moment a picture can show
    if v > 0.58 and len(seen) == k:
        seen.append(round(t, 2))
    if v > 0.86 and len(ends) == k:
        ends.append(round(t, 2))
vw.release()
out = {
    "stitches at the start": a.done,
    "new": a.n,
    "seen at": seen,
    "finished at": ends,
    "seconds": a.sec,
    "a minute": round(60 * (a.n - 1) / (seen[-1] - seen[0]), 2),
}
print(a.out, json.dumps(out))
if a.vary:
    json.dump(out, open(a.out.rsplit(".", 1)[0] + ".json", "w"))
