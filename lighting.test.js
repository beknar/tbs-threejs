import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as T from "three";
import { groundUV } from "./lightmaps.js";
import { Batch } from "./seattle-geometry.js";
import { cities } from "./cities.js";

function dimensions(id) {
  const png=readFileSync(new URL("./public/lightmaps/"+id+".png",import.meta.url));
  assert.equal(png.toString("ascii",1,4),"PNG");
  assert.equal(png[24],8);
  assert.equal(png[25],2);
  return [png.readUInt32BE(16),png.readUInt32BE(20)];
}

test("each Blender wall atlas has exactly enough rows for its map",()=>{
  assert.deepEqual(dimensions("classic"),[1024,1024]);
  for(const [id,city] of Object.entries(cities)){
    const {sites}=JSON.parse(readFileSync(new URL("./cities/"+id+"/map.json",import.meta.url)));
    let count=0;
    for(const site of sites){
      for(const ring of [...site.rings,...(site.tower?.rings??[])])count+=ring.length;
    }
    assert.deepEqual(dimensions(id+"-walls"),[2048,4*Math.ceil(count/512)],id);
    const size=city.extent===1000?1024:2048;
    assert.deepEqual(dimensions(id),[size,size],id);
  }
});

test("baked north maps to negative game Z independently of repeating textures",()=>{
  const g=new T.BufferGeometry().setFromPoints([new T.Vector3(-10,0,-10),new T.Vector3(10,0,10)]);
  const matrix=new T.Matrix4().makeTranslation(10,0,0);
  assert.deepEqual([...groundUV(g,20,matrix).attributes.uv1.array],[.5,.75,1,.25]);
});

test("a split facade samples its source patch without bleeding past edge texels",()=>{
  const b=new Batch();
  b.wallPatch(2,{image:{width:8,height:8}},1,1,5,1,4,12);
  b.wall(3,1,5,1,8,12,1,0xffffff);
  const {uv1,position}=b.geometry().attributes;
  assert.equal(uv1.count,position.count);
  assert.deepEqual([uv1.getX(0),uv1.getY(0),uv1.getX(5),uv1.getY(5)],[.25,.75,.4375,.9375]);
});
