import {test} from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import {department} from "./department.js";

test("all merchandise bays fit the collider and share textured geometry",()=>{
  const scene=new T.Scene();
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(){}})})};
  try{
    const rack=department(scene,0,0,0,0,24,.86);
    const repeat=department(scene,15,0,0,0,1.92,.92);
    assert.equal(new Set(rack.children.map(c=>c.name)).size,15);
    assert.equal(rack.children[0].children[0].geometry,repeat.children[0].children[0].geometry);
    const bounds=new T.Box3().setFromObject(rack);
    assert.ok(bounds.min.x>=-12.01 && bounds.max.x<=12.01);
    assert.ok(bounds.min.z>=-.431 && bounds.max.z<=.431);
    assert.ok(bounds.min.y>=0 && bounds.max.y<=2.081);
    rack.traverse(mesh=>{
      const m=mesh.material;
      if(m?.isMeshStandardMaterial)assert.ok(m.map && m.normalMap && m.roughnessMap);
    });
  }finally{delete globalThis.document}
});

test("creating a room surface leaves the shared cube unmarked",async()=>{
  globalThis.__LOCAL_MEDIA__=[];
  try{
    const {surface,wood}=await import("./finishes.js");
    const cube=new T.BoxGeometry(),mesh=new T.Mesh(cube,wood);
    surface(mesh,wood);
    assert.equal(mesh.geometry.userData.roomSurface,true);
    assert.equal(cube.userData.roomSurface,undefined);
  }finally{delete globalThis.__LOCAL_MEDIA__}
});
