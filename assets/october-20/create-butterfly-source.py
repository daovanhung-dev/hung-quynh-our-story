"""Create an editable Blender source file from the credited butterfly GLTF."""

from pathlib import Path
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "public/october-20/models/butterfly-rukh3d.gltf"
OUTPUT = ROOT / "assets/october-20/butterfly-rukh3d-source.blend"
PREVIEW = Path("/tmp/october-20-butterfly-preview.png")

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(SOURCE))
bpy.ops.file.pack_all()

model_objects = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
depsgraph = bpy.context.evaluated_depsgraph_get()
world_points = [obj.matrix_world @ Vector(corner) for obj in model_objects for corner in obj.bound_box]
minimum = Vector(tuple(min(point[i] for point in world_points) for i in range(3)))
maximum = Vector(tuple(max(point[i] for point in world_points) for i in range(3)))
center = (minimum + maximum) / 2
extent = max(maximum - minimum)
print("Butterfly model bounds:", tuple(minimum), tuple(maximum))
print("Butterfly actions:", [(action.name, action.frame_range[:]) for action in bpy.data.actions])

# Keep an editable original and add a simple studio setup for future visual QA.
scene = bpy.context.scene
scene.render.engine = "BLENDER_EEVEE_NEXT"
scene.render.resolution_x = 1000
scene.render.resolution_y = 800
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.film_transparent = True

camera_data = bpy.data.cameras.new("Butterfly preview camera")
camera = bpy.data.objects.new("Butterfly preview camera", camera_data)
scene.collection.objects.link(camera)
camera.location = center + Vector((extent * 2.3, 0, 0))
camera_data.type = "ORTHO"
camera_data.ortho_scale = extent * 1.55
camera.rotation_euler = (center - camera.location).to_track_quat("-Z", "Y").to_euler()
scene.camera = camera

light_data = bpy.data.lights.new("Butterfly preview key", type="AREA")
light = bpy.data.objects.new("Butterfly preview key", light_data)
scene.collection.objects.link(light)
light.location = center + Vector((extent * 1.1, extent * 1.3, extent * 0.9))
light_data.energy = 900
light_data.shape = "DISK"
light_data.size = 5
light.rotation_euler = (center - light.location).to_track_quat("-Z", "Y").to_euler()

scene.frame_set(18)
scene.render.filepath = str(PREVIEW)
bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=str(OUTPUT))
