import {test} from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import {readFileSync,existsSync} from "node:fs";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {checkout,diningSet,installRetail} from "./retail.js";

const file="public/local/retail.glb";
test("local shop and restaurant models have UVs, PBR maps and floor-aligned fixtures",
  {skip:!existsSync(file)},async()=>{
    const raw=readFileSync(file);
    const size=raw.readUInt32LE(12);
    const data=JSON.parse(raw.subarray(20,20+size));
    assert.equal(data.meshes.length,18);
    for(const mesh of data.meshes)for(const part of mesh.primitives){
      assert.ok(Number.isInteger(part.attributes.TEXCOORD_0));
      const mat=data.materials[part.material];
      assert.ok(mat.pbrMetallicRoughness.baseColorTexture && mat.normalTexture &&
        mat.pbrMetallicRoughness.metallicRoughnessTexture);
    }
    // Parse the actual geometry without a browser image decoder.
    data.materials=data.materials.map(()=>({}));
    const header=JSON.stringify(data);
    assert.ok(header.length<=size);
    raw.write(header.padEnd(size),20,"ascii");
    const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,"");
    installRetail(scene);
    const bounds=o=>new T.Box3().setFromObject(o);
    const counter=bounds(checkout(scene,0,.07,0,0,true));
    assert.ok(counter.min.x>=-.96 && counter.max.x<=.96 && counter.min.z>=-.46 && counter.max.z<=.46);
    for(const round of [true,false]){
      const room=new T.Group(),solids=[];
      diningSet(room,0,.07,0,round,m=>solids.push(bounds(m)));
      assert.equal(solids.length,round?3:5);
      for(const hit of solids)assert.ok(Math.abs(hit.min.y-.07)<.001);
      const area=bounds(room);
      assert.ok(area.max.x<1.25 && area.min.x> -1.25 && area.min.z> -1.4 && area.max.z<1.4);
    }
  });
