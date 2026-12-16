import {test} from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import {cityStream} from "./city-stream.js";

test("scenery covers the camera through 500 m refreshes and teleports",()=>{
  const scene=new T.Scene(),staging=new T.Group();
  const near=new T.BoxGeometry(2,2,2),far=new T.BoxGeometry();
  const meshes=[];
  for(let x=-2000;x<=2000;x+=50){
    const mesh=new T.Mesh(near);
    mesh.position.x=x;
    mesh.userData.farGeometry=far;
    meshes.push(mesh);
    staging.add(mesh);
  }
  const area=cityStream(scene,staging,[]);
  for(const x of [0,11,499,500,700,999,1000,1500,1850,-1999,0]){
    area.update({x,z:0});
    for(const m of meshes){
      const d=Math.abs(m.position.x-x);
      if(d<245)assert.equal(m.parent,scene);
      if(d>1000)assert.equal(m.parent,null);
      if(d<100)assert.equal(m.geometry,near);
      if(d>150 && d<240)assert.equal(m.geometry,far);
    }
  }
});

test("site lookup includes the far entrance of an oversized building",()=>{
  const site={door:[1],x:-700,z:0,w:350,d:100};
  const area=cityStream(new T.Scene(),new T.Group(),[site]);
  assert.deepEqual(area.local({x:-270,z:0}),[site]);
  assert.deepEqual(area.local({x:700,z:0}),[]);
});
