"""Draws whole photos the way the app gets them (a flower or two filling the frame), with the true count, to
test the app's own counter and to set the limits at which it refuses.

    python3 photos.py ../data/photos 240             plain pixels (.raw, read by tests/count.mjs) and truth.json
    python3 photos.py ../data/fresh 240 100000       a second set, starting from another seed, to quote figures from: nothing is ever tuned on it
    python3 photos.py ../data/wide 240 300000 new    with the patterns and threads added in round 4 (wheels, daisies, squares with a hole, darning, uneven wool, smooth floss)

A third are spoilt on purpose: out of focus, satin with no visible gap between threads, or taken from too far.
Seeds are far from the training ones.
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


def one(k):
    rng = np.random.default_rng(900_000_000 + FIRST + k)
    kind = ["good", "good", "good", "good", "blur", "satin", "good", "good", "far", "good"][k % 10]
    w = float(np.exp(rng.uniform(np.log(9), np.log(30))))
    lay = [
        synth.star,
        synth.arms,
        synth.leaves,
        synth.shapes,
        synth.rows,
        synth.bagh,
        synth.steps,
        synth.fans,
    ][rng.integers(8)]
    if NEW and rng.random() < 0.6:
        lay = [synth.wheels, synth.wheels, synth.daisy, synth.holed, synth.brick, synth.backs][
            rng.integers(6)
        ]
    if kind == "satin":
        lay = synth.packed
        w = rng.uniform(12, 24)
    if kind == "far":
        w = rng.uniform(9, 14)
    # lost: stitches that melt into their neighbours
    im, lab, m = synth.patch(
        800_000_000 + FIRST + k, w, lay, kind if kind in ("blur", "satin") else None, NEW
    )
    lost = DROP.pop("n", 0) if NEW else 0
    # an enlarged crop of a picture taken from across the room
    if kind == "far":
        q = rng.uniform(1.6, 2.9) / w
        im = cv2.resize(
            cv2.resize(im, None, fx=q, fy=q, interpolation=cv2.INTER_AREA),
            (SIDE, SIDE),
            interpolation=cv2.INTER_CUBIC,
        )
    cv2.imwrite(f"{OUT}/{k:03d}.jpg", im[..., ::-1], [1, 92])
    rgba = np.dstack([im, np.full(im.shape[:2], 255, np.uint8)])
    open(f"{OUT}/{k:03d}.raw", "wb").write(struct.pack("<II", SIDE, SIDE) + rgba.tobytes())
    return dict(k=k, kind=kind, true=len(lab) + lost, lost=lost, w=round(w, 1), layout=lay.__name__)


OUT = sys.argv[1]
FIRST = int(sys.argv[3]) if len(sys.argv) > 3 else 0
NEW = len(sys.argv) > 4 and sys.argv[4] == "new"
DROP = {}
if NEW:
    seen = synth.parted

    def parted(im, lab, grp):
        r = seen(im, lab, grp)
        DROP["n"] = int(sum((grp == g).sum() for g, (m, e) in r.items() if max(m, 0.6 * e) <= 0.09))
        return r

    synth.parted = parted


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    with Pool(5) as p:
        r = p.map(one, range(int(sys.argv[2])), chunksize=4)
    json.dump(r, open(f"{OUT}/truth.json", "w"))
    print(
        len(r),
        "photos,",
        {q: sum(v["kind"] == q for v in r) for q in ("good", "blur", "satin", "far")},
        "stitches",
        int(np.median([v["true"] for v in r])),
        "in the middle one",
    )
