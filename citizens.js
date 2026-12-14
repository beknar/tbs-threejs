import * as T from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { localMedia } from "./media.js";
import { opponent } from "./kit.js";

const loader=new GLTFLoader();
const people=await Promise.all(["Male-0","Female-0","Male-1","Female-1"]
  .map(id=>localMedia("city-"+id+".glb")).filter(Boolean)
  .map(async url=>(await loader.loadAsync(url)).scene));
const uniforms=[
  ["OFFICE","#6786a7"],["HOTEL","#762e47"],["CAFE","#f8ecd2"],
  ["POLICE","#253958"],["BANK","#354860"],["STORE","#8d322d"],
  ["INFO","#257d78"],["RETAIL","#c07029"],["RESIDENT","#587756"],["RESIDENT","#864e74"],["CARGO","#d6752b"]
];
function outfit([title,color]){
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=512;
  const c=canvas.getContext("2d");
  c.fillStyle=color;c.fillRect(0,0,512,512);
  for(let y=0;y<512;y+=3){
    c.fillStyle="#ffffff0b";c.fillRect(0,y,512,1);
  }
  if(title!=="RESIDENT"){
    c.fillStyle="#142030";c.fillRect(253,0,6,512);
    if(title==="CAFE")c.fillRect(143,192,226,320);
    if(["BANK","OFFICE","HOTEL"].includes(title)){
      c.beginPath(); c.moveTo(231,32); c.lineTo(281,32); c.lineTo(256,292); c.fill();
    }
    c.fillStyle=title==="POLICE"?"#ffd480":"#f9f6e9";
    c.fillRect(278,155,78,29);
    c.fillStyle="#16202b";c.font="bold 16px Arial";
    c.fillText(title,282,176,70);
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace; map.anisotropy=4;
  return new T.MeshStandardMaterial({map,roughness:0.85});
}
const shirts=uniforms.map(outfit);
for(const model of people) model.traverse(o=>{
  if(!o.isMesh || !o.material.name.startsWith("city_shirt")) return;
  const {position,uv}=o.geometry.attributes;
  for(let i=0;i<position.count;i++)
    uv.setXY(i,0.5+position.getX(i), (position.getY(i)-0.94)/0.66);
});
function person(type,id){
  if(!people.length) return opponent("thug");
  const g=clone(people[id%people.length]);
  const tones=[0xdca981,0x975f43,0xf1bf98,0x73412e,0xb77f5f];
  const colors={skin:tones[id%tones.length],pants:[0x262d3b,0x313d50,0x554b43][id%3],
    hair:[0x261e1c,0x5b3726,0x373436,0x976840][id%4],belt:0x291f1b,shoes:0x17161b,eyes:0x362319};
  g.traverse(o=>{
    if(!o.isMesh) return;
    const part=o.material.name.split(".")[0].slice(5);
    o.material=part==="shirt"?shirts[type]:new T.MeshStandardMaterial({color:colors[part]});
    o.castShadow=true;
  });
  g.scale.setScalar(0.94+id%7*0.018);
  const limbs=["L","R"].map(side=>["thigh","shin","upper_arm","forearm"].map(n=>g.getObjectByName(n+"_"+side)));
  let phase=id, stride=0, crouch=0;
  const hips=g.getObjectByName("root");
  g.animate=(mode,dt)=>{
    const running=mode==="run";
    stride=T.MathUtils.damp(stride,mode==="idle"||mode==="hide"?0:running?1:0.55,12,dt);
    crouch=T.MathUtils.damp(crouch,mode==="hide"?1:0,9,dt);
    hips.position.y=-0.34*crouch;
    hips.position.z=-0.09*crouch;
    phase+=dt*(running?12:6);
    limbs.forEach(([leg,knee,arm,elbow],i)=>{
      const side=i?-1:1, swing=Math.sin(phase)*side*stride;
      leg.rotation.x=-0.78*swing-0.96*crouch;
      knee.rotation.x=Math.max(0,Math.cos(phase)*side)*stride*1.1+1.65*crouch;
      arm.rotation.set(0.59*swing,0,-side*0.41,"XYZ");
      elbow.rotation.x=-0.18-0.65*stride-1.42*crouch;
    });
  };
  return g;
}

// The through corridor joins two lobbies. Both routes stay clear of the
// lift threshold, stair openings, and exterior doors.
const inside=[[0.6,-9],[5.8,-9],[0.6,-9],[0.6,8],[5.5,8],[0.6,8],[-5.8,8],[0.6,8]];
const outside=[[-12,19],[-7,19.8],[-3,19],[3,19],[7,19.8],[12,19],[12,22],[7,22],[3,22],[-3,22],[-7,22],[-12,22]];
export function citizens(scene,world){
  const active=new Map(), pool=new Map();
  function spawn(site,index,level){
    const id=(site.seed+index*13+level*7)>>>0;
    const key=site.type+"-"+(id%12);
    if(!pool.has(key))pool.set(key,[]);
    const g=pool.get(key).pop()??person(site.type,id);
    const path=site.walk ? site.walk.map(([x,z])=>new T.Vector3(x,0,z)) : (index===0?outside:inside).map(([dx,dz])=>
      new T.Vector3(site.x+dx,level*4+0.12,site.z+(index===0?(site.d+dz-16)*site.doors[0].face:dz)));
    const at=index===0?id%path.length:index===1?1:6;
    g.position.copy(path[at]);scene.add(g);
    return {g,key,path,at,dir:id%2?1:-1,wait:0,panic:0,hide:-1};
  }
  function alarm(source){
    for(const a of active.values()){
      if(a.g.position.distanceToSquared(source)>28*28 || Math.abs(a.g.position.y-source.y)>3.5)continue;
      if(a.panic<=0){
        const eye=source.clone();eye.y+=1.3;
        let best=-1;
        a.path.forEach((point,i)=>{
          const head=point.clone();head.y+=0.9;
          const score=point.distanceTo(source)+(world.clip(eye,head)?40:0);
          if(score>best){best=score;a.hide=i}
        });
        a.wait=0;
        const delta=(a.hide-a.at+a.path.length)%a.path.length;
        a.dir=delta<=a.path.length/2?1:-1;
      }
      a.panic=4.5;
    }
  }
  function update(p,dt){
    const keep=new Set();
    for(const s of world.sites.sites){
      const distance=Math.hypot(Math.max(0,Math.abs(s.x-p.x)-s.w),
        Math.max(0,Math.abs(s.z-p.z)-s.d))+16;
      if(distance>52)continue;
      if(s.rings && !s.walk?.length) continue;
      for(let i=0;i<(s.rings?1:3);i++){
        const level=i===0?0:Math.round(p.y/4);
        if(i && (distance>34 || level>=s.levels.length))continue;
        const k=s.x+"/"+s.z+"/"+i+"/"+level;
        keep.add(k);
        if(!active.has(k))active.set(k,spawn(s,i,level));
      }
    }
    for(const [k,a] of active){
      const {g,path}=a;
      if(!keep.has(k)){
        pool.get(a.key).push(g);scene.remove(g);active.delete(k);continue;
      }
      const delta=path[a.at].clone().sub(g.position);
      const dist=delta.length();
      a.wait-=dt;
      if(a.panic>0 && a.at===a.hide && dist<0.08){
        a.panic-=dt;
        g.animate(people.length?"hide":"idle",dt);continue;
      }
      if(dist<0.08 && a.wait<=0){
        if(a.panic<=0 && Math.random()<0.22)a.dir*=-1;
        a.at=(a.at+a.dir+path.length)%path.length;
        a.wait=a.panic>0?0:Math.random()*1.8;
      }
      if(dist<0.08 || a.wait>0){g.animate("idle",dt);continue}
      const step=Math.min(dist,dt*(a.panic>0?4.6:1.25));
      const next=g.position.clone().addScaledVector(delta,step/dist);
      if(world.blocked(next,0.24,1.7)){
        a.dir*=-1;
        a.at=(a.at+a.dir+path.length)%path.length;
        if(a.panic>0)a.hide=a.at;
        continue;
      }
      g.position.copy(next);
      g.rotation.y=Math.atan2(delta.x,delta.z);
      g.animate(a.panic>0?"run":"walk",dt);
    }
  }
  return {alarm,update};
}
