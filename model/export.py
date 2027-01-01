"""Turns the trained weights into the file the phone runs, and checks that both give the same answer.

    python3 export.py out/net.pt        writes ../engine/model/counter.onnx (half precision, about 2 MB)

Needs the onnx and onnxruntime packages; any Python that has them and torch will do.
"""

import os, sys
import numpy as np
import torch
from net import Net, Ready

HERE = os.path.dirname(os.path.abspath(__file__))


def widths(sd):
    return tuple(sd[k].shape[0] for k in ("s.0.weight", "e2.0.0.weight", "e3.0.0.weight", "e4.0.0.weight"))


def half(path):
    """Stores the weights in 16 bits and lets the phone widen them again when it loads the file."""
    import onnx
    from onnx import numpy_helper as nh, helper as h, TensorProto as T

    m = onnx.load(path)
    g = m.graph
    new, casts = [], []
    for t in g.initializer:
        a = nh.to_array(t)
        if a.dtype == np.float32 and a.size > 64:
            b = nh.from_array(a.astype(np.float16), t.name + "_h")
            new.append(b)
            casts.append(
                h.make_node(
                    "Cast", [t.name + "_h"], [t.name], to=T.FLOAT, name="widen_" + t.name.replace("/", "_")
                )
            )
        else:
            new.append(t)
    del g.initializer[:]
    g.initializer.extend(new)
    nodes = list(g.node)
    del g.node[:]
    g.node.extend(casts + nodes)
    onnx.checker.check_model(m)
    onnx.save(m, path)


if __name__ == "__main__":
    import onnxruntime as ort

    src = sys.argv[1]
    out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, "../engine/model/counter.onnx")
    sd = torch.load(src, map_location="cpu", weights_only=True)
    net = Net(widths(sd))
    net.load_state_dict(sd)
    net = Ready(net).eval()
    x = torch.rand(1, 3, 192, 256)
    torch.onnx.export(
        net,
        (x,),
        out,
        input_names=["photo"],
        output_names=["answer"],
        dynamic_axes={"photo": {2: "h", 3: "w"}, "answer": {2: "h2", 3: "w2"}},
        opset_version=17,
        dynamo=False,
    )
    full = os.path.getsize(out)
    half(out)
    s = ort.InferenceSession(out, providers=["CPUExecutionProvider"])
    for h, w in ((192, 256), (320, 208), (512, 512)):
        x = torch.rand(1, 3, h, w)
        a, b = net(x).detach().numpy(), s.run(None, {"photo": x.numpy()})[0]
        print(f"{h}x{w}: largest difference {np.abs(a - b).max():.4f}")
    print(f"{out}: {os.path.getsize(out) / 1e6:.2f} MB (was {full / 1e6:.2f} MB)")
