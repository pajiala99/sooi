"""Draws the four plain things in data/real/refuse that are not embroidery: bare weave, stripes, wood grain
and print.

    python3 tests/lib/refuse.py        always the same pictures
"""

import os
import cv2
import numpy as np

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../data/real/refuse")
r = np.random.default_rng(3)
H, W = 720, 960
y, x = np.mgrid[0:H, 0:W].astype(np.float32)
save = lambda name, a: cv2.imwrite(os.path.join(OUT, name), np.clip(a, 0, 255).astype(np.uint8))
save(
    "no-weave.jpg",
    (np.sin(x * 2 * np.pi / 6) * np.sin(y * 2 * np.pi / 6) * 22 + r.normal(0, 6, (H, W)))[..., None]
    + np.array([60, 50, 170.0]),
)
save(
    "no-stripes.jpg",
    ((np.sin(x * 2 * np.pi / 44) > 0) * 110.0)[..., None]
    + np.array([70, 90, 60.0])
    + r.normal(0, 4, (H, W, 1)),
)
g = cv2.resize(r.normal(size=(12, 90)).astype(np.float32), (H * 2, W * 2), interpolation=cv2.INTER_CUBIC)[
    :H, :W
]
save("no-wood.jpg", (g * 26 + np.sin(y / 9 + g * 3) * 10)[..., None] + np.array([70, 110, 165.0]))
t = np.full((H, W, 3), 245, np.uint8)
for i in range(20):
    cv2.putText(
        t,
        "The quick brown fox jumps over the lazy dog, line %d" % i,
        (20, 34 + i * 35),
        0,
        0.95,
        (30, 30, 30),
        2,
        cv2.LINE_AA,
    )
save("no-text.jpg", t)
