"""Dottie: 1950s housewife. Victory rolls, polka-dot dress, rubber gloves, enormous eyes."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
S, COS, PI = math.sin, math.cos, math.pi
c = Humanoid('Dottie'); SK, HAIR, DRESS, APRON, GLOVE, SHOE, RED, WHITE = '#f0bd98', '#8f3216', '#ffffff', '#fbf3e2', '#f2bf2c', '#b3231f', '#cf2f26', '#fbf6ea'

# ------------------------------------------------ skeleton
AD = {1: unit(V(S(.62), -COS(.62), 0)), -1: unit(V(-S(.62), -COS(.62), 0))}
c.bone('root', (0, 0, 0), (0, .2, 0)); c.bone('prop', (0, 0, 0), (0, .3, 0), 'root'); c.bone('hips', (0, .86, 0), (0, .95, 0), 'root'); c.bone('spine', (0, .95, 0), (0, 1.04, 0), 'hips'); c.bone('chest', (0, 1.04, 0), (0, 1.17, 0), 'spine'); c.bone('neck', (0, 1.185, -.012), (0, 1.27, 0), 'chest'); c.bone('head', (0, 1.27, 0), (0, 1.6, 0), 'neck')
EYE = V(.0605, 1.437, .11)
c.bone('bun', (0, 1.44, -.13), (0, 1.36, -.2), 'head'); c.bone('jaw', (0, 1.36, .05), (0, 1.33, .13), 'head')
for sd, sg in (('L', 1), ('R', -1)):
    sh = V(sg * .135, 1.135, -.005); el = sh + AD[sg] * .235; wr = el + AD[sg] * .215
    c.bone('clav_' + sd, (sg * .03, 1.14, 0), sh, 'chest'); c.bone('delt_' + sd, sh, sh + AD[sg] * .06, 'clav_' + sd); c.bone('upper_' + sd, sh, el, 'clav_' + sd); c.bone('fore_' + sd, el, wr, 'upper_' + sd); c.bone('hand_' + sd, wr, wr + AD[sg] * .08, 'fore_' + sd); c.bone('fingers_' + sd, wr + AD[sg] * .085, wr + AD[sg] * .16, 'hand_' + sd)
    c.bone('thigh_' + sd, (sg * .075, .83, 0), (sg * .075, .455, .004), 'hips'); c.bone('shin_' + sd, (sg * .075, .455, .004), (sg * .075, .085, -.015), 'thigh_' + sd); c.bone('foot_' + sd, (sg * .075, .085, -.015), (sg * .075, .03, .085), 'shin_' + sd); c.bone('toe_' + sd, (sg * .075, .03, .085), (sg * .075, .025, .14), 'foot_' + sd)
    e = EYE * V(sg, 1, 1)
    for n in ('eye_', 'lid_'): c.bone(n + sd, e, e + V(0, 0, .06), 'head')
    c.bone('brow_' + sd, (sg * .066, 1.52, .13), (sg * .066, 1.55, .13), 'head')
NS = 10; WAIST, KNEE = .935, .69
for k in range(NS):
    a = k / NS * 2 * PI; d = V(S(a), 0, COS(a)); c.bone(f'sk{k}', d * .1 + V(0, WAIST, 0), d * .215 + V(0, KNEE, 0), 'hips'); c.bone(f'sl{k}', d * .215 + V(0, KNEE, 0), d * .32 + V(0, .45, 0), f'sk{k}')
c.rest(); c.grip = (.085, .03); c.ball, c.heel = .085, .05; c.headdrop = .034

# ------------------------------------------------ weights
def spine(p):  # the top corners of the bodice ride on the collarbones
    w = chain(p, [(0, .86, 0), (0, .95, 0), (0, 1.04, 0), (0, 1.2, 0)], ['hips', 'spine', 'chest'], [0, .05, .06])
    for sd, sg in (('L', 1), ('R', -1)): w = mix(w, {'clav_' + sd: np.ones(len(p))}, sstep(.045, .125, p[:, 0] * sg) * sstep(1.03, 1.14, p[:, 1]) * .9)
    return w
neck = lambda p: chain(p, [(0, 1.05, 0), (0, 1.2, -.01), (0, 1.285, .0), (0, 1.6, 0)], ['chest', 'neck', 'head'], [0, .035, .035])
def armw(sd):
    J = c.J; return lambda p: chain(p, [J['clav_' + sd], J['upper_' + sd], J['fore_' + sd], J['hand_' + sd], J['fingers_' + sd], c.bones['fingers_' + sd][1]], ['clav_' + sd, 'upper_' + sd, 'fore_' + sd, 'hand_' + sd, 'hand_' + sd], [0, .05, .045, .025, .02])
def legw(sd):
    J = c.J; return lambda p: chain(p, [J['thigh_' + sd], J['shin_' + sd], J['foot_' + sd], c.bones['toe_' + sd][1]], ['thigh_' + sd, 'shin_' + sd, 'foot_' + sd], [0, .06, .03])
def shoew(sd): return lambda p: mix({'foot_' + sd: np.ones(len(p))}, {'toe_' + sd: np.ones(len(p))}, sstep(.055, .11, p[:, 2]))
def skirtw(p):
    a = np.arctan2(p[:, 0], p[:, 2]) % (2 * PI) / (2 * PI) * NS; k = np.floor(a).astype(int) % NS; f = a - np.floor(a); f = f * f * (3 - 2 * f); top = sstep(WAIST - .005, WAIST - .1, p[:, 1]); low = sstep(KNEE + .07, KNEE - .07, p[:, 1]); out = {'hips': 1 - top}
    for i in range(NS): w = np.where(k == i, 1 - f, 0) + np.where((k + 1) % NS == i, f, 0); out[f'sk{i}'] = w * top * (1 - low); out[f'sl{i}'] = w * top * low
    return out

# ------------------------------------------------ head
head = fuse([ellipsoid((0, 1.447, -.012), (.155, .165, .152)), ellipsoid((0, 1.372, .03), (.104, .098, .1)), ellipsoid((0, 1.305, .082), (.036, .028, .03)), *[ellipsoid((s * .066, 1.363, .078), (.04, .035, .038)) for s in (1, -1)],
    *[ellipsoid((s * .152, 1.41, -.012), (.02, .042, .028), rz(-s * .25)) for s in (1, -1)], capsule((0, 1.42, .132), (0, 1.391, .158), .009, .0145), *[ellipsoid((s * .0115, 1.386, .15), .0095) for s in (1, -1)],
    capsule((0, 1.12, -.015), (0, 1.3, -.004), .046, .04), ellipsoid((0, 1.13, -.01), (.1, .035, .06))], .0065, 5, 9000)
def skin(p):
    col = np.tile(srgb(SK), (len(p), 1)); blush = np.exp(-((np.abs(p[:, 0]) - .082) ** 2 / .0011 + (p[:, 1] - 1.36) ** 2 / .0006)) * (p[:, 2] > .05); nose = np.exp(-((p - V(0, 1.386, .17)) ** 2).sum(1) / .0004) * .5
    lid = np.exp(-((np.abs(p[:, 0]) - .062) ** 2 / .0022 + (p[:, 1] - 1.495) ** 2 / .0005)) * (p[:, 2] > .07) * .55
    for m, h in ((blush * .75, '#e0604f'), (nose, '#e58468'), (lid, '#7fa9a6')): col = lerp(col, srgb(h), m[:, None])
    return col
c.part('head', head, 'skin', skin, neck, ao=.8)
hb = BVHTree.FromPolygons([tuple(v) for v in head.v], head.f)
def on_face(x, y, off):
    h = hb.ray_cast(Vector((x, y, .5)), Vector((0, 0, -1))); return np.array(h[0]) + np.array(h[1]) * off if h[0] else V(x, y, .1)
def sphere_z(cen, r, rings=22, seg=32, a1=PI):  # pole on +z so iris rings are clean
    th = np.linspace(.0001, a1, rings); ph = np.arange(seg) / seg * 2 * PI
    return grid(np.stack([np.outer(np.sin(th), np.cos(ph)), np.outer(np.sin(th), np.sin(ph)), np.repeat(np.cos(th)[:, None], seg, 1)], -1) * r + cen, wrap=True)
def eyecol(cen, iris='#2f8b7d'):
    def f(p):
        q = p - cen; a = np.arccos(np.clip(q[:, 2] / np.linalg.norm(q, axis=1), -1, 1)); col = np.tile(srgb('#fffaf0'), (len(p), 1)); I, D = srgb(iris), srgb('#0f3a3a')
        col[a < .62] = D; m = a < .55; col[m] = lerp(I * 1.35, I, ((a[m]) / .55)[:, None]); col[a < .3] = srgb('#120d10'); return col
    return f
LT = -.8  # how far the upper lid is rolled back at rest
def lidshell(cen, r, tilt, up=1, seg=26, rows=12):
    th = np.linspace(.02, PI / 2, rows); ph = np.linspace(0, 2 * PI, seg, endpoint=False); P = np.stack([np.outer(np.sin(th), np.cos(ph)), np.repeat(np.cos(th)[:, None], seg, 1) * up, np.outer(np.sin(th), np.sin(ph))], -1) * r
    g = grid(P @ rx(tilt).T + cen, wrap=True); g.f = [q[::-1] if up > 0 else q for q in g.f]; return g
for sd, sg in (('L', 1), ('R', -1)):
    e = EYE * V(sg, 1, 1); c.part('eye', sphere_z(e, .0465), 'eye', eyecol(e), rigid('eye_' + sd), ao=0)
    c.part('lid', lidshell(e, .0492, LT), 'skin', '#dba184', rigid('lid_' + sd), ao=0); c.part('lid2', lidshell(e, .0486, .7, -1), 'skin', SK, rigid('head'), ao=0)
    rim = [e + rx(LT) @ (V(COS(t), 0, S(t)) * .05) for t in np.linspace(-.1, PI + .1, 24)]; c.part('lash', tube(rim, .0042, 8), 'hair', '#1c1010', rigid('lid_' + sd), ao=0)
    for i, t in enumerate((.12, .34, .58)): a = t if sg > 0 else PI - t; o = V(COS(a), 0, S(a)); q = e + rx(LT) @ (o * .0496); c.part('lash2', tube([q, q + rx(LT) @ (o * .014 + V(0, .006, 0)), q + rx(LT) @ (o * .024 + V(sg * .004, .018, 0))], [.0036, .0026, .0006], 6), 'hair', '#1c1010', rigid('lid_' + sd), ao=0)
    bx = np.linspace(-1, 1, 12); c.part('brow', tube([on_face(sg * (.066 + .037 * t), 1.522 + .013 * (1 - (t + .05) ** 2), .004) for t in bx], .0078 * (1 - .75 * ((bx + 1) / 2) ** 2), 8), 'hair', '#6b2410', rigid('brow_' + sd), ao=0)
def mouth(w, up, lo, curve, th, y0=1.332):
    n = 36; a = np.arange(n) / n * 2 * PI; ca, sa = np.cos(a), np.sin(a); bow = .0028 * np.cos(ca * 4.6) * (sa > 0); rows = []
    for k, off in ((1, .0006), (.55, .0062), (0, .0022)): W = w + th * k * .8; x = W * ca; y = curve * ca ** 2 + np.where(sa > 0, up, lo) * sa * 1.0 + th * k * sa * np.where(sa > 0, .9, 1.15) + bow * k; rows.append([on_face(X, y0 + Y, off) for X, Y in zip(x, y)])
    for k in (.98, .66, .33, .01): x = w * ca * k; y = curve * (ca * k) ** 2 + np.where(sa > 0, up, lo) * sa * k; rows.append([on_face(X, y0 + Y, .0014) for X, Y in zip(x, y)])
    return np.array(rows)
N = mouth(.026, .0006, .0006, .004, .0085); K = {'open': mouth(.024, .016, .03, .0, .008), 'smile': mouth(.043, .004, .02, .014, .0075), 'scared': mouth(.036, .009, .013, -.011, .0065)}
def mcol(p):
    col = np.zeros((len(p), 3)); n = 36; a = np.arange(n) / n * 2 * PI
    for r in range(7): col[r * n:(r + 1) * n] = srgb('#c4242b') if r < 3 else np.where(((np.sin(a) > .3) & (r < 5))[:, None], srgb('#fff8ea'), srgb('#3a0b12') if r < 6 else srgb('#8a2a30'))
    return col
mg = grid(N, wrap=True); c.part('mouth', mg, 'lips', mcol, rigid('head'), keys={k: v.reshape(-1, 3) for k, v in K.items()}, ao=0)

# ------------------------------------------------ hair
def ring(cen, r, t, R=np.eye(3), a0=0, a1=2 * PI, n=22, taper=1): return tube([np.asarray(cen, float) + R @ (V(COS(a), S(a), 0) * lerp(r, r * taper, i / (n - 1))) for i, a in enumerate(np.linspace(a0, a1, n))], np.linspace(t, t * taper, n), 14)
hair = [ellipsoid((0, 1.478, -.036), (.171, .165, .158)), ellipsoid((0, 1.4, -.075), (.15, .13, .1))]
for s in (1, -1):
    R = ry(s * .38) @ rx(-.3); hair += [ring((s * .066, 1.612, .058), .036, .031, R, PI / 2 - s * .4, PI / 2 - s * 6.4, taper=.62), capsule((s * .115, 1.575, .03), (s * .06, 1.6, -.05), .045, .05)]
    hair += [capsule((s * .025, 1.582, .098), (s * .138, 1.505, .052), .03, .03), capsule((s * .155, 1.5, .02), (s * .168, 1.415, -.02), .03, .034), ring((s * .163, 1.375, -.018), .02, .022, ry(s * PI / 2), 0, s * 5.5, taper=.7)]
bunp = [ellipsoid((0, 1.375, -.175), (.082, .072, .066)), ring((0, 1.375, -.205), .046, .027, rx(.15), 0, 7.5, n=30, taper=.55)]
def haircol(k0):
    def f(p):
        a = np.arctan2(p[:, 0], -p[:, 2] + .02); s = .5 + .5 * np.sin(a * 46 + np.sin(p[:, 1] * 60) * 1.6 + p[:, 1] * 30); s2 = .5 + .5 * np.sin(a * 17 + p[:, 1] * 45); return lerp(srgb('#5e1c0c'), srgb('#b5461f'), (.35 * s + .5 * s2)[:, None])
    return f
c.part('hair', fuse(hair, .0062, 3, 11000), 'hair', haircol(0), rigid('head')); c.part('bun', fuse(bunp, .006, 2, 4500), 'hair', haircol(1), lambda p: mix({'head': np.ones(len(p))}, {'bun': np.ones(len(p))}, sstep(-.13, -.18, p[:, 2])))
band = []; T = np.linspace(0, 2 * PI, 60)
for t in T: d = unit(V(COS(t) * 1.0, S(t) * COS(.42), S(t) * S(.42))); band.append((V(0, 1.462, -.03) + d * V(.177, .177, .165), d))
rowsb = [[p + unit(np.cross(d, unit(V(-S(t), COS(t) * COS(.42), COS(t) * S(.42))))) * w * (.02 + .006 * S(t)) + d * h for (p, d), t in zip(band, T)] for w, h in ((-1.05, -.012), (-.95, .003), (-.4, .0075), (0, .0045), (.4, .0075), (.95, .003), (1.05, -.012))]
c.part('band', grid(np.array(rowsb)[::-1]), 'fabric', RED, rigid('head'), ao=.6)
KN = V(0, 1.462, -.03) + unit(V(0, COS(.42), S(.42))) * V(0, .19, .2); bow = [ellipsoid(KN + V(0, .012, 0), (.022, .024, .02))]
for s in (1, -1): bow += [ellipsoid(KN + V(s * .052, .032, .0), (.042, .026, .015), rz(s * .5)), tube([KN, KN + V(s * .03, .0, .022), KN + V(s * .055, -.012, .034)], [.009, .014, .004], 8, squash=(.5, 1.3))]
c.part('bow', fuse(bow, .005, 3, 2200), 'fabric', RED, rigid('head'))
for s in (1, -1): c.part('ear', ellipsoid((s * .163, 1.352, .008), .0125), 'eye', '#fff3dc', rigid('head'), ao=0)

# ------------------------------------------------ dress
BOD = [(.925, .1, .083), (.95, .099, .082), (1.0, .113, .094), (1.06, .132, .112, 0, .008), (1.1, .134, .11, 0, .006), (1.14, .132, .088), (1.17, .1, .068, 0, -.008), (1.19, .062, .054, 0, -.01)]
def dress_uv(g, sx, sy): g.uv = np.c_[g.uv[:, 0] * sx, (g.v[:, 1]) * sy]; return g
c.part('bodice', dress_uv(lathe(interp_profile(BOD, 26), 48), 8, 9), 'dress', DRESS, spine, ao=.4)
SKP = [(.94, .1, .084), (.915, .116, .1), (.85, .165, .148), (.75, .213, .197), (.62, .262, .248), (.5, .3, .287), (.44, .315, .303)]
def folds(n, amp, ph=0):
    def f(a, t, P): t = np.clip((.94 - P[..., 1]) / .5, 0, 1); k = 1 + amp * t ** .8 * (np.cos(a * n + ph + np.sin(a * 2) * .7) + .35 * np.cos(a * n * 2 + 1)); Q = P.copy(); Q[..., 0] *= k; Q[..., 2] *= k; return Q
    return f
c.part('skirt', dress_uv(lathe(interp_profile(SKP, 34), 144, warp=folds(12, .055)), 14, 8), 'dress', DRESS, skirtw)
c.part('hem', lathe([(y, a, b) for y, a, b in ((.452, .315, .303), (.432, .319, .307), (.43, .312, .3), (.445, .306, .294))], 144, warp=lambda a, t, P: folds(12, .055)(a, np.ones_like(t), P)), 'fabric', RED, skirtw)
PET = [(.8, .16, .15), (.6, .235, .222), (.47, .285, .272), (.408, .305, .292)]; c.part('petti', lathe(interp_profile(PET, 14), 160, warp=folds(30, .045)), 'fabric', WHITE, skirtw)
c.part('collar', join(*[lathe(interp_profile([(1.196, .056, .05, 0, -.008), (1.192, .075, .066, 0, -.004), (1.17, .108, .085, 0, .0), (1.158, .115, .094, 0, .002), (1.154, .11, .09, 0, .002)], 10), 26, a, b) for a, b in ((.1, 2.9), (-2.9, -.1))]), 'fabric', WHITE, spine)
c.part('brooch', ellipsoid((0, 1.168, .083), (.013, .015, .008)), 'rubber', RED, spine, ao=0)
for sd, sg in (('L', 1), ('R', -1)):
    J = c.J['upper_' + sd]; d = AD[sg]; pr = [(-.09, .012), (-.08, .034), (-.055, .054), (-.02, .07), (.02, .083), (.06, .083), (.095, .066), (.11, .053), (.12, .055), (.125, .049)]
    g = lathe(interp_profile([(-y, r, r) for y, r in pr], 30), 40, warp=lambda a, t, P: P * np.stack([1 + .045 * np.cos(a * 9 + 0 * t), np.ones_like(a * t), 1 + .045 * np.cos(a * 9 + 0 * t)], -1)); B = basis(-d, FWD) @ basis(UP, FWD).T; g = place(g, B, J); t = np.minimum(0, (g.v - J) @ d); g.v = g.v + np.outer(t, V(sg, .3, 0) - d); g.uv = np.c_[g.uv[:, 0] * 5, g.uv[:, 1] * 9]
    c.part('sleeve', g, 'dress', DRESS, lambda p, sd=sd: shoulder({'clav_' + sd: np.ones(len(p))}, {'upper_' + sd: np.ones(len(p))}, sd, sstep(-.07, .07, (p - c.J['upper_' + sd]) @ AD[1 if sd == 'L' else -1])), ao=.5)
    c.part('cuff', place(lathe([(-.112, .056, .056), (-.114, .06, .06), (-.13, .06, .06), (-.133, .05, .05)], 30), B, J), 'fabric', WHITE, rigid('upper_' + sd))
# apron sits a few millimetres proud of the dress and shares its weights
off = lambda prof, o: [(p[0], p[1] + o, p[2] + o) + tuple(p[3:]) for p in prof]
AP = interp_profile(SKP, 34)[1:30]; c.part('apron', lathe(off(AP, .008), 70, -1.02, 1.02, warp=folds(12, .055)), 'fabric', APRON, skirtw)
def ruffle(a, t, P): Q = folds(12, .055)(a, t, P); k = 1 + .035 * t * np.cos(a * 34); Q[..., 0] *= k; Q[..., 2] *= k; return Q
c.part('ruffle', lathe(off([(.533, .291, .277), (.52, .295, .281), (.505, .303, .289), (.487, .31, .296)], .02), 170, -1.02, 1.02, warp=ruffle), 'fabric', RED, skirtw)
c.part('pocket', lathe(off(interp_profile(SKP, 34)[11:19], .015), 16, .28, .68, warp=folds(12, .055)), 'fabric', '#f0dcb4', skirtw); c.part('pockettrim', lathe(off(interp_profile(SKP, 34)[10:12], .0185), 16, .27, .69, warp=folds(12, .055)), 'fabric', RED, skirtw)
c.part('bib', lathe([(y, a + .007, b + .008, 0, z) for y, a, b, _, z in interp_profile(BOD, 26)[1:17]], 22, -.62, .62), 'fabric', APRON, spine); c.part('bibtrim', lathe([(y, a + .0095, b + .0105, 0, z) for y, a, b, _, z in interp_profile(BOD, 26)[15:18]], 22, -.65, .65), 'fabric', RED, spine)
c.part('belt', lathe([(.918, .108, .093), (.92, .1105, .096), (.932, .1085, .0935), (.946, .109, .0935), (.955, .107, .091)], 48), 'fabric', APRON, lambda p: {'hips': np.ones(len(p))})
BW = V(0, .935, -.098); b2 = [ellipsoid(BW, (.018, .02, .014))]
for s in (1, -1): b2 += [ellipsoid(BW + V(s * .055, .018, -.012), (.05, .032, .015), rz(s * .35) @ ry(s * .3)), tube([BW, BW + V(s * .025, -.06, -.035), BW + V(s * .05, -.15, -.07)], [.012, .022, .026], 10, squash=(.25, 1))]
c.part('apronbow', fuse(b2, .005, 3, 2600), 'fabric', APRON, lambda p: {'hips': np.ones(len(p))})

# ------------------------------------------------ limbs
def hand(sg, wr, d, scale=1, fat=1):
    """Four-fingered cartoon hand. Local axes: f = fingers, n = palm, t = thumb side."""
    f = d; t = V(0, 0, 1); n = unit(np.cross(t, f)); n = n if n[0] * sg < 0 else -n; P = lambda a, b, e: wr + (f * a + n * b + t * e) * scale; g = [capsule(P(-.01, 0, 0), P(.03, 0, 0), .026 * scale, .031 * scale), ellipsoid(P(.055, .002, 0), np.array((.04, .02, .038)) * scale, np.stack([f, n, t], 1))]
    for i, e in enumerate((.028, .009, -.0105, -.0285)): L = (.05, .057, .052, .04)[i]; g += [capsule(P(.082, .002, e), P(.082 + L * .55, .008, e * 1.12), .0118 * scale * fat), capsule(P(.082 + L * .55, .008, e * 1.12), P(.082 + L, .024, e * 1.12), .0115 * scale * fat, .0098 * scale * fat)]
    g += [capsule(P(.025, .008, .026), P(.052, .02, .05), .0145 * scale * fat, .013 * scale * fat), capsule(P(.052, .02, .05), P(.08, .03, .054), .0128 * scale * fat, .0108 * scale * fat)]; return g
def handw(sd, base, reach):
    d = AD[1 if sd == 'L' else -1] if base is None else base; return lambda p: mix(armw_(sd)(p), {'fingers_' + sd: np.ones(len(p))}, sstep(-.012, .018, (p - c.J['fingers_' + sd]) @ d) * (p[:, 2] < reach))
armw_ = armw
for sd, sg in (('L', 1), ('R', -1)):
    J = c.J; d = AD[sg]; sh, el, wr = J['upper_' + sd], J['fore_' + sd], J['hand_' + sd]
    c.part('arm', tube([lerp(sh, el, t) for t in np.linspace(.1, 1, 14)] + [lerp(el, wr, t) for t in np.linspace(.08, .8, 10)], [.041 - .004 * t + .003 * S(t * PI) for t in np.linspace(0, 1, 14)] + [.038 - .008 * t for t in np.linspace(0, 1, 10)], 18), 'skin', SK, armw(sd))
    gl = fuse([tube([lerp(el, wr, t) for t in np.linspace(.42, 1.02, 10)], np.linspace(.041, .03, 10), 18), *hand(sg, wr, d, 1.0, 1.12)], .0048, 3, 5200); c.part('glove', gl, 'rubber', GLOVE, handw(sd, None, .042))
    c.part('glovecuff', tube([lerp(el, wr, t) for t in (.36, .37, .4, .44, .46)], [.044, .05, .05, .046, .04], 22), 'rubber', '#e0a51c', armw(sd))
    q = V(sg, 1, 1); leg = tube([q * V(.075, y, z) for y, z in zip(np.linspace(.84, .1, 30), np.interp(np.linspace(.84, .1, 30), [.1, .25, .455, .84], [-.013, -.012, .004, 0]))], np.interp(np.linspace(.84, .1, 30), [.1, .17, .3, .42, .47, .6, .84], [.033, .036, .052, .046, .046, .046, .03]), 20)
    c.part('leg', leg, 'skin', SK, legw(sd)); c.part('sock', tube([q * V(.075, y, -.013) for y in (.08, .11, .14, .165, .175, .172, .155, .15)], [.036, .037, .039, .042, .047, .053, .053, .044], 24), 'fabric', WHITE, legw(sd))
    sh_ = fuse([ellipsoid(q * V(.075, .048, -.025), (.041, .045, .05)), ellipsoid(q * V(.077, .04, .035), (.04, .032, .07)), ellipsoid(q * V(.079, .04, .095), (.048, .034, .05)), capsule(q * V(.075, .026, -.04), q * V(.078, .026, .1), .036, .04)], .006, 4, 2600); sh_.v[:, 1] = np.maximum(sh_.v[:, 1], .012)
    c.part('shoe', sh_, 'leather', SHOE, shoew(sd)); c.part('sole', place(Geo(sh_.v * V(1.05, 0, 1.03) + V(-sg * .0037, 0, -.001) + V(0, 1, 0) * np.clip(sh_.v[:, 1:2] * .5, 0, .014), sh_.f)), 'leather', '#4a1512', shoew(sd), ao=0)
    c.part('strap', tube([q * V(.075 + .043 * COS(t), .058 + .045 * S(t) * .95, .02) for t in np.linspace(-.1, PI + .1, 18)], .0065, 8, squash=(1.7, .6), ref=FWD), 'leather', SHOE, shoew(sd))
c.build()

# ------------------------------------------------ skirt follow-through (baked "cloth")
def post(frames, loop):
    n = len(frames); ang = np.zeros((n, NS, 2)); r1, r2 = math.atan2(.115, .245), math.atan2(.105, .24)
    for i, (A, loc) in enumerate(frames):
        P = c.fk(A, loc); H = A['hips']; o = P['hips']; low = 0
        pts = []
        for sd in 'LR':
            h, k, f = P['thigh_' + sd], P['shin_' + sd], P['foot_' + sd]; pts += [(lerp(h, k, t), .118 - .02 * t) for t in (.35, .6, .85, 1.08)] + [(lerp(k, f, t), .075) for t in (.25, .5)]
        for k in range(NS):
            a = k / NS * 2 * PI; d = V(S(a), 0, COS(a)); w = V(0, WAIST - .86, 0) + d * .1; q1, q2 = r1, r2; w1 = o + H @ w; world_d = H @ d
            for p, rad in pts:
                q = H.T @ (p - o) - w; lat = np.linalg.norm(q - d * np.dot(q, d) - UP * q[1]); near = 1 - sstep(.13, .27, lat); reach = np.dot(q, d) + rad * .95; dn = -q[1]
                if near > 0 and math.hypot(max(reach, 0), dn) > .03 and reach > 0: q1 = max(q1, lerp(r1, math.atan2(reach, max(dn, -.02)), near))
            q1 = min(q1, 1.75); m = w + d * S(q1) * .27 - UP * COS(q1) * .27; q2 = max(r2 * .8, q1 - 1.25)
            for p, rad in pts:
                q = H.T @ (p - o) - m; lat = np.linalg.norm(q - d * np.dot(q, d) - UP * q[1]); near = 1 - sstep(.1, .23, lat); reach = np.dot(q, d) + rad; dn = -q[1]
                if near > 0 and .02 < dn < .34 and reach > 0: q2 = max(q2, lerp(r2 * .6, math.atan2(reach, dn), near))
            for _ in range(24):  # keep the hem off the floor
                e = o + H @ (m + d * S(q2) * .27 - UP * COS(q2) * .27)
                if e[1] > .03 or q2 > 1.65: break
                q2 += .07
            ang[i, k] = q1, q2
    m = n - 1 if loop else n; X = ang[:m]
    X = np.maximum(X, (np.roll(X, 1, 1) + 1.5 * X + np.roll(X, -1, 1)) / 3.5); Y = X.copy(); v = np.zeros_like(X[0]); y = X[0].copy()
    for lap in range(3 if loop else 1):  # damped spring gives the swish its overlap
        for i in range(m):
            for _ in range(3): v += ((X[i] - y) * 420 - v * 26) / 90; y = np.maximum(y + v / 90, X[i] - .05)
            Y[i] = y
    out = []
    for i, (A, loc) in enumerate(frames):
        Q = Y[i % m if loop else i]
        for k in range(NS): a = k / NS * 2 * PI; ax = ry(a); A[f'sk{k}'] = A['hips'] @ ax @ rx(-(Q[k, 0] - r1)) @ ax.T; A[f'sl{k}'] = A['hips'] @ ax @ rx(-(Q[k, 1] - r2)) @ ax.T
        out.append((A, loc))
    return out
c.post = post
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'dottie_clips.py')).read())
