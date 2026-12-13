import unreal as u
from pathlib import Path
base=Path(__file__).parent
content=Path(u.Paths.convert_relative_path_to_full(u.Paths.project_content_dir()))
def load(folder,pattern):
    path=next((content/folder).rglob(pattern+'.uasset'))
    return u.load_asset('/Game/'+path.relative_to(content).with_suffix('').as_posix())
opts=u.GLTFExportOptions()
opts.bake_material_inputs=u.GLTFMaterialBakeMode.DISABLED
for name,folder,pattern in [
('stairs','City_Assets_Kit','SM_MM00285*Large*'),
('lift','Office_Environment','SM_MM100_Elevator_Wall_Module_Closed'),
('monitor','Office_Environment','SM_MM142_PC_Monitor'),
('plant','Office_Asset_Kit','SM_MM00359_Interior_Planter_fbx')]:
    u.GLTFExporter.export_to_gltf(load(folder,pattern),str(base/'public/kit'/(name+'.glb')),opts,set())
for name,num in dict(plant='00359',chair='00899',reception='00335_Reception_Table_01',desk='00391',coffee='00338',sofa='00337_Reception_Sofa_Kit_a',table='00848',car='00588_Presentation_Open',stairs='00285').items():
    try:
        task=u.AssetExportTask()
        task.object=load({'car':'Vehicles_Vol1','stairs':'City_Assets_Kit'}.get(name,'Office_Asset_Kit'),'T_MM'+num+'*BaseColor')
        task.filename=str(base/'.export'/('room_'+name+'.tga'))
        task.automated=task.replace_identical=True
        task.prompt=False
        u.Exporter.run_asset_export_task(task)
    except StopIteration: pass
