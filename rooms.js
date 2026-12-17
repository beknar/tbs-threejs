import { merchandise } from "./merchandise.js";
import { department } from "./department.js";
import { checkout, hasRetail } from "./retail.js";
import { decor } from "./decor-materials.js";
import * as T from "three";

import { furniture } from "./kit.js";
import { surface, paint, wood, brick, tile } from "./finishes.js";
import { restaurant } from "./restaurant.js";

export function floorPlan(site, box, label) {
  const {type,w,wings,levels,d}=site;
  const model = new T.Group(), solids = [], entries = [];
  const suites = [1,8,9].includes(type);
  const shops = [5,6,7,10].includes(type);
  const trim = suites ? 0x65452e : 0x263e4a;
  function fixed(obj) {
    solids.push({layer:"room",box:new T.Box3().setFromObject(obj)});
  }
  function block(mat,x,y,z,w,h,d) {
    const mesh = box(model,mat,x,y,z,w,h,d);
    if (mat.userData?.meters) surface(mesh,mat);
    fixed(mesh);
  }
  function place(name,x,y,z,angle=0,scale=1) {
    const item = furniture(name);
    item.position.set(x,y,z);
    item.rotation.y = angle;
    item.scale.multiplyScalar(scale);
    model.add(item);
    fixed(item);
  }
  function wall(x,y,z,w,d) {
    block(type===2 ? brick : paint,x,y+2,z,w,4,d);
    box(model,trim,x,y+0.23,z,w+0.04,0.2,d+0.04);
    surface(box(model,wood,x,y+0.75,z,w+0.02,0.85,d+0.02),wood);
    box(model,trim,x,y+1.19,z,w+0.05,0.04,d+0.05);
  }
  function doorway(x,base,z,span,gap) {
        const length=(span-gap)/2;
        for (const side of [-1,1]) {
          wall(x,base,z+side*(gap+length)/2,0.22,length);
          box(model,trim,x,base+1.4,z+side*gap/2,0.32,2.6,0.09);
        }
        block(paint,x,base+3.3,z,0.22,1.4,gap);
        box(model,trim,x,base+2.61,z,0.32,0.12,gap+0.14);
        const door = new T.Group();
        door.position.set(x,base+0.12,z);
        surface(box(door,wood,0,1.23,0,0.085,2.46,gap),wood);
        box(door,0xc8aa75,0,1,gap*0.35,0.18,0.36,0.055);
        model.add(door);
        entries.push({x,z,base,gap,index:model.children.length-1,
          box:new T.Box3().setFromObject(door)});
  }
  let stock=site.seed;
  for (const base of levels) {
    const y=base+0.16;
    if(type===2){
      restaurant(site,base,{model,box,block,wall,place,doorway,label,fixed});
      continue;
    }
    const privateRooms = suites && (base>0 || type!==1);
    for (const [s,start,end] of wings) {
      const count = end-start<20 ? 1 : shops && type!==6 ? 1 : Math.ceil((end-start)/18);
      const span = (end-start-0.8)/count;
      const x=s*8;
      for (let i=0;i<count;i++) {
        const z=start+0.4+span*(i+0.5);
        if (i) wall((x+s*(w-0.4))/2,base,z-span/2,w-0.4-Math.abs(x),0.2);
        doorway(x,base,z,span,shops?3.2:1.8);
        const finish = privateRooms ? wood : tile;
        surface(box(model,finish,(x+s*(w-0.4))/2,y-0.02,z,
          w-0.52-Math.abs(x),0.035,span-0.16),finish);
        const cx=s*(w+8)/2;
        if (privateRooms && span>10) {
          block(wood,cx,y+0.2,z-3,2.4,0.4,2.9);
          block(decor(0xd2cbbb,"cloth"),cx,y+0.54,z-3,2.32,0.28,2.85);
          block(decor(0xf7f4e9,"cloth"),cx,y+0.76,z-4,1.9,0.17,0.52);
          block(decor(0x345562,"cloth"),cx,y+0.71,z-2.1,2.35,0.09,0.8);
          place("sofa",cx,y,z+3.5);
          place("coffee",cx,y,z+1.6);
          block(wood,s*9.4,y+1.17,z-4,1.1,2.34,2.3);
        } else if(type===10) {
          for(let row=-span/2+2;row<span/2-1;row+=3.6) {
            if(Math.abs(row)<2.4)continue;
            const width=w-11;
            block(trim,cx,y+1.38,z+row,width,2.76,.4);
            for(const h of [.12,1.36]){
              block(0xb76125,cx,y+h,z+row,width,.12,1.5);
              for(let i=1;i<width-.5;i+=1.65)
                block(0xb39268,cx-width/2+i,y+h+.51,z+row,1.36,.9,1.24);
            }
          }
        } else if (shops) {
          for (let row=-span/2+3;row<span/2-1;row+=4) {
            if (Math.abs(row)<2) continue;
            if(type===5){
              const rack=department(model,stock,cx,y,z+row,5.6,.9);
              stock+=rack.children.length;
              fixed(rack);
              continue;
            }
            block(trim,cx,y+0.68,z+row,5.4,1.36,0.4);
            for (const [tier,h] of [0.42,0.9,1.38].entries()) {
              block(wood,cx,y+h,z+row,5.6,0.06,0.9);
              merchandise(model,type,site.seed+base+tier+Math.round(row),cx,y+h+.03,z+row,5.6,.9);
            }
          }
          if(!hasRetail())place("reception",s*10,y,z+3.5,Math.PI/2);
        } else if (type===0 && i===1) {
          for (const dz of [0]) {
            place("table",cx,y,z+dz);
            for (const offset of [-1,1]) for (const side of [-1,1])
              place("chair",cx+offset,y,z+dz+side*1.8,side<0?Math.PI:0);
          }
        } else if (suites || (type===4 && !base)) {
          place("reception",cx,y,z-4);
          place("sofa",cx,y,z+4);
          place("coffee",cx,y,z+2);
        } else {
          for (const dz of span>12?[-4,4]:[0]) {
            place("desk",cx,y,z+dz);
            place("monitor",cx,y+0.8,z+dz);
            place("chair",cx+s*1.6,y,z+dz,s*Math.PI/2);
          }
          if (type===3) block(trim,s*(w-1.4),y+1,z,0.8,2,4);
        }
      }
    }
    // Keep the checkout in the lobby, outside the shelf rows and door swings.
    const retail=shops && type!==10 && hasRetail();
    if(retail)fixed(checkout(model,-4,y,d-4,Math.PI));
    if (!base) {
      if(!retail)place("reception",-4,y,d-4,Math.PI/2);
      place("console",4,y,d-1.1,Math.PI);
    }
  }
  return {model,solids,entries};
}
