// Rebuild the Medic with the source art intact and all Soldier clips in target joint space.
import fs from "node:fs";
import {MathUtils,Vector3} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {retargetClips} from "./pistol-poses.js";

const loader=new GLTFLoader();
function word(n){
  const b=Buffer.alloc(4);b.writeUInt32LE(n);return b;
}
function chunk(type,data){
  const pad=Buffer.alloc((4-data.length%4)%4,type==="JSON"?32:0);
  return Buffer.concat([word(data.length+pad.length),Buffer.from(type),data,pad]);
}
function pack(doc,bin){
  const body=Buffer.concat([chunk("JSON",Buffer.from(JSON.stringify(doc))),chunk("BIN\0",bin)]);
  return Buffer.concat([Buffer.from("glTF"),word(2),word(12+body.length),body]);
}
async function read(file){
  const bytes=fs.readFileSync(file),end=20+bytes.readUInt32LE(12);
  const doc=JSON.parse(bytes.subarray(20,end));
  const bin=bytes.subarray(end+8);
  // Load only the rig and tracks in Node. Keep the original binary and materials for export.
  const rig=structuredClone(doc);
  for(const mesh of rig.meshes)for(const part of mesh.primitives)delete part.material;
  delete rig.images;delete rig.textures;delete rig.materials;
  const asset=await loader.parseAsync(pack(rig,bin).buffer,"");
  asset.scene.updateMatrixWorld(true);
  return {asset,doc,bin};
}
const source=await read("public/models/warrior3.glb");
const {asset,doc,bin}=await read(process.argv[2]??"E:/code/the-hollow-city/examples/Medic.glb");
if(asset.animations.length)throw Error("Provide the original unanimated Medic GLB");
// The original rear coat panels are weighted to both thighs. Transfer the
// opposite thigh's influence to the closer leg near the slit during strides.
const mesh=asset.scene.getObjectByProperty("isSkinnedMesh",true);
const {position,skinIndex,skinWeight}=mesh.geometry.attributes;
const joint=name=>mesh.skeleton.bones.findIndex(b=>b.name===name);
const left=joint("thigh_l"),right=joint("thigh_r");
const v=new Vector3();
for(let i=0;i<position.count;i++){
  v.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld);
  const f=MathUtils.smoothstep(-v.z,.035,.067)*(1-MathUtils.smoothstep(v.y,.405,.52));
  if(!f)continue;
  const l=v.x>.002;
  const a=skinIndex.getX(i),b=skinIndex.getY(i);
  if(!((a===left&&b===right)||(a===right&&b===left)))continue;
  const local=a===(l?left:right)?0:1,other=1-local;
  const share=skinWeight.getComponent(i,other)*f*MathUtils.smoothstep(Math.abs(v.x-.002),0,.029);
  skinWeight.setComponent(i,other,skinWeight.getComponent(i,other)-share);
  skinWeight.setComponent(i,local,skinWeight.getComponent(i,local)+share);
}
const weights=doc.accessors[doc.meshes[0].primitives[0].attributes.WEIGHTS_0];
const view=doc.bufferViews[weights.bufferView];
if(weights.componentType!==5126 || view.byteStride || view.byteLength!==skinWeight.array.byteLength)
  throw Error("Expected the Medic's packed float weights");
Buffer.from(skinWeight.array.buffer,skinWeight.array.byteOffset,skinWeight.array.byteLength)
  .copy(bin,view.byteOffset);
const grip=retargetClips(source.asset,asset,source.asset.animations);
const scene=doc.scenes[doc.scene??0];
scene.extras={...scene.extras,grip:{rotation:grip.rotation.toArray(),size:grip.size}};
let offset=bin.length;
const blocks=[bin],cachedTimes=new Map();
function accessor(array,type){
  if(!array.every(Number.isFinite))throw Error("Non-finite animation value");
  const bytes=Buffer.from(array.buffer,array.byteOffset,array.byteLength);
  const bufferView=doc.bufferViews.push({buffer:0,byteOffset:offset,byteLength:bytes.length})-1;
  blocks.push(bytes);offset+=bytes.length;
  const info={bufferView,componentType:5126,type,count:array.length/({SCALAR:1,VEC3:3,VEC4:4}[type])};
  if(type==="SCALAR"){info.min=[array[0]];info.max=[array.at(-1)]}
  return doc.accessors.push(info)-1;
}
doc.animations=asset.animations.map(clip=>{
  const channels=[],samplers=[];
  for(const track of clip.tracks){
    const [joint,property]=track.name.split(".");
    const node=doc.nodes.findIndex(o=>o.name===joint);
    if(node<0)throw Error("Missing joint "+joint);
    const key=track.times.join(",");
    if(!cachedTimes.has(key))cachedTimes.set(key,accessor(track.times,"SCALAR"));
    const turn=property==="quaternion";
    const output=accessor(track.values,turn?"VEC4":"VEC3");
    const sampler=samplers.push({input:cachedTimes.get(key),output,interpolation:"LINEAR"})-1;
    channels.push({sampler,target:{node,path:turn?"rotation":"translation"}});
  }
  return {name:clip.name,channels,samplers};
});
doc.buffers[0].byteLength=offset;
fs.writeFileSync("public/models/medic.glb",pack(doc,Buffer.concat(blocks)));
console.log("Baked",doc.animations.length,"clips",scene.extras.grip);
