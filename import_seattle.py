"""Build an offline game map. Requires shapely>=2.1, pyproj and osmium for PBF imports."""
import argparse, json, math, re, time, urllib.request
from collections import defaultdict, Counter
from pathlib import Path
from xml.etree import ElementTree as ET
from shapely import (Polygon, Point, LineString, box, STRtree, make_valid,
                     maximum_inscribed_circle, union_all, set_precision)
from shapely.ops import polygonize, linemerge
from shapely.affinity import rotate, translate
from pyproj import Transformer

ROOT = Path(__file__).resolve().parent
CACHE = ROOT / ".export"
parser = argparse.ArgumentParser()
choice = parser.add_mutually_exclusive_group()
choice.add_argument("--moscow", action="store_true", help="Alias for --city moscow")
choice.add_argument("--city", default="seattle",
                    choices=["seattle", "moscow", "berlin", "midtown", "warsaw", "paris"])
args = parser.parse_args()
city = "moscow" if args.moscow else args.city
extent = 1000 if city == "seattle" else 2000
OUT = ROOT / "cities" / city
OUT.mkdir(parents=True, exist_ok=True)
CACHE.mkdir(exist_ok=True)
nodes, ways, rels = {}, {}, {}
files=[]
if city == "moscow":
    lon,lat=37.62,55.757
    import download_moscow
    files=download_moscow.extracts()
elif city != "seattle":
    from city_extract import load, REGIONS
    _,lon,lat=REGIONS[city]
    load(city,nodes,ways,rels)
    print(city, "loaded",len(nodes),len(ways),len(rels),flush=True)
    assert nodes and ways, "Empty OSM extract"
for i in range(2 if city=="seattle" else 0):
    for j in range(2):
        x, y = -122.3511+i*.01415, 47.6016+j*.0095
        bbox = ",".join("%.6f"%k for k in (x,y,x+.01415,y+.0095))
        path = CACHE/f"seattle{i}{j}.osm"
        if not path.exists():
            req = urllib.request.Request("https://api.openstreetmap.org/api/0.6/map?bbox="+bbox,
                headers={"User-Agent":"BeautifulSyndicateGame/1.0 (https://github.com/beknar/tbs-threejs)"})
            with urllib.request.urlopen(req, timeout=120) as response:
                body = response.read()
                ET.fromstring(body)
                path.write_bytes(body)
            time.sleep(2)
        files.append(path)
for path in files:
        for el in ET.parse(path).getroot():
            if el.tag not in ("way","node","relation"): continue
            tags = {t.get("k"):t.get("v") for t in el.findall("tag")}
            key = int(el.get("id"))
            if el.tag=="node": nodes[key]=((float(el.get("lon")),float(el.get("lat"))),tags)
            if el.tag=="way": ways[key]=([int(p.get("ref")) for p in el.findall("nd")],tags)
            if el.tag=="relation":
                rels[key]=([(int(p.get("ref")),p.get("role")) for p in el.findall("member")
                            if p.get("type")=="way"],tags)

if city == "seattle":
    lon,lat = Polygon([nodes[k][0] for k in ways[8097291][0]]).centroid.coords[0]
proj = Transformer.from_crs("EPSG:4326",f"+proj=aeqd +lat_0={lat} +lon_0={lon} +datum=WGS84 +units=m",always_xy=True)
def project(p):
    x,y=proj.transform(*p)
    return round(x,2),round(-y,2)
xy = {i:project(p) for i,(p,_) in nodes.items()}
area = box(-extent,-extent,extent,extent)
def parts(g,kind=Polygon):
    if g.is_empty: return
    if isinstance(g,kind): yield g
    elif hasattr(g,"geoms"):
        for p in g.geoms: yield from parts(p,kind)
def points(line):
    return [[round(x,2),round(y,2)] for x,y in line.coords]
def rings(p):
    return [points(r)[:-1] for r in [p.exterior,*p.interiors]]
def number(v):
    match=re.match(r"\s*(\d+(?:\.\d+)?)",str(v))
    return float(match[1])*(.3048 if "ft" in str(v) or "'" in str(v) else 1) if match else 0
def use(t):
    a,b=t.get("amenity"),t.get("building")
    if a=="police": return 3
    if a=="bank": return 4
    if b=="hotel" or t.get("tourism")=="hotel": return 1
    if a in ("restaurant","bar","fast_food","cafe","pub"): return 2
    if t.get("shop")=="department_store": return 5
    if t.get("shop")=="mall": return 6
    if t.get("shop") or b in ("retail","kiosk"): return 7
    if b in ("residential","apartments","house","dormitory"): return 8
    if b in ("industrial","warehouse","storage_tank"): return 10
    return 0

buildings,volumes,parks,roads,coast,trees,signals,paths=[],[],[],[],[],[],[],[]
piers=[]
bay=[]
indoor=[]
pois,entrances=[],[]
widths={"motorway":12,"trunk":11,"primary":12,"secondary":11,"tertiary":10,
        "residential":7,"unclassified":7,"service":4,"living_street":5}
for i,(p,t) in nodes.items():
    if not t: continue
    q=Point(xy[i])
    if not area.covers(q): continue
    if t.get("natural")=="tree": trees.append(xy[i])
    if t.get("highway")=="traffic_signals": signals.append(xy[i])
    if t.get("entrance") in ("main","yes"): entrances.append(q)
    if t.get("name") and (use(t) or "office" in t): pois.append((q,t))

def polygon(key,p,t):
    if not p.intersects(area): return
    if not p.is_valid: p=make_valid(p)
    if city != "seattle" and (t.get("natural")=="water" or t.get("waterway")=="riverbank"):
        bay.append(p.intersection(area))
    if t.get("indoor") in ("room","corridor","area"):
        for r in parts(p.intersection(area)):
            indoor.append([t.get("indoor"),t.get("level","0"),rings(r)])
    if t.get("man_made")=="pier": piers.append(p)
    if t.get("leisure") in ("park","garden","playground") or t.get("landuse") in ("grass","recreation_ground"):
        for g in parts(p.intersection(area)):
            if g.area>10: parks.append([t.get("name",""),rings(g)])
    if not ("building" in t or "building:part" in t): return
    for g in parts(p):
        if g.area<1 or g.intersection(area).area<.2: continue
        if t.get("building") not in (None,"no","roof"):
            buildings.append((key,g,t))
        elif t.get("building:part") not in (None,"no","roof"):
            volumes.append((key,g,t))

members=set()
for i,(refs,t) in rels.items():
    if t.get("type")!="multipolygon" or not {"building","leisure","landuse","building:part","natural","water","indoor"}.intersection(t): continue
    def outlines(inner):
        lines=[LineString([xy[j] for j in ways[k][0]])
               for k,r in refs if k in ways and (r=="inner")==inner and len(ways[k][0])>1]
        # Rounding to centimetres can collapse small rings or introduce self-intersections.
        return union_all([part for ring in polygonize(lines)
                          for part in parts(ring if ring.is_valid else make_valid(ring))])
    g=outlines(False).difference(outlines(True))
    if g.is_empty: continue
    polygon("r"+str(i),g,t)
    if "building" in t: members.update(k for k,r in refs if r!="inner")
for i,(ids,t) in ways.items():
    if len(ids)<2: continue
    coords=[xy[j] for j in ids]
    if ids[0]==ids[-1] and len(ids)>3 and i not in members and t:
        polygon("w"+str(i),make_valid(Polygon(coords)),t)
    if t.get("natural")=="coastline": coast.append(LineString(coords))
    h=t.get("highway","")
    if not h or t.get("tunnel")=="yes" or t.get("layer","0").startswith("-") or t.get("area")=="yes": continue
    for line in parts(LineString(coords).intersection(area),LineString):
        if line.length<.2: continue
        pts=points(line.simplify(.18))
        if h in ("pedestrian","footway","path","steps"):
            paths.append([5 if h=="pedestrian" else 1.65,pts])
        elif h in widths or h.endswith("_link"):
            width=number(t.get("width")) or number(t.get("lanes"))*3.1 or widths.get(h,5)
            if t.get("oneway")=="-1": pts.reverse()
            roads.append([round(max(3,min(width,22)),1),pts,t.get("name",""),
                          t.get("oneway") in ("yes","1","-1"),h])

for region in polygonize(union_all([area.boundary,*coast])):
    if city=="seattle" and region.covers(Point(-999,999)) and region.area<area.area*.5:
        bay.append(region.intersection(area))
    elif city=="midtown" and region.area<area.area*.5:
        # A coastline encloses Manhattan between the Hudson and East River.
        if not region.covers(Point(0,0)):
            bay.append(region.intersection(area))
if city=="seattle": assert bay, "Missing water"
foot=STRtree([g for _,g,_ in buildings])
extra=defaultdict(list)
towers=defaultdict(list)
for key,g,t in volumes:
    matches=foot.query(g.representative_point(),predicate="within")
    if len(matches):
        index=int(matches[0])
        extra[index].append(t)
        towers[index].append((g,t))
    elif not len(foot.query(g,predicate="intersects")): buildings.append((key,g,t))

foot=STRtree([g for _,g,_ in buildings])
shops=STRtree([p for p,_ in pois])
doors=STRtree(entrances)
roadTree=STRtree([LineString(r[1]) for r in roads])
# piers, buildings on pilings and the quays around them are walkable
waterShape=union_all(bay)
wharves=piers+[g.buffer(3.1) for _,g,_ in buildings if g.distance(waterShape)<4]
sea=union_all(bay).difference(union_all(wharves))
water=[rings(p) for p in parts(set_precision(sea.simplify(.15),.01)) if p.area>15]
def clearance(i,shape):
    return area.covers(shape) and not any(j!=i for j in foot.query(shape,predicate="intersects"))

def entrance(i,p):
    choices=[]
    for edge,(a,b) in enumerate(zip(p.exterior.coords,list(p.exterior.coords)[1:])):
        line=LineString([a,b])
        if line.length<1.9: continue
        dx,dz=(b[0]-a[0])/line.length,(b[1]-a[1])/line.length
        for ratio in ([.5,.15,.85,.3,.7] if line.length>7 else [.5]):
            point=line.interpolate(ratio,normalized=True)
            x,z=point.coords[0]
            out=Point(x-dz*1.65,z+dx*1.65)
            if p.contains(out): out=Point(x+dz*1.65,z-dx*1.65)
            if not clearance(i,out.buffer(.55)): continue
            inner=Point(2*x-out.x,2*z-out.y)
            if not p.contains(inner.buffer(.52)): continue
            if not clearance(i,LineString([inner,out]).buffer(.68)): continue
            if not p.contains(LineString([inner,Point(x+.7*(x-out.x)/1.65,z+.7*(z-out.y)/1.65)]).buffer(.59)): continue
            distance=point.distance(roadTree.geometries[roadTree.nearest(point)])
            mapped=point.distance(entrances[doors.nearest(point)])
            choices.append((distance+min(mapped,15)*2,edge,ratio,out.x-x,out.y-z))
    if choices:
        _,edge,f,dx,dz=min(choices)
        return [edge,f,round(dx/1.65,5),round(dz/1.65,5)]

def layout(p,outline,cx,cz,angle,door,floors):
    # Fit full room envelopes inside the polygon. Reserve a walkable path
    # from the entrance to the elevator before accepting any partition.
    if not door: return {}
    edge,f,nx,nz=door
    a,b=list(outline.exterior.coords)[edge:edge+2]
    dx,dz=a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f
    def local(g):
        return rotate(translate(g,-cx,-cz),-angle,origin=(0,0),use_radians=True)
    poly=local(p)
    start=local(Point(dx-nx*1.5,dz-nz*1.5))
    free=poly.buffer(-.58)
    lobby=local(LineString([(dx,dz),(dx-3*nx,dz-3*nz)])).buffer(1.15)
    core=None
    if floors>1:
        for x,z in [(0,0),(0,3),(3,0),(-3,0),(0,-3)]:
            footprint=box(x-1.84,z-1.93,x+1.84,z+1.7)
            target=Point(x,z-3)
            if not poly.contains(footprint) or footprint.intersects(lobby): continue
            if any(g.contains(start) and g.contains(target) for g in parts(free.difference(footprint.buffer(.55)))):
                core=[x,z]
                lobby=union_all([lobby,box(x-3,z-4.6,x+3,z+3)])
                break
    rooms=[]
    left,top,right,bottom=poly.bounds
    for side in [-1,1]:
        for col in range(int(max(abs(left),right)/10)+1):
            x=side*(6.5+10*col)
            for row in range(math.floor(top/9),math.ceil(bottom/9)+1):
                z=row*9
                envelope=box(x-3.35,z-3.65,x+3.35,z+3.65)
                approach=Point(x-side*4.5,z)
                if not poly.contains(envelope) or lobby.intersects(envelope): continue
                if not free.contains(approach): continue
                rooms.append([x,z,side])
    # Long, narrow storefronts can fit counters even when a full suite
    # won't fit. Leave the lift, doorway and middle aisle unobstructed.
    fixtures=[]
    if not rooms:
        for z in range(math.ceil(top)+1,math.floor(bottom),4):
            for x in range(math.ceil(left)+1,math.floor(right),3):
                rect=box(x-1,z-.6,x+1,z+.6)
                if abs(x)<1.6 or lobby.intersects(rect) or not poly.contains(rect): continue
                if poly.boundary.distance(rect)<1.65:
                    fixtures.append([x,z])
                if len(fixtures)>=8: break
            if len(fixtures)>=8: break
    return dict(core=core,rooms=rooms,fixtures=fixtures)

sites=[]
print(city, "building",len(buildings),"footprints",flush=True)
for i,(key,raw,t) in enumerate(buildings):
    if i and i%2000==0: print(city, i,"processed",flush=True)
    g=raw.simplify(.22)
    if not g.is_valid: g=raw
    p=max(parts(set_precision(g,.01)),key=lambda a:a.area,default=None)
    if p is None or p.intersection(area).area<.1: continue
    assert p.is_valid and p.area>0
    nearby=[pois[j][1] for j in shops.query(p,predicate="contains")]
    nearby.sort(key=lambda a:(use(a)!=1,a.get("name","")))
    kind=use(t)
    if nearby and t.get("building") in ("yes","retail","commercial"): kind=use(nearby[0])
    name=t.get("name") or (nearby[0]["name"] if nearby else None)
    if not name: name=" ".join(t.get(k,"") for k in ("addr:housenumber","addr:street")).strip()
    levels=max(number(u.get("building:levels")) for u in [t,*extra[i]])
    height=max(number(u.get("height")) for u in [t,*extra[i]])
    floors=max(1,round(levels or (height/3.7 if height else 1 if p.area<130 else 2+int(key[1:])%5)))
    height=height or floors*3.75
    floors=min(floors,max(1,int(height/3)))
    # Keep boundary buildings whole for the skyline but fit playable rooms
    # and the lift inside the actual game square.
    playable=max(parts(p.intersection(area)),key=lambda a:a.area)
    tower=None
    base=int(number(t.get("building:levels")))
    if base and base<floors and towers[i]:
        part,partTags=max(towers[i],key=lambda v:number(v[1].get("building:levels")))
        if number(partTags.get("building:levels"))==floors and 180<part.area<p.area*.82:
            candidate=max(parts(part.simplify(.22).intersection(playable)),key=lambda g:g.area,default=None)
            if candidate and candidate.area>180 and maximum_inscribed_circle(candidate,tolerance=.15).length>6:
                tower=candidate
    center=maximum_inscribed_circle(tower if tower else playable,tolerance=.15)
    cx,cz=center.coords[0]
    door=entrance(i,p) if p.area>=12 and height>=2.9 else None
    edges=list(zip(p.exterior.coords,list(p.exterior.coords)[1:]))
    a,b=max(edges,key=lambda pair:math.dist(*pair))
    angle=math.atan2(b[1]-a[1],b[0]-a[0])
    plan=layout(playable,p,cx,cz,angle,door,floors)
    if tower and plan.get("core"):
        upper=layout(tower,p,cx,cz,angle,door,floors)
        plan["tower"]=dict(start=base,rings=rings(tower),rooms=upper["rooms"],fixtures=[])
    sites.append(dict(id=key,name=name,type=kind,rings=rings(p),height=round(height,2),floors=floors,
        **plan,
        center=[round(cx,2),round(cz,2)],radius=round(center.length,2),angle=round(angle,6),door=door,
        roof=t.get("roof:shape",""),roofColor=t.get("roof:colour",""),material=t.get("building:material",""),color=t.get("building:colour",""),
        tenants=[u["name"] for u in nearby[:6]],measured=bool(levels or any("height" in u for u in [t,*extra[i]]))))
routes=[]
streets=defaultdict(list)
for width,path,name,oneway,kind in roads:
    if name and kind in ("primary","secondary","tertiary","residential","unclassified"):
        streets[(name,oneway)].append(LineString(path))
for (name,oneway),lines in streets.items():
    for route in parts(linemerge(lines),LineString):
        if route.length<180: continue
        coords=points(route)
        if oneway and tuple(coords[0]) in {l.coords[-1] for l in lines}: coords.reverse()
        routes.append([coords,oneway])
result=dict(indoor=indoor,center=[lon,lat],source="© OpenStreetMap contributors, ODbL 1.0",sites=sites,roads=roads,routes=routes,
            parks=parks,water=water,trees=trees,signals=signals,paths=paths)
(OUT/"map.json").write_text(json.dumps(result,ensure_ascii=False,separators=(",",":")),encoding="utf8")
print(lon,lat,Counter({k:len(v) for k,v in result.items() if isinstance(v,list)}))
print("doors",sum(bool(s["door"]) for s in sites),"levels",sum(s["floors"] for s in sites),
      "surveyed",sum(s["measured"] for s in sites),"max",max(s["floors"] for s in sites))
