"""Works out when the app must refuse to give a price, from drawn photos whose true count is known.

    python3 photos.py ../data/photos 240                 draw the photos (a third are spoilt on purpose)
    python3 photos.py ../data/wide 240 300000 new        the same with the patterns and threads added in round 4
    node ../tests/count.mjs; PHOTOS=../data/wide node ../tests/count.mjs           count them with the app's own code
    python3 refuse.py ../data/photos/result-counter.json ../data/wide/result-counter.json

A refusal is right when the count would have been more than a quarter wrong; a price is right when it would
not. Good photos that are refused cost
her a retake, bad prices cost her money, so of all limits that refuse at most 1 good photo in 20 it shows the
ones that let the fewest bad prices through.
The chosen limits are in RULES in engine/count.js.
"""

import itertools, json, os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
R = [
    r
    for f in (sys.argv[1:] or [f"{HERE}/../data/{d}/result-counter.json" for d in ("photos", "wide")])
    for r in json.load(open(f))
    if r["true"] >= 5
]
C, T = (np.array([r[k] for r in R], float) for k in ("count", "true"))
miss = np.abs(C - T) / T
sure, agree, reach, sharp = (np.array([r[k] for r in R], float) for k in ("sure", "agree", "reach", "sharp"))
kind = np.array([r["kind"] for r in R])
few = C < 5
bad = miss > 0.25
fine = (kind == "good") & ~bad
rows = []
for blur, bs, s, a, e in itertools.product(
    (0, 0.34, 0.38, 0.42, 0.45),
    (0.6, 0.64, 0.66, 0.68, 0.7, 1),
    (0.44, 0.48, 0.52, 0.54, 0.56, 0.58),
    (0.6, 0.65, 0.7, 0.74, 0.78),
    (0, 0.78, 0.8, 0.82, 0.84, 0.86),
):
    no = few | ((sharp < blur) & (sure < bs)) | (sure < s) | (agree < a) | (reach < e)
    rows.append(
        (
            ((bad & ~no).sum() / max(1, bad.sum())),
            (no & fine).sum() / max(1, fine.sum()),
            (no & ~bad).sum() / max(1, (~bad).sum()),
            blur,
            bs,
            s,
            a,
            e,
            miss[~no].mean(),
            miss[~no & (kind == "good")].mean(),
        )
    )
print(
    f"{len(R)} photos. More than a quarter wrong:",
    {k: f"{(bad & (kind == k)).sum()} of {(kind == k).sum()}" for k in ("good", "blur", "satin", "far")},
)
for most in (0.01, 0.03, 0.05):
    print(f"refusing at most {most:.0%} of the good photos it would have counted well:")
    for r in sorted([r for r in rows if r[1] <= most], key=lambda r: (round(r[0], 3), r[2]))[:3]:
        print(
            f"   sharp below {r[3]:.2f} and sure below {r[4]:.2f}, or sure below {r[5]:.2f}, or agree below {r[6]:.2f}, or reach below {r[7]:.2f}:  bad prices let through {r[0]:.0%}, good photos refused {r[1]:.1%}, of all countable ones {r[2]:.1%}, average miss of the prices given {r[8]:.1%} (good photos {r[9]:.1%})"
        )
