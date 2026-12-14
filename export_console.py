"""Blender 5.1 background export for shop windows and lobbies."""
import bpy, math
from pathlib import Path
bpy.ops.wm.read_factory_settings(use_empty=True)
def finish(name,color,metal=0):
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*color,1)
    m.metallic=metal
    m.roughness=.36
    return m
oak=finish("Walnut",(.22,.082,.033))
brass=finish("Brushed brass",(.76,.42,.15),.76)
cream=finish("Linen",(.98,.77,.48))
ink=finish("Enamel",(.022,.052,.063))
def part(m):
    obj=bpy.context.object
    obj.data.materials.append(m)
    bevel=obj.modifiers.new("Rounded edge","BEVEL")
    bevel.width=.008
    bevel.segments=2
def block(x,y,z,w,d,h,m):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,z))
    bpy.context.object.dimensions=w,d,h
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    part(m)
def lathe(x,z,r,top,h,m):
    bpy.ops.mesh.primitive_cone_add(vertices=32,radius1=r,radius2=top,depth=h,location=(x,0,z))
    part(m)
for x in [-.76,.76]:
    for y in [-.18,.18]:
        block(x,y,.4,.045,.045,.8,brass)
for z in [.18,.79]:block(0,0,z,1.72,.49,.062,oak)
for i in range(11):
    h=.28+.075*math.sin(i*5)
    block(-.62+i*.076,0,.21+h/2,.071,.28,h,[ink,cream,oak][i%3])
    block(-.62+i*.076,-.141,.27,.067,.005,.014,brass)
lathe(-.49,.84,.13,.12,.04,brass)
lathe(-.49,1.08,.022,.016,.48,brass)
lathe(-.49,1.35,.215,.13,.27,cream)
lathe(.42,.98,.105,.17,.32,ink)
lathe(.42,1.20,.17,.072,.12,ink)
lathe(.42,1.28,.075,.075,.05,brass)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.convert(target="MESH")
bpy.ops.object.join()
bpy.ops.export_scene.gltf(filepath=str(Path(__file__).parent/"public/console.glb"),export_format="GLB")
