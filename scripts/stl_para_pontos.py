"""
Transforma um STL pesado nos pontos leves que o deep dive desenha.

    python scripts/stl_para_pontos.py modelo.stl public/dive/carro.bin 4.5

Fica só o que se vê por fora, com mais pontos nas quinas, e uma casca simples
que serve para esconder o lado de trás. O STL não entra no repositório.

Arquivo: 3 uint32 (pontos, vértices, índices); por ponto, int16 x, y, z em
décimos de milímetro; int8 da normal e uint8 de quina; depois a casca, com
int16 por vértice e uint16 por índice. Y para cima, comprimento em Z.
"""
import sys
import numpy as np

src, out, length = sys.argv[1], sys.argv[2], float(sys.argv[3])
POINTS = 40_000
rng = np.random.default_rng(1)

n = np.fromfile(src, "<u4", 1, offset=80)[0]
raw = np.fromfile(src, np.dtype([("n", "<f4", 3), ("v", "<f4", (3, 3)), ("a", "<u2")]), offset=84, count=n)
v = raw["v"][:, :, [0, 2, 1]].astype(np.float32)  # Z do modelo vira a altura
lo, hi = v.min((0, 1)), v.max((0, 1))
v = (v - [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]) * (length / (hi[2] - lo[2]))
v = v.astype(np.float32)

cross = np.cross(v[:, 1] - v[:, 0], v[:, 2] - v[:, 0])
area = np.linalg.norm(cross, axis=1)
normal = cross / np.maximum(area, 1e-12)[:, None]

# Amostra a superfície inteira, por dentro e por fora.
M = 5_000_000
tri = np.searchsorted(np.cumsum(area) / area.sum(), rng.random(M)).clip(0, n - 1)
r1, r2 = np.sqrt(rng.random(M, dtype=np.float32)), rng.random(M, dtype=np.float32)
p = v[tri, 0] * (1 - r1)[:, None] + v[tri, 1] * (r1 * (1 - r2))[:, None] + v[tri, 2] * (r1 * r2)[:, None]
pn = normal[tri]

# Visível de fora: em cada direção, só o que está mais perto de quem olha.
seen = np.zeros((M, 3), np.float32)
for el in (-4, 8, 24, 45, 90):
    for az in range(0, 360, 360 if el == 90 else 30):
        e, a = np.radians(el), np.radians(az)
        d = np.array([np.cos(e) * np.sin(a), np.sin(e), np.cos(e) * np.cos(a)], np.float32)
        s = np.array([np.cos(a), 0, -np.sin(a)], np.float32)
        t = np.cross(d, s)
        i = ((p @ s + 4) / 0.011).astype(np.int32) * 1000 + ((p @ t + 4) / 0.011).astype(np.int32)
        depth = p @ d
        front = np.full(i.max() + 1, -9, np.float32)
        np.maximum.at(front, i, depth)
        seen[depth > front[i] - 0.009] += d
vis = np.abs(seen).sum(1) > 0
p, pn, seen = p[vis], pn[vis], seen[vis]
pn = pn * np.where((pn * seen).sum(1) < 0, -1, 1)[:, None]


def cell(q, size):
    k = np.floor((q + 8) / size).astype(np.int64)
    return k[:, 0] * 10**8 + k[:, 1] * 10**4 + k[:, 2]


# Quina: onde as normais da vizinhança discordam.
_, inv = np.unique(cell(p, 0.022), return_inverse=True)
cnt = np.bincount(inv)
mean = np.stack([np.bincount(inv, pn[:, k]) / cnt for k in range(3)], 1)
edge = np.clip((1 - np.linalg.norm(mean, axis=1)) * 3.2, 0, 1)[inv]

# Um ponto por casa da grade, e entre eles os mais importantes.
rank = rng.random(len(p)) ** (1 / (0.22 + 2.6 * edge**1.4))
order = np.argsort(-rank)
_, first = np.unique(cell(p, 0.0135)[order], return_index=True)
pick = order[np.sort(first)][:POINTS]
rng.shuffle(pick)

# Casca: vértices juntados em casas de 7,5 cm e puxados para dentro.
near = np.unique(cell(p, 0.04))
keep = np.isin(cell(v.mean(1), 0.04), near)
flat = v[keep].reshape(-1, 3)
_, vid = np.unique(cell(flat, 0.075), return_inverse=True)
c = np.bincount(vid)
verts = np.stack([np.bincount(vid, flat[:, k]) / c for k in range(3)], 1)
own = np.unique(cell(flat, 0.075))
at = np.searchsorted(own, cell(p, 0.075)).clip(0, len(own) - 1)
ok = own[at] == cell(p, 0.075)
push = np.stack([np.bincount(at[ok], pn[ok, k], len(own)) for k in range(3)], 1)
push /= np.maximum(np.linalg.norm(push, axis=1), 1e-6)[:, None]
verts -= push * 0.034
f = vid.reshape(-1, 3)
f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
f = f[np.unique(np.sort(f, 1), axis=0, return_index=True)[1]]
used, f = np.unique(f, return_inverse=True)
verts, f = verts[used], f.reshape(-1).astype("<u2")
assert len(verts) < 65536

rec = np.zeros(len(pick), np.dtype([("p", "<i2", 3), ("n", "i1", 3), ("e", "u1")]))
rec["p"] = np.round(p[pick] * 1e4)
rec["n"] = np.round(pn[pick] * 127)
rec["e"] = np.round(edge[pick] * 255)
with open(out, "wb") as o:
    o.write(np.array([len(pick), len(verts), len(f)], "<u4").tobytes())
    o.write(rec["p"].tobytes())
    o.write(np.concatenate([rec["n"].view("u1").reshape(-1, 3), rec["e"][:, None]], 1).tobytes())
    o.write(np.round(verts * 1e4).astype("<i2").tobytes())
    o.write(f.tobytes())
print(f"{len(pick)} pontos, casca com {len(verts)} vértices e {len(f) // 3} triângulos; visíveis {vis.mean():.0%}; tamanho {np.ptp(p, 0)}")
