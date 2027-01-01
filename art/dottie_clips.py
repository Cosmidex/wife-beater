# Executed inside dottie.py. Each clip is a function of normalised time u in [0, 1).
W = 2 * PI
def fk_arm(swing, out=.16, bend=.35, twist=0, wrist=0): return dict(swing=swing, out=out, bend=bend, twist=twist, wrist=wrist)
def hold(at, f, n, pole=None): d = dict(at=at, f=f, n=n); d.update({} if pole is None else dict(pole=pole)); return d
def feet(w=.085, stag=0, pl=0, pr=0): return dict(footL=(w, 0, stag, pl, .14), footR=(-w, 0, -stag, pr, -.14))
def pulse(u, a, b, c, d): return float(sstep(a, b, u) * (1 - sstep(c, d, u)))

def idle(u):
    b = S(W * u * 2); sh = S(W * u)
    return c.pose(hips=(.018 * sh, -.02 + .004 * b, 0), hipsR=(0, .05 * sh, .05 * sh), chest=(.02 - .025 * b, .03 * sh, -.045 * sh), head=(.02 + .02 * b, .16 * S(W * u + .8), .04 * sh), clav=(.03 + .03 * b, .03 + .03 * b), **feet(.08, .012),
        L=hold((.085, .97 + .006 * b, .15), (-.75, -.25, .25), (0, .2, -1), (.9, -.5, -.35)), R=hold((-.075, .955 + .006 * b, .17), (.75, -.2, .25), (0, .2, -1), (-.9, -.5, -.35)), curl=(.45, .5))
def fidget(u):  # tucks a stray hair back and sighs
    k = pulse(u, .12, .3, .62, .8); w = S(W * u * 5) * k; b = S(W * u * 3)
    A = idle(u * 0)[0]; p = lerp(V(-.075, .955, .17), V(-.13, 1.52 + .02 * w, .13), k)
    return c.pose(hips=(.02 * k, -.02 + .004 * b, 0), hipsR=(0, 0, .06 * k), chest=(.02 - .05 * k, -.08 * k, -.06 * k), head=(-.04 * k, .12 * k, .16 * k), clav=(.03, .03 + .22 * k), **feet(.08, .012), L=hold((.085, .97, .15), (-.75, -.25, .25), (0, .2, -1), (.9, -.5, -.35)), R=hold(p, lerp(V(.75, -.2, .25), V(.25, .9, -.1), k), lerp(V(0, .2, -1), V(.8, 0, -.7), k), (-.9, lerp(-.5, .1, k), .1)), curl=(.45, .4))
def gait(u, S_, duty, lift, bob, lean, arm, bend, ox=.04, sway=.02, yaw=.16, crouch=0, strike=.32, off_=.75, roll=.06, headp=0):
    p = u % 1; q = (u + .5) % 1; c1 = COS(W * u - W * duty * .5)  # +1 while the left foot is mid-stance... mirrored for the right
    y = -.028 - crouch + bob * COS(2 * (W * u - W * duty / 2)); z = 0
    fl, fr = c.step(p, S_, duty, lift, ox, strike, off_, .07, 1), c.step(q, S_, duty, lift, ox, strike, off_, .07, -1); fr = (-fr[0],) + fr[1:]
    t = COS(W * u)  # +1: left foot forward
    return dict(hips=(sway * c1, y, z), hipsR=(lean * .35, -yaw * t, -roll * c1), chest=(lean, yaw * .9 * t, roll * .55 * c1), head=(lean * .25 + headp, .05 * t, -.02 * c1), footL=fl, footR=fr, L=fk_arm(-arm * t + .05, .17, bend + .22 * max(0, -t) * bend * 2, .25), R=fk_arm(arm * t + .05, .17, bend + .22 * max(0, t) * bend * 2, .25), clav=(.03, .03))
def walk(u): g = gait(u, .52, .6, .05, .014, .05, .42, .45, sway=.024, yaw=.2, roll=.085); g['curl'] = (.3, .3); return c.pose(**g)
def run(u): g = gait(u, .62, .36, .15, .034, .34, .95, 1.5, ox=.03, sway=.012, yaw=.26, roll=.05, strike=.12, off_=.95, headp=-.12, crouch=.035); g['curl'] = (.8, .8); return c.pose(**g)
def sneak(u):
    g = gait(u, .4, .66, .07, .012, .5, 0, 0, ox=.075, sway=.03, yaw=.1, crouch=.27, strike=.1, off_=.5, headp=-.32); b = .015 * S(W * 2 * u); t = COS(W * u)
    g['hips'] = (g['hips'][0], g['hips'][1], -.09); g['L'] = hold((.13, .93 + b, .33 + .02 * t), (-.1, .75, .5), (.1, -.5, 1), (.8, -.6, -.2)); g['R'] = hold((-.13, .93 - b, .33 - .02 * t), (.1, .75, .5), (-.1, -.5, 1), (-.8, -.6, -.2)); g['curl'] = (.55, .55); return c.pose(**g)
# First person: the same legs, with her gloves held up where the camera can see them.
def up(g, bob, t, x=.17, y=1.235, z=.36, c=(.4, .4)):
    g['L'] = hold((x, y + bob + .012 * t, z - .03 * t), (-.3, .25, .9), (-.55, -.8, 0), (.9, -.8, -.2)); g['R'] = hold((-x, y + bob - .012 * t, z + .03 * t), (.3, .25, .9), (.55, -.8, 0), (-.9, -.8, -.2)); g['curl'] = c; return g
def fpidle(u): b = S(W * u * 2); return c.pose(**up(dict(hips=(0, -.02 + .003 * b, 0), chest=(.04 - .015 * b, 0, 0), clav=(.03, .03), **feet(.08, .012)), .004 * b, 0, y=1.2))
def fpwalk(u): return c.pose(**up(gait(u, .52, .6, .05, .01, .05, 0, 0, sway=.016, yaw=.07, roll=.05), .01 * COS(W * u * 2), COS(W * u)))
def fprun(u): return c.pose(**up(gait(u, .62, .36, .15, .024, .16, 0, 0, ox=.03, sway=.01, yaw=.1, roll=.04, strike=.12, off_=.95, headp=-.1, crouch=.03), .02 * COS(W * u * 2), 2.2 * COS(W * u), y=1.26, z=.34, c=(.85, .85)))
def crouch(u):
    b = S(W * 2 * u); s = S(W * u); return c.pose(hips=(.01 * s, -.29 + .005 * b, -.09), hipsR=(.22, .06 * s, 0), chest=(.5 + .02 * b, .05 * s, 0), head=(.13, .5 * s, 0), footL=(.095, 0, .07, 0, .25), footR=(-.095, 0, -.09, .45, -.2), kneeL=(.35, 0, 1), kneeR=(-.35, 0, 1), L=hold((.12, .86, .3), (-.1, .7, .5), (.1, -.5, 1), (.8, -.6, -.2)), R=hold((-.12, .87, .28), (.1, .7, .5), (-.1, -.5, 1), (-.8, -.6, -.2)), curl=(.55, .55))
def fear(u):
    j = .006 * S(W * u * 14); b = S(W * u * 4); s = S(W * u * 2); return c.pose(hips=(j, -.07 + .005 * b, -.03), hipsR=(-.05, .05 * s, 0), chest=(.16 + .03 * b, .05 * s, j * 3), head=(-.02, .28 * s, .03 * b), clav=(.3, .3), footL=(.045, 0, .02, .25, -.22), footR=(-.045, 0, -.03, .1, .22), kneeL=(-.35, 0, 1), kneeR=(.35, 0, 1), L=hold((.055, 1.235 + j, .175), (-.12, .95, -.05), (.25, 0, -1), (.7, -1, .1)), R=hold((-.055, 1.235 - j, .175), (.12, .95, -.05), (-.25, 0, -1), (-.7, -1, .1)), curl=(.75, .75))
def hide(u):
    j = .003 * S(W * u * 10); b = S(W * u * 2); return c.pose(hips=(0, -.5 + .006 * b, -.1), hipsR=(.1, 0, 0), chest=(.42 + .03 * b, 0, j), head=(.05, .3 * S(W * u), 0), clav=(.3, .3), footL=(.07, 0, .1, .1, .1), footR=(-.07, 0, .06, .3, -.1), kneeL=(.1, .4, 1), kneeR=(-.1, .4, 1), L=hold((.08, .62, .36), (-.9, .1, .2), (0, -.3, -1), (.8, -.6, 0)), R=hold((-.045, 1.0, .3), (.3, .85, -.3), (.1, .1, -1), (-.8, -.8, 0)), curl=(.6, .4))
def wash(u):
    a = W * u * 2; b = S(W * u); x, z = .055 * COS(a), .04 * S(a); return c.pose(hips=(.015 * b, -.025, -.03), hipsR=(.12, .05 * S(a), .03 * b), chest=(.32 + .02 * S(a), .07 * S(a), -.02 * b), head=(.42, .06 * b, .05 * b), **feet(.09, .02), clav=(.02, .06), L=hold((.09, 1.0 + .01 * b, .4), (-.55, -.1, .75), (-.5, .85, 0), (.8, -.6, -.4)), R=hold((-.03 + x, 1.035 + .012 * S(a), .4 + z), (.35, -.2, .8), (.4, -.9, 0), (-.9, -.35, -.4)), curl=(.25, .55))
def cook(u):
    a = W * u * 2; b = S(W * u); tip = V(.0 + .07 * COS(a), 1.16, .6 + .05 * S(a)); g = V(-.05 + .035 * COS(a), 1.27, .43 + .03 * S(a)); return c.pose(hips=(.022, -.022, 0), hipsR=(0, .1, .08), chest=(.14, -.06 + .05 * S(a), -.08), head=(.32 + .05 * b, .05, .1 * b), **feet(.08, .02), L=hold((.14, .94, .02), (-.5, -.35, .4), (-.9, .1, -.2), (1, -.1, -.5)), R=hold(g, (.35, -.1, .9), (.9, 0, -.35), (-.9, -.3, -.3)), curl=(.35, .9))
def scrub(u):
    a = W * u * 2; r = V(-.02 + .15 * COS(a), .065, .5 + .07 * S(a)); return c.pose(hips=(.0, -.53, -.12), hipsR=(.95, .05 * COS(a), 0), chest=(1.05, .12 * COS(a), .06 * COS(a)), head=(.62, .1 * COS(a), 0), clav=(.08, .1), footL=(.09, .035, -.42, 1.25, .1), footR=(-.09, .035, -.42, 1.25, -.1), kneeL=(.05, -1, .35), kneeR=(-.05, -1, .35), L=hold((.17, .05, .36), (.1, 0, 1), DOWN, (.9, .2, -.4)), R=hold(r, (.15, 0, 1), DOWN, (-.9, .3, -.3)), curl=(.1, .35))
def wipe(u):
    a = W * u * 2; x, y = -.02 + .17 * COS(a), 1.5 + .1 * S(a); k = max(0, S(a)); return c.pose(hips=(.04 * COS(a), -.012, .02), hipsR=(.02, .1 * COS(a), 0), chest=(.13, .16 * COS(a), -.03 * COS(a)), head=(-.12 - .1 * S(a), .18 * COS(a), .05), clav=(.0, .3), footL=(.085, 0, .02, .25 * k, .1), footR=(-.085, 0, -.03, .5 * k + .1, -.1), L=hold((.2, 1.0, .3), (-.1, -.2, 1), DOWN, (.9, -.3, -.4)), R=hold((x, y, .455), (.12, .92, .1), (0, 0, 1), (-1, -.5, .1)), curl=(.2, .12))
def dust(u):
    a = W * u * 3; s = S(W * u); f = S(a); y = 1.42 + .24 * s; return c.pose(hips=(.03 * S(W * u + 1), -.015, .0), hipsR=(0, .08 * f, .04 * s), chest=(.03 - .06 * s, .16 * f, -.05 * s), head=(-.12 - .22 * s, .1 * f, .06), clav=(.02, .22 + .1 * s), footL=(.085, 0, .0, .1, .1), footR=(-.085, 0, -.03, max(0, .5 * s), -.1), L=hold((.145, .93, .0), (-.5, -.4, .4), (-.9, .1, -.2), (1, -.1, -.6)), R=hold((-.06 + .11 * f, y, .33), (.3 * f, .6, .6), (.7, -.4, .3), (-1, -.4, 0)), curl=(.35, .95))
def stick(u, base, top, lo, hi, **k):
    """Both hands on a broom/mop/vacuum handle that runs from base to top."""
    d = unit(top - base); gl, gh = base + d * lo, base + d * hi
    return dict(prop=(base, d, FWD), L=hold(gh, unit(V(-.75, .1, .5)), (0, -.2, -1), (.9, -.2, -.3)), R=hold(gl, unit(V(.75, -.1, .55)), (0, -.1, -1), (-.9, -.4, -.3)), curl=(1, 1), **k)
def sweep(u):
    a = W * u; s = S(a); q = max(0, COS(a)); y = .045 * max(0, -COS(a)) ** 2; x = .3 * s; return c.pose(hips=(.035 * s, -.045, -.01), hipsR=(.06, .16 * s, 0), chest=(.18, .26 * s, .06 * s), head=(.38, .1 * s, 0), footL=(.12, 0, .07, 0, .2), footR=(-.12, 0, -.08, .12 + .1 * s, -.2), **stick(u, V(x, .02 + y, .5 + .05 * COS(a)), V(-.1 * s, 1.3, .2), .78, 1.13))
def mop(u):
    a = W * u; s = S(a); x, z = .3 * s, .52 + .1 * S(2 * a); return c.pose(hips=(.05 * s, -.07, .02 * S(2 * a)), hipsR=(.1, .12 * s, 0), chest=(.3 + .06 * S(2 * a), .2 * s, .07 * s), head=(.35, .12 * s, 0), footL=(.14, 0, .1, 0, .25), footR=(-.14, 0, -.1, .15, -.25), kneeL=(.3, 0, 1), kneeR=(-.3, 0, 1), **stick(u, V(x, .012, z), V(-.05 * s, 1.27, .2 + .05 * S(2 * a)), .74, 1.1))
def vacuum(u):
    a = W * u; s = S(a); z = .5 + .17 * s; h = V(.02 * COS(a), 1.0, .27 + .1 * s); base = V(0, .0, z); g = h; return c.pose(hips=(0, -.05, .06 * s), hipsR=(.06, -.05 * s, 0), chest=(.2 + .1 * s, -.08 * s, 0), head=(.3, .06 * s, 0), footL=(.09, 0, .15, max(0, -.3 * s), .1), footR=(-.09, 0, -.15, .1 + max(0, .5 * s), -.1), prop=(base, unit(V(0, 1, 0)), FWD), L=hold(V(.03, 1.02, z - .235), (-.5, 0, .7), (0, -.8, .3), (.9, -.3, -.4)), R=hold(V(-.03, 1.0, z - .23), (.4, -.05, .8), (0, -.9, .2), (-.9, -.3, -.4)), curl=(1, 1))
def tidy(u):  # stoop, gather, straighten, pat down
    k = pulse(u, .0, .28, .45, .72); p = pulse(u, .72, .78, .94, 1.0) * S((u - .72) * W * 7) * .03; w = .1 * k + .11; y = lerp(.98, .45, k); return c.pose(hips=(0, -.02 - .2 * k, -.02 - .12 * k), hipsR=(.12 + .5 * k, 0, 0), chest=(.25 + .75 * k, .08 * S(W * u), 0), head=(.3 + .4 * k, .1 * S(W * u), 0), footL=(.12, 0, .06, 0, .15), footR=(-.12, 0, -.06, .25 * k, -.15), kneeL=(.25, 0, 1), kneeR=(-.25, 0, 1), clav=(.05, .05), L=hold((w, y + p, .42), (-.25, -.35 * k, .9), (-1, -.3, 0), (.9, -.3, -.4)), R=hold((-w, y - p, .42), (.25, -.35 * k, .9), (1, -.3, 0), (-.9, -.3, -.4)), curl=(.3, .3))
def gather(u):  # picks things up off a low table
    a = W * u; l, r = max(0, S(a)), max(0, -S(a)); return c.pose(hips=(.02 * S(a), -.16, -.13), hipsR=(.35, .06 * S(a), 0), chest=(.72, .12 * S(a), 0), head=(.62, .1 * S(a), 0), clav=(.05, .05), footL=(.12, 0, .06, 0, .15), footR=(-.12, 0, -.08, .25, -.15), kneeL=(.25, 0, 1), kneeR=(-.25, 0, 1), L=hold((.12 - .04 * l, .74 + .13 * l, .5 - .08 * l), (-.2, -.45, .9), (-.9, -.35, 0), (.9, -.2, -.4)), R=hold((-.12 + .04 * r, .74 + .13 * r, .5 - .08 * r), (.2, -.45, .9), (.9, -.35, 0), (-.9, -.2, -.4)), curl=(.3 + .35 * l, .3 + .35 * r))
def fold(u):  # shake out, fold across, fold up, smooth
    sh = pulse(u, 0, .04, .22, .28); ac = pulse(u, .28, .42, .5, .58); up = pulse(u, .56, .66, .72, .8); sm = pulse(u, .78, .84, .96, 1); f = S(u * W * 9) * .035 * sh; lx = lerp(.2, .02, ac) - .05 * up - .12 * sm + .12 * sm * S(u * W * 5); y = .99 + .13 * sh + f + .05 * S(PI * ac) + .04 * up; z = .4 + .08 * up
    return c.pose(hips=(.015 * S(W * u), -.02, -.01), hipsR=(.08, -.08 * ac, 0), chest=(.24 - .1 * sh, -.2 * ac + .05 * S(W * u), 0), head=(.38 - .1 * sh, -.1 * ac, .06 * S(W * u)), **feet(.085, .02), clav=(.04 + .06 * sh, .04 + .06 * sh), L=hold((lx, y, z), (-.3, -.1, .9), (-.45, -.85, 0), (.9, -.4, -.4)), R=hold((-.19 + .12 * up, y, z), (.3, -.1, .9), (.45, -.85, 0), (-.9, -.4, -.4)), curl=(.5 * (1 - sm), .5))
def iron(u):
    s = S(W * u); r = V(-.02 + .2 * s, 1.0 + .012 * max(0, COS(W * u)), .47 + .04 * S(2 * W * u)); return c.pose(hips=(.035 * s, -.02, 0), hipsR=(.08, .06 * s, 0), chest=(.24, .14 * s, .04 * s), head=(.36, .15 * s, 0), **feet(.095, .03), L=hold((.24, .95, .4), (-.35, -.05, .9), DOWN, (.9, -.2, -.4)), R=hold(r, (.12, -.12, 1), (0, -1, -.1), (-1, -.1, -.35)), curl=(.1, .95))
def press(u):
    k = pulse(u, .3, .42, .52, .66); t = .05 * S(u * W * 2); return c.pose(hips=(0, -.03, .02 * k), hipsR=(.1, 0, 0), chest=(.26 + .08 * k, .12 * k, 0), head=(.26, -.12 + .1 * k, .1), **feet(.085, .03), L=hold((.17, .96, .42), (-.15, -.1, 1), DOWN, (.9, -.3, -.4)), R=hold((-.1 + t, 1.06, .4 + .13 * k), (.1, .05, 1), (.3, -.9, 0), (-.9, -.3, -.4)), curl=(.1, .75))
def cower(u):  # shrinks away behind her arms
    j = .005 * S(W * u * 9); b = S(W * u * 2); return c.pose(hips=(j, -.22 + .006 * b, -.1), hipsR=(.05, .12, 0), chest=(.3 + .03 * b, .2, .08), head=(.25, .35, .12), clav=(.32, .32), footL=(.07, 0, .05, .15, .1), footR=(-.08, 0, -.12, .35, -.1), kneeL=(-.1, 0, 1), kneeR=(.1, 0, 1), L=hold((.07, 1.24 + j, .3), (-.45, .85, .05), (.1, -.1, 1), (.9, -.8, .1)), R=hold((-.1, 1.15 - j, .28), (.45, .85, .05), (-.1, -.1, 1), (-.9, -.8, .1)), curl=(.35, .35))
def huddle(u):  # folded up on the floor, arms over her head
    b = S(W * u); j = .004 * S(W * u * 6); return c.pose(hips=(0, -.6 + .004 * b, -.1), hipsR=(.95, 0, .04), chest=(1.52 + .035 * b, .05, j * 3), head=(1.62, .12, 0), clav=(.35, .35), footL=(.08, .035, -.34, 1.25, .1), footR=(-.08, .035, -.34, 1.25, -.1), kneeL=(.05, -1, .35), kneeR=(-.05, -1, .35), L=hold((.09, .31 + j, .47), (-.6, .1, -.5), (-.1, -1, 0), (1, -.3, .4)), R=hold((-.09, .3 - j, .47), (.6, .1, -.5), (.1, -1, 0), (-1, -.3, .4)), curl=(.3, .3))
def cheer(u):
    a = W * u; h = max(0, S(a)); q = max(0, -S(a)); sd = S(W * u * .5); y = .16 * h - .1 * q; ft = .16 * h; return c.pose(hips=(0, -.03 + y, -.03 * q), hipsR=(.1 * q, .12 * sd, 0), chest=(.12 * q - .14 * h, .1 * sd, 0), head=(-.1 - .12 * h, 0, .08 * COS(a)), clav=(.45, .45), footL=(.08, ft, .02, .7 * h, .15), footR=(-.08, ft, -.03, .85 * h, -.15), kneeL=(.25, 0, 1), kneeR=(-.25, 0, 1), L=hold((.25 + .05 * h, 1.45 + .16 * h, .08), (.25, 1, .05), (-.4, 0, 1), (1, -.2, .2)), R=hold((-.25 - .05 * h, 1.45 + .16 * h, .08), (-.25, 1, .05), (.4, 0, 1), (-1, -.2, .2)), curl=(.05 + .5 * q, .05 + .5 * q))
def reach(u):  # one-shot: hand to a door knob
    k = pulse(u, 0, .35, .6, 1); return c.pose(hips=(0, -.02, .04 * k), hipsR=(.03 * k, .1 * k, 0), chest=(.1 * k, .22 * k, 0), head=(.05, 0, 0), footL=(.08, 0, .06, 0, .1), footR=(-.08, 0, -.06, .2 * k, -.1), L=fk_arm(-.1 * k, .16, .35), R=hold(lerp(V(-.2, .82, .1), V(-.07, 1.03, .47), k), lerp(V(0, -.8, .4), V(.15, 0, 1), k), lerp(V(1, 0, 0), V(.8, -.6, 0), k), (-.8, -.7, -.3)), curl=(.3, .3 + .5 * k))
def climb(u):  # one-shot: ducks into a hiding place
    k = float(sstep(0, .8, u)); l = S(PI * min(1, u * 1.4)); return c.pose(hips=(0, -.02 - .4 * k, .04 * l), hipsR=(.35 * k, 0, 0), chest=(.55 * k, 0, 0), head=(.1, .6 * S(W * u) * (1 - k), 0), clav=(.2 * k, .2 * k), footL=(.08, .14 * l, .1 * k + .08 * l, .4 * l, .1), footR=(-.08, 0, -.05, .3 * k, -.1), L=hold(lerp(V(.2, .82, .1), V(.16, .8, .38), k), (-.1, .2, 1), (-1, -.2, 0), (.8, -.6, -.3)), R=hold(lerp(V(-.2, .82, .1), V(-.16, .8, .36), k), (.1, .2, 1), (1, -.2, 0), (-.8, -.6, -.3)), curl=(.4, .4))
CL = dict(idle=(4, idle), fidget=(3.2, fidget, False), walk=(.9, walk), run=(.52, run), crouch=(3, crouch), sneak=(1.0, sneak), fpidle=(4, fpidle), fpwalk=(.9, fpwalk), fprun=(.52, fprun), fear=(1.6, fear), hide=(2.4, hide), wash=(1.9, wash), cook=(2.2, cook), scrub=(1.7, scrub), wipe=(1.7, wipe), dust=(2.4, dust), sweep=(1.35, sweep), mop=(1.7, mop), vacuum=(1.5, vacuum), tidy=(1.9, tidy), gather=(1.8, gather), fold=(3.2, fold), iron=(1.9, iron), press=(1.4, press), cower=(1.8, cower), huddle=(2.6, huddle), cheer=(.75, cheer), reach=(.7, reach, False), climb=(.55, climb, False))
only = [a[5:].split(',') for a in sys.argv if a.startswith('only=')]
for n, d in CL.items():
    if not only or n in only[0]: c.bake(n, *d)
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
for a in sys.argv:
    if a.startswith('shot='):  # shot=clip:u:yaw:dist:look
        for i, q in enumerate(a[5:].split(',')): n, u, y, d, l = (q.split(':') + ['.6', '3.4', '.85'][len(q.split(':')) - 2:])[:5]; c.render(os.path.join(out, 'art', 'preview', f'{([a[4:] for a in sys.argv if a.startswith("tag=")] or ["d"])[0]}_{i:02d}_{n}.png'), n if n != 'rest' else None, float(u), float(y), float(d), look=float(l))
if 'export' in sys.argv: c.export(os.path.join(out, 'public', 'models', 'dottie.glb'))
