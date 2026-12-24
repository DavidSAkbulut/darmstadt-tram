"""Sonderfahrt'ın ray ağı: makastan makasa parçalar. Haritadan çıkan ya da kör biten ray ağa girmez, böylece sefer hiç bitmez."""
import math


def turn_of(f, u, v):
    d = math.atan2(v[1] - u[1], v[0] - u[0]) - math.atan2(u[1] - f[1], u[0] - f[0]); return (d + math.pi) % (2 * math.pi) - math.pi


def endless(adj, is_inside, start, max_turn):
    """Her adımından sonra yine yol olan (önceki, düğüm) durumları; start'tan varılabilenler"""
    states = {(f, u) for f, vs in adj.items() for u in vs if is_inside(f) and is_inside(u)}
    step = lambda s: [(s[1], v) for v in adj[s[1]] if v != s[0] and (s[1], v) in states and abs(turn_of(s[0], s[1], v)) <= max_turn]
    while True:
        dead = {s for s in states if not step(s)}
        if not dead: break
        states -= dead
    seen, todo = set(), [start]
    while todo:
        s = todo.pop()
        if s not in seen and s in states: seen.add(s); todo += step(s)
    return seen, lambda s: [n for n in step(s) if n in seen]


def edges(states, step):
    """Makaslar arasındaki parçalar: [{p: noktalar, next: [parça]}]. Bir parça makasta başlar ve makasta biter."""
    into = {}
    for s in states:
        for n in step(s): into.setdefault(n, []).append(s)
    split = lambda s: len(step(s)) > 1
    heads = [s for s in sorted(states) if any(split(p) for p in into.get(s, [])) or len(into.get(s, [])) > 1] or [min(states)]
    index, out = {h: i for i, h in enumerate(heads)}, []
    for h in heads:
        run = [h]
        while len(step(run[-1])) == 1 and step(run[-1])[0] not in index: run.append(step(run[-1])[0])
        out.append(dict(p=[run[0][0], *[u for _, u in run]], next=[index[n] for n in step(run[-1])]))
    return out
