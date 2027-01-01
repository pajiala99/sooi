"""Turns photos into plain pixels that Node can read: python3 tests/lib/raw.py outdir photo.jpg [photo2.png
...]"""

import os, struct, sys
import cv2

out = sys.argv[1]
os.makedirs(out, exist_ok=True)
for f in sys.argv[2:]:
    im = cv2.cvtColor(cv2.imread(f), cv2.COLOR_BGR2RGBA)
    k = min(1, 2200 / max(im.shape[:2]))
    im = cv2.resize(im, None, fx=k, fy=k, interpolation=cv2.INTER_AREA) if k < 1 else im
    open(os.path.join(out, os.path.splitext(os.path.basename(f))[0] + ".raw"), "wb").write(
        struct.pack("<II", im.shape[1], im.shape[0]) + im.tobytes()
    )
