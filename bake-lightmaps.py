"""Blender 5.1 --background --factory-startup --python bake-lightmaps.py
Run from repo root. Optional -- seattle ... limits the maps to regenerate.
"""
import bpy, json, subprocess, sys, shutil
from pathlib import Path

root = Path(__file__).resolve().parent
python = shutil.which('python')
out = root / 'public' / 'lightmaps'
out.mkdir(parents=True, exist_ok=True)
cities = ['classic'] + sorted(p.parent.name for p in (root/'cities').glob('*/map.json'))
if '--' in sys.argv:
    cities = [c for c in sys.argv[sys.argv.index('--')+1:] if c != '--walls-only']
    assert all(c.isalnum() for c in cities)

scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 16
scene.cycles.max_bounces = 3
scene.cycles.diffuse_bounces = 2
scene.render.bake.margin = 0
scene.render.bake.use_clear = True
prefs = bpy.context.preferences.addons['cycles'].preferences
try:
    prefs.compute_device_type = 'OPTIX'
    prefs.refresh_devices()
    for dev in prefs.devices:
        dev.use = dev.type == 'OPTIX'
    if any(dev.use for dev in prefs.devices):
        scene.cycles.device = 'GPU'
except (TypeError, RuntimeError):
    pass
scene.world.use_nodes = True
bg = scene.world.node_tree.nodes.get('Background')
bg.inputs['Color'].default_value = (0.72,0.84,1,1)
bg.inputs['Strength'].default_value = 0.85
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete()

def mesh(name, verts, faces, color):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value = (*color,1)
    data.materials.append(mat)
    return obj, mat

def bake(obj,name,width,height):
    mat=obj.data.materials[0]
    image=bpy.data.images.new(name,width,height,alpha=False,float_buffer=True)
    image.colorspace_settings.name='Non-Color'
    node=mat.node_tree.nodes.new('ShaderNodeTexImage')
    node.image=image
    mat.node_tree.nodes.active=node
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active=obj
    bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'})
    path=out/(name+'.png')
    image.filepath_raw=str(path)
    image.file_format='PNG'
    image.save()
    bpy.data.images.remove(image)
    subprocess.run([python,str(root/'pack-lightmaps.py'),str(path)],check=True)
    print('Saved',name,flush=True)

for city in cities:
    print('Baking', city, scene.cycles.device, flush=True)
    if city == 'classic':
        data = json.loads(subprocess.check_output(['node',str(root/'bake-classic.mjs')],cwd=root))
    else:
        data = json.loads((root/'cities'/city/'map.json').read_bytes())
    e = {'classic':500,'seattle':1000}.get(city,2000)
    size = 1024 if e<2000 else 2048
    verts,faces,reverse=[],[],[]
    def walls(shape,lo,hi):
        for k,ring in enumerate(shape['rings']):
            n=len(ring)
            area=sum(a[0]*b[1]-a[1]*b[0] for a,b in zip(ring,ring[1:]+ring[:1]))
            flip=(area>0) != (k>0)
            start=len(verts)
            for x,z in ring:
                verts.extend([(x,-z,lo),(x,-z,hi)])
            for i in range(n):
                a,b=start+2*i,start+2*((i+1)%n)
                face=(a,b,b+1,a+1)
                faces.append(face[::-1] if flip else face)
                reverse.append(flip)
    for s in data['sites']:
        h=s['height']
        if s.get('tower'):
            split=h*s['tower']['start']/s['floors']
            walls(s,0,split)
            walls(s['tower'],split,h)
        else:
            walls(s,0,h)
    shell,_=mesh('Building masses',verts,faces,(.52,.45,.37))
    ground,mat=mesh('Pavement',[(-e,-e,0),(e,-e,0),(e,e,0),(-e,e,0)],[(0,1,2,3)],(.31,.32,.33))
    uv=ground.data.uv_layers.new()
    for i,p in enumerate([(0,0),(1,0),(1,1),(0,1)]):
        uv.data[i].uv=p
    if not (out/(city+'.png')).exists() or '--walls-only' not in sys.argv:
        bake(ground,city,size,size)
    if city!='classic':
        # One 4x4 patch per edge in source order, including courtyard and tower rings.
        import numpy as np
        cols=512
        rows=(len(faces)+cols-1)//cols
        idx=np.arange(len(faces))
        coords=np.stack((idx%cols,idx//cols),axis=1)[:,None,:]+np.array([[0,0],[1,0],[1,1],[0,1]])
        coords[reverse]=coords[reverse,::-1,:]
        uv=shell.data.uv_layers.new()
        uv.data.foreach_set('uv',(coords/[cols,rows]).astype('float32').ravel())
        bake(shell,city+'-walls',cols*4,rows*4)
    for obj in [shell,ground]:
        geom=obj.data
        bpy.data.objects.remove(obj,do_unlink=True)
        bpy.data.meshes.remove(geom)
