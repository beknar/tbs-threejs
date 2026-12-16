import { cities } from "./cities.js";
import { cityStream } from "./city-stream.js";
import { facadeLight, groundLight, groundUV } from "./lightmaps.js";
import * as T from "three";
import { brick, paint, tile } from "./finishes.js";

import { collisions } from "./collision.js";
import { hash, stream } from "./city-plan.js";
import { uses } from "./lots.js";
import { box } from "./art.js";
import { Batch, facadeMaterial, inside, segments, sharedWallSpans, solid } from "./seattle-geometry.js";
import { streetPlan, seattleTraffic } from "./seattle-streets.js";
import { interior, local } from "./seattle-interior.js";

function mapPlan(data,{extent,label,district,landmark}) {
  const map=new Path2D(),parks=new Path2D(),water=new Path2D();
  const path=(p,line)=>line.forEach(([x,z],i)=>i?p.lineTo(x,z):p.moveTo(x,z));
  for(const [,line] of data.roads)path(map,line);
  for(const [,rings] of data.parks)for(const r of rings)path(parks,r);
  for(const rings of data.water)for(const r of rings)path(water,r);
  return {extent,label,tileAt:()=>({label:district}),draw(ctx,scale,large){
    ctx.fillStyle="#101f2d";ctx.fillRect(-extent,-extent,2*extent,2*extent);
    ctx.fillStyle="#245949";ctx.fill(parks,"evenodd");
    ctx.strokeStyle="#3c5260";ctx.lineWidth=7;ctx.stroke(map);
    ctx.fillStyle="#1b5476";ctx.fill(water,"evenodd");
    if(large && scale>1.5){
      ctx.fillStyle="#d0dfe8";ctx.font=10/scale+"px Arial";ctx.textAlign="center";
      const used=new Set();
      for(const [,line,name] of data.roads){
        if(!name)continue;
        const [x,z]=line[0],[u,v]=line.at(-1);
        const id=name+Math.floor(x/210)+"/"+Math.floor(z/210);
        if(used.has(id)||Math.hypot(x-u,z-v)*scale<100)continue;
        used.add(id);ctx.save();ctx.translate((x+u)/2,(z+v)/2);
        ctx.rotate(Math.atan2(v-z,u-x)+(u<x?Math.PI:0));ctx.fillText(name,0,0);ctx.restore();
      }
    }
    ctx.font="bold "+12/scale+"px Arial";ctx.fillStyle="#92f1b6";
    if(large && landmark)ctx.fillText(landmark,0,0);
  },drawIndoor(ctx,scale){
    if(scale>4 && data.indoor){
      ctx.strokeStyle="#afd3de";ctx.lineWidth=.18;
      for(const [,level,rings] of data.indoor)if(level.split(";").includes("0")){
        ctx.beginPath();for(const ring of rings){path(ctx,ring);ctx.closePath()}ctx.stroke();
      }
    }
  }};
}

function prepare(s){
  [s.x,s.z]=s.center;
  s.seed=hash(s.id);s.c=Math.cos(s.angle);s.sn=Math.sin(s.angle);
  s.pitch=s.height/s.floors;
  s.levels=Array.from({length:s.floors},(_,i)=>s.pitch*i);
  s.w=Math.max(...s.rings[0].map(([x])=>Math.abs(x-s.x)));
  s.d=Math.max(...s.rings[0].map(([,z])=>Math.abs(z-s.z)));
  s.name ||= uses[s.type]+" · "+s.id.slice(-4);
  s.doors=[];
  if(!s.door)return;
  const [i,t,nx,nz]=s.door,r=s.rings[0];
  const [x,z]=r[i],[u,v]=r[(i+1)%r.length];
  const px=x+(u-x)*t,pz=z+(v-z)*t;
  const width=Math.min(2.65,2*Math.min(t,1-t)*Math.hypot(x-u,z-v)-.1);
  const hit=solid(px,1.35,pz,width,2.7,.18,Math.atan2(-nx,nz),"door");
  const door={px,pz,nx,nz,width,hit,open:false,progress:0};
  s.doors.push(door);
  s.walk=[-3,0,3,0].map(a=>[px+nx*2.1+a*nz,pz+nz*2.1-a*nx]);
}
// Keep complex roofs triangulated with their courtyards. For rectangular
// footprints, fit a ridge to the long axis and slope the mapped roof faces.
function pitchedRoof(s,batch,h,color){
  const ring=s.rings[0];
  if(s.tower || s.rings.length!==1 || ring.length!==4 ||
     !["gabled","hipped","pyramidal"].includes(s.roof))return;
  let [a,b,c,d]=ring;
  const length=([x,z],[u,v])=>Math.hypot(x-u,z-v);
  if(length(a,b)<length(b,c))[a,b,c,d]=[b,c,d,a];
  const w=length(a,b),depth=length(b,c);
  if(depth<2 || Math.abs(length(a,c)-length(b,d))>.1*depth ||
     Math.abs(length(c,d)-w)>.1*w || Math.abs(length(d,a)-depth)>.1*depth)return;
  const mix=(p,q,t)=>p.map((v,i)=>v+(q[i]-v)*t);
  const left=mix(a,d,.5),right=mix(b,c,.5);
  const inset=s.roof==="gabled"?0:s.roof==="pyramidal"?.5:Math.min(.5,depth/(2*w));
  const rise=Math.min(4,depth*.27),tint=new T.Color(color);
  const peak=p=>[...p,rise];
  const l=peak(mix(left,right,inset)),r=peak(mix(right,left,inset));
  function face(...points){
    for(const [x,z,y=0] of points)batch.point(x,h+y,z,x/3,z/3,tint);
  }
  face(a,b,r);face(c,d,l);face(b,c,r);face(d,a,l);
  if(inset<.5){face(a,r,l);face(c,l,r)}
}
function shell(s,facades,roofs,props,sharedWalls,atlas){
  const floors=s.tower?.start??s.floors,height=floors*s.pitch;
  const style=/brick/.test(s.material)?3:/glass/.test(s.material)?2:s.height>70?2:s.seed%5;
  const batch=facades[style], masonry=facades[5+style%3];
  const tint=/^#[0-9a-f]{6}$/i.test(s.color)?s.color:[0xf5f5f5,0xe3d5bc,0xbccdd3,0xe0ded9][s.seed%4];
  const g=s.doors[0];
  function sharedEdge(ring,i,x,z,u,v,len,a,base,top,finish){
    if(atlas){
      const index=ring.lightOffset+i;
      finish.wallPatch(index,atlas,x,z,u,v,base,top);
      masonry.wallPatch(index,atlas,x,z,u,v,base,top);
    }
    const spans=sharedWalls.get(ring[i]);
    if(!spans)return false;
    // One opaque partition between buildings. Above the shorter roof keep
    // the original window scale and floor alignment of the exposed facade.
    for(const {lo,hi,shared} of spans){
      const mat=shared?masonry:finish;
      mat.wall(x,z,u,v,lo,hi,(hi-lo)/s.pitch,tint,(lo-base)/s.pitch);
    }
    props.push(solid((x+u)/2,(base+top)/2,(z+v)/2,len+.025,top-base,.21,a));
    return true;
  }
  s.rings.forEach((ring,n)=>segments(ring,(x,z,u,v,len,a,i)=>{
    if(sharedEdge(ring,i,x,z,u,v,len,a,0,height,batch))return;
    const panel=(x,z,u,v,y,h,levels)=>{
      const w=Math.hypot(u-x,v-z);
      if(w<.002)return;
      if(y===0 && g && w>2 && h>=3){
        const top=Math.min(s.pitch-.32,3.25), sill=[2,5,6,7].includes(s.type)?.32:.72;
        const span=(lo,hi,mat,color=tint)=>mat.wall(x,z,u,v,lo,hi,1,color);
        span(0,sill,masonry);
        span(top,s.pitch,masonry);
        if(levels>1)batch.wall(x,z,u,v,s.pitch,h,levels-1,tint);
        const count=Math.ceil(w/2.75);
        // End each pane at the frame edges so no glass and metal share depth.
        const strip=(batch,l,r,color)=>batch.wall(x+(u-x)*l,z+(v-z)*l,
          x+(u-x)*r,z+(v-z)*r,sill,top,1,color);
        let edge=0;
        for(let k=0;k<=count;k++){
          const l=Math.max(0,k/count-.065/w),r=Math.min(1,k/count+.065/w);
          if(l>edge)strip(facades[8],edge,l,0xc2e6ee);
          strip(facades[9],l,r,0x283a42);
          edge=r;
        }
      }else batch.wall(x,z,u,v,y,y+h,levels,tint);
      props.push(solid((x+u)/2,y+h/2,(z+v)/2,w+.025,h,.21,a));
    };
    if(!n && g && i===s.door[0]){
      const dx=Math.cos(a)*g.width/2,dz=Math.sin(a)*g.width/2;
      panel(x,z,g.px-dx,g.pz-dz,0,height,floors);
      panel(g.px+dx,g.pz+dz,u,v,0,height,floors);
      panel(g.px-dx,g.pz-dz,g.px+dx,g.pz+dz,2.68,height-2.68,Math.max(1,floors-1));
      props.push(g.hit);
    }else panel(x,z,u,v,0,height,floors);
  },true));
  const roofColor=/^#[0-9a-f]{6}$/i.test(s.roofColor)?s.roofColor:
    [0x727c81,0x716b64,0x59656a,0x93745f][s.seed%4];
  roofs.plane(s.rings,height,roofColor);
  pitchedRoof(s,roofs,height,roofColor);
  if(s.tower){
    for(const r of s.tower.rings)segments(r,(x,z,u,v,length,angle,i)=>{
      if(sharedEdge(r,i,x,z,u,v,length,angle,height,s.height,facades[2]))return;
      facades[2].wall(x,z,u,v,height,s.height,s.floors-floors,tint);
      props.push(solid((x+u)/2,(height+s.height)/2,(z+v)/2,length+.025,s.height-height,.21,angle));
    },true);
    roofs.plane(s.tower.rings,s.height,0x666f75);
  }
}

const doorGlass=new T.MeshStandardMaterial({color:0x789eaa,transparent:true,opacity:.55});
function storefront(scene,s){
  const g=s.doors[0],group=new T.Group();
  group.position.set(g.px,0,g.pz);group.rotation.y=Math.atan2(g.nx,g.nz);
  const canvas=document.createElement("canvas");canvas.width=512;canvas.height=96;
  const ctx=canvas.getContext("2d");
  ctx.fillStyle=["#173043","#2b3838","#743929","#49323b"][s.seed%4];ctx.fillRect(0,0,512,96);
  ctx.font="bold 39px Arial";ctx.textAlign="center";ctx.fillStyle="#fff5dc";
  ctx.fillText(s.name,256,43,490);ctx.font="bold 24px Arial";ctx.fillStyle="#82ffdc";
  ctx.fillText(uses[s.type].toUpperCase()+"    /    ↓  ENTRANCE",256,80);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  const sign=new T.Mesh(new T.PlaneGeometry(4.8,.88),new T.MeshBasicMaterial({map}));
  sign.position.set(0,3.12,.17);group.add(sign);
  box(group,0x283741,0,2.69,.38,g.width+.6,.12,.95);
  const leaves=[-1,1].map(side=>{
    const leaf=new T.Group();group.add(leaf);
    box(leaf,doorGlass,0,1.34,0,g.width/2,2.68,.09);
    box(leaf,0x284152,0,.23,0,g.width/2,.4,.14);
    for(const edge of [-1,1])box(leaf,0x283533,edge*g.width/4,1.35,0,.065,2.7,.13);
    box(leaf,0x7afcde,-side*g.width*.19,1.31,.09,.06,.6,.08);
    return {leaf,side};
  });
  scene.add(group);
  return {update(){
    for(const {leaf,side} of leaves)leaf.position.x=side*g.width*(.25+.51*g.progress);
  },dispose(){group.removeFromParent();sign.geometry.dispose();map.dispose();sign.material.dispose()}};
}

export async function mappedCity(scene,cityId){
  const maps=import.meta.glob("./cities/*/map.json",{query:"?raw",import:"default"});
  const [source,lighting,atlas]=await Promise.all([
    maps["./cities/"+cityId+"/map.json"](),groundLight(cityId,cities[cityId].extent),facadeLight(cityId)
  ]);
  const {district,landmark}=cities[cityId];
  const data=JSON.parse(source),sites=data.sites,plan=mapPlan(data,cities[cityId]);
  const download=document.getElementById("mapData");
  download.href=URL.createObjectURL(new Blob([source],{type:"application/json"}));
  download.hidden=false;
  const props=[],pavement=new Map();
  function cell(x,z){
    const key=Math.floor(x/180)+","+Math.floor(z/180);
    if(!pavement.has(key))pavement.set(key,new Batch());
    return pavement.get(key);
  }
  const ground={
    plane(rings,...args){cell(...rings[0][0]).plane(rings,...args)},
    ribbon(x,z,...args){cell(x,z).ribbon(x,z,...args)}
  };
  const staticScene=new T.Group();
  const lights=streetPlan(data,ground,props,staticScene);
  const vehicles=seattleTraffic(scene,data,lights);
  const canvas=document.createElement("canvas");canvas.width=canvas.height=256;
  const brush=canvas.getContext("2d"),random=stream("Seattle pavement");
  brush.fillStyle="#efefef";brush.fillRect(0,0,256,256);
  for(let i=0;i<23000;i++){
    brush.fillStyle=i%2?"#3f3f3f44":"#ffffff88";
    brush.fillRect(random()*256,random()*256,1.6,1.6);
  }
  const map=new T.CanvasTexture(canvas);
  map.wrapS=map.wrapT=T.RepeatWrapping;map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  const flat=new T.MeshStandardMaterial({map,vertexColors:true,side:T.DoubleSide,roughness:.68});
  const paving=document.createElement("canvas");paving.width=paving.height=256;
  const pen=paving.getContext("2d");
  pen.drawImage(canvas,0,0);pen.fillStyle="#888888";
  for(const i of [0,128]){pen.fillRect(i,0,2,256);pen.fillRect(0,i,256,2)}
  const slabs=map.clone();slabs.source=new T.TextureSource(paving);slabs.repeat.set(550,550);slabs.needsUpdate=true;
  const sidewalk=box(scene,new T.MeshStandardMaterial({map:slabs,color:0xb4b1aa}),0,-.055,0,2*plan.extent+50,.1,2*plan.extent+50);
  lighting?.mesh(sidewalk);
  const materials=[brick,paint,tile].map(base=>{
    const mat=base.clone();mat.side=T.DoubleSide;return mat;
  });
  materials.push(new T.MeshStandardMaterial({color:0xaed0d9,side:T.DoubleSide,transparent:true,opacity:.19,depthWrite:false,roughness:.13}),
    new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true}));
  const surface=[...Array.from({length:5},(_,i)=>facadeMaterial(i)),...materials,flat];
  for(const mat of surface.slice(0,8)){
    mat.lightMap=atlas;
    mat.lightMapIntensity=1.05;
  }
  const pavementMaterial=lighting?.material(flat) ?? flat;
  for(const batch of pavement.values()){
    const streets=new T.Mesh(groundUV(batch.geometry(),plan.extent),pavementMaterial);
    streets.receiveShadow=true;staticScene.add(streets);
  }
  pavement.clear();
  // Convert one neighbourhood at a time to bound temporary memory and allow frustum culling.
  const blocks=new Map();
  let nextPatch=0;
  for(const s of sites){
    prepare(s);
    // Match Blender's source order before regrouping sites for frustum culling.
    for(const ring of [...s.rings,...(s.tower?.rings??[])]){
      ring.lightOffset=nextPatch;
      nextPatch+=ring.length;
    }
    const key=Math.floor(s.x/160)+","+Math.floor(s.z/160);
    if(!blocks.has(key))blocks.set(key,[]);
    blocks.get(key).push(s);
  }
  const sharedWalls=sharedWallSpans(sites);
  for(const block of blocks.values()){
    const batches=surface.map(()=>new Batch());
    for(const s of block)shell(s,batches,batches[10],props,sharedWalls,atlas);
    batches.forEach((b,i)=>{
      if(!b.a.length)return;
      const mesh=new T.Mesh(b.geometry(),surface[i]);
      mesh.receiveShadow=true;mesh.castShadow=i!==8;staticScene.add(mesh);
    });
  }
  const streamArea=cityStream(scene,staticScene,sites);
  const dynamic=[];
  const physics=collisions({sites:[]},dynamic,props);
  const active=new Set(),nearby=new Set();
  let ride=null,nearest=null,current=null;
  const contains=(s,p)=>Math.abs(s.x-p.x)<=s.w && Math.abs(s.z-p.z)<=s.d && inside(s.rings,p.x,p.z);
  const locate=p=>streamArea.local(p).find(s=>contains(s,p));
  const levelAt=(s,y)=>T.MathUtils.clamp(Math.floor((y+.12)/s.pitch),0,s.floors-1);
  function update(p,dt,use){
    nearest=null;let min=3.3;
    dynamic.length=0;
    dynamic.push(...vehicles.cars);
    streamArea.update(p);
    if(ride){
      ride.t=Math.min(1,ride.t+dt/ride.duration);
      p.y=T.MathUtils.lerp(ride.from,ride.to,T.MathUtils.smoothstep(ride.t,0,1));
      if(ride.t===1)ride=null;
    }
    current=ride?.site??locate(p);
    // Include departing storefronts and interiors for one last disposal pass.
    for(const s of new Set([...streamArea.local(p),...active,...nearby])){
      const g=s.doors[0];if(!g)continue;
      const dist=Math.hypot(p.x-g.px,p.z-g.pz);
      if(dist<min && p.y<2.5){nearest=s;min=dist}
      if(dist<85 && p.y<12){
        if(!s.front){s.front=storefront(scene,s);nearby.add(s)}
        g.progress=T.MathUtils.clamp(g.progress+(g.open?1:-1)*dt*3,0,1);
        g.hit.disabled=g.progress>.88;s.front.update();
      }else if(nearby.delete(s)){s.front.dispose();s.front=null}
      const facadeDistance=Math.max(Math.abs(p.x-s.x)-s.w,Math.abs(p.z-s.z)-s.d);
      if(s!==current && (facadeDistance>42 || p.y>12)){
        if(active.delete(s)){s.room.dispose();s.room=null}
        continue;
      }
      const level=ride?.site===s?ride.start:s===current?levelAt(s,p.y):0;
      if(s.room?.level!==level){
        s.room?.dispose();s.room=interior(scene,s,level);active.add(s);
      }
      const room=s.room,[x,z]=local(s,p);
      room.showDetails(x,z);
      if(facadeDistance>6)continue;
      if(!room.lift && ride?.site===s){
        room.group.position.y=p.y-.07;
        continue;
      }
      if(room.lift){
        const [a,b]=s.core;
        const open=!ride && Math.abs(x-a)<1.64 && z-b>=-4.5 && z-b<1.7;
        s.open=T.MathUtils.clamp((s.open??0)+(open?1:-1)*dt*2.5,0,1);
        room.lift(s.open);
        room.group.position.y=ride?.site===s?p.y-.07:s.levels[level];
        if(ride?.site===s)continue;
      }
      for(const door of room.doors){
        const open=Math.abs(door.x-x)<2.2 && Math.abs(door.z-z)<1.6;
        door.panel.position.z=T.MathUtils.damp(door.panel.position.z,door.z+(open?1.64:0),11,dt);
        door.hit.disabled=door.panel.position.z-door.z>1.22;
      }
      for(const item of room.items)dynamic.push(item);
    }
    if(use && nearest){
      const door=nearest.doors[0];
      if(!door.open || min>1.65)door.open=!door.open;
    }
  }
  const manager={sites,update,localSites:streamArea.local,
    get riding(){return !!ride},
    reset(){ride=null;current=nearest=null},
    floor(p,support=p.y){
      const s=locate(p);return s?s.levels[levelAt(s,support)]+.07:0;
    },
    cabin(p){
      if(ride || !current || current.floors<2)return;
      const s=current,[x,z]=local(s,p),[a,b]=s.core??[0,0];
      if(Math.abs(x-a)>1.23 || Math.abs(z-b)>1.14)return;
      const start=levelAt(s,p.y);
      return {name:s.name,levels:s.levels,current:start,go(target){
        if(target===start || s.levels[target]===undefined)return;
        const to=s.levels[target]+.07;
        ride={site:s,start,target,from:p.y,to,t:0,duration:1.25+Math.abs(to-p.y)/9};
      }};
    },
    hint(p){
      if(ride)return "LIFT · "+(ride.target+1);
      if(nearest)return nearest.name+" · E / RB "+(nearest.doors[0].open?"CLOSE":"OPEN");
      if(this.cabin(p))return "LIFT · E / RB CHOOSE FLOOR";
      if(current?.core){
        const [x,z]=local(current,p),[a,b]=current.core;
        if(Math.hypot(x-a,z-b)<5)return "LIFT · STEP INSIDE";
      }
      if(current)return current.name+" · "+(levelAt(current,p.y)+1)+" / "+current.floors;
      return (landmark && Math.hypot(p.x,p.z)<60 ? landmark : district).toUpperCase();
    }};
  // Reuse the static map around the player. Replaying thousands of paths
  // into the HUD every frame competes with the lighting passes on large maps.
  const radarTile=document.createElement("canvas");
  radarTile.width=radarTile.height=640;
  let radarX=Infinity,radarZ=Infinity;
  return {plan,sites:manager,vehicles,...physics,update(){},
    radar(ctx,p){
      if(Math.max(Math.abs(p.x-radarX),Math.abs(p.z-radarZ))>16){
        radarX=p.x;radarZ=p.z;
        const pen=radarTile.getContext("2d");
        pen.resetTransform();
        pen.clearRect(0,0,640,640);
        pen.setTransform(5,0,0,5,320-5*radarX,320-5*radarZ);
        plan.draw(pen,5,false);
      }
      ctx.drawImage(radarTile,5*(radarX-p.x)-320,5*(radarZ-p.z)-320);
      ctx.save();ctx.scale(5,5);ctx.translate(-p.x,-p.z);
      ctx.fillStyle="#68ffdb";
      for(const s of nearby)for(const g of s.doors)ctx.fillRect(g.px-1.35,g.pz-.9,2.7,1.8);
      ctx.restore();
    }};
}
