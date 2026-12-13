"""Blender 5.1 background export. Reuse the TBC rig's world-space animation transfer."""
from pathlib import Path
base=Path(__file__).parent
source=Path("E:/code/tbc-rust/tbc-rust/tools/retarget_rifle_anims.py")
# Adapt clip names, including the additive base used by the fire animation.
module={"__name__":"pistol_transfer"}
exec(source.read_text(encoding='utf-8').replace("rifle","pistol"),module)
module.update(EXPORT_DIR=str(base/".export"),
    WARRIOR_BACKUP=str(source.parent.parent/'assets/tbc/warrior3.glb'),
    WARRIOR_GLB=str(base/'.export/agent.glb'),
    RIFLE_GLB=str(base/'public/kit/pistol.glb'))
module['build_pistol_glb']()
module['retarget_all_pistol_anims']()
