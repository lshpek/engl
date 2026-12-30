"""KALOS "Chiron" — huge bearded curly-haired Greek champion (Blender 5.3, EEVEE, no external assets).

Relaxed natural standing pose (arms hanging at the sides), heroic Greek proportions:
boulder shoulders, big traps, thick arms, deep chest, abs, heavy legs, long curly beard.
Body parts are fused with voxel remesh + smoothed for an organic sculpted look; slightly dark bronze
skin + cool blue rim light so the figure sits well on the dark KALOS UI.

Run: blender.exe -b --factory-startup -P build_chugger.py -- <out_dir>
"""
import bpy
import math
import os
import sys
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = argv[0] if argv else os.path.join(os.environ.get('TEMP', '.'), 'kalos-chugger-render')
os.makedirs(OUT, exist_ok=True)

for obj in list(bpy.data.objects):
    bpy.data.objects.remove(obj, do_unlink=True)
for coll in list(bpy.data.collections):
    bpy.data.collections.remove(coll)


def mat(name, color, metallic=0.0, roughness=0.3, emission=None, strength=0.0, coat=0.0, sss=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*color, 1.0)
    b.inputs['Metallic'].default_value = metallic
    b.inputs['Roughness'].default_value = roughness
    if emission is not None:
        b.inputs['Emission Color'].default_value = (*emission, 1.0)
        b.inputs['Emission Strength'].default_value = strength
    for key, val in (('Coat Weight', coat), ('Coat Roughness', 0.08), ('Subsurface Weight', sss), ('Subsurface Radius', (0.12, 0.05, 0.03))):
        if key in b.inputs:
            try:
                b.inputs[key].default_value = val
            except Exception:
                pass
    return m


# Slightly darkened palette: fits dark UI, still readable bronze skin / dark hair / gold / sapphire.
SKIN = mat('SkinBronze', (0.36, 0.17, 0.075), roughness=0.36, coat=0.25, sss=0.08)
SKIN_D = mat('SkinDark', (0.24, 0.1, 0.045), roughness=0.4, coat=0.2)
HAIR = mat('HairDark', (0.045, 0.028, 0.016), roughness=0.38, coat=0.3)
HAIR_HI = mat('HairCurl', (0.075, 0.045, 0.024), roughness=0.36, coat=0.35)
BROW = mat('Brow', (0.03, 0.02, 0.012), roughness=0.5)
GOLD = mat('Gold', (0.95, 0.62, 0.11), metallic=1.0, roughness=0.2, coat=0.45)
GOLD_D = mat('GoldDark', (0.34, 0.2, 0.035), metallic=0.95, roughness=0.28, coat=0.35)
SAPPHIRE = mat('Sapphire', (0.025, 0.09, 0.36), metallic=0.35, roughness=0.26, coat=0.6)
NEON = mat('Neon', (0.22, 0.55, 1.0), roughness=0.2, emission=(0.22, 0.55, 1.0), strength=5.5)
EYE_W = mat('EyeWhite', (0.82, 0.78, 0.68), roughness=0.2, coat=0.5)
IRIS = mat('Iris', (0.2, 0.42, 0.6), roughness=0.15, emission=(0.15, 0.4, 0.7), strength=0.5, coat=0.6)
BLACK = mat('Black', (0.01, 0.01, 0.012), roughness=0.3)
TOOTH = mat('Tooth', (0.86, 0.82, 0.72), roughness=0.25, coat=0.3)
OBSIDIAN = mat('Obsidian', (0.02, 0.024, 0.04), metallic=0.3, roughness=0.14, coat=0.9)
MARBLE_D = mat('MarbleDark', (0.2, 0.2, 0.2), roughness=0.3, coat=0.3)

skin_parts = []
hair_parts = []
gold_parts = []
eye_parts = []
mouth_parts = []
pedestal_parts = []
energy_parts = []
sparkle_parts = []


def add(o, bucket):
    bucket.append(o)
    return o


def smooth(o):
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def sphere(name, loc, scale, material, segs=28, rings=18, rot=(0, 0, 0), bucket=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=1.0, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = scale
    o.data.materials.append(material)
    return add(smooth(o), bucket if bucket is not None else skin_parts)


def cone_limb(name, p_bottom, p_top, r_bottom, r_top, material, verts=24, bucket=None):
    pb = Vector(p_bottom)
    pt = Vector(p_top)
    vec = pt - pb
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r_bottom, radius2=r_top, depth=vec.length, location=(pb + pt) / 2)
    o = bpy.context.active_object
    o.name = name
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = vec.to_track_quat('Z', 'Y')
    o.data.materials.append(material)
    return add(smooth(o), bucket if bucket is not None else skin_parts)


def capsule(name, a, b, r, material=SKIN, flatten=1.0, bucket=None):
    """Rounded capsule approximated by a tapered cone + spheres at both ends."""
    cone_limb(name, a, b, r, r, material, verts=24, bucket=bucket)
    sphere(name + '_a', a, (r, r * flatten, r), material, segs=20, rings=12, bucket=bucket)
    sphere(name + '_b', b, (r, r * flatten, r), material, segs=20, rings=12, bucket=bucket)


def cube(name, loc, scale, material, rot=(0, 0, 0), bucket=None):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = scale
    o.data.materials.append(material)
    return add(o, bucket if bucket is not None else gold_parts)


def torus(name, loc, major, minor, material, rot=(0, 0, 0), scale=(1, 1, 1), bucket=None):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, location=loc, rotation=rot, major_segments=40, minor_segments=12)
    o = bpy.context.active_object
    o.name = name
    o.scale = scale
    o.data.materials.append(material)
    return add(smooth(o), bucket if bucket is not None else gold_parts)


# ================================================================== PEDESTAL (collectible base)
bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=0.66, depth=0.12, location=(0, 0.02, -0.06))
ped = bpy.context.active_object
ped.name = 'Pedestal'
ped.scale = (1.0, 0.9, 1.0)
ped.data.materials.append(OBSIDIAN)
smooth(ped)
add(ped, pedestal_parts)
torus('PedestalRim', (0, 0.02, -0.005), 0.62, 0.03, GOLD, scale=(1.0, 0.9, 1.0), bucket=pedestal_parts)
torus('PedestalGlow', (0, 0.02, 0.004), 0.54, 0.014, NEON, scale=(1.0, 0.9, 1.0), bucket=pedestal_parts)
bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=0.55, depth=0.02, location=(0, 0.02, -0.012))
top = bpy.context.active_object
top.name = 'PedestalTop'
top.scale = (1.0, 0.9, 1.0)
top.data.materials.append(MARBLE_D)
smooth(top)
add(top, pedestal_parts)
for i in range(-10, 11):
    ang = math.radians(i * 9)
    px = math.sin(ang) * 0.668
    py = 0.02 - math.cos(ang) * 0.668 * 0.9
    if i % 2 == 0:
        cube(f'PedMeander{i}', (px, py, -0.06), (0.022, 0.02, 0.05), GOLD, rot=(0, 0, -ang), bucket=pedestal_parts)
    else:
        cube(f'PedMeanderBar{i}', (px, py, -0.04), (0.03, 0.02, 0.014), GOLD, rot=(0, 0, -ang), bucket=pedestal_parts)

# ================================================================== BODY — relaxed standing (arms down)
# ---- feet & legs (shoulder-width, slightly turned out)
for side, s in (('L', 1), ('R', -1)):
    sphere(f'Foot{side}', (0.23 * s, -0.08, 0.055), (0.125, 0.185, 0.06), SKIN, rot=(0, 0, 0.12 * s))
    sphere(f'Heel{side}', (0.23 * s, 0.05, 0.06), (0.085, 0.07, 0.065), SKIN)
    capsule(f'Calf{side}', (0.23 * s, 0.04, 0.13), (0.225 * s, 0.03, 0.47), 0.09, SKIN)
    sphere(f'CalfMuscle{side}', (0.245 * s, 0.075, 0.33), (0.11, 0.1, 0.16), SKIN)
    sphere(f'Shin{side}', (0.225 * s, -0.045, 0.3), (0.075, 0.07, 0.18), SKIN)
    sphere(f'Knee{side}', (0.225 * s, -0.05, 0.53), (0.105, 0.11, 0.11), SKIN)
    capsule(f'Thigh{side}', (0.225 * s, 0.02, 0.56), (0.215 * s, 0.02, 0.99), 0.13, SKIN)
    sphere(f'Quad{side}', (0.235 * s, -0.085, 0.74), (0.155, 0.14, 0.26), SKIN)
    sphere(f'QuadInner{side}', (0.15 * s, -0.06, 0.62), (0.08, 0.09, 0.15), SKIN)
    sphere(f'Ham{side}', (0.235 * s, 0.095, 0.7), (0.13, 0.11, 0.22), SKIN)

# ---- hips, glutes, trunks
sphere('Pelvis', (0, 0.02, 1.02), (0.3, 0.21, 0.17), SKIN)
sphere('GluteL', (0.15, 0.12, 1.0), (0.17, 0.16, 0.18), SKIN)
sphere('GluteR', (-0.15, 0.12, 1.0), (0.17, 0.16, 0.18), SKIN)

# ---- torso: huge V-taper ribcage to waist
cone_limb('Torso', (0, 0.02, 1.04), (0, 0.0, 1.74), 0.27, 0.45, SKIN, verts=48)
sphere('Chest', (0, -0.03, 1.66), (0.47, 0.26, 0.2), SKIN)
# pecs: big slabs
sphere('PecL', (0.215, -0.27, 1.6), (0.255, 0.17, 0.19), SKIN)
sphere('PecR', (-0.215, -0.27, 1.6), (0.255, 0.17, 0.19), SKIN)
sphere('PecCleave', (0, -0.375, 1.58), (0.02, 0.035, 0.12), SKIN_D)
# abs: 4 rows of blocks + lower belly
for i, z in enumerate((1.36, 1.25, 1.14, 1.035)):
    w = 0.075 - i * 0.004
    sphere(f'AbsL{i}', (w, -0.24 - i * 0.004, z), (0.072, 0.055, 0.056), SKIN)
    sphere(f'AbsR{i}', (-w, -0.24 - i * 0.004, z), (0.072, 0.055, 0.056), SKIN)
sphere('AbLine', (0, -0.27, 1.2), (0.012, 0.03, 0.17), SKIN_D)
# obliques + serratus
for s in (1, -1):
    sphere(f'Oblique{s}', (0.215 * s, -0.135, 1.12), (0.085, 0.1, 0.15), SKIN)
    sphere(f'Serratus{s}', (0.29 * s, -0.16, 1.4), (0.055, 0.075, 0.13), SKIN)
    sphere(f'Serratus2{s}', (0.3 * s, -0.14, 1.29), (0.05, 0.07, 0.09), SKIN)
# lats + back
sphere('LatL', (0.35, 0.06, 1.44), (0.18, 0.21, 0.32), SKIN, rot=(0, math.radians(14), 0))
sphere('LatR', (-0.35, 0.06, 1.44), (0.18, 0.21, 0.32), SKIN, rot=(0, math.radians(-14), 0))
sphere('BackMid', (0, 0.18, 1.42), (0.36, 0.16, 0.32), SKIN)
sphere('SpineGroove', (0, 0.3, 1.36), (0.045, 0.05, 0.28), SKIN_D)
# traps: massive sloping from neck to shoulders
sphere('TrapL', (0.24, 0.07, 1.8), (0.26, 0.17, 0.12), SKIN, rot=(0, math.radians(24), 0))
sphere('TrapR', (-0.24, 0.07, 1.8), (0.26, 0.17, 0.12), SKIN, rot=(0, math.radians(-24), 0))
sphere('TrapMid', (0, 0.12, 1.82), (0.18, 0.16, 0.12), SKIN)
# neck thick
sphere('Neck', (0, 0.01, 1.9), (0.155, 0.155, 0.16), SKIN)
sphere('NeckSideL', (0.09, -0.02, 1.89), (0.06, 0.07, 0.12), SKIN, rot=(0, math.radians(-16), 0))
sphere('NeckSideR', (-0.09, -0.02, 1.89), (0.06, 0.07, 0.12), SKIN, rot=(0, math.radians(16), 0))

# ---- arms hanging at the sides, natural relaxed stance (slight elbow bend, fists)
for side, s in (('L', 1), ('R', -1)):
    sphere(f'Delt{side}', (0.6 * s, 0.0, 1.69), (0.225, 0.21, 0.2), SKIN)
    sphere(f'DeltRear{side}', (0.61 * s, 0.09, 1.63), (0.16, 0.15, 0.18), SKIN)
    sphere(f'DeltFront{side}', (0.58 * s, -0.1, 1.68), (0.15, 0.14, 0.15), SKIN)
    # upper arm: shoulder -> elbow
    capsule(f'UpperArm{side}', (0.61 * s, 0.0, 1.62), (0.7 * s, -0.03, 1.2), 0.13, SKIN)
    sphere(f'Bicep{side}', (0.66 * s, -0.11, 1.42), (0.125, 0.12, 0.17), SKIN)
    sphere(f'Tricep{side}', (0.68 * s, 0.07, 1.38), (0.115, 0.11, 0.19), SKIN)
    sphere(f'Elbow{side}', (0.7 * s, -0.03, 1.2), (0.095, 0.1, 0.09), SKIN)
    # forearm: elbow -> wrist, slightly forward
    capsule(f'Forearm{side}', (0.7 * s, -0.03, 1.19), (0.78 * s, -0.13, 0.84), 0.105, SKIN)
    sphere(f'ForearmBulge{side}', (0.735 * s, -0.09, 1.05), (0.115, 0.11, 0.15), SKIN, rot=(0, math.radians(-18 * s), 0))
    sphere(f'Wrist{side}', (0.78 * s, -0.13, 0.84), (0.075, 0.08, 0.07), SKIN)
    # relaxed hand: palm + curled fingers
    sphere(f'Palm{side}', (0.79 * s, -0.16, 0.75), (0.085, 0.075, 0.1), SKIN)
    sphere(f'Knuckles{side}', (0.79 * s, -0.2, 0.7), (0.08, 0.045, 0.05), SKIN)
    for fk in range(4):
        sphere(f'Finger{side}{fk}', (0.755 * s + fk * 0.022 * s, -0.225, 0.665), (0.022, 0.035, 0.045), SKIN)
    sphere(f'Thumb{side}', (0.72 * s, -0.19, 0.76), (0.03, 0.045, 0.045), SKIN, rot=(0, 0, 0.4 * s))

# ================================================================== HEAD (realistic bearded Greek)
HZ = 2.07
sphere('Head', (0, -0.01, HZ), (0.255, 0.255, 0.285), SKIN, segs=40, rings=26)
sphere('Jaw', (0, -0.05, HZ - 0.135), (0.2, 0.2, 0.145), SKIN)
sphere('Chin', (0, -0.17, HZ - 0.22), (0.08, 0.075, 0.06), SKIN)
sphere('JawL', (0.155, -0.06, HZ - 0.12), (0.085, 0.115, 0.1), SKIN)
sphere('JawR', (-0.155, -0.06, HZ - 0.12), (0.085, 0.115, 0.1), SKIN)
sphere('CheekL', (0.135, -0.16, HZ - 0.035), (0.075, 0.075, 0.06), SKIN)
sphere('CheekR', (-0.135, -0.16, HZ - 0.035), (0.075, 0.075, 0.06), SKIN)
sphere('BrowRidge', (0, -0.2, HZ + 0.075), (0.19, 0.075, 0.045), SKIN)
sphere('EarL', (0.262, 0.0, HZ - 0.01), (0.04, 0.062, 0.085), SKIN)
sphere('EarR', (-0.262, 0.0, HZ - 0.01), (0.04, 0.062, 0.085), SKIN)
# aquiline nose
sphere('NoseBridge', (0, -0.25, HZ + 0.01), (0.048, 0.06, 0.085), SKIN)
sphere('NoseTip', (0, -0.305, HZ - 0.05), (0.06, 0.058, 0.048), SKIN)
sphere('NostrilL', (0.038, -0.285, HZ - 0.065), (0.032, 0.035, 0.028), SKIN)
sphere('NostrilR', (-0.038, -0.285, HZ - 0.065), (0.032, 0.035, 0.028), SKIN)
# lips
sphere('UpperLip', (0, -0.238, HZ - 0.108), (0.075, 0.03, 0.02), SKIN_D)
sphere('LowerLip', (0, -0.235, HZ - 0.132), (0.068, 0.03, 0.022), SKIN_D)

# ---- eyes (separate, crisp)
for side, s in (('L', 1), ('R', -1)):
    ex = 0.105 * s
    sphere(f'EyeWhite{side}', (ex, -0.24, HZ + 0.018), (0.05, 0.03, 0.036), EYE_W, segs=20, rings=12, bucket=eye_parts)
    sphere(f'Iris{side}', (ex, -0.262, HZ + 0.016), (0.027, 0.014, 0.028), IRIS, segs=20, rings=12, bucket=eye_parts)
    sphere(f'Pupil{side}', (ex, -0.272, HZ + 0.016), (0.012, 0.008, 0.013), BLACK, segs=16, rings=10, bucket=eye_parts)
    sphere(f'Glint{side}', (ex + 0.01, -0.278, HZ + 0.03), (0.007, 0.005, 0.007), EYE_W, segs=12, rings=8, bucket=eye_parts)
    # thick dark brow, slightly furrowed
    sphere(f'Brow{side}', (0.11 * s, -0.262, HZ + 0.07), (0.085, 0.03, 0.024), BROW, rot=(0, math.radians(-12 * s), 0), bucket=eye_parts)
    # under-eye lid shape (skin) to make the eyes deep-set
    sphere(f'Lid{side}', (0.105 * s, -0.235, HZ + 0.045), (0.06, 0.03, 0.022), SKIN, bucket=skin_parts)

# ---- beard: curly dark mass from sideburns down over jaw to chest
beard_curls = []
beard_curls.append(((0, -0.2, HZ - 0.28), (0.135, 0.085, 0.11)))
beard_curls.append(((0, -0.215, HZ - 0.37), (0.11, 0.08, 0.1)))
beard_curls.append(((0, -0.2, HZ - 0.45), (0.085, 0.07, 0.09)))
beard_curls.append(((0, -0.17, HZ - 0.52), (0.06, 0.055, 0.075)))
for s in (1, -1):
    beard_curls += [
        ((0.1 * s, -0.17, HZ - 0.205), (0.085, 0.075, 0.085)),
        ((0.16 * s, -0.1, HZ - 0.17), (0.07, 0.085, 0.085)),
        ((0.185 * s, -0.02, HZ - 0.12), (0.055, 0.075, 0.095)),
        ((0.07 * s, -0.2, HZ - 0.3), (0.075, 0.065, 0.08)),
        ((0.14 * s, -0.13, HZ - 0.29), (0.07, 0.07, 0.08)),
        ((0.05 * s, -0.21, HZ - 0.4), (0.06, 0.06, 0.075)),
        ((0.1 * s, -0.15, HZ - 0.42), (0.055, 0.06, 0.075)),
        # sideburns
        ((0.24 * s, -0.03, HZ + 0.01), (0.04, 0.055, 0.075)),
        ((0.235 * s, -0.07, HZ - 0.05), (0.04, 0.05, 0.065)),
    ]
# moustache: two sweeps under the nose
for s in (1, -1):
    beard_curls += [
        ((0.045 * s, -0.27, HZ - 0.092), (0.06, 0.032, 0.026)),
        ((0.105 * s, -0.245, HZ - 0.12), (0.05, 0.032, 0.028)),
        ((0.145 * s, -0.2, HZ - 0.15), (0.04, 0.03, 0.03)),
    ]
for i, (loc, sc) in enumerate(beard_curls):
    sphere(f'Beard{i}', loc, sc, HAIR if i % 2 else HAIR_HI, segs=16, rings=10, bucket=hair_parts)

# ---- curly hair: dense cap of curls over scalp, sides and nape
hair_curls = []
for ring_i, (elev, n, rad) in enumerate([(0.92, 10, 0.27), (0.62, 14, 0.3), (0.3, 16, 0.305), (0.0, 16, 0.3), (-0.3, 14, 0.285)]):
    for k in range(n):
        az = (k / n) * math.tau + (ring_i * 0.4)
        # only back/top/sides (leave face open): skip front-low curls
        if elev < 0.35 and math.cos(az) < -0.35:
            continue
        x = math.sin(az) * rad * math.cos(elev)
        y = -math.cos(az) * rad * math.cos(elev) + 0.01
        z = HZ + 0.02 + rad * math.sin(elev) * 0.95
        r = 0.062 + 0.012 * ((k + ring_i) % 3)
        hair_curls.append(((x, y, z), (r, r, r * 0.95)))
# a few locks falling on the forehead and nape
hair_curls += [((0.09, -0.24, HZ + 0.17), (0.055, 0.05, 0.06)), ((-0.08, -0.245, HZ + 0.18), (0.05, 0.05, 0.055)),
               ((0.02, -0.25, HZ + 0.2), (0.06, 0.045, 0.055)), ((0.2, -0.13, HZ + 0.1), (0.055, 0.06, 0.06)),
               ((-0.2, -0.13, HZ + 0.1), (0.055, 0.06, 0.06)), ((0.18, 0.15, HZ - 0.13), (0.07, 0.07, 0.08)),
               ((-0.18, 0.15, HZ - 0.13), (0.07, 0.07, 0.08)), ((0, 0.22, HZ - 0.14), (0.08, 0.07, 0.085))]
for i, (loc, sc) in enumerate(hair_curls):
    sphere(f'Hair{i}', loc, sc, HAIR if i % 3 else HAIR_HI, segs=16, rings=10, bucket=hair_parts)

# ---- gold laurel wreath on top of curls
for i in range(14):
    ang = math.radians(-110 + i * 16)
    for ch in (0, 1):
        x = math.sin(ang) * 0.3
        y = -math.cos(ang) * 0.3 + 0.01
        z = HZ + 0.205 + (0.05 if ch else 0.0) + 0.08 * math.cos(ang) * 0.5
        sphere(f'Leaf{i}_{ch}', (x, y + (0.03 if ch else -0.012), z), (0.06, 0.03, 0.028), GOLD,
               rot=(0, 0, ang + (0.4 if ch else -0.28)), bucket=gold_parts)

# ---- mouth cavity + teeth (separate for talk frames); mostly hidden by beard/moustache
sphere('MouthCavity', (0, -0.247, HZ - 0.117), (0.058, 0.022, 0.016), BLACK, segs=20, rings=12, bucket=mouth_parts)
for i, tx in enumerate((-0.035, 0.0, 0.035)):
    sphere(f'Tooth{i}', (tx, -0.262, HZ - 0.108), (0.017, 0.01, 0.015), TOOTH, segs=12, rings=8, bucket=mouth_parts)

# ================================================================== clothes & gold accessories
# sapphire champion trunks (waist band) + gold belt with meander + sapphire gem buckle
bpy.ops.mesh.primitive_torus_add(major_radius=0.285, minor_radius=0.085, location=(0, 0.02, 1.1), rotation=(math.radians(90), 0, 0), major_segments=48, minor_segments=16)
tr = bpy.context.active_object
tr.name = 'Trunks'
tr.scale = (1.0, 0.86, 0.78)
tr.data.materials.append(SAPPHIRE)
smooth(tr)
trunks_obj = tr
torus('Belt', (0, 0.02, 1.175), 0.292, 0.03, GOLD)
sphere('Buckle', (0, -0.285, 1.175), (0.07, 0.03, 0.055), GOLD_D, bucket=gold_parts)
sphere('BuckleGem', (0, -0.31, 1.175), (0.035, 0.02, 0.033), NEON, bucket=gold_parts)
for i in range(-7, 8):
    mx = i * 0.032
    my = -math.sqrt(max(0.0001, 0.292 ** 2 - mx ** 2))
    tang = math.atan2(mx, -my)
    if i % 2 == 0:
        cube(f'Meander{i}', (mx, my - 0.004, 1.175), (0.016, 0.014, 0.036), GOLD_D, rot=(0, 0, -tang))
    else:
        cube(f'MeanderBar{i}', (mx, my - 0.004, 1.19), (0.024, 0.014, 0.01), GOLD_D, rot=(0, 0, -tang))

# armbands (biceps) and wrist cuffs
for side, s in (('L', 1), ('R', -1)):
    torus(f'Armband{side}', (0.665 * s, -0.01, 1.42), 0.125, 0.022, GOLD, rot=(0.12 * s, math.radians(-14 * s), 0))
    torus(f'WristCuff{side}', (0.775 * s, -0.12, 0.86), 0.082, 0.02, GOLD, rot=(math.radians(-10), math.radians(-16 * s), 0))

# gold chain + medallion on the chest
for i in range(28):
    ang = math.radians(i * (360 / 28))
    cx = math.sin(ang) * 0.315
    cy = 0.01 - math.cos(ang) * 0.3
    cz = 1.76 - 0.12 * (0.5 + 0.5 * math.cos(ang)) - 0.02
    sphere(f'Chain{i}', (cx, cy, cz), (0.032, 0.032, 0.03), GOLD, segs=14, rings=8, bucket=gold_parts)
cone_limb('Medallion', (0, -0.385, 1.52), (0, -0.42, 1.52), 0.075, 0.075, GOLD, verts=28, bucket=gold_parts)
sphere('MedalGem', (0, -0.442, 1.52), (0.052, 0.033, 0.052), SAPPHIRE, bucket=gold_parts)
sphere('MedalK1', (-0.018, -0.472, 1.52), (0.01, 0.013, 0.038), NEON, bucket=gold_parts)
sphere('MedalK2', (0.015, -0.472, 1.543), (0.01, 0.013, 0.028), NEON, rot=(0, math.radians(42), 0), bucket=gold_parts)
sphere('MedalK3', (0.015, -0.472, 1.497), (0.01, 0.013, 0.028), NEON, rot=(0, math.radians(-42), 0), bucket=gold_parts)

# ================================================================== lightning (hype) & sparkles (party)
def bolt(name, pts, r=0.016):
    for i, p in enumerate(pts):
        sphere(f'{name}_{i}', p, (r, r, r), NEON, segs=12, rings=8, bucket=energy_parts)


bolt('BoltL', [(0.55, -0.3, 1.82), (0.66, -0.34, 1.92), (0.6, -0.32, 2.0), (0.76, -0.35, 2.08), (0.7, -0.32, 2.16), (0.84, -0.28, 2.24)])
bolt('BoltR', [(-0.55, -0.3, 1.82), (-0.66, -0.34, 1.92), (-0.6, -0.32, 2.0), (-0.76, -0.35, 2.08), (-0.7, -0.32, 2.16), (-0.84, -0.28, 2.24)])
bolt('BoltC', [(0.12, -0.43, 1.46), (0.0, -0.46, 1.38), (0.1, -0.45, 1.3), (-0.02, -0.42, 1.22)])
for o in energy_parts:
    o.hide_render = True
for i, (sx, sy, sz, r) in enumerate([(0.9, -0.2, 2.36, 0.03), (-0.9, -0.18, 2.32, 0.026), (0.98, -0.1, 1.76, 0.024), (-0.98, -0.12, 1.94, 0.028),
                                     (0.76, -0.15, 0.34, 0.024), (-0.82, -0.15, 0.44, 0.03), (0.4, -0.4, 2.5, 0.026), (-0.44, -0.38, 2.52, 0.03)]):
    sphere(f'Sparkle{i}', (sx, sy, sz), (r, r, r), GOLD if i % 2 else NEON, segs=12, rings=8, bucket=sparkle_parts)
for o in sparkle_parts:
    o.hide_render = True


# ================================================================== fuse skin into one organic mesh
def join(objs, name):
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    bpy.ops.object.join()
    obj = bpy.context.active_object
    obj.name = name
    return obj


def fuse(objs, name, voxel, smooth_iters):
    obj = join(objs, name)
    try:
        obj.data.remesh_voxel_size = voxel
        obj.data.remesh_voxel_adaptivity = 0.0
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.voxel_remesh()
        bpy.ops.object.select_all(action='DESELECT')
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        mod = obj.modifiers.new('Smooth', 'SMOOTH')
        mod.factor = 0.6
        mod.iterations = smooth_iters
        bpy.ops.object.modifier_apply(modifier=mod.name)
        for p in obj.data.polygons:
            p.use_smooth = True
    except Exception as e:  # noqa: BLE001
        print('FUSE_WARN', name, e)
    return obj


body = fuse(skin_parts, 'KALOS_ChironBody', 0.016, 14)
beard = fuse(hair_parts, 'KALOS_ChironHair', 0.011, 6)
eyes = join(eye_parts, 'KALOS_ChironEyes')
mouth = join(mouth_parts, 'KALOS_ChironMouth')
gold = join(gold_parts, 'KALOS_ChironGold')
pedestal = join(pedestal_parts, 'KALOS_ChironPedestal')

# center everything on the pedestal
bb = [body.matrix_world @ Vector(c) for c in body.bound_box]
cx = (min(v.x for v in bb) + max(v.x for v in bb)) / 2
cy = (min(v.y for v in bb) + max(v.y for v in bb)) / 2
shift = Vector((-cx, -cy, 0))
for o in (body, beard, eyes, mouth, gold, pedestal, trunks_obj):
    o.location += shift
bpy.context.view_layer.update()

# parent mouth/beard/eyes to body so pose transforms move together
for o in (beard, eyes, mouth, trunks_obj):
    o.parent = body
    o.matrix_parent_inverse = body.matrix_world.inverted()

# mouth origin at center for simple mouth-open scaling
for o in bpy.context.selected_objects:
    o.select_set(False)
bpy.context.view_layer.objects.active = mouth
mouth.select_set(True)
bpy.ops.object.origin_set(type='ORIGIN_GEOMETRY', center='BOUNDS')
mouth.select_set(False)

# body origin at ground center so tilts pivot naturally
bpy.context.scene.cursor.location = (0, 0, 0)
for o in bpy.context.selected_objects:
    o.select_set(False)
bpy.context.view_layer.objects.active = body
body.select_set(True)
bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
body.select_set(False)

# ================================================================== lights / camera / render
world = bpy.data.worlds.new('W')
bpy.context.scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes['Background']
bg.inputs[0].default_value = (0.012, 0.018, 0.04, 1.0)
bg.inputs[1].default_value = 0.45


def area_light(name, loc, energy, color, size, target=(0, 0, 1.2)):
    ld = bpy.data.lights.new(name, 'AREA')
    ld.energy = energy
    ld.color = color
    ld.size = size
    lo = bpy.data.objects.new(name, ld)
    bpy.context.collection.objects.link(lo)
    lo.location = loc
    lo.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return lo


# Dramatic and dark: warm key from top-front, cool blue rim, gentle fill.
area_light('Key', (2.4, -3.6, 4.0), 380, (1.0, 0.86, 0.68), 2.0)
area_light('Fill', (-3.0, -2.4, 2.2), 95, (0.4, 0.6, 1.0), 2.6)
area_light('Rim', (0.8, 3.4, 3.3), 520, (0.25, 0.55, 1.0), 1.8)
area_light('Top', (0.0, -0.5, 4.2), 90, (1.0, 0.8, 0.55), 1.8)
area_light('Low', (0.0, -2.8, 0.25), 55, (0.25, 0.5, 1.0), 1.6, target=(0, 0, 0.8))

cam_data = bpy.data.cameras.new('Cam')
cam_data.type = 'ORTHO'
cam_data.ortho_scale = 2.95
cam = bpy.data.objects.new('Cam', cam_data)
bpy.context.collection.objects.link(cam)
cam.location = (0.0, -9.0, 1.22)
cam.rotation_euler = (math.radians(90), 0, 0)
bpy.context.scene.camera = cam

s = bpy.context.scene
s.render.engine = 'BLENDER_EEVEE'
s.render.resolution_x = 1024
s.render.resolution_y = 1024
s.render.resolution_percentage = 100
s.render.film_transparent = True
s.render.image_settings.file_format = 'PNG'
s.render.image_settings.color_mode = 'RGBA'
s.render.image_settings.compression = 60
try:
    s.eevee.taa_render_samples = 48
except Exception:
    pass
try:
    s.view_settings.view_transform = 'Standard'
    s.view_settings.look = 'None'
except Exception:
    pass

BASE_LOC = body.location.copy()


def render(name, *, rot=(0, 0, 0), dz=0.0, scale=None, camz=None, mouth_open=1.0, energy=False, sparkles=False, res=1024):
    body.location = BASE_LOC.copy()
    body.location.z += dz
    body.rotation_euler = tuple(math.radians(v) for v in rot)
    mouth.scale = (1.0, 1.0, mouth_open)
    cam_data.ortho_scale = scale or 2.95
    cam.location.z = camz if camz is not None else 1.22
    for o in energy_parts:
        o.hide_render = not energy
    for o in sparkle_parts:
        o.hide_render = not sparkles
    s.render.resolution_x = res
    s.render.resolution_y = res
    s.render.filepath = os.path.join(OUT, name)
    bpy.ops.render.render(write_still=True)
    print('RENDERED', name)


render('chugger_main.png')
render('chugger_idle.png', rot=(-1.5, 0.0, 2.5), camz=1.22)
render('chugger_hype.png', rot=(-5.0, 3.0, -5.0), dz=0.015, scale=2.72, camz=1.26, mouth_open=1.6, energy=True)
render('chugger_party.png', rot=(2.5, -6.0, 5.0), dz=0.04, scale=2.86, camz=1.24, mouth_open=2.1, sparkles=True)
render('chugger_talk_1.png', mouth_open=1.5)
render('chugger_talk_2.png', mouth_open=2.4)
render('chugger_breath_1.png', rot=(0.0, 0.0, 0.0), dz=0.0, res=384)
render('chugger_breath_2.png', rot=(-0.5, 0.0, 1.0), dz=0.007, res=384)
render('chugger_breath_3.png', rot=(-0.8, 0.0, 0.0), dz=0.012, res=384)
render('chugger_breath_4.png', rot=(-0.5, 0.0, -1.0), dz=0.007, res=384)

for o in energy_parts:
    o.hide_render = True
for o in sparkle_parts:
    o.hide_render = True
mouth.scale = (1.0, 1.0, 1.0)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'kalos_chugger.blend'))
print('DONE', OUT, 'verts:', len(body.data.vertices), len(beard.data.vertices))
