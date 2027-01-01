"""Shared toolkit for building the game's characters in Blender (run headless, see build.sh).

Everything is authored in GAME space: x = character's left, y = up, z = forward, metres.
Blender space is (x, -z, y); the glTF exporter converts back to game space.
"""
import bpy, bmesh, math
import numpy as np
from mathutils import Matrix, Vector, Quaternion
from mathutils.bvhtree import BVHTree

FPS = 30
C = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float)
V = lambda *a: np.array(a, float)
UP, FWD, DOWN = V(0, 1, 0), V(0, 0, 1), V(0, -1, 0)
def unit(v): v = np.asarray(v, float); return v / (np.linalg.norm(v) + 1e-12)
def lerp(a, b, t): return a + (b - a) * t
def sstep(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def rx(a): c, s = math.cos(a), math.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def ry(a): c, s = math.cos(a), math.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
def rz(a): c, s = math.cos(a), math.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
def euler(p=0, y=0, r=0): return ry(y) @ rx(p) @ rz(r)
def basis(d, ref):
    a = unit(d); b = np.asarray(ref, float) - a * np.dot(ref, a)
    if np.linalg.norm(b) < 1e-5: b = np.cross(a, V(1, .01, 0))
    b = unit(b); return np.stack([a, b, np.cross(a, b)], 1)
def srgb(h):
    h = h.lstrip('#'); c = np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)

# ---------------------------------------------------------------- mesh sources
class Geo:
    def __init__(s, v, f, uv=None): s.v = np.asarray(v, float); s.f = [tuple(q) for q in f]; s.uv = uv
def join(*gs):
    v, f, uv, n = [], [], [], 0
    for g in gs: v.append(g.v); f += [tuple(i + n for i in q) for q in g.f]; uv.append(g.uv if g.uv is not None else np.zeros((len(g.v), 2))); n += len(g.v)
    return Geo(np.concatenate(v), f, np.concatenate(uv))
def grid(P, uv=None, wrap=False):
    """P: (rows, cols, 3) array -> quad grid. wrap closes the columns."""
    R, K = P.shape[:2]; f = []
    for i in range(R - 1):
        for j in range(K if wrap else K - 1):
            a, b = i * K + j, i * K + (j + 1) % K; f.append((a, b, b + K, a + K))
    return Geo(P.reshape(-1, 3), f, None if uv is None else uv.reshape(-1, 2))
def ellipsoid(c, r, R=None, n=36):
    th = np.linspace(0, math.pi, n // 2 + 2)[1:-1]; ph = np.arange(n) / n * 2 * math.pi
    P = np.stack([np.outer(np.sin(th), np.cos(ph)), np.repeat(np.cos(th)[:, None], n, 1), np.outer(np.sin(th), np.sin(ph))], -1)
    g = grid(P[:, ::-1], wrap=True); k = len(g.v); v = np.concatenate([g.v, [[0, 1, 0], [0, -1, 0]]]) * np.broadcast_to(r, 3)
    rows = len(th); f = list(g.f)
    for j in range(n): f.append((k, (j + 1) % n, j)); f.append((k + 1, (rows - 1) * n + j, (rows - 1) * n + (j + 1) % n))
    if R is not None: v = v @ np.asarray(R).T
    return Geo(v + np.asarray(c, float), f)
def tube(pts, radii, n=14, cap=True, squash=None, ref=None):
    """Sweep a circle along a path; squash=(a,b) scales the two cross-section axes."""
    pts = np.asarray(pts, float); radii = np.broadcast_to(radii, len(pts)); T = np.gradient(pts, axis=0); ph = np.arange(n) / n * 2 * math.pi; rows = []
    r0 = np.asarray(ref if ref is not None else (V(0, 0, 1) if abs(unit(T[0])[2]) < .9 else V(1, 0, 0)), float); u = None
    for p, t, r in zip(pts, T, radii):
        t = unit(t); u = r0 if (u is None or ref is not None) else u; u = unit(u - t * np.dot(u, t)); w = np.cross(t, u); a, b = squash or (1, 1)
        rows.append(p + r * (np.outer(np.cos(ph) * a, u) + np.outer(np.sin(ph) * b, w)))
    g = grid(np.array(rows), wrap=True); f = list(g.f); v = g.v
    if cap:
        k = len(v); v = np.concatenate([v, [pts[0], pts[-1]]]); L = (len(pts) - 1) * n
        for j in range(n): f.append((k, j, (j + 1) % n)[::-1]); f.append((k + 1, L + (j + 1) % n, L + j)[::-1])
    return Geo(v, [tuple(q) for q in f])
def capsule(a, b, ra, rb=None, n=14, k=6):
    a, b = np.asarray(a, float), np.asarray(b, float); rb = ra if rb is None else rb; d = unit(b - a); pts, rad = [], []
    for i in range(k): t = math.pi / 2 * (i + .15) / k; pts.append(a - d * ra * math.cos(t)); rad.append(ra * math.sin(t))
    for i in range(5): pts.append(lerp(a, b, i / 4)); rad.append(lerp(ra, rb, i / 4))
    for i in range(k): t = math.pi / 2 * (1 - (i + .85) / k); pts.append(b + d * rb * math.cos(t)); rad.append(rb * math.sin(t))
    return tube(pts, rad, n)
def lathe(prof, n=48, a0=0, a1=2 * math.pi, warp=None, uvs=(1, 1)):
    """prof rows: (y, rx, rz, cx, cz). Angle 0 faces +z. warp(phi, t, P) can add folds."""
    prof = np.array([tuple(p) + (0,) * (5 - len(p)) for p in prof], float); full = abs(a1 - a0 - 2 * math.pi) < 1e-6
    ph = a0 + (a1 - a0) * np.arange(n + 1) / n; T = np.linspace(0, 1, len(prof)); P = np.zeros((len(prof), n + 1, 3)); uv = np.zeros((len(prof), n + 1, 2))
    for i, (y, a, b, cx, cz) in enumerate(prof):
        P[i] = np.stack([cx + a * np.sin(ph), np.full(n + 1, y), cz + b * np.cos(ph)], 1); uv[i] = np.stack([(ph - a0) / (2 * math.pi) * uvs[0], np.full(n + 1, (y - prof[0, 0]) * uvs[1])], 1)
    if warp: P = warp(ph[None, :], T[:, None], P)
    if full: P[:, -1] = P[:, 0]
    up = prof[-1, 0] > prof[0, 0]; g = grid(P, uv); g.f = g.f if up else [q[::-1] for q in g.f]
    return g
def interp_profile(keys, n):
    """Smooth (Catmull-Rom) resample of a lathe profile."""
    K = np.array([tuple(k) + (0,) * (5 - len(k)) for k in keys], float); out = []
    for u in np.linspace(0, len(K) - 1, n):
        i = min(int(u), len(K) - 2); t = u - i; p0, p1, p2, p3 = K[max(i - 1, 0)], K[i], K[i + 1], K[min(i + 2, len(K) - 1)]
        out.append(.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    return out
def place(g, R=np.eye(3), t=(0, 0, 0)): return Geo(g.v @ np.asarray(R).T + np.asarray(t, float), g.f, g.uv)

def to_mesh(g, name='m'):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(C @ v) for v in g.v], [], g.f); me.validate(); return me
def outward(g, front=False):
    """Make every face point outwards: the game draws one side only. `front` parts (the mouth) face +z."""
    import bmesh
    if front:
        T = [g.v[list(q)] for q in g.f]; z = sum(np.cross(t[1] - t[0], t[2] - t[0])[2] for t in T); return [q[::-1] for q in g.f] if z < 0 else g.f
    bm = bmesh.new(); vs = [bm.verts.new(tuple(C @ p)) for p in g.v]; bm.verts.index_update(); fs = []
    for q in g.f:
        try: fs.append(bm.faces.new([vs[i] for i in q]))
        except ValueError: pass  # duplicate face
    bmesh.ops.recalc_face_normals(bm, faces=fs); f = [tuple(l.vert.index for l in q.loops) for q in fs]; bm.free(); return f
def fuse(gs, voxel=.008, smooth=6, tris=6000):
    """Melt overlapping blobs into one organic surface: voxel remesh, relax, decimate."""
    me = to_mesh(join(*gs)); ob = bpy.data.objects.new('t', me); bpy.context.collection.objects.link(ob)
    m = ob.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel; m.use_smooth_shade = True
    s = ob.modifiers.new('s', 'SMOOTH'); s.factor = .5; s.iterations = smooth
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); n = sum(len(p.vertices) - 2 for p in ev.data.polygons)
    if n > tris: d = ob.modifiers.new('d', 'DECIMATE'); d.ratio = tris / n
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); m2 = ev.to_mesh()
    v = np.array([C.T @ np.array(x.co) for x in m2.vertices]); f = [tuple(p.vertices) for p in m2.polygons]; ev.to_mesh_clear(); bpy.data.objects.remove(ob)
    return Geo(v, f)

def thin(g, tris):
    """Decimate to about this many triangles."""
    ob = bpy.data.objects.new('t', to_mesh(g)); bpy.context.collection.objects.link(ob); d = ob.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, tris / sum(len(f) - 2 for f in g.f)); m = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    out = Geo([C.T @ np.array(x.co) for x in m.vertices], [tuple(p.vertices) for p in m.polygons]); bpy.data.objects.remove(ob); return out
def spread(g, x, n, hold=None):
    """Average a per-vertex value (or the positions themselves) with its neighbours n times, across the surface. hold: 0 moves freely, 1 stays put."""
    e = np.array(sorted({(min(a, b), max(a, b)) for f in g.f for a, b in zip(f, f[1:] + f[:1])})); deg = np.bincount(e.ravel(), minlength=len(g.v)).astype(float); x = np.asarray(x, float); one = x.ndim == 1; x = x.reshape(len(x), -1); k = .5 * (1 - (0 if hold is None else hold)) * np.ones(len(x))
    for _ in range(n): x = x + k[:, None] * (np.stack([np.bincount(e[:, 0], c[e[:, 1]], len(x)) + np.bincount(e[:, 1], c[e[:, 0]], len(x)) for c in x.T], 1) / np.maximum(deg, 1)[:, None] - x)
    return x[:, 0] if one else x

# ---------------------------------------------------------------- weights
def chain(p, joints, names, width):
    """Smooth weights along a bone chain. joints: start point of every bone plus the final tip."""
    J = np.asarray(joints, float); n = len(names); width = np.broadcast_to(width, n); S = [np.ones(len(p))]
    for i in range(1, n): d = unit(unit(J[i] - J[i - 1]) + unit(J[i + 1] - J[i])); S.append(sstep(-width[i], width[i], (p - J[i]) @ d))
    S.append(np.zeros(len(p))); out = {}
    for i, nm in enumerate(names): out[nm] = out.get(nm, 0) + np.prod(S[:i + 1], 0) * (1 - S[i + 1])
    return out
def shoulder(base, arm, sd, a):
    """Hand over from the torso (a = 0) to the arm (a = 1) by way of the half-turned shoulder bone, so a raised arm bends the skin instead of pinching it."""
    arm = dict(arm); arm['upper_' + sd] = arm.get('upper_' + sd, 0) + arm.pop('clav_' + sd, 0); lo, hi = np.maximum(0, 1 - 2 * a), np.maximum(0, 2 * a - 1); out = {k: v * lo for k, v in base.items()}
    for k, v in arm.items(): out[k] = out.get(k, 0) + v * hi
    out['delt_' + sd] = 1 - lo - hi; return out
def rigid(b): return lambda p: {b: np.ones(len(p))}
def mix(wa, wb, t): out = {k: v * (1 - t) for k, v in wa.items()}; [out.__setitem__(k, out.get(k, 0) + v * t) for k, v in wb.items()]; return out

# ---------------------------------------------------------------- character
class Character:
    def __init__(s, name):
        bpy.ops.wm.read_factory_settings(use_empty=True); s.name = name; s.parts = []; s.bones = {}; s.order = []; s.clips = {}
        bpy.context.scene.render.fps = FPS
    def bone(s, n, head, tail, parent=None): s.bones[n] = (np.asarray(head, float), np.asarray(tail, float), parent); s.order.append(n)
    def part(s, name, g, mat, color, weights, keys=None, smooth=True, ao=1.0):
        g.f = outward(g, mat == 'lips'); s.parts.append(dict(name=name, g=g, mat=mat, color=color, w=weights, keys=keys, smooth=smooth, ao=ao))

    def build(s):
        arm = bpy.data.armatures.new(s.name + 'Rig'); s.arm = ao = bpy.data.objects.new(s.name, arm); bpy.context.collection.objects.link(ao); bpy.context.view_layer.objects.active = ao
        bpy.ops.object.mode_set(mode='EDIT')
        for n in s.order: h, t, p = s.bones[n]; e = arm.edit_bones.new(n); e.head, e.tail = C @ h, C @ t; e.parent = arm.edit_bones[p] if p else None
        bpy.ops.object.mode_set(mode='OBJECT'); s.M = {b.name: np.array(b.matrix_local.to_3x3()) for b in arm.bones}
        for b in ao.pose.bones: b.rotation_mode = 'QUATERNION'
        verts, faces, n = [], [], 0
        for p in s.parts: verts += [tuple(v) for v in p['g'].v]; faces += [tuple(i + n for i in q) for q in p['g'].f]; n += len(p['g'].v)
        bvh = BVHTree.FromPolygons(verts, faces); rng = np.random.default_rng(3); D = rng.normal(size=(40, 3)); D /= np.linalg.norm(D, axis=1)[:, None]
        by_mat = {}
        for p in s.parts: by_mat.setdefault((p['mat'], bool(p['keys'])), []).append(p)
        for (mat, keyed), ps in by_mat.items():
            g = join(*[q['g'] for q in ps]); me = to_mesh(g, s.name + '_' + mat); ob = bpy.data.objects.new(me.name, me); bpy.context.collection.objects.link(ob); ob.parent = ao
            m = bpy.data.materials.get(mat) or bpy.data.materials.new(mat); m.use_nodes = True; me.materials.append(m)
            me.update(); nor = np.array([C.T @ np.array(v.normal) for v in me.vertices]); col = []; k = 0
            for q in ps:
                c = q['color']; v = q['g'].v; cc = np.tile(srgb(c), (len(v), 1)) if isinstance(c, str) else c(v); nn = nor[k:k + len(v)]; k += len(v); occ = np.ones(len(v))
                if q['ao']:
                    for i, (x, nx) in enumerate(zip(v, nn)):
                        d = np.where((D @ nx)[:, None] < 0, -D, D); hit = sum(max(0, 1 - h[3] / .22) for h in (bvh.ray_cast(Vector(x + nx * .004), Vector(e), .22) for e in d) if h[0]); occ[i] = 1 - hit / 40
                    occ = 1 - (1 - np.clip(occ * 1.12, .25, 1)) * q['ao']
                col.append(np.c_[cc * occ[:, None], np.ones(len(v))])
            at = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.concatenate(col).ravel().astype('f')); me.color_attributes.active_color = at
            uvl = me.uv_layers.new(name='UVMap'); li = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', li); uvl.data.foreach_set('uv', (g.uv if g.uv is not None else np.zeros((len(g.v), 2)))[li].ravel())
            me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); k = 0; groups = {}
            for q in ps:
                v = q['g'].v; W = q['w'](v); names = list(W); A = np.stack([np.broadcast_to(W[nm], len(v)) for nm in names]); A = np.where(A < .01, 0, A); keep = np.argsort(-A, 0)[4:]
                for r in keep: A[r, np.arange(len(v))] = 0
                A = A / np.maximum(A.sum(0), 1e-9)
                for nm, row in zip(names, A):
                    vg = groups.get(nm) or groups.setdefault(nm, ob.vertex_groups.new(name=nm))
                    for i in np.nonzero(row)[0]: vg.add([int(i + k)], float(row[i]), 'REPLACE')
                k += len(v)
            if keyed:
                ob.shape_key_add(name='Basis'); base = 0
                for nm in ps[0]['keys']:
                    sk = ob.shape_key_add(name=nm); sk.value = 0
                    co = np.concatenate([q['keys'][nm] for q in ps]) @ C.T; sk.data.foreach_set('co', co.ravel().astype('f'))
            ob.modifiers.new('arm', 'ARMATURE').object = ao
            nt = m.node_tree; bs = nt.nodes.get('Principled BSDF')
            if not bs.inputs['Base Color'].is_linked: a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Color'; nt.links.new(a.outputs[0], bs.inputs['Base Color']); bs.inputs['Roughness'].default_value = {'eye': .08, 'rubber': .3, 'leather': .3, 'hair': .42}.get(mat, .7)

    # ------------------------------------------------------------ posing
    def fk(s, A, loc):
        P = {}
        for n in s.order:
            h, _, p = s.bones[n]
            if p is None: P[n] = h + loc.get(n, 0)
            else: P[n] = P[p] + A[p] @ (h - s.bones[p][0] + loc.get(n, 0))
        return P
    def key(s, act, frames):
        """frames: list of (A, loc) with absolute rotations per bone in game space."""
        ao = s.arm; ao.animation_data_create(); ao.animation_data.action = act; prev = {}
        for i, (A, loc) in enumerate(frames):
            for n in s.order:
                p = s.bones[n][2]; L = (A[p].T if p else np.eye(3)) @ A[n]; M = s.M[n]; B = M.T @ C @ L @ C.T @ M
                q = Matrix(B.tolist()).to_quaternion(); q = -q if n in prev and prev[n].dot(q) < 0 else q; prev[n] = q; b = ao.pose.bones[n]; b.rotation_quaternion = q; b.keyframe_insert('rotation_quaternion', frame=i)
                if n in loc: b.location = Vector((M.T @ C @ np.asarray(loc[n], float)).tolist()); b.keyframe_insert('location', frame=i)
    def bake(s, name, dur, solve, loop=True):
        n = max(2, round(dur * FPS)); fr = [solve((i % n) / n if loop else i / n) for i in range(n + 1)]
        fr = s.post(fr, loop) if hasattr(s, 'post') else fr
        for n_ in s.order:  # a bone that spins faster than this between frames is a solver flip, not acting
            for i in range(n):
                R = fr[i][0][n_].T @ fr[i + 1][0][n_]; w = math.degrees(math.acos(np.clip((np.trace(R) - 1) / 2, -1, 1)))
                if w > 50: print(f'WARN {name}: {n_} turns {w:.0f} degrees at frame {i}'); break
        act = bpy.data.actions.new(name); act.use_fake_user = True; s.key(act, fr); s.clips[name] = act
        for b in s.arm.pose.bones: b.rotation_quaternion = (1, 0, 0, 0); b.location = (0, 0, 0)

    def export(s, path):
        s.arm.animation_data.action = None
        for o in list(bpy.data.objects):  # the preview floor, lights and camera are not part of the character
            if o is not s.arm and o.parent is not s.arm: bpy.data.objects.remove(o)
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_animation_mode='ACTIONS', export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_morph=True, export_morph_normal=True,
            export_force_sampling=True, export_optimize_animation_size=True, export_yup=True, export_skins=True, export_apply=False)

    def render(s, path, clip=None, u=0, yaw=.5, dist=3.2, look=.9, size=(420, 560), pitch=.1, extra=None):
        sc = bpy.context.scene
        if not sc.camera:
            cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 50
            for e, col, pos in ((160, (1, .82, .62), (2, -2.6, 3)), (60, (.55, .7, 1), (-3, -1, 2)), (120, (1, .6, .4), (0, 3, 2.6))):
                l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.color = col; l.size = 1.5; o = bpy.data.objects.new('l', l); sc.collection.objects.link(o); o.location = pos; o.rotation_euler = (Vector((0, 0, 1)) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
            w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.09, .08, .11, 1)
            fl = bpy.data.meshes.new('fl'); fl.from_pydata([(-4, -4, 0), (4, -4, 0), (4, 4, 0), (-4, 4, 0)], [], [(0, 1, 2, 3)]); sc.collection.objects.link(bpy.data.objects.new('fl', fl))
        if clip: act = s.clips[clip]; s.arm.animation_data.action = act; sc.frame_set(int(u * act.frame_range[1]))
        p = V(math.sin(yaw) * math.cos(pitch), math.sin(pitch), math.cos(yaw) * math.cos(pitch)) * dist + V(0, look, 0)
        sc.camera.location = Vector(C @ p); sc.camera.rotation_euler = Vector(C @ (V(0, look, 0) - p)).to_track_quat('-Z', 'Y').to_euler()
        sc.render.resolution_x, sc.render.resolution_y = size; sc.render.filepath = path; sc.render.image_settings.file_format = 'PNG'; sc.eevee.taa_render_samples = 16; bpy.ops.render.render(write_still=True)

# ---------------------------------------------------------------- humanoid solver
def ik(root, target, l1, l2, pole):
    """Two-bone IK. Returns directions of both bones and the bend direction."""
    d = target - root; L = np.linalg.norm(d); L2 = min(max(L, abs(l1 - l2) + .01), (l1 + l2) * .9985); u = d / (L + 1e-9); b = unit(pole - u * np.dot(pole, u))
    a = math.acos(np.clip((l1 * l1 + L2 * L2 - l2 * l2) / (2 * l1 * L2), -1, 1)); d1 = u * math.cos(a) + b * math.sin(a); d2 = unit(u * L2 - d1 * l1)
    return d1, d2, b
def past(b, d1, d2):
    """Carries the bend direction b over a hinge from d1 to d2. Unlike projecting b, this stays put when the joint folds past 90 degrees."""
    n = unit(b - d1 * np.dot(b, d1)); return unit(n * np.dot(d1, d2) - d1 * np.dot(n, d2))
class Humanoid(Character):
    """Adds pose(): pelvis/chest/head orientations, planted feet and either swung or IK-reaching arms."""
    def rest(s):
        s.J = {n: s.bones[n][0] for n in s.order}; J = s.J; s.lt, s.ls = (np.linalg.norm(J['shin_L'] - J['thigh_L']), np.linalg.norm(J['foot_L'] - J['shin_L']))
        s.lu, s.lf = np.linalg.norm(J['fore_L'] - J['upper_L']), np.linalg.norm(J['hand_L'] - J['fore_L']); s.ankle = J['foot_L'][1]
    def pose(s, hips=(0, 0, 0), hipsR=(0, 0, 0), chest=(0, 0, 0), head=(0, 0, 0), clav=(0, 0), L=None, R=None, footL=None, footR=None, kneeL=None, kneeR=None, prop=None, curl=(.35, .35), belly=0):
        A = {n: np.eye(3) for n in s.order}; loc = {'hips': np.asarray(hips, float), 'head': V(0, -getattr(s, 'headdrop', 0), 0)}; J = s.J
        A['hips'] = euler(*hipsR); A['chest'] = euler(*chest); q = lambda m: Matrix(m.tolist()).to_quaternion()
        A['spine'] = np.array(q(A['hips']).slerp(q(A['chest']), .5).to_matrix()); A['head'] = euler(*head); A['neck'] = np.array(q(A['chest']).slerp(q(A['head']), .5).to_matrix())
        inherit = {'root': np.eye(3)}
        def settle():
            for n in s.order:
                p = s.bones[n][2]
                if n not in fixed and p: A[n] = A[p].copy()
        fixed = {'root', 'hips', 'spine', 'chest', 'neck', 'head', 'prop'}; settle(); fixed |= {'clav_L', 'clav_R'}
        for sd, sg, up in (('L', 1, clav[0]), ('R', -1, clav[1])): A['clav_' + sd] = A['chest'] @ rz(sg * up)
        P = s.fk(A, loc)
        for sd, sg, spec, ft, kn, cu in (('L', 1, L, footL, kneeL, curl[0]), ('R', -1, R, footR, kneeR, curl[1])):
            # legs: ft = (x, y, z, pitch, yaw) of the ankle; pitch > 0 lifts the heel
            x, y, z, fp, fy = tuple(ft or ()) + (J['foot_L'][0] * sg, 0, 0, 0, 0)[len(ft or ()):]; Rf = ry(fy) @ rx(fp)
            ank = V(x, s.ankle + y, z + J['foot_L'][2]); pole = ry(fy * .7) @ np.asarray(kn if kn is not None else V(sg * .12, 0, 1), float)
            d1, d2, b = ik(P['thigh_' + sd], ank, s.lt, s.ls, pole); B0 = basis(J['shin_L'] - J['thigh_L'], FWD); B1 = basis(J['foot_L'] - J['shin_L'], FWD)
            A['thigh_' + sd] = basis(d1, b) @ B0.T; A['shin_' + sd] = basis(d2, past(b, d1, d2)) @ B1.T; A['foot_' + sd] = Rf; A['toe_' + sd] = ry(fy) @ rx(min(0, fp) if fp < 0 else fp * .15)
            # arms
            rd = unit(J['fore_' + sd] - J['upper_' + sd]); rf = unit(J['hand_' + sd] - J['fore_' + sd]); back = V(0, 0, -1); rn = unit(np.cross(V(0, 0, sg), rf)); rest_n = rn if rn[0] * sg < 0 else -rn
            spec = spec or dict(swing=0, out=.18, bend=.3)
            # the collarbone rises with the arm, as a real one does
            at, pole_ = np.asarray(spec.get('at', DOWN), float), np.asarray(spec.get('pole', V(sg * .7, -.6, -.5)), float); root = P['upper_' + sd]
            if 'at' in spec: hb = basis(unit(spec.get('f', FWD)), np.asarray(spec.get('n', DOWN), float)); up_ = ik(root, at - hb[:, 0] * s.grip[0] - hb[:, 1] * s.grip[1], s.lu, s.lf, pole_)[0]
            else: up_ = A['chest'] @ rx(-spec['swing']) @ rz(sg * spec.get('out', .15)) @ DOWN
            given = clav[0] if sg > 0 else clav[1]; A['clav_' + sd] = A['chest'] @ rz(sg * (given + max(0, .62 - given) * float(sstep(-.55, .9, np.dot(A['chest'].T @ up_, UP))))); P = s.fk(A, loc)
            if 'at' in spec:
                f = unit(spec.get('f', FWD)); n = np.asarray(spec.get('n', DOWN), float); hb = basis(f, n); g = np.asarray(spec['at'], float); w = g - hb[:, 0] * s.grip[0] - hb[:, 1] * s.grip[1]
                d1, d2, b = ik(P['upper_' + sd], w, s.lu, s.lf, np.asarray(spec.get('pole', V(sg * .7, -.6, -.5)), float)); Ah = hb @ basis(rf, rest_n).T
            else:
                T = A['chest'] if spec.get('local', 1) else np.eye(3); d1 = T @ rx(-spec['swing']) @ rz(sg * spec.get('out', .15)) @ DOWN; tw = spec.get('twist', 0)
                b = unit(T @ (rx(-spec['swing']) @ ry(-sg * tw) @ back)); b = unit(b - d1 * np.dot(b, d1)); bd = spec.get('bend', .3); d2 = unit(d1 * math.cos(bd) - b * math.sin(bd)); Ah = None
            A['upper_' + sd] = basis(d1, b) @ basis(rd, back).T; A['fore_' + sd] = basis(d2, past(b, d1, d2)) @ basis(rf, back).T
            A['delt_' + sd] = np.array(q(A['clav_' + sd]).slerp(q(A['upper_' + sd]), .5).to_matrix())
            if Ah is not None:  # a wrist only bends: let the forearm roll along with the hand, or the skin creases (easing off near half a turn, where the direction would flip)
                r = Matrix((Ah @ A['fore_' + sd].T).tolist()).to_quaternion(); tw = 2 * math.atan2(np.dot((r.x, r.y, r.z), d2), r.w); tw = (tw + math.pi) % (2 * math.pi) - math.pi
                A['fore_' + sd] = np.array(Matrix.Rotation(tw * .62 * (1 - (abs(tw) / math.pi) ** 4), 3, Vector(d2))) @ A['fore_' + sd]
            A['hand_' + sd] = Ah if Ah is not None else A['fore_' + sd] @ rx(spec.get('wrist', 0)); hx = A['hand_' + sd]; tax = V(0, 0, 1) * sg
            A['fingers_' + sd] = hx @ rz(-sg * cu * 1.5)
        fixed |= {n for n in s.order if n[:-2] in ('thigh', 'shin', 'foot', 'toe', 'delt', 'upper', 'fore', 'hand', 'fingers')}; settle()
        if prop is not None: pos, d, ref = prop; loc['prop'] = np.asarray(pos, float); A['prop'] = basis(d, ref) @ basis(UP, FWD).T
        return A, loc
    # helpers for planted gaits
    def step(s, p, S, duty, lift, x, strike=.35, off=.75, yaw=.08, sg=1):
        """Ankle path for one foot at gait phase p: heel strike, flat, toe-off, swing."""
        toe, heel = s.ball, s.heel
        if p < duty:
            t = p / duty; z = S * (.5 - t); pit = -strike * (1 - sstep(0, .22, t)) + off * sstep(.55, 1, t) ** 1.4
        else:
            t = (p - duty) / (1 - duty); e = t * t * (3 - 2 * t); z = S * (-.5 + e); pit = lerp(off, -strike, sstep(0, .8, t)) + .25 * math.sin(math.pi * t) * off; lift_ = lift * math.sin(math.pi * min(1, t * 1.05)) ** 1.2
        piv = toe if pit > 0 else -heel; r = rx(pit) @ V(0, s.ankle, -piv); y = r[1] - s.ankle; dz = r[2] + piv
        if p >= duty: y += max(0, lift_)
        return (x, y, z + dz, pit, yaw * sg)
