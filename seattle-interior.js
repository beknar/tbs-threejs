import { merchandise } from "./merchandise.js";
import { department } from "./department.js";
import { checkout, diningSet, hasRetail, prop } from "./retail.js";
import { decor } from "./decor-materials.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import * as T from "three";
import { furniture } from "./kit.js";
import { box } from "./art.js";
import { surface, wood, brick, paint, tile } from "./finishes.js";
import { elevator } from "./elevator.js";
import { Batch, solid, inside } from "./seattle-geometry.js";

export function local(s,p){
  const dx=p.x-s.x,dz=p.z-s.z;
  return [dx*s.c+dz*s.sn,dz*s.c-dx*s.sn];
}
export function world(s,x,z){
  return [s.x+x*s.c-z*s.sn,s.z+x*s.sn+z*s.c];
}
const light=new T.MeshBasicMaterial({color:0xffedbf});
const yellow=new T.MeshStandardMaterial({color:0xd9ad67});
const stone=tile.clone(),boards=wood.clone();
for(const mat of [stone,boards])mat.side=T.DoubleSide;

// Merge only static, individually UV-mapped wall sections in the same area.
// The original collision boxes and sliding panels remain independent.
function batchWalls(root,doors){
  const movable=new Set(doors.map(d=>d.panel)), batches=new Map();
  for(const mesh of root.children){
    if(!mesh.geometry?.userData.roomSurface || movable.has(mesh))continue;
    const key=[mesh.material.id,Math.floor(mesh.position.x/24),Math.floor(mesh.position.z/24)].join("/");
    if(!batches.has(key))batches.set(key,[]);
    batches.get(key).push(mesh);
  }
  for(const meshes of batches.values()){
    if(meshes.length<2)continue;
    const geometry=mergeGeometries(meshes.map(m=>{
      m.updateMatrix();
      return m.geometry.applyMatrix4(m.matrix);
    }));
    geometry.userData.roomSurface=true;
    const merged=new T.Mesh(geometry,meshes[0].material);
    merged.castShadow=merged.receiveShadow=true;
    root.add(merged);
    for(const m of meshes){root.remove(m);m.geometry.dispose()}
  }
}

// Only the occupied storey and nearby ground floors are resident.
export function interior(scene,s,level){
  const base=s.levels[level],h=s.pitch,root=new T.Group(),items=[],doors=[];
  let group=root;
  const details=[];
  function detailGroup(x,z){
    group=new T.Group();
    root.add(group);
    details.push({x,z,group});
  }
  const kind=level && s.type===2?0:s.type;
  const home=[1,8,9].includes(kind), dining=kind===2;
  const plan=new Batch();
  const storey=s.tower && level>=s.tower.start?s.tower:s;
  const rings=storey.rings.map(r=>r.map(([x,z])=>local(s,{x,z})));
  plan.plane(rings,0,0xffffff);
  const floor=new T.Mesh(plan.geometry(),home || dining?boards:stone);
  floor.position.y=.067;
  floor.receiveShadow=true;
  const roof=new T.Mesh(floor.geometry,stone);
  roof.position.y=h-.065;
  group.add(floor,roof);
  group.position.set(s.x,base,s.z);
  group.rotation.y=-s.angle;
  scene.add(group);
  function obstacle(x,y,z,w,height,d,angle=0){
    const [px,pz]=world(s,x,z);
    const hit=solid(px,base+y,pz,w,height,d,s.angle+angle,"room");
    items.push(hit);return hit;
  }
  function block(mat,x,y,z,w,height,d){
    const mesh=box(group,mat,x,y,z,w,height,d);
    if(mat.userData?.meters)surface(mesh,mat);
    obstacle(x,y,z,w,height,d);
    return mesh;
  }
  function place(name,x,z,angle=0,scale=1,y=.08){
    const obj=furniture(name);
    obj.scale.setScalar(scale);obj.rotation.y=angle;
    obj.position.set(x,y,z);
    fixed(obj);
    group.add(obj);
  }
  function fixed(obj){
    // Do not include the rotated building transform in a local obstacle.
    const parent=obj.parent;
    if(parent)parent.remove(obj);
    const b=new T.Box3().setFromObject(obj);
    const size=b.getSize(new T.Vector3()),mid=b.getCenter(new T.Vector3());
    obstacle(mid.x,mid.y,mid.z,size.x,size.y,size.z);
    if(parent)parent.add(obj);
  }
  function booth(x,z) {
    block(wood,x,.79,z,2.6,.12,1.22);
    block(0x31252a,x,.4,z,.6,.73,.61);
    for(const side of [-1,1]){
      block(decor(0x783935,"cloth"),x,.37,z+side*1.05,2.6,.6,.73);
      block(decor(0x783935,"cloth"),x,.94,z+side*1.4,2.6,.78,.14);
      for(const dx of [-.69,.69])box(group,0xf5eada,x+dx,.866,z+side*.29,.37,.025,.36);
    }
    box(group,light,x,h-.72,z,1.3,.25,.35);
  }
  let stock=s.seed+level*7;
  function display(x,z,width,depth){
    const rack=department(group,stock,x,.07,z,width,depth);
    stock+=rack.children.length;
    obstacle(x,1.11,z,width,2.08,depth);
  }
  function furnish(x,z,side,i){
    const style=(i+level+s.seed)%3;
    if(home && (kind!==1 || level)){
      block(wood,x,.32,z-1.5,2.25,.48,2.9);
      block(decor(0xf0e8d7,"cloth"),x,.65,z-1.5,2.22,.25,2.88);
      block(decor(0xffffee,"cloth"),x,.85,z-2.45,1.9,.18,.52);
      block(decor(0x335064,"cloth"),x,.81,z-.66,2.24,.08,1.12);
      place("sofa",x,z+2.3,Math.PI);
      place("coffee",x,z+.87);
    }else if(dining){
      if(i===1){
        for(const a of [-1,1]){
          if(hasRetail() && a===1){
            fixed(prop(group,"sink",x,.07,z+2.5,Math.PI));
            continue;
          }
          block(0x687786,x, .55,z+2.5*a,5,1,1.07);
          block(0xb3c2c6,x,1.08,z+2.5*a,5.1,.08,1.15);
        }
        for(const k of [-1,0,1])box(group,0x21242a,x+k,1.14,z-2.5,.82,.05,.82);
        if(hasRetail()){
          fixed(prop(group,"coffeeMaker",x-1.94,1.12,z-2.5));
          fixed(prop(group,"oven",x+1.94,1.12,z-2.5,0,.68));
        }
        block(0x76818a,x,2.4,z-2.5,3.6,.5,1.16);
      }else if(i===2){
        block(wood,x,.5,z-2.7,3,.86,.62);
        box(group,0xabc5cb,x,1.64,z-3.28,2.8,1.06,.04);
        for(const dx of [-1,1]){
          block(0xfafafa,x+dx,.31,z+2,.64,.48,.98);
          block(0xfafafa,x+dx,.65,z+2.55,.64,1.14,.24);
          block(0xf1efee,x+dx,1,z-2.7,.84,.18,.56);
        }
        block(paint,x,1.2,z+1.9,.1,2.4,2.58);
      }else if(hasRetail() && (i===0 || style!==2)){
        diningSet(group,x,.07,z,style===1,fixed);
        box(group,light,x,h-.72,z,1.3,.25,.35);
      }else booth(x,z);
    }else if([5,6,7,10].includes(kind)){
      for(const a of [-1,1]){
        const row=z+a*2;
        if(hasRetail() && kind!==10 && i===0 && a===1){
          fixed(checkout(group,x-.6,.07,row,Math.PI));
          fixed(prop(group,"vending",x+1.55,.07,row,Math.PI));
          continue;
        }
        if(kind===5){display(x,row,4.85,.86);continue}
        block(0x383c46,x,1.07,row,4.8,2,.36);
        for(let j=0;j<3;j++){
          block(wood,x,.31+j*.67,row,4.85,.07,.86);
          merchandise(group,kind,s.seed+style+j,x,.345+j*.67,row,4.85,.86);
        }
      }
    }else if((kind===4 || kind===1) && !level){
      place("reception",x,z-1.6,Math.PI/2);
      place("sofa",x,z+2.36,Math.PI);
      place("coffee",x,z+.96);
    }else {
      for(const a of [-1,1]){
        place("desk",x,z+1.72*a,0,.88);
        place("monitor",x,z+1.72*a,0,.88,.8);
        place("chair",x+1.44*side,z+1.72*a,side*Math.PI/2);
      }
    }
    if(style===1 && !dining)place("console",x+side*2.75,z,-side*Math.PI/2);
    else place("plant",x+side*2.48,z+2.84,0,.7);
  }
  for(const [i,[x,z,side]] of storey.rooms.entries()){
    const finish=dining?brick:paint;
    for(const end of [-1,1]){
      block(finish,x,h/2,z+end*3.52,6.55,h,.15);
      block(finish,x-side*3.2,h/2,z+end*2.15,.16,h,2.72);
    }
    block(finish,x+side*3.2,h/2,z,.16,h,7);
    block(wood,x-side*3.2,(h+2.45)/2,z,.22,h-2.45,1.58);
    const panel=block(wood,x-side*3.2,1.25,z,.09,2.39,1.6);
    doors.push({panel,hit:items.at(-1),x:panel.position.x,z});
    box(group,light,x,h-.15,z,2,.09,.54);
    detailGroup(x,z);
    furnish(x,z,side,i);
    group=root;
  }
  batchWalls(root,doors);
  let lift;
  if(s.core){
    const [x,z]=s.core;
    const shaft=new T.Group();shaft.position.set(x-4,.08,z);
    group.add(shaft);
    const move=elevator(shaft,box,[0]);
    for(const side of [-1,1]){
      block(paint,x+side*1.72,h/2,z,.18,h,3.59);
      obstacle(x+side*1.45,1.5,z-1.78,.72,3,.27);
    }
    block(paint,x,h/2,z+1.59,3.44,h,.16);
    const gate=obstacle(x,1.5,z-1.77,2.22,3,.18);
    lift=open=>{gate.disabled=open>.92;move(0,[open])};
    lift(0);
  }
  function rack(x,z,i){
    if(hasRetail() && i===1 && kind===5){
      fixed(checkout(group,x,.07,z,0,true));
      return;
    }
    if(kind===5){display(x,z,1.92,.92);return}
    if(hasRetail() && i===0 && (kind===6 || kind===7)){
      // Compact stores retain a full row of merchandise on the checkout.
      const counter=checkout(group,x,.07,z,0,true);
      merchandise(counter,kind,s.seed,-.56,1.099,0,.92,.72).scale.x=.59;
      fixed(counter);
      return;
    }
    block(wood,x,.9,z,1.84,1.62,.4);
    for(const [j,y] of [.4,1,1.6].entries()){
      block(0xc6a077,x,y,z,1.92,.09,.92);
      merchandise(group,kind,s.seed+i+j,x,y+.045,z,1.92,.92);
    }
  }
  // Small storefronts may have no generated rooms. Leave the entry and lift clear.
  if(!level && [5,6,7].includes(kind) && !storey.rooms.length && !storey.fixtures?.length){
    const [dx,dz]=local(s,{x:s.doors[0].px,z:s.doors[0].pz});
    const [cx,cz]=s.core??[0,0];
    const margin=s.core?3.7:s.floors>1?2:0;
    const fits=(x,z)=>Math.hypot(x-dx,z-dz)>2.2 && Math.hypot(x-cx,z-cz)>margin &&
      [-1.1,0,1.1].every(a=>[-.59,0,.59].every(b=>inside(rings,x+a,z+b)));
    const spots=rings[0].flatMap(([x,z])=>[.8,.6,.4,0].map(f=>[x*f,z*f]));
    for(let x=-3;x<=3;x+=.2)for(let z=-3;z<=3;z+=.2)spots.push([x,z]);
    const spot=spots.filter(([x,z])=>fits(x,z)).sort(([x,z],[u,v])=>
      Math.hypot(u-dx,v-dz)-Math.hypot(x-dx,z-dz))[0];
    if(spot)rack(...spot,0);
  }
  for(const [i,[x,z]] of (storey.fixtures??[]).entries()){
    detailGroup(x,z);
    if([5,6,7,10].includes(kind))rack(x,z,i);
    else if(i===0 && !dining)place("console",x,z,0,.91);
    else if(home)place(i%2?"coffee":"sofa",x,z,0,.8);
    else if(dining && hasRetail() && i===0){
      const bar=checkout(group,x,.07,z,0,true);
      prop(bar,"coffeeMaker",-.52,1.099,0,0,.8);
      fixed(bar);
    }else if(dining){
      block(wood,x,.54,z,1.8,.96,.86);
      block(0xcdbea3,x,1.06,z,1.96,.09,1);
      place("plant",x+.53,z,0,.38,1.11);
    }else{
      place("desk",x,z,0,.55);
      place("monitor",x,z,0,.55,.53);
    }
    box(group,light,x,h-.11,z,1.58,.06,.3);
    group=root;
  }
  if(!s.core && s.floors>1){
    // Compact buildings use a floor selection landing instead of a full cab.
    box(group,0x36d4c2,0,.084,0,1.48,.024,1.48);
    box(group,light,0,h-.15,0,1.4,.09,.54);
  }
  if(s.radius>4)box(group,yellow,0,h-.13,-3,.9,.12,.9);
  return {items,level,group,lift,doors,showDetails(x,z){
    // A single footprint can span several blocks. Keep the nearby windows
    // furnished without drawing furniture on the far side in every pass.
    for(const d of details)d.group.visible=(x-d.x)**2+(z-d.z)**2<52**2;
  },dispose(){
    group.removeFromParent();
    floor.geometry.dispose();
    group.traverse(m=>{if(m.geometry?.userData.roomSurface)m.geometry.dispose()});
  }};
}
