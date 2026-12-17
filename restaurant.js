import * as T from "three";
import { checkout, diningSet, hasRetail, prop } from "./retail.js";
import { surface, wood } from "./finishes.js";

const porcelain = new T.MeshStandardMaterial({color:0xf4f1e6,roughness:0.24});
const steel = new T.MeshStandardMaterial({color:0xacb6bb,metalness:0.46,roughness:0.36});
const warm = new T.MeshBasicMaterial({color:0xffdc9d});
const upholstery = [0x80332a,0x275950,0x294259].map(color=>
  new T.MeshStandardMaterial({color,roughness:.55}));
const oak = new T.MeshStandardMaterial({color:0x5d3522});
const linen = new T.MeshStandardMaterial({color:0xe6d5b0});
const cube = new T.BoxGeometry();
const cylinder = new T.CylinderGeometry(1,1,1,20);
const rim = new T.TorusGeometry(1,.16,8,24).rotateX(Math.PI/2);

export function restaurant({w,d,seed,doors},base,{model,box,block,wall,place,doorway,label,fixed}) {
  const y=base+.16, face=doors[0].face;
  const fabric=upholstery[seed%3];
  const accent=fabric.color.getHex();
  const batches=new Map();
  const transform=new T.Object3D();
  function item(geometry,material,x,h,z,sx,sy,sz) {
    const key=geometry.id+"/"+material.id;
    if(!batches.has(key)) batches.set(key,{geometry,material,matrices:[]});
    transform.position.set(x,h,z);
    transform.scale.set(sx,sy,sz);
    transform.updateMatrix();
    batches.get(key).matrices.push(transform.matrix.clone());
  }
  function round(material,x,h,z,r,height,depth=r,geometry=cylinder){
    item(geometry,material,x,h,z,r,height,depth);
  }
  const detail=(mat,x,h,z,sx,sy,sz)=>box(model,mat,x,y+h,z,sx,sy,sz);
  // The central spine stays public, including both exits and the lift.
  if(hasRetail())fixed(checkout(model,3.8,y,face*(d-3),face>0?0:Math.PI));
  else place("reception",3.8,y,face*(d-3),face*Math.PI/2);
  label(base?"UPSTAIRS DINING":"HOST   /   CHECK IN",3.8,y+2.5,face*(d-3),face<0?Math.PI:0);
  place("sofa",-3.6,y,face*(d-1.4),face>0?Math.PI:0);
  place("coffee",-3.6,y,face*(d-3));
  for (const s of [-1,1]) {
    label("DINING ROOM",7.82,y+2.85,s*7,-Math.PI/2);
    for (const edge of [4.8,9.2]) block(wood,8,y+1.8,s*edge,.36,3.6,.36);
    block(wood,8,y+3.12,s*7,.32,.78,4.5);
  }
  surface(detail(wood,(w+7.6)/2,-.02,0,w-8.4,.035,2*d-.84),wood);
  const columns=Math.max(1,Math.floor((w-8.4)/5));
  for(let i=0;i<columns;i++) {
    const x=8+(w-8.4)*(i+.5)/columns;
    for(const z of [-d+3.4,-4,4,d-3.4]) {
      if(hasRetail() && z!==-4){
        diningSet(model,x,y,z,z===4,fixed);
        round(steel,x,2.94,z,.022,1.46);
        round(warm,x,2.2,z,.34,.22);
        continue;
      }
      block(wood,x,y+.76,z,2.46,.1,1.2);
      item(cube,linen,x,.82,z,.46,.02,1.22);
      for(const side of [-1,1]){
        const seat=z+side*1.04;
        block(0x42271d,x,y+.22,seat,2.55,.44,.77);
        item(cube,fabric,x,.51,seat,2.58,.15,.79);
        block(accent,x,y+.86,z+side*1.36,2.58,.94,.18);
        item(cube,oak,x,1.35,z+side*1.36,2.62,.07,.2);
        for(let k=-5;k<=5;k++)
          item(cube,fabric,x+k*.23,.94,z+side*1.26,.213,.71,.09);
        round(steel,x+side*.75,.36,z,.1,.72);
        for(const dx of [-.69,.69]){
          round(porcelain,x+dx,.83,z+side*.34,.18,.035);
          item(cube,linen,x+dx+.26,.824,z+side*.34,.12,.023,.26);
          round(steel,x+dx-.26,.92,z+side*.21,.065,.21);
        }
      }
      round(steel,x,2.94,z,.022,1.46);
      round(warm,x,2.2,z,.34,.22);
      round(porcelain,x,.96,z,.09,.26);
      round(warm,x,1.11,z,.045,.08);
    }
  }
  // Service wing. The small rooms have their own doors off the hall,
  // with a preparation and storage area behind them in wide restaurants.
  const back=Math.max(-w+.4,-14);
  const width=-8-back;
  const divider=z=>wall(back+width/2,base,z,width,.18);
  for(const z of [0,4.4,8.8]) divider(z);
  wall(back,base,4.4,.2,8.8);
  for(const z of [2.2,6.6]) {
    doorway(-8,base,z,4.4,1.4);
    label("RESTROOM",-7.82,y+2.85,z,Math.PI/2);
    const tx=back+1.15;
    block(0xeeeae1,tx,y+.61,z-1.66,.7,1.04,.34);
    block(0xf7f5ef,tx,y+.23,z-1.13,.46,.46,.66);
    round(porcelain,tx,.47,z-1.13,.32,.12,.43);
    round(steel,tx,.54,z-1.13,.21,.01,.29);
    round(porcelain,tx,.55,z-1.13,.27,.24,.36,rim);
    block(wood,-10,y+.44,z+1.63,1.5,.88,.67);
    round(porcelain,-10,.93,z+1.6,.42,.14,.27);
    detail(steel,-10,1.09,z+1.86,.06,.34,.07);
    detail(0xa4c6d4,-10,1.74,z+2.08,1.26,1.05,.05);
  }
  const length=d-.4;
  doorway(-8,base,-length/2,length,1.9);
  label("KITCHEN",-7.82,y+2.85,-length/2,Math.PI/2);
  const end=-w+1.1;
  block(0x626c71,end,y+.48,-d/2,1.05,.96,d-2.4);
  detail(steel,end,1,-d/2,1.14,.08,d-2.4);
  if(hasRetail()){
    fixed(prop(model,"coffeeMaker",end,y+1.04,-2.2,Math.PI/2));
    fixed(prop(model,"oven",end,y+1.04,-7.7,Math.PI/2,.68));
  }
  for(const z of [-4,-5,-6]){
    detail(0x262b30,end,1.065,z,.9,.05,.96);
    for(const side of [-1,1]) round(steel,end+.23*side,1.1,z,.17,.035);
    detail(0x20252a,end+.54,.48,z,.04,.54,.82);
    detail(steel,end+.6,.82,z,.08,.06,.82);
  }
  block(0x8b969c,end,y+2.55,-5,1.38,.46,3.7);
  block(0x768086,end,y+3.2,-5,.82,.98,1.55);
  for(let x=end+1.7;x<-9.3;x+=1.55) {
    block(0xa3adae,x,y+1.18,-d+1.2,1.45,2.36,1.22);
    detail(0x263039,x+.48,1.28,-d+1.2+.65,.055,.94,.08);
  }
  for(let x=end+2.6;x<-10;x+=4){
    for (const z of [-d/2+3.5,-d/2-2.7]) {
      block(0x596268,x,y+.47,z,1.1,.94,2.65);
      detail(steel,x,.99,z,1.2,.1,2.74);
      detail(0xc58c52,x,1.06,z,.76,.05,1.1);
      for(let i=0;i<6;i++) round(porcelain,x,1.07+i*.04,z+.9,.21,.034);
    }
  }
  if(back>-w+.4) {
    for(let x=end;x<back-1;x+=3){
      block(wood,x,y+1,4,.8,2,6);
      for(const h of [.56,1.16,1.76]) detail(0xc39e6d,x,h,4,.94,.08,6);
    }
    wall((-w+.4+back)/2,base,8.8,w-.4+back,.18);
  }
  for(let x=-w+2;x<-9;x+=3.2) {
    block(accent,x,y+.46,d-1.6,2.9,.6,1.1);
    block(accent,x,y+1.03,d-1.99,2.9,1.06,.32);
    place("coffee",x,y,d-3);
  }
  for(const {geometry,material,matrices} of batches.values()){
    const group=new T.InstancedMesh(geometry,material,matrices.length);
    matrices.forEach((matrix,i)=>group.setMatrixAt(i,matrix));
    group.position.y=y;
    group.castShadow=group.receiveShadow=true;
    model.add(group);
  }
}
