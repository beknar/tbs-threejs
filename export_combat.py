"""Export local character clips with the Unreal Python commandlet."""
from pathlib import Path
import unreal as u

content = Path(u.Paths.convert_relative_path_to_full(u.Paths.project_content_dir()))
out = Path(__file__).parent / 'public/local'
out.mkdir(exist_ok=True)
options = u.GLTFExportOptions()
options.bake_material_inputs = u.GLTFMaterialBakeMode.DISABLED
for folder, name in [('Sci_Fi_Mercenary_Pack','ThirdPersonRun'),
                     ('Characters','MM_Death_Back_01'),('Characters','MM_Death_Front_01')]:
    path = next((content/folder).rglob(name+'.uasset'))
    clip = u.load_asset('/Game/'+path.relative_to(content).with_suffix('').as_posix())
    u.GLTFExporter.export_to_gltf(clip, str(out/(name+'.glb')), options, set())

