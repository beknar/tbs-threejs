import * as T from "three";
import { decor } from "./decor-materials.js";
import { bounds } from "./buildings.js";
import { stream } from "./city-plan.js";

const brands = [
  ["NIGHTLINE","AFTER DARK  /  104.7 FM","#201944","#e581ff"],
  ["SOL","ROASTED IN CENTRAL","#49211b","#ff985a"],
  ["VELOCITY","CITY BIKE HIRE","#102d3d","#70ffde"],
  ["NORTHSTAR","STAY ABOVE THE CITY","#203466","#ffdf83"],
  ["SPECTRA","FILM FESTIVAL  /  08—17","#601032","#ffb4c6"],
  ["ORBIT","YOUR CITY CONNECTED","#12252b","#b3e95e"]
];
function poster([name,line,bg,ink],i) {
  const canvas=document.createElement("canvas");
  canvas.width=768; canvas.height=288;
  const c=canvas.getContext("2d");
  c.fillStyle=bg;c.fillRect(0,0,768,288);
  c.strokeStyle=ink;c.lineWidth=8;
  for(let j=0;j<8;j++){
    c.beginPath();
    c.arc(680,50+i*34,24+j*19,0,Math.PI*2);
    c.stroke();
  }
  c.fillStyle=ink;c.fillRect(42,44,54,8);
  c.font="900 96px Arial";c.fillText(name,36,159,465);
  c.fillStyle="white";c.font="bold 26px Arial";c.fillText(line,43,219,460);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace; map.anisotropy=4;
  return new T.MeshBasicMaterial({map});
}

export function streets(group,box,props,sites,plan) {
  const ads=brands.map(poster);
  const water = new T.MeshStandardMaterial({color:0x369fa7,roughness:0.14,metalness:0.42,transparent:true,opacity:0.78});
  const dark=0x25323b;
  const prop=(x,y,z,w,h,d)=>props.push({layer:"street",box:bounds(x,y,z,w,h,d)});
  // Tree pits sit between the transit stops and the corner crossings.
  const capacity=400+plan.tiles.filter(t=>t.land==="park").length*24;
  const crowns=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),
    new T.MeshStandardMaterial({flatShading:true,roughness:1}),capacity*7);
  const trunk=new T.InstancedMesh(new T.CylinderGeometry(.12,.22,1,8),
    decor(0x675344,"wood"),capacity);
  const pose=new T.Object3D();
  let trees=0;
  function tree(tx,tz,seed,grate=true) {
      const height=3.4+seed*1.6;
      if(grate){
        box(group,0x514c43,tx,.122,tz,1.8,.02,1.8);
        for(let i=-3;i<=3;i++) box(group,dark,tx+.22*i,.14,tz,.1,.02,1.78);
      }
      pose.rotation.set(0,0,0);
      pose.scale.set(1,height,1);
      pose.position.set(tx,.11+height/2,tz);
      pose.updateMatrix();
      trunk.setMatrixAt(trees,pose.matrix);
      prop(tx,height/2,tz,.42,height,.42);
      for(let k=0;k<7;k++){
        const angle=seed*6+k*2.4;
        const radius=k===6?0:1.18;
        pose.position.set(tx+radius*Math.cos(angle),height+(k===6?1.6:k%3*.45),tz+radius*Math.sin(angle));
        pose.rotation.set(.3*k,angle,.4);
        pose.scale.set(1.18+seed*.4,1.15+seed*.6,1.23);
        pose.updateMatrix();
        crowns.setMatrixAt(trees*7+k,pose.matrix);
        crowns.setColorAt(trees*7+k,new T.Color().setHSL(.22+seed*.087,.33,.235+.022*k));
      }
      trees++;
  }
  for(const {x,z,salt,land} of plan.tiles){
    const random=stream("trees/"+salt);
    for(const a of [-1,1]) for(const b of [-1,1]){
      const tx=x+a*36.6,tz=z+b*20;
      tree(tx,tz,salt?random():Math.abs(Math.sin(tx*21+tz*57)));
      if(land==="park"){
        box(group,0x66874d,x+a*17,.113,z+b*17,29,.012,29);
        for(let i=0;i<6;i++) tree(x+a*(6+i%3*9+random()*4),
          z+b*(8+Math.floor(i/3)*12+random()*6),random(),false);
        const bx=x+a*12,bz=z+b*3;
        box(group,0x925938,bx,.6,bz,3,.16,.65);
        box(group,0x925938,bx,.98,bz+b*.3,3,.65,.13);
        for(const s of [-1,1]) box(group,dark,bx+s,.34,bz,.18,.52,.58);
        prop(bx,.71,bz,3,1.22,.75);
      }
    }
    if(land==="harbor"){
      // An enclosed marina with a walkable central pier and perimeter quay.
      for(const side of [-1,1]){
        box(group,water,x+side*16,.13,z,28,.035,60);
        prop(x+side*16,0,z,28,6,60);
        for(const s of [-1,1]){
          box(group,0x827e75,x+side*16,.34,z+s*30,28,.5,.36);
          box(group,0x827e75,x+side*16+s*14,.34,z,.36,.5,60);
        }
        for(let k=-24;k<=24;k+=8){
          const px=x+side*1.8;
          box(group,dark,px,.63,z+k,.35,1.1,.35);
          box(group,0xe39c3a,px,1.12,z+k,.39,.17,.39);
          prop(px,.63,z+k,.39,1.15,.39);
        }
      }
      for(let k=-30;k<30;k++) box(group,0x997857,x,.13,z+k+.5,3.7,.04,.96);
    }
  }
  for(const mesh of [trunk,crowns]){
    mesh.castShadow=mesh.receiveShadow=true;
    group.add(mesh);
  }
  for(const site of sites) {
    const {x,z,seed,roof,doors,shape}=site;
    const face=doors[0].face;
    const ad=ads[seed%ads.length];
    if(seed%5===0 && (shape!=="block" || site.levels.length<5)){
      for(const offset of [-4,4])box(group,dark,x+offset,roof+1,z+face*12,0.22,2,0.22);
      box(group,dark,x,roof+3.7,z+face*12,12.4,4.9,0.26);
      box(group,ad,x,roof+3.7,z+face*12.16,12,4.5,0.04);
    }
    const px=x+((seed%2)?-7:7),pz=z+face*(site.d+4.5);
    if(seed%3===0){
      box(group,dark,px,1.01,pz,2.35,1.8,0.75);
      box(group,ad,px,1.37,pz+face*0.39,2.21,0.83,0.04);
      box(group,0xcb9b62,px,1.98,pz,2.57,0.16,1);
      for(let i=-1;i<=1;i++)box(group,0x13191d,px+i*0.7,0.6,pz+face*0.39,0.55,0.32,0.06);
      prop(px,1.08,pz,2.57,2.05,1);
    } else {
      box(group,dark,px,0.61,pz,0.7,1,0.7);
      box(group,0x57716a,px,1.14,pz,0.8,0.12,0.8);
      box(group,0x101720,px,0.95,pz+face*0.356,0.51,0.15,0.03);
      prop(px,0.66,pz,0.8,1.12,0.8);
    }
    function planter(cx,cz){
      box(group,0x908e83,cx,0.44,cz,2.4,0.66,1.15);
      box(group,0x385f42,cx,0.99,cz,2.24,0.48,1.04);
      for(let i=-1;i<=1;i++)box(group,0x527854,cx+i*0.72,1.23,cz,0.68,0.22,0.86);
      prop(cx,0.72,cz,2.4,1.24,1.15);
    }
    planter(2*x-px,pz);
    if(shape==="court"){
      for(const dz of [-3,3])planter(x+11.5,z+dz);
      box(group,water,x+11.5,0.26,z,5,0.28,4);
      for(const side of [-1,1]){
        box(group,0xbfb6a7,x+11.5+side*2.55,0.24,z,0.1,0.25,4.2);
        box(group,0xbfb6a7,x+11.5,0.24,z+side*2.05,5,0.25,0.1);
      }
    }
    if(shape==="ell")planter(x+12,z-6);
    for(let i=0;i<3;i++){
      const paper=box(group,i===1?0xc5aa8f:0xd1cebf,px+2+i*0.45,0.118,pz-face*(seed%7)*0.22,0.24,0.008,0.31);
      paper.rotation.y=seed+i;
    }
  }
}
