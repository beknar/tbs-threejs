"""Combine the local Unreal exports into one skinned GLB with three clips."""
import json
import struct
import subprocess
from pathlib import Path

root = Path(__file__).parent

def load(name):
    source = (root / ".export" / (name + ".glb")).read_bytes()
    size = struct.unpack_from("<I", source, 12)[0]
    return json.loads(source[20:20+size]), source[28+size:]

model, data = load("hands")
nodes = {node.get("name"): i for i, node in enumerate(model["nodes"])}
model["animations"] = []
for name in ("idle", "walk", "shot"):
    source, binary = load("hands-" + name)
    clip = source["animations"][0]
    clip["name"] = name
    for channel in clip["channels"]:
        target = channel["target"]
        target["node"] = nodes[source["nodes"][target["node"]]["name"]]
    remap = {}
    for sampler in clip["samplers"]:
        for key in ("input", "output"):
            index = sampler[key]
            if index not in remap:
                accessor = source["accessors"][index]
                view = source["bufferViews"][accessor["bufferView"]].copy()
                start = view.get("byteOffset", 0)
                data += bytes(-len(data) % 4)
                view["byteOffset"] = len(data)
                data += binary[start:start + view["byteLength"]]
                accessor["bufferView"] = len(model["bufferViews"])
                model["bufferViews"].append(view)
                remap[index] = len(model["accessors"])
                model["accessors"].append(accessor)
            sampler[key] = remap[index]
    model["animations"].append(clip)

model["buffers"][0]["byteLength"] = len(data)
text = json.dumps(model, separators=(",", ":")).encode()
text += b" " * (-len(text) % 4)
data += bytes(-len(data) % 4)
header = struct.pack("<4sIII4s", b"glTF", 2, 28+len(text)+len(data), len(text), b"JSON")
output = root / "public/local"
output.mkdir(exist_ok=True)
(output/"pistol-hands.glb").write_bytes(header + text + struct.pack("<I4s", len(data), b"BIN\0") + data)
subprocess.run([
    "ffmpeg", "-loglevel", "error", "-y", "-i", str(root/".export/hands2.tga"),
    "-vf", "scale=1024:-1", "-q:v", "2", str(output/"pistol-hands.jpg")
], check=True)

