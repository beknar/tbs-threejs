"""Run with UnrealEditor-Cmd -run=pythonscript on the source project."""
from pathlib import Path
import unreal as u
base=Path(__file__).parent
out=base/'public'/'kit'
temp=base/'.export'
for folder in out,temp: folder.mkdir(exist_ok=True)
content=Path(u.Paths.convert_relative_path_to_full(u.Paths.project_content_dir()))
log=(temp/'assets.log').open('w',buffering=1)
def export(folder,pattern,name,fbx=False):
    try:
        path=next((content/folder).rglob(pattern+'.uasset'))
        obj=u.load_asset('/Game/'+path.relative_to(content).with_suffix('').as_posix())
        print(name,path,file=log)
        if fbx:
            task=u.AssetExportTask()
            task.object=obj
            task.filename=str(temp/(name+'.fbx'))
            task.automated=task.replace_identical=True
            task.prompt=False
            opts=u.FbxExportOption()
            opts.export_preview_mesh=opts.collision=opts.level_of_detail=False
            task.options=opts
            print(u.Exporter.run_asset_export_task(task),file=log)
        else:
            opts=u.GLTFExportOptions()
            opts.bake_material_inputs=u.GLTFMaterialBakeMode.DISABLED
            print(u.GLTFExporter.export_to_gltf(obj,str(out/(name+'.glb')),opts,set()),file=log)
    except Exception as exc: print('failed',name,repr(exc),file=log)
for action,clip in dict(idle='MF_Pistol_Idle_ADS',walk='MF_Pistol_Walk_Fwd',run='MF_Pistol_Jog_Fwd',fire='MM_Pistol_Fire',reload='MM_Pistol_Reload').items():
    export('Characters',clip,'pistol_'+action,True)
export('FPS_Pistol_Single','SK_Pistol','pistol',True)
export('Military_Drone','SK_Military_Drone_01_Full','drone')
export('Sci_Fi_Mercenary_Pack','SK_Robot_Full_01','construct')
export('Aliens_Warrior_Pack','SK_UE4_Alien_Warrior_01_Full_01','alien')
export('NPC_Characters_Pack','SK_NPC_Character_01_Full_01','thug')
for name,pattern in dict(chair='SM_MM00899*',desk='SM_MM00391*',sofa='SM_MM00337*big_fbx',coffee='SM_MM00338*',table='SM_MM00848*',reception='SM_MM00335*').items():
    export('Office_Asset_Kit',pattern,name)
for suffix in ['', '_Glass','_Wheel']+['_Door_0'+str(n)+g for n in range(1,5) for g in ['','_Glass']]:
    export('Vehicles_Vol1','SM_MM00588-Civilian_Car_01'+suffix,'car'+suffix)
