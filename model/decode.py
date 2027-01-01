"""Turns the network's answer into a list of stitches. app/count.js does the same thing on the phone; tests/
checks that the two agree.

A mark is (x, y, angle, length, width, sure) in pixels of the picture that went into the network.
"""

import numpy as np

THR, SAME_ANGLE, SAME_ACROSS, SAME_ALONG, ON_THREAD = 0.4, np.radians(28), 0.5, 0.5, 0.45
# two rays of a wheel: their middles nearly touch, but their far ends are a thread apart
FAN_MIDDLE, FAN_TIP = 0.2, 0.75


def peaks(p, thr):
    q = np.pad(p, 1, constant_values=-1)
    m = p > thr
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            # one winner when two neighbours are equal
            if dx or dy:
                n = q[1 + dy : q.shape[0] - 1 + dy, 1 + dx : q.shape[1] - 1 + dx]
                m &= (p > n) if (dy, dx) > (0, 0) else (p >= n)
    return np.nonzero(m)


def marks(o, thr=THR):
    p, H, W = o[0], *o.shape[1:]
    i, j = peaks(p, thr)
    order = np.argsort(-p[i, j], kind="stable")
    keep = []
    near = {}
    for k in order:
        y, x = int(i[k]), int(j[k])
        c, s, l, w = o[1:5, y, x]
        t = float(np.arctan2(s, c) / 2)
        L, w = float(np.clip(np.exp(l) * 32, 3, 600)), float(np.clip(np.exp(w) * 10, 1.5, 120))

        # finer than one cell
        def shift(a, b, m):
            d = a - 2 * m + b
            return 0.0 if d >= -1e-6 else float(np.clip(0.5 * (a - b) / d, -0.5, 0.5))

        cx = (x + 0.5 + (shift(p[y, x - 1], p[y, x + 1], p[y, x]) if 0 < x < W - 1 else 0)) * 2
        cy = (y + 0.5 + (shift(p[y - 1, x], p[y + 1, x], p[y, x]) if 0 < y < H - 1 else 0)) * 2
        u = np.linspace(-0.35, 0.35, 9) * L
        a = np.clip(np.floor((cx + u * np.cos(t)) / 2), 0, W - 1).astype(int)
        b = np.clip(np.floor((cy + u * np.sin(t)) / 2), 0, H - 1).astype(int)
        if o[5, b, a].mean() < ON_THREAD:
            continue
        gx, gy = int(cx // 32), int(cy // 32)
        r = int(L // 64) + 2
        dup = False
        for yy in range(gy - r, gy + r + 1):
            for xx in range(gx - r, gx + r + 1):
                for qx, qy, qt, qL, qw, _ in near.get((yy, xx), ()):
                    dx, dy = cx - qx, cy - qy
                    d = abs((t - qt + np.pi / 2) % np.pi - np.pi / 2)
                    across = abs(-dx * np.sin(qt) + dy * np.cos(qt))
                    along = abs(dx * np.cos(qt) + dy * np.sin(qt))
                    thin = min(w, qw)
                    fan = (
                        across > FAN_MIDDLE * thin and across + 0.5 * min(L, qL) * np.sin(d) > FAN_TIP * thin
                    )
                    if (
                        d < SAME_ANGLE
                        and across < SAME_ACROSS * thin
                        and along < SAME_ALONG * max(L, qL)
                        and not fan
                    ) or dx * dx + dy * dy < 9:
                        dup = True
                        break
                if dup:
                    break
            if dup:
                break
        if not dup:
            m = (cx, cy, t, L, w, float(p[y, x]))
            keep.append(m)
            near.setdefault((gy, gx), []).append(m)
    return keep


def match(pred, true, across=0.6, along=0.4):
    """How many true stitches have their own mark: one mark can only be used once."""
    if not len(pred) or not len(true):
        return 0
    from scipy.optimize import linear_sum_assignment

    P, T = np.asarray(pred)[:, None, :5], np.asarray(true)[None, :, :5]
    dx, dy = P[..., 0] - T[..., 0], P[..., 1] - T[..., 1]
    c, s = np.cos(T[..., 2]), np.sin(T[..., 2])
    A, B = np.abs(-dx * s + dy * c) / T[..., 4], np.abs(dx * c + dy * s) / T[..., 3]
    C = np.where((A < across) & (B < along), A + B, 1e3)
    r, k = linear_sum_assignment(C)
    return int((C[r, k] < 1e3).sum())
