"""Checks that the phone's counting code (engine/count.js) and the training code (model/decode.py) find the
same stitches.

    python3 tests/parity.py [model/counter.pt]        needs torch and Node; about 10 seconds
"""

import json, os, subprocess, sys, tempfile
import numpy as np

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
sys.path.insert(0, f"{ROOT}/model")
import torch, decode, synth
from evaluate import load

net = load(sys.argv[1] if len(sys.argv) > 1 else f"{ROOT}/model/counter.pt")
seeds = range(700_000_000, 700_000_024)
JS = """import fs from "fs"; const { marks, RULES } = await import(process.argv[1]); const n = +process.argv[3], b = fs.readFileSync(process.argv[2]), all = new Float32Array(b.buffer, b.byteOffset, b.length / 4), one = all.length / n, S = Math.sqrt(one / 7);
console.log(JSON.stringify({ rules: RULES, got: Array.from({ length: n }, (_, i) => marks(all.subarray(i * one, (i + 1) * one), S, S, RULES.thr).map((m) => [m.x, m.y, m.t, m.L, m.w, m.p])) }));"""
X = np.stack([synth.patch(s)[0] for s in seeds])
with torch.no_grad():
    O = net(torch.from_numpy(X.transpose(0, 3, 1, 2).copy()).float() / 255).numpy().astype(np.float32)
with tempfile.NamedTemporaryFile(suffix=".bin") as f:
    f.write(O.tobytes())
    f.flush()
    r = json.loads(
        subprocess.run(
            [
                "node",
                "--input-type=module",
                "-e",
                JS,
                "file://" + os.path.abspath(f"{ROOT}/engine/count.js"),
                f.name,
                str(len(X)),
            ],
            check=True,
            capture_output=True,
            text=True,
        ).stdout
    )
R = r["rules"]
same = {
    "thr": decode.THR,
    "angle": decode.SAME_ANGLE,
    "across": decode.SAME_ACROSS,
    "along": decode.SAME_ALONG,
    "onThread": decode.ON_THREAD,
}
bad = [k for k, v in same.items() if abs(R[k] - v) > 1e-9]
print("FAIL settings differ: " + ", ".join(bad) if bad else "pass the settings are equal")
n = 0
far = 0.0
miss = []
for i, (o, js) in enumerate(zip(O, r["got"])):
    py = decode.marks(o, decode.THR)
    n += len(py)
    if len(py) != len(js):
        miss.append(f"picture {i}: {len(py)} in Python, {len(js)} on the phone")
        continue
    if py:
        far = max(far, float(np.abs(np.array(py) - np.array(js)).max()))
print("\n".join("FAIL " + m for m in miss) or f"pass {n} stitches in {len(X)} pictures, the same in both")
print(("pass" if far < 1e-2 else "FAIL") + f" largest difference {far:.5f}")
sys.exit(bool(bad or miss or far >= 1e-2))
