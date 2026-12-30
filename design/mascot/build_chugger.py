"""KALOS "Chiron" v4 — detailed realistic bearded Greek champion collectible.

Blender 5.3, Cycles (OptiX GPU or CPU fallback). Relies only on built-in primitives + Python.
Outputs transparent PNG frames into OUT dir (chugger_*.png) + kalos_chugger.blend.

Usage: blender.exe -b --factory-startup -P build_chugger_v4.py -- <out_dir>
"""
import bpy
import bmesh
import math
import os
import random
import sys
from mathutils import Vector, Euler, Matrix

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = argv[0] if argv else os.path.join(os.environ.get('TEMP', '.'), 'kalos-chugger-v4')
os.makedirs(OUT, exist_ok=True)
random.seed(20261228)

for obj in list(bpy.data.objects):
    bpy.data.objects.remove(obj, do_unlink=True)
for coll in list(bpy.data.collections):
    bpy.data.collections.remove(coll)

# ================================================================== MATERIALS
def make_mat(name, color, metallic=0.0, roughness=0.5, emission=None, emission_strength=0.0,
             coat=0.0, sss=0.0, sss_scale=0.05, bump=None, sheen=0.0, alpha=1.0, hair=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*color, 1.0)
    bsdf.inputs['Metallic'].default_value = metallic
    bsdf.inputs['Roughness'].default_value = roughness
    if emission is not None:
        bsdf.inputs['Emission Color'].default_value = (*emission, 1.0)
        bsdf.inputs['Emission Strength'].default_value = emission_strength
    def setin(name_, val):
        if name_ in bsdf.inputs:
            try:
                bsdf.inputs[name_].default_value = val
            except Exception:
                pass
    setin('Coat Weight', coat)
    setin('Coat Roughness', 0.05)
    setin('Sheen Weight', sheen)
    setin('Sheen Roughness', 0.4)
    if sss > 0:
        setin('Subsurface Weight', sss)
        setin('Subsurface Radius', (1.0, 0.35, 0.18))
        setin('Subsurface Scale', sss_scale)
    if alpha < 1.0:
        setin('Alpha', alpha)
    if bump:
        scale_, strength_, dist_ = bump
        tex = nt.nodes.new('ShaderNodeTexNoise')
        tex.inputs['Scale'].default_value = scale_
        tex.inputs['Detail'].default_value = 6.0
        tex.inputs['Roughness'].default_value = 0.62
        bmp = nt.nodes.new('ShaderNodeBump')
        bmp.inputs['Strength'].default_value = strength_
        bmp.inputs['Distance'].default_value = dist_
        nt.links.new(tex.outputs['Fac'], bmp.inputs['Height'])
        nt.links.new(bmp.outputs['Normal'], bsdf.inputs['Normal'])
    if hair:
        try:
            bsdf.inputs['Anisotropic'].default_value = 0.6
        except Exception:
            pass
    return m


SKIN = make_mat('SkinTanned', (0.30, 0.135, 0.062), roughness=0.40, coat=0.12, sss=0.10, sss_scale=0.03, bump=(320.0, 0.22, 0.0012))
SKIN_D = make_mat('SkinShadow', (0.19, 0.075, 0.033), roughness=0.48, sss=0.06, sss_scale=0.02)
LIP = make_mat('Lips', (0.17, 0.05, 0.035), roughness=0.32, coat=0.35, sss=0.08, sss_scale=0.02)
NIPPLE = make_mat('Nipple', (0.13, 0.045, 0.028), roughness=0.55, sss=0.04, sss_scale=0.01)
HAIR_CURL = make_mat('HairCurl', (0.013, 0.0075, 0.004), roughness=0.50, coat=0.12, hair=True, bump=(90.0, 0.3, 0.0015))
BEARD_MASS = make_mat('BeardMass', (0.010, 0.006, 0.0035), roughness=0.85, bump=(140.0, 0.9, 0.004))
BROW = make_mat('Brow', (0.016, 0.009, 0.005), roughness=0.6)
GOLD = make_mat('Gold', (0.90, 0.55, 0.13), metallic=1.0, roughness=0.22, coat=0.25, bump=(160.0, 0.15, 0.0008))
GOLD_D = make_mat('GoldAntique', (0.36, 0.21, 0.045), metallic=1.0, roughness=0.34, bump=(130.0, 0.25, 0.0012))
SAPPHIRE = make_mat('SapphireGem', (0.02, 0.07, 0.42), metallic=0.0, roughness=0.04, coat=1.0, emission=(0.05, 0.18, 0.8), emission_strength=0.6)
NEON = make_mat('Neon', (0.25, 0.55, 1.0), roughness=0.3, emission=(0.25, 0.55, 1.0), emission_strength=6.0)
FABRIC = make_mat('FabricSapphire', (0.018, 0.05, 0.22), roughness=0.62, sheen=0.7, coat=0.08, bump=(900.0, 0.6, 0.0015))
FABRIC_GOLD = make_mat('FabricTrim', (0.62, 0.38, 0.08), metallic=0.8, roughness=0.34, sheen=0.4, bump=(700.0, 0.4, 0.0012))
LEATHER = make_mat('Leather', (0.085, 0.04, 0.02), roughness=0.52, coat=0.15, bump=(220.0, 0.5, 0.0018))
LEATHER_L = make_mat('LeatherLight', (0.16, 0.08, 0.035), roughness=0.5, bump=(200.0, 0.5, 0.0018))
EYE_W = make_mat('EyeWhite', (0.72, 0.66, 0.58), roughness=0.08, coat=1.0)
EYE_IRIS = make_mat('EyeIris', (0.20, 0.16, 0.07), roughness=0.05, coat=1.0, emission=(0.25, 0.2, 0.08), emission_strength=0.12)
BLACK = make_mat('Pupil', (0.004, 0.004, 0.004), roughness=0.05, coat=1.0)
GLINT = make_mat('Glint', (1.0, 1.0, 1.0), emission=(1.0, 1.0, 1.0), emission_strength=14.0)
TEETH = make_mat('Teeth', (0.72, 0.66, 0.54), roughness=0.2, coat=0.5)
OBSIDIAN = make_mat('Obsidian', (0.015, 0.018, 0.03), metallic=0.4, roughness=0.08, coat=0.8)
MARBLE = make_mat('Marble', (0.64, 0.63, 0.58), roughness=0.20, coat=0.45, bump=(18.0, 0.15, 0.004))
MARBLE_D = make_mat('MarbleDark', (0.12, 0.13, 0.15), roughness=0.22, coat=0.35)
BRONZE = make_mat('Bronze', (0.38, 0.24, 0.09), metallic=1.0, roughness=0.32, bump=(90.0, 0.3, 0.002))


def pbr():
    return bpy.context.active_object


skin_parts = []
skin_fine_parts = []
hair_curve_specs = []  # (points_list, radius_start, radius_end, material)
eye_parts = []
char_parts = []  # charcoal-like brows/lashes could join with hair curves instead


# ================================================================== GEOMETRY HELPERS
def smooth_obj(o):
    for p_ in o.data.polygons:
        p_.use_smooth = True
    return o


def ell(name, loc, scale, rot=(0, 0, 0), mat=SKIN, bucket=None, segs=20, rings=12):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=1.0, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = scale
    o.data.materials.append(mat)
    (bucket if bucket is not None else skin_parts).append(o)
    return smooth_obj(o)


def capsule(name, a, b, r1, r2=None, mat=SKIN, bucket=None, segs=16, rings=10, flatten=1.0):
    """Tapered capsule between a and b with rounded ends (radius r1 at a, r2 at b)."""
    if r2 is None:
        r2 = r1
    pa, pb = Vector(a), Vector(b)
    vec = pb - pa
    if vec.length < 1e-6:
        return None
    bpy.ops.mesh.primitive_cone_add(vertices=segs, radius1=r1, radius2=r2, depth=vec.length, location=(pa + pb) / 2)
    o = bpy.context.active_object
    o.name = name
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = vec.to_track_quat('Z', 'Y')
    o.data.materials.append(mat)
    (bucket if bucket is not None else skin_parts).append(smooth_obj(o))
    for i, (p_, r_) in enumerate(((pa, r1), (pb, r2))):
        ell(f'{name}_e{i}', p_, (r_, r_ * flatten, r_), mat=mat, bucket=(bucket if bucket is not None else skin_parts), segs=segs, rings=8)
    return o


def muscle(name, a, b, r, bulge=0.35, mat=SKIN, bucket=None, flat=1.0, bulge_at=0.5):
    """Spindle-shaped muscle belly: capsule a→b with an ellipsoid bulge in the middle."""
    a_, b_ = Vector(a), Vector(b)
    mid = a_.lerp(b_, bulge_at)
    d = b_ - a_
    L = d.length
    capsule(name, a, b, r * (1 - bulge * 0.45), r * (1 - bulge * 0.55), mat=mat, bucket=bucket, flatten=flat)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=1.0, location=mid)
    o = bpy.context.active_object
    o.name = name + '_belly'
    o.scale = (r * (1 + bulge), r * flat * (1 + bulge), L * 0.42)
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = d.to_track_quat('Z', 'Y')
    o.data.materials.append(mat)
    (bucket if bucket is not None else skin_parts).append(smooth_obj(o))
    return o


def torus(name, loc, major, minor, mat=GOLD, rot=(0, 0, 0), scale=(1, 1, 1), bucket=None, major_seg=48, minor_seg=14):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, location=loc, rotation=rot,
                                     major_segments=major_seg, minor_segments=minor_seg)
    o = bpy.context.active_object
    o.name = name
    o.scale = scale
    o.data.materials.append(mat)
    (bucket if bucket is not None else gold_parts).append(smooth_obj(o))
    return o


def box(name, loc, scale, mat, rot=(0, 0, 0), bucket=None, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = scale
    o.data.materials.append(mat)
    if bevel > 0:
        bm_ = o.modifiers.new('Bevel', 'BEVEL')
        bm_.width = bevel
        bm_.segments = 2
    (bucket if bucket is not None else gold_parts).append(o)
    return o


def cyl(name, loc, radius, depth, mat, rot=(0, 0, 0), scale=(1, 1, 1), bucket=None, verts=40):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = scale
    o.data.materials.append(mat)
    (bucket if bucket is not None else gold_parts).append(smooth_obj(o))
    return o


# global buckets (defined before helpers that reference gold_parts)
gold_parts = []
pedestal_parts = []
cape_parts = []
gem_parts = []
energy_parts = []
sparkle_parts = []
strap_parts = []

# ================================================================== PEDESTAL (ornate collectible plinth)
PED_TOP = 0.0
cyl('PedBase', (0, 0.02, -0.085), 0.72, 0.15, OBSIDIAN, scale=(1.0, 0.92, 1.0), bucket=pedestal_parts, verts=96)
torus('PedBaseTrim', (0, 0.02, -0.012), 0.715, 0.022, GOLD, scale=(1.0, 0.92, 1.0), bucket=pedestal_parts)
cyl('PedMid', (0, 0.02, -0.008), 0.665, 0.02, GOLD_D, scale=(1.0, 0.92, 1.0), bucket=pedestal_parts, verts=96)
cyl('PedStep', (0, 0.02, 0.004), 0.64, 0.016, OBSIDIAN, scale=(1.0, 0.92, 1.0), bucket=pedestal_parts, verts=96)
cyl('PedMarble', (0, 0.02, 0.024), 0.60, 0.026, MARBLE, scale=(1.0, 0.92, 1.0), bucket=pedestal_parts, verts=96)
torus('PedGlowRing', (0, 0.02, 0.038), 0.555, 0.010, NEON, scale=(1.0, 0.92, 1.0), bucket=pedestal_parts)
torus('PedGoldRing', (0, 0.02, 0.039), 0.50, 0.012, GOLD, scale=(1.0, 0.92, 1.0), bucket=pedestal_parts)
# meander band around the pedestal edge (front 200 degrees)
for i in range(-16, 17):
    ang = math.radians(i * 6.0)
    rr = 0.652
    px = math.sin(ang) * rr
    py = 0.02 - math.cos(ang) * rr * 0.92
    if abs(i) > 16:
        continue
    zc = -0.045
    if i % 2 == 0:
        box(f'Meander{i}', (px, py, zc), (0.016, 0.016, 0.052), GOLD, rot=(0, 0, -ang), bucket=pedestal_parts)
    else:
        box(f'MeanderBar{i}', (px, py, zc + 0.014), (0.028, 0.016, 0.011), GOLD, rot=(0, 0, -ang), bucket=pedestal_parts)
        box(f'MeanderBarB{i}', (px, py, zc - 0.012), (0.022, 0.016, 0.009), GOLD, rot=(0, 0, -ang), bucket=pedestal_parts)
# nameplate at the front: bronze plate + raised Greek letters
box('NamePlate', (0, -0.62, -0.062), (0.62, 0.03, 0.075), BRONZE, rot=(math.radians(-10), 0, 0), bucket=pedestal_parts, bevel=0.012)
# laurel branches relief flanking the nameplate (simple leaf pattern in gold)
for side_ in (1, -1):
    for k in range(6):
        lx = side_ * (0.36 + k * 0.045)
        ly = -0.637 + k * 0.006
        lz = -0.058 + (0.018 if k % 2 else -0.006)
        ell(f'PedLaurel{side_}{k}', (lx, ly, lz), (0.024, 0.008, 0.011), rot=(0, 0.5 * side_, 0), mat=GOLD, bucket=pedestal_parts, segs=12, rings=8)
for o_ in pedestal_parts:
    pass


def add_text(name, text, loc, size, mat, rot=(math.radians(80), 0, 0), extrude=0.004, bucket=None):
    cu = bpy.data.curves.new(name, 'FONT')
    cu.body = text
    cu.align_x = 'CENTER'
    cu.align_y = 'CENTER'
    cu.size = size
    cu.extrude = extrude
    cu.bevel_depth = 0.0012
    cu.space_character = 1.15
    ob = bpy.data.objects.new(name, cu)
    bpy.context.collection.objects.link(ob)
    ob.location = loc
    ob.rotation_euler = rot
    ob.data.materials.append(mat)
    return ob


try:
    plate_text = add_text('PlateText', 'ΧΙΡΩΝ', (0, -0.641, -0.058), 0.058, GOLD)
except Exception as e:  # noqa: BLE001
    print('TEXT_WARN', e)
    plate_text = None
print('STAGE pedestal ok')

# ================================================================== SKELETON CONSTANTS
SH = lambda s: Vector((0.535 * s, 0.0, 1.735))
EL = lambda s: Vector((0.63 * s, -0.02, 1.30))
WR = lambda s: Vector((0.695 * s, -0.105, 0.91))
HIP = lambda s: Vector((0.19 * s, 0.02, 1.03))
KNEE = lambda s: Vector((0.225 * s, -0.05 - (0.022 if s > 0 else 0.0), 0.56))
ANK = lambda s: Vector((0.218 * s, 0.02 - (0.05 if s > 0 else 0.0), 0.115))

# ================================================================== LEGS
for s in (1, -1):
    kx, ky, kz = KNEE(s)
    ax, ay, az = ANK(s)
    # ---- foot
    ell(f'Heel{s}', (ax, ay + 0.09, 0.062), (0.058, 0.065, 0.062), mat=SKIN)
    ell(f'Instep{s}', (ax + 0.004 * s, ay - 0.01, 0.075), (0.066, 0.12, 0.046), rot=(math.radians(-6), 0, 0), mat=SKIN)
    ell(f'BallFoot{s}', (ax - 0.008 * s, ay - 0.125, 0.048), (0.078, 0.07, 0.038), mat=SKIN)
    ell(f'Arch{s}', (ax + 0.03 * s, ay - 0.045, 0.05), (0.045, 0.09, 0.035), mat=SKIN)
    # toes: big toe medial (toward centre), then decreasing outward
    for ti in range(5):
        offset = (-0.052 + ti * 0.027) * s
        tr_ = 0.026 - ti * 0.0028
        ty = ay - 0.195 - (0.022 if ti == 0 else 0.0) - (0.004 * (4 - ti) if ti > 0 else 0)
        ell(f'Toe{s}{ti}', (ax + offset, ty, 0.036), (tr_, tr_ * 1.9, tr_ * 0.9), rot=(math.radians(-8), 0, 0), mat=SKIN)
    ell(f'MalleolusIn{s}', (ax - 0.05 * s, ay + 0.005, 0.13), (0.022, 0.028, 0.03), mat=SKIN)
    ell(f'MalleolusOut{s}', (ax + 0.05 * s, ay + 0.012, 0.125), (0.024, 0.03, 0.034), mat=SKIN)
    capsule(f'Achilles{s}', (ax, ay + 0.105, 0.075), (ax, ay + 0.055, 0.30), 0.021, 0.03, mat=SKIN)
    # ---- lower leg (tibia chain)
    capsule(f'Tibia{s}', (ax, ay, 0.15), (kx, ky, 0.50), 0.052, 0.062, mat=SKIN)
    ell(f'TibialCrest{s}', (ax - 0.018 * s, ay - 0.05, 0.30), (0.03, 0.032, 0.15), mat=SKIN)
    muscle(f'GastroMed{s}', (ax - 0.038 * s, ay + 0.06, 0.16), (ax - 0.03 * s, ay + 0.055, 0.47), 0.062, bulge=0.42, bulge_at=0.62)
    muscle(f'GastroLat{s}', (ax + 0.04 * s, ay + 0.055, 0.16), (ax + 0.038 * s, ay + 0.05, 0.44), 0.056, bulge=0.4, bulge_at=0.6)
    ell(f'Soleus{s}', (ax + 0.005 * s, ay + 0.045, 0.24), (0.058, 0.06, 0.10), mat=SKIN)
    capsule(f'Peroneus{s}', (ax + 0.045 * s, ay + 0.005, 0.16), (kx + 0.05 * s, ky + 0.01, 0.46), 0.03, 0.038, mat=SKIN)
    # ---- knee
    ell(f'Patella{s}', (kx, ky - 0.088, 0.568), (0.052, 0.036, 0.06), mat=SKIN)
    ell(f'CondyleIn{s}', (kx - 0.045 * s, ky + 0.005, 0.552), (0.05, 0.06, 0.058), mat=SKIN)
    ell(f'CondyleOut{s}', (kx + 0.05 * s, ky + 0.008, 0.552), (0.052, 0.062, 0.06), mat=SKIN)
    capsule(f'PatellarTendon{s}', (kx, ky - 0.075, 0.55), (kx - 0.01 * s, ky - 0.055, 0.49), 0.024, 0.028, mat=SKIN)
    # ---- thigh (four quads + sartorius + adductors + hamstrings + IT band)
    capsule(f'Femur{s}', HIP(s), KNEE(s), 0.14, 0.105, mat=SKIN)
    muscle(f'RectusFemoris{s}', (0.185 * s, -0.035, 0.99), (kx - 0.005 * s, ky - 0.065, 0.60), 0.093, bulge=0.5, bulge_at=0.52)
    muscle(f'VastusLateralis{s}', (0.262 * s, 0.0, 0.96), (kx + 0.06 * s, ky - 0.025, 0.585), 0.088, bulge=0.52, bulge_at=0.45)
    muscle(f'VastusMedialis{s}', (0.132 * s, -0.02, 0.88), (kx - 0.045 * s, ky - 0.055, 0.59), 0.085, bulge=0.55, bulge_at=0.66)
    capsule(f'Sartorius{s}', (0.135 * s, -0.065, 1.01), (kx - 0.06 * s, ky - 0.035, 0.585), 0.024, 0.02, mat=SKIN)
    muscle(f'Adductor{s}', (0.105 * s, 0.01, 0.99), (kx - 0.035 * s, ky, 0.68), 0.082, bulge=0.3)
    muscle(f'BicepsFemoris{s}', (0.225 * s, 0.09, 0.99), (kx + 0.055 * s, ky + 0.055, 0.60), 0.075, bulge=0.38)
    muscle(f'Semitendinosus{s}', (0.125 * s, 0.085, 0.98), (kx - 0.04 * s, ky + 0.05, 0.59), 0.07, bulge=0.35)
    capsule(f'ITBand{s}', (0.268 * s, 0.02, 1.0), (kx + 0.07 * s, ky + 0.012, 0.6), 0.018, 0.02, mat=SKIN)
    # knee straps (leather wraps, one per leg: subtle asymmetry — only left has bronze greave strap)

# ================================================================== PELVIS & TORSO
ell('Pelvis', (0, 0.025, 1.035), (0.285, 0.195, 0.155), mat=SKIN)
ell('Waist', (0, 0.025, 1.17), (0.275, 0.185, 0.15), mat=SKIN)
ell('Ribcage', (0, 0.0, 1.56), (0.40, 0.25, 0.24), mat=SKIN)
ell('LowerBack', (0, 0.10, 1.22), (0.22, 0.13, 0.16), mat=SKIN)
for s in (1, -1):
    ell(f'Glute{s}', (0.13 * s, 0.135, 1.005), (0.15, 0.14, 0.165), rot=(math.radians(-8), math.radians(8 * s), 0), mat=SKIN)
    ell(f'HipFlexor{s}', (0.115 * s, -0.08, 1.02), (0.085, 0.08, 0.11), mat=SKIN)
    # inguinal furrow (adonis belt ridge)
    capsule(f'Inguinal{s}', (0.225 * s, -0.135, 1.115), (0.075 * s, -0.155, 0.995), 0.016, 0.012, mat=SKIN)
    # ---- pecs
    ell(f'PecSternal{s}', (0.205 * s, -0.245, 1.62), (0.20, 0.135, 0.165), rot=(math.radians(-6), 0, math.radians(-6 * s)), mat=SKIN)
    ell(f'PecClav{s}', (0.2 * s, -0.215, 1.715), (0.17, 0.12, 0.085), rot=(math.radians(18), 0, math.radians(-8 * s)), mat=SKIN)
    ell(f'PecAbdo{s}', (0.185 * s, -0.215, 1.535), (0.165, 0.095, 0.08), rot=(math.radians(-16), 0, math.radians(-8 * s)), mat=SKIN)
    ell(f'Nipple{s}', (0.248 * s, -0.393, 1.578), (0.019, 0.012, 0.019), mat=NIPPLE, bucket=skin_fine_parts, segs=14, rings=8)
    ell(f'Areola{s}', (0.248 * s, -0.388, 1.578), (0.036, 0.01, 0.036), mat=SKIN_D, bucket=skin_fine_parts, segs=14, rings=8)
    capsule(f'Clavicle{s}', (0.022 * s, -0.17, 1.80), (0.40 * s, -0.085, 1.795), 0.022, 0.02, mat=SKIN)
    # ---- abs (rectus abdominis, 4 rows)
    for i, (az, w) in enumerate(((1.405, 0.058), (1.315, 0.06), (1.225, 0.058), (1.135, 0.054))):
        ell(f'Abs{s}{i}', (0.062 * s + (0.002 * s if i == 0 else 0), -0.228 + 0.006 * i, az), (w, 0.047, 0.048), rot=(math.radians(-4), 0, 0), mat=SKIN)
    ell(f'LowerBelly{s}', (0.045 * s, -0.175, 1.04), (0.075, 0.06, 0.07), mat=SKIN)
    # ---- obliques, serratus
    ell(f'Oblique{s}', (0.235 * s, -0.09, 1.17), (0.08, 0.1, 0.155), rot=(0, math.radians(16 * s), 0), mat=SKIN)
    for k in range(4):
        ell(f'Serratus{s}{k}', ((0.292 + 0.012 * k) * s, -0.14 + 0.012 * k, 1.50 - 0.068 * k), (0.036, 0.045, 0.04),
            rot=(0, math.radians(24 * s), math.radians(-18 * s)), mat=SKIN)
    # ---- back: traps, lats, erectors, scapular muscles
    muscle(f'TrapUpper{s}', (0.055 * s, 0.045, 1.915), (0.435 * s, 0.045, 1.78), 0.078, bulge=0.25)
    muscle(f'TrapMid{s}', (0.06 * s, 0.15, 1.82), (0.2 * s, 0.185, 1.63), 0.075, bulge=0.25)
    ell(f'TrapLower{s}', (0.07 * s, 0.19, 1.55), (0.08, 0.06, 0.17), rot=(math.radians(-8), 0, math.radians(-10 * s)), mat=SKIN)
    muscle(f'Lat{s}', (0.40 * s, 0.075, 1.68), (0.255 * s, 0.105, 1.27), 0.095, bulge=0.5, bulge_at=0.55)
    ell(f'LatSide{s}', (0.365 * s, 0.01, 1.50), (0.075, 0.155, 0.2), rot=(0, math.radians(10 * s), 0), mat=SKIN)
    capsule(f'Erector{s}', (0.052 * s, 0.188, 1.08), (0.068 * s, 0.2, 1.62), 0.045, 0.05, mat=SKIN)
    muscle(f'ErectorBelly{s}', (0.055 * s, 0.19, 1.14), (0.07 * s, 0.2, 1.6), 0.05, bulge=0.25)
    ell(f'Infraspinatus{s}', (0.2 * s, 0.195, 1.67), (0.085, 0.055, 0.115), rot=(0, 0, math.radians(-12 * s)), mat=SKIN)
    ell(f'TeresMajor{s}', (0.335 * s, 0.135, 1.63), (0.06, 0.07, 0.08), mat=SKIN)
    ell(f'Rhomboid{s}', (0.11 * s, 0.195, 1.72), (0.07, 0.05, 0.1), mat=SKIN)
print('STAGE torso ok')

# ================================================================== SHOULDERS, ARMS, HANDS
for s in (1, -1):
    S, E, W = SH(s), EL(s), WR(s)
    # three deltoid heads (cannonball shoulders)
    ell(f'DeltAnt{s}', (0.515 * s, -0.075, 1.725), (0.112, 0.115, 0.155), rot=(0, math.radians(8 * s), 0), mat=SKIN)
    ell(f'DeltLat{s}', (0.60 * s, 0.0, 1.70), (0.132, 0.128, 0.16), rot=(0, math.radians(-10 * s), 0), mat=SKIN)
    ell(f'DeltPost{s}', (0.55 * s, 0.088, 1.70), (0.108, 0.11, 0.135), mat=SKIN)
    capsule(f'UpperArm{s}', S, E, 0.112, 0.082, mat=SKIN)
    # biceps (long + short heads)
    muscle(f'BicepsLong{s}', (0.565 * s, -0.04, 1.625), (0.618 * s, -0.068, 1.365), 0.06, bulge=0.42, bulge_at=0.58)
    muscle(f'BicepsShort{s}', (0.522 * s, -0.05, 1.62), (0.595 * s, -0.072, 1.375), 0.055, bulge=0.42, bulge_at=0.58)
    ell(f'Brachialis{s}', (0.618 * s, -0.015, 1.415), (0.055, 0.062, 0.08), mat=SKIN)
    # triceps (long + lateral + medial heads)
    muscle(f'TricepsLong{s}', (0.54 * s, 0.055, 1.62), (0.615 * s, 0.05, 1.36), 0.06, bulge=0.38)
    muscle(f'TricepsLat{s}', (0.60 * s, 0.045, 1.60), (0.648 * s, 0.02, 1.39), 0.052, bulge=0.35)
    ell(f'TricepsMed{s}', (0.59 * s, 0.04, 1.34), (0.045, 0.05, 0.06), mat=SKIN)
    ell(f'Olecranon{s}', (0.632 * s, 0.048, 1.292), (0.034, 0.046, 0.05), mat=SKIN)
    ell(f'Epicondyle{s}', (0.585 * s, -0.012, 1.30), (0.028, 0.034, 0.034), mat=SKIN)
    # forearm
    capsule(f'Forearm{s}', E, W, 0.085, 0.057, mat=SKIN)
    muscle(f'Brachioradialis{s}', (0.652 * s, -0.078, 1.235), (0.688 * s, -0.118, 0.985), 0.052, bulge=0.45, bulge_at=0.45)
    ell(f'Flexors{s}', (0.648 * s, -0.045, 1.10), (0.052, 0.06, 0.125), rot=(math.radians(6), math.radians(-8 * s), 0), mat=SKIN)
    ell(f'Extensors{s}', (0.672 * s, 0.012, 1.10), (0.047, 0.055, 0.125), rot=(math.radians(-4), math.radians(-6 * s), 0), mat=SKIN)
    ell(f'WristBone{s}', W, (0.05, 0.06, 0.042), mat=SKIN)
    ell(f'UlnarHead{s}', (0.722 * s, -0.088, 0.928), (0.022, 0.022, 0.022), mat=SKIN)
    # ---- hand: relaxed, fingers slightly curled toward the thigh
    P = W + Vector((0.013 * s, -0.024, -0.068))
    ell(f'Palm{s}', P, (0.043, 0.06, 0.074), rot=(math.radians(10), math.radians(-6 * s), 0), mat=SKIN)
    ell(f'PalmPad{s}', P + Vector((-0.02 * s, -0.02, -0.006)), (0.028, 0.045, 0.055), mat=SKIN)
    fingers = [(-0.168, 0.082, 0.019), (-0.141, 0.09, 0.0195), (-0.114, 0.084, 0.019), (-0.089, 0.067, 0.0165)]
    for fi, (fy, flen, fr) in enumerate(fingers):
        base = P + Vector((0.0, fy - (-0.129), -0.064 + (0.004 if fi == 1 else 0.0)))
        d1 = Vector((0.0, -0.22, -0.975)).normalized()
        d2 = Vector((-0.42 * s, -0.12, -0.9)).normalized()
        d3 = Vector((-0.72 * s, 0.02, -0.69)).normalized()
        p0 = base
        p1 = p0 + d1 * (flen * 0.44)
        p2 = p1 + d2 * (flen * 0.33)
        p3 = p2 + d3 * (flen * 0.25)
        capsule(f'Finger{fi}A{s}', p0, p1, fr, fr * 0.9, mat=SKIN, segs=14, rings=8)
        capsule(f'Finger{fi}B{s}', p1, p2, fr * 0.9, fr * 0.8, mat=SKIN, segs=14, rings=8)
        capsule(f'Finger{fi}C{s}', p2, p3, fr * 0.8, fr * 0.62, mat=SKIN, segs=14, rings=8)
        ell(f'Knuckle{fi}{s}', p0 + Vector((0.006 * s, 0.0, 0.004)), (fr * 1.08, fr * 1.1, fr * 1.1), mat=SKIN, segs=14, rings=8)
    # thumb
    T0 = P + Vector((-0.004 * s, -0.052, 0.028))
    T1 = T0 + Vector((-0.03 * s, -0.022, -0.045))
    T2 = T1 + Vector((-0.022 * s, 0.0, -0.038))
    capsule(f'ThumbA{s}', T0, T1, 0.026, 0.022, mat=SKIN, segs=14, rings=8)
    capsule(f'ThumbB{s}', T1, T2, 0.022, 0.016, mat=SKIN, segs=14, rings=8)
    ell(f'Thenar{s}', T0 + Vector((0.01 * s, 0.01, -0.01)), (0.03, 0.038, 0.04), mat=SKIN)
print('STAGE arms ok')

# ================================================================== NECK
ell('NeckCore', (0, 0.015, 1.92), (0.105, 0.115, 0.115), mat=SKIN)
capsule('Trachea', (0, -0.078, 2.0), (0, -0.095, 1.88), 0.032, 0.04, mat=SKIN)
ell('AdamsApple', (0, -0.108, 1.93), (0.026, 0.026, 0.034), mat=SKIN)
for s in (1, -1):
    capsule(f'SCM{s}', (0.125 * s, 0.045, 2.06), (0.022 * s, -0.105, 1.855), 0.026, 0.03, mat=SKIN)
    ell(f'NeckSide{s}', (0.085 * s, 0.02, 1.945), (0.05, 0.075, 0.09), mat=SKIN)
print('STAGE neck ok')

# ================================================================== HEAD & FACE
HZ = 2.14
# ---- skull and facial bones
ell('Skull', (0, 0.02, HZ + 0.03), (0.163, 0.19, 0.195), mat=SKIN, segs=32, rings=20)
ell('Forehead', (0, -0.09, HZ + 0.085), (0.135, 0.09, 0.10), mat=SKIN)
ell('Occiput', (0, 0.13, HZ + 0.0), (0.12, 0.08, 0.115), mat=SKIN)
for s in (1, -1):
    ell(f'Temple{s}', (0.125 * s, -0.04, HZ + 0.05), (0.045, 0.085, 0.085), mat=SKIN)
    ell(f'Parietal{s}', (0.125 * s, 0.07, HZ + 0.05), (0.05, 0.09, 0.10), mat=SKIN)
    ell(f'BrowRidge{s}', (0.062 * s, -0.152, HZ + 0.048), (0.068, 0.035, 0.026), rot=(0, 0, math.radians(-8 * s)), mat=SKIN)
    ell(f'LateralOrbit{s}', (0.115 * s, -0.12, HZ + 0.015), (0.02, 0.03, 0.035), mat=SKIN)
    ell(f'Cheekbone{s}', (0.098 * s, -0.135, HZ - 0.012), (0.052, 0.045, 0.036), mat=SKIN)
    capsule(f'ZygomaticArch{s}', (0.11 * s, -0.115, HZ - 0.005), (0.152 * s, -0.02, HZ + 0.005), 0.022, 0.018, mat=SKIN)
    ell(f'CheekSoft{s}', (0.085 * s, -0.105, HZ - 0.075), (0.05, 0.05, 0.06), mat=SKIN)
    ell(f'Nasolabial{s}', (0.055 * s, -0.14, HZ - 0.075), (0.03, 0.03, 0.045), mat=SKIN)
    ell(f'Gonion{s}', (0.125 * s, -0.01, HZ - 0.14), (0.038, 0.05, 0.055), mat=SKIN)
    capsule(f'JawRidge{s}', (0.0, -0.155, HZ - 0.175), (0.115 * s, -0.03, HZ - 0.15), 0.028, 0.028, mat=SKIN)
    ell(f'MentalTubercle{s}', (0.015 * s, -0.168, HZ - 0.19), (0.022, 0.028, 0.028), mat=SKIN)
    # ---- ears (base fused; ridges separate for crispness)
    ell(f'EarBase{s}', (0.164 * s, 0.005, HZ - 0.005), (0.014, 0.032, 0.052), rot=(0, math.radians(-12 * s), 0), mat=SKIN)
    torus(f'EarHelix{s}', (0.172 * s, 0.005, HZ + 0.004), 0.036, 0.0065, mat=SKIN, rot=(0, math.radians(90), 0), scale=(1, 0.9, 1.3), bucket=skin_fine_parts, major_seg=28, minor_seg=8)
    torus(f'EarAntihelix{s}', (0.17 * s, 0.0, HZ + 0.002), 0.02, 0.005, mat=SKIN, rot=(0, math.radians(90), 0), scale=(1, 0.8, 1.35), bucket=skin_fine_parts, major_seg=24, minor_seg=8)
    ell(f'EarLobe{s}', (0.162 * s, 0.002, HZ - 0.05), (0.013, 0.022, 0.02), mat=SKIN, bucket=skin_fine_parts)
    ell(f'EarConcha{s}', (0.158 * s, 0.004, HZ - 0.008), (0.007, 0.016, 0.022), mat=SKIN_D, bucket=skin_fine_parts)
    ell(f'EarTragus{s}', (0.162 * s, -0.02, HZ - 0.012), (0.012, 0.014, 0.02), mat=SKIN, bucket=skin_fine_parts)
    # ---- eye lids (fused into skin core)
    ell(f'UpperLid{s}', (0.071 * s, -0.152, HZ + 0.034), (0.04, 0.025, 0.019), rot=(math.radians(-14), 0, 0), mat=SKIN)
    ell(f'LowerLid{s}', (0.071 * s, -0.152, HZ + 0.002), (0.037, 0.022, 0.0115), mat=SKIN)
    ell(f'UnderEye{s}', (0.074 * s, -0.146, HZ - 0.02), (0.038, 0.026, 0.017), mat=SKIN)

ell('Glabella', (0, -0.158, HZ + 0.04), (0.028, 0.03, 0.03), mat=SKIN)
ell('Maxilla', (0, -0.115, HZ - 0.05), (0.092, 0.065, 0.065), mat=SKIN)
ell('JawBody', (0, -0.09, HZ - 0.145), (0.105, 0.105, 0.07), mat=SKIN)
ell('Chin', (0, -0.163, HZ - 0.188), (0.05, 0.04, 0.045), mat=SKIN)
for s in (1, -1):
    ell(f'Dentition{s}', (0.04 * s, -0.145, HZ - 0.082), (0.05, 0.03, 0.025), mat=SKIN)
# ---- nose
capsule('NoseBridge', (0, -0.155, HZ + 0.025), (0, -0.215, HZ - 0.05), 0.02, 0.028, mat=SKIN)
ell('NoseTip', (0, -0.232, HZ - 0.062), (0.034, 0.03, 0.028), mat=SKIN)
for s in (1, -1):
    ell(f'NoseAla{s}', (0.032 * s, -0.212, HZ - 0.07), (0.024, 0.028, 0.022), mat=SKIN)
    ell(f'Nostril{s}', (0.021 * s, -0.222, HZ - 0.085), (0.012, 0.01, 0.0075), mat=SKIN_D, bucket=skin_fine_parts, segs=14, rings=8)
    capsule(f'Philtrum{s}', (0.009 * s, -0.178, HZ - 0.088), (0.011 * s, -0.18, HZ - 0.102), 0.006, 0.006, mat=SKIN)
ell('Columella', (0, -0.228, HZ - 0.081), (0.012, 0.016, 0.014), mat=SKIN)
# ---- lips (separate crisp objects, lip material)
ell('UpperLip', (0, -0.176, HZ - 0.107), (0.045, 0.018, 0.011), mat=LIP, bucket=skin_fine_parts, segs=24, rings=12)
for s in (1, -1):
    ell(f'LipPeak{s}', (0.02 * s, -0.179, HZ - 0.103), (0.028, 0.016, 0.011), mat=LIP, bucket=skin_fine_parts, segs=20, rings=10)
ell('LowerLip', (0, -0.172, HZ - 0.122), (0.048, 0.022, 0.014), mat=LIP, bucket=skin_fine_parts, segs=24, rings=12)
capsule('MouthLine', (-0.04, -0.185, HZ - 0.113), (0.04, -0.185, HZ - 0.113), 0.0035, 0.0035, mat=SKIN_D, bucket=skin_fine_parts, segs=12, rings=6)
# ---- eyes (separate crisp objects)
for s in (1, -1):
    ex = 0.071 * s
    ell(f'Eyeball{s}', (ex, -0.143, HZ + 0.018), (0.034, 0.034, 0.034), mat=EYE_W, bucket=eye_parts, segs=28, rings=18)
    ell(f'Iris{s}', (ex, -0.173, HZ + 0.018), (0.0185, 0.0085, 0.0185), mat=EYE_IRIS, bucket=eye_parts, segs=24, rings=12)
    ell(f'Pupil{s}', (ex, -0.178, HZ + 0.018), (0.0085, 0.005, 0.0085), mat=BLACK, bucket=eye_parts, segs=20, rings=10)
    ell(f'EyeGlint{s}', (ex + 0.007, -0.1815, HZ + 0.026), (0.0038, 0.003, 0.0038), mat=GLINT, bucket=eye_parts, segs=10, rings=6)
print('STAGE face ok')

# ================================================================== HAIR & BEARD BASE MASSES (dark, fused separately)
beard_parts = []
ell('HairCapTop', (0, 0.04, HZ + 0.105), (0.168, 0.175, 0.115), mat=BEARD_MASS, bucket=beard_parts)
ell('HairCapBack', (0, 0.1, HZ + 0.02), (0.155, 0.12, 0.15), mat=BEARD_MASS, bucket=beard_parts)
ell('HairCapR', (0.14, 0.04, HZ + 0.03), (0.05, 0.11, 0.11), mat=BEARD_MASS, bucket=beard_parts)
ell('HairCapL', (-0.14, 0.04, HZ + 0.03), (0.05, 0.11, 0.11), mat=BEARD_MASS, bucket=beard_parts)
for s in (1, -1):
    ell(f'Sideburn{s}', (0.148 * s, -0.03, HZ + 0.0), (0.022, 0.035, 0.075), mat=BEARD_MASS, bucket=beard_parts)
    ell(f'BeardCheek{s}', (0.118 * s, -0.07, HZ - 0.115), (0.03, 0.055, 0.075), mat=BEARD_MASS, bucket=beard_parts)
    ell(f'BeardJaw{s}', (0.085 * s, -0.085, HZ - 0.185), (0.055, 0.07, 0.065), mat=BEARD_MASS, bucket=beard_parts)
    ell(f'BeardSoulPatch{s}', (0.018 * s, -0.172, HZ - 0.15), (0.02, 0.02, 0.025), mat=BEARD_MASS, bucket=beard_parts)
    ell(f'MustacheBase{s}', (0.03 * s, -0.178, HZ - 0.094), (0.035, 0.018, 0.014), rot=(0, 0, math.radians(10 * s)), mat=BEARD_MASS, bucket=beard_parts)
ell('BeardChin', (0, -0.14, HZ - 0.215), (0.08, 0.065, 0.07), mat=BEARD_MASS, bucket=beard_parts)
ell('BeardUnder', (0, -0.075, HZ - 0.235), (0.085, 0.08, 0.065), mat=BEARD_MASS, bucket=beard_parts)
print('STAGE hair base ok')

# ================================================================== HAIR / BEARD / EYEBROW STRANDS (curve tubes)
HAIR_CURL2 = make_mat('HairCurlLight', (0.03, 0.017, 0.009), roughness=0.48, coat=0.12, hair=True)


def make_curves_object(name, strands, mat, depth, bevel_res=2, res_u=1):
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '3D'
    cu.fill_mode = 'FULL'
    cu.bevel_depth = depth
    cu.bevel_resolution = bevel_res
    cu.resolution_u = res_u
    cu.use_fill_caps = True
    for pts, radii in strands:
        sp = cu.splines.new('POLY')
        sp.points.add(len(pts) - 1)
        for i, ((x, y, z), r) in enumerate(zip(pts, radii)):
            p_ = sp.points[i]
            p_.co = (x, y, z, 1.0)
            p_.radius = r
    ob = bpy.data.objects.new(name, cu)
    bpy.context.collection.objects.link(ob)
    ob.data.materials.append(mat)
    return ob


def curl_strand(p0, axis, length, helix_r, turns, phase, r0, r_tip=0.22, n=18, bend=None):
    axis = axis.normalized()
    ref = Vector((0, 0, 1)) if abs(axis.z) < 0.9 else Vector((1, 0, 0))
    e1 = axis.cross(ref).normalized()
    e2 = axis.cross(e1).normalized()
    pts = []
    rad = []
    for i in range(n):
        t = i / (n - 1)
        th = phase + turns * math.tau * t
        hr = helix_r * (0.42 + 0.58 * math.sin(math.pi * min(1.0, t * 1.1 + 0.1)))
        c = p0 + axis * (length * t) + (bend * (t * t) if bend is not None else Vector((0, 0, 0)))
        p_ = c + (e1 * math.cos(th) + e2 * math.sin(th)) * hr
        pts.append((p_.x, p_.y, p_.z))
        rad.append(r0 * (1 - (1 - r_tip) * (t ** 1.3)))
    return pts, rad


scalp_curls_dark = []
scalp_curls_light = []
HC = Vector((0, 0.02, HZ + 0.03))
HRAD = Vector((0.166, 0.188, 0.198))
tries = 0
while len(scalp_curls_dark) + len(scalp_curls_light) < 920 and tries < 20000:
    tries += 1
    # random sphere direction
    u = random.uniform(-1, 1)
    phi = random.uniform(0, math.tau)
    sq = math.sqrt(max(0.0, 1 - u * u))
    d = Vector((sq * math.cos(phi), sq * math.sin(phi), u))
    if d.z < -0.28:
        continue
    # exclude face region (front lower) and ears
    if d.y < 0.08 and d.z < 0.42:
        continue
    p0 = HC + Vector((HRAD.x * d.x, HRAD.y * d.y, HRAD.z * d.z))
    nrm = Vector((d.x / HRAD.x, d.y / HRAD.y, d.z / HRAD.z)).normalized()
    down = Vector((0, 0.08, -1.0))
    axis = (nrm * 0.75 + down * 0.42 + Vector((random.uniform(-0.25, 0.25), random.uniform(-0.2, 0.2), random.uniform(-0.2, 0.25)))).normalized()
    L = random.uniform(0.065, 0.15)
    hr = random.uniform(0.016, 0.032)
    turns = random.uniform(1.1, 2.2)
    phase = random.uniform(0, math.tau)
    r0 = random.uniform(0.55, 1.0)
    strand = curl_strand(p0, axis, L, hr, turns, phase, r0, r_tip=0.18, n=18)
    if random.random() < 0.72:
        scalp_curls_dark.append(strand)
    else:
        scalp_curls_light.append(strand)
# forehead curls / locks
for k in range(18):
    x = random.uniform(-0.115, 0.115)
    z0 = HZ + random.uniform(0.10, 0.145)
    y0 = -math.sqrt(max(0.0001, 1 - (x / 0.166) ** 2 - ((z0 - (HZ + 0.03)) / 0.198) ** 2)) * 0.188 + 0.02
    p0 = Vector((x, min(y0, -0.03), z0))
    axis = Vector((x * 3.0, -0.25, -1.0)).normalized()
    st = curl_strand(p0, axis, random.uniform(0.055, 0.10), random.uniform(0.012, 0.02), random.uniform(0.9, 1.6), random.uniform(0, math.tau), random.uniform(0.55, 0.9), n=16)
    (scalp_curls_light if k % 3 == 0 else scalp_curls_dark).append(st)

hair_dark_obj = make_curves_object('ChironHairDark', scalp_curls_dark, HAIR_CURL, 0.0075, bevel_res=2)
hair_light_obj = make_curves_object('ChironHairLight', scalp_curls_light, HAIR_CURL2, 0.0075, bevel_res=2)
print('STAGE scalp curls:', len(scalp_curls_dark) + len(scalp_curls_light))

# ---- beard curls + moustache
beard_curls_dark = []
beard_curls_light = []
count = 0
while count < 620:
    count += 1
    mode = random.random()
    if mode < 0.5:
        # chin / under-chin
        x = random.uniform(-0.075, 0.075)
        y = random.uniform(-0.175, -0.06)
        z = random.uniform(HZ - 0.275, HZ - 0.175)
        axis = Vector((x * 2.2, -0.18, -1.0))
        L = random.uniform(0.065, 0.16)
    else:
        # jaw sides
        s = random.choice((1, -1))
        x = s * random.uniform(0.055, 0.128)
        y = random.uniform(-0.12, -0.015)
        z = random.uniform(HZ - 0.245, HZ - 0.13)
        axis = Vector((x * 2.5, -0.22, -1.0))
        L = random.uniform(0.055, 0.125)
    if abs(x) < 0.052 and y < -0.155 and z > HZ - 0.14:
        continue  # keep lips free
    hr = random.uniform(0.009, 0.019)
    st = curl_strand(Vector((x, y, z)), axis.normalized(), L, hr, random.uniform(0.7, 1.6), random.uniform(0, math.tau), random.uniform(0.55, 1.0), n=16)
    (beard_curls_light if count % 4 == 0 else beard_curls_dark).append(st)
# moustache
for k in range(150):
    sx = random.choice((1, -1))
    x = sx * random.uniform(0.004, 0.05)
    y = -0.185 + abs(x) * 0.08 + random.uniform(-0.004, 0.004)
    z = HZ - 0.092 + random.uniform(-0.006, 0.006)
    axis = Vector((sx * 0.62, -0.12, -0.78)).normalized()
    st = curl_strand(Vector((x, y, z)), axis, random.uniform(0.028, 0.055), random.uniform(0.004, 0.008), random.uniform(0.3, 0.7), random.uniform(0, math.tau), random.uniform(0.5, 0.9), r_tip=0.3, n=12)
    (beard_curls_light if k % 5 == 0 else beard_curls_dark).append(st)
beard_dark_obj = make_curves_object('ChironBeardDark', beard_curls_dark, HAIR_CURL, 0.0062, bevel_res=2)
beard_light_obj = make_curves_object('ChironBeardLight', beard_curls_light, HAIR_CURL2, 0.0062, bevel_res=2)
print('STAGE beard curls:', len(beard_curls_dark) + len(beard_curls_light))

# ---- eyebrows
brow_strands = []
for s in (1, -1):
    for k in range(70):
        t = random.uniform(0, 1)
        x = s * (0.016 + 0.108 * t)
        y = -0.176 + 0.042 * t + random.uniform(-0.004, 0.004)
        z = HZ + 0.05 + 0.024 * math.sin(t * math.pi) + random.uniform(-0.005, 0.005)
        axis = Vector((s * 0.88, 0.18 + 0.2 * t, 0.5 - 0.95 * t)).normalized()
        pts = []
        rad = []
        n = 7
        for i in range(n):
            tt = i / (n - 1)
            p_ = Vector((x, y, z)) + axis * (0.03 * tt) + Vector((0, -0.004 * math.sin(tt * math.pi), 0))
            pts.append((p_.x, p_.y, p_.z))
            rad.append(0.9 * (1 - 0.72 * tt))
        brow_strands.append((pts, rad))
brow_obj = make_curves_object('ChironBrows', brow_strands, BROW, 0.0036, bevel_res=1)
print('STAGE brows ok')

# ================================================================== ACCESSORIES
def oell(name, loc, scale, direction, mat=GOLD, bucket=None, segs=14, rings=8):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=1.0, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = scale
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = Vector(direction).normalized().to_track_quat('Z', 'Y')
    o.data.materials.append(mat)
    (bucket if bucket is not None else gold_parts).append(smooth_obj(o))
    return o


def torus_axis(name, loc, axis, major, minor, mat=GOLD, bucket=None, flatten=1.0):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, location=loc, major_segments=48, minor_segments=14)
    o = bpy.context.active_object
    o.name = name
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = Vector(axis).normalized().to_track_quat('Z', 'Y')
    if flatten != 1.0:
        o.scale = (1, flatten, 1)
    o.data.materials.append(mat)
    (bucket if bucket is not None else gold_parts).append(smooth_obj(o))
    return o


def cone_dir(name, a, b, r1, r2, mat, bucket, segs=24):
    pa, pb = Vector(a), Vector(b)
    vec = pb - pa
    bpy.ops.mesh.primitive_cone_add(vertices=segs, radius1=r1, radius2=r2, depth=vec.length, location=(pa + pb) / 2)
    o = bpy.context.active_object
    o.name = name
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = vec.to_track_quat('Z', 'Y')
    o.data.materials.append(mat)
    (bucket if bucket is not None else gold_parts).append(smooth_obj(o))
    return o


# ---- golden laurel wreath (two branches, leaves + berries)
for s in (1, -1):
    pts = []
    NB = 30
    for i in range(NB):
        t = i / (NB - 1)
        az = math.radians(-90 + s * (16 + t * 104))
        x = 0.2 * math.cos(az)
        y = 0.222 * math.sin(az) + 0.02
        z = HZ + 0.185 + 0.05 * math.sin(t * math.pi * 0.92) - 0.035 * t
        pts.append(Vector((x, y, z)))
    for i in range(NB - 1):
        capsule(f'WreathStem{s}{i}', pts[i], pts[i + 1], 0.008, 0.0075, mat=GOLD, bucket=gold_parts, segs=10, rings=6)
    for i in range(2, NB - 1, 1):
        p_ = pts[i]
        d = (pts[i + 1] - pts[i - 1]).normalized()
        rad = Vector((p_.x, p_.y - 0.02, 0)).normalized()
        for row in (-1, 1):
            lp = p_ + rad * (0.012 * row) + d * 0.012 + Vector((0, 0, 0.004 * row))
            ldir = (d * 0.75 + rad * (0.55 * row) + Vector((0, 0, 0.18))).normalized()
            oell(f'LaurelLeaf{s}{i}{row}', lp, (0.0065, 0.017, 0.044), ldir, mat=GOLD, bucket=gold_parts, segs=14, rings=8)
        if i % 6 == 0:
            ell(f'LaurelBerry{s}{i}', p_ + rad * 0.02 + Vector((0, 0, -0.008)), (0.008, 0.008, 0.008), mat=GOLD_D, bucket=gold_parts, segs=12, rings=8)

# ---- champion gold chain (rope of links + beads) and medallion
CH_N = 46
ch_pts = []
for i in range(CH_N):
    a = math.radians(-70 + 140 * i / (CH_N - 1))
    x = 0.32 * math.sin(a)
    y = 0.02 - 0.42 * math.cos(a)
    c = (math.cos(a) - math.cos(math.radians(70))) / (1 - math.cos(math.radians(70)))
    z = 1.82 - 0.235 * (max(0.0, c) ** 0.85)
    ch_pts.append(Vector((x, y, z)))
for i in range(CH_N - 1):
    capsule(f'ChainLink{i}', ch_pts[i], ch_pts[i + 1], 0.0095, 0.0095, mat=GOLD, bucket=gold_parts, segs=10, rings=6)
    if i % 2 == 0:
        ell(f'ChainBead{i}', (ch_pts[i] + ch_pts[i + 1]) / 2, (0.0115, 0.0115, 0.0115), mat=GOLD, bucket=gold_parts, segs=12, rings=8)
# medallion
MED = Vector((0, -0.43, 1.56))
cyl('MedallionDisc', MED + Vector((0, 0.012, 0)), 0.078, 0.022, GOLD, rot=(math.radians(90), 0, 0), bucket=gold_parts, verts=64)
torus('MedallionRim', (MED.x, MED.y, MED.z), 0.08, 0.013, GOLD, rot=(math.radians(90), 0, 0), bucket=gold_parts)
torus('MedallionInner', (MED.x, MED.y - 0.012, MED.z), 0.052, 0.007, GOLD_D, rot=(math.radians(90), 0, 0), bucket=gold_parts)
ell('MedallionGem', (MED.x, MED.y - 0.016, MED.z), (0.038, 0.02, 0.038), mat=SAPPHIRE, bucket=gem_parts, segs=28, rings=16)
for k in range(16):
    ang = math.radians(k * 22.5)
    ell(f'MedallionStud{k}', (MED.x + 0.066 * math.cos(ang), MED.y - 0.008, MED.z + 0.066 * math.sin(ang)), (0.008, 0.008, 0.008), mat=GOLD_D, bucket=gold_parts, segs=12, rings=8)

# ---- armbands + leather bracers with gold rims
for s in (1, -1):
    S, E, W = SH(s), EL(s), WR(s)
    arm_axis = (E - S).normalized()
    mid = S.lerp(E, 0.42)
    torus_axis(f'Armband{s}', mid, arm_axis, 0.104, 0.014, mat=GOLD)
    torus_axis(f'ArmbandEdge{s}', mid + arm_axis * 0.024, arm_axis, 0.1, 0.007, mat=GOLD_D)
    # wrist cuffs (leather + gold bands)
    fa = (W - E).normalized()
    for (t0, t1, r0, r1) in ((0.70, 0.92, 0.070, 0.060),):
        a_ = E.lerp(W, t0)
        b_ = E.lerp(W, t1)
        cone_dir(f'Bracer{s}', a_, b_, r0, r1, LEATHER, strap_parts, segs=28)
        torus_axis(f'BracerRimA{s}', a_, fa, r0 + 0.004, 0.008, mat=GOLD)
        torus_axis(f'BracerRimB{s}', b_, fa, r1 + 0.004, 0.008, mat=GOLD)
    # kilt straps: leather pteruges with gold tips around hips
    # (built below per angle)

# ---- belt, weighted champion plate, loincloth fabric
torus('BeltLeather', (0, 0.02, 1.115), 0.288, 0.034, LEATHER, scale=(1.0, 0.74, 0.85), bucket=strap_parts)
torus('BeltTop', (0, 0.02, 1.145), 0.288, 0.012, GOLD, scale=(1.0, 0.74, 0.9))
torus('BeltBottom', (0, 0.02, 1.085), 0.292, 0.012, GOLD, scale=(1.0, 0.74, 0.9))
# meander pattern on the front of the belt
for i in range(-12, 13):
    a = math.radians(i * 6.0)
    bx = 0.296 * math.sin(a)
    by = 0.02 - 0.296 * 0.74 * math.cos(a)
    if i % 2 == 0:
        box(f'BeltKey{i}', (bx, by, 1.115), (0.014, 0.016, 0.032), GOLD, rot=(0, 0, a), bucket=gold_parts)
    else:
        box(f'BeltKeyBar{i}', (bx, by, 1.128), (0.02, 0.016, 0.008), GOLD, rot=(0, 0, a), bucket=gold_parts)
# champion belt plate
ell('BeltPlate', (0, -0.245, 1.122), (0.095, 0.028, 0.075), mat=GOLD, bucket=gold_parts, segs=28, rings=14)
ell('BeltPlateInner', (0, -0.266, 1.122), (0.065, 0.016, 0.05), mat=GOLD_D, bucket=gold_parts, segs=24, rings=12)
ell('BeltGem', (0, -0.281, 1.122), (0.035, 0.016, 0.034), mat=SAPPHIRE, bucket=gem_parts, segs=24, rings=14)
for s in (1, -1):
    ell(f'BeltWing{s}', (0.105 * s, -0.225, 1.122), (0.05, 0.02, 0.05), rot=(0, 0, math.radians(-18 * s)), mat=GOLD, bucket=gold_parts, segs=20, rings=10)
    ell(f'BeltWingGem{s}', (0.12 * s, -0.243, 1.122), (0.014, 0.01, 0.014), mat=NEON, bucket=gem_parts, segs=14, rings=8)
# loincloth front flap (pleated fabric)
NFL = 18
for i in range(NFL):
    u = i / (NFL - 1)
    x = (u - 0.5) * 0.24
    fold = 0.012 * math.sin(u * math.pi * 8.0) + 0.008 * math.sin(u * 17.0)
    box(f'LoinFold{i}', (x, -0.195 - 0.012 * abs(u - 0.5), 0.99), (0.017, 0.012, 0.19 + 0.018 * math.sin(u * math.pi * 3.0)), FABRIC, rot=(math.radians(-4), 0, 0), bucket=cape_parts)
box('LoinCloth', (0, -0.11, 0.99), (0.26, 0.13, 0.14), FABRIC, bucket=cape_parts, bevel=0.02)
box('LoinClothBack', (0, 0.13, 0.99), (0.3, 0.12, 0.15), FABRIC, bucket=cape_parts, bevel=0.03)

# ---- pteruges (leather strips with gold tips) around the belt
for i in range(-7, 8):
    a = math.radians(i * 15.0)
    px = 0.30 * math.sin(a)
    py = 0.02 - 0.222 * math.cos(a)
    length = 0.2 if i % 2 == 0 else 0.175
    box(f'Pteruges{i}', (px, py, 1.085 - length / 2), (0.05, 0.016, length), LEATHER_L if i % 2 else LEATHER, rot=(math.radians(-9), 0, a), bucket=strap_parts, bevel=0.008)
    box(f'PterugesTip{i}', (px + 0.012 * math.sin(a) * 0.0, py - 0.022 - 0.0 * math.cos(a), 1.085 - length - 0.005), (0.05, 0.019, 0.032), GOLD, rot=(math.radians(-9), 0, a), bucket=gold_parts, bevel=0.006)
    ell(f'PterugesStud{i}', (px, py - 0.016 * max(0.25, math.cos(a)), 1.055), (0.012, 0.01, 0.012), mat=GOLD_D, bucket=gold_parts, segs=12, rings=8)

# ---- chlamys (cape) draped behind shoulders — parametric mesh with folds
def build_cape():
    NU, NV = 44, 30
    verts = []
    for j in range(NV):
        v = j / (NV - 1)
        for i in range(NU):
            u = (i / (NU - 1)) * 2 - 1
            w = 0.37 + 0.36 * (v ** 0.8)
            x = 0.05 * v + u * w
            y = 0.10 + 0.17 * v + 0.16 * (u * u) * (1 - 0.35 * v)
            y += 0.042 * math.sin(u * 6.5 * math.pi + 0.5) * (0.2 + 0.8 * v)
            y += 0.02 * math.sin(v * 8.0 + u * 4.0) * (0.25 + 0.75 * v)
            z = 1.82 - 1.04 * v - 0.03 * (1 - u * u) * (1 - v)
            verts.append((x, y, z))
    faces = []
    for j in range(NV - 1):
        for i in range(NU - 1):
            a = j * NU + i
            faces.append((a, a + 1, a + NU + 1, a + NU))
    me = bpy.data.meshes.new('ChlamysMesh')
    me.from_pydata(verts, [], faces)
    me.update()
    ob = bpy.data.objects.new('Chlamys', me)
    bpy.context.collection.objects.link(ob)
    ob.data.materials.append(FABRIC)
    for p_ in me.polygons:
        p_.use_smooth = True
    sol = ob.modifiers.new('Solidify', 'SOLIDIFY')
    sol.thickness = 0.012
    sol.offset = 0.0
    sub = ob.modifiers.new('Subsurf', 'SUBSURF')
    sub.levels = 1
    sub.render_levels = 1
    bpy.context.view_layer.objects.active = ob
    for o_ in bpy.context.selected_objects:
        o_.select_set(False)
    ob.select_set(True)
    try:
        bpy.ops.object.modifier_apply(modifier='Solidify')
        bpy.ops.object.modifier_apply(modifier='Subsurf')
    except Exception as e:  # noqa: BLE001
        print('CAPE_MOD_WARN', e)
    ob.select_set(False)
    cape_parts.append(ob)
    # gold trim along bottom edge
    bottom = [verts[(NV - 1) * NU + i] for i in range(NU)]
    cu = bpy.data.curves.new('CapeTrim', 'CURVE')
    cu.dimensions = '3D'
    cu.fill_mode = 'FULL'
    cu.bevel_depth = 0.009
    cu.bevel_resolution = 2
    sp = cu.splines.new('POLY')
    sp.points.add(len(bottom) - 1)
    for i, (x, y, z) in enumerate(bottom):
        sp.points[i].co = (x, y + 0.008, z + 0.004, 1.0)
        sp.points[i].radius = 1.0
    tr = bpy.data.objects.new('CapeTrim', cu)
    bpy.context.collection.objects.link(tr)
    tr.data.materials.append(GOLD)
    gold_parts.append(tr)
    return ob


build_cape()
print('STAGE accessories ok')

# ---- energy arcs (hype frame) + golden sparkles (party frame)
def arc(name, pts, r=0.011):
    pts = [Vector(p_) for p_ in pts]
    for i in range(len(pts) - 1):
        capsule(f'{name}_{i}', pts[i], pts[i + 1], r, r, mat=NEON, bucket=energy_parts, segs=10, rings=6)


arc('ArcL', [(0.50, -0.4, 1.48), (0.6, -0.45, 1.6), (0.52, -0.42, 1.68), (0.66, -0.46, 1.8), (0.58, -0.4, 1.9), (0.72, -0.36, 2.0)], 0.011)
arc('ArcR', [(-0.5, -0.4, 1.48), (-0.6, -0.45, 1.6), (-0.52, -0.42, 1.68), (-0.66, -0.46, 1.8), (-0.58, -0.4, 1.9), (-0.72, -0.36, 2.0)], 0.011)
arc('ArcHeadL', [(0.16, -0.16, 2.34), (0.26, -0.14, 2.4), (0.2, -0.12, 2.46), (0.32, -0.08, 2.52)], 0.008)
arc('ArcHeadR', [(-0.16, -0.16, 2.34), (-0.26, -0.14, 2.4), (-0.2, -0.12, 2.46), (-0.32, -0.08, 2.52)], 0.008)
for o_ in energy_parts:
    o_.hide_render = True
for i, (sx, sy, sz, sr) in enumerate([(0.86, -0.2, 2.32, 0.028), (-0.86, -0.18, 2.28, 0.024), (0.94, -0.1, 1.72, 0.022), (-0.94, -0.12, 1.9, 0.026),
                                      (0.74, -0.15, 0.34, 0.022), (-0.8, -0.15, 0.44, 0.028), (0.4, -0.4, 2.46, 0.024), (-0.44, -0.38, 2.48, 0.028),
                                      (0.64, -0.3, 2.14, 0.02), (-0.66, -0.32, 2.2, 0.02)]):
    ell(f'Sparkle{i}', (sx, sy, sz), (sr, sr, sr), mat=GOLD if i % 2 else NEON, bucket=sparkle_parts, segs=12, rings=8)
for o_ in sparkle_parts:
    o_.hide_render = True

# ================================================================== FUSE & JOIN
def join_meshes(objs, name):
    meshes = [o for o in objs if o.type == 'MESH']
    others = [o for o in objs if o.type != 'MESH']
    if not meshes:
        return None
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    bpy.ops.object.join()
    obj = bpy.context.active_object
    obj.name = name
    return obj, others


def fuse(objs, name, voxel, smooth_iters, factor=0.5):
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    bpy.ops.object.join()
    obj = bpy.context.active_object
    obj.name = name
    try:
        obj.data.remesh_voxel_size = voxel
        obj.data.remesh_voxel_adaptivity = 0.0
        bpy.ops.object.select_all(action='DESELECT')
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.voxel_remesh()
        mod = obj.modifiers.new('Smooth', 'SMOOTH')
        mod.factor = factor
        mod.iterations = smooth_iters
        bpy.ops.object.modifier_apply(modifier=mod.name)
        for p_ in obj.data.polygons:
            p_.use_smooth = True
    except Exception as e:  # noqa: BLE001
        print('FUSE_WARN', name, e)
    obj.select_set(False)
    return obj


import time as _time
_t0 = _time.time()
body = fuse(skin_parts, 'ChironBody', 0.0068, 5, 0.5)
print('FUSED body verts', len(body.data.vertices), 'sec', round(_time.time() - _t0, 1))
beard_mass = fuse(beard_parts, 'ChironBeardMass', 0.0075, 4, 0.5)
print('FUSED beard mass verts', len(beard_mass.data.vertices), 'sec', round(_time.time() - _t0, 1))

fine_res = join_meshes(skin_fine_parts, 'ChironSkinFine')
fine = fine_res[0] if fine_res else None
eyes = join_meshes(eye_parts, 'ChironEyes')[0]
gold_res = join_meshes(gold_parts, 'ChironGold')
gold = gold_res[0]
gold_others = gold_res[1]
strap_res = join_meshes(strap_parts, 'ChironStraps')
straps = strap_res[0]
gem_res = join_meshes(gem_parts, 'ChironGems')
gems = gem_res[0]
cape_res = join_meshes(cape_parts, 'ChironFabric')
cape = cape_res[0]
ped_res = join_meshes(pedestal_parts, 'ChironPedestal')
pedestal = ped_res[0]
energy = join_meshes(energy_parts, 'ChironEnergy')
energy = energy[0] if energy else None
sparkles = join_meshes(sparkle_parts, 'ChironSparkles')
sparkles = sparkles[0] if sparkles else None
for o_ in (energy, sparkles):
    if o_ is not None:
        o_.hide_render = True

figure_objs = [body, beard_mass, fine, eyes, gold, straps, gems, cape, hair_dark_obj, hair_light_obj,
               beard_dark_obj, beard_light_obj, brow_obj, energy, sparkles] + list(gold_others)
figure_objs = [o_ for o_ in figure_objs if o_ is not None]
print('STAGE join ok; figure parts:', len(figure_objs), 'sec', round(_time.time() - _t0, 1))

# ================================================================== ROOT / WORLD / LIGHTS / CAMERA
root = bpy.data.objects.new('ChironRoot', None)
bpy.context.collection.objects.link(root)
root.location = (0, 0, 0)
for o_ in figure_objs:
    o_.parent = root

world = bpy.data.worlds.new('ChironWorld')
bpy.context.scene.world = world
world.use_nodes = True
ntw = world.node_tree
bg = ntw.nodes['Background']
bg.inputs[0].default_value = (0.02, 0.028, 0.05, 1.0)
bg.inputs[1].default_value = 0.35


def area_light(name, loc, energy, color, size, target=(0, 0, 1.25), spread=180.0):
    ld = bpy.data.lights.new(name, 'AREA')
    ld.energy = energy
    ld.color = color
    ld.size = size
    try:
        ld.spread = math.radians(spread)
    except Exception:
        pass
    lo = bpy.data.objects.new(name, ld)
    bpy.context.collection.objects.link(lo)
    lo.location = loc
    lo.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return lo


area_light('KeyWarm', (2.4, -3.6, 3.9), 520, (1.0, 0.86, 0.68), 1.8)
area_light('FillCool', (-3.2, -2.6, 2.2), 150, (0.45, 0.62, 1.0), 3.0)
area_light('RimBlue', (1.1, 3.3, 3.3), 760, (0.28, 0.5, 1.0), 1.6)
area_light('RimGold', (-1.9, 3.0, 2.6), 380, (1.0, 0.68, 0.36), 1.3)
area_light('TopHair', (0.0, -0.4, 4.3), 110, (1.0, 0.82, 0.6), 1.6)
area_light('LowBounce', (0.0, -2.6, 0.3), 60, (0.28, 0.5, 1.0), 1.8)

cam_data = bpy.data.cameras.new('Cam')
cam_data.type = 'ORTHO'
cam_data.ortho_scale = 3.02
cam = bpy.data.objects.new('Cam', cam_data)
bpy.context.collection.objects.link(cam)
cam.location = (0.0, -9.0, 1.2)
cam.rotation_euler = (math.radians(90), 0, 0)
bpy.context.scene.camera = cam

scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.render.film_transparent = True
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.image_settings.compression = 50
scene.render.resolution_percentage = 100
scene.render.use_persistent_data = True
scene.cycles.samples = 96
scene.cycles.use_adaptive_sampling = True
scene.cycles.adaptive_threshold = 0.03
scene.cycles.use_denoising = True
try:
    scene.cycles.denoiser = 'OPENIMAGEDENOISE'
except Exception:
    pass
try:
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 4
    scene.cycles.transmission_bounces = 4
    scene.cycles.transparent_max_bounces = 8
    scene.cycles.caustics_reflective = False
    scene.cycles.caustics_refractive = False
except Exception:
    pass
try:
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.view_settings.exposure = 0.0
except Exception as e:  # noqa: BLE001
    print('VIEW_WARN', e)

# GPU (OptiX) with CPU fallback
use_gpu = False
try:
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'OPTIX'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type in ('OPTIX', 'CUDA')
    scene.cycles.device = 'GPU'
    use_gpu = True
    print('CYCLES_GPU', [(d.name, d.type, d.use) for d in prefs.devices])
except Exception as e:  # noqa: BLE001
    print('GPU_WARN', e)
    scene.cycles.device = 'CPU'


def render(name, *, rot=(0, 0, 0), dz=0.0, dx=0.0, scale=None, camz=None, energy_on=False, sparkles_on=False,
           res=1024, samples=None):
    root.rotation_euler = tuple(math.radians(v) for v in rot)
    root.location = (dx, 0, dz)
    cam_data.ortho_scale = scale or 3.02
    cam.location.z = camz if camz is not None else 1.20
    if energy is not None:
        energy.hide_render = not energy_on
    if sparkles is not None:
        sparkles.hide_render = not sparkles_on
    scene.render.resolution_x = res
    scene.render.resolution_y = res
    if samples:
        scene.cycles.samples = samples
    scene.render.filepath = os.path.join(OUT, name)
    t_ = _time.time()
    bpy.ops.render.render(write_still=True)
    print('RENDERED', name, 'sec', round(_time.time() - t_, 1))


print('START renders; gpu=', use_gpu)
render('chugger_main.png', samples=128)
render('chugger_idle.png', rot=(-1.6, 0.0, 2.4), dz=0.0, camz=1.20, samples=96)
render('chugger_hype.png', rot=(-5.0, 3.0, -5.0), dz=0.012, dx=-0.01, scale=2.98, camz=1.2, energy_on=True, samples=112)
render('chugger_party.png', rot=(2.5, -6.0, 5.0), dz=0.035, dx=0.01, scale=2.9, camz=1.22, sparkles_on=True, samples=112)
render('chugger_talk_1.png', rot=(-1.2, 0.0, 0.8), dz=0.004, camz=1.20, samples=88)
render('chugger_talk_2.png', rot=(1.0, 0.0, -0.8), dz=-0.003, camz=1.20, samples=88)
render('chugger_breath_1.png', rot=(0.0, 0.0, 0.0), dz=0.0, camz=1.20, res=384, samples=64)
render('chugger_breath_2.png', rot=(-0.4, 0.0, 0.8), dz=0.005, camz=1.20, res=384, samples=64)
render('chugger_breath_3.png', rot=(-0.7, 0.0, 0.0), dz=0.009, camz=1.20, res=384, samples=64)
render('chugger_breath_4.png', rot=(-0.4, 0.0, -0.8), dz=0.005, camz=1.20, res=384, samples=64)
root.rotation_euler = (0, 0, 0)
root.location = (0, 0, 0)
if energy is not None:
    energy.hide_render = True
if sparkles is not None:
    sparkles.hide_render = True
print('DONE', OUT, 'total sec', round(_time.time() - _t0, 1))
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'kalos_chugger.blend'))
