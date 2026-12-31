import bpy, math, os, sys
from mathutils import Vector
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
folder=args[0] if args else os.path.join(os.path.dirname(__file__),'../../public/assets/models/props')
preview=args[1] if len(args)>1 else os.path.join(os.path.dirname(__file__),'../../docs/assets/props-preview.png')
names=['fence-rail','crate','barrel','bench','lantern','signpost','handcart','trophy','evidence-tag','apple','herring-tin','blue-bag']
for i,name in enumerate(names):
  bpy.ops.object.select_all(action='DESELECT')
  bpy.ops.import_scene.gltf(filepath=os.path.join(folder,name+'.high.glb'))
  meshes=[o for o in bpy.context.selected_objects if o.type=='MESH']
  pts=[o.matrix_world@Vector(p) for o in meshes for p in o.bound_box]
  mi=Vector(tuple(min(p[k] for p in pts) for k in range(3)));ma=Vector(tuple(max(p[k] for p in pts) for k in range(3)))
  ext=ma-mi
  factor=1.6/max(ext)
  origin=Vector(((mi.x+ma.x)*.5,(mi.y+ma.y)*.5,mi.z))
  x=(i%4-1.5)*2.65
  y=(1-i//4)*3.1
  root=bpy.data.objects.new('display-'+name,None);bpy.context.collection.objects.link(root)
  for o in meshes:
    mat=o.matrix_world.copy();o.parent=root;o.matrix_world=mat
  root.scale=(factor,)*3; root.location=Vector((x,y,0.12))-origin*factor
  # Each pad has same 2.2m footprint; models are individually normalized for display only.
  bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,.04))
  pad=bpy.context.object;pad.scale=(2.28,2.1,.08)
  mat=bpy.data.materials.new('pad-'+name);mat.diffuse_color=(.21,.23,.22,1);pad.data.materials.append(mat)
  # Text around front edge of platform, dark background readable.
  bpy.ops.object.text_add(location=(x,y-.89,.093))
  txt=bpy.context.object;txt.data.body=name.upper().replace('-',' ');txt.data.align_x='CENTER';txt.data.size=.145
  tm=bpy.data.materials.new('label-'+name);tm.diffuse_color=(.95,.96,.90,1);txt.data.materials.append(tm)
# Workbench vertex colors from GLB
scene=bpy.context.scene
scene.render.engine='BLENDER_WORKBENCH'
scene.display.shading.light='STUDIO'
scene.display.shading.studiolight_rotate_z=0.25
scene.display.shading.color_type='VERTEX'
scene.display.shading.show_shadows=True
scene.display.shading.show_cavity=True
scene.display.shading.cavity_type='BOTH'
scene.display.shading.curvature_ridge_factor=1.15
scene.display.shading.curvature_valley_factor=.85
scene.display.shading.background_type='WORLD'
scene.world.color=(.10,.115,.125)
bpy.ops.object.camera_add(location=(0,-12,16))
cam=bpy.context.object;cam.rotation_euler=(Vector((0,0,.4))-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.type='ORTHO';cam.data.ortho_scale=11.6;scene.camera=cam
scene.render.resolution_x=1800;scene.render.resolution_y=1420;scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG';scene.render.filepath=preview
bpy.ops.render.render(write_still=True)
