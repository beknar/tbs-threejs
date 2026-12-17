"""Run in an Unreal Python commandlet with ShopsAndRestaurants under /Game."""
from pathlib import Path
import unreal as u

out = Path(__file__).parent / ".export" / "retail-raw"
out.mkdir(parents=True, exist_ok=True)
content = Path(u.Paths.convert_relative_path_to_full(u.Paths.project_content_dir()))
assets = {p.stem: p for p in (content / "ShopsAndRestaurants").rglob("*.uasset")}

def load(key):
    return u.load_asset("/Game/" + assets[key].relative_to(content).with_suffix("").as_posix())

models = {
    "cafeTable": ("00181_Round_Table", "00181_Round_Table_stand_001"),
    "cafeChair": ("00181_Round_Table_Chair", "00181_Chair"),
    "diningTable": ("00183_Restaurant_table_wide", "00183_Restaurant_table_wide"),
    "diningChair": ("00183_Restaurant_table_chair", "00183_Restaurant_table_wide"),
    "coffeeMaker": ("00106_Coffee_machine", "00106_Coffee-Machine"),
    "oven": ("00153_Small_Metal_Oven", "00153_Small_Metal_Oven"),
    "mug": ("00150_Mug", "00150_Mugs_plates_glasses"),
    "plate": ("00150_Plate_Large", "00150_Mugs_plates_glasses"),
    "sink": ("00146-Modular_Kitchen_2m_Sink", "00146-Modular_Kitchen_2m_Sink"),
    "checkout": ("98_Modular_Shop_Counters_Straight", "98_Modular_Shop_Counters_Straight"),
    "register": ("00099_Cash_Register", "00099_Cash_Register"),
    "scanner": ("00099_Cash_Register_Scaner", "00099_Cash_Register"),
    "screen": ("00099_Cash_Register_Screen", "00099_Cash_Register"),
    "folded": ("00169_Clothing_Stack_01", "00169-Tshirt_Stack"),
    "denim": ("00169-Pants_Pile_01", "00169-Pants_Pile_01"),
    "perfume": ("00178-Cluster_01", "00178_Parfume_Boxes"),
    "headphones": ("00177_Hanging_Electronic_Displey_Boxes_Headphones", "00177_Electronics_boxes"),
    "vending": ("00200_Drinks_Vending_Machine", "00200_Drinks_Vending_Machine"),
}
opts = u.GLTFExportOptions()
opts.bake_material_inputs = u.GLTFMaterialBakeMode.DISABLED
# Keep the original UVs. Material instances are rebuilt from their texture
# sources by pack_retail.py because the headless editor cannot bake shaders.
skins = {}
for name, (model, texture) in models.items():
    dest = out / (name + ".glb")
    if not dest.exists():
        mesh = load("SM_MM" + model)
        u.GLTFExporter.export_to_gltf(mesh, str(dest), opts, set())
        if not dest.exists():
            raise RuntimeError("Failed to export " + model)
    skins.setdefault(texture, name)

skins.update({"00178_Glass": "glass", "granite": "stone"})
for texture, name in skins.items():
    for suffix in ("BaseColor", "Normal", "ORME"):
        dest = out / f"{name}-{suffix}.tga"
        if dest.exists():
            continue
        key = "T_MM" + texture + "_" + suffix
        if name == "stone":
            key = "T_Granite_noisy_" + ("roughness" if suffix == "ORME" else suffix.lower())
        task = u.AssetExportTask()
        task.object = load(key)
        task.filename = str(dest)
        task.automated = task.replace_identical = True
        task.prompt = False
        if not u.Exporter.run_asset_export_task(task):
            raise RuntimeError("Failed to export " + key)
