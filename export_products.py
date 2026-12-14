"""Build the reusable retail packaging meshes with one cylindrical label UV per item."""
import bpy
from math import sin,cos,pi
from pathlib import Path

bpy.ops.wm.read_factory_settings(use_empty=True)

def package(name, profile, sides=16):
    verts,faces,uvs=[],[],[]
    for z,r in profile:
        for i in range(sides+1):
            a=2*pi*(i/sides-.5)
            x,y=sin(a),-cos(a)
            if sides==8:
                # Rectangular cartons with small corner bevels.
                x,y=[(0,1),(-1,1),(-1,0),(-1,-1),(0,-1),(1,-1),(1,0),(1,1),(0,1)][i]
            verts.append((x*r,y*r,z))
            uvs.append((i/sides,z))
    for j in range(len(profile)-1):
        for i in range(sides):
            k=j*(sides+1)+i
            faces.append((k,k+1,k+sides+2,k+sides+1))
    k=(len(profile)-1)*(sides+1)
    faces.extend([tuple(reversed(range(sides))),tuple(range(k,k+sides))])
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    layer=mesh.uv_layers.new(name="Label")
    for loop in mesh.loops:
        layer.data[loop.index].uv=uvs[loop.vertex_index]
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)

package('Carton',[(0,.94),(.016,1),(.98,1),(1,.94)],8)
package('Drink',[(0,.78),(.035,.97),(.1,1),(.62,1),(.7,.94),(.81,.43),(.89,.36),(.9,.44),(.99,.44),(1,.4)])
package('Tin',[(0,.89),(.03,1),(.06,.96),(.92,.96),(.96,1),(1,.98)])
package('Jar',[(0,.9),(.06,1),(.69,1),(.76,.91),(.81,.8),(.82,.97),(.98,.97),(1,.91)])
bpy.ops.export_scene.gltf(filepath=str(Path(__file__).resolve().parent/'public/products.glb'),
    export_format='GLB',export_animations=False,export_texcoords=True)
