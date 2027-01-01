"""Counts stitches in real photos and compares with counts made by eye.

    python3 evaluate.py out/net.pt            the five places on one shawl, against marks made by eye before the counter was run
    python3 evaluate.py out/net.pt photo.jpg  any photo: prints the count and saves a marked copy in ../results
"""

import json, os, sys
import cv2
import numpy as np
import torch
from net import Net, Ready
import decode

# the thread width the network reads best, and the longest side it is given
HERE = os.path.dirname(os.path.abspath(__file__))
REAL = os.path.join(HERE, "../data/real")
WANT, LONG = 10.5, 1536


def load(path):
    sd = torch.load(path, map_location="cpu", weights_only=True)
    n = Net(tuple(sd[k].shape[0] for k in ("s.0.weight", "e2.0.0.weight", "e3.0.0.weight", "e4.0.0.weight")))
    n.load_state_dict(sd)
    return Ready(n).eval()


def run(net, bgr, s):
    """The network's answer for the photo at scale s. The picture is padded so that both sides divide by
    16."""
    h, w = max(16, round(bgr.shape[0] * s)), max(16, round(bgr.shape[1] * s))
    im = cv2.resize(bgr, (w, h), interpolation=cv2.INTER_AREA if s < 1 else cv2.INTER_LINEAR)
    p = cv2.copyMakeBorder(im, 0, -h % 16, 0, -w % 16, cv2.BORDER_REPLICATE)[..., ::-1].copy()
    with torch.no_grad():
        o = net(torch.from_numpy(p).permute(2, 0, 1)[None].float() / 255)[0].numpy()
    return o[:, : (h + 1) // 2, : (w + 1) // 2]


def scale(net, bgr, first=1024):
    """Looks once, measures the thread, and picks the size at which the thread is about WANT pixels wide."""
    m = max(bgr.shape[:2])
    s = min(1, first / m)
    seen = []
    for _ in range(3):
        k = decode.marks(run(net, bgr, s), 0.3)
        seen.append((round(s, 3), len(k), round(float(np.median([q[4] for q in k])), 1) if k else None))
        if len(k) < 5:
            break
        n = float(np.clip(s * WANT / np.median([q[4] for q in k]), 96 / m, min(2, LONG / m)))
        if 0.8 < n / s < 1.25:
            break
        s = n
    return s, seen


def count(net, bgr, thr=decode.THR):
    s, seen = scale(net, bgr)
    o = run(net, bgr, s)
    return [(x / s, y / s, t, L / s, w / s, p) for x, y, t, L, w, p in decode.marks(o, thr)], o, s, seen


def draw(bgr, ms, k=1, col=(255, 255, 255)):
    o = cv2.resize(bgr, None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC) if k != 1 else bgr.copy()
    for a, b in ((4, (20, 20, 20)), (2, col)):
        for x, y, t, L, w, p in ms:
            c, s = np.cos(t) * L * 0.36, np.sin(t) * L * 0.36
            cv2.line(
                o,
                (int((x - c) * k), int((y - s) * k)),
                (int((x + c) * k), int((y + s) * k)),
                b,
                a,
                cv2.LINE_AA,
            )
    return o


def places(net, thr=decode.THR, save=None):
    from scipy.optimize import linear_sum_assignment

    E = json.load(open(f"{REAL}/eye.json"))
    src = {"W2": "W2win.png", "F1": "F1.jpg", "F2": "F2.jpg", "F3": "F3.jpg", "F4": "F4.jpg"}
    tot = np.zeros(3, int)
    rows = {}
    for k, f in src.items():
        p = E[k]
        b = cv2.imread(f"{REAL}/{f}")
        ms, o, s, seen = count(net, b, thr)
        q = p["sequin"]
        inside = (
            lambda x, y: any(x0 <= x <= x1 and y0 <= y <= y1 for x0, y0, x1, y1 in p["boxes"])
            and (x - q[0]) ** 2 + (y - q[1]) ** 2 > q[2] ** 2
        )
        ms = [m for m in ms if inside(m[0], m[1])]
        eye = p["marks"]
        C = np.full((len(eye), max(1, len(ms))), 1e3)
        for i, (ex, ey) in enumerate(eye):
            for j, (x, y, t, L, w, _) in enumerate(ms):
                dx, dy = ex - x, ey - y
                a, l = abs(-dx * np.sin(t) + dy * np.cos(t)), abs(dx * np.cos(t) + dy * np.sin(t))
                if a <= 16 and l <= 0.6 * L:
                    C[i, j] = a + 0.2 * l
        r, c = linear_sum_assignment(C)
        same = int((C[r, c] < 1e3).sum())
        H, W = o.shape[1:]
        yy, xx = np.mgrid[0:H, 0:W]
        m = np.zeros((H, W), bool)
        for x0, y0, x1, y1 in p["boxes"]:
            m |= (xx * 2 / s >= x0) & (xx * 2 / s <= x1) & (yy * 2 / s >= y0) & (yy * 2 / s <= y1)
        rows[k] = dict(
            eye=len(eye),
            model=len(ms),
            same=same,
            second=round(float(o[6][m].sum()), 1),
            scale=round(s, 3),
            sure=round(float(np.mean([v[5] for v in ms])), 2) if ms else 0,
        )
        tot += (len(eye), len(ms), same)
        if save:
            im = draw(b, ms, 2)
            [cv2.circle(im, (int(x * 2), int(y * 2)), 5, (0, 255, 255), -1) for x, y in eye]
            xs, ys = [v for a in p["boxes"] for v in (a[0], a[2])], [
                v for a in p["boxes"] for v in (a[1], a[3])
            ]
            cv2.imwrite(
                f"{save}/{k}.jpg",
                im[max(0, min(ys) * 2 - 20) : max(ys) * 2 + 20, max(0, min(xs) * 2 - 20) : max(xs) * 2 + 20],
                [1, 88],
            )
    miss = float(np.mean([abs(v["model"] - v["eye"]) / v["eye"] for v in rows.values()]))
    return rows, tot.tolist(), miss


if __name__ == "__main__":
    net = load(sys.argv[1])
    out = os.path.join(HERE, "../results")
    os.makedirs(out, exist_ok=True)
    if len(sys.argv) > 2:
        for f in sys.argv[2:]:
            b = cv2.imread(f)
            ms, o, s, seen = count(net, b)
            n = os.path.splitext(os.path.basename(f))[0]
            cv2.imwrite(f"{out}/{n}_marked.jpg", draw(b, ms), [1, 90])
            print(
                n,
                "marks",
                len(ms),
                "second count",
                round(float(o[6].sum()), 1),
                "scale",
                round(s, 3),
                seen,
                "sure",
                round(float(np.mean([m[5] for m in ms])), 2) if ms else None,
            )
    else:
        for th in (0.3, 0.35, 0.4, 0.45, 0.5):
            rows, tot, miss = places(net, th, out if th == decode.THR else None)
            print(
                th,
                "total",
                tot,
                f"average miss {miss:.1%}",
                {k: (v["eye"], v["model"], v["same"], v["second"]) for k, v in rows.items()},
                {k: (v["scale"], v["sure"]) for k, v in rows.items()} if th == decode.THR else "",
            )
