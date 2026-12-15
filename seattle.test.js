import test from "node:test";
import { cities } from "./cities.js";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as T from "three";
import { Batch, inside, solid } from "./seattle-geometry.js";
import { collisions } from "./collision.js";

const mapData=JSON.parse(readFileSync(new URL("./cities/seattle/map.json",import.meta.url)));
test("Westlake Park is at the origin and roads stay within the 2 km square",()=>{
  const map=mapData;
  assert.ok(inside(map.parks.find(([n])=>n==="Westlake Park")[1],0,0));
  for(const [,path] of map.roads)
    for(const [x,z] of path) assert.ok(Math.abs(x)<=1000 && Math.abs(z)<=1000);
  assert.ok(map.routes.length && map.water.length);
});
for(const [id,{label:city,extent:limit}] of Object.entries(cities)){
  const map=id==="seattle"?mapData:JSON.parse(readFileSync(new URL("./cities/"+id+"/map.json",import.meta.url)));
  test(city+" streets and outdoor features cover the playable area",()=>{
    for(const key of ["roads","paths","parks","trees","signals","routes"])assert.ok(map[key].length,key);
    if(id==="moscow")assert.ok(map.indoor.length);
    const quadrants=new Set();
    for(const [,path] of map.roads)
      for(const [x,z] of path){
        assert.ok(Math.abs(x)<=limit && Math.abs(z)<=limit);
        if(Math.min(Math.abs(x),Math.abs(z))>limit*.55)quadrants.add(Math.sign(x)+","+Math.sign(z));
      }
    // Seattle's southwestern corner is in Elliott Bay.
    for(const [shore] of map.water)
      for(const [x,z] of shore)
        if(Math.min(Math.abs(x),Math.abs(z))>limit*.55)quadrants.add(Math.sign(x)+","+Math.sign(z));
    assert.equal(quadrants.size,4);
    for(const [,rings] of map.parks)new Batch().plane(rings,0,0xffffff);
    for(const rings of map.water)new Batch().plane(rings,0,0xffffff);
  });
  test(city+" roofs triangulate with their holes and entrances face outwards",()=>{
    for(const site of map.sites){
      const b=new Batch();
      b.plane(site.rings,site.height,0xffffff);
      if(site.tower)b.plane(site.tower.rings,site.height,0xffffff);
      assert.ok(b.a.length && b.a.every(Number.isFinite),site.id);
      if(!site.door)continue;
      const [i,f,nx,nz]=site.door, ring=site.rings[0];
      const [x,z]=ring[i],[u,v]=ring[(i+1)%ring.length];
      const px=x+(u-x)*f,pz=z+(v-z)*f;
      assert.ok(!inside(site.rings,px+nx,pz+nz),site.id);
      assert.ok(inside(site.rings,px-nx,pz-nz),site.id);
      assert.ok(Math.abs(px+nx)<limit && Math.abs(pz+nz)<limit,site.id);
    }
  });
}
test("diagonal collision uses the wall and respects an opened door",()=>{
  const wall=solid(0,1.5,0,12,3,.2,Math.PI/4);
  const {blocked,clip}=collisions({sites:[]},[],[wall]);
  assert.ok(blocked(new T.Vector3(2,0,2)));
  assert.ok(!blocked(new T.Vector3(2,0,-2)));
  const start=new T.Vector3(2,1,-2),end=new T.Vector3(-2,1,2);
  assert.ok(clip(start,end));
  assert.ok(Math.abs(end.x+end.z)<1e-6 && end.x>0 && end.x<.4);
  wall.disabled=true;
  assert.ok(!blocked(new T.Vector3(2,0,2)));
});
