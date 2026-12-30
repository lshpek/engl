import bpy, os, time
scene = bpy.context.scene
cam = bpy.data.objects.get('Camera') or scene.camera
print('CAM', cam.name, cam.data.type, cam.data.ortho_scale, tuple(round(v,3) for v in cam.location))
out = os.path.join(os.environ['TEMP'], 'kalos-chugger-v4')
prefs = bpy.context.preferences.addons['cycles'].preferences
try:
    prefs.compute_device_type = 'OPTIX'
    prefs.get_devices()
    for d in prefs.devices: d.use = d.type in ('OPTIX', 'CUDA')
    scene.cycles.device = 'GPU'
except Exception as e:
    print('GPUFF', e)
# close-up of head
cam.data.ortho_scale = 0.95
cam.location.z = 2.26
scene.render.resolution_x = 1024; scene.render.resolution_y = 1024
scene.cycles.samples = 160
scene.render.filepath = os.path.join(out, 'chugger_face.png')
t = time.time(); bpy.ops.render.render(write_still=True); print('FACE sec', round(time.time()-t,1))
# high-res hero
cam.data.ortho_scale = 3.02
cam.location.z = 1.20
scene.render.resolution_x = 1536; scene.render.resolution_y = 1536
scene.cycles.samples = 256
scene.render.filepath = os.path.join(out, 'chiron_hero_1536.png')
t = time.time(); bpy.ops.render.render(write_still=True); print('HERO sec', round(time.time()-t,1))
