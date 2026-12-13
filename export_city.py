"""Run via UnrealEditor-Cmd -run=pythonscript -script=... -nullrhi"""
import unreal as u
from pathlib import Path
out=Path(__file__).parent/'public'/'city'
out.mkdir(exist_ok=True)
content=Path(u.Paths.convert_relative_path_to_full(u.Paths.project_content_dir()))
with (out.parent.parent/'export.log').open('w',buffering=1) as log:
    for key,pattern in dict(bench='SM_MM00015*',light='SM_MM00284*Streetlight*',signal='SM_MM00277_Traffic_Light_Over_Road_fbx',hydrant='SM_MM00281*',stop='SM_MM00274*',road='SM_MM00304*',tower='SM_building_01',office='SM_building_03',hotel='SM_building_07').items():
        folder='Mega_City' if key in ('tower','office','hotel') else 'City_Assets_Kit'
        path=next((content/folder).rglob(pattern+'.uasset'))
        ref='/Game/'+path.relative_to(content).with_suffix('').as_posix()
        print(ref,file=log)
        mesh=u.load_asset(ref)
        print(mesh.get_bounding_box(),file=log)
        try:
            opts=u.GLTFExportOptions()
            opts.bake_material_inputs=u.GLTFMaterialBakeMode.DISABLED
            print(u.GLTFExporter.export_to_gltf(mesh,str(out/(key+'.glb')),opts,set()),file=log)
        except Exception as e:
            print(str(e),file=log)
