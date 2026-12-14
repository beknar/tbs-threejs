"""Run in Blender 5.1 with --background --factory-startup --disable-autoexec."""
import bpy, zipfile
from pathlib import Path
from mathutils import Vector

root = Path(__file__).resolve().parent
library = Path(r'I:\game assets\3d blender assets addons')
output = root / 'public/local'
output.mkdir(exist_ok=True, parents=True)
for sex in ['Male', 'Female']:
    path = root / '.export' / (sex+'.blend')
    path.parent.mkdir(exist_ok=True)
    if not path.exists():
        with zipfile.ZipFile(library / ('Customisable '+sex+' Basemesh v2.1.2.zip')) as pack:
            path.write_bytes(pack.read(next(n for n in pack.namelist() if n.endswith('.blend'))))
    bpy.ops.wm.open_mainfile(filepath=str(path), load_ui=False, use_scripts=False)
    source = bpy.data.objects['MESH - '+sex+' Basemesh']
    bones = source.find_armature().data.bones
    # Preserve the source joint centres, collapsing control and twist bones.
    joints = {'root':Vector((0,0,0)), 'head':bones['DEF-spine.006'].head_local.copy()}
    for side in ['L','R']:
        for name in ['thigh','shin','upper_arm','forearm']:
            key = name+'.'+side
            joints[key]=bones['DEF-'+key].head_local.copy()
    groups, weights = [], []
    for v in source.data.vertices:
        name=source.vertex_groups[max(v.groups,key=lambda g:g.weight).group].name if v.groups else ''
        side='.L' if v.co.x>0 else '.R'
        # Control and mask groups can outweigh deform bones on fingers and
        # shoes. Keep only the deform weights and merge all twist segments.
        influence={}
        for link in v.groups:
            name=source.vertex_groups[link.group].name
            if not name.startswith('DEF-') or not link.weight: continue
            if 'thigh' in name: part='thigh'+side
            elif any(k in name for k in ('shin','foot','toe','heel')): part='shin'+side
            elif 'upper_arm' in name: part='upper_arm'+side
            elif any(k in name for k in ('forearm','hand','finger','palm','thumb','f_')): part='forearm'+side
            elif v.co.z>=joints['head'].z: part='head'
            else: part='root'
            influence[part]=influence.get(part,0)+link.weight
        if abs(v.co.x)>.36: influence={'forearm'+side:1}
        elif v.co.z<.4: influence={'shin'+side:1}
        if not influence: influence={'root':1}
        groups.append(max(influence,key=influence.get))
        weights.append(influence)
    bpy.ops.object.select_all(action='DESELECT')
    arm = bpy.data.armatures.new('City')
    rig = bpy.data.objects.new('Walker',arm)
    bpy.context.collection.objects.link(rig)
    bpy.context.view_layer.objects.active=rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    for key,point in joints.items():
        bone=arm.edit_bones.new(key.replace('.','_'))
        bone.head=point
        bone.tail=point+Vector((0,0,0.1))
        if key!='root':
            parent=key.replace('shin','thigh').replace('forearm','upper_arm')
            bone.parent=arm.edit_bones[parent.replace('.','_') if parent!=key else 'root']
    bpy.ops.object.mode_set(mode='OBJECT')
    for variant in range(2):
        mesh=source.data.copy()
        obj=bpy.data.objects.new('Civilian',mesh)
        bpy.context.collection.objects.link(obj)
        keys=source.data.shape_keys.key_blocks
        obj.shape_key_clear()
        shape={'Large Torso':.42,'Large Jaw':.36,'Square Chin':.5,'Large Arms':.32} if variant else {'Skinny Face':.46,'Narrow Chin':.4,'Skinny Hips':.2}
        shape['Simplify Body']=1
        for k,weight in shape.items():
            if k in keys:
                for v,origin,delta in zip(mesh.vertices,keys[0].data,keys[k].data):
                    v.co += (delta.co-origin.co)*weight
        height=max(v.co.z for v in mesh.vertices)
        roles=['skin','shirt','pants','shoes','hair','eyes','belt']
        ids=[]
        for f in mesh.polygons:
            x,y,z=f.center/height
            armPart=any('arm' in groups[i] for i in f.vertices)
            if f.material_index in [2,3,4]: region='eyes'
            elif z>.96-max(-.02,y)*.9: region='hair'
            elif armPart: region='skin' if z<.605 or abs(x)>.213 else 'shirt'
            elif z>.85 and abs(x)<.071: region='skin'
            elif z>.57: region='shirt'
            elif z>.55: region='belt'
            elif z>.066: region='pants'
            else: region='shoes'
            ids.append(roles.index(region))
        mesh.materials.clear()
        for name in roles: mesh.materials.append(bpy.data.materials.new('city_'+name))
        offsets=[0.0]*len(mesh.vertices)
        for f,i in zip(mesh.polygons,ids):
            f.material_index=i
            f.use_smooth=True
            for j in f.vertices: offsets[j]=max(offsets[j],[0,.006,.012,.013,.017,0,.012][i])
        mesh.update()
        normals=[v.normal.copy() for v in mesh.vertices]
        for v,amount,n in zip(mesh.vertices,offsets,normals):
            v.co+=amount*n
            v.co.z=max(0,v.co.z)
        for key in joints:
            group=obj.vertex_groups.new(name=key.replace('.','_'))
            for i,parts in enumerate(weights):
                if key in parts: group.add([i],parts[key]/sum(parts.values()),'REPLACE')
        obj.parent=rig
        obj.modifiers.new('Skin','ARMATURE').object=rig
        obj.select_set(True)
        bpy.ops.export_scene.gltf(filepath=str(output/f'city-{sex}-{variant}.glb'),
            use_selection=True,export_animations=False,export_morph=False,export_cameras=False,
            export_lights=False,export_materials='EXPORT',export_extras=False)
        bpy.data.objects.remove(obj,do_unlink=True)
