"""Three weights, sixteen pairs. https://jepa.wiki/jepa#train"""
from itertools import product
import torch

# Every row is (station, lamp, next station, next lamp).
pairs = list(product([-1., 1.], repeat=4))
s, lamp, t, bulb = torch.tensor(pairs, dtype=torch.float64).T


def train(penalty, alternating):
    p_move = torch.where(s == t, torch.full_like(s, 0.1), 0.9)
    p_light = (bulb != lamp).double() if alternating else 0.5
    prob = 0.25 * p_move * p_light
    w = torch.tensor([1., 0.5, -1.], dtype=torch.float64, requires_grad=True)
    for _ in range(150):
        a, b, v = w
        z = a*s + b*lamp
        target = a*t + b*bulb
        pred_loss = (prob * (v*z - target)**2).sum()
        variance = z.var(correction=0)  # all four inputs occur equally often
        loss = pred_loss + penalty * (variance - 1)**2
        loss.backward()
        with torch.no_grad():
            w -= 0.06 * w.grad
            w.grad = None
    return w.tolist()


if __name__ == '__main__':
    for settings in [(0, False), (2, False), (2, True)]:
        print(settings, train(*settings))
