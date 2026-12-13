"""Extract the FPS Pistol Single first-person rig and sight animations with Unreal."""
from pathlib import Path
import unreal as u

base = Path(__file__).parent
out = base / '.export'
out.mkdir(exist_ok=True)
options = u.GLTFExportOptions()
options.bake_material_inputs = u.GLTFMaterialBakeMode.DISABLED
for name, path in {
    'hands': 'Mesh/Hands/SK_Hands_04',
    'hands-idle': 'Animations/Arms/Anim_Pistol_Single_Idle_Sight',
    'hands-shot': 'Animations/Arms/Anim_Pistol_Single_Shot_Sight',
    'hands-walk': 'Animations/Arms/Anim_Pistol_Single_Walk_Sight',
    'sidearm': 'Mesh/Pistol/SK_Pistol',
}.items():
    obj = u.load_asset('/Game/FPS_Pistol_Single/' + path)
    u.GLTFExporter.export_to_gltf(obj, str(out / (name + '.glb')), options, set())

for i in [1, 2, 3, 4, 5, 6]:
    task = u.AssetExportTask()
    task.object = u.load_asset('/Game/FPS_Pistol_Single/Textures/Hands_04/T_Hands_04_Albedo_0'+str(i))
    task.filename = str(out / f'hands{i}.tga')
    task.automated = task.replace_identical = True
    task.prompt = False
    u.Exporter.run_asset_export_task(task)

