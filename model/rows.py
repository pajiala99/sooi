"""The strip reader: a very small network that says where each thread is in a straightened strip of
side-by-side threads (engine/ridges.js cuts the strips, on the phone and here).

    python3 rows.py draw out/rows 12000 0            draws filled shapes (petals.py), lets the app's own code cut the strips, and notes where the true threads cross them
    python3 rows.py train out/rows out/rows.pt 30    learns from them (every tenth shape is kept aside to choose the best weights). START=out/old.pt goes on from old weights
    python3 rows.py export out/rows.pt ../engine/model/rows.onnx

Both are gentle, so a laptop without a fan stays cool: put "taskpolicy -b nice" in front to use the slower,
cooler cores only. JOBS is how many draw at a time,
REST how long the training rests after each second of work.
"""

import json, os, struct, subprocess, sys, time
import numpy as np

CELLS, BEYOND, GAP = 24, 12, 7.0  # as in engine/ridges.js
# sizes at which each drawn shape is cut
LOOKS = 4


# ---- drawing ----
def spacing(lab):
    """The middle distance between neighbouring threads."""
    n = np.stack([-np.sin(lab[:, 2]), np.cos(lab[:, 2])], 1)
    u = np.stack([np.cos(lab[:, 2]), np.sin(lab[:, 2])], 1)
    d = lab[None, :, :2] - lab[:, None, :2]
    across = np.abs((d * n[:, None]).sum(2))
    along = np.abs((d * u[:, None]).sum(2))
    g = [
        np.sort(a[ok])[:2].mean()
        for a, ok in zip(across, (across > 0.8) & (along < 0.5 * lab[:, 3:4]))
        if ok.any()
    ]
    return float(np.median(g)) if g else 0


def crossings(mid, lab):
    """Where along a walk each true thread is crossed, in steps. NaN: not at all."""
    out = np.full(len(lab), np.nan)
    for j, (x, y, t, L) in enumerate(lab[:, :4]):
        c, s = np.cos(t), np.sin(t)
        d = -(mid[:, 0] - x) * s + (mid[:, 1] - y) * c
        a = np.abs((mid[:, 0] - x) * c + (mid[:, 1] - y) * s)
        i = np.nonzero(((d[:-1] <= 0) != (d[1:] <= 0)) & (a[:-1] < 0.53 * L))[0]
        if len(i):
            i = i[np.argmin(a[i])]
            out[j] = i + d[i] / (d[i] - d[i + 1] + 1e-9)
    return out


def start():
    global node, petals, synth
    import petals as p, synth as s

    petals, synth = p, s
    node = subprocess.Popen(
        ["node", os.path.join(os.path.dirname(os.path.abspath(__file__)), "strips.mjs")],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
    )


def one(k):
    rng = np.random.default_rng(910_000_000 + k)
    G = petals.GOT
    G.clear()
    G.update(shape=rng.choice(petals.SHAPES, p=(0.27, 0.12, 0.25, 0.16, 0.2)), same=rng.random() < 0.6)
    w = float(np.exp(rng.uniform(np.log(5.2), np.log(26))))
    im, _, _ = synth.patch(
        820_000_000 + k, w, petals.one_shape, "satin" if rng.random() < 0.22 else None, True
    )
    if "grp" not in G or (G["grp"] == 0).sum() < 6:
        return []
    lab, mine = G["lab"], G["lab"][G["grp"] == 0]
    clear = max(G["clear"][0][0], 0.6 * G["clear"][0][1])
    g = spacing(mine)
    if not g:
        return []
    # only the part around the shape goes to the cutter; the looks are spread over .55 to 1.9 times the right
    # size
    line = np.array(petals.ring(rng, mine, w))
    a = line.min(0)
    b = line.max(0)
    room = 0.16 * (b - a).max() + 12
    x0, y0 = np.maximum(a - room, 0).astype(int)
    x1, y1 = np.minimum(b + room, petals.SIDE).astype(int)
    im = im[y0:y1, x0:x1]
    lab = lab - np.array([x0, y0] + [0] * (lab.shape[1] - 2))
    times = np.exp(
        rng.permutation(LOOKS) / LOOKS * np.log(3.5)
        + rng.uniform(0, np.log(3.5) / LOOKS, LOOKS)
        + np.log(0.55)
    )
    head = json.dumps(
        dict(
            w=int(x1 - x0),
            h=int(y1 - y0),
            ring=(line - [x0, y0]).round(1).tolist(),
            gaps=[g * float(q) for q in times],
        )
    ).encode()
    node.stdin.write(
        struct.pack("<I", len(head)) + head + np.dstack([im, np.full(im.shape[:2], 255, np.uint8)]).tobytes()
    )
    node.stdin.flush()
    out = []
    for q in json.loads(node.stdout.read(struct.unpack("<I", node.stdout.read(4))[0])):
        x = np.frombuffer(node.stdout.read(3 * CELLS * q["N"]), np.uint8).reshape(3, CELLS, q["N"])
        s = crossings(np.array(q["mid"]), lab)
        s = np.sort(s[~np.isnan(s)]) + BEYOND
        out.append((x, np.array(q["long"], np.float32), np.float32(s), float(clear), k))
    return out


def draw(out, n, first):
    from multiprocessing import Pool

    t = time.time()
    X, L, S, info = [], [], [], []
    with Pool(int(os.environ.get("JOBS", 5)), start) as p:
        for i, r in enumerate(p.imap_unordered(one, range(first, first + n), chunksize=8)):
            for x, l, s, c, k in r:
                X.append(x)
                L.append(l)
                S.append(s)
                info.append((x.shape[2], len(s), c, k))
            if i % 1000 == 999:
                print(i + 1, "shapes,", len(X), "strips,", int(time.time() - t), "s", flush=True)
    os.makedirs(out, exist_ok=True)
    np.save(out + "/x.npy", np.concatenate([x.reshape(3 * CELLS, -1) for x in X], 1))
    np.save(out + "/long.npy", np.concatenate(L))
    np.save(out + "/at.npy", np.concatenate(S))
    np.save(out + "/info.npy", np.array(info, np.float64))
    print(len(X), "strips,", int(sum(len(s) for s in S)), "threads")


# ---- the network ----
def build():
    import torch, torch.nn as nn, torch.nn.functional as F

    class Rows(nn.Module):
        """In: (strips, 5, 24, steps): red, green, blue, inside the walk or not, length of the threads. Out:
        (strips, 3, steps): a thread is here, log(spacing / 7), threads per step."""

        def __init__(s, c=80):
            super().__init__()
            two = lambda i, o, k, st: nn.Sequential(
                nn.Conv2d(i, o, k, st, (k[0] // 2, k[1] // 2), bias=False),
                nn.BatchNorm2d(o),
                nn.SiLU(inplace=True),
            )
            s.a = nn.Sequential(
                two(5, 24, (3, 5), 1),
                two(24, 32, (3, 5), (2, 1)),
                two(32, 48, (3, 5), (2, 1)),
                two(48, 56, (3, 3), (2, 1)),
            )
            s.b = nn.Sequential(nn.Conv1d(112, c, 1, bias=False), nn.BatchNorm1d(c), nn.SiLU(inplace=True))
            s.c = nn.ModuleList(
                [
                    nn.Sequential(
                        nn.Conv1d(c, c, 5, padding=2 * d, dilation=d, bias=False),
                        nn.BatchNorm1d(c),
                        nn.SiLU(inplace=True),
                        nn.Conv1d(c, c, 1, bias=False),
                        nn.BatchNorm1d(c),
                    )
                    for d in (1, 2, 4, 8, 16, 1)
                ]
            )
            s.out = nn.Conv1d(c, 3, 1)
            with torch.no_grad():
                s.out.bias.copy_(torch.tensor([-2.0, 0, -2.0]))

        def forward(s, x):
            y = s.a(x)
            y = s.b(torch.cat([y.mean(2), y.amax(2)], 1))
            for c in s.c:
                y = F.silu(y + c(y))
            return s.out(y)

    class Ready(nn.Module):
        """What the phone runs: takes the strip as plain bytes, evens out its light and colour, and does the
        last steps."""

        def __init__(s, net):
            super().__init__()
            s.net = net

        def forward(s, x, rest):
            return finish(
                s.net(
                    torch.cat(
                        [
                            even(x, rest[:, :1]),
                            rest[:, None]
                            .reshape(rest.shape[0], 2, 1, rest.shape[2])
                            .expand(-1, -1, CELLS, -1),
                        ],
                        1,
                    )
                )
            )

    def even(x, inn):
        """x: (n, 3, 24, steps) bytes, inn: (n, 1, steps). Takes away the mean colour of the strip and divides
        by how much its light changes."""
        w = inn[:, :, None]
        n = w.sum((2, 3), keepdim=True) * CELLS + 1e-6
        m = (x * w).sum((2, 3), keepdim=True) / n
        g = (x - m).mean(1, keepdim=True)
        return (x - m) / (torch.sqrt((g * g * w).sum((2, 3), keepdim=True) / n) + 3)

    def finish(o):
        return torch.cat(
            [torch.sigmoid(o[:, :1]), torch.exp(o[:, 1:2].clamp(-3, 3)) * GAP, F.softplus(o[:, 2:3])], 1
        )

    return Rows, Ready, even, finish


def not_thread(rng, width):
    """Strips with no thread in them, for which it must stay silent: printed stripes, plain weave, and nothing
    much at all. Drawn straight as strips."""
    t, c = np.arange(width, dtype=np.float32)[None], np.arange(CELLS, dtype=np.float32)[:, None]
    tone = lambda: rng.uniform(20, 235, 3).astype(np.float32)
    a = tone()
    kind = rng.random()
    # printed stripes: flat colours with an edge between them, no round thread, no furrow
    if kind < 0.45:
        p, duty, soft = rng.uniform(4, 15), rng.uniform(0.25, 0.75), rng.uniform(0.25, 0.9)
        u = (t + rng.uniform(-3, 3) * c / CELLS + rng.uniform(0, p)) % p
        v = (
            1
            / (1 + np.exp(np.clip(-(u - soft) / (0.35 * soft), -30, 30)))
            * 1
            / (1 + np.exp(np.clip((u - duty * p) / (0.35 * soft), -30, 30)))
        )
        b = a + rng.normal(0, 60, 3).astype(np.float32) if rng.random() < 0.5 else tone()
        x = a[:, None, None] + v[None] * (b - a)[:, None, None]
    # plain weave, seen from near or far
    elif kind < 0.8:
        p, q = rng.uniform(2.5, 9), rng.uniform(2, 9)
        i, j = np.floor((t + rng.uniform(0, p)) / p), np.floor((c + rng.uniform(0, q)) / q)
        u, v = (t / p) % 1, (c / q) % 1
        over = (i + j) % 2
        v = np.where(
            over > 0,
            np.sin(np.pi * u) * (0.75 + 0.25 * np.sin(np.pi * v)),
            np.sin(np.pi * v) * (0.75 + 0.25 * np.sin(np.pi * u)),
        )
        x = a[:, None, None] * (1 - rng.uniform(0.08, 0.45) * (1 - v[None]))
    else:
        x = np.broadcast_to(a[:, None, None], (3, CELLS, width)).copy()
    fine = rng.uniform(0, 10)
    wave = sum(
        rng.normal(0, 9)
        * np.sin(t * rng.uniform(0.01, 0.12) + c * rng.uniform(-0.2, 0.2) + rng.uniform(0, 6))
        for _ in range(3)
    )
    return np.float32(
        np.clip(x + wave[None] + rng.standard_normal((1, CELLS, width), dtype=np.float32) * fine, 0, 255)
    )


def beside(S, own):
    """The distance between threads around each crossing: the middle one of the four gaps next to it. S:
    crossings of all strips in one row, own: which strip each belongs to."""
    n = len(S)
    d = np.diff(S, append=S[-1])
    ok = np.append(own[1:] == own[:-1], False)
    out = np.full((n, 4), np.inf, np.float32)
    for q, m in enumerate((-2, -1, 0, 1)):
        j = np.arange(n) + m
        good = (j >= 0) & (j < n)
        j = np.clip(j, 0, n - 1)
        good &= ok[j] & (own[j] == own)
        out[good, q] = d[j[good]]
    k = np.isfinite(out).sum(1)
    out.sort(1)
    i = np.arange(n)
    mid = np.where(
        k % 2 == 1,
        out[i, np.minimum(k // 2, 3)],
        0.5 * (out[i, np.clip(k // 2 - 1, 0, 3)] + out[i, np.minimum(k // 2, 3)]),
    )
    return np.where(k > 0, np.where(np.isfinite(mid), mid, 7), 7).astype(np.float32)


def load(folder):
    X, L, S, D, I = [], [], [], [], []
    for f in folder.split(","):
        x, l, a, info = (np.load(f"{f}/{n}.npy") for n in ("x", "long", "at", "info"))
        m = info[:, 1].astype(int)
        near = beside(a, np.repeat(np.arange(len(m)), m))
        i = j = 0
        for (n, _, c, k), m in zip(info, m):
            n = int(n)
            X.append(x[:, i : i + n].reshape(3, CELLS, n))
            L.append(l[i : i + n])
            S.append(a[j : j + m])
            D.append(near[j : j + m])
            I.append((c, k))
            i += n
            j += m
    return X, L, S, D, np.array(I)


def train(folder, out, epochs, width=192, bs=64):
    import torch, torch.nn.functional as F
    from concurrent.futures import ThreadPoolExecutor

    Rows, _, even, _ = build()
    dev = "mps" if torch.backends.mps.is_available() else "cpu"
    REST = float(os.environ.get("REST", 1))
    X, L, S, D, I = load(folder)
    kept = I[:, 1] % 10 == 9
    net = Rows()
    if os.environ.get("START"):
        net.load_state_dict(torch.load(os.environ["START"]))
    net.to(dev)
    tr, va = np.nonzero(~kept)[0], np.nonzero(kept)[0]
    print(
        len(X),
        "strips,",
        len(va),
        "kept aside,",
        sum(p.numel() for p in net.parameters()),
        "numbers",
        flush=True,
    )
    steps = epochs * (len(tr) // bs)
    opt = torch.optim.AdamW(net.parameters(), 2e-3, weight_decay=0.03)
    sch = torch.optim.lr_scheduler.OneCycleLR(opt, 3e-3, total_steps=steps + 1, pct_start=0.15)
    best = 9
    t0 = time.time()
    soft = {k: v.detach().clone() for k, v in net.state_dict().items()}
    T = np.arange(width, dtype=np.float32)[None]
    plain = np.arange(256, dtype=np.float32)

    def cut(i, rng):
        """A window of one strip, changed a little: colours, inside, length, and the soft peaks, spacing and
        density to learn. i < 0: a strip without thread."""
        r = np.zeros((2, width), np.float32)
        y = np.zeros((4, width), np.float32)
        if i < 0:
            r[0] = 1
            r[1] = np.log(np.exp(rng.uniform(np.log(12), np.log(220))) / GAP) / 2
            return not_thread(rng, width), r, y, 0.0
        x, l, s, near, c = X[i], L[i], S[i], D[i], I[i, 0]
        n = x.shape[2]
        f = float(np.exp(rng.uniform(-0.22, 0.22))) if rng.random() < 0.5 else 1.0
        N = int(n / f)
        a = int(rng.integers(0, N - width + 1)) if N > width else 0
        m = min(width, N)
        table = (
            np.float32(255 * np.clip(plain / 255, 1e-3, 1) ** rng.uniform(0.6, 1.6))
            if rng.random() < 0.5
            else plain
        )
        if f != 1:
            q = (a + np.arange(m)) * f
            j = np.minimum(q.astype(int), n - 1)
            k = np.minimum(j + 1, n - 1)
            u = np.float32(q - j)
            x = table[x[:, :, j]] * (1 - u) + table[x[:, :, k]] * u
            l = l[j]
        else:
            x = table[x[:, :, a : a + m]]
            l = l[a : a + m]
        v, near, e = s / f - a, near / f, BEYOND / f
        inn = np.float32((np.arange(a, a + m) >= e - 0.5) & (np.arange(a, a + m) <= N - e - 0.5))
        if rng.random() < 0.5:
            x, l, inn, v = x[:, :, ::-1], l[::-1], inn[::-1], m - 1 - v
        if rng.random() < 0.5:
            x = x[:, ::-1]
        if rng.random() < 0.4:
            x = x[rng.permutation(3)]
        if rng.random() < 0.3:
            o = rng.random()
            x = x.mean(0, keepdims=True) * (1 - o) + x * o
        if rng.random() < 0.25:
            x = x * np.float32(
                1 + rng.uniform(-0.25, 0.25) * np.sin(T[:, :m] * rng.uniform(0.005, 0.05) + rng.uniform(0, 6))
            )
        if rng.random() < 0.3:
            x = x + rng.standard_normal(x.shape, dtype=np.float32) * rng.uniform(1, 9)
        X_ = np.zeros((3, CELLS, width), np.float32)
        X_[:, :, :m] = x
        r[0, :m] = inn
        r[1, :m] = np.log(np.maximum(l, 1) / GAP) / 2
        ok = (v > -4) & (v < width + 4)
        v, near = v[ok, None], near[ok, None]
        if len(v):
            z = np.exp(-0.5 * ((T - v) / np.clip(0.15 * near, 0.55, 1.8)) ** 2)
            y[0] = z.max(0)
            y[2] = y[0] > 0.3
            y[1] = np.log(np.clip(near[z.argmax(0), 0], 1.5, 60) / GAP)
            u = z / np.maximum(z.sum(1, keepdims=True), 1e-6)
            y[3] = (u * ((v > -0.5) & (v < width - 0.5))).sum(0)
        if c <= 0.09:
            y[0] = 0
            y[2] = 0
        return X_, r, y, 1.0 if c > 0.09 else 0.0 if c < 0.06 else -1.0

    def batch(b, seed):
        rng = np.random.default_rng(seed)
        q = [cut(i, rng) for i in b]
        return [torch.from_numpy(np.stack([np.float32(v[j]) for v in q])) for j in range(4)]

    def loss(o, y, good):
        p = torch.sigmoid(o[:, 0])
        use = (good >= 0).float()[:, None]
        know = (good > 0).float()
        n = (y[:, 2] * y[:, 0]).sum().clamp(min=1) / 2.2
        h = (
            F.binary_cross_entropy_with_logits(o[:, 0], y[:, 0], reduction="none")
            * (y[:, 0] - p).abs() ** 2
            * (1 + 3 * y[:, 0])
            * use
        ).sum() / n
        g = (F.smooth_l1_loss(o[:, 1], y[:, 1], reduction="none", beta=0.1) * y[:, 2]).sum() / y[
            :, 2
        ].sum().clamp(min=1)
        d = F.softplus(o[:, 2]) - y[:, 3]
        e = (F.avg_pool1d(d[:, None], 16)[:, 0].abs() * 16 * know[:, None]).sum() * 0.4 + (
            d.sum(1).abs() * know
        ).sum()
        return h + g + 0.5 * e / n

    def exam():
        """How far off the count is on the strips kept aside, at the sizes they were cut."""
        miss, second, bias = [], [], []
        v = va[(I[va, 0] > 0.09) & (np.array([len(S[i]) for i in va]) >= 5)][:1500]
        v = sorted(v, key=lambda i: X[i].shape[2])
        with torch.no_grad():
            for a in range(0, len(v), 32):
                q = v[a : a + 32]
                N = -(-max(X[i].shape[2] for i in q) // 64) * 64
                x, r = np.zeros((len(q), 3, CELLS, N), np.float32), np.zeros((len(q), 2, N), np.float32)
                for j, i in enumerate(q):
                    n = X[i].shape[2]
                    x[j, :, :, :n] = X[i]
                    r[j, 0, BEYOND : n - BEYOND] = 1
                    r[j, 1, :n] = np.log(np.maximum(L[i], 1) / GAP) / 2
                xx, rr = torch.from_numpy(x).to(dev), torch.from_numpy(r).to(dev)
                o = (
                    net(torch.cat([even(xx, rr[:, :1]), rr[:, :, None].expand(-1, -1, CELLS, -1)], 1))
                    .float()
                    .cpu()
                )
                p, g, d = (
                    torch.sigmoid(o[:, 0]).numpy(),
                    (torch.exp(o[:, 1].clamp(-3, 3)) * GAP).numpy(),
                    F.softplus(o[:, 2]).numpy(),
                )
                for j, i in enumerate(q):
                    n = X[i].shape[2]
                    c, true = len(peaks(p[j, :n], g[j, :n])), len(S[i])
                    miss.append(abs(c / true - 1))
                    second.append(abs(d[j, :n].sum() / true - 1))
                    bias.append(c / true)
        return float(np.mean(miss)), float(np.median(miss)), float(np.mean(second)), float(np.median(bias))

    rng = np.random.default_rng(int(time.time()))
    work = 0.0
    for ep in range(epochs):
        net.train()
        order = rng.permutation(tr)
        B = [np.append(order[i : i + bs - 4], [-1] * 4) for i in range(0, len(order) - bs + 1, bs)]
        with ThreadPoolExecutor(2) as pool:
            jobs = []
            it = iter(B)
            for b in it:
                jobs.append(pool.submit(batch, b, int(rng.integers(1 << 60))))
                if len(jobs) < 4:
                    continue
                a = time.time()
                step(net, [v.to(dev) for v in jobs.pop(0).result()], opt, sch, loss, even, soft)
                a = time.time() - a
                work += a
                time.sleep(REST * a)
            for j in jobs:
                step(net, [v.to(dev) for v in j.result()], opt, sch, loss, even, soft)
        if ep % 3 == 2 or ep == epochs - 1:
            keep = {k: v.detach().clone() for k, v in net.state_dict().items()}
            net.load_state_dict(soft)
            net.eval()
            s, m, d, q = exam()
            print(
                f"round {ep + 1}: strips kept aside, miss {100 * s:.1f}% (middle {100 * m:.1f}%), second count {100 * d:.1f}%, ratio {q:.2f}, {time.time() - t0:.0f} s, of which work {work:.0f} s",
                flush=True,
            )
            if s < best:
                best = s
                torch.save({k: v.cpu() for k, v in soft.items()}, out)
            net.load_state_dict(keep)
        else:
            print(f"round {ep + 1}, {time.time() - t0:.0f} s", flush=True)
    print("best", round(100 * best, 1), "%")


def step(net, b, opt, sch, loss, even, soft):
    import torch

    x, r, y, good = b
    o = net(torch.cat([even(x, r[:, :1]), r[:, :, None].expand(-1, -1, CELLS, -1)], 1))
    l = loss(o, y, good)
    opt.zero_grad(set_to_none=True)
    l.backward()
    torch.nn.utils.clip_grad_norm_(net.parameters(), 5.0)
    opt.step()
    sch.step()
    with torch.no_grad():
        # the average of the last few hundred steps is steadier than the last one
        live = net.state_dict()
        a, c = [soft[k] for k, v in live.items() if v.is_floating_point()], [
            v for v in live.values() if v.is_floating_point()
        ]
        torch._foreach_lerp_(a, c, 0.004)
        for k, v in live.items():
            if not v.is_floating_point():
                soft[k].copy_(v)
    # waits for the graphics part, so that the rest that follows is a real one
    float(l.detach())


def peaks(h, gap, thr=0.4, apart=0.42):
    """Tops of the first line, the highest first, never closer together than .42 of the spacing. The twin of
    peaks() in engine/ridges.js."""
    at = [
        i
        for i in range(len(h))
        if h[i] > thr and h[i] >= (h[i - 1] if i else -1) and h[i] > (h[i + 1] if i + 1 < len(h) else -1)
    ]
    keep = []
    for i in sorted(at, key=lambda i: -h[i]):
        if all(abs(i - j) >= apart * min(gap[i], gap[j]) for j in keep):
            keep.append(i)
    return sorted(keep)


def export(weights, out):
    import torch, onnx

    Rows, Ready, _, _ = build()
    net = Rows()
    net.load_state_dict(torch.load(weights))
    m = Ready(net).eval()
    x, r = torch.randint(0, 255, (1, 3, CELLS, 200)).float(), torch.rand(1, 2, 200)
    r[:, 0] = (r[:, 0] > 0.1).float()
    torch.onnx.export(
        m,
        (x, r),
        out,
        input_names=["strip", "rest"],
        output_names=["answer"],
        dynamic_axes={"strip": {3: "n"}, "rest": {2: "n"}, "answer": {2: "n"}},
        opset_version=17,
        dynamo=False,
    )
    from export import half

    # weights in 16 bits, like the main one
    full = os.path.getsize(out)
    half(out)
    import onnxruntime as ort

    a, b = (
        ort.InferenceSession(out).run(None, {"strip": x.numpy(), "rest": r.numpy()})[0][0],
        m(x, r).detach().numpy()[0],
    )
    print(
        f"{out}: {os.path.getsize(out) // 1024} KB (was {full // 1024} KB), largest difference in the three lines: thread {np.abs(a[0] - b[0]).max():.4f}, spacing {np.abs(a[1] / b[1] - 1).max():.4f}, density {np.abs(a[2] - b[2]).max():.4f}"
    )


if __name__ == "__main__":
    a = sys.argv
    if a[1] == "draw":
        draw(a[2], int(a[3]), int(a[4]) if len(a) > 4 else 0)
    if a[1] == "train":
        train(a[2], a[3], int(a[4]))
    if a[1] == "export":
        export(a[2], a[3])
