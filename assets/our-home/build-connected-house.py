#!/usr/bin/env python3
"""Build the editable Our Home house in Blender and export its web GLB.

Run from the repository root with:
  blender -b --factory-startup --python assets/our-home/build-connected-house.py

The six 2.5D references are used only as visual guides. All geometry below is
authored in Blender; no reference image is used as a runtime texture.
"""

from __future__ import annotations

import json
import math
import numpy as np
from pathlib import Path

import bpy
from mathutils import Vector


REPO = Path(__file__).resolve().parents[2]
MANIFEST = json.loads((REPO / "docs/our-home-v2/object-manifest.json").read_text())
CALIBRATION = json.loads((REPO / "docs/our-home-v2/camera-calibration.json").read_text())
ROOM_IDS = ["entrance", "living", "kitchen", "study", "bedroom", "balcony"]
ROOM_CENTERS = {
    "entrance": (0.0, 0.0, 6.25),
    "study": (-6.4, 0.0, 2.5),
    "living": (0.0, 0.0, 2.5),
    "kitchen": (6.4, 0.0, 2.5),
    "bedroom": (-6.4, 0.0, -2.5),
    "balcony": (0.0, 0.0, -2.5),
}
ROOM_SIZES = {room: (6.4, 5.0) for room in ROOM_IDS if room != "entrance"}
ROOM_SIZES["entrance"] = (4.8, 2.5)
MAIN_LIGHTS = {
    "ENT-L01": ("entrance", (0.0, 2.25, 5.23), (1.0, 0.62, 0.28), 45.0, 2.6),
    "ENT-L02": ("entrance", (-2.05, 1.88, 4.72), (1.0, 0.72, 0.42), 18.0, 1.6),
    "ENT-L03": ("entrance", (2.15, 1.88, 4.72), (1.0, 0.72, 0.42), 18.0, 1.6),
    "LIV-L01": ("living", (2.35, 2.45, 1.45), (1.0, 0.64, 0.32), 32.0, 3.4),
    "LIV-L02": ("living", (2.20, 2.0, 0.35), (1.0, 0.69, 0.39), 18.0, 2.4),
    "KIT-L01": ("kitchen", (0.45, 2.45, 1.7), (1.0, 0.59, 0.28), 38.0, 3.4),
    "STU-L01": ("study", (1.6, 2.05, 0.25), (1.0, 0.58, 0.24), 34.0, 3.2),
    "BED-L01": ("bedroom", (2.05, 1.85, -0.4), (1.0, 0.68, 0.39), 30.0, 3.3),
    "BAL-L01": ("balcony", (-1.9, 2.4, -0.45), (1.0, 0.58, 0.27), 24.0, 2.7),
}
LIGHT_INTENSITY_SCALE = .12
SHARED_STRUCTURE_ASSETS = {
    "entrance.foundation", "entrance.roof", "entrance.chimney", "entrance.roof-vine", "entrance.facade",
    "entrance.front-door", "entrance.left-window", "entrance.left-window-lamp", "entrance.right-window",
    "entrance.right-window-lamp", "entrance.porch", "entrance.front-steps", "entrance.stepping-stones",
    "entrance.fence", "entrance.ground", "living.floor", "living.left-wall", "living.right-wall",
    "kitchen.floor", "kitchen.left-wall", "kitchen.right-wall", "kitchen.window", "study.floor",
    "study.left-wall", "study.right-wall", "study.window", "bedroom.floor", "bedroom.left-wall",
    "bedroom.right-wall", "bedroom.window", "balcony.floor", "balcony.left-wall", "balcony.rail-front",
    "balcony.rail-right", "balcony.corner-posts", "balcony.skyline"
}
REFERENCE_COMPOSITE_ASSETS = {
    "living.sofa", "living.armchair", "living.coffee-table", "living.console", "living.wall-shelf",
    "kitchen.counter-left", "kitchen.counter-corner", "kitchen.counter-right", "kitchen.stove",
    "kitchen.fridge", "kitchen.table", "study.desk", "study.desk-drawers", "study.corkboard",
    "study.reading-chair", "study.side-table", "bedroom.bed-frame", "bedroom.mattress",
    "bedroom.rose-duvet", "bedroom.dresser", "bedroom.nightstand", "balcony.chair",
    "balcony.table", "balcony.rail-planter"
}


def blender_xyz(web_xyz):
    """Convert Three.js (+Y up, +Z front) coordinates to Blender (+Z up)."""
    x, y, z = web_xyz
    return (x, -z, y)


def color_hex(value):
    value = value.lstrip("#")
    rgb = tuple(int(value[i:i + 2], 16) / 255.0 for i in (0, 2, 4))
    return tuple(((c + 0.055) / 1.055) ** 2.4 if c > 0.04045 else c / 12.92 for c in rgb) + (1.0,)


def material(name, color, roughness=0.72, metallic=0.0, texture=""):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.diffuse_color = color_hex(color)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    principled = nodes.get("Principled BSDF")
    principled.inputs["Base Color"].default_value = color_hex(color)
    principled.inputs["Roughness"].default_value = roughness
    principled.inputs["Metallic"].default_value = metallic
    if texture:
        # Runtime GLB materials need real UV textures: Blender-only procedural
        # noise does not survive glTF export.  Small, packed, seamless maps add
        # visible grain/weave without tying the house to external assets.
        size = 512 if texture in ("wood", "fabric") else 256
        # Blender stores image pixels in scene-linear memory, but the image is
        # tagged sRGB and glTF exports a color texture. Keep these pixel values
        # in sRGB space so the exporter encodes the authored swatch once.
        # Passing color_hex() here would apply the sRGB transfer twice and
        # make every textured material visibly darker in Three.js.
        srgb = color.lstrip("#")
        rgb = np.array(tuple(int(srgb[i:i + 2], 16) / 255.0 for i in (0, 2, 4)), dtype=np.float32)
        yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
        xx /= size
        yy /= size
        if texture == "wood":
            grain = (0.026 * np.sin(2 * math.pi * (yy * 8 + 0.25 * np.sin(xx * 2 * math.pi * 3)))
                     + 0.011 * np.sin(2 * math.pi * (yy * 19 + xx * .32))
                     + 0.006 * np.sin(2 * math.pi * (yy * 43 + xx * .7)))
            pattern = 1.0 + grain
        elif texture == "fabric":
            weave = .012 * (np.sin(2 * math.pi * xx * 64) + np.sin(2 * math.pi * yy * 64))
            cross = .006 * np.sin(2 * math.pi * xx * 32) * np.sin(2 * math.pi * yy * 32)
            pattern = 1.0 + weave + cross
        elif texture == "plaster":
            pattern = 1.0 + .012 * np.sin(xx * 2 * math.pi * 5) * np.sin(yy * 2 * math.pi * 4)
            pattern += .004 * np.sin(xx * 2 * math.pi * 13 + yy * 2 * math.pi * 9)
        else:
            pattern = 1.0 + .018 * np.sin(xx * 2 * math.pi * 7) * np.sin(yy * 2 * math.pi * 6)
            pattern += .009 * np.sin(xx * 2 * math.pi * 17 + yy * 2 * math.pi * 11)
        pixels = np.clip(pattern[..., None] * rgb[None, None, :], 0.0, 1.0)
        rgba = np.empty((size, size, 4), dtype=np.float32)
        rgba[..., :3] = pixels
        rgba[..., 3] = 1.0
        image = bpy.data.images.new(f"Packed texture · {name}", width=size, height=size, alpha=True)
        image.colorspace_settings.name = "sRGB"
        image.pixels.foreach_set(rgba.ravel())
        image.pack()
        image_node = nodes.new("ShaderNodeTexImage")
        image_node.name = "Packed material texture"
        image_node.label = "Packed seamless " + texture
        image_node.image = image
        links.new(image_node.outputs["Color"], principled.inputs["Base Color"])
        noise = nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 4.0 if texture == "wood" else 13.0
        noise.inputs["Detail"].default_value = 3.0
        noise.inputs["Roughness"].default_value = 0.72
        bump = nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.12 if texture == "wood" else 0.07
        bump.inputs["Distance"].default_value = 0.045 if texture == "wood" else 0.018
        links.new(noise.outputs["Fac"], bump.inputs["Height"])
        links.new(bump.outputs["Normal"], principled.inputs["Normal"])
        # Keep Base Color as a plain factor so Blender's GLB exporter can
        # preserve the authored wood tone. Procedural ColorRamp output is not
        # portable to glTF unless it is baked into a UV texture.
    return mat


M = {
    "plaster": material("Plaster · warm cream", "#edd8c1", .93, texture="plaster"),
    "plaster_rose": material("Plaster · peach rose", "#b78078", .93, texture="plaster"),
    "plaster_bedroom": material("Plaster · bedroom mauve", "#a78394", .93, texture="plaster"),
    "plaster_blue": material("Plaster · dusk mauve", "#887b89", .94, texture="plaster"),
    "wood": material("Oak · honey grain", "#a77350", .55, texture="wood"),
    "wood_light": material("Oak · pale satin", "#c79568", .53, texture="wood"),
    "wood_dark": material("Oak · dark edge", "#65483d", .62, texture="wood"),
    "rose": material("Dusty rose woven cloth", "#c9828e", .9, texture="fabric"),
    "rose_light": material("Pale rose cotton", "#e2a5aa", .91, texture="fabric"),
    "cream": material("Ivory cotton", "#f4e7d5", .94, texture="fabric"),
    "knit": material("Rose knitted wool", "#d49a9d", .97, texture="fabric"),
    "rug": material("Woven rose rug", "#bf8987", .98, texture="fabric"),
    "tile": material("Terracotta ceramic tile", "#c98768", .38),
    "stone": material("Warm limestone", "#c8b49e", .82, texture="stone"),
    "grout": material("Tile grout", "#7f6556", .94),
    "brass": material("Brushed aged brass", "#c49b5b", .32, .72),
    "bronze": material("Dark bronze", "#403035", .36, .65),
    "glass": material("Warm window glass", "#f8d9a0", .16, .08),
    "nightglass": material("Blue night window", "#35436c", .22, .1),
    "white": material("Soft white enamel", "#f5eee4", .32),
    "green": material("Leaf green", "#526e4d", .84, texture="fabric"),
    "green_light": material("Young leaf", "#82a36d", .78, texture="fabric"),
    "flower": material("Blossom · rose", "#e8a4ad", .78),
    "flower_cream": material("Blossom · cream", "#f5e3ca", .78),
    "blue": material("Midnight blue", "#252b4a", .68),
    "black": material("Soft charcoal", "#302a2c", .31, .22),
    "emitter": material("Warm luminous glass", "#fff0c7", .22),
}

M["door_glass"] = material("Door glass · warm amber", "#e6a45f", .2, .04)
door_glass_shader = next(node for node in M["door_glass"].node_tree.nodes if node.type == "BSDF_PRINCIPLED")
door_glass_shader.inputs["Emission Color"].default_value = color_hex("#f3a94f")
door_glass_shader.inputs["Emission Strength"].default_value = .42


def make_cube_mesh():
    mesh = bpy.data.meshes.new("Shared beveled-box base")
    verts = [(-.5, -.5, -.5), (-.5, -.5, .5), (-.5, .5, -.5), (-.5, .5, .5),
             (.5, -.5, -.5), (.5, -.5, .5), (.5, .5, -.5), (.5, .5, .5)]
    faces = [(0, 2, 6, 4), (1, 5, 7, 3), (0, 4, 5, 1), (2, 3, 7, 6), (0, 1, 3, 2), (4, 6, 7, 5)]
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    return mesh


def make_uv_sphere_mesh(segments=16, rings=10):
    mesh = bpy.data.meshes.new("Shared smooth sphere")
    verts, faces = [], []
    for row in range(rings + 1):
        phi = math.pi * row / rings
        for col in range(segments):
            theta = 2 * math.pi * col / segments
            verts.append((math.sin(phi) * math.cos(theta) * .5, math.sin(phi) * math.sin(theta) * .5, math.cos(phi) * .5))
    for row in range(rings):
        for col in range(segments):
            nxt = (col + 1) % segments
            a, b = row * segments + col, row * segments + nxt
            c, d = (row + 1) * segments + nxt, (row + 1) * segments + col
            if row > 0: faces.append((a, b, c))
            if row < rings - 1: faces.append((a, c, d))
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    for poly in mesh.polygons: poly.use_smooth = True
    return mesh


def make_cylinder_mesh(segments=20):
    mesh = bpy.data.meshes.new("Shared cylinder")
    verts, faces = [], []
    for z in (-.5, .5):
        verts.extend((.5 * math.cos(2 * math.pi * i / segments), .5 * math.sin(2 * math.pi * i / segments), z) for i in range(segments))
    faces.append(tuple(range(segments - 1, -1, -1)))
    faces.append(tuple(range(segments, 2 * segments)))
    for i in range(segments):
        j = (i + 1) % segments
        faces.append((i, j, segments + j, segments + i))
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    for poly in mesh.polygons:
        poly.use_smooth = len(poly.vertices) == 4
    return mesh


def move_to_collection(obj, collection):
    for coll in list(obj.users_collection): coll.objects.unlink(obj)
    collection.objects.link(obj)


def empty(name, parent, position=(0, 0, 0), collection=None):
    obj = bpy.data.objects.new(name, None)
    (collection or MODEL_COLLECTION).objects.link(obj)
    obj.empty_display_type = "PLAIN_AXES"
    obj.empty_display_size = .18
    if parent: obj.parent = parent
    obj.location = blender_xyz(position)
    return obj


def mesh_obj(name, mesh, parent, position, scale, mat, yaw=0.0, bevel=0.0):
    shared_templates = (CUBE, SPHERE, CYLINDER)
    mesh_data = mesh.copy() if mesh in shared_templates else mesh
    obj = bpy.data.objects.new(name, mesh_data)
    MODEL_COLLECTION.objects.link(obj)
    if parent: obj.parent = parent
    obj.location = blender_xyz(position)
    obj.scale = (scale[0], scale[2], scale[1])
    obj.rotation_euler[2] = yaw
    if mat:
        obj.data.materials.clear()
        obj.data.materials.append(mat)
    if bevel:
        mod = obj.modifiers.new("Soft rounded edges", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        mod.limit_method = "ANGLE"
        normal = obj.modifiers.new("Weighted corner normals", "WEIGHTED_NORMAL")
        normal.keep_sharp = True
    return obj


def box(name, parent, position, size, mat, yaw=0.0, bevel=0.025):
    return mesh_obj(name, CUBE, parent, position, size, mat, yaw, bevel)


def sphere(name, parent, position, scale, mat):
    return mesh_obj(name, SPHERE, parent, position, scale, mat)


def cylinder(name, parent, position, radius, height, mat, segments=20, yaw=0.0):
    return mesh_obj(name, CYLINDER, parent, position, (radius * 2, radius * 2, height), mat, yaw)


def torus(name, parent, position, major_radius, minor_radius, mat, segments=32, minor_segments=8):
    verts, faces = [], []
    for i in range(segments):
        u = 2 * math.pi * i / segments
        for j in range(minor_segments):
            v = 2 * math.pi * j / minor_segments
            r = major_radius + minor_radius * math.cos(v)
            verts.append((r * math.cos(u), r * math.sin(u), minor_radius * math.sin(v)))
    for i in range(segments):
        for j in range(minor_segments):
            a = i * minor_segments + j
            b = i * minor_segments + (j + 1) % minor_segments
            c = ((i + 1) % segments) * minor_segments + (j + 1) % minor_segments
            d = ((i + 1) % segments) * minor_segments + j
            faces.append((a, b, c, d))
    mesh = bpy.data.meshes.new(name + " mesh")
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    for poly in mesh.polygons: poly.use_smooth = True
    return mesh_obj(name, mesh, parent, position, (1, 1, 1), mat)


def curve_pipe(name, parent, points, radius, mat, resolution=6):
    curve = bpy.data.curves.new(name + " curve", "CURVE")
    curve.dimensions = "3D"
    curve.resolution_u = 12
    curve.bevel_depth = radius
    curve.bevel_resolution = resolution
    spline = curve.splines.new("BEZIER")
    spline.bezier_points.add(len(points) - 1)
    for bp, point in zip(spline.bezier_points, points):
        bp.co = blender_xyz(point)
        bp.handle_left_type = "AUTO"
        bp.handle_right_type = "AUTO"
    obj = bpy.data.objects.new(name, curve)
    MODEL_COLLECTION.objects.link(obj)
    if parent: obj.parent = parent
    if mat: curve.materials.append(mat)
    # Blender curves are authored in world-axis convention. Parent spaces here
    # are identity except room groups, so keep points as explicit local values.
    return obj


def arch_band(name, parent, center_x, spring_y, half_width, rise, band_height, plane_z, depth, mat, segments=24):
    """Build a shallow, solid arched timber casing in the house's web axes."""
    vertices = []
    for index in range(segments + 1):
        t = index / segments
        x = center_x + (2 * t - 1) * half_width
        top_y = spring_y + rise * math.sin(math.pi * t)
        bottom_y = top_y - band_height
        front_z, back_z = plane_z + depth / 2, plane_z - depth / 2
        vertices.extend((
            blender_xyz((x, top_y, front_z)),
            blender_xyz((x, bottom_y, front_z)),
            blender_xyz((x, top_y, back_z)),
            blender_xyz((x, bottom_y, back_z)),
        ))

    faces = []
    for index in range(segments):
        a, b = index * 4, (index + 1) * 4
        faces.extend((
            (a, a + 1, b + 1, b),           # front
            (a + 2, b + 2, b + 3, a + 3),   # back
            (a, b, b + 2, a + 2),           # curved top
            (a + 1, a + 3, b + 3, b + 1),   # underside
        ))
    faces.extend((
        (0, 2, 3, 1),
        (segments * 4, segments * 4 + 1, segments * 4 + 3, segments * 4 + 2),
    ))

    mesh = bpy.data.meshes.new(name + " mesh")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    MODEL_COLLECTION.objects.link(obj)
    if parent:
        obj.parent = parent
    mesh.materials.append(mat)
    bevel = obj.modifiers.new("Soft arched casing edges", "BEVEL")
    bevel.width = .012
    bevel.segments = 2
    bevel.limit_method = "ANGLE"
    normal = obj.modifiers.new("Weighted arch normals", "WEIGHTED_NORMAL")
    normal.keep_sharp = True
    return obj


def arched_door_head(name, parent, center_x, bottom_y, width, spring_y, half_width,
                     rise, band_height, center_z, depth, mat, segments=32):
    """Fill the curved gap between the rectangular door leaf and its arch."""
    profile = []
    for index in range(segments + 1):
        x = center_x - width / 2 + width * index / segments
        t = (x - (center_x - half_width)) / (2 * half_width)
        top_y = spring_y + rise * math.sin(math.pi * t) - band_height
        if top_y > bottom_y + .004:
            profile.append((x, top_y))
    if len(profile) < 2:
        return None

    # Use a bounded bisection over each arch side for stable, symmetric joins.
    low = center_x - width / 2
    high = center_x
    for _ in range(32):
        mid = (low + high) / 2
        t = (mid - (center_x - half_width)) / (2 * half_width)
        if spring_y + rise * math.sin(math.pi * t) - band_height > bottom_y:
            high = mid
        else:
            low = mid
    left_x = (low + high) / 2
    right_x = 2 * center_x - left_x
    profile = [(left_x, bottom_y)]
    for index in range(1, segments):
        x = left_x + (right_x - left_x) * index / segments
        t = (x - (center_x - half_width)) / (2 * half_width)
        profile.append((x, spring_y + rise * math.sin(math.pi * t) - band_height))
    profile.append((right_x, bottom_y))

    count = len(profile)
    front_z, back_z = center_z + depth / 2, center_z - depth / 2
    vertices = []
    for z in (front_z, back_z):
        vertices.extend(blender_xyz((x, bottom_y, z)) for x, _ in profile)
        vertices.extend(blender_xyz((x, y, z)) for x, y in profile)
    front_bottom = list(range(count))
    front_top = list(range(count, 2 * count))
    back_bottom = list(range(2 * count, 3 * count))
    back_top = list(range(3 * count, 4 * count))
    faces = [
        tuple(front_bottom + list(reversed(front_top))),
        tuple(list(reversed(back_bottom)) + back_top),
    ]
    for index in range(count - 1):
        faces.extend((
            (front_top[index], front_top[index + 1], back_top[index + 1], back_top[index]),
            (front_bottom[index], back_bottom[index], back_bottom[index + 1], front_bottom[index + 1]),
        ))
    faces.extend((
        (front_bottom[0], front_top[0], back_top[0], back_bottom[0]),
        (front_bottom[-1], back_bottom[-1], back_top[-1], front_top[-1]),
    ))
    mesh = bpy.data.meshes.new(name + " mesh")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    MODEL_COLLECTION.objects.link(obj)
    if parent:
        obj.parent = parent
    mesh.materials.append(mat)
    bevel = obj.modifiers.new("Soft curved door head", "BEVEL")
    bevel.width = .006
    bevel.segments = 2
    bevel.limit_method = "ANGLE"
    return obj


def asset_group(asset_id, parent, position=(0, 0, 0)):
    return empty("asset:" + asset_id, parent, position)


def room_group(room_id):
    return ZONES[room_id]


def interaction_group(room_id, hotspot_id):
    key = (room_id, hotspot_id)
    if key not in INTERACTIONS:
        INTERACTIONS[key] = empty(f"interactive:{room_id}:{hotspot_id}", ZONES[room_id])
        INTERACTIONS[key]["hotspotId"] = hotspot_id
        INTERACTIONS[key]["roomId"] = room_id
    return INTERACTIONS[key]


def mark_asset(asset_id):
    MODELED_ASSETS.add(asset_id)


def add_asset_box(asset_id, parent, position, size, mat, yaw=0.0, bevel=.025, name="part"):
    grp = asset_group(asset_id, parent)
    mark_asset(asset_id)
    return box(f"{name}:{asset_id}", grp, position, size, mat, yaw, bevel)


def add_leaf_cluster(parent, origin, count=18, radius=.72, height=1.15, seed=0, blossom=False):
    for i in range(count):
        angle = (i * 2.399963 + seed * .73) % (2 * math.pi)
        reach = radius * (.26 + .66 * ((i * 7 + seed * 3) % 11) / 10)
        y = .35 + height * ((i * 5 + seed) % 13) / 13
        leaf = sphere(f"leaf-{seed}-{i:02d}", parent,
                      (origin[0] + math.cos(angle) * reach, origin[1] + y,
                       origin[2] + math.sin(angle) * reach),
                      (.14 + (i % 3) * .025, .075, .32 + (i % 4) * .035),
                      M["green_light"] if i % 4 == 0 else M["green"])
        leaf.rotation_euler[2] = angle
    if blossom:
        for i in range(max(3, count // 7)):
            angle = i * 2.4 + seed
            pos = (origin[0] + math.cos(angle) * radius * .68,
                   origin[1] + height * (.62 + (i % 3) * .08),
                   origin[2] + math.sin(angle) * radius * .68)
            for petal in range(5):
                a = petal * math.tau / 5
                sphere(f"flower-{seed}-{i}-{petal}", parent,
                       (pos[0] + math.cos(a) * .075, pos[1] + math.sin(a) * .075, pos[2]),
                       (.075, .055, .045), M["flower"] if i % 2 else M["flower_cream"])
            sphere(f"flower-heart-{seed}-{i}", parent, pos, (.045, .045, .045), M["brass"])


def add_pot_and_plant(parent, origin, scale=1.0, seed=0, pot_material=None, flowers=False):
    pot_material = pot_material or M["stone"]
    cylinder(f"planter-{seed}", parent, (origin[0], origin[1] + .18 * scale, origin[2]), .23 * scale, .36 * scale, pot_material)
    torus(f"planter-rim-{seed}", parent, (origin[0], origin[1] + .36 * scale, origin[2]), .22 * scale, .035 * scale, M["wood_dark"])
    add_leaf_cluster(parent, (origin[0], origin[1] + .34 * scale, origin[2]),
                     count=17, radius=.44 * scale, height=.78 * scale, seed=seed, blossom=flowers)


def add_book_stack(parent, origin, count=4, width=.38, height=.065, depth=.24, seed=0):
    palette = [M["rose"], M["cream"], M["wood_dark"], M["green"], M["tile"]]
    for i in range(count):
        z = origin[2] + i * height
        book = box(f"book-{seed}-{i}", parent, (origin[0] + (i % 2) * .035, origin[1] + height / 2 + i * height, z),
                   (width - (i % 2) * .045, height, depth), palette[(i + seed) % len(palette)], yaw=(i % 2) * .035, bevel=.012)
        box(f"book-pages-{seed}-{i}", parent, (book.location.x + .008, book.location.z + .006, book.location.y + .001),
            (width - .05, height * .35, depth - .025), M["cream"], bevel=.004)


def add_frame(parent, position, width, height, yaw=0.0, frame_mat=None, art_mat=None, name="wall-frame"):
    frame_mat = frame_mat or M["wood_dark"]
    art_mat = art_mat or M["rose_light"]
    box(name + "-outer", parent, position, (width, height, .1), frame_mat, yaw, .025)
    box(name + "-mat", parent, (position[0], position[1], position[2] + .058), (width - .1, height - .1, .025), M["cream"], yaw, .006)
    box(name + "-canvas", parent, (position[0], position[1], position[2] + .078), (width - .19, height - .19, .012), art_mat, yaw, .004)
    # A few raised shapes give each picture a hand-painted, not flat-card, feel.
    for i in range(3):
        sphere(name + f"-paint-{i}", parent,
               (position[0] - width * .18 + i * width * .16, position[1] + height * (.08 if i % 2 else -.12), position[2] + .091),
               (.12 * width, .1 * height, .012), M["wood_light"] if i == 1 else M["rose"])


def add_window(parent, center, width, height, room_id, dark=False, curtains=False):
    x, y, z = center
    glass_mat = M["nightglass"] if dark else M["glass"]
    # Windows sit on the rear (z=0) wall and face the reference camera.
    box(f"{room_id}-window-glass", parent, (x, y, z), (width, height, .045), glass_mat, bevel=.008)
    frame = M["wood_light"]
    for sx in (-1, 1): box(f"{room_id}-window-stile-{sx}", parent, (x + sx * (width / 2), y, z - .035), (.075, height + .12, .08), frame)
    for sy in (-1, 1): box(f"{room_id}-window-rail-{sy}", parent, (x, y + sy * (height / 2), z - .035), (width + .12, .075, .08), frame)
    box(f"{room_id}-window-mullion-v", parent, (x, y, z - .07), (.04, height, .04), frame, bevel=.006)
    box(f"{room_id}-window-mullion-h", parent, (x, y, z - .07), (width, .04, .04), frame, bevel=.006)
    box(f"{room_id}-window-sill", parent, (x, y - height / 2 - .1, z - .09), (width + .3, .11, .27), M["wood"], bevel=.025)
    if curtains:
        for side in (-1, 1):
            box(f"{room_id}-curtain-{side}", parent, (x + side * width * .57, y, z - .14), (.23, height + .18, .08), M["cream"], bevel=.07)
        cylinder(f"{room_id}-curtain-rod", parent, (x, y + height / 2 + .17, z - .14), .025, width + .6, M["wood_dark"], yaw=math.pi / 2)


def add_fixture_anchor(room_id, fixture_id, pos, color, intensity, distance, visible_bulb=True, parent=None):
    parent = parent or ZONES[room_id]
    anchor = empty("fixture-anchor:" + fixture_id, parent, pos)
    anchor["fixtureId"] = fixture_id
    anchor["roomId"] = room_id
    emitter = sphere("emitter:" + fixture_id, anchor, (0, 0, 0), (.19, .19, .19), M["emitter"])
    emitter["fixtureId"] = fixture_id
    emitter["lightEmitter"] = True
    emitter.data.materials[0].node_tree.nodes.get("Principled BSDF").inputs["Emission Color"].default_value = color_hex("#ffd58e")
    emitter.data.materials[0].node_tree.nodes.get("Principled BSDF").inputs["Emission Strength"].default_value = .8
    emitter.name = "emitter:" + fixture_id
    if not visible_bulb: emitter.hide_render = True
    light_data = bpy.data.lights.new("render-light:" + fixture_id, "POINT")
    light_data.color = color[:3]
    # The light manifest notes these as baked reference glows, not measured
    # wattage. Tune a restrained physical contribution and keep the fixture
    # emitter mesh as the clear, toggleable source.
    light_data.energy = intensity * LIGHT_INTENSITY_SCALE
    light_data.shadow_soft_size = .7
    light_data.cutoff_distance = distance
    light = bpy.data.objects.new("render-light:" + fixture_id, light_data)
    MODEL_COLLECTION.objects.link(light)
    light["fixtureId"] = fixture_id
    light["roomId"] = room_id
    light.parent = anchor
    light.location = (0, 0, 0)
    return anchor


def build_foundation_and_floors():
    foundation = GROUPS["house-foundation"]
    floors = GROUPS["house-floors"]
    # One contiguous L-shaped footprint: three front rooms, two rear rooms,
    # plus the porch. The rear-east cell is a planted kitchen garden.
    slabs = [(-3.2, 0, 5, 19.2, 5), (-3.2, 0, -5, 12.8, 5),
             (0, 0, 6.25, 4.8, 2.5)]
    for index, (x, y, z, width, depth) in enumerate(slabs):
        box(f"foundation-continuous-{index}", foundation, (x, -.16, z), (width + .18, .32, depth + .18), M["stone"], bevel=.09)
    for room_id in ROOM_IDS:
        cx, _, cz = ROOM_CENTERS[room_id]
        width, depth = ROOM_SIZES[room_id]
        floor = empty("floor-zone-" + room_id, floors, (cx, .015, cz))
        floor["floorRoomId"] = room_id
        if room_id in ("kitchen", "entrance"):
            tile_mat = M["tile"] if room_id == "kitchen" else M["wood"]
            box("floor-base-" + room_id, floor, (0, 0, 0), (width, .12, depth), tile_mat, bevel=.018)
            if room_id == "kitchen":
                # Fine grout lattice and subtle alternating tile warmth.
                for xx in range(-3, 4): box(f"kitchen-grout-x-{xx}", floor, (xx * .8, .067, 0), (.018, .009, depth), M["grout"], bevel=0)
                for zz in range(-2, 3): box(f"kitchen-grout-z-{zz}", floor, (0, .067, zz * 1.0), (width, .009, .018), M["grout"], bevel=0)
        else:
            box("floor-base-" + room_id, floor, (0, 0, 0), (width, .12, depth), M["wood_light"], bevel=.018)
            for plank in range(1, 12):
                x = -width / 2 + plank * width / 12
                box(f"{room_id}-floor-plank-joint-{plank:02d}", floor, (x, .064, 0), (.012, .006, depth - .05), M["wood_dark"], bevel=0)
        if room_id == "balcony":
            for xx in range(-2, 3): box(f"balcony-tile-joint-x-{xx}", floor, (xx * 1.05, .067, 0), (.012, .006, depth), M["grout"], bevel=0)
            for zz in range(-2, 3): box(f"balcony-tile-joint-z-{zz}", floor, (0, .067, zz * .85), (width, .006, .012), M["grout"], bevel=0)


WALLS = [
    ("wall-entrance-front", "z-wall", 5, (-3.2, 3.2), True, "living"),
    ("wall-study-front", "z-wall", 5, (-9.6, -3.2), True, "study"),
    ("wall-kitchen-front", "z-wall", 5, (3.2, 9.6), True, "kitchen"),
    ("wall-study-living", "x-wall", -3.2, (0, 5), False, "living"),
    ("wall-living-kitchen", "x-wall", 3.2, (0, 5), False, "kitchen"),
    ("wall-study-bedroom", "z-wall", 0, (-9.6, -3.2), False, "study"),
    ("wall-living-balcony", "z-wall", 0, (-3.2, 3.2), False, "living"),
    ("wall-bedroom-balcony", "x-wall", -3.2, (-5, 0), False, "bedroom"),
    ("wall-study-west", "x-wall", -9.6, (0, 5), True, "study"),
    ("wall-bedroom-west", "x-wall", -9.6, (-5, 0), True, "bedroom"),
    ("wall-kitchen-east", "x-wall", 9.6, (0, 5), True, "kitchen"),
    ("wall-kitchen-rear", "z-wall", 0, (3.2, 9.6), True, "kitchen"),
    ("wall-bedroom-rear", "z-wall", -5, (-9.6, -3.2), True, "bedroom"),
]
PORTALS = [
    ("entrance-living", "entrance", "living", "wall-entrance-front", "z-wall", 5, -3.2, 3.2, 0, 1.3, 2.55, "front-door"),
    ("study-living", "study", "living", "wall-study-living", "x-wall", -3.2, 0, 5, 2.5, 1.35, 2.45, "wood-door"),
    ("living-kitchen", "living", "kitchen", "wall-living-kitchen", "x-wall", 3.2, 0, 5, 3.05, 1.65, 2.55, "arch"),
    ("study-bedroom", "study", "bedroom", "wall-study-bedroom", "z-wall", 0, -9.6, -3.2, -4.45, 1.3, 2.45, "wood-door"),
    ("bedroom-balcony", "bedroom", "balcony", "wall-bedroom-balcony", "x-wall", -3.2, -5, 0, -2.5, 1.55, 2.45, "sliding-glass"),
    ("living-balcony", "living", "balcony", "wall-living-balcony", "z-wall", 0, -3.2, 3.2, 1.65, 1.8, 2.45, "sliding-glass"),
]
WINDOWS = [
    ("entrance-left-window", "wall-entrance-front", "z-wall", 5, -2.05, 1.08, 1.3, 2.55, "entrance"),
    ("entrance-right-window", "wall-entrance-front", "z-wall", 5, 2.15, 1.08, 1.3, 2.55, "entrance"),
    ("study-window", "wall-study-bedroom", "z-wall", 0, -8.32, 1.58, 1.64, 2.96, "study"),
    ("kitchen-window", "wall-kitchen-rear", "z-wall", 0, 4.8, 1.5, 1.64, 2.92, "kitchen"),
    ("bedroom-window", "wall-bedroom-rear", "z-wall", -5, -8.43, 1.36, 1.615, 3.065, "bedroom"),
]


def openings_for_wall(wall_id):
    result = []
    for portal in PORTALS:
        if portal[3] == wall_id:
            result.append((portal[8], portal[9], 0.0, portal[10], "portal"))
    for window in WINDOWS:
        if window[1] == wall_id:
            result.append((window[4], window[5], window[6], window[7], "window"))
    return result


def build_walls_and_openings():
    walls_group = GROUPS["house-walls"]
    for wall_id, axis, plane, span, exterior, owner in WALLS:
        wall_group = empty(wall_id, walls_group)
        wall_group["ownerRoom"] = owner
        connected = [p[1] for p in PORTALS if p[3] == wall_id] + [p[2] for p in PORTALS if p[3] == wall_id]
        wall_group["roomIds"] = sorted(set(connected or [owner]))
        wall_group["cameraSide"] = "front" if axis == "z-wall" and plane > 0 else "east" if axis == "x-wall" and plane > 0 else "interior"
        u0, u1 = span
        height = 3.18 if wall_id == "wall-entrance-front" else 4.0
        openings = openings_for_wall(wall_id)
        u_marks = sorted(set([u0, u1] + [v for opening in openings for v in (opening[1] * 0 + opening[0] * 0,)])) if False else [u0, u1]
        for item in openings:
            center, width = item[0], item[1]
            u_marks.extend([center - width / 2, center + width / 2])
        y_marks = sorted(set([0.0, height] + [v for item in openings for v in item[2:4]]))
        u_marks = sorted(set(round(value, 4) for value in u_marks if u0 - .001 <= value <= u1 + .001))
        u_marks = [max(u0, min(u1, value)) for value in u_marks]
        for ui in range(len(u_marks) - 1):
            ua, ub = u_marks[ui], u_marks[ui + 1]
            if ub - ua < .015: continue
            uc = (ua + ub) / 2
            for yi in range(len(y_marks) - 1):
                ya, yb = y_marks[yi], y_marks[yi + 1]
                if yb - ya < .015: continue
                yc = (ya + yb) / 2
                cut = any(abs(uc - item[0]) < item[1] / 2 and yc > item[2] and yc < item[3] for item in openings)
                if cut: continue
                length = ub - ua
                if axis == "z-wall": pos, dims, yaw = ((uc, (ya + yb) / 2, plane), (length, yb - ya, .18), 0)
                else: pos, dims, yaw = ((plane, (ya + yb) / 2, uc), (length, yb - ya, .18), math.pi / 2)
                wall_material = M["plaster"]
                if wall_id != "wall-entrance-front":
                    if owner == "living": wall_material = M["plaster_rose"]
                    elif owner == "study": wall_material = M["plaster_blue"]
                    elif owner == "bedroom": wall_material = M["plaster_bedroom"]
                box(f"wall-segment:{wall_id}:{ui}:{yi}", wall_group, pos, dims, wall_material, yaw, .012)
        # Interior baseboard and clean plaster trim make the shared shell read as one house.
        if axis == "z-wall": pos, dims, yaw = ((sum(span) / 2, .11, plane + .1), (u1 - u0, .22, .08), 0)
        else: pos, dims, yaw = ((plane + .1, .11, sum(span) / 2), (u1 - u0, .22, .08), math.pi / 2)
        box("wall-cap:" + wall_id, wall_group, pos, dims, M["wood_light"], yaw, .016)
    for portal in PORTALS: build_portal(portal)
    for window in WINDOWS: build_wall_window(window)


def build_front_door_assembly(group, center, width, height, plane,
                              arch_spring, arch_half_width, arch_rise, arch_band_height):
    """Build the entrance door as a paneled, two-sided 3D assembly."""
    leaf_width = width - .12
    leaf_height = height - .12
    leaf_bottom = (height - leaf_height) / 2
    leaf_top = leaf_bottom + leaf_height
    leaf_depth = .09
    leaf_center_z = plane + .105
    front_z = leaf_center_z + leaf_depth / 2
    back_z = leaf_center_z - leaf_depth / 2

    window_width = leaf_width * .52
    window_height = leaf_height * .24
    window_center_y = leaf_bottom + leaf_height * .76
    window_bottom = window_center_y - window_height / 2
    window_top = window_center_y + window_height / 2
    window_side_width = (leaf_width - window_width) / 2

    # Build the leaf around a real opening so the amber glass reads from both sides.
    lower_height = window_bottom - leaf_bottom
    box("door-leaf:entrance-living", group,
        (center, (leaf_bottom + window_bottom) / 2, leaf_center_z),
        (leaf_width, lower_height, leaf_depth), M["wood"], bevel=.018)
    for side in (-1, 1):
        side_x = center + side * (window_width / 2 + window_side_width / 2)
        box(f"door-window-side-core:{side}", group,
            (side_x, window_center_y, leaf_center_z),
            (window_side_width, window_height, leaf_depth), M["wood"], bevel=.012)
    top_rail_height = leaf_top - window_top
    box("door-window-top-core", group,
        (center, (window_top + leaf_top) / 2, leaf_center_z),
        (leaf_width, top_rail_height, leaf_depth), M["wood"], bevel=.012)
    arched_door_head("door-arched-top-infill", group, center, leaf_top, leaf_width,
                     arch_spring, arch_half_width, arch_rise, arch_band_height,
                     leaf_center_z, leaf_depth, M["wood"])

    # Narrow vertical oak boards and perimeter rails appear on the front and back.
    stile_width = .075
    board_count = 7
    board_span = leaf_width - 2 * stile_width
    board_pitch = board_span / board_count
    board_height = max(.1, lower_height - .1)
    board_center_y = leaf_bottom + lower_height / 2
    for face_name, face_z in (
        ("front", front_z + .009),
        ("back", back_z - .009),
    ):
        for side in (-1, 1):
            stile_x = center + side * (leaf_width / 2 - stile_width / 2)
            box(f"door-perimeter-stile:{face_name}:{side}", group,
                (stile_x, (leaf_bottom + leaf_top) / 2, face_z),
                (stile_width, leaf_height, .018), M["wood_light"], bevel=.006)
        box(f"door-top-rail-face:{face_name}", group,
            (center, leaf_top - top_rail_height / 2, face_z),
            (leaf_width, top_rail_height, .018), M["wood_light"], bevel=.006)
        box(f"door-bottom-rail-face:{face_name}", group,
            (center, leaf_bottom + .035, face_z),
            (leaf_width - .04, .07, .018), M["wood_light"], bevel=.006)
        for index in range(board_count):
            board_x = center - board_span / 2 + (index + .5) * board_pitch
            board_mat = M["wood_light"] if index % 3 == 1 else M["wood"]
            box(f"door-vertical-board:{face_name}:{index}", group,
                (board_x, board_center_y, face_z),
                (board_pitch - .012, board_height, .018), board_mat, bevel=.004)

    # Four warm glass panes with timber perimeter and 2x2 muntins on both faces.
    frame_width = .045
    muntin_width = .034
    pane_width = (window_width - 2 * frame_width - muntin_width) / 2
    pane_height = (window_height - 2 * frame_width - muntin_width) / 2
    for row in range(2):
        pane_y = window_center_y + (row - .5) * (pane_height + muntin_width)
        for column in range(2):
            pane_x = center + (column - .5) * (pane_width + muntin_width)
            box(f"door-glass-pane:{row}:{column}", group,
                (pane_x, pane_y, leaf_center_z),
                (pane_width, pane_height, .036), M["door_glass"], bevel=.008)

    for face_name, face_z in (
        ("front", front_z + .009),
        ("back", back_z - .009),
    ):
        face_depth = .018
        for side in (-1, 1):
            box(f"door-window-frame-side:{face_name}:{side}", group,
                (center + side * (window_width / 2 - frame_width / 2), window_center_y, face_z),
                (frame_width, window_height, face_depth), M["wood_light"], bevel=.005)
        for side in (-1, 1):
            box(f"door-window-frame-rail:{face_name}:{side}", group,
                (center, window_center_y + side * (window_height / 2 - frame_width / 2), face_z),
                (window_width, frame_width, face_depth), M["wood_light"], bevel=.005)
        box(f"door-window-muntin-vertical:{face_name}", group,
            (center, window_center_y, face_z),
            (muntin_width, window_height - frame_width * 2, face_depth), M["wood"], bevel=.004)
        box(f"door-window-muntin-horizontal:{face_name}", group,
            (center, window_center_y, face_z),
            (window_width - frame_width * 2, muntin_width, face_depth), M["wood"], bevel=.004)

    # Keep one manifest node for the complete lockset and hinges; don't create a second generic prop.
    hardware = asset_group("entrance.door-hardware", group)
    mark_asset("entrance.door-hardware")
    handle_x = center + leaf_width * .34
    for face_name, face_z, direction in (
        ("front", front_z + .014, 1),
        ("back", back_z - .014, -1),
    ):
        box(f"door-lock-backplate:{face_name}", hardware,
            (handle_x, 1.27, face_z), (.092, .34, .028), M["bronze"], bevel=.024)
        sphere(f"door-lock-rosette:{face_name}", hardware,
               (handle_x, 1.29, face_z + direction * .027), (.076, .076, .028), M["brass"])
        sphere(f"door-lock-knob:{face_name}", hardware,
               (handle_x, 1.29, face_z + direction * .055), (.052, .052, .052), M["bronze"])
        sphere(f"door-lock-keyhole:{face_name}", hardware,
               (handle_x, 1.08, face_z + direction * .029), (.018, .028, .014), M["wood_dark"])

        hinge_x = center - leaf_width / 2 + .035
        for hinge_index, hinge_y in enumerate((.38, 1.27, 2.16)):
            box(f"door-hinge-plate:{face_name}:{hinge_index}", hardware,
                (hinge_x, hinge_y, face_z), (.055, .14, .026), M["bronze"], bevel=.008)
            cylinder(f"door-hinge-pin:{face_name}:{hinge_index}", hardware,
                     (hinge_x, hinge_y, face_z + direction * .02), .014, .13, M["brass"], segments=16)


def build_portal(portal):
    portal_id, room_a, room_b, wall_id, axis, plane, u0, u1, center, width, height, style = portal
    group = empty("portal:" + portal_id, GROUPS["house-portals"])
    group["portalId"] = portal_id
    group["fromRoom"] = room_a
    group["toRoom"] = room_b
    group["wallId"] = wall_id
    trim = M["wood_light"] if style != "arch" else M["cream"]
    if axis == "z-wall":
        base_center = (center, 0, plane + .02)
        left = (center - width / 2, height / 2, plane + .03)
        right = (center + width / 2, height / 2, plane + .03)
        lintel = (center, height + .045, plane + .03)
        jamb_dims, lintel_dims = (.11, height, .14), (width + .22, .11, .14)
        y_axis_yaw = 0
    else:
        base_center = (plane + .02, 0, center)
        left = (plane + .03, height / 2, center - width / 2)
        right = (plane + .03, height / 2, center + width / 2)
        lintel = (plane + .03, height + .045, center)
        jamb_dims, lintel_dims = (.14, height, .11), (.14, .11, width + .22)
        y_axis_yaw = 0
    if style == "arch":
        box("arch-jamb-a:" + portal_id, group, left, jamb_dims, trim, y_axis_yaw, .04)
        box("arch-jamb-b:" + portal_id, group, right, jamb_dims, trim, y_axis_yaw, .04)
        box("arch-lintel:" + portal_id, group, lintel, lintel_dims, trim, y_axis_yaw, .04)
        # Rounded arch crown in three curved segments.
        for index in range(7):
            t = (index / 6 - .5) * math.pi
            px = center + math.sin(t) * width / 2
            py = height - .02 + math.cos(t) * .26
            if axis == "z-wall": pos = (px, py, plane + .04)
            else: pos = (plane + .04, py, center + math.sin(t) * width / 2)
            sphere(f"arch-crown:{portal_id}:{index}", group, pos, (.17, .17, .15), trim)
    elif style == "front-door" and axis == "z-wall":
        box("portal-jamb-a:" + portal_id, group, left, jamb_dims, M["wood_light"], y_axis_yaw, .026)
        box("portal-jamb-b:" + portal_id, group, right, jamb_dims, M["wood_light"], y_axis_yaw, .026)
        arch_spring = height - .08
        arch_half_width = (width + .22) / 2
        arch_rise = .24
        arch_band_height = .13
        arch_plane = plane + .12
        arch_depth = .18
        arch_band("door-arched-surround:" + portal_id, group, center, arch_spring,
                  arch_half_width, arch_rise, arch_band_height, arch_plane, arch_depth,
                  M["wood_light"])
        front_arch_z = arch_plane + arch_depth / 2 + .008
        underside = [
            (center + (2 * step / 12 - 1) * arch_half_width,
             arch_spring + arch_rise * math.sin(math.pi * step / 12) - arch_band_height,
             front_arch_z)
            for step in range(13)
        ]
        curve_pipe("door-arch-inner-bead:" + portal_id, group, underside, .012, M["wood"], resolution=4)
    else:
        box("portal-jamb-a:" + portal_id, group, left, jamb_dims, trim, y_axis_yaw, .026)
        box("portal-jamb-b:" + portal_id, group, right, jamb_dims, trim, y_axis_yaw, .026)
        box("portal-lintel:" + portal_id, group, lintel, lintel_dims, trim, y_axis_yaw, .026)
    box("portal-threshold:" + portal_id, group, base_center, (width, .06, .3), M["wood_dark"], bevel=.016)
    if style in ("front-door", "wood-door"):
        if style == "front-door" and axis == "z-wall":
            build_front_door_assembly(group, center, width, height, plane,
                                      arch_spring, arch_half_width, arch_rise, arch_band_height)
        else:
            leaf_center = (center, height / 2, plane + .105) if axis == "z-wall" else (plane + .105, height / 2, center)
            box("door-leaf:" + portal_id, group, leaf_center, (width - .12, height - .12, .09), M["wood"], bevel=.035)
            for row in range(3):
                y = .22 + row * (height - .55) / 3
                pos = (center, y, plane + .16) if axis == "z-wall" else (plane + .16, y, center)
                box(f"door-panel-rail:{portal_id}:{row}", group, pos, (width - .28, .035, .025), M["wood_dark"], bevel=.008)
    elif style == "sliding-glass":
        panel_w = width * .22
        for side in (-1, 1):
            if axis == "z-wall": pos = (center + side * width * .36, height / 2, plane + .07)
            else: pos = (plane + .07, height / 2, center + side * width * .36)
            box(f"sliding-glass-panel:{portal_id}:{side}", group, pos,
                (panel_w, height - .05, .045) if axis == "z-wall" else (.045, height - .05, panel_w), M["glass"], bevel=.01)


def build_wall_window(window):
    window_id, wall_id, axis, plane, center, width, bottom, top, room_id = window
    group = empty("window:" + window_id, GROUPS["house-walls"])
    height = top - bottom
    mid = (top + bottom) / 2
    if axis == "z-wall": center_pos = (center, mid, plane - .015)
    else: center_pos = (plane - .015, mid, center)
    add_window(group, center_pos, width, height, window_id, dark=room_id in ("study", "bedroom"), curtains=room_id in ("study", "bedroom"))


def roof_mesh(name, parent, x0, x1, z0, z1, ridge_y, eave_y, ridge_z, material_top):
    """Create two pitched roof planes along X with tiled, staggered courses."""
    roof = empty(name, parent)
    for side in (-1, 1):
        edge_z = z0 if side < 0 else z1
        verts = [blender_xyz((x0, ridge_y, ridge_z)), blender_xyz((x1, ridge_y, ridge_z)),
                 blender_xyz((x1, eave_y, edge_z)), blender_xyz((x0, eave_y, edge_z))]
        mesh = bpy.data.meshes.new(f"{name} slope mesh")
        mesh.from_pydata(verts, [], [(0, 1, 2, 3)])
        mesh.update()
        obj = bpy.data.objects.new(f"{name} slope {side}", mesh)
        MODEL_COLLECTION.objects.link(obj)
        obj.parent = roof
        obj.data.materials.append(M["wood_dark"])
        # Tile rows follow the slope; individual pieces share cube geometry/materials.
        run = abs(edge_z - ridge_z)
        rise = abs(ridge_y - eave_y)
        length = math.sqrt(run * run + rise * rise)
        angle = math.atan2(rise, run) * (1 if side < 0 else -1)
        rows = max(4, int(length / .34))
        cols = max(8, int((x1 - x0) / .38))
        for row in range(rows):
            distance = (row + .5) * length / rows
            z = ridge_z + side * math.cos(abs(angle)) * distance
            y = ridge_y - math.sin(abs(angle)) * distance
            for col in range(cols):
                x = x0 + (col + .5 + (row % 2) * .5) * (x1 - x0) / cols
                if x > x1 - .08: x -= (x1 - x0) / cols * .5
                tile = box(f"terracotta-shingle:{name}:{side}:{row}:{col}", roof,
                           (x, y, z), ((x1 - x0) / cols * .95, .085, length / rows * 1.08),
                           material_top if (row + col) % 4 else M["rose"], yaw=angle, bevel=.018)
    return roof


def build_roof_and_exterior():
    roof_group = GROUPS["house-roof"]
    # Main gabled roof over the front wing; a smaller west wing roof ties in
    # above the bedroom. The balcony remains open to the night sky.
    entry = empty("roof-entry-gable", roof_group)
    roof_mesh("entry-gable", entry, -3.3, 3.3, .0, 5.25, 5.0, 3.25, 2.5, M["tile"])
    main = empty("roof-main", roof_group)
    roof_mesh("front-wing-roof", main, -9.7, 9.7, -.15, 5.2, 5.55, 3.5, 2.5, M["tile"])
    roof_mesh("bedroom-wing-roof", main, -9.7, -3.15, -5.2, .15, 5.05, 3.25, -2.5, M["tile"])
    # Eaves, ridge caps and exposed timber ends.
    for z in (-.12, 5.14):
        box("front-roof-eave:" + str(z), main, (0, 3.48, z), (19.6, .16, .18), M["wood_dark"], bevel=.035)
    box("roof-ridge-main", main, (0, 5.58, 2.5), (19.5, .24, .26), M["tile"], bevel=.09)
    for x in (-9.45, -3.35, 3.35, 9.45):
        box("gable-timber-support:" + str(x), main, (x, 4.15, 2.5), (.18, 2.6, .18), M["wood_dark"], bevel=.025)
    # Chimney visible over the front cottage.
    chimney = empty("asset:entrance.chimney", roof_group, (2.05, 4.85, 2.2))
    mark_asset("entrance.chimney")
    box("chimney-brick-shaft", chimney, (0, .62, 0), (.62, 1.36, .58), M["stone"], bevel=.035)
    box("chimney-cap", chimney, (0, 1.35, 0), (.78, .2, .74), M["tile"], bevel=.04)
    for i in range(5): box(f"chimney-mortar-{i}", chimney, (0, .3 + i * .22, .3), (.57, .018, .012), M["grout"], bevel=0)
    # Soft cottage facade gable and warm porch/yard features.
    entrance = ZONES["entrance"]
    porch_group = interaction_group("entrance", "door")
    mark_asset("entrance.front-door")
    # The entrance portal owns the arched timber casing; don't add a second straight lintel here.
    nameplate = interaction_group("entrance", "nameplate")
    g = asset_group("entrance.nameplate", nameplate, (-.95, 2.12, 5.22)); mark_asset("entrance.nameplate")
    box("nameplate-border", g, (0, 0, 0), (1.05, .48, .07), M["wood_dark"], bevel=.08)
    box("nameplate-ivory-inset", g, (0, .015, .045), (.9, .34, .025), M["cream"], bevel=.045)
    sphere("nameplate-heart", g, (0, .02, .07), (.1, .09, .025), M["rose"])
    # Porch planks and two broad steps.
    porch = asset_group("entrance.porch", entrance); mark_asset("entrance.porch")
    box("porch-deck", porch, (0, .08, -.3), (4.7, .16, 1.5), M["wood_light"], bevel=.05)
    for i in range(9): box(f"porch-board-joint-{i}", porch, (-2.25 + i * .56, .165, -.3), (.018, .012, 1.42), M["wood_dark"], bevel=0)
    for i in range(2):
        box(f"porch-step-{i}", porch, (0, -.01 - i * .055, 1.3 + i * .42), (4.15 - i * .24, .14, .42), M["wood"], bevel=.035)
    # Mailbox and garden path.
    mailbox = interaction_group("entrance", "mailbox")
    mg = asset_group("entrance.mailbox", mailbox, (2.45, 0, 1.0)); mark_asset("entrance.mailbox")
    cylinder("mailbox-post", mg, (0, .61, 0), .07, 1.22, M["wood_dark"])
    box("mailbox-body", mg, (0, 1.35, 0), (.72, .48, .54), M["rose"], bevel=.1)
    box("mailbox-lid", mg, (0, 1.62, 0), (.8, .12, .6), M["brass"], bevel=.05)
    box("mailbox-slot", mg, (0, 1.37, .28), (.36, .045, .025), M["wood_dark"], bevel=.01)
    for i in range(6):
        x = math.sin(i * .67) * .16
        z = 2.05 + i * .55
        box(f"front-path-stone-{i}", entrance, (x, .04, z), (.6, .075, .4), M["stone"], bevel=.07)
    # Timber picket fence and shrub beds.
    for side in (-1, 1):
        for i in range(6):
            x = side * (2.55 + i * .34)
            box(f"garden-fence-picket:{side}:{i}", entrance, (x, .42, 3.25), (.09, .74, .1), M["wood"], bevel=.025)
        box(f"garden-fence-rail:{side}", entrance, (side * 3.4, .38, 3.25), (2.35, .1, .12), M["wood_light"], bevel=.02)
    for side in (-1, 1):
        for i in range(3):
            origin = (side * (2.1 + .22 * (i % 2)), .0, 1.1 + i * .58)
            add_pot_and_plant(entrance, origin, .72, 100 + side * 10 + i, M["tile"], flowers=True)
    # Ivy and blossoms climb the gable edges.
    for side in (-1, 1):
        for i in range(16):
            y = 2.6 + i * .13
            z = 4.98 + math.sin(i * .75 + side) * .15
            sphere(f"entry-ivy-leaf:{side}:{i}", entrance, (side * (2.8 + .08 * math.sin(i)), y, z), (.19, .11, .26), M["green"] if i % 3 else M["green_light"])
            if i % 3 == 0: sphere(f"entry-rose-bloom:{side}:{i}", entrance, (side * 2.78, y + .05, z + .12), (.095, .09, .08), M["flower"])


def add_rug(parent, center, size, asset_id, color=None):
    # Lift the woven surface above the room floor slab, which is 0.12 m thick.
    grp = asset_group(asset_id, parent, (center[0], center[1] + .04, center[2])); mark_asset(asset_id)
    base_mat = color or M["rug"]
    box("woven-rug-field:" + asset_id, grp, (0, .04, 0), (size[0], .06, size[1]), base_mat, bevel=.02)
    for side in (-1, 1):
        box(f"rug-border:{asset_id}:{side}", grp, (0, .075, side * (size[1] / 2 - .11)), (size[0] - .14, .018, .025), M["cream"], bevel=.004)
    for i in range(8):
        x = -size[0] / 2 + .18 + i * (size[0] - .36) / 7
        box(f"rug-motif:{asset_id}:{i}", grp, (x, .078, 0), (.09, .016, size[1] * .36), M["rose_light" if i % 2 else "cream"], bevel=.012)
    for side in (-1, 1):
        for i in range(14):
            x = -size[0] / 2 + i * size[0] / 13
            box(f"rug-fringe:{asset_id}:{side}:{i}", grp, (x, .035, side * (size[1] / 2 + .1)), (.018, .018, .18), M["cream"], bevel=.006)
    return grp


def build_living():
    room = ZONES["living"]
    # Sofa against the west wall, soft layered cushions and a tasseled throw.
    sofa = interaction_group("living", "sofa")
    frame = asset_group("living.sofa", sofa, (-1.28, 0, .78)); mark_asset("living.sofa")
    box("sofa-oak-base", frame, (0, .48, 0), (3.45, .35, 1.05), M["wood"], bevel=.12)
    box("sofa-front-apron", frame, (0, .58, .48), (3.15, .32, .09), M["wood_light"], bevel=.04)
    for side in (-1, 1):
        box(f"sofa-arm-oak-{side}", frame, (side * 1.55, .86, .05), (.35, .82, 1.05), M["wood"], bevel=.15)
        box(f"sofa-leg-{side}-front", frame, (side * 1.42, .18, .36), (.12, .36, .14), M["wood_dark"])
        box(f"sofa-leg-{side}-back", frame, (side * 1.42, .18, -.38), (.12, .36, .14), M["wood_dark"])
    for seat in range(3):
        box(f"sofa-seat-cushion-{seat}", frame, (-.92 + seat * .92, .76, .02), (.9, .34, .88), M["rose"], bevel=.16)
        box(f"sofa-back-cushion-{seat}", frame, (-.92 + seat * .92, 1.28, -.4), (.9, .9, .36), M["rose_light" if seat == 1 else "rose"], bevel=.18)
    # Pillows, sculpted flower pillow, knit throw and hand-finished seam details.
    pillow_positions = [(-2.3, 1.38, .04), (-1.45, 1.45, .1), (-.55, 1.43, .02), (.1, 1.35, -.03)]
    pillow_ids = ["living.sofa-pillow-left", "living.sofa-pillow-flower", "living.sofa-pillow-knit", "living.sofa-pillow-rose"]
    for i, (asset_id, pos) in enumerate(zip(pillow_ids, pillow_positions)):
        g = asset_group(asset_id, sofa, pos); mark_asset(asset_id)
        sphere(f"sofa-pillow:{asset_id}", g, (0, 0, 0), (.42, .38, .23), M["rose"] if i in (1, 3) else M["cream"])
        if i == 1:
            for petal in range(8):
                a = petal * math.tau / 8
                sphere(f"flower-pillow-petal-{petal}", g, (math.cos(a) * .14, math.sin(a) * .14, .16), (.14, .13, .055), M["rose_light"])
            sphere("flower-pillow-center", g, (0, 0, .19), (.1, .1, .05), M["brass"])
    throw = asset_group("living.sofa-throw", sofa, (.55, .98, .32)); mark_asset("living.sofa-throw")
    box("sofa-knit-throw-fold", throw, (0, 0, 0), (.64, .13, .35), M["cream"], yaw=-.18, bevel=.1)
    for i in range(9): box(f"sofa-throw-fringe-{i}", throw, (-.28 + i * .07, -.22, .01), (.022, .38, .025), M["cream"], bevel=.006)
    add_rug(room, (0, 0, 0), (4.6, 2.85), "living.rug")
    # Oak coffee table, turned legs and record player.
    table = interaction_group("living", "record-player")
    tg = asset_group("living.coffee-table", table, (.25, 0, 1.15)); mark_asset("living.coffee-table")
    box("coffee-table-top", tg, (0, .78, 0), (1.75, .13, 1.0), M["wood_light"], bevel=.12)
    for i, (x, z) in enumerate([(-.62, -.32), (.62, -.32), (-.62, .32), (.62, .32)]):
        box(f"coffee-table-leg-{i}", tg, (x, .4, z), (.11, .72, .12), M["wood"], bevel=.035)
    player = asset_group("living.record-player", table, (.25, .97, 1.15)); mark_asset("living.record-player")
    box("record-player-wood-case", player, (0, 0, 0), (.76, .12, .57), M["wood_dark"], bevel=.055)
    cylinder("record-platter", player, (0, .09, -.03), .22, .025, M["black"])
    torus("record-groove-outer", player, (0, .115, -.03), .17, .007, M["brass"])
    cylinder("record-label", player, (0, .116, -.03), .055, .012, M["rose"])
    box("tonearm", player, (.25, .17, .12), (.035, .24, .035), M["brass"], yaw=-.55, bevel=.012)
    # Cream armchair and rose pillow to the east of the table.
    chair = interaction_group("living", "sofa")
    cg = asset_group("living.armchair", chair, (2.05, 0, 1.55)); mark_asset("living.armchair")
    box("armchair-seat", cg, (0, .58, 0), (1.25, .32, 1.0), M["cream"], bevel=.18)
    box("armchair-back", cg, (0, 1.12, -.4), (1.25, 1.05, .24), M["cream"], bevel=.16)
    for side in (-1, 1):
        box(f"armchair-wood-arm-{side}", cg, (side * .62, .88, .02), (.13, .56, .9), M["wood"], bevel=.045)
        box(f"armchair-leg-{side}-front", cg, (side * .51, .18, .34), (.1, .35, .1), M["wood_dark"])
        box(f"armchair-leg-{side}-back", cg, (side * .51, .18, -.37), (.1, .35, .1), M["wood_dark"])
    g = asset_group("living.armchair-pillow", chair, (2.05, 1.08, 1.1)); mark_asset("living.armchair-pillow")
    sphere("armchair-rose-pillow", g, (0, 0, 0), (.32, .3, .18), M["rose"])
    throw = asset_group("living.armchair-throw", chair, (2.56, .88, 1.45)); mark_asset("living.armchair-throw")
    box("armchair-knit-throw", throw, (0, -.05, 0), (.38, .8, .12), M["knit"], yaw=.16, bevel=.08)
    for i in range(6): box(f"armchair-throw-fringe-{i}", throw, (-.14 + i * .055, -.48, .02), (.025, .17, .02), M["cream"], bevel=.004)
    # Pouf, console, five gallery frames and two warm lamps.
    pouf = asset_group("living.pouf", room, (-.2, .26, 2.05)); mark_asset("living.pouf")
    sphere("rose-knit-pouf", pouf, (0, .28, 0), (.68, .58, .64), M["knit"])
    console = asset_group("living.console", room, (1.95, 0, .28)); mark_asset("living.console")
    box("living-console-top", console, (0, 1.05, 0), (1.9, .16, .62), M["wood"])
    for side in (-1, 1): box(f"living-console-cabinet-{side}", console, (side * .55, .55, 0), (.72, .85, .58), M["wood_light"], bevel=.04)
    for i in range(5): box(f"vinyl-spines-{i}", console, (-.22 + i * .1, .45, .27), (.065, .52, .03), M["wood_dark" if i % 2 else "rose"], bevel=.005)
    for i in range(5):
        frame_id = f"living.wall-art-{i + 1:02d}"
        record = next(asset for asset in MANIFEST["assets"] if asset["id"] == frame_id)
        bbox = record.get("referenceBbox", [400, 200, 480, 320])
        position = projected_reference_wall_position("living", bbox, "x", -3.2, .12)
        g = asset_group(frame_id, room, position); g.rotation_euler[2] = math.pi / 2; mark_asset(frame_id)
        width = max(.62, min(1.45, (bbox[2] - bbox[0]) / 1024 * 9.3 * .9))
        height = max(.68, min(1.75, (bbox[3] - bbox[1]) / 1024 * 9.3 * .82))
        add_frame(g, (0, 0, 0), width, height, frame_mat=M["wood_dark"], art_mat=M["rose_light"], name=frame_id)

    # Two oak display shelves on the right wall, with the books, trailing
    # plants, and warm orb visible in the source image.
    shelf_record = next(asset for asset in MANIFEST["assets"] if asset["id"] == "living.wall-shelf")
    shelf_wall_pos = projected_reference_wall_position("living", shelf_record["referenceBbox"], "z", 0, .15)
    shelf = asset_group("living.wall-shelf", room, (shelf_wall_pos[0], 0, shelf_wall_pos[2])); mark_asset("living.wall-shelf")
    box("living-shelf-lower-board", shelf, (0, 2.46, 0), (2.65, .1, .38), M["wood_light"], bevel=.035)
    box("living-shelf-upper-board", shelf, (0, 3.12, 0), (2.65, .1, .38), M["wood_light"], bevel=.035)
    for x in (-1.02, 1.02):
        box(f"living-shelf-upright-{x}", shelf, (x, 2.81, -.05), (.09, .62, .26), M["wood"], bevel=.025)
    books = asset_group("living.shelf-books", shelf); mark_asset("living.shelf-books")
    book_colors = [M["rose"], M["cream"], M["wood_dark"], M["green"], M["tile"]]
    for i in range(9):
        x = -.82 + i * .2
        height = .3 + (i % 3) * .08
        box(f"living-shelf-book-{i}", books, (x, 2.51 + height / 2, .01), (.15, height, .23), book_colors[i % len(book_colors)], yaw=(i % 2) * .035, bevel=.012)
    for i in range(5):
        x = -.45 + i * .19
        height = .33 + (i % 2) * .09
        box(f"living-upper-shelf-book-{i}", books, (x, 3.17 + height / 2, .01), (.14, height, .22), book_colors[(i + 2) % len(book_colors)], yaw=-(i % 2) * .03, bevel=.01)
    shelf_plants = asset_group("living.shelf-planters", shelf); mark_asset("living.shelf-planters")
    add_pot_and_plant(shelf_plants, (-1.02, 3.17, .02), .48, 228, M["tile"])
    add_pot_and_plant(shelf_plants, (1.03, 3.17, .02), .5, 229, M["rose"], flowers=True)
    orb_record = next(asset for asset in MANIFEST["assets"] if asset["id"] == "living.shelf-glow-orb")
    orb_position = projected_reference_wall_position("living", orb_record["referenceBbox"], "z", 0, .17)
    orb = asset_group("living.shelf-glow-orb", room, orb_position); mark_asset("living.shelf-glow-orb")
    sphere("living-shelf-glow-orb", orb, (0, 0, 0), (.19, .22, .15), M["emitter"])

    console_art_record = next(asset for asset in MANIFEST["assets"] if asset["id"] == "living.console-art")
    console_art_pos = projected_reference_wall_position("living", console_art_record["referenceBbox"], "z", 0, .16)
    console_art = asset_group("living.console-art", room, console_art_pos); mark_asset("living.console-art")
    add_frame(console_art, (0, 0, 0), .7, .9, frame_mat=M["wood_dark"], art_mat=M["rose_light"], name="living-console-art")

    monstera = asset_group("living.monstera", room, (2.38, 0, -.45)); mark_asset("living.monstera")
    add_pot_and_plant(monstera, (0, 0, 0), 1.05, 231, M["tile"])
    g = asset_group("living.floor-lamp", room, (2.42, 0, .52)); mark_asset("living.floor-lamp")
    cylinder("floor-lamp-base", g, (0, .08, 0), .28, .12, M["brass"])
    cylinder("floor-lamp-pole", g, (0, 1.05, 0), .035, 1.95, M["brass"])
    cylinder("floor-lamp-shade", g, (0, 2.05, 0), .42, .48, M["cream"])
    add_fixture_anchor("living", "LIV-L01", (2.42, 2.05, .52), (1.0, .64, .32), 32, 3.4, parent=room)
    g = asset_group("living.console-lamp", room, (2.05, 1.2, .3)); mark_asset("living.console-lamp")
    cylinder("console-lamp-stem", g, (0, .2, 0), .04, .4, M["brass"])
    sphere("console-lamp-shade", g, (0, .52, 0), (.32, .36, .32), M["emitter"])
    add_fixture_anchor("living", "LIV-L02", (2.05, 1.6, .3), (1.0, .69, .39), 18, 2.4, parent=room)
    for x in (-1.7, 1.6):
        cylinder("living-candle", room, (x, .22, 1.0), .1, .28, M["cream"])
        sphere("living-candle-flame", room, (x, .39, 1.0), (.035, .08, .035), M["emitter"])
    for i, pos in enumerate([(-2.65, 0, .4), (2.7, 0, .0), (2.8, 0, 2.4), (-2.5, 0, 2.8)]):
        add_pot_and_plant(room, pos, .7 if i % 2 else .9, 200 + i, M["stone"], flowers=i == 2)


def build_kitchen():
    room = ZONES["kitchen"]
    # L-shaped oak cupboards and stone worktops along rear and east walls.
    counter = interaction_group("kitchen", "tea")
    for side, x, z, width, depth in [("left", -1.55, -1.8, 3.05, .72), ("corner", -.15, -1.12, .78, 1.65), ("right", 1.25, -1.8, 2.45, .72)]:
        asset_id = "kitchen.counter-left" if side == "left" else "kitchen.counter-corner" if side == "corner" else "kitchen.counter-right"
        g = asset_group(asset_id, counter, (x, 0, z)); mark_asset(asset_id)
        box("base-cabinet", g, (0, .48, 0), (width, .92, depth), M["wood_light"], bevel=.035)
        box("countertop", g, (0, 1.02, 0), (width + .09, .16, depth + .1), M["wood"], bevel=.035)
        for i in range(max(2, int(width / .55))):
            px = -width / 2 + (i + .5) * width / max(2, int(width / .55))
            box(f"cabinet-door-{i}", g, (px, .48, depth / 2 + .012), (width / max(2, int(width / .55)) - .035, .76, .025), M["wood"], bevel=.022)
            sphere(f"cabinet-brass-knob-{i}", g, (px + .1, .51, depth / 2 + .043), (.055, .055, .035), M["brass"])
    # Enamel farmhouse sink, inset basin and brass faucet.
    sink = asset_group("kitchen.sink", counter, (-1.65, 1.12, -1.8)); mark_asset("kitchen.sink")
    box("sink-rim", sink, (0, .05, 0), (1.15, .16, .61), M["white"], bevel=.09)
    box("sink-basin", sink, (0, -.03, -.02), (.82, .035, .38), M["black"], bevel=.08)
    faucet = asset_group("kitchen.faucet", counter, (-1.64, 1.28, -1.48)); mark_asset("kitchen.faucet")
    curve_pipe("brass-gooseneck", faucet, [(0, 0, 0), (0, .42, 0), (.08, .55, -.08), (.24, .53, -.08)], .035, M["brass"])
    sphere("faucet-handle", faucet, (-.21, .08, 0), (.06, .08, .06), M["brass"])
    # Stove, four controls, copper pans and a sculpted range hood.
    stove = asset_group("kitchen.stove", counter, (.42, 1.15, -1.8)); mark_asset("kitchen.stove")
    box("stove-enamel-top", stove, (0, .12, 0), (1.2, .12, .67), M["black"], bevel=.04)
    for x in (-.35, .35):
        for z in (-.18, .18):
            torus("stove-burner", stove, (x, .2, z), .12, .022, M["bronze"], segments=20)
    box("oven-door", stove, (0, -.36, .3), (.82, .5, .07), M["black"], bevel=.045)
    for i in range(4): sphere(f"stove-knob-{i}", stove, (-.37 + i * .25, .42, .36), (.075, .075, .05), M["brass"])
    hood = asset_group("kitchen.range-hood", room, (.55, 2.25, -1.1)); mark_asset("kitchen.range-hood")
    box("range-hood-chimney", hood, (0, .52, 0), (.65, 1.0, .62), M["white"], bevel=.06)
    box("range-hood-canopy", hood, (0, -.08, 0), (1.55, .28, 1.0), M["white"], bevel=.1)
    # Ivory retro refrigerator and note.
    fridge = interaction_group("kitchen", "fridge-note")
    fg = asset_group("kitchen.fridge", fridge, (2.35, 0, -1.0)); mark_asset("kitchen.fridge")
    box("refrigerator-body", fg, (0, 1.15, 0), (1.12, 2.35, .94), M["white"], bevel=.16)
    box("fridge-freezer-seam", fg, (0, 1.78, .48), (1.0, .025, .025), M["wood_light"], bevel=.01)
    for y in (.9, 2.05): box(f"refrigerator-handle-{y}", fg, (.42, y, .53), (.07, .46, .06), M["brass"], bevel=.025)
    g = asset_group("kitchen.fridge-note", fridge, (-.02, 1.95, .51)); mark_asset("kitchen.fridge-note")
    box("fridge-note-paper", g, (0, 0, 0), (.36, .4, .03), M["cream"], bevel=.025)
    sphere("fridge-note-magnet", g, (0, .19, .025), (.07, .07, .035), M["rose"])
    # Window and sunlit sill plants.
    add_window(room, (-1.95, 2.25, -2.4), 2.45, 1.65, "kitchen", dark=False, curtains=False)
    for i, x in enumerate((-2.75, -2.0, -1.25)):
        add_pot_and_plant(room, (x, 1.45, -2.16), .45, 300 + i, M["tile"], flowers=True)
    # Pendant with rose shade.
    pendant = asset_group("kitchen.pendant", room, (.42, 3.2, .85)); mark_asset("kitchen.pendant")
    cylinder("pendant-cord", pendant, (0, .6, 0), .018, 1.2, M["bronze"])
    cylinder("pendant-shade", pendant, (0, .06, 0), .34, .24, M["rose"], segments=32)
    sphere("pendant-diffuser", pendant, (0, -.1, 0), (.22, .1, .22), M["emitter"])
    add_fixture_anchor("kitchen", "KIT-L01", (.42, 2.55, .85), (1.0, .59, .28), 38, 3.4, parent=room)
    # Family table, chairs, dishes, cups and a striped runner.
    dining = interaction_group("kitchen", "two-plates")
    table = asset_group("kitchen.table", dining, (.0, 0, 1.3)); mark_asset("kitchen.table")
    box("dining-table-top", table, (0, 1.05, 0), (2.25, .16, 1.25), M["wood_light"], bevel=.14)
    for i, (x, z) in enumerate([(-.84, -.4), (.84, -.4), (-.84, .4), (.84, .4)]): box(f"dining-table-leg-{i}", table, (x, .52, z), (.12, 1.0, .14), M["wood"], bevel=.035)
    for i, (x, z, yaw) in enumerate([(-.82, -.9, 0), (.82, -.9, 0), (-.82, .9, math.pi), (.82, .9, math.pi)]):
        chair = asset_group(f"kitchen.chair-{i + 1:02d}", dining, (x, 0, z)); mark_asset(f"kitchen.chair-{i + 1:02d}")
        box("chair-seat", chair, (0, .55, 0), (.66, .13, .62), M["wood"], bevel=.06)
        box("chair-back", chair, (0, 1.0, -.24), (.64, .82, .1), M["wood"], yaw=yaw, bevel=.04)
        for slat in range(4): box(f"chair-back-slat-{slat}", chair, (-.23 + slat * .15, 1.03, -.29), (.045, .65, .04), M["wood_light"], bevel=.01)
        for leg in (-1, 1):
            box(f"chair-leg-{leg}-front", chair, (leg * .23, .28, .22), (.08, .52, .08), M["wood_dark"])
            box(f"chair-leg-{leg}-back", chair, (leg * .23, .28, -.24), (.08, .52, .08), M["wood_dark"])
    for i, x in enumerate((-.52, .52)):
        cylinder(f"dinner-plate-{i}", table, (x, 1.16, 0), .25, .035, M["white"], segments=32)
        torus(f"dinner-plate-rim-{i}", table, (x, 1.18, 0), .2, .018, M["brass"])
        cylinder(f"tea-cup-{i}", table, (x, 1.27, .3), .09, .16, M["rose_light"])
    rug = asset_group("kitchen.striped-rug", room, (0, .13, -.38)); mark_asset("kitchen.striped-rug")
    box("kitchen-runner", rug, (0, 0, 0), (2.0, .035, .9), M["rose"], bevel=.01)
    for i in range(7): box(f"kitchen-runner-stripe-{i}", rug, (-.9 + i * .3, .025, 0), (.05, .012, .82), M["cream"], bevel=0)
    # Small pottery, plants, cutting boards, hanging pans and towels.
    for i, (x, z) in enumerate([(-2.5, -1.0), (-1.3, -1.75), (.0, -1.65), (1.6, -1.78)]):
        add_pot_and_plant(room, (x, 1.1, z), .42, 320 + i, M["tile"], flowers=(i % 2 == 0))
    for i in range(2):
        torus(f"hanging-copper-pan-handle-{i}", room, (1.25 + i * .4, 2.35, -2.2), .16, .028, M["brass"])
        sphere(f"hanging-pan-body-{i}", room, (1.25 + i * .4, 2.12, -2.2), (.25, .22, .045), M["bronze"])


def build_study():
    room = ZONES["study"]
    # Window, curtains, moon and leaf silhouettes.
    add_window(room, (1.95, 2.35, -2.42), 1.85, 1.75, "study", dark=True, curtains=True)
    moon = asset_group("study.moon", room, (2.05, 3.0, -2.3)); mark_asset("study.moon")
    sphere("study-full-moon", moon, (0, 0, 0), (.36, .36, .08), M["cream"])
    for i in range(16): sphere(f"study-night-star-{i}", room, (1.35 + (i % 4) * .28, 2.75 + (i // 4) * .2, -2.25), (.025, .025, .02), M["emitter"])
    # Broad desk along the right hand wall; drawer stack has three visible fronts.
    desk = interaction_group("study", "notebook")
    dg = asset_group("study.desk", desk, (.55, 0, -.55)); mark_asset("study.desk")
    box("study-desk-top", dg, (0, 1.42, 0), (3.7, .16, 1.25), M["wood_light"], bevel=.08)
    box("study-desk-apron", dg, (0, 1.16, 0), (3.45, .34, 1.05), M["wood"], bevel=.035)
    for leg in (-1, 1): box(f"study-desk-leg-{leg}", dg, (leg * 1.62, .61, .47), (.1, 1.22, .1), M["wood_dark"], bevel=.025)
    drawers = asset_group("study.desk-drawers", desk, (1.5, 0, -.55)); mark_asset("study.desk-drawers")
    box("study-drawer-stack", drawers, (0, .75, 0), (.82, 1.2, .98), M["wood"])
    for i in range(3):
        box(f"study-drawer-front-{i}", drawers, (0, .35 + i * .36, .51), (.76, .31, .035), M["wood_light"], bevel=.025)
        sphere(f"study-drawer-knob-{i}", drawers, (.19, .5 + i * .36, .56), (.06, .06, .04), M["brass"])
    # Open notebook, pencil cup, papers and a brass lamp.
    notebook = asset_group("study.open-notebook", desk, (-.3, 1.53, -.55)); mark_asset("study.open-notebook")
    box("notebook-left-page", notebook, (-.27, 0, 0), (.51, .045, .63), M["cream"], yaw=-.04, bevel=.012)
    box("notebook-right-page", notebook, (.27, 0, 0), (.51, .045, .63), M["cream"], yaw=.04, bevel=.012)
    box("notebook-spine", notebook, (0, .025, 0), (.05, .03, .66), M["rose"], bevel=.01)
    for i in range(6): box(f"notebook-line-left-{i}", notebook, (-.27, .03, -.23 + i * .085), (.36, .008, .009), M["stone"], bevel=0)
    for i in range(6): box(f"notebook-line-right-{i}", notebook, (.27, .03, -.23 + i * .085), (.36, .008, .009), M["stone"], bevel=0)
    cup = asset_group("study.pencil-cup", desk, (.65, 1.52, -.75)); mark_asset("study.pencil-cup")
    cylinder("pencil-cup-body", cup, (0, .16, 0), .16, .32, M["tile"])
    for i in range(7): cylinder(f"pencil-{i}", cup, ((i - 3) * .035, .45 + (i % 3) * .04, (i % 2) * .035), .012, .5, M["wood_dark"] if i % 2 else M["brass"], segments=8)
    # Brass desk lamp: articulated arm, bell shade and a real runtime fixture anchor.
    lamp = interaction_group("study", "desk-lamp")
    lg = asset_group("study.desk-lamp", lamp, (1.45, 1.5, -.55)); mark_asset("study.desk-lamp")
    cylinder("brass-lamp-base", lg, (0, .06, 0), .24, .12, M["brass"])
    cylinder("lamp-upright", lg, (0, .45, 0), .045, .8, M["brass"])
    box("lamp-arm", lg, (-.18, .84, .02), (.5, .06, .07), M["brass"], yaw=.2, bevel=.02)
    cylinder("lamp-bell-shade", lg, (-.42, .96, .02), .22, .28, M["brass"])
    add_fixture_anchor("study", "STU-L01", (1.45, 2.43, -.55), (1.0, .58, .24), 34, 3.2, parent=room)
    # Corkboard with notes, a floating shelf and botanical art.
    cork = asset_group("study.corkboard", desk, (.4, 2.42, -.08)); mark_asset("study.corkboard")
    box("corkboard-frame", cork, (0, 0, 0), (2.15, 1.42, .13), M["wood_dark"], bevel=.045)
    box("corkboard-core", cork, (0, 0, .08), (1.98, 1.25, .035), M["wood"], bevel=.015)
    for i in range(5):
        note_id = f"study.corkboard-note-{i + 1:02d}"
        g = asset_group(note_id, cork, (-.78 + (i % 3) * .62, -.28 + (i // 3) * .56, .115)); mark_asset(note_id)
        box("pinned-note", g, (0, 0, 0), (.48, .48, .025), M["cream"], yaw=(i % 2 - .5) * .08, bevel=.008)
        sphere("brass-pushpin", g, (0, .17, .025), (.045, .045, .03), M["brass"])
    for i in range(8): box(f"floating-shelf-book-{i}", room, (-.65 + i * .18, 3.08, -.12), (.15, .33 + (i % 3) * .04, .21), M["rose"] if i % 3 == 0 else M["wood_dark"], bevel=.01)
    for i, x in enumerate((-2.3, 2.3)):
        g = asset_group(f"study.wall-art-{i + 1}", room, (x, 2.2, .1)); mark_asset(f"study.wall-art-{i + 1}")
        add_frame(g, (0, 0, 0), .7, .9, art_mat=M["green_light"], name="study-botanical-frame")
    # Reading chair, side table, pouf and plant clusters.
    chair = asset_group("study.reading-chair", room, (-1.75, 0, 1.3)); mark_asset("study.reading-chair")
    box("reading-chair-seat", chair, (0, .62, 0), (1.02, .28, .9), M["cream"], bevel=.17)
    box("reading-chair-back", chair, (0, 1.18, -.33), (1.0, .95, .24), M["cream"], bevel=.16)
    for side in (-1, 1): box(f"reading-chair-arm-{side}", chair, (side * .54, .9, 0), (.12, .42, .72), M["wood"])
    side_table = asset_group("study.side-table", room, (-2.4, 0, 2.15)); mark_asset("study.side-table")
    cylinder("reading-side-table-top", side_table, (0, .65, 0), .45, .12, M["wood_light"])
    for i in range(3):
        a = i * math.tau / 3
        box(f"side-table-leg-{i}", side_table, (math.cos(a) * .28, .34, math.sin(a) * .28), (.07, .62, .07), M["wood"])
    add_book_stack(side_table, (0, .77, 0), 2, .3, .055, .2, 4)
    pouf = asset_group("study.pouf", room, (.4, .22, 1.95)); mark_asset("study.pouf")
    sphere("study-knit-pouf", pouf, (0, .3, 0), (.62, .55, .58), M["knit"])
    add_rug(room, (-.4, .08, .65), (4.6, 3.0), "study.rug", M["rose"])
    for i, pos in enumerate([(-2.7, 0, .5), (-2.65, 0, -1.6), (2.65, 0, 1.3), (2.55, 0, -1.7)]):
        add_pot_and_plant(room, pos, .8 if i % 2 else .65, 400 + i, M["stone"], flowers=i == 1)


def build_bedroom():
    room = ZONES["bedroom"]
    add_window(room, (-2.0, 2.35, -2.42), 1.9, 1.78, "bedroom", dark=True, curtains=True)
    moon = asset_group("bedroom.moon", room, (-1.95, 2.82, -2.3)); mark_asset("bedroom.moon")
    sphere("bedroom-full-moon", moon, (0, 0, 0), (.33, .33, .065), M["cream"])
    # Double bed at the center, turned toward the camera, layered quilt and throw.
    bed = interaction_group("bedroom", "pillow")
    frame = asset_group("bedroom.bed-frame", bed, (-.25, 0, .58)); mark_asset("bedroom.bed-frame")
    box("bed-oak-frame", frame, (0, .47, 0), (3.15, .32, 3.3), M["wood"], bevel=.1)
    box("bed-headboard", frame, (0, 1.18, -1.52), (3.15, 1.45, .16), M["wood_light"], bevel=.075)
    box("bed-footboard", frame, (0, .78, 1.53), (3.15, .75, .14), M["wood"], bevel=.065)
    for side in (-1, 1):
        for end in (-1, 1): box(f"bed-leg-{side}-{end}", frame, (side * 1.42, .22, end * 1.42), (.14, .44, .14), M["wood_dark"])
    mattress = asset_group("bedroom.mattress", bed, (-.25, .76, .58)); mark_asset("bedroom.mattress")
    box("cream-mattress", mattress, (0, 0, 0), (2.92, .52, 3.04), M["cream"], bevel=.22)
    duvet = asset_group("bedroom.rose-duvet", bed, (-.25, 1.0, .98)); mark_asset("bedroom.rose-duvet")
    box("rose-quilted-duvet", duvet, (0, 0, 0), (2.9, .28, 2.2), M["rose_light"], bevel=.22)
    for row in range(6):
        for col in range(7):
            sphere(f"duvet-quilt-tuft-{row}-{col}", duvet, (-1.15 + col * .38, .15, -.83 + row * .34), (.025, .018, .025), M["rose"])
    throw = asset_group("bedroom.knit-throw", bed, (.0, 1.18, 1.13)); mark_asset("bedroom.knit-throw")
    box("rose-knit-bed-throw", throw, (0, 0, 0), (2.72, .16, .72), M["knit"], yaw=.1, bevel=.1)
    for i in range(17): box(f"bed-throw-fringe-{i}", throw, (-1.25 + i * .155, -.2, .05), (.025, .38, .03), M["cream"], bevel=.007)
    pillow_group = interaction_group("bedroom", "pillow")
    pillow_data = [
        ("bedroom.pillow-01", (-1.0, 1.58, -.62), M["cream"]),
        ("bedroom.pillow-02", (-.42, 1.58, -.67), M["rose"]),
        ("bedroom.pillow-03", (.35, 1.57, -.65), M["cream"]),
        ("bedroom.pillow-04", (1.0, 1.57, -.6), M["rose_light"]),
    ]
    for asset_id, pos, mat in pillow_data:
        g = asset_group(asset_id, pillow_group, pos); mark_asset(asset_id)
        sphere("bed-pillow", g, (0, 0, 0), (.5, .36, .22), mat)
    g = asset_group("bedroom.pillow-flower", pillow_group, (.05, 1.52, -.35)); mark_asset("bedroom.pillow-flower")
    sphere("flower-pillow-base", g, (0, 0, 0), (.34, .31, .14), M["rose"])
    for i in range(8):
        a = i * math.tau / 8
        sphere(f"flower-pillow-petal-{i}", g, (math.cos(a) * .16, math.sin(a) * .16, .1), (.15, .13, .06), M["rose_light"])
    sphere("flower-pillow-button", g, (0, 0, .16), (.07, .07, .04), M["brass"])
    add_rug(room, (-.2, .1, .82), (4.65, 3.3), "bedroom.rug", M["rose"])
    pouf = asset_group("bedroom.pouf", room, (1.5, .25, 2.18)); mark_asset("bedroom.pouf")
    sphere("bedroom-round-pouf", pouf, (0, .3, 0), (.55, .52, .55), M["knit"])
    # Dresser, memory box, bedside table and globe lamp.
    dresser = interaction_group("bedroom", "letter-box")
    dg = asset_group("bedroom.dresser", dresser, (1.85, 0, -.42)); mark_asset("bedroom.dresser")
    box("oak-dresser-body", dg, (0, 1.0, 0), (1.62, 1.5, .72), M["wood_light"], bevel=.06)
    for row in range(3):
        for col in range(2):
            x = -.39 + col * .78
            y = .54 + row * .42
            box(f"dresser-drawer-{row}-{col}", dg, (x, y, .38), (.7, .34, .05), M["wood"], bevel=.025)
            sphere(f"dresser-knob-{row}-{col}", dg, (x, y, .42), (.05, .05, .035), M["brass"])
    box("dresser-top", dg, (0, 1.82, 0), (1.78, .12, .84), M["wood"])
    memory_box = asset_group("bedroom.memory-box", dg, (-.28, 2.05, -.02))
    box("dresser-memory-box", memory_box, (0, 0, 0), (.76, .34, .55), M["rose"], bevel=.08)
    box("memory-box-lid", memory_box, (0, .2, 0), (.8, .1, .59), M["rose_light"], bevel=.055)
    sphere("memory-box-lock", memory_box, (0, .15, .31), (.06, .08, .035), M["brass"])
    mark_asset("bedroom.memory-box")
    nightstand = asset_group("bedroom.nightstand", room, (2.45, 0, .52)); mark_asset("bedroom.nightstand")
    box("nightstand-cabinet", nightstand, (0, .58, 0), (.78, 1.03, .66), M["wood_light"], bevel=.04)
    box("nightstand-top", nightstand, (0, 1.13, 0), (.88, .13, .75), M["wood"], bevel=.04)
    box("nightstand-drawer", nightstand, (0, .85, .35), (.66, .24, .035), M["wood"], bevel=.02)
    for i in range(3): box(f"nightstand-book-{i}", nightstand, (-.18 + i * .04, .32 + i * .08, .08), (.44, .07, .3), M["cream"] if i % 2 else M["rose"], yaw=.03 * i, bevel=.01)
    night_lamp = interaction_group("bedroom", "night-lamp")
    lg = asset_group("bedroom.night-lamp", night_lamp, (2.45, 1.24, .52)); mark_asset("bedroom.night-lamp")
    cylinder("globe-lamp-base", lg, (0, .08, 0), .21, .11, M["brass"])
    sphere("globe-lamp-shade", lg, (0, .42, 0), (.27, .3, .27), M["emitter"])
    add_fixture_anchor("bedroom", "BED-L01", (2.45, 1.66, .52), (1.0, .68, .39), 30, 3.3, parent=room)
    # Macrame hanging and plants.
    macrame = asset_group("bedroom.macrame", room); mark_asset("bedroom.macrame")
    for i in range(9):
        curve_pipe(f"bedroom-macrame-thread-{i}", macrame, [(2.85 + i * .055, 2.8, .05), (2.8 + i * .06, 2.0, .05), (2.78 + i * .06, 1.42, .05)], .012, M["cream"])
    for i, pos in enumerate([(-2.7, 0, .4), (2.65, 0, -1.6), (-1.8, 1.55, -2.18), (2.2, 1.5, -1.8)]):
        add_pot_and_plant(room, pos, .65 if i % 2 else .78, 500 + i, M["stone"], flowers=i == 2)
    for i, x in enumerate((-2.45, -.95, .72)):
        g = asset_group(f"bedroom.wall-art-{i + 1}", room, (x, 2.35, .1)); mark_asset(f"bedroom.wall-art-{i + 1}")
        add_frame(g, (0, 0, 0), .65 if i != 1 else .95, .8 if i != 1 else 1.1, art_mat=M["green_light"], name="bedroom-botanical-frame")


def build_balcony():
    room = ZONES["balcony"]
    # Balcony parapet, dark metal rails, evenly spaced balusters and corner posts.
    wall = asset_group("balcony.left-wall", room, (-2.85, 0, -.2)); mark_asset("balcony.left-wall")
    box("balcony-plastered-side-wall", wall, (0, 1.75, 0), (.38, 3.5, 4.5), M["plaster_rose"], bevel=.04)
    box("balcony-wall-cap", wall, (0, 3.55, 0), (.52, .15, 4.58), M["stone"], bevel=.035)
    for edge, coords in [("front", [(-2.65 + i * .38, -2.2) for i in range(15)]), ("right", [(2.65, -2.2 + i * .3) for i in range(15)])]:
        rail_id = "balcony.rail-front" if edge == "front" else "balcony.rail-right"
        g = asset_group(rail_id, room); mark_asset(rail_id)
        if edge == "front":
            box("balcony-front-rail-top", g, (0, 1.12, -2.2), (5.8, .13, .13), M["wood"], bevel=.035)
            box("balcony-front-rail-bottom", g, (0, .22, -2.2), (5.8, .09, .12), M["bronze"], bevel=.02)
            for i in range(16): cylinder(f"balcony-front-baluster-{i}", g, (-2.75 + i * .37, .66, -2.2), .035, .9, M["bronze"], segments=10)
        else:
            box("balcony-right-rail-top", g, (2.65, 1.12, 0), (.13, .13, 4.25), M["wood"], bevel=.035)
            box("balcony-right-rail-bottom", g, (2.65, .22, 0), (.12, .09, 4.25), M["bronze"], bevel=.02)
            for i in range(14): cylinder(f"balcony-right-baluster-{i}", g, (2.65, .66, -2.0 + i * .3), .035, .9, M["bronze"], segments=10)
    for x, z in [(-2.65, -2.2), (2.65, -2.2), (2.65, 2.05)]:
        g = asset_group("balcony.corner-posts", room, (x, 0, z)); mark_asset("balcony.corner-posts")
        box("balcony-oak-corner-post", g, (0, .75, 0), (.2, 1.55, .2), M["wood"], bevel=.035)
    add_rug(room, (.15, .08, .15), (3.45, 2.45), "balcony.rug", M["stone"])
    # Wicker chair with separate soft cushions and fringed throw.
    chair = interaction_group("balcony", "empty-chair")
    cg = asset_group("balcony.chair", chair, (-1.32, 0, .62)); mark_asset("balcony.chair")
    box("wicker-chair-seat-frame", cg, (0, .58, 0), (1.25, .2, 1.05), M["wood"], bevel=.1)
    box("wicker-chair-back-frame", cg, (0, 1.15, -.4), (1.22, 1.18, .15), M["wood"], bevel=.1)
    for row in range(8):
        y = .68 + row * .13
        box(f"wicker-back-weave-h-{row}", cg, (0, y, -.49), (1.08, .025, .025), M["wood_light"], bevel=.01)
    for side in (-1, 1):
        box(f"wicker-chair-arm-{side}", cg, (side * .68, .88, 0), (.1, .12, .82), M["wood_light"], bevel=.045)
        for i in range(5): box(f"wicker-arm-weave-{side}-{i}", cg, (side * .69, .91 + i * .04, -.3 + i * .14), (.035, .018, .26), M["wood"])
    cushions = asset_group("balcony.chair-cushion", chair, (-1.32, .78, .62)); mark_asset("balcony.chair-cushion")
    box("balcony-seat-cushion", cushions, (0, 0, 0), (1.08, .24, .84), M["cream"], bevel=.13)
    pillow = asset_group("balcony.chair-pillow", chair, (-1.32, 1.28, .24)); mark_asset("balcony.chair-pillow")
    sphere("balcony-rose-pillow", pillow, (0, 0, 0), (.38, .36, .16), M["rose"])
    throw = asset_group("balcony.chair-throw", chair, (-.82, .96, .6)); mark_asset("balcony.chair-throw")
    box("balcony-knit-chair-throw", throw, (0, -.25, 0), (.5, .85, .16), M["knit"], yaw=.08, bevel=.1)
    for i in range(10): box(f"balcony-throw-fringe-{i}", throw, (-.22 + i * .05, -.72, .02), (.02, .2, .02), M["cream"], bevel=.006)
    # Round bistro table, two VN/JP clocks with readable hands, and a tiny vase.
    table_group = interaction_group("balcony", "two-clocks")
    table = asset_group("balcony.table", table_group, (.82, 0, .3)); mark_asset("balcony.table")
    cylinder("balcony-round-table-top", table, (0, .94, 0), .82, .13, M["wood_light"], segments=40)
    for side in (-1, 1):
        box(f"balcony-x-table-leg-{side}", table, (side * .22, .47, 0), (.09, .88, .09), M["wood"], yaw=side * .55)
    for i, x in enumerate((-.28, .26)):
        aid = "balcony.clock-vietnam" if i == 0 else "balcony.clock-japan"
        g = asset_group(aid, table, (x, 1.12, -.04)); mark_asset(aid)
        cylinder("clock-rose-case", g, (0, 0, 0), .31, .12, M["rose"], segments=32)
        cylinder("clock-ivory-face", g, (0, .02, .065), .26, .025, M["cream"], segments=32)
        for tick in range(12):
            a = tick * math.tau / 12
            sphere(f"clock-hour-mark-{tick}", g, (math.sin(a) * .205, math.cos(a) * .205, .085), (.018, .018, .012), M["wood_dark"])
        box("clock-minute-hand", g, (0, .11, .095), (.018, .20, .012), M["wood_dark"], yaw=.15)
        box("clock-hour-hand", g, (.035, .02, .097), (.16, .018, .012), M["wood_dark"], yaw=-.2)
        sphere("clock-hub", g, (0, 0, .105), (.035, .035, .018), M["brass"])
    vase = asset_group("balcony.table-vase", table_group, (.58, 1.1, .32)); mark_asset("balcony.table-vase")
    cylinder("balcony-flower-vase", vase, (0, .16, 0), .1, .3, M["cream"])
    for i in range(7):
        sphere(f"balcony-vase-blossom-{i}", vase, (math.cos(i * .9) * .12, .48 + (i % 3) * .08, math.sin(i * .9) * .12), (.06, .07, .06), M["flower_cream"])
    # Shelf lantern and a clustered string of glowing fairy lights.
    lantern = interaction_group("balcony", "moon")
    lg = asset_group("balcony.lantern", lantern, (-2.18, 2.05, -1.6)); mark_asset("balcony.lantern")
    box("lantern-wood-frame", lg, (0, 0, 0), (.44, .62, .42), M["wood_dark"], bevel=.035)
    box("lantern-warm-glass", lg, (0, .02, .02), (.3, .42, .31), M["emitter"], bevel=.02)
    for i in range(5): sphere(f"fairy-bulb-{i}", room, (-.7 + i * .38, 2.62 + math.sin(i * .6) * .18, -.35 + math.cos(i * .8) * .23), (.07, .08, .07), M["emitter"])
    add_fixture_anchor("balcony", "BAL-L01", (-2.18, 2.05, -1.6), (1.0, .58, .27), 24, 2.7, parent=room)
    # Rail planter, hanging vines and a flowering potted tree.
    planter = asset_group("balcony.rail-planter", room, (1.95, .96, -1.98)); mark_asset("balcony.rail-planter")
    box("balcony-planter-box", planter, (0, 0, 0), (1.25, .42, .38), M["wood"])
    for i in range(20):
        x = -0.55 + (i % 10) * .12
        z = -.18 + (i // 10) * .3
        sphere(f"balcony-planter-leaf-{i}", planter, (x, .32 + (i % 4) * .12, z), (.15, .13, .3), M["green_light"] if i % 3 == 0 else M["green"])
    for strand in range(4):
        curve_pipe(f"balcony-trailing-vine-{strand}", room,
                   [(1.4 + strand * .3, 1.2, -1.95), (1.55 + strand * .28, .7, -2.0), (1.45 + strand * .35, .18, -2.02)], .025, M["green"])
    tree = asset_group("balcony.floor-tree", room, (1.55, 0, -1.2)); mark_asset("balcony.floor-tree")
    cylinder("balcony-tree-trunk", tree, (0, .9, 0), .1, 1.8, M["wood_dark"])
    add_leaf_cluster(tree, (0, .75, 0), count=42, radius=.85, height=1.45, seed=620, blossom=True)
    # Deep violet skyline with buildings and warm windows as actual geometry.
    skyline = asset_group("balcony.skyline", room, (0, 0, -5.2)); mark_asset("balcony.skyline")
    box("balcony-night-horizon", skyline, (0, 4.0, -1.7), (20, 8, .15), M["blue"], bevel=0)
    for i in range(13):
        x = -8.5 + i * 1.42
        h = 1.2 + (i * 7 % 9) * .28
        box(f"distant-building-{i}", skyline, (x, h / 2 + 1.2, -.2), (.78 + (i % 3) * .18, h, .36), M["plaster_blue"], bevel=.015)
        for row in range(4):
            for col in range(2):
                if (i + row + col) % 3 == 0: continue
                sphere(f"city-window-{i}-{row}-{col}", skyline, (x - .2 + col * .38, 1.55 + row * .38, .01), (.045, .07, .018), M["emitter"])
    moon = asset_group("balcony.crescent", room, (2.15, 3.55, -5.12)); mark_asset("balcony.crescent")
    sphere("balcony-crescent-moon", moon, (0, 0, 0), (.42, .42, .045), M["cream"])
    sphere("balcony-moon-cutout", moon, (.18, .08, .035), (.38, .4, .05), M["blue"])
    for i in range(18): sphere(f"balcony-star-{i}", room, (-3.2 + (i * 11 % 64) * .1, 2.9 + (i * 7 % 24) * .1, -5.0), (.022, .022, .018), M["cream"])


def build_entrance_lights():
    room = ZONES["entrance"]
    g = asset_group("entrance.porch-sconce", room, (.78, 2.12, -.98)); mark_asset("entrance.porch-sconce")
    box("porch-sconce-backplate", g, (0, 0, 0), (.18, .38, .1), M["bronze"], bevel=.025)
    sphere("porch-sconce-glass", g, (0, -.02, .09), (.18, .24, .14), M["emitter"])
    # Additional window lamps are warm emissive sources but stay separate from
    # the three surveyed entrance fixtures.
    for side in (-1, 1):
        add_fixture_anchor("entrance", "ENT-L02" if side < 0 else "ENT-L03",
                           (side * 2.05, 1.95, -.95), (1.0, .72, .42), 18, 1.6, parent=room)
    add_fixture_anchor("entrance", "ENT-L01", (.78, 2.12, -.98), (1.0, .62, .28), 45, 2.6, parent=room)


def infer_material(asset):
    text = (asset.get("baseColor", "") + " " + " ".join(asset.get("materialLayers", []))).lower()
    if "rose" in text or "pink" in text: return M["rose"]
    if "ivory" in text or "cream" in text or "white" in text: return M["cream"]
    if "green" in text or "leaf" in text: return M["green"]
    if "brass" in text or "copper" in text: return M["brass"]
    if "tile" in text or "terracotta" in text: return M["tile"]
    if "stone" in text or "natural" in text or "oak" in text or "wood" in text: return M["wood_light"]
    if "blue" in text or "violet" in text or "night" in text: return M["blue"]
    return M["cream"]


def projected_reference_position(room_id, bbox, target_y):
    pose = CALIBRATION["roomPoses"][room_id]
    camera = Vector(pose["camera"])
    target = Vector(pose["target"])
    forward = (target - camera).normalized()
    right = forward.cross(Vector((0, 1, 0))).normalized()
    up = right.cross(forward).normalized()
    u = (bbox[0] + bbox[2]) / 2
    # Anchor at the lower edge of the crop so the silhouette grows upward from
    # its support plane instead of floating around the crop center.
    v = bbox[3]
    point = target + right * ((u - 512) / 1024 * 9.3) + up * ((512 - v) / 1024 * 9.3)
    if abs(forward.y) > .001:
        point += forward * ((target_y - point.y) / forward.y)
    else:
        point.y = target_y
    center = ROOM_CENTERS[room_id]
    return (point.x - center[0], target_y, point.z - center[2])


def projected_reference_wall_position(room_id, bbox, axis, plane, inside_offset=.12):
    """Project a source-image point onto a real room wall plane."""
    pose = CALIBRATION["roomPoses"][room_id]
    camera = Vector(pose["camera"])
    target = Vector(pose["target"])
    forward = (target - camera).normalized()
    right = forward.cross(Vector((0, 1, 0))).normalized()
    up = right.cross(forward).normalized()
    u = (bbox[0] + bbox[2]) / 2
    v = (bbox[1] + bbox[3]) / 2
    ray_point = target + right * ((u - 512) / 1024 * 9.3) + up * ((512 - v) / 1024 * 9.3)
    component = 0 if axis == "x" else 2
    distance = (plane - ray_point[component]) / forward[component]
    point = ray_point + forward * distance
    center = ROOM_CENTERS[room_id]
    interior_sign = 1 if plane < center[component] else -1
    point[component] = plane + interior_sign * inside_offset
    return (point.x - center[0], point.y - center[1], point.z - center[2])


def asset_metrics(asset):
    bbox = asset.get("referenceBbox", [440, 440, 580, 580])
    width_px = max(12, bbox[2] - bbox[0])
    height_px = max(12, bbox[3] - bbox[1])
    asset_type = asset.get("assetType", "")
    width = max(.09, min(3.6, width_px / 1024 * 9.3))
    height = max(.09, min(3.2, height_px / 1024 * 9.3))
    depth = max(.08, min(1.5, min(width_px, height_px) / 1024 * 9.3 * .38))
    # Several manifest crops deliberately cover a group of small objects.
    # Their screen-space height is not the physical height of each book, pot,
    # or bowl. Give those groups a plausible real support-scale envelope.
    if asset_type in ("books", "book-stack"):
        height = min(height, .42 if asset_type == "books" else .34)
        depth = min(depth, .28)
    elif asset_type == "plant-cluster":
        height = min(height, .9)
        depth = min(depth, .48)
    elif asset_type == "pottery-cluster":
        height = min(height, .52)
        depth = min(depth, .42)
    elif asset_type in ("side-table", "table"):
        height = min(height, .82)
        depth = min(depth, .72)
    elif asset_type in ("flowerbed", "flower-cluster"):
        height = min(height, .85)
        depth = min(depth, .5)
    elif asset_type in ("environment-lights", "environment-light", "environment-skyline", "sky-detail"):
        depth = min(depth, .12)
    return width, height, depth


def add_sculpted_leaf(parent, name, position, scale, yaw, mat):
    leaf = sphere(name, parent, position, scale, mat)
    leaf.rotation_euler[1] = yaw
    leaf.rotation_euler[0] = .18 * math.sin(yaw * 2.3)
    return leaf


def add_detail_plant(parent, width, height, depth, seed, pot_mat, flower=False, hanging=False):
    rng = (seed * .61803398875) % 1.0
    pot_h = max(.025, min(height * .24, max(.04, width * .15)))
    pot_r = max(.025, min(width * .24, depth * .38, height * .18))
    cylinder(f"plant-pot-body-{seed}", parent, (0, pot_h / 2, 0), pot_r * .84, pot_h, pot_mat, segments=32)
    cylinder(f"plant-pot-foot-{seed}", parent, (0, .025, 0), pot_r * .73, .05, M["wood_dark"], segments=28)
    torus(f"plant-pot-rim-{seed}", parent, (0, pot_h * .91, 0), pot_r * .88, max(.018, pot_r * .09), M["wood_light"], segments=32)
    plant_y = pot_h * .88
    stem_count = max(5, min(13, int(width * 7)))
    for i in range(stem_count):
        angle = math.tau * ((i * .61803398875 + rng) % 1.0)
        reach = pot_r * (.45 + (i % 4) * .15)
        rise = min(height - pot_h, height * (.46 + (i % 5) * .09))
        tip = (math.cos(angle) * reach, plant_y + rise, math.sin(angle) * reach)
        mid = (tip[0] * .42, plant_y + rise * .48, tip[2] * .42)
        curve_pipe(f"plant-stem-{seed}-{i}", parent, [(0, plant_y, 0), mid, tip], max(.012, width * .012), M["green"], resolution=3)
        for j in range(2 + (i % 2)):
            t = .24 + j * .24
            side = -1 if (j + i) % 2 else 1
            pos = (tip[0] * t + side * math.cos(angle) * reach * .38,
                   plant_y + rise * t,
                   tip[2] * t + side * math.sin(angle) * reach * .38)
            length = min(.42, max(.12, width * (.22 + .025 * (i % 3))))
            leaf_yaw = angle + side * .72
            add_sculpted_leaf(parent, f"plant-leaf-{seed}-{i}-{j}", pos,
                              (length * .48, length * .16, length), leaf_yaw,
                              M["green_light"] if (i + j) % 4 == 0 else M["green"])
    if flower:
        blossoms = max(4, min(12, int(width * 8)))
        for i in range(blossoms):
            angle = math.tau * ((i * .754877 + rng) % 1.0)
            center = (math.cos(angle) * pot_r * .7, plant_y + height * (.48 + (i % 4) * .09), math.sin(angle) * pot_r * .7)
            for petal in range(5):
                a = petal * math.tau / 5
                sphere(f"plant-petal-{seed}-{i}-{petal}", parent,
                       (center[0] + math.cos(a) * .055, center[1] + math.sin(a) * .055, center[2]),
                       (.065, .055, .045), M["flower"] if i % 2 else M["flower_cream"])
            sphere(f"plant-heart-{seed}-{i}", parent, center, (.035, .035, .03), M["brass"])
    if hanging:
        for i in range(4):
            side = i - 1.5
            curve_pipe(f"hanging-vine-{seed}-{i}", parent,
                       [(side * pot_r * .32, plant_y, 0), (side * pot_r * .6, plant_y - height * .32, .03),
                        (side * pot_r * .48, plant_y - height * .7, .08)],
                       max(.012, width * .014), M["green"], resolution=3)
            for j in range(3):
                y = plant_y - height * (.25 + j * .17)
                x = side * pot_r * (.38 + j * .05)
                add_sculpted_leaf(parent, f"hanging-leaf-{seed}-{i}-{j}", (x, y, .08),
                                  (.11, .045, .2), side * .35, M["green_light"] if j == 1 else M["green"])


def add_detail_book_stack(parent, width, height, depth, seed, count=3):
    palette = [M["rose"], M["cream"], M["wood_dark"], M["green"], M["tile"], M["blue"]]
    count = max(1, min(7, count))
    step = max(.055, height / count)
    for i in range(count):
        h = step * (.72 + .08 * (i % 3))
        y = i * step + h / 2
        w = width * (.82 + .12 * ((i * 7 + seed) % 3) / 2)
        d = depth * (.78 + .1 * (i % 2))
        cover = palette[(seed + i) % len(palette)]
        box(f"book-pages-{seed}-{i}", parent, ((i % 2) * .025, y, 0), (w * .93, h * .72, d * .94), M["cream"], bevel=.012)
        box(f"book-cover-top-{seed}-{i}", parent, ((i % 2) * .025, y + h * .38, 0), (w, .035, d), cover, bevel=.015)
        box(f"book-cover-bottom-{seed}-{i}", parent, ((i % 2) * .025, y - h * .38, 0), (w, .035, d), cover, bevel=.012)
        box(f"book-spine-{seed}-{i}", parent, (-w * .48, y, 0), (.055, h * .72, d), cover, bevel=.01)
        for line in range(2):
            box(f"book-page-rule-{seed}-{i}-{line}", parent,
                (w * .47, y - h * .1 + line * h * .17, 0), (.012, .009, d * .78), M["stone"], bevel=0)


def add_detail_book_row(parent, width, height, depth, seed, count=5):
    """Model upright books sitting together on a shelf or table."""
    palette = [M["rose"], M["cream"], M["wood_dark"], M["green"], M["tile"], M["blue"]]
    count = max(2, min(9, count))
    book_w = min(.16, width / (count + .5))
    gap = max(.018, (width - count * book_w) / max(1, count - 1))
    x0 = -((count - 1) * (book_w + gap)) / 2
    for i in range(count):
        h = height * (.68 + .3 * ((i * 7 + seed) % 5) / 4)
        x = x0 + i * (book_w + gap)
        cover = palette[(seed + i) % len(palette)]
        box(f"upright-book-pages-{seed}-{i}", parent, (x, h / 2, 0), (book_w * .82, h * .94, depth * .76), M["cream"], bevel=.008)
        box(f"upright-book-cover-{seed}-{i}", parent, (x, h / 2, depth * .39), (book_w, h, depth * .12), cover, bevel=.012)
        box(f"upright-book-spine-{seed}-{i}", parent, (x - book_w * .46, h / 2, depth * .46), (book_w * .1, h * .82, .012), M["wood_light"], bevel=.004)
        for band in (.16, .22, .78, .84):
            box(f"upright-book-gilt-{seed}-{i}-{band}", parent,
                (x, h * band, depth * .47), (book_w * .76, .009, .008), M["brass"], bevel=.002)


def add_detail_plant_cluster(parent, width, height, depth, seed, flower=False, hanging=False):
    """Arrange separate small pots instead of scaling one plant to a whole crop."""
    count = 4 if width > 1.25 else 3
    pot_width = min(.34, width / (count + .7))
    spacing = width / max(1, count - 1)
    for index in range(count):
        x = (index - (count - 1) / 2) * min(spacing, width * .28)
        plant_height = height * (.62 + .28 * ((index * 5 + seed) % 4) / 3)
        plant = empty(f"plant-cluster-member-{seed}-{index}", parent, (x, 0, (index % 2 - .5) * depth * .32))
        add_detail_plant(plant, pot_width, plant_height, min(depth * .7, .3), seed + index * 31,
                         M["tile"] if index % 2 else M["stone"], flower=flower and index % 2 == 0,
                         hanging=hanging)


def add_detail_flowerbed(parent, width, height, depth, seed, mat):
    """Build a low planted bed with visible leaves and individual blossoms."""
    box(f"flowerbed-soil-{seed}", parent, (0, .06, 0), (width * .96, .12, max(.2, depth * .68)), M["wood_dark"], bevel=.06)
    count = max(7, min(20, int(width * 5)))
    for i in range(count):
        x = -width * .43 + (i / max(1, count - 1)) * width * .86
        z = math.sin(i * 2.17 + seed) * depth * .18
        stem_h = height * (.38 + ((i * 7 + seed) % 5) * .075)
        curve_pipe(f"flowerbed-stem-{seed}-{i}", parent,
                   [(x, .11, z), (x + .025 * math.sin(i), stem_h * .58, z), (x, stem_h, z)], .012, M["green"], resolution=3)
        for leaf in (-1, 1):
            sphere(f"flowerbed-leaf-{seed}-{i}-{leaf}", parent,
                   (x + leaf * .065, stem_h * .43, z), (.11, .045, .045), M["green_light"] if i % 3 == 0 else M["green"])
        if i % 2 == 0:
            petal_mat = M["flower"] if (i + seed) % 3 else M["flower_cream"]
            for petal in range(5):
                angle = petal * math.tau / 5
                sphere(f"flowerbed-petal-{seed}-{i}-{petal}", parent,
                       (x + math.cos(angle) * .055, stem_h + math.sin(angle) * .045, z),
                       (.065, .045, .04), petal_mat)
            sphere(f"flowerbed-heart-{seed}-{i}", parent, (x, stem_h, z), (.032, .032, .025), M["brass"])


def add_detail_rug(parent, width, depth, seed, mat):
    box(f"rug-underlay-{seed}", parent, (0, .018, 0), (width, .035, depth), M["wood_dark"], bevel=.012)
    box(f"rug-woven-field-{seed}", parent, (0, .045, 0), (width * .965, .028, depth * .94), mat, bevel=.014)
    for inset, color in ((.06, M["cream"]), (.11, M["rose_light"]), (.16, M["wood_dark"])):
        for edge in (-1, 1):
            box(f"rug-border-{seed}-{inset}-{edge}", parent,
                (0, .064, edge * (depth / 2 - inset)), (width * (.94 - inset), .012, .018), color, bevel=.004)
        for edge in (-1, 1):
            box(f"rug-side-stitch-{seed}-{inset}-{edge}", parent,
                (edge * (width / 2 - inset), .064, 0), (.018, .012, depth * .72), color, bevel=.004)
    motif_count = max(5, min(17, int(width * 3.8)))
    for i in range(motif_count):
        x = -width * .38 + i * (width * .76 / max(1, motif_count - 1))
        sphere(f"rug-medallion-{seed}-{i}", parent, (x, .07, 0), (.09, .012, min(.2, depth * .1)), M["rose_light"] if i % 2 else M["cream"])
    fringe_count = max(12, min(48, int(width * 15)))
    for edge in (-1, 1):
        for i in range(fringe_count):
            x = -width * .48 + i * (width * .96 / max(1, fringe_count - 1))
            box(f"rug-fringe-{seed}-{edge}-{i}", parent,
                (x, .025, edge * (depth / 2 + .045)), (max(.012, width / fringe_count * .42), .018, .09), M["cream"], bevel=.004)


def add_detail_vessel(parent, width, height, depth, mat, seed, handle=False):
    radius = min(width, depth) * .34
    cylinder(f"ceramic-foot-{seed}", parent, (0, .035, 0), radius * .66, .07, M["wood_dark"], segments=28)
    sphere(f"ceramic-body-{seed}", parent, (0, height * .42, 0), (radius, height * .39, radius), mat)
    cylinder(f"ceramic-neck-{seed}", parent, (0, height * .76, 0), radius * .54, height * .24, mat, segments=28)
    torus(f"ceramic-rim-{seed}", parent, (0, height * .89, 0), radius * .52, max(.012, radius * .09), M["cream"], segments=28)
    cylinder(f"ceramic-opening-{seed}", parent, (0, height * .88, 0), radius * .34, .012, M["wood_dark"], segments=24)
    if handle:
        torus(f"ceramic-handle-{seed}", parent, (radius * .88, height * .55, 0), radius * .34, max(.02, radius * .11), mat, segments=24)


def add_detail_framed_art(parent, width, height, depth, asset_id, mat):
    frame_depth = max(.045, depth * .2)
    box("frame-shadow-gap", parent, (0, 0, 0), (width, height, frame_depth), M["wood_dark"], bevel=min(.06, width * .045))
    box("frame-gilt-inner", parent, (0, 0, frame_depth * .52), (width * .91, height * .91, frame_depth * .23), M["wood_light"], bevel=min(.035, width * .025))
    box("art-paper-mat", parent, (0, 0, frame_depth * .68), (width * .84, height * .84, frame_depth * .16), M["cream"], bevel=.008)
    box("art-canvas", parent, (0, 0, frame_depth * .79), (width * .73, height * .73, frame_depth * .06), mat, bevel=.004)
    canvas_w, canvas_h = width * .68, height * .68
    if "moon" in asset_id or "sky" in asset_id:
        sphere("art-moon", parent, (-canvas_w * .19, canvas_h * .17, frame_depth), (canvas_w * .18, canvas_h * .18, .018), M["flower_cream"])
        for i in range(3):
            box(f"art-horizon-{i}", parent, (0, -canvas_h * .2 + i * canvas_h * .11, frame_depth),
                (canvas_w * (.9 - i * .1), .025, .014), M["blue"] if i % 2 else M["green_light"], bevel=.012)
    else:
        sphere("art-sun", parent, (canvas_w * .2, canvas_h * .2, frame_depth),
               (canvas_w * .14, canvas_h * .14, .018), M["flower_cream"])
        for i in range(3):
            x = -canvas_w * .22 + i * canvas_w * .2
            curve_pipe(f"art-painted-stem-{i}", parent,
                       [(x, -canvas_h * .28, frame_depth), (x * .6, 0, frame_depth), (x + canvas_w * .06, canvas_h * .26, frame_depth)],
                       max(.012, width * .009), M["green"], resolution=3)
            for j in range(2):
                sphere(f"art-painted-leaf-{i}-{j}", parent,
                       (x + (j - .5) * canvas_w * .13, canvas_h * (.04 + .11 * j), frame_depth),
                       (canvas_w * .095, canvas_h * .045, .016), M["green_light"] if j else M["green"])


def add_detail_chair(parent, width, height, depth, mat, seed, wicker=False):
    seat_h = height * .42
    seat_w, seat_d = width * .74, depth * .68
    box(f"chair-seat-base-{seed}", parent, (0, seat_h, depth * .04), (seat_w, .12, seat_d), M["wood"], bevel=.055)
    box(f"chair-seat-upholstery-{seed}", parent, (0, seat_h + .08, depth * .04), (seat_w * .94, .14, seat_d * .94), mat, bevel=.075)
    box(f"chair-back-frame-{seed}", parent, (0, height * .74, -depth * .29), (seat_w, height * .42, .11), M["wood"], bevel=.055)
    box(f"chair-back-cushion-{seed}", parent, (0, height * .74, -depth * .21), (seat_w * .88, height * .34, .09), mat, bevel=.08)
    for side in (-1, 1):
        x = side * seat_w * .53
        box(f"chair-arm-{seed}-{side}", parent, (x, height * .58, 0), (.1, .11, depth * .76), M["wood_light"], bevel=.035)
        for front in (-1, 1):
            cylinder(f"chair-leg-{seed}-{side}-{front}", parent,
                     (x * .82, seat_h * .48, front * seat_d * .39), .035, seat_h * .92, M["wood_dark"], segments=12)
    if wicker:
        for row in range(7):
            y = height * .58 + row * height * .042
            box(f"chair-wicker-h-{seed}-{row}", parent, (0, y, -depth * .29), (seat_w * .84, .016, .025), M["wood_light"], bevel=.008)
        for col in range(9):
            x = -seat_w * .39 + col * seat_w * .78 / 8
            box(f"chair-wicker-v-{seed}-{col}", parent, (x, height * .74, -depth * .29), (.016, height * .32, .025), M["wood"], bevel=.008)


def detail_mount(asset):
    """Classify visible support plane from the audited object identity."""
    name = asset["id"].split(".", 1)[-1].lower()
    if asset.get("assetType") in ("wall-shelf", "shelves", "environment-skyline", "environment-lights", "environment-light", "sky-detail") or any(token in name for token in ("wall", "art", "frame", "picture", "corkboard", "macrame", "curtain", "window-blind", "moon", "stars", "skyline", "sunlight", "hanging-rail", "wall-hanging")):
        return "wall", 0.0
    if any(token in name for token in ("shelf", "window-sill", "dresser", "nightstand", "desk", "counter", "place-setting", "cup", "mug", "vase", "kettle", "pottery", "candle", "fruit-bowl", "utensil", "soap", "clock", "record-player", "books", "notebook", "pencil", "lamp")):
        if "shelf" in name or "window-sill" in name: return "surface", 2.25
        if "desk" in name or "notebook" in name or "pencil" in name: return "surface", 1.42
        if "counter" in name or "kettle" in name or "utensil" in name or "soap" in name: return "surface", 1.05
        if "dresser" in name: return "surface", 1.78
        if "nightstand" in name or "lamp" in name: return "surface", 1.12
        return "surface", .95
    return "floor", .05


def generic_detail(asset):
    asset_id = asset["id"]
    room_id = asset["room"]
    name = asset_id.split(".", 1)[-1].lower()
    asset_type = asset.get("assetType", "")
    if asset_id in SHARED_STRUCTURE_ASSETS:
        # Only these audited rows may be represented by shared shell geometry.
        marker = asset_group(asset_id, ZONES[room_id])
        marker["representedByStructure"] = True
        marker["modelingTier"] = "shared-structure"
        mark_asset(asset_id)
        return
    bbox = asset.get("referenceBbox", [440, 440, 580, 580])
    category, support_y = detail_mount(asset)
    width, height, depth = asset_metrics(asset)
    if category == "wall":
        center = ROOM_CENTERS[room_id]
        axis = "x" if (bbox[0] + bbox[2]) / 2 < 512 else "z"
        plane = center[0] - 3.2 if axis == "x" else center[2] - 2.5
        local = projected_reference_wall_position(room_id, bbox, axis, plane, .12)
        room_width, room_depth = ROOM_SIZES[room_id]
        if axis == "x":
            local = (local[0], local[1], max(-room_depth / 2 + .12, min(room_depth / 2 - .12, local[2])))
        else:
            local = (max(-room_width / 2 + .12, min(room_width / 2 - .12, local[0])), local[1], local[2])
    else:
        local = projected_reference_position(room_id, bbox, support_y)
        room_width, room_depth = ROOM_SIZES[room_id]
        local = (max(-room_width / 2 + .18, min(room_width / 2 - .18, local[0])), local[1],
                 max(-room_depth / 2 + .18, min(room_depth / 2 - .18, local[2])))
    hotspot = next((entry for entry in MANIFEST["hotspotContract"] if entry["assetId"] == asset_id), None)
    parent = interaction_group(room_id, hotspot["hotspotId"]) if hotspot else ZONES[room_id]
    group = asset_group(asset_id, parent, local)
    if category == "wall" and (bbox[0] + bbox[2]) / 2 < 512:
        group.rotation_euler[1] = math.pi / 2
    group["modelingTier"] = "reference-shaped-detail"
    group["referenceBbox"] = bbox
    mark_asset(asset_id)
    mat = infer_material(asset)
    seed = sum((index + 1) * ord(char) for index, char in enumerate(asset_id)) % 997
    if asset_type in ("rug", "mat") or "rug" in name or "mat" == name or "runner" in name:
        add_detail_rug(group, width, depth, seed, mat)
    elif asset_type in ("flowerbed", "flower-cluster"):
        add_detail_flowerbed(group, width, height, depth, seed, mat)
    elif asset_type == "plant-cluster":
        add_detail_plant_cluster(group, width, height, depth, seed,
                                 flower="flower" in asset.get("detailRequirements", "").lower(),
                                 hanging="trailing" in asset.get("detailRequirements", "").lower())
    elif asset_type == "books":
        add_detail_book_row(group, width, height, depth, seed,
                            count=max(3, min(8, int(asset.get("visibleCount", 5)) + 2)))
    elif asset_type == "wall-shelf" or (asset_type == "shelves" and category == "wall"):
        shelf_count = 2 if asset.get("visibleCount", 1) > 1 or asset_type == "shelves" else 1
        for shelf_index in range(shelf_count):
            y = (shelf_index - (shelf_count - 1) / 2) * min(.42, height * .42)
            shelf_width = width * (1.0 if shelf_index == 0 else .84)
            box(f"floating-shelf-board-{seed}-{shelf_index}", group,
                (0, y, depth * .34), (shelf_width, .085, max(.22, depth * .75)), M["wood_light"], bevel=.035)
            for side in (-1, 1):
                box(f"floating-shelf-bracket-{seed}-{shelf_index}-{side}", group,
                    (side * shelf_width * .34, y - .1, depth * .08), (.065, .2, .06), M["wood_dark"], bevel=.018)
    elif asset_type == "side-table" or asset_type == "table":
        tabletop_y = min(.72, height * .78)
        radius = max(.22, min(width, depth * 1.45) * .43)
        cylinder(f"round-table-top-{seed}", group, (0, tabletop_y, 0), radius, .1, M["wood_light"], segments=40)
        cylinder(f"round-table-apron-{seed}", group, (0, tabletop_y - .11, 0), radius * .74, .13, M["wood"], segments=32)
        if asset_type == "side-table":
            cylinder(f"turned-table-pedestal-{seed}", group, (0, tabletop_y * .48, 0), radius * .17, tabletop_y * .84, M["wood"], segments=20)
            cylinder(f"table-foot-{seed}", group, (0, .07, 0), radius * .48, .12, M["wood_dark"], segments=28)
        else:
            for i in range(4):
                angle = math.tau * i / 4 + math.pi / 4
                x, z = math.cos(angle) * radius * .55, math.sin(angle) * radius * .55
                box(f"table-tapered-leg-{seed}-{i}", group, (x, tabletop_y * .43, z),
                    (.09, tabletop_y * .83, .09), M["wood"], yaw=-angle * .18, bevel=.025)
    elif asset_type in ("plant", "tree", "planter", "hanging-planter") or any(token in name for token in ("plant", "leaf", "flower", "vine", "blossom", "tree")):
        add_detail_plant(group, width, height, depth, seed, M["tile"] if "terracotta" in asset.get("baseColor", "").lower() else M["stone"],
                         flower=any(token in name for token in ("flower", "blossom", "herb")),
                         hanging=any(token in name for token in ("hanging", "trailing", "vine")))
    elif any(token in name for token in ("art", "picture", "frame")):
        add_detail_framed_art(group, width, height, depth, asset_id, mat)
    elif "corkboard" in name:
        box("corkboard-shadow-frame", group, (0, 0, 0), (width, height, depth * .22), M["wood_dark"], bevel=.04)
        box("corkboard-cork-core", group, (0, 0, depth * .14), (width * .9, height * .88, depth * .16), M["tile"], bevel=.025)
        for i in range(6):
            x = -width * .36 + (i % 3) * width * .35
            y = -height * .28 + (i // 3) * height * .42
            note = box(f"corkboard-pinned-paper-{i}", group, (x, y, depth * .24), (width * .22, height * .25, .014), M["cream" if i % 2 else "rose_light"], yaw=(i % 2 - .5) * .08, bevel=.006)
            sphere(f"corkboard-brass-pin-{i}", group, (x, y + height * .09, depth * .27), (.025, .025, .018), M["brass"])
    elif asset_type == "book-stack":
        add_detail_book_stack(group, width, height, depth, seed, count=max(2, min(5, int(asset.get("visibleCount", 3)))))
    elif any(token in name for token in ("book", "notebook", "paper", "note", "letter", "scroll")):
        if "notebook" in name:
            box("notebook-cover", group, (0, .025, 0), (width, .055, depth), mat, bevel=.035)
            for side in (-1, 1):
                box(f"notebook-page-{side}", group, (side * width * .24, .065, 0), (width * .46, .018, depth * .92), M["cream"], yaw=side * .025, bevel=.01)
                for line in range(5):
                    box(f"notebook-writing-{side}-{line}", group, (side * width * .24, .078, -depth * .31 + line * depth * .14), (width * .32, .005, .007), M["stone"], bevel=0)
            cylinder("notebook-spine-rings", group, (0, .069, -depth * .43), .018, depth * .88, M["brass"], segments=12)
        elif "note" in name or "letter" in name or "paper" in name:
            box("folded-paper", group, (0, height * .45, 0), (width, max(.025, height * .08), depth), M["cream"], bevel=.012)
            for line in range(4):
                box(f"paper-ink-line-{line}", group, (-width * .03, height * .5, -depth * .28 + line * depth * .17), (width * .7, .006, .008), M["blue"], bevel=0)
            sphere("paper-fastener", group, (width * .34, height * .52, depth * .31), (.04, .04, .03), M["rose"])
        elif "scroll" in name:
            count = max(2, min(6, int(width * 4)))
            for i in range(count):
                x = (i - (count - 1) / 2) * width * .12
                cylinder(f"rolled-parchment-{i}", group, (x, height * .48, 0), max(.035, depth * .09), max(.18, width * .72), M["cream"], segments=16, yaw=math.pi / 2)
                torus(f"scroll-tie-{i}", group, (x, height * .48, depth * .1), max(.035, depth * .09), .01, M["rose"], segments=16)
        else:
            add_detail_book_stack(group, width, height, depth, seed, count=max(2, min(7, int(height / .11))))
    elif any(token in name for token in ("light", "lamp", "candle", "bulb", "lantern")):
        if "bulb" in name:
            sphere("glass-globe", group, (0, height * .52, 0), (width * .28, height * .36, depth * .28), M["emitter"])
            cylinder("bulb-base", group, (0, height * .17, 0), max(.025, width * .09), height * .2, M["brass"], segments=20)
        elif "candle" in name:
            cylinder("candle-wax", group, (0, height * .39, 0), min(width, depth) * .3, height * .72, M["cream"], segments=24)
            sphere("candle-flame", group, (0, height * .83, 0), (width * .09, height * .15, depth * .09), M["emitter"])
            torus("candle-holder-rim", group, (0, height * .08, 0), min(width, depth) * .32, .018, M["brass"])
        else:
            cylinder("lamp-weighted-base", group, (0, height * .06, 0), min(width, depth) * .34, max(.06, height * .1), M["brass"], segments=28)
            curve_pipe("lamp-brass-arm", group, [(0, height * .1, 0), (0, height * .54, 0), (width * .22, height * .76, 0)], max(.022, width * .025), M["brass"], resolution=4)
            sphere("lamp-shade-body", group, (width * .22, height * .79, 0), (width * .36, height * .25, depth * .36), M["cream"])
            cylinder("lamp-shade-rim", group, (width * .22, height * .62, 0), min(width, depth) * .31, .035, M["wood_light"], segments=24)
            sphere("lamp-lit-diffuser", group, (width * .22, height * .58, 0), (width * .22, .06, depth * .22), M["emitter"])
    elif "clock" in name:
        cylinder("clock-case", group, (0, height * .5, 0), min(width, height) * .42, max(.06, depth * .18), M["rose"], segments=40)
        cylinder("clock-face", group, (0, height * .5, depth * .11), min(width, height) * .35, .018, M["cream"], segments=40)
        for i in range(12):
            a = i * math.tau / 12
            sphere(f"clock-index-{i}", group, (math.sin(a) * width * .28, height * .5 + math.cos(a) * height * .28, depth * .14), (.018, .018, .012), M["wood_dark"])
        box("clock-minute-hand", group, (0, height * .56, depth * .16), (.016, height * .23, .012), M["wood_dark"], yaw=.18, bevel=.005)
        box("clock-hour-hand", group, (width * .06, height * .49, depth * .17), (width * .19, .018, .012), M["wood_dark"], yaw=-.28, bevel=.005)
        sphere("clock-center-pin", group, (0, height * .5, depth * .19), (.035, .035, .02), M["brass"])
    elif any(token in name for token in ("chair", "stool", "seat")):
        add_detail_chair(group, width, height, depth, mat, seed, wicker="wicker" in asset.get("detailRequirements", "").lower())
    elif any(token in name for token in ("pillow", "cushion", "pouf")):
        sphere("soft-filled-core", group, (0, height * .46, 0), (width * .47, height * .43, depth * .46), mat)
        torus("pillow-piping-outline", group, (0, height * .47, depth * .35), width * .33, .018, M["cream"], segments=32)
        if "flower" in name:
            for i in range(8):
                a = math.tau * i / 8
                sphere(f"flower-cushion-petal-{i}", group, (math.cos(a) * width * .17, height * .48 + math.sin(a) * height * .17, depth * .42), (width * .12, height * .09, .045), M["rose_light"])
            sphere("flower-cushion-button", group, (0, height * .48, depth * .46), (.065, .065, .025), M["brass"])
    elif any(token in name for token in ("throw", "curtain", "towel")):
        box("folded-cloth-body", group, (0, height * .42, 0), (width * .88, height * .76, max(.035, depth * .32)), mat, yaw=-.04, bevel=.08)
        for fold in range(5):
            x = -width * .32 + fold * width * .16
            box(f"cloth-fold-{fold}", group, (x, height * .42, depth * .19), (width * .025, height * .68, .012), M["cream"] if fold % 2 else M["rose_light"], bevel=.008)
        for fringe in range(9):
            x = -width * .4 + fringe * width * .1
            curve_pipe(f"cloth-fringe-{fringe}", group, [(x, height * .08, depth * .12), (x + .015, -.03, depth * .16), (x, -.12, depth * .14)], .009, mat, resolution=2)
    elif asset_type == "pottery-cluster":
        count = max(3, min(7, int(asset.get("visibleCount", 4))))
        for i in range(count):
            x = (i - (count - 1) / 2) * width * .14
            vessel_h = height * (.58 + .38 * ((i * 7 + seed) % 5) / 4)
            vessel = empty(f"pottery-cluster-piece-{seed}-{i}", group, (x, 0, ((i % 2) - .5) * depth * .3))
            add_detail_vessel(vessel, width * .22, vessel_h, depth * .48, mat, seed + i * 17, handle=i % 3 == 0)
    elif asset_type in ("table", "side-table"):
        # These types are handled above; this branch is kept unreachable as a
        # manifest regression guard if the assetType list expands later.
        raise RuntimeError(f"Unreachable table modeling branch for {asset_id}")
    elif asset_type in ("wall-shelf", "shelves"):
        raise RuntimeError(f"Unreachable shelf modeling branch for {asset_id}")
    elif any(token in name for token in ("table", "shelf", "console", "cabinet", "dresser", "nightstand", "basket")):
        top_y = height * .72
        if "basket" in name:
            sphere("basket-woven-body", group, (0, height * .42, 0), (width * .43, height * .38, depth * .42), M["wood"])
            for row in range(5):
                torus(f"basket-weave-ring-{row}", group, (0, height * (.18 + row * .11), 0), width * (.36 + row * .012), .018, M["wood_light"], segments=28)
        else:
            box("furniture-top", group, (0, top_y, 0), (width, max(.07, height * .07), depth), M["wood_light"], bevel=.045)
            box("furniture-body", group, (0, top_y * .48, 0), (width * .86, top_y * .76, depth * .78), M["wood"], bevel=.035)
            for side in (-1, 1):
                for front in (-1, 1):
                    cylinder(f"furniture-leg-{side}-{front}", group, (side * width * .38, top_y * .25, front * depth * .34), .035, top_y * .5, M["wood_dark"], segments=12)
            for drawer in range(2):
                y = top_y * (.36 + drawer * .25)
                box(f"furniture-drawer-front-{drawer}", group, (0, y, depth * .405), (width * .72, height * .17, .025), mat, bevel=.018)
                sphere(f"furniture-drawer-pull-{drawer}", group, (0, y, depth * .43), (.035, .035, .025), M["brass"])
    elif any(token in name for token in ("cup", "mug", "pottery", "vase", "bowl", "plate", "kettle", "soap", "fruit-bowl")):
        if "plate" in name or "place-setting" in name:
            cylinder("woven-placemat", group, (0, .025, 0), min(width, depth) * .44, .035, M["rug"], segments=40)
            cylinder("ceramic-dinner-plate", group, (0, .052, 0), min(width, depth) * .36, .035, M["cream"], segments=40)
            torus("plate-gold-rim", group, (0, .073, 0), min(width, depth) * .32, .009, M["brass"], segments=40)
        else:
            add_detail_vessel(group, width, height, depth, mat, seed, handle="cup" in name or "mug" in name or "kettle" in name)
            if "kettle" in name:
                curve_pipe("kettle-spout", group, [(width * .3, height * .55, 0), (width * .55, height * .7, 0), (width * .68, height * .82, 0)], .035, M["brass"], resolution=4)
        if "fruit" in name:
            for i in range(7):
                a = i * math.tau / 7
                sphere(f"bowl-fruit-{i}", group, (math.cos(a) * width * .2, height * .78, math.sin(a) * depth * .18), (.075, .075, .07), M["flower"] if i % 2 else M["tile"])
    elif any(token in name for token in ("knob", "handle", "hardware", "faucet")):
        if "faucet" in name:
            curve_pipe("brass-faucet-gooseneck", group, [(0, 0, 0), (0, height * .6, 0), (width * .22, height * .85, 0), (width * .42, height * .82, 0)], .027, M["brass"], resolution=5)
            sphere("faucet-control", group, (-width * .18, height * .12, 0), (.07, .055, .06), M["brass"])
        else:
            sphere("polished-hardware-rosette", group, (0, height * .52, 0), (.09, .09, .06), M["brass"])
            cylinder("hardware-neck", group, (0, height * .72, 0), .025, height * .4, M["brass"], segments=16)
    elif "blind" in name:
        for slat in range(9):
            y = -height * .42 + slat * height * .105
            box(f"blind-wood-slat-{slat}", group, (0, y, 0), (width, height * .035, depth), M["cream"], bevel=.012)
        for x in (-width * .35, width * .35):
            curve_pipe("blind-pull-cord", group, [(x, height * .46, 0), (x, 0, 0), (x, -height * .46, 0)], .012, M["wood_dark"], resolution=3)
    elif "macrame" in name or "wall-hanging" in name:
        for i in range(7):
            x = -width * .36 + i * width * .12
            curve_pipe(f"macrame-knot-thread-{i}", group, [(x, height * .4, 0), (x * .45, 0, .015), (x * .7, -height * .35, .02)], max(.012, width * .012), M["cream"], resolution=3)
        for i in range(13):
            x = -width * .42 + i * width * .07
            curve_pipe(f"macrame-fringe-{i}", group, [(x, -height * .22, 0), (x + .025, -height * .45, .01), (x, -height * .5, .01)], .008, M["cream"], resolution=2)
    elif "city" in name or "skyline" in name:
        for i in range(11):
            x = -width * .48 + i * width * .096
            building_h = height * (.22 + ((i * 7 + seed) % 7) * .075)
            box(f"city-building-{i}", group, (x, building_h * .5, 0), (width * .075, building_h, depth * .3), M["blue" if i % 2 else "plaster_blue"], bevel=.008)
            for row in range(4):
                sphere(f"city-window-{i}-{row}", group, (x, building_h * .18 + row * building_h * .18, depth * .17), (.025, .035, .012), M["emitter"])
    elif "star" in name or "light" in name:
        for i in range(max(5, min(24, int(width * 8)))):
            x = -width * .45 + ((i * 11 + seed) % 23) * width / 25
            y = -height * .4 + ((i * 7 + seed) % 19) * height / 21
            sphere(f"sky-star-{i}", group, (x, y, 0), (.018, .018, .014), M["emitter"] if i % 3 else M["cream"])
    elif "door" in name or "mailbox" in name:
        box("painted-panel-core", group, (0, height * .48, 0), (width * .86, height * .88, depth * .18), mat, bevel=.055)
        for panel in range(3):
            box(f"raised-door-panel-{panel}", group, (0, height * (.25 + panel * .23), depth * .11), (width * .56, height * .16, depth * .07), M["wood_light"], bevel=.025)
        sphere("door-brass-knob", group, (width * .3, height * .46, depth * .17), (.045, .045, .04), M["brass"])
        if "mailbox" in name:
            cylinder("mailbox-post", group, (0, height * .14, 0), .045, height * .28, M["wood_dark"], segments=16)
    elif "rail" in name or "fence" in name:
        box("rail-top-cap", group, (0, height * .83, 0), (width, .09, depth), M["wood_light"], bevel=.03)
        box("rail-lower-stretcher", group, (0, height * .18, 0), (width, .055, depth * .7), M["wood_dark"], bevel=.015)
        count = max(4, min(18, int(width * 5)))
        for i in range(count):
            x = -width * .46 + i * width * .92 / (count - 1)
            box(f"rail-spindle-{i}", group, (x, height * .5, 0), (max(.025, width / count * .22), height * .62, depth * .34), M["wood"], bevel=.012)
    elif "sunlight" in name:
        for i in range(4):
            x = -width * .38 + i * width * .24
            box(f"sunbeam-strip-{i}", group, (x, height * .5, 0), (width * .13, height, depth * .04), M["flower_cream"], yaw=-.28, bevel=.015)
    elif "sun" in name or "moon" in name:
        sphere("celestial-disc", group, (0, height * .5, 0), (width * .42, height * .42, depth * .16), M["cream"])
        if "moon" in name or "crescent" in name:
            sphere("moon-cutout", group, (width * .18, height * .58, depth * .17), (width * .37, height * .39, depth * .16), M["blue"])
    else:
        # Last-resort handcrafted silhouette: layered rounded volumes, a metal
        # accent and a curved detail. There is deliberately no generic box
        # proxy; the audited crop still controls footprint, height and palette.
        sphere("sculpted-object-body", group, (0, height * .44, 0), (width * .38, height * .39, depth * .4), mat)
        torus("sculpted-object-trim", group, (0, height * .44, depth * .31), width * .22, max(.012, depth * .04), M["brass"], segments=24)
        sphere("sculpted-object-accent", group, (width * .2, height * .78, 0), (width * .12, height * .1, depth * .12), M["cream"])


def create_root_hierarchy():
    global MODEL_COLLECTION, CUBE, SPHERE, CYLINDER
    MODEL_COLLECTION = bpy.data.collections.new("Our Home · Unified House")
    bpy.context.scene.collection.children.link(MODEL_COLLECTION)
    CUBE, SPHERE, CYLINDER = make_cube_mesh(), make_uv_sphere_mesh(), make_cylinder_mesh()
    root = empty("HUNG_QUYNH_CONNECTED_HOUSE", None, collection=MODEL_COLLECTION)
    root["worldModel"] = "connected-house"
    root["modelVersion"] = 2
    structure = empty("house-structure", root)
    groups = {"house-structure": structure}
    for name in ("house-foundation", "house-floors", "house-walls", "house-portals", "house-roof"):
        groups[name] = empty(name, structure)
    for room_id in ROOM_IDS:
        center = ROOM_CENTERS[room_id]
        ZONES[room_id] = empty("zone-" + room_id, root, center)
        ZONES[room_id]["roomId"] = room_id
    return root, groups


def build_camera_and_lighting():
    scene = bpy.context.scene
    global RENDER_COLLECTION
    RENDER_COLLECTION = bpy.data.collections.new("Render Setup · excluded from GLB")
    scene.collection.children.link(RENDER_COLLECTION)
    world = bpy.data.worlds.new("Warm plum studio atmosphere") if not bpy.data.worlds else bpy.data.worlds[0]
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = color_hex("#2a1c2c")
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = .35
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1024
    scene.render.resolution_y = 1024
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.film_transparent = False
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    # Broad warm key, cool rim and soft fill for the editable Blender preview.
    def area(name, location, energy, size, color):
        data = bpy.data.lights.new(name, "AREA")
        data.energy, data.shape, data.size = energy, "DISK", size
        data.color = color[:3]
        obj = bpy.data.objects.new(name, data)
        RENDER_COLLECTION.objects.link(obj)
        obj.location = blender_xyz(location)
        obj.rotation_euler = (Vector((0, 0, 1)) - obj.location).to_track_quat("-Z", "Y").to_euler()
    area("Studio key · warm softbox", (12, 18, 17), 2200, 12, (1.0, .76, .58))
    area("Studio fill · cream", (-14, 8, 7), 1200, 11, (1.0, .9, .78))
    area("Studio rim · mauve", (1, -16, 12), 1500, 10, (.58, .64, 1.0))
    for room_id, pose in CALIBRATION["roomPoses"].items():
        data = bpy.data.cameras.new("Reference Camera · " + room_id)
        camera = bpy.data.objects.new("Reference Camera · " + room_id, data)
        RENDER_COLLECTION.objects.link(camera)
        camera.location = blender_xyz(pose["camera"])
        target = Vector(blender_xyz(pose["target"]))
        camera.rotation_euler = (target - camera.location).to_track_quat("-Z", "Y").to_euler()
        data.type = "ORTHO"
        data.ortho_scale = 9.3
        data.lens = 50
        camera["referenceRoomId"] = room_id
        if room_id == "living": scene.camera = camera


def optimize_mesh_groups(root):
    """Bake mesh modifiers and join by semantic parent to reduce draw calls."""
    semantic_prefixes = ("asset:", "interactive:", "portal:", "fixture-anchor:", "wall-", "roof-", "floor-zone-", "zone-")
    semantic_containers = {
        "house-structure", "house-foundation", "house-floors", "house-walls", "house-portals", "house-roof",
        "entry-gable", "front-wing-roof", "bedroom-wing-roof"
    }

    def owner_for(obj):
        cursor = obj.parent
        zone = None
        while cursor and cursor != root:
            if cursor.name.startswith(semantic_prefixes) or cursor.name in semantic_containers:
                return cursor
            if cursor.name.startswith("zone-"):
                zone = cursor
            cursor = cursor.parent
        return zone or root

    sources = [obj for obj in MODEL_COLLECTION.objects if obj.type in ("MESH", "CURVE")]
    if sources:
        bpy.ops.object.select_all(action="DESELECT")
        for obj in sources: obj.select_set(True)
        bpy.context.view_layer.objects.active = sources[0]
        bpy.ops.object.convert(target="MESH", keep_original=False)

    def make_planar_uvs(obj):
        mesh = obj.data
        if not mesh.uv_layers:
            mesh.uv_layers.new(name="HouseUV")
        uv_layer = mesh.uv_layers.active.data
        mins = [min(vertex.co[i] for vertex in mesh.vertices) for i in range(3)]
        maxs = [max(vertex.co[i] for vertex in mesh.vertices) for i in range(3)]
        spans = [max(1e-5, maxs[i] - mins[i]) for i in range(3)]
        for polygon in mesh.polygons:
            normal = polygon.normal
            dominant = max(range(3), key=lambda axis: abs(normal[axis]))
            axes = (1, 2) if dominant == 0 else (0, 2) if dominant == 1 else (0, 1)
            for loop_index in polygon.loop_indices:
                co = mesh.vertices[mesh.loops[loop_index].vertex_index].co
                uv_layer[loop_index].uv = ((co[axes[0]] - mins[axes[0]]) / spans[axes[0]],
                                           (co[axes[1]] - mins[axes[1]]) / spans[axes[1]])

    grouped = {}
    for obj in list(MODEL_COLLECTION.objects):
        if obj.type != "MESH":
            continue
        owner = owner_for(obj)
        grouped.setdefault(owner, []).append(obj)

    for owner, objects in grouped.items():
        if len(objects) == 1:
            active = objects[0]
        else:
            bpy.ops.object.select_all(action="DESELECT")
            for obj in objects: obj.select_set(True)
            active = objects[0]
            bpy.context.view_layer.objects.active = active
            active_world = active.matrix_world.copy()
            bpy.ops.object.join()
            active = bpy.context.view_layer.objects.active
            active.parent = owner
            active.matrix_world = active_world
        make_planar_uvs(active)
        if owner.name.startswith("fixture-anchor:"):
            fixture_id = owner.name.split(":", 1)[1]
            active.name = f"emitter:{fixture_id}"
            active["fixtureId"] = fixture_id
            active["lightEmitter"] = True
        else:
            active.name = f"batch:{owner.name}"
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.update()


def mark_all_manifest_assets():
    # Every audited ID must resolve to authored geometry or an explicit shared
    # structural component. Unexplained empty anchors are rejected.
    for asset in MANIFEST["assets"]:
        if asset["id"] not in MODELED_ASSETS:
            generic_detail(asset)
        asset_node_name = "asset:" + asset["id"]
        hotspot = next((entry for entry in MANIFEST["hotspotContract"] if entry["assetId"] == asset["id"]), None)
        asset_node = bpy.data.objects.get(asset_node_name)
        if asset_node is None:
            if asset["id"] not in SHARED_STRUCTURE_ASSETS:
                raise RuntimeError(f"Inventory item has no modeled asset node: {asset['id']}")
            parent = interaction_group(asset["room"], hotspot["hotspotId"]) if hotspot else ZONES[asset["room"]]
            asset_node = asset_group(asset["id"], parent)
            asset_node["representedByStructure"] = True
            asset_node["modelingTier"] = "shared-structure"
            mark_asset(asset["id"])
        asset_node["roomId"] = asset["room"]
        asset_node["assetId"] = asset["id"]
        asset_node["referenceBbox"] = asset.get("referenceBbox", [])
        if asset["id"] not in SHARED_STRUCTURE_ASSETS:
            asset_node["modelingTier"] = asset_node.get("modelingTier", "bespoke-authored")
            if not any(child.type in ("MESH", "CURVE") for child in asset_node.children_recursive):
                raise RuntimeError(f"Inventory item has no visible mesh geometry: {asset['id']}")
        else:
            asset_node["representedByStructure"] = True
            asset_node["modelingTier"] = "shared-structure"
        if hotspot:
            asset_node["hotspotId"] = hotspot["hotspotId"]
    missing = sorted(asset["id"] for asset in MANIFEST["assets"] if asset["id"] not in MODELED_ASSETS)
    if missing:
        raise RuntimeError("Model inventory missing: " + ", ".join(missing[:20]))


def fit_manifest_assets_to_reference():
    """Attach reference crop metadata without moving finished furniture.

    The bespoke builders and generic inventory modeler already anchor objects
    from the audited crop. A second screen-space translation can move floor
    objects off their support planes or detach nested decor from furniture.
    """
    for asset in MANIFEST["assets"]:
        node = bpy.data.objects.get("asset:" + asset["id"])
        if node:
            node["referenceBbox"] = asset.get("referenceBbox", [])

def build_interaction_anchors():
    anchors = {
        "entrance": {"door": (0, 1.55, -.9), "nameplate": (-.95, 2.12, -1.02), "mailbox": (2.45, 1.35, 1.3)},
        "living": {"photo-wall": (-.15, 2.4, -2.25), "sofa": (-1.28, 1.35, .82), "record-player": (.25, 1.13, 1.15)},
        "kitchen": {"tea": (-1.25, 1.3, -1.65), "fridge-note": (2.33, 1.95, -0.5), "two-plates": (0, 1.3, 1.3)},
        "study": {"desk-lamp": (1.45, 2.4, -.55), "notebook": (-.3, 1.6, -.55), "window": (1.95, 2.2, -2.35)},
        "bedroom": {"letter-box": (1.55, 2.1, -.4), "pillow": (-.2, 1.55, .35), "night-lamp": (2.45, 1.66, .52)},
        "balcony": {"moon": (2.15, 3.55, -2.65), "two-clocks": (.82, 1.32, .3), "empty-chair": (-1.32, 1.3, .6)},
    }
    for room_id, items in anchors.items():
        for hotspot_id, pos in items.items():
            anchor = empty(f"hotspot-anchor:{room_id}:{hotspot_id}", ZONES[room_id], pos)
            anchor["roomId"] = room_id
            anchor["hotspotId"] = hotspot_id


def validate_export_tree(root):
    names = {obj.name for obj in bpy.context.scene.objects}
    expected = {"house-structure", "house-roof", *("zone-" + r for r in ROOM_IDS)}
    expected.update("hotspot-anchor:" + room + ":" + hotspot for room, hotspots in {
        "entrance": ["door", "nameplate", "mailbox"], "living": ["photo-wall", "sofa", "record-player"],
        "kitchen": ["tea", "fridge-note", "two-plates"], "study": ["desk-lamp", "notebook", "window"],
        "bedroom": ["letter-box", "pillow", "night-lamp"], "balcony": ["moon", "two-clocks", "empty-chair"]
    }.items() for hotspot in hotspots)
    missing = expected - names
    if missing: raise RuntimeError("GLB node contract missing: " + ", ".join(sorted(missing)))


def configure_scene():
    # This script is run with --factory-startup in a separate Blender process;
    # removing those factory objects cannot affect the user's open project.
    for obj in list(bpy.data.objects): bpy.data.objects.remove(obj, do_unlink=True)
    for collection in list(bpy.data.collections):
        if collection.name != "Collection": bpy.data.collections.remove(collection)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.render.resolution_x = 1024
    scene.render.resolution_y = 1024
    scene.render.resolution_percentage = 100
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    scene.render.image_settings.file_format = "PNG"
    scene.world.color = (.035, .02, .045)
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.render.film_transparent = False
    scene.render.image_settings.color_mode = "RGBA"


def build():
    global ZONES, GROUPS, INTERACTIONS, MODELED_ASSETS
    ZONES, GROUPS, INTERACTIONS, MODELED_ASSETS = {}, {}, {}, set()
    configure_scene()
    root, groups = create_root_hierarchy()
    GROUPS.update(groups)
    build_foundation_and_floors()
    build_walls_and_openings()
    build_roof_and_exterior()
    build_entrance_lights()
    build_living()
    build_kitchen()
    build_study()
    build_bedroom()
    build_balcony()
    build_interaction_anchors()
    mark_all_manifest_assets()
    fit_manifest_assets_to_reference()
    optimize_mesh_groups(root)
    build_camera_and_lighting()
    validate_export_tree(root)
    # World-space hierarchy stays editable in Blender. Export only the model
    # collection; render cameras and studio lights are excluded from the GLB.
    bpy.ops.object.select_all(action="DESELECT")
    for obj in list(MODEL_COLLECTION.objects): obj.select_set(True)
    bpy.context.view_layer.objects.active = root
    blend_path = REPO / "assets/our-home/connected-house.blend"
    glb_path = REPO / "public/our-home/models/connected-house.glb"
    blend_path.parent.mkdir(parents=True, exist_ok=True)
    glb_path.parent.mkdir(parents=True, exist_ok=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path), check_existing=False)
    bpy.ops.export_scene.gltf(filepath=str(glb_path), export_format="GLB", use_selection=True,
                              export_apply=True, export_yup=True, export_lights=True,
                              export_cameras=False, export_extras=True, export_animations=False,
                              export_materials="EXPORT", export_image_format="AUTO",
                              export_draco_mesh_compression_enable=True,
                              export_draco_mesh_compression_level=6,
                              export_draco_position_quantization=14,
                              export_draco_normal_quantization=10,
                              export_draco_texcoord_quantization=12,
                              export_draco_color_quantization=10,
                              export_draco_generic_quantization=12)
    print(f"Our Home Blender model built: {len(MANIFEST['assets'])} manifest IDs, {len(bpy.context.scene.objects)} Blender objects")
    print(f"Editable source: {blend_path} ({blend_path.stat().st_size:,} bytes)")
    print(f"Web GLB: {glb_path} ({glb_path.stat().st_size:,} bytes)")


if __name__ == "__main__":
    build()
