"""Download and clip BBBike regional OSM PBFs. Requires osmium >= 4."""
from pathlib import Path
import math
import urllib.request
import osmium

# BBBike extract name, longitude, latitude. Allow a margin for complete features.
REGIONS = {
    "berlin": ("Berlin", 13.37955, 52.51632),
    "midtown": ("NewYork", -73.9836, 40.7536),
    "warsaw": ("Warsaw", 21.0126, 52.2415),
    "paris": ("Paris", 2.335, 48.8613),
}
CACHE = Path(__file__).resolve().parent / ".export"


def extract(city):
    name, lon, lat = REGIONS[city]
    CACHE.mkdir(exist_ok=True)
    source = CACHE / f"{name}.osm.pbf"
    dest = CACHE / f"{city}-{lon}-{lat}.osm.pbf"
    if dest.exists():
        return dest
    if not source.exists():
        partial = source.with_suffix(".part")
        urllib.request.urlretrieve(
            f"https://download.bbbike.org/osm/bbbike/{name}/{name}.osm.pbf", partial)
        partial.replace(source)
    ids = osmium.IdTracker()
    dy = 2250 / 110500
    dx = dy / math.cos(math.radians(lat))
    print(city, "clipping nodes", flush=True)
    for node in osmium.FileProcessor(str(source), osmium.osm.NODE):
        if abs(node.location.lat-lat) < dy and abs(node.location.lon-lon) < dx:
            ids.add_node(node.id)
    print(city, "resolving ways", flush=True)
    for way in osmium.FileProcessor(str(source), osmium.osm.WAY).with_filter(ids.contains_filter()):
        ids.add_way(way.id)
    for rel in osmium.FileProcessor(str(source), osmium.osm.RELATION).with_filter(
            osmium.filter.TagFilter(("type", "multipolygon"))).with_filter(ids.contains_filter()):
        ids.add_relation(rel.id)
    ids.complete_backward_references(str(source))
    temp = dest.with_suffix(".tmp.pbf")
    with osmium.SimpleWriter(str(temp), overwrite=True) as out:
        osmium.apply(str(source), ids.id_filter(), out)
    temp.replace(dest)
    print(city, dest.stat().st_size, flush=True)
    return dest


def load(city, nodes, ways, rels):
    for item in osmium.FileProcessor(str(extract(city))):
        tags = dict(item.tags)
        if item.is_node():
            nodes[item.id] = ((item.location.lon, item.location.lat), tags)
        elif item.is_way():
            ids = [n.ref for n in item.nodes]
            if all(i in nodes for i in ids):
                ways[item.id] = (ids, tags)
        else:
            rels[item.id] = ([(m.ref, m.role) for m in item.members if m.type == "w"], tags)


if __name__ == "__main__":
    import sys
    extract(sys.argv[1])
