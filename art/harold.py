"""Harold: barrel belly, stained vest, striped pyjama trousers, one enormous moustache."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
from mathutils.kdtree import KDTree
S, COS, PI = math.sin, math.cos, math.pi
c = Humanoid('Harold'); SK, VEST, HAIR, SLIP = '#e3a57f', '#e9e0c8', '#2a1c17', '#7d2331'
AD = {1: unit(V(S(.72), -COS(.72), 0)), -1: unit(V(-S(.72), -COS(.72), 0))}
c.bone('root', (0, 0, 0), (0, .2, 0)); c.bone('prop', (0, 0, 0), (0, .3, 0), 'root'); c.bone('hips', (0, .8, 0), (0, .93, 0), 'root'); c.bone('spine', (0, .95, 0), (0, 1.15, 0), 'hips'); c.bone('chest', (0, 1.17, 0), (0, 1.45, 0), 'spine'); c.bone('neck', (0, 1.46, -.01), (0, 1.55, 0), 'chest'); c.bone('head', (0, 1.56, .0), (0, 1.9, 0), 'neck'); c.bone('belly', (0, 1.02, .1), (0, 1.0, .4), 'spine')
EYE = V(.066, 1.708, .137)
for sd, sg in (('L', 1), ('R', -1)):
    sh = V(sg * .285, 1.395, -.015); el = sh + AD[sg] * .31; wr = el + AD[sg] * .27
    c.bone('clav_' + sd, (sg * .06, 1.4, 0), sh, 'chest'); c.bone('delt_' + sd, sh, sh + AD[sg] * .08, 'clav_' + sd); c.bone('upper_' + sd, sh, el, 'clav_' + sd); c.bone('fore_' + sd, el, wr, 'upper_' + sd); c.bone('hand_' + sd, wr, wr + AD[sg] * .12, 'fore_' + sd); c.bone('fingers_' + sd, wr + AD[sg] * .125, wr + AD[sg] * .23, 'hand_' + sd)
    c.bone('thigh_' + sd, (sg * .15, .76, 0), (sg * .155, .42, .004), 'hips'); c.bone('shin_' + sd, (sg * .155, .42, .004), (sg * .155, .1, -.02), 'thigh_' + sd); c.bone('foot_' + sd, (sg * .155, .1, -.02), (sg * .155, .035, .12), 'shin_' + sd); c.bone('toe_' + sd, (sg * .155, .035, .12), (sg * .155, .03, .22), 'foot_' + sd)
    e = EYE * V(sg, 1, 1)
    for n in ('eye_', 'lid_'): c.bone(n + sd, e, e + V(0, 0, .06), 'head')
    c.bone('brow_' + sd, (sg * .068, 1.768, .165), (sg * .068, 1.8, .165), 'head')
c.rest(); c.grip = (.13, .045); c.ball, c.heel = .12, .07
def torso(p):
    w = chain(p, [(0, .8, 0), (0, .95, 0), (0, 1.17, 0), (0, 1.45, 0)], ['hips', 'spine', 'chest'], [0, .08, .1]); b = np.exp(-((p[:, 1] - 1.0) ** 2 / .05 + p[:, 0] ** 2 / .09)) * sstep(.1, .36, p[:, 2]) * .85; return mix(w, {'belly': np.ones(len(p))}, b)
def girdle(p):  # torso, handing over to neck and collarbones
    w = mix(torso(p), {'neck': np.ones(len(p))}, sstep(1.45, 1.53, p[:, 1]) * (np.abs(p[:, 0]) < .2))
    for sd, sg in (('L', 1), ('R', -1)): w = mix(w, {'clav_' + sd: np.ones(len(p))}, sstep(.1, .28, p[:, 0] * sg) * sstep(1.18, 1.36, p[:, 1]) * .85)
    return w
def body(p):  # the same weights for skin, vest, hems and braces: looked up on the skin, where the arms were spread into the torso
    w = girdle(p); near = [kd.find_n(Vector(q), 4) for q in p]; i = np.array([[h[1] for h in r] for r in near]); k = 1 / (np.array([[h[2] for h in r] for r in near]) + 1e-4); k /= k.sum(1, keepdims=True)
    for sd in 'LR': w = shoulder(w, handw(sd)(p), sd, (armness[sd][i] * k).sum(1))
    return w
def armw(sd): J = c.J; return lambda p: chain(p, [J['clav_' + sd], J['upper_' + sd], J['fore_' + sd], J['hand_' + sd], c.bones['hand_' + sd][1]], ['clav_' + sd, 'upper_' + sd, 'fore_' + sd, 'hand_' + sd], [0, .06, .06, .035])
def handw(sd): d = AD[1 if sd == 'L' else -1]; return lambda p: mix(armw(sd)(p), {'fingers_' + sd: np.ones(len(p))}, sstep(-.016, .026, (p - c.J['fingers_' + sd]) @ d) * (p[:, 2] < .062))
def legw(sd): J = c.J; return lambda p: chain(p, [J['thigh_' + sd], J['shin_' + sd], J['foot_' + sd], c.bones['toe_' + sd][1]], ['thigh_' + sd, 'shin_' + sd, 'foot_' + sd], [0, .09, .03])
def shoew(sd): return lambda p: mix({'foot_' + sd: np.ones(len(p))}, {'toe_' + sd: np.ones(len(p))}, sstep(.08, .16, p[:, 2]))
headw = lambda p: chain(p, [(0, 1.3, 0), (0, 1.48, 0), (0, 1.57, .0), (0, 1.9, 0)], ['chest', 'neck', 'head'], [0, .05, .045])

# ------------------------------------------------ body, vest, trousers
blobs = [ellipsoid((0, 1.0, .095), (.355, .3, .315)), ellipsoid((0, 1.27, .0), (.285, .2, .2)), ellipsoid((0, 1.12, -.05), (.3, .32, .2)), capsule((0, 1.38, -.02), (0, 1.54, .0), .135, .115), *[ellipsoid((s * .12, 1.27, .12), (.125, .09, .09)) for s in (1, -1)], *[capsule((s * .1, 1.41, -.02), (s * .285, 1.39, -.018), .095, .1) for s in (1, -1)]]
def arm_blobs(sd, sg):
    sh, el, wr = c.J['upper_' + sd], c.J['fore_' + sd], c.J['hand_' + sd]; f, t_ = AD[sg], V(0, 0, 1); n = unit(np.cross(t_, f)); n = n if n[0] * sg < 0 else -n; k = 1.48; Pt = lambda a, b, e: wr + (f * a + n * b + t_ * e) * k
    H = [capsule(Pt(-.02, 0, 0), Pt(.03, 0, 0), .044, .05), ellipsoid(Pt(.05, .002, 0), np.array((.045, .025, .042)) * k, np.stack([f, n, t_], 1))]
    for e, L in ((.031, .046), (.0105, .053), (-.0105, .05), (-.031, .038)): H += [capsule(Pt(.082, .002, e), Pt(.082 + L * .55, .01, e * 1.1), .021), capsule(Pt(.082 + L * .55, .01, e * 1.1), Pt(.082 + L, .028, e * 1.1), .0205, .018)]
    H += [capsule(Pt(.02, .008, .03), Pt(.052, .02, .056), .025, .023), capsule(Pt(.052, .02, .056), Pt(.08, .032, .06), .0225, .02)]
    return [ellipsoid(sh, .1), tube([lerp(sh, el, t) for t in np.linspace(0, 1, 12)] + [lerp(el, wr, t) for t in np.linspace(.08, 1.02, 12)], [.1 - .024 * sstep(0, .75, t) for t in np.linspace(0, 1, 12)] + [.077 + .008 * S(t * PI * .8) - .03 * t for t in np.linspace(0, 1, 12)], 22), *H]
SIDES = (('L', 1), ('R', -1)); along = lambda p, sd, sg: (p - c.J['upper_' + sd]) @ AD[sg]; off_axis = lambda p, sd, sg: np.linalg.norm(p - c.J['upper_' + sd] - np.outer(along(p, sd, sg), AD[sg]), axis=1)
bod = fuse(blobs + [g for q in SIDES for g in arm_blobs(*q)], .0085, 4, 10 ** 9)  # torso, arms and hands are one skin: there is no seam to open
fine = np.max([sstep(.1, .3, along(bod.v, *q)) * sstep(.165, .125, off_axis(bod.v, *q)) for q in SIDES], 0); bod.v = spread(bod, bod.v, 70, fine); bod = thin(bod, 30000)
armness = {sd: spread(bod, ((bod.v[:, 0] * sg > .315) & ((off_axis(bod.v, sd, sg) < .12) | ((along(bod.v, sd, sg) > .4) & (bod.v[:, 0] * sg > .45)))).astype(float), 60) for sd, sg in SIDES}
kd = KDTree(len(bod.v)); [kd.insert(Vector(q), i) for i, q in enumerate(bod.v)]; kd.balance()
def keep(g, seen):  # drop hidden faces (and their vertices)
    f = [q for q in g.f if seen[list(q)].any()]; used = sorted({i for q in f for i in q}); mp = {o: i for i, o in enumerate(used)}; return Geo(g.v[used], [tuple(mp[i] for i in q) for q in f])
me = to_mesh(bod); me.update(); nn = np.array([C.T @ np.array(v.normal) for v in me.vertices]); vv = bod.v + nn * .011
def clip(v, f, field):  # cut a mesh along field(v) = 0, keeping the positive side with a smooth edge
    d = field(v); V_, F_, cut = list(v), [], {}
    def mid(i, j):
        k = (min(i, j), max(i, j))
        if k not in cut: t = d[k[0]] / (d[k[0]] - d[k[1]]); cut[k] = len(V_); V_.append(V_[k[0]] * (1 - t) + V_[k[1]] * t)
        return cut[k]
    for q in f:
        for tri in ((q[0], q[i], q[i + 1]) for i in range(1, len(q) - 1)):
            o = []
            for i, j in zip(tri, tri[1:] + tri[:1]):
                if d[i] > 0: o.append(i)
                if (d[i] > 0) != (d[j] > 0): o.append(mid(i, j))
            if len(o) >= 3: F_.append(tuple(o))
    return np.array(V_), F_
def neckline(p): y0 = lerp(1.37, 1.265, sstep(-.05, .08, p[:, 2])); return np.sqrt((p[:, 0] / .14) ** 2 + (np.maximum(0, 1.5 - p[:, 1]) / (1.5 - y0)) ** 2) - 1
def armhole(p): return lerp(.375, .222, sstep(1.12, 1.26, p[:, 1])) - np.abs(p[:, 0])
def skincol(p):
    col = lerp(np.tile(srgb(SK), (len(p), 1)), srgb('#7a4a38'), (np.exp(-((p[:, 0] / .07) ** 2 + ((p[:, 1] - 1.33) / .06) ** 2)) * (p[:, 2] > .05) * .45)[:, None])
    for sd, sg in SIDES: col = lerp(col, srgb('#d5775a'), (sstep(.1, .24, (p - c.J['hand_' + sd]) @ AD[sg]) * (p[:, 0] * sg > .45) * .45)[:, None])
    return col
c.part('body', keep(bod, (neckline(bod.v) < .3) | (armhole(bod.v) < .035)), 'skin', skincol, body)  # skin well inside the vest is never seen, and cannot poke through it
pv, pf = clip(vv, bod.f, lambda p: p[:, 1] - .925)
for fld in (neckline, armhole): pv, pf = clip(pv, pf, fld)
used = sorted({i for f in pf for i in f}); mp = {o: i for i, o in enumerate(used)}; vest = Geo(pv[used], [tuple(mp[i] for i in f) for f in pf])
edges = {(a, b) for f in vest.f for a, b in zip(f, f[1:] + f[:1])}; nxt = {a: b for a, b in edges if (b, a) not in edges}; hems = []
while nxt:
    a = next(iter(nxt)); loop = []
    while a in nxt: loop.append(a); a = nxt.pop(a)
    if len(loop) > 12 and vest.v[loop][:, 1].mean() > 1.0: hems.append(vest.v[loop])
for h in hems:
    for _ in range(12): h = (np.roll(h, 1, 0) + 2 * h + np.roll(h, -1, 0)) / 4
    d = np.r_[0, np.cumsum(np.linalg.norm(np.roll(h, -1, 0) - h, axis=1))]; q = np.r_[h, h[:1]]; u = np.linspace(0, d[-1], 72); c.part('hem', tube(np.stack([np.interp(u, d, q[:, k]) for k in range(3)], 1), .0075, 7), 'ribbed', '#d9cdb0', body, ao=0)
vest.uv = np.c_[np.arctan2(vest.v[:, 0], vest.v[:, 2]) * .9, vest.v[:, 1] * 2]
def vestcol(p):
    col = np.tile(srgb(VEST), (len(p), 1))
    for x, y, r, h, k in ((.11, 1.06, .055, '#a8481f', .85), (.07, .985, .028, '#a8481f', .8), (-.12, 1.13, .035, '#c98a2c', .7), (-.05, .9, .05, '#8a7a4a', .5), (.17, .93, .03, '#c98a2c', .7)): d = np.hypot(p[:, 0] - x, (p[:, 1] - y) * .8) + .008 * np.sin(np.arctan2(p[:, 1] - y, p[:, 0] - x) * 5); col = lerp(col, srgb(h), (k * (1 - sstep(r * .75, r * 1.1, d)) * (p[:, 2] > .15))[:, None])
    pit = np.exp(-(((np.abs(p[:, 0]) - .27) / .07) ** 2 + ((p[:, 1] - 1.2) / .07) ** 2)); return lerp(col, srgb('#b09a5c'), (pit * .7)[:, None])
c.part('vest', vest, 'ribbed', vestcol, body)
for k in range(16):
    a = k * 2.399; r = .012 + .0035 * k; p = V(r * COS(a) * 1.2, 1.325 + r * S(a) * .8, 0); z = max((q[2] for q in bod.v if abs(q[0] - p[0]) < .02 and abs(q[1] - p[1]) < .02), default=.18); q = V(p[0], p[1], z - .003); c.part('chesthair', tube([q, q + V(.008 * COS(a), .004, .012), q + V(.016 * S(a), .012 * COS(a), .014), q + V(.004, .014 * S(a), .008)], [.0026, .0024, .0018, .0006], 5), 'hair', HAIR, body, ao=0)
PV = [(.965, .354, .347, 0, .073), (.93, .355, .35, 0, .07), (.86, .34, .325, 0, .055), (.78, .315, .285, 0, .025), (.7, .28, .24, 0, .005), (.64, .2, .17, 0, 0), (.61, .06, .05, 0, 0)]
g = lathe(interp_profile(PV, 24), 64); g.uv = np.c_[g.uv[:, 0] * 26, g.v[:, 1]]; c.part('seat', g, 'stripe', '#ffffff', lambda p: mix(torso(p), mix({'thigh_L': np.ones(len(p))}, {'thigh_R': np.ones(len(p))}, sstep(.04, -.04, p[:, 0])), sstep(.8, .64, p[:, 1]) * .8))
wb = [(y, a + .008, b + .008, 0, z) for y, a, b, _, z in ((.975, .355, .349, 0, .074), (.972, .361, .355, 0, .074), (.94, .363, .357, 0, .071), (.935, .355, .349, 0, .071))]; c.part('waistband', lathe(wb[::-1], 64), 'fabric', '#3d5168', torso)
c.part('cord', join(*[tube([V(0, .955, .437), V(s * .03, .97, .447), V(s * .055, .95, .443), V(s * .012, .945, .447), V(s * .03, .85 - .02 * s, .41)], .0065, 7) for s in (1, -1)]), 'fabric', '#e8dcc0', torso)
bv = BVHTree.FromPolygons([tuple(v) for v in vv], bod.f)
for s in (1, -1):
    path = []
    for t in np.linspace(-.1, PI + .1, 40):
        o = V(s * lerp(.2, .12, S(max(0, min(PI, t))) if t < PI / 2 else 1 - (t - PI / 2) / 6), 1.17, .02); d = V(0, S(t) - .0, COS(t) * 1.15); d = unit(d); h = bv.ray_cast(Vector(o + d * 1.2), Vector(-d)); path.append((np.array(h[0]), np.array(h[1])) if h[0] else path[-1])
    P0 = np.array([p for p, _ in path]); 
    for _ in range(3): P0[1:-1] = (P0[:-2] + 2 * P0[1:-1] + P0[2:]) / 4
    rows = []
    for w, h in ((-1, -.002), (-.95, .009), (.95, .009), (1, -.002)): rows.append([p + n * h + V(1, 0, 0) * w * .019 for p, (_, n) in zip(P0, path)])
    c.part('brace', grid(np.array(rows)), 'fabric', '#8f2d28', body); c.part('clip', ellipsoid(P0[2] + path[2][1] * .008, (.016, .02, .008)), 'metal', '#d8a748', torso, ao=0)
for sd, sg in (('L', 1), ('R', -1)):
    J = c.J; q = V(sg, 1, 1); ys = np.linspace(.8, .085, 34); cx = np.interp(ys, [.1, .42, .8], [.155, .155, .145]); rr = np.interp(ys, [.085, .12, .2, .3, .42, .55, .7, .8], [.108, .116, .112, .112, .122, .142, .165, .17]) * (1 + .018 * np.sin(ys * 60) * (ys < .3)); g = tube([V(sg * x, y, z) for x, y, z in zip(cx, ys, np.interp(ys, [.1, .42, .8], [-.012, .004, .0]))], rr, 30, ref=V(0, 0, 1)); th = np.tile(np.arange(30) / 30, 34); g.uv = np.r_[np.c_[th * 12, np.repeat(ys, 30)], [[0, 0], [0, 0]]]; c.part('leg', g, 'stripe', '#ffffff', lambda p, sd=sd: mix(legw(sd)(p), {'hips': np.ones(len(p))}, sstep(.68, .84, p[:, 1]) * .5))
    c.part('turnup', tube([V(sg * .155, y, -.012) for y in (.075, .08, .11, .135, .138)], [.106, .121, .123, .12, .11], 30), 'fabric', '#3d5168', legw(sd)); c.part('shin', capsule(q * V(.155, .22, -.014), q * V(.155, .08, -.02), .055, .05), 'skin', SK, legw(sd))
    sl = fuse([ellipsoid(q * V(.155, .06, -.045), (.075, .06, .085)), ellipsoid(q * V(.158, .055, .05), (.078, .058, .11)), ellipsoid(q * V(.163, .058, .15), (.092, .058, .085))], .009, 5, 2600); sl.v[:, 1] = np.maximum(sl.v[:, 1], .016); c.part('slipper', sl, 'fabric', lambda p: np.where(((np.sin(p[:, 0] * 130) > .72) | (np.sin(p[:, 2] * 130) > .72))[:, None], srgb('#a8434a'), srgb(SLIP)), shoew(sd))
    c.part('slsole', Geo(sl.v * V(1, 0, 1.02) + V(0, 1, 0) * np.clip(sl.v[:, 1:2] * .4, 0, .02), sl.f), 'leather', '#2c1a14', shoew(sd), ao=0)
    fl = [q * V(.155 + .066 * COS(t), .108 + .012 * S(t), -.03 + .075 * S(t)) for t in np.linspace(0, 2 * PI, 40)]; c.part('fleece', tube(fl, .017 + .003 * np.sin(np.arange(40) * 2.5), 9), 'fabric', '#e6d8b8', shoew(sd))
    sh, el, wr = J['upper_' + sd], J['fore_' + sd], J['hand_' + sd]; d = AD[sg]
    t_ = V(0, 0, 1); n = unit(np.cross(t_, d)); n = n if n[0] * sg < 0 else -n
    rng = np.random.default_rng(5)
    for i in range(34):
        a, u = rng.uniform(-2.2, 2.2), rng.uniform(.15, .85); r = .077 + .008 * S(u * PI * .8) - .03 * u; o = -n * COS(a) + t_ * S(a); q0 = lerp(el, wr, u) + o * (r - .002); c.part('armhair', tube([q0, q0 + o * .008 + d * .008, q0 + o * .008 + d * .022], [.0018, .0014, .0004], 4), 'hair', '#3d2820', armw(sd), ao=0)

# ------------------------------------------------ head
head = fuse([ellipsoid((0, 1.735, -.005), (.168, .178, .172)), ellipsoid((0, 1.62, .035), (.158, .105, .14)), ellipsoid((0, 1.555, .06), (.125, .062, .1)), *[ellipsoid((s * .1, 1.642, .095), (.062, .052, .055)) for s in (1, -1)], ellipsoid((0, 1.655, .195), (.045, .043, .05)), *[ellipsoid((s * .036, 1.643, .178), (.026, .023, .028)) for s in (1, -1)], capsule((0, 1.73, .155), (0, 1.67, .19), .022, .03),
    *[ellipsoid((s * .175, 1.685, -.015), (.022, .055, .038), rz(-s * .3)) for s in (1, -1)], *[ellipsoid((s * .172, 1.64, -.005), (.018, .022, .02)) for s in (1, -1)], capsule((-.075, 1.768, .14), (.075, 1.768, .14), .032), capsule((0, 1.46, -.03), (0, 1.6, -.01), .128, .115)], .0085, 5, 9000)
def hcol(p):
    col = np.tile(srgb(SK), (len(p), 1)); g = lambda x, y, z, r: np.exp(-(((np.abs(p[:, 0]) - x) ** 2 + (p[:, 1] - y) ** 2 + (p[:, 2] - z) ** 2) / r ** 2)); beard = sstep(1.665, 1.6, p[:, 1]) * sstep(-.04, .04, p[:, 2]) * sstep(1.49, 1.54, p[:, 1])
    for m, h in ((beard * .42, '#6a6a70'), (g(0, 1.65, .21, .06) * .9, '#cf5a44'), (g(.105, 1.645, .14, .05) * .55, '#d5674e'), (g(.066, 1.665, .16, .028) * .5, '#8f5a5e'), (g(.18, 1.7, 0, .05) * .4, '#d5674e')): col = lerp(col, srgb(h), np.clip(m, 0, 1)[:, None])
    return col
c.part('head', head, 'skin', hcol, headw, ao=.8); hb = BVHTree.FromPolygons([tuple(v) for v in head.v], head.f)
def on_face(x, y, off): h = hb.ray_cast(Vector((x, y, .6)), Vector((0, 0, -1))); return np.array(h[0]) + np.array(h[1]) * off if h[0] else V(x, y, .15)
def shell(cen, r, tilt, up=1, seg=26, rows=12):
    th = np.linspace(.02, PI / 2, rows); ph = np.linspace(0, 2 * PI, seg, endpoint=False); P = np.stack([np.outer(np.sin(th), np.cos(ph)), np.repeat(np.cos(th)[:, None], seg, 1) * up, np.outer(np.sin(th), np.sin(ph))], -1) * r; g = grid(P @ rx(tilt).T + cen, wrap=True); g.f = [q[::-1] if up > 0 else q for q in g.f]; return g
for sd, sg in (('L', 1), ('R', -1)):
    e = EYE * V(sg, 1, 1); th = np.linspace(.0001, PI, 22); ph = np.arange(30) / 30 * 2 * PI; ball = grid(np.stack([np.outer(np.sin(th), np.cos(ph)), np.outer(np.sin(th), np.sin(ph)), np.repeat(np.cos(th)[:, None], 30, 1)], -1) * .04 + e, wrap=True)
    def ec(p, e=e): a = np.arccos(np.clip((p - e)[:, 2] / .04, -1, 1)); col = np.tile(srgb('#f7ecd8'), (len(p), 1)); col[a < .46] = srgb('#2c1a10'); col[a < .39] = srgb('#7a4a22'); col[a < .22] = srgb('#0c0808'); return col
    c.part('eye', ball, 'eye', ec, rigid('eye_' + sd), ao=0); c.part('lid', shell(e, .0428, -.55), 'skin', '#c98b6c', rigid('lid_' + sd), ao=0); c.part('lid2', shell(e, .0424, .55, -1), 'skin', '#c98672', rigid('head'), ao=0)
    c.part('brow', fuse([capsule(on_face(sg * x, 1.768 + y, .006), on_face(sg * (x + .022), 1.768 + y2, .006), r, r2) for x, y, y2, r, r2 in ((.02, -.004, .004, .016, .0175), (.042, .004, .01, .0175, .0165), (.064, .01, .008, .0165, .014), (.086, .008, -.002, .014, .009))], .004, 1, 900), 'hair', HAIR, rigid('brow_' + sd), ao=0)
    mo = []
    for j, (dy, r) in enumerate(((0, .021), (-.016, .019), (.012, .014))): path = [on_face(sg * .008, 1.622 + dy, .012), on_face(sg * .045, 1.618 + dy, .02), on_face(sg * .09, 1.598 + dy * .9, .018), V(sg * .14, 1.583 + dy * .6, .155), V(sg * .178, 1.6 + dy * .3, .135), V(sg * .19, 1.632, .128), V(sg * .174, 1.645, .13)]; mo.append(tube(np.array([lerp(path[int(min(u, 5.999))], path[int(min(u, 5.999)) + 1], u - int(min(u, 5.999))) for u in np.linspace(0, 6, 26)]), r * np.interp(np.linspace(0, 1, 26), [0, .25, .6, .85, 1], [.8, 1.12, .8, .45, .25]), 10))
    c.part('stache', fuse(mo, .0045, 2, 3200), 'hair', lambda p: lerp(srgb('#1d1310'), srgb('#4d342a'), (.5 + .5 * np.sin(p[:, 1] * 420 + np.abs(p[:, 0]) * 90))[:, None]), rigid('head'), ao=.5)
rows = []
for y in np.linspace(1.592, 1.792, 26):  # horseshoe of hair hugging the back of the skull, sweeping over the ears
    am = 1.22 + .42 * float(sstep(1.738, 1.768, y)); row = []
    for a in np.linspace(-am, am, 72):
        d = V(S(a), 0, -COS(a)); h = hb.ray_cast(Vector(V(0, y, -.005) + d * .5), Vector(-d)); e = min(1, (y - 1.592) / .02, (1.792 - y) / .035, (am - abs(a)) / .12); row.append(np.array(h[0]) + d * (-.004 + .019 * math.sqrt(max(0, e)) + .0022 * S(y * 210 + 3 * S(a * 2.2)) * max(0, e)))
    rows.append(row)
g = grid(np.array(rows)); m = [g.v[list(f)] for f in g.f]
if np.mean([np.dot(np.cross(q[1] - q[0], q[2] - q[0]), q[0] * V(1, 0, 1)) for q in m]) < 0: g.f = [f[::-1] for f in g.f]
c.part('sidehair', g, 'hair', lambda p: lerp(srgb('#241713'), srgb('#4d3a32'), (.5 + .5 * np.sin(p[:, 1] * 210 + 3 * np.sin(np.arctan2(p[:, 0], -p[:, 2]) * 2.2)))[:, None]), rigid('head'), ao=.5)
for i in range(7):
    z = .06 - .03 * i; pts = []
    for t in np.linspace(-1.15, .95, 14): d = V(S(t), COS(t), z / .19); h = hb.ray_cast(Vector(V(0, 1.74, -.005) + d * .4), Vector(-unit(d))); pts.append(np.array(h[0]) + np.array(h[1]) * (.004 + .012 * max(0, S((t + 1.15) * 1.5)) * (.5 + .5 * S(i * 2.1))) if h[0] else pts[-1])
    c.part('combover', tube(pts, .0042 * np.interp(np.linspace(0, 1, 14), [0, .7, 1], [1, .9, .15]), 6), 'hair', HAIR, rigid('head'), ao=0)
def mouth(w, up, lo, curve, th, y0=1.572):
    n = 32; a = np.arange(n) / n * 2 * PI; ca, sa = np.cos(a), np.sin(a); rows = []
    for k, off in ((1, .0006), (.5, .007), (0, .002)): x = (w + th * k * .8) * ca; y = curve * ca ** 2 + np.where(sa > 0, up, lo) * sa + th * k * sa; rows.append([on_face(X, y0 + Y, off) for X, Y in zip(x, y)])
    for k in (.98, .66, .33, .01): rows.append([on_face(X, y0 + Y, .0015) for X, Y in zip(w * ca * k, curve * (ca * k) ** 2 + np.where(sa > 0, up, lo) * sa * k)])
    return np.array(rows)
N = mouth(.045, .001, .001, -.008, .009); K = {'open': mouth(.05, .02, .04, 0, .009), 'smile': mouth(.06, .004, .016, .012, .008), 'scared': mouth(.066, .012, .022, -.014, .009)}
def mcol(p):
    col = np.zeros((len(p), 3)); a = np.arange(32) / 32 * 2 * PI
    for r in range(7): col[r * 32:(r + 1) * 32] = srgb('#b5604e') if r < 3 else np.where(((np.sin(a) > .35) & (r < 5))[:, None], srgb('#efe3bd'), srgb('#3a0b12') if r < 6 else srgb('#9a3a3a'))
    return col
c.part('mouth', grid(N, wrap=True), 'lips', mcol, rigid('head'), keys={k: v.reshape(-1, 3) for k, v in K.items()}, ao=0)
c.build()

# ------------------------------------------------ clips
W = 2 * PI
def arm(swing, out=.3, bend=.4, twist=0, wrist=0): return dict(swing=swing, out=out, bend=bend, twist=twist, wrist=wrist)
def hold(at, f, n, pole=None): d = dict(at=at, f=f, n=n); d.update({} if pole is None else dict(pole=pole)); return d
def pulse(u, a, b, c_, d): return float(sstep(a, b, u) * (1 - sstep(c_, d, u)))
def bottle(at, f=(-.1, .05, 1), n=(-1, 0, 0), pole=(1, -.5, -.6)): return hold(at, f, n, pole)  # left hand, thumb up: the bottle stands upright
ST = dict(footL=(.17, 0, .02, 0, .3), footR=(-.17, 0, -.02, 0, -.3))
def gait(u, S_, duty, lift, bob, lean, sw, bend, sway, yaw, roll, strike=.3, off_=.6, crouch=.02, out=.38):
    c1 = COS(W * u - W * duty * .5); t = COS(W * u); fl, fr = c.step(u % 1, S_, duty, lift, .12, strike, off_, .22), c.step((u + .5) % 1, S_, duty, lift, .12, strike, off_, .22); fr = (-fr[0],) + fr[1:4] + (-fr[4],)
    return dict(hips=(sway * c1, -crouch + bob * COS(2 * (W * u - W * duty / 2)), 0), hipsR=(lean * .3, -yaw * t, -roll * c1), chest=(lean, yaw * .9 * t, roll * .7 * c1), head=(lean * .2, .04 * t, -.03 * c1), footL=fl, footR=fr, L=arm(-sw * t, out, bend + .25 * max(0, -t), .3), R=arm(sw * t, out, bend + .25 * max(0, t), .3), curl=(.45, .45))
def sit(u):
    b = S(W * u); i = .5 + .5 * b; n = .06 * S(W * u + 1.2); return c.pose(hips=(0, -.2, -.02), hipsR=(-.28, 0, 0), chest=(-.3 - .035 * i, 0, .03), head=(-.5 - .1 * i, .12, .2 + n), footL=(.2, .0, .5, -.1, .28), footR=(-.2, .02, .56, -.35, -.35), kneeL=(.5, 1, .6), kneeR=(-.5, 1, .6), L=bottle((.43, .78, .3), (-.05, -.05, 1)), R=hold((-.08, 1.03 + .012 * i, .37 + .014 * i), (.95, -.15, .15), (0, -.25, -1), (-1, -.3, -.3)), curl=(.8, .25))
def idle(u):
    b = S(W * u * 2); s = S(W * u); return c.pose(hips=(.055 * s, -.02 + .003 * b, 0), hipsR=(-.03, .04 * s, .07 * s), chest=(.02 + .05 * S(W * u + 1), .05 * s, -.09 * s), head=(.12 + .08 * S(W * u + 2), .4 * S(W * u + .6), .13 * S(W * u + 1.4)), **ST, L=bottle((.37 + .01 * s, 1.03 + .01 * b, .33)), R=hold((-.36, 1.0, .1), (.7, -.4, .35), (.5, .2, -.8), (-1, -.1, -.7)), curl=(.8, .5))
def walk(u):  # a drinker's roll: the weight arrives late and the head arrives later
    g = gait(u, .5, .62, .06, .02, .09, .45, .35, .085, .16, .15); t = COS(W * u); g['chest'] = (.09 + .04 * S(2 * W * u), .15 * t, .16 * COS(W * u - 1.9)); g['head'] = (.16 + .05 * S(2 * W * u + .5), .08 * t, .2 * COS(W * u - 2.7)); g['L'] = bottle((.43, .99 + .02 * S(2 * W * u), .27 - .05 * t), (.05, -.12, 1)); g['curl'] = (.8, .4); return c.pose(**g)
def stomp(u):
    g = gait(u, .6, .58, .13, .026, .16, .62, .95, .05, .18, .09, strike=.45, off_=.6); g['head'] = (.0, .5 * S(W * u), 0); g['L'] = bottle((.42, 1.08 + .03 * S(2 * W * u), .33 - .05 * COS(W * u))); g['curl'] = (.85, .95); return c.pose(**g)
def chase(u):
    g = gait(u, .74, .42, .17, .045, .36, 0, 0, .05, .16, .1, strike=.2, off_=.85, crouch=.05); t = COS(W * u); w = S(W * u * 2) * .05; g['head'] = (-.12, 0, .06 * t); g['L'] = bottle((.5, 1.36 + w, .36 - .05 * t), (.15, .15, 1), (-1, 0, .15), (1, -.7, -.3)); g['R'] = hold((-.24, 1.42 - w - .05 * t, .62 + .09 * t), (-.05, .55, .8), (.1, -.7, .7), (-1, -.6, -.2)); q = .3 + .3 * max(0, S(W * u * 2)); g['curl'] = (.85, q); return c.pose(**g)
def wheeze(u):
    b = S(W * u * 2); return c.pose(hips=(0, -.13 + .012 * b, -.12), hipsR=(.35, 0, 0), chest=(.72 + .07 * b, .04 * S(W * u), 0), head=(.12 - .12 * b, .1 * S(W * u), 0), clav=(.12 + .08 * b, .12 + .08 * b), footL=(.2, 0, .05, 0, .3), footR=(-.2, 0, .02, 0, -.3), kneeL=(.4, 0, 1), kneeR=(-.4, 0, 1), L=bottle((.3, .74, .33), (-.05, -.2, 1), (-1, 0, 0), (1, .1, -.4)), R=hold((-.21, .57, .22), (.2, -.7, .5), (0, -.5, -1), (-1, .1, -.4)), curl=(.85, .3))
def look(u):  # hand shading his eyes, scanning
    s = S(W * u); return c.pose(hips=(.05 * s, -.03, .02), hipsR=(.03, .12 * s, 0), chest=(.13, .34 * s, -.05 * s), head=(.08, .75 * s, .05), clav=(.0, .22), footL=(.18, 0, .05, 0, .3), footR=(-.18, 0, -.05, .15, -.3), L=bottle((.4, 1.03, .3)), R=hold(ry(.34 * s) @ V(-.09 + .1 * s, 1.80, .25), ry(.5 * s) @ V(.95, .12, .15), (0, -1, .1), (-1, -.4, .1)), curl=(.8, .05))
def check(u):  # yanks the doors, peers in, sniffs left and right
    s = S(W * u); q = S(W * 3 * u); return c.pose(hips=(.04 * s, -.09, -.12), hipsR=(.25, .08 * s, 0), chest=(.42 + .03 * q, .14 * s, 0), head=(.02 + .05 * q, .38 * s, .08 * s), clav=(.15, .15), footL=(.2, 0, .08, 0, .25), footR=(-.2, 0, -.1, .3, -.25), kneeL=(.3, 0, 1), kneeR=(-.3, 0, 1), L=bottle((.46, 1.08, .3)), R=hold((-.35, 1.33, .38), (-.1, .8, .5), (.2, -.4, 1), (-1, -.4, -.3)), curl=(.85, .35))
def gasp(u):
    k = float(sstep(0, .22, u)); j = .012 * S(u * W * 9) * k; hop = .07 * S(PI * min(1, u / .3)) if u < .3 else 0; return c.pose(hips=(0, -.01 + hop, -.05 * k), hipsR=(-.1 * k, 0, 0), chest=(-.24 * k, j, 0), head=(-.02 * k, j * 2, 0), clav=(.35 * k, .35 * k), footL=(.2, hop, .02, hop * 5, .3), footR=(-.2, hop, -.02, hop * 5, -.3), L=bottle(lerp(V(.42, 1.05, .3), V(.56, 1.42, .3), k), (.2, .2, 1), (-1, 0, .2), (1, -.6, -.2)), R=hold(lerp(V(-.4, .95, .2), V(-.16, 1.42 + j, .75), k), lerp(V(0, -1, .2), V(.12, .02, 1), k), DOWN, (-1, -.6, -.2)), curl=(.85, .95 * k))
def tantrum(u):
    a = W * u; l, r = max(0, S(a)), max(0, -S(a)); p = S(2 * a); return c.pose(hips=(-.05 * S(a), -.03 + .03 * abs(S(a)), 0), hipsR=(0, 0, .09 * S(a)), chest=(.03 + .08 * p, .12 * S(a), -.07 * S(a)), head=(-.12 + .08 * p, .12 * COS(3 * a), .08 * S(a)), clav=(.4, .4), footL=(.16, .22 * l, .08 * l, .25 * l, .3), footR=(-.16, .22 * r, .08 * r, .25 * r, -.3), kneeL=(.35, 0, 1), kneeR=(-.35, 0, 1), L=bottle((.45, 1.6 + .08 * p, .3), (0, .25, 1), (-1, 0, 0), (1, -.2, -.2)), R=hold((-.36, 1.78 - .1 * p, .2), (.15, 1, .1), (0, 0, 1), (-1, -.2, .1)), curl=(1, 1))
def smug(u):
    b = S(W * u * 2); t = max(0, S(W * u * 4)); return c.pose(hips=(.04, -.012, 0), hipsR=(-.05, 0, .05), chest=(-.12 - .02 * b, .04 * S(W * u), -.05), head=(-.1, .1 * S(W * u), .1 * S(W * u)), clav=(.1, .1), footL=(.16, 0, .0, 0, .3), footR=(-.2, 0, .1, -.32 * t, -.4), L=bottle((.34, 1.33 + .03 * b, .42), (-.2, .1, 1), (-1, 0, -.2)), R=hold((-.36, 1.0, .1), (.7, -.4, .35), (.5, .2, -.8), (-1, -.1, -.7)), curl=(.85, .5))
def drink(u):  # head back, bottle up, one long swallow, then a wobble
    k = pulse(u, .04, .3, .66, .92); g = .02 * S(u * W * 5) * k; t_ = unit(V(-.3, -.12 - g * 4, -.95)); f = unit(V(-1, .1, .25)); f = unit(f - t_ * np.dot(f, t_)); s = S(W * u)
    return c.pose(hips=(.04 * s, -.02, .03 * k), hipsR=(-.05 * k, 0, .05 * s), chest=(-.12 * k, .04 * s, -.06 * s), head=(.1 - .5 * k, .05 * s, .1 * s * (1 - k)), clav=(.2 * k, 0), **ST, L=hold(lerp(V(.37, 1.03, .33), V(.07, 1.66 + g, .335), k), lerp(V(-.1, .05, 1), f, k), lerp(V(-1, 0, 0), np.cross(f, t_), k), (.75, -1, .1)), R=arm(-.05 + .1 * s, .32, .4), curl=(.8, .4))
def strike(u):  # the arm goes back, hangs there, comes down. The screen is black before it lands (see CaughtScene.ts)
    w = pulse(u, 0, .32, .38, .58); d = pulse(u, .38, .58, .7, 1); rest = V(-.4, 1.05, .2); at = rest + (V(-.44, 1.8, -.02) - rest) * w + (V(-.1, 1.1, .68) - rest) * d
    f = lerp(lerp(V(.1, -.3, 1), V(.15, 1, .25), w), V(.25, -.35, .9), d); n = lerp(lerp(V(1, 0, 0), V(.3, -.25, 1), w), V(.3, -.92, -.3), d)
    return c.pose(hips=(0, -.03 - .05 * d, -.05 * w + .1 * d), hipsR=(.06 * d, -.15 * w + .15 * d, 0), chest=(-.1 * w + .34 * d, -.38 * w + .36 * d, 0), head=(.12 + .1 * d, -.05 * w, 0), clav=(.1, .25 * w), footL=(.19, 0, .14, 0, .25), footR=(-.19, 0, -.12, .2 * d, -.3), L=bottle((.42, 1.06, .28)), R=hold(at, f, n, (-1, -.35, -.3)), curl=(.85, 1))
CL = dict(strike=(1.0, strike), drink=(1.95, drink), sit=(3.9, sit), idle=(5, idle), walk=(1.05, walk), stomp=(.95, stomp), chase=(.62, chase), wheeze=(2.0, wheeze), look=(3.2, look), check=(2.7, check), gasp=(.9, gasp, False), tantrum=(.6, tantrum), smug=(3.2, smug))
only = [a[5:].split(',') for a in sys.argv if a.startswith('only=')]
for n, d in CL.items():
    if not only or n in only[0]: c.bake(n, *d)
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); tag = ([a[4:] for a in sys.argv if a.startswith('tag=')] or ['h'])[0]
for a in sys.argv:
    if a.startswith('shot='):
        for i, q in enumerate(a[5:].split(',')): q = q.split(':'); n, u, y, d, l = q + ['.6', '3.4', '1.0'][len(q) - 2:]; c.render(os.path.join(out, 'art', 'preview', f'{tag}_{i:02d}_{n}.png'), n, float(u), float(y), float(d), look=float(l))
if 'export' in sys.argv: c.export(os.path.join(out, 'public', 'models', 'harold.glb'))
