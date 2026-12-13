"""Run in the Unreal project to extract local office finishes for the game."""
from pathlib import Path
import unreal as u

base = Path(__file__).parent / ".export"
base.mkdir(exist_ok=True)
office = Path(u.Paths.convert_relative_path_to_full(u.Paths.project_content_dir())) / "Office_Environment"
for key, number in dict(granite="00022", plaster="00024", ceiling="00025", wood="00603", brick="00011", oak="00026").items():
    for path in office.rglob("T_MT" + number + "*.uasset"):
        kind = path.stem.split("_")[-1].lower()
        if kind not in ("basecolor", "normal", "roughness"):
            continue
        task = u.AssetExportTask()
        task.object = u.load_asset("/Game/Office_Environment/" + path.relative_to(office).with_suffix("").as_posix())
        extension = "png" if key == "wood" else "tga"
        task.filename = str(base / f"{key}-{kind}.{extension}")
        task.automated = task.replace_identical = True
        task.prompt = False
        u.Exporter.run_asset_export_task(task)
