import unreal as u
from pathlib import Path
base=Path(__file__).parent
content=Path(u.Paths.convert_relative_path_to_full(u.Paths.project_content_dir()))
log=(base/'.export/details.log').open('w',buffering=1)
for name,folder,texture in [
('drone','Military_Drone','Military_Drone_01_Albedo_01'),
('construct','Sci_Fi_Mercenary_Pack','Robot_Albedo_01'),
('alien','Aliens_Warrior_Pack','Alien_Warrior_01_Albedo_01'),
('thug','NPC_Characters_Pack','NPC_Character_01_Albedo'),
('head','NPC_Characters_Pack','NPC_Character_01_Heads_Albedo'),
('hair','NPC_Characters_Pack','NPC_Character_01_Hair_Albedo_01'),
('pistol','FPS_Pistol_Single','Pistol_Albedo_01')]:
    path=next((content/folder).rglob('T_'+texture+'.uasset'))
    task=u.AssetExportTask()
    task.object=u.load_asset('/Game/'+path.relative_to(content).with_suffix('').as_posix())
    task.filename=str(base/'.export'/(name+'.tga'))
    task.automated=task.replace_identical=True
    task.prompt=False
    print(name,u.Exporter.run_asset_export_task(task),file=log)
for clip in ['ThirdPersonWalk','ThirdPersonIdle']:
    path=next((content/'Sci_Fi_Mercenary_Pack').rglob(clip+'.uasset'),None)
    if path:
        obj=u.load_asset('/Game/'+path.relative_to(content).with_suffix('').as_posix())
        opts=u.GLTFExportOptions()
        opts.bake_material_inputs=u.GLTFMaterialBakeMode.DISABLED
        print(u.GLTFExporter.export_to_gltf(obj,str(base/'.export'/(clip+'.glb')),opts,set()),file=log)
