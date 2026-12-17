"""Pack selected Unreal mesh buffers and shared PBR maps for local browser use."""
import io
import json
from pathlib import Path
import struct
from PIL import Image, ImageOps

root = Path(__file__).parent
src = root / ".export" / "retail-raw"
dest = root / "public" / "local" / "retail.glb"
doc = dict(asset={"version": "2.0"}, scene=0, scenes=[dict(nodes=[])], nodes=[],
           buffers=[], bufferViews=[], accessors=[], meshes=[], materials=[], images=[], textures=[])
blob = bytearray()

def append(data):
    doc["bufferViews"].append(dict(buffer=0, byteOffset=len(blob), byteLength=len(data)))
    blob.extend(data)
    blob.extend(bytes(-len(blob) % 4))
    return len(doc["bufferViews"]) - 1

def texture(name, kind):
    with Image.open(src / f"{name}-{kind}.tga") as image:
        image.thumbnail((512, 512), Image.Resampling.LANCZOS)
        image = image.convert("RGB")
    if kind == "Normal":
        # DirectX green channel to glTF tangent space.
        r, g, b = image.split()
        image = Image.merge("RGB", (r, ImageOps.invert(g), b))
    if name == "stone" and kind == "ORME":
        image = Image.merge("RGB", (Image.new("L", image.size, 255), image.getchannel(0), Image.new("L", image.size)))
    stream = io.BytesIO()
    image.save(stream, "JPEG", quality=90, subsampling=0, optimize=True)
    index = len(doc["images"])
    doc["images"].append(dict(mimeType="image/jpeg", bufferView=append(stream.getvalue())))
    doc["textures"].append(dict(source=index))
    return dict(index=index)

materials = {}
def material(name):
    if name not in materials:
        orm = texture(name, "ORME")
        pbr = dict(baseColorTexture=texture(name, "BaseColor"), metallicRoughnessTexture=orm)
        materials[name] = len(doc["materials"])
        doc["materials"].append(dict(name=name, pbrMetallicRoughness=pbr,
                                     normalTexture=texture(name, "Normal"), occlusionTexture=orm))
    return materials[name]

def add(name, skin):
    raw = (src / (name + ".glb")).read_bytes()
    size = struct.unpack_from("<I", raw, 12)[0]
    source = json.loads(raw[20:20+size])
    binary = memoryview(raw)[28+size:]
    views = {}
    def accessor(index):
        a = source["accessors"][index].copy()
        v = a["bufferView"]
        if v not in views:
            view = source["bufferViews"][v]
            offset = view.get("byteOffset", 0)
            views[v] = append(binary[offset:offset+view["byteLength"]])
            if "byteStride" in view:
                doc["bufferViews"][-1]["byteStride"] = view["byteStride"]
        a["bufferView"] = views[v]
        doc["accessors"].append(a)
        return len(doc["accessors"]) - 1
    node, = [n for n in source["nodes"] if "mesh" in n]
    primitives = []
    for p in source["meshes"][node["mesh"]]["primitives"]:
        attrs = {k: accessor(v) for k,v in p["attributes"].items()
                 if k in ("POSITION", "NORMAL", "TANGENT", "TEXCOORD_0")}
        assert "TEXCOORD_0" in attrs, name
        layer = {("sink", 1): "stone", ("perfume", 0): "glass"}.get((name, p.get("material")), skin)
        primitives.append(dict(attributes=attrs, indices=accessor(p["indices"]), material=material(layer)))
    doc["scenes"][0]["nodes"].append(len(doc["nodes"]))
    doc["nodes"].append(dict(name=name, mesh=len(doc["meshes"])))
    doc["meshes"].append(dict(primitives=primitives))

for name in ("cafeTable cafeChair diningTable diningChair coffeeMaker oven mug plate sink checkout "
             "register scanner screen folded denim perfume headphones vending").split():
    add(name, {"plate":"mug", "diningChair":"diningTable", "scanner":"register",
               "screen":"register"}.get(name, name))
doc["buffers"].append(dict(byteLength=len(blob)))
header = json.dumps(doc, separators=(",", ":")).encode()
header += b" " * (-len(header) % 4)
dest.parent.mkdir(exist_ok=True)
dest.write_bytes(struct.pack("<4sIII4s", b"glTF", 2, 28+len(header)+len(blob), len(header), b"JSON")
                 + header + struct.pack("<I4s", len(blob), b"BIN\0") + blob)
print(dest, len(doc["meshes"]), "models,", dest.stat().st_size, "bytes")
