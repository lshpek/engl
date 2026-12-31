"""Build the original 3D Angry Tutor mascot and export a GLB for the PWA.

Run:
  blender.exe --background --factory-startup --python assets/blender/build_angry_tutor.py
Outputs:
  assets/blender/angry-tutor.blend
  frontend/public/models/angry-tutor.glb
  docs/assets/angry-tutor-preview.png
"""

from __future__ import annotations

import math
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
BLEND_OUT = ROOT / "assets" / "blender" / "angry-tutor.blend"
GLB_OUT = ROOT / "frontend" / "public" / "models" / "angry-tutor.glb"
PREVIEW_OUT = ROOT / "docs" / "assets" / "angry-tutor-preview.png"

for path in (BLEND_OUT.parent, GLB_OUT.parent, PREVIEW_OUT.parent):
    path.mkdir(parents=True, exist_ok=True)
def reset_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = 30
    scene.unit_settings.system = "METRIC"
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
def make_material(name: str, color: str, roughness: float, metallic: float = 0.0, emission: float = 0.0) -> bpy.types.Material:
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    def linear(channel: int) -> float:
        value = channel / 255.0
        return value / 12.92 if value <= 0.04045 else ((value + 0.055) / 1.055) ** 2.4
    rgb = [linear(int(color[i : i + 2], 16)) for i in (1, 3, 5)]
    bsdf.inputs["Base Color"].default_value = (*rgb, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission > 0:
        bsdf.inputs["Emission Color"].default_value = (*rgb, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission
    return mat
def finish_mesh(obj: bpy.types.Object, mat: bpy.types.Material, smooth: bool = True) -> bpy.types.Object:
    obj.data.materials.append(mat)
    if smooth and hasattr(obj.data, "polygons"):
        for poly in obj.data.polygons:
            poly.use_smooth = True
    return obj
def bevel_apply(obj: bpy.types.Object, width: float, segments: int = 10) -> None:
    mod = obj.modifiers.new("SoftBevel", "BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.modifier_apply(modifier=mod.name)
    obj.select_set(False)
def rounded_box(name: str, size: tuple[float, float, float], loc: tuple[float, float, float], mat: bpy.types.Material, bevel: float, segments: int = 10) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    obj = bpy.context.object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bevel_apply(obj, bevel, segments)
    finish_mesh(obj, mat)
    return obj
def ellipsoid(name: str, scale: tuple[float, float, float], loc: tuple[float, float, float], mat: bpy.types.Material, segments: int = 32) -> bpy.types.Object:
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=max(12, segments // 2), radius=1, location=loc)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    finish_mesh(obj, mat)
    return obj
def stadium(name: str, width: float, height: float, depth: float, loc: tuple[float, float, float], mat: bpy.types.Material, bevel: float = 0.1) -> bpy.types.Object:
    """A true pill/stadium prism: semicircular ends joined by a straight middle."""
    radius = height / 2.0
    half_straight = max(0.0, (width - height) / 2.0)
    points: list[tuple[float, float]] = []
    steps = 18
    for i in range(steps + 1):
        angle = -math.pi / 2 + math.pi * i / steps
        points.append((half_straight + radius * math.cos(angle), radius * math.sin(angle)))
    for i in range(steps + 1):
        angle = math.pi / 2 + math.pi * i / steps
        points.append((-half_straight + radius * math.cos(angle), radius * math.sin(angle)))
    count = len(points)
    verts = [(x, -depth / 2, z) for x, z in points] + [(x, depth / 2, z) for x, z in points]
    faces = [tuple(range(count)), tuple(reversed(range(count, count * 2)))]
    for i in range(count):
        j = (i + 1) % count
        faces.append((i, j, count + j, count + i))
    mesh = bpy.data.meshes.new(name + "Mesh")
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    if bevel > 0:
        mod = obj.modifiers.new("SoftBevel", "BEVEL")
        mod.width = bevel
        mod.segments = 9
        mod.limit_method = "ANGLE"
        bpy.ops.object.modifier_apply(modifier=mod.name)
    obj.select_set(False)
    finish_mesh(obj, mat)
    return obj
def smile_curve(name: str, points: list[tuple[float, float, float]], loc: tuple[float, float, float], mat: bpy.types.Material, bevel: float) -> bpy.types.Object:
    curve = bpy.data.curves.new(name + "Curve", "CURVE")
    curve.dimensions = "3D"
    curve.resolution_u = 12
    curve.bevel_depth = bevel
    curve.bevel_resolution = 5
    curve.resolution_u = 12
    spline = curve.splines.new("NURBS")
    spline.points.add(len(points) - 1)
    for i, (x, y, z) in enumerate(points):
        spline.points[i].co = (x, y, z, 1.0)
    spline.use_endpoint_u = True
    spline.order_u = 3
    obj = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    obj = bpy.context.object
    obj.name = name
    obj.select_set(False)
    finish_mesh(obj, mat)
    return obj
def parent_keep(child: bpy.types.Object, parent: bpy.types.Object) -> None:
    child.parent = parent
def build_character() -> tuple[bpy.types.Object, list[bpy.types.Object]]:
    body_mat = make_material("AngryBodyRedOrange", "#EC3B24", 0.25, emission=0.05)
    face_mat = make_material("WarmCreamFace", "#FFF0D8", 0.48)
    dark_mat = make_material("InkEyesAndMouth", "#070A10", 0.14)
    brow_mat = make_material("DarkBrows", "#130F12", 0.3)
    teeth_mat = make_material("Teeth", "#FFF8EC", 0.3)
    highlight_mat = make_material("EyeHighlight", "#FFFFFF", 0.1, emission=0.25)
    root = bpy.data.objects.new("CharacterRoot", None)
    bpy.context.collection.objects.link(root)
    objects: list[bpy.types.Object] = []
    body = stadium("Body", 2.3, 1.28, 0.62, (0, 0, 0.95), body_mat, bevel=0.1)
    parent_keep(body, root)
    objects.append(body)
    face = stadium("FacePlate", 1.98, 0.98, 0.18, (0, -0.26, 0.95), face_mat, bevel=0.06)
    parent_keep(face, root)
    objects.append(face)
    for side, x in (("L", -0.38), ("R", 0.38)):
        eye = ellipsoid(f"Eye{side}", (0.108, 0.06, 0.158), (x, -0.35, 0.99), dark_mat)
        parent_keep(eye, root)
        objects.append(eye)
        glint = ellipsoid(f"Eye{side}Glint", (0.032, 0.022, 0.038), (x + 0.036, -0.405, 1.045), highlight_mat, 20)
        parent_keep(glint, eye)
        glint.location = (0.036, -0.055, 0.055)
        objects.append(glint)
        brow = rounded_box(f"Brow{side}", (0.34, 0.085, 0.075), (x, -0.375, 1.29), brow_mat, 0.036, 8)
        parent_keep(brow, root)
        objects.append(brow)
    mouths: dict[str, bpy.types.Object] = {}
    mouths["Smile"] = smile_curve(
        "MouthSmile",
        [(-0.17, 0, 0.035), (-0.085, 0, -0.002), (0, 0, -0.032), (0.085, 0, -0.002), (0.17, 0, 0.035)],
        (0, -0.355, 0.8), dark_mat, 0.028,
    )
    mouths["Flat"] = rounded_box("MouthFlat", (0.25, 0.045, 0.052), (0, -0.355, 0.795), dark_mat, 0.025, 8)
    mouths["Angry"] = ellipsoid("MouthAngry", (0.2, 0.045, 0.082), (0, -0.355, 0.78), dark_mat)
    teeth = rounded_box("TeethBar", (0.27, 0.03, 0.032), (0, -0.035, 0.036), teeth_mat, 0.012, 6)
    parent_keep(teeth, mouths["Angry"])
    teeth.location = (0, -0.035, 0.036)
    objects.append(teeth)
    mouths["Open"] = ellipsoid("MouthOpen", (0.105, 0.04, 0.09), (0, -0.355, 0.79), dark_mat)
    for index, (key, mouth) in enumerate(mouths.items()):
        parent_keep(mouth, root)
        if key != "Smile":
            mouth.scale = (0.001, 0.001, 0.001)
        objects.append(mouth)
    for side, x in (("L", -1.24), ("R", 1.24)):
        arm_empty = bpy.data.objects.new(f"Arm{side}", None)
        bpy.context.collection.objects.link(arm_empty)
        arm_empty.location = (x, -0.16, 1.06)
        parent_keep(arm_empty, root)
        objects.append(arm_empty)
        arm_mesh = rounded_box(f"Arm{side}Mesh", (0.2, 0.22, 0.5), (0, 0, -0.27), body_mat, 0.095, 10)
        parent_keep(arm_mesh, arm_empty)
        arm_mesh.location = (0, 0, -0.27)
        objects.append(arm_mesh)
        hand = ellipsoid(f"Hand{side}", (0.145, 0.15, 0.145), (0, 0, -0.56), body_mat, 24)
        parent_keep(hand, arm_empty)
        hand.location = (0, 0, -0.56)
        objects.append(hand)
    for side, x in (("L", -0.48), ("R", 0.48)):
        foot = ellipsoid(f"Foot{side}", (0.29, 0.24, 0.115), (x, -0.12, 0.195), body_mat, 28)
        parent_keep(foot, root)
        objects.append(foot)
    return root, objects
def export_character(root: bpy.types.Object, objects: list[bpy.types.Object]) -> None:
    bpy.ops.object.select_all(action="DESELECT")
    root.select_set(True)
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = root
    bpy.ops.export_scene.gltf(
        filepath=str(GLB_OUT),
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_texcoords=False,
        export_normals=True,
        export_materials="EXPORT",
        export_cameras=False,
        export_lights=False,
        export_animations=False,
        export_extras=False,
    )

def look_at(obj: bpy.types.Object, target: Vector) -> None:
    direction = target - obj.location
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

def add_preview_scene() -> None:
    scene = bpy.context.scene
    bpy.ops.mesh.primitive_plane_add(size=30, location=(0, 0, 0.075))
    floor = bpy.context.object
    floor.name = "PreviewFloor"
    floor.data.materials.append(make_material("FloorMat", "#0C1411", 0.6))

    bpy.ops.object.light_add(type="AREA", location=(3.2, -4.2, 4.8))
    key = bpy.context.object
    key.name = "PreviewKey"
    key.data.energy = 440
    key.data.shape = "DISK"
    key.data.size = 4.0
    key.data.color = (1.0, 0.88, 0.76)
    look_at(key, Vector((0, 0, 0.8)))

    bpy.ops.object.light_add(type="AREA", location=(-4.0, -2.8, 2.6))
    fill = bpy.context.object
    fill.name = "PreviewFill"
    fill.data.energy = 180
    fill.data.size = 4.0
    fill.data.color = (0.62, 0.84, 0.78)
    look_at(fill, Vector((0, 0, 0.8)))

    bpy.ops.object.light_add(type="AREA", location=(0.5, 3.2, 3.2))
    rim = bpy.context.object
    rim.name = "PreviewRim"
    rim.data.energy = 380
    rim.data.size = 3.0
    rim.data.color = (1.0, 0.42, 0.24)
    look_at(rim, Vector((0, 0, 0.9)))

    bpy.ops.object.camera_add(location=(0, -6.4, 1.25))
    camera = bpy.context.object
    camera.name = "PreviewCamera"
    camera.data.lens = 58
    look_at(camera, Vector((0, 0, 0.86)))
    scene.camera = camera

    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 900
    scene.render.resolution_y = 900
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.film_transparent = False
    scene.render.filepath = str(PREVIEW_OUT)
    world = bpy.data.worlds.new("PreviewWorld")
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.012, 0.022, 0.018, 1.0)
    bg.inputs["Strength"].default_value = 0.35
    scene.world = world

def main() -> None:
    reset_scene()
    root, objects = build_character()
    export_character(root, objects)
    add_preview_scene()
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND_OUT), compress=True)
    bpy.ops.render.render(write_still=True)
    print(f"BUILT {GLB_OUT} {GLB_OUT.stat().st_size} bytes")
    print(f"BLEND {BLEND_OUT} {BLEND_OUT.stat().st_size} bytes")
    print(f"PREVIEW {PREVIEW_OUT} {PREVIEW_OUT.stat().st_size} bytes")

if __name__ == "__main__":
    main()
