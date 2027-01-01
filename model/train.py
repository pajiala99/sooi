"""Trains the counter on drawn embroidery only.

    python3 train.py --data out/train --val out/val --epochs 12 --out out/net.pt
    python3 train.py --data out/train4,out/train4b --val out/val4 --start counter.pt --epochs 4 --lr 8e-4 --out out/net4.pt      carry on from saved weights
"""

import argparse, json, threading, time, queue
import numpy as np
import torch
import torch.nn.functional as F
from net import Net
import decode

# half-size of the window each stitch is painted in
R = 6


def targets(y, G):
    """Pictures the network should answer with. Each stitch is a soft oval along its own direction, so close
    neighbours stay apart. In a wheel the middles of the
    rays lie only half a thread from each other, so there the ovals are thinner."""
    B, dev = len(y), y.device
    ok = ~torch.isnan(y[..., 0])
    b, k = ok.nonzero(as_tuple=True)
    p = y[b, k]
    cx, cy, t, L, w = p[:, 0] / 2, p[:, 1] / 2, p[:, 2], p[:, 3] / 2, p[:, 4] / 2
    slot = torch.cumsum(ok, 1)[b, k] - 1
    C = torch.full((B, int(ok.sum(1).max()) if len(p) else 1, 2), 1e6, device=dev)
    C[b, slot] = torch.stack([cx, cy], 1)
    far = torch.cdist(C, C) + 1e6 * torch.eye(C.shape[1], device=dev)
    near = far.min(2).values[b, slot]
    sa, sb = (0.12 * L).clamp(1.0, 3.0), torch.minimum((0.26 * w).clamp(max=1.5), 0.4 * near).clamp(min=0.55)
    d = torch.arange(-R, R + 1, device=dev)
    dy, dx = torch.meshgrid(d, d, indexing="ij")
    ix, iy = cx.floor()[:, None] + dx.reshape(1, -1), cy.floor()[:, None] + dy.reshape(1, -1)
    ex, ey = ix + 0.5 - cx[:, None], iy + 0.5 - cy[:, None]
    c, s = t.cos()[:, None], t.sin()[:, None]
    g = torch.exp(-0.5 * (((ex * c + ey * s) / sa[:, None]) ** 2 + ((-ex * s + ey * c) / sb[:, None]) ** 2))
    n = g / g.sum(1, keepdim=True)
    inside = (ix >= 0) & (ix < G) & (iy >= 0) & (iy < G)
    f = (b[:, None] * G * G + iy.long() * G + ix.long()).clamp(0, B * G * G - 1)
    g0 = torch.where(inside, g, 0.0)
    hm = torch.zeros(B * G * G, device=dev).scatter_reduce_(0, f.reshape(-1), g0.reshape(-1), "amax")
    dn = torch.zeros(B * G * G, device=dev).scatter_add_(
        0, f.reshape(-1), torch.where(inside, n, 0.0).reshape(-1)
    )
    own = inside & (g0 > 0.5) & (g0 >= hm[f] - 1e-6)
    vals = torch.stack([(2 * t).cos(), (2 * t).sin(), torch.log(p[:, 3] / 32), torch.log(p[:, 4] / 10)], 1)
    q, m = own.nonzero(as_tuple=True)
    rg = torch.zeros(B * G * G, 4, device=dev)
    rg[f[q, m]] = vals[q]
    mk = torch.zeros(B * G * G, device=dev)
    mk[f[q, m]] = 1
    return (
        hm.view(B, G, G),
        rg.view(B, G, G, 4).permute(0, 3, 1, 2),
        mk.view(B, 1, G, G),
        dn.view(B, 1, G, G),
        max(1, len(p)),
    )


def augment(x, y, m, C):
    """Turn, mirror and recolour, on the graphics chip."""
    x = x.float() / 255
    m = m.float() / 255
    y = y.clone()
    r = torch.rand(8).tolist()
    if r[0] < 0.5:
        x, m = x.flip(3), m.flip(2)
        y[..., 0] = C - y[..., 0]
        y[..., 2] = np.pi - y[..., 2]
    if r[1] < 0.5:
        x, m = x.flip(2), m.flip(1)
        y[..., 1] = C - y[..., 1]
        y[..., 2] = -y[..., 2]
    if r[2] < 0.5:
        x, m = x.transpose(2, 3), m.transpose(1, 2)
        y = torch.stack([y[..., 1], y[..., 0], np.pi / 2 - y[..., 2], y[..., 3], y[..., 4]], -1)
    B, dev = len(x), x.device
    if r[3] < 0.5:
        x = x[:, torch.randperm(3, device=dev)]
    if r[4] < 0.5:
        M = torch.eye(3, device=dev) + torch.randn(B, 3, 3, device=dev) * 0.12
        M = M / M.sum(2, keepdim=True).clamp(min=0.5)
        x = torch.einsum("bij,bjhw->bihw", M, x)
    x = x * (torch.rand(B, 3, 1, 1, device=dev) * 0.4 + 0.8)
    return x.clamp(1e-3, 1) ** (torch.rand(B, 1, 1, 1, device=dev) * 0.7 + 0.65), y, m


def loss(o, hm, rg, mk, dn, n, m):
    p = torch.sigmoid(o[:, 0])
    bce = F.binary_cross_entropy_with_logits(o[:, 0], hm, reduction="none")
    heat = (bce * ((hm - p).abs() ** 2) * (1 + 3 * hm)).sum() / n
    reg = (F.smooth_l1_loss(o[:, 1:5], rg, reduction="none", beta=0.2) * mk).sum() / mk.sum().clamp(min=1)
    thread = F.binary_cross_entropy_with_logits(o[:, 5], m)
    d = F.softplus(o[:, 6:7])
    a, b = F.avg_pool2d(d - dn, 4) * 16, F.avg_pool2d(d - dn, 16) * 256
    dens = (a.abs().sum() * 0.35 + b.abs().sum()) / n
    return heat + 1.2 * reg + 0.5 * thread + 0.6 * dens, (heat, reg, thread, dens)


class Sets:
    """Several folders of pictures, read as if they were one: --data out/train4,out/train4b"""

    def __init__(s, parts):
        s.parts = parts
        s.at = np.cumsum([0] + [len(p) for p in parts])

    def __len__(s):
        return int(s.at[-1])

    def __getitem__(s, j):
        if isinstance(j, slice):
            j = np.arange(*j.indices(len(s)))
        k = np.searchsorted(s.at, j, side="right") - 1
        return np.concatenate([p[j[k == i] - s.at[i]] for i, p in enumerate(s.parts) if (k == i).any()])


def loader(D, idx, C, bs, dev, depth=6):
    q = queue.Queue(depth)
    X, Y, M = D

    def work():
        for i in range(0, len(idx) - bs + 1, bs):
            j = np.sort(idx[i : i + bs])
            ox, oy = (np.random.randint(0, (256 - C) // 2 + 1, 2) * 2).tolist()
            y = Y[j].copy()
            y[..., 0] -= ox
            y[..., 1] -= oy
            bad = ~((y[..., 0] >= 1) & (y[..., 0] < C - 1) & (y[..., 1] >= 1) & (y[..., 1] < C - 1))
            y[bad] = np.nan
            q.put(
                (
                    torch.from_numpy(X[j][:, oy : oy + C, ox : ox + C].transpose(0, 3, 1, 2).copy()),
                    torch.from_numpy(y),
                    torch.from_numpy(M[j][:, oy // 2 : (oy + C) // 2, ox // 2 : (ox + C) // 2].copy()),
                )
            )
        q.put(None)

    threading.Thread(target=work, daemon=True).start()
    while (b := q.get()) is not None:
        yield tuple(v.to(dev) for v in b)


def answer(net, X, dev, bs=40):
    net.eval()
    out = []
    with torch.no_grad():
        for i in range(0, len(X), bs):
            o = net(torch.from_numpy(X[i : i + bs].transpose(0, 3, 1, 2).copy()).to(dev).float() / 255)
            out.append(
                torch.cat(
                    [torch.sigmoid(o[:, :1]), o[:, 1:5], torch.sigmoid(o[:, 5:6]), F.softplus(o[:, 6:7])], 1
                )
                .float()
                .cpu()
                .numpy()
            )
    return np.concatenate(out)


def check(net, D, dev, thrs=(0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5), n=800):
    """Counts on pictures kept aside. Returns one row per threshold: total counted / true, average miss per
    picture, found, right."""
    X, Y, _ = D
    O = answer(net, X[:n], dev)
    rows = []
    T = [y[~np.isnan(y[:, 0])] for y in Y[:n]]
    full = [decode.marks(o, min(thrs)) for o in O]
    for th in thrs:
        P = [[m for m in f if m[5] > th] for f in full]
        c, t = np.array([len(p) for p in P], float), np.array([len(q) for q in T], float)
        ok = t >= 8
        hit = sum(decode.match(p, q) for p, q in zip(P, T))
        rows.append(
            (
                th,
                c.sum() / t.sum(),
                float(np.mean(np.abs(c - t)[ok] / t[ok])),
                hit / t.sum(),
                hit / max(1, c.sum()),
                float(c[t == 0].mean()),
            )
        )
    d = O[:, 6].sum((1, 2))
    return rows, float(np.mean(np.abs(d - t)[ok] / t[ok]))


if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("--data", default="out/train")
    a.add_argument("--val", default="out/val")
    a.add_argument("--epochs", type=float, default=12)
    a.add_argument("--out", default="out/net.pt")
    a.add_argument("--start")
    a.add_argument("--lr", type=float, default=3e-3)
    a.add_argument("--bs", type=int, default=32)
    a.add_argument("--crop", type=int, default=192)
    a.add_argument("--bench", type=int, default=0)
    a = a.parse_args()
    torch.manual_seed(0)
    np.random.seed(0)
    dev = "mps" if torch.backends.mps.is_available() else "cpu"
    load = lambda d: tuple(
        Sets([np.load(f"{q}/{k}.npy", mmap_mode="r") for q in d.split(",")]) for k in "XYM"
    )
    D, V = load(a.data), load(a.val)
    N = len(D[0])
    per = N // a.bs
    steps = a.bench or int(a.epochs * per)
    net = Net().to(dev)
    a.start and net.load_state_dict(torch.load(a.start, map_location=dev, weights_only=True))
    avg = {k: v.clone() for k, v in net.state_dict().items()}
    opt = torch.optim.AdamW(net.parameters(), a.lr, weight_decay=1e-3)
    sch = torch.optim.lr_scheduler.OneCycleLR(opt, a.lr, steps + 1, pct_start=0.12)
    t0 = time.time()
    step = 0
    seen = np.zeros(5)
    log = []
    while step < steps:
        net.train()
        for x, y, m in loader(D, np.random.permutation(N), a.crop, a.bs, dev):
            x, y, m = augment(x, y, m, a.crop)
            l, parts = loss(net(x), *targets(y, a.crop // 2), m)
            opt.zero_grad(set_to_none=True)
            l.backward()
            torch.nn.utils.clip_grad_norm_(net.parameters(), 5.0)
            opt.step()
            sch.step()
            step += 1
            with torch.no_grad():
                k = min(0.998, (1 + step) / (12 + step))
                for q, v in net.state_dict().items():
                    avg[q].mul_(k).add_(v, alpha=1 - k) if v.dtype.is_floating_point else avg[q].copy_(v)
            if step % 50 == 0:
                seen += np.array([l.item(), *(v.item() for v in parts)])
                log.append(step)
            if step >= steps:
                break
        if a.bench:
            print(
                f"{a.bench} steps in {time.time() - t0:.1f} s = {a.bench / (time.time() - t0):.2f} a second"
            )
            break
        test = Net().to(dev)
        test.load_state_dict(avg)
        rows, dens = check(test, V, dev, n=400 if step < steps else 800)
        best = min(rows, key=lambda r: r[2])
        torch.save({k: v.cpu() for k, v in avg.items()}, a.out)
        print(
            f"pass {step / per:.0f}  {time.time() - t0:.0f} s  loss {' '.join(f'{v:.3f}' for v in seen / max(1, len(log)))}  best cut {best[0]}: total {best[1]:.3f} of true, average miss {best[2]:.1%}, found {best[3]:.1%}, right {best[4]:.1%}, false marks on bare cloth {best[5]:.1f}; second count misses by {dens:.1%}",
            flush=True,
        )
        seen[:] = 0
        log.clear()
    if not a.bench:
        json.dump(dict(rows=rows, second=dens), open(a.out.replace(".pt", "_val.json"), "w"))
        print("\n".join(" ".join(f"{v:.3f}" for v in r) for r in rows))
