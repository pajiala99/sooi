"""Works out when to believe the thread reader (rows.py, engine/ridges.js). trust.mjs lets the app's own code
read drawn shapes the network never learned from, in nine sizes, and notes what
gives a wrong count away: three ways of counting that differ, uneven gaps, doubtful threads, neighbouring
sizes that count something else. This fits a small formula to it, the chance
that a look is right to within 12 in 100. The numbers it prints go into TRUST in engine/ridges.js, and the
tables show which limit (ROWS.trust) gives how many wrong counts. The last table plays settle() in
engine/ridges.js: the first counter and the thread reader together, as the app uses them.

    python3 trust.py out/trust        needs numpy; a few seconds
"""

import json, os, sys
import numpy as np

# VOTE as ROWS.vote in engine/ridges.js
R = json.load(open(f"{sys.argv[1]}/looks{os.environ.get('TAG', '')}.json"))
NEAR, VOTE = 0.12, 0.2


def fit(X, y, soft=0.5):
    """Logistic regression by Newton's method."""
    w = np.zeros(X.shape[1])
    for _ in range(60):
        p = 1 / (1 + np.exp(-X @ w))
        s = np.linalg.solve(
            (X * (p * (1 - p))[:, None]).T @ X + soft * np.eye(X.shape[1]), X.T @ (p - y) + soft * w
        )
        w -= s
        if np.abs(s).max() < 1e-8:
            break
    return w


rows = [
    (r["k"], abs(l["n"] / r["true"] - 1), l["long"], r["clear"], *l["signs"].values())
    for r in R
    for l in r["looks"]
]
n = np.array([l["n"] for r in R for l in r["looks"]], float)
names = list(next(l for r in R for l in r["looks"])["signs"])
A = np.array(rows, float)
k, miss, long, clear, X = A[:, 0], A[:, 1], A[:, 2], A[:, 3], A[:, 4:]
y = (miss <= NEAR).astype(float)
print(f"{len(R)} shapes, {len(A)} looks, {100 * y.mean():.0f} in 100 of them right to within {NEAR:.0%}")
part = k.astype(int) % 5
p = np.zeros(len(A))
# every shape is judged by weights fitted without it
for q in range(5):
    p[part == q] = 1 / (1 + np.exp(-X[part == q] @ fit(X[part != q], y[part != q])))


def votes(p):
    """Every look votes, with its chance, for the counts near its own (pick() in engine/ridges.js does the
    same)."""
    s = np.zeros(len(p))
    for q in np.unique(k):
        i = np.nonzero(k == q)[0]
        s[i] = (p[i][None] * np.exp(-((np.log(n[i][:, None] / n[i][None]) / VOTE) ** 2))).sum(1)
    return s


def table(name, score, limits, use=None):
    # the look the app would choose for each shape
    best = {}
    for i in range(len(score)):
        if k[i] not in best or score[i] > score[best[k[i]]]:
            best[k[i]] = i
    b = np.array([i for i in best.values() if use is None or use[i]])
    o = [miss[k == k[i]].min() for i in b]
    print(
        f"{name}: {len(b)} shapes, {100 * miss[b].mean():.1f}% off (the best of its looks would be {100 * np.mean(o):.1f}%)"
    )
    for t in limits:
        v = b[score[b] > t]
        (
            print(
                f"   over {t:.2f}: {len(v):3d} shapes, {100 * miss[v].mean():5.1f}% off, middle {100 * np.median(miss[v]):4.1f}%, more than a quarter wrong {int((miss[v] > .25).sum())}, not countable by eye {int((clear[v] <= .09).sum())}"
            )
            if len(v)
            else None
        )


table("the surest look", p, (0.4, 0.5, 0.6, 0.7))
s = votes(p)
steps = np.arange(0.6, 4.6, 0.3)
table("the vote", s, steps)
table("the vote, where it finds the threads 12 spacings long or more", s, steps, long >= 12)

# The app's rule, settle() in engine/ridges.js. main.json holds what the first counter said about the same
# shapes (tests/ridges.mjs writes it).
# as ROWS.long and ROWS.slim in ridges.js, RULES.askSlim and RULES.slim in count.js
LONG, SLIM, TOP, MOST = 8, 6, 8, 10
main = {m["k"]: m for m in json.load(open(f"{sys.argv[1]}/main.json"))}
good = {q: m["flag"] in ("ok", "check") for q, m in main.items()}
slim = {q: np.median([a["L"] / a["w"] for a in m["marks"]]) if m["marks"] else 0 for q, m in main.items()}
top = {}
for i in range(len(s)):
    if k[i] not in top or s[i] > s[top[k[i]]]:
        top[k[i]] = i


def rule(limit):
    """What the app would show for every shape: its miss, whether the threads can be counted by eye, and who
    counted. limit None: the first counter alone, "thin": the same with its limit for long thin lines."""
    out = []
    for r in R:
        m, i, t, z = main[r["k"]], top.get(r["k"]), r["true"], slim[r["k"]]
        who = "first" if good[r["k"]] else None
        if limit == "thin":
            who = who if z <= MOST else None
        elif limit is not None and m["flag"] not in ("blur", "far"):
            who = (
                "reader"
                if i is not None and s[i] > limit and long[i] >= LONG and z >= SLIM
                else who if z < TOP else None
            )
        if who:
            out.append((abs((m["count"] if who == "first" else n[i]) / t - 1), r["clear"] > 0.09, who))
    return out


print("both counters together, by the limit for the vote:")
for limit in (None, "thin", *np.arange(1.5, 5.2, 0.3)):
    o = rule(limit)
    e = [x for x in o if x[1]]
    f = [x[0] for x in e if x[2] == "reader"]
    print(
        f"   {'first counter alone' if limit is None else 'and its limit' if limit == 'thin' else f'over {limit:.1f}':20s}{len(e):4d} priced, {100 * np.mean([x[0] for x in e]):5.1f}% off, {sum(x[0] > .25 for x in e):3d} more than a quarter wrong, {len(o) - len(e):3d} not countable by eye; by the reader {len(f):3d}, {100 * np.mean(f or [0]):5.1f}% off, {sum(x > .25 for x in f):2d} wrong"
    )
print("TRUST = { " + ", ".join(f"{n}: {v:.2f}" for n, v in zip(names, fit(X, y))) + " }")
