import test from "node:test";
import assert from "node:assert/strict";
import { parcels, nameSites, uses } from "./lots.js";
import { design } from "./structure.js";
import { cityPlan, normalizeSeed } from "./city-plan.js";

const blocks=[];
for(let x=-450;x<=450;x+=100) for(let z=-450;z<=450;z+=100)
  blocks.push({x,z,sites:parcels(x,z)});

test("lots allow sidewalks and independent entrance interactions",()=>{
  for(const {x,z,sites} of blocks){
    assert.deepEqual(parcels(x,z),sites);
    for(const site of sites){
      assert.ok(Math.abs(site.x-x)+site.w<=34);
      assert.ok(Math.abs(site.z-z)+site.d<=32);
      for(const other of sites){
        if(site===other) continue;
        const sideGap=Math.abs(site.x-other.x)-site.w-other.w;
        const alley=Math.abs(site.z-other.z)-site.d-other.d;
        assert.ok(sideGap>=2 || alley>=8,JSON.stringify([site,other]));
      }
    }
  }
});

test("the district mixes block densities, footprints and unique business names",()=>{
  const sites=blocks.flatMap(b=>b.sites.map(s=>({...s})));
  nameSites(sites);
  assert.deepEqual(new Set(blocks.map(b=>b.sites.length)),new Set([1,2,3,4]));
  assert.equal(new Set(sites.map(s=>s.name)).size,sites.length);
  assert.equal(new Set(sites.map(s=>s.type)).size,uses.indexOf("Warehouse"));
  for(const [type,name] of [[0,"Westcoast Realty"],[2,"Steak King"],[4,"Bank of Terminro"]])
    assert.ok(sites.some(s=>s.type===type && s.name===name));
  const sizes=new Set();
  for(const {x,z,type,w,d} of sites){
    const {rects,shape}=design(x,z,type,w,d);
    if(type===2) assert.equal(shape,"block");
    sizes.add(rects.reduce((area,[l,t,r,b])=>area+(r-l)*(b-t),0));
  }
  assert.ok(sizes.size>30);
});

test("seeds reproduce layouts and preserve the original city",()=>{
  assert.equal(normalizeSeed("   "),"classic");
  assert.deepEqual(cityPlan().tiles.flatMap(t=>t.lots),blocks.flatMap(b=>b.sites));
  const snapshot=seed=>JSON.stringify(cityPlan(seed));
  assert.equal(snapshot("  Harbor #3 "),snapshot("Harbor #3"));
  assert.notEqual(snapshot("Harbor #3"),snapshot("Harbor #4"));
  assert.notEqual(snapshot("123"),snapshot("0123"));
});

test("generated roads, setbacks, names and civic spaces stay consistent",()=>{
  const layouts=new Set();
  for(let i=0;i<200;i++) {
    const plan=cityPlan("test/"+i);
    layouts.add(JSON.stringify(plan.roads));
    for(const axis of ["x","z"]){
      const roads=plan.roads[axis];
      assert.ok(roads.includes(0));
      assert.equal(roads[0],-500);
      assert.equal(roads.at(-1),500);
    }
    assert.equal(plan.tiles.filter(t=>t.land==="park").length,6);
    assert.equal(plan.tiles.filter(t=>t.land==="harbor").length,2);
    const sites=plan.tiles.flatMap(t=>t.lots);
    nameSites(sites);
    assert.equal(new Set(sites.map(s=>s.name)).size,sites.length);
    assert.ok(sites.length<=400);
    for(const tile of plan.tiles) {
      if(tile.land) assert.equal(tile.lots.length,0);
      for(const s of tile.lots){
        const block=plan.blocks.find(b=>Math.abs(b.x-s.x)+s.w<=b.w/2-6 &&
          Math.abs(b.z-s.z)+s.d<=b.d/2-8);
        assert.ok(block);
        const site=design(s.x,s.z,s.type,s.w,s.d,tile.salt);
        assert.ok(site.levels.length>=2 && site.levels.length<=8);
      }
    }
  }
  assert.ok(layouts.size>100);
});
