"""The stitch counter: a small U-Net (about 2 MB on the phone, in half precision) that reads a photo and
answers, for every second pixel:

    0      heat      how sure it is that the middle of a stitch is here (before the sigmoid)
    1, 2   angle     cos and sin of twice the angle, so a stitch and the same stitch turned round are equal
    3      length    log(length / 32)
    4      width     log(thread width / 10)
    5      thread    whether thread covers the cloth here (before the sigmoid)
    6      density   stitches per pixel; adding it up gives a second count that does not depend on finding each stitch
"""

import torch
import torch.nn as nn
import torch.nn.functional as F


def cb(i, o, s=1, d=1):
    return nn.Sequential(nn.Conv2d(i, o, 3, s, d, d, bias=False), nn.BatchNorm2d(o), nn.SiLU(inplace=True))


class Net(nn.Module):
    def __init__(self, c=(32, 52, 84, 128)):
        super().__init__()
        a, b, d, e = c
        self.s = cb(3, a, 2)
        self.e1 = nn.Sequential(cb(a, a), cb(a, a))
        self.e2 = nn.Sequential(cb(a, b, 2), cb(b, b))
        self.e3 = nn.Sequential(cb(b, d, 2), cb(d, d))
        self.e4 = nn.Sequential(cb(d, e, 2), cb(e, e, d=2), cb(e, e))
        self.d3 = cb(e + d, d)
        self.d2 = cb(d + b, b)
        self.d1 = nn.Sequential(cb(b + a, b), cb(b, b))
        self.out = nn.Conv2d(b, 7, 1)
        with torch.no_grad():
            self.out.weight[6].mul_(0.1)
            self.out.bias.copy_(torch.tensor([-3.0, 0, 0, 0, 0, 0, -4.0]))

    def forward(self, x):
        up = lambda t, r: F.interpolate(t, size=r.shape[-2:], mode="bilinear", align_corners=False)
        x1 = self.e1(self.s(x))
        x2 = self.e2(x1)
        x3 = self.e3(x2)
        x4 = self.e4(x3)
        y = self.d3(torch.cat([up(x4, x3), x3], 1))
        y = self.d2(torch.cat([up(y, x2), x2], 1))
        y = self.d1(torch.cat([up(y, x1), x1], 1))
        return self.out(y)


class Ready(nn.Module):
    """What the phone runs: the same network with the last steps done, so the app only has to look for the
    peaks."""

    def __init__(self, net):
        super().__init__()
        self.net = net

    def forward(self, x):
        o = self.net(x)
        return torch.cat(
            [torch.sigmoid(o[:, :1]), o[:, 1:5], torch.sigmoid(o[:, 5:6]), F.softplus(o[:, 6:7])], 1
        )


if __name__ == "__main__":
    n = Net()
    print(sum(p.numel() for p in n.parameters()), "numbers,", n(torch.zeros(1, 3, 192, 256)).shape)
