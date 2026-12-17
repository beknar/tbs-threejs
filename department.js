import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { hasRetail, prop } from "./retail.js";
import { decor } from "./decor-materials.js";

const ranges=[
  ["Men’s shirts",29],["Bedding · towels · linens",12],["TV & computing",299],
  ["Women’s fashion",39],["Pots · dishes · storage",9],["Phones · tablets · cameras",99],
  ["Kids’ clothing",15],["Furniture · lighting",79],["Laundry · refrigeration",449],
  ["Shoes · handbags",35],["Rugs · curtains",25],["Audio · gaming",49],
  ["Underwear · socks · sleepwear",6],["Wallets · jewelry",19],["Small appliances",29],
];
const cache=new Map();
const ink=0x202938,ivory=0xf8edda,steel=0xb9c8cd,gold=0xf4b953;
const colors=[0x418690,0xd67652,0x385284,0xf1be65,0x9e485a,0x7a9466];
const cube=new T.BoxGeometry(),round=new T.CylinderGeometry(.5,.5,1,16);
const oval=new T.SphereGeometry(.5,12,8),ring=new T.TorusGeometry(.42,.075,6,18);

// Each 1.6 m bay is built once, then shared by all floors and cities.
function bay(id){
  if(cache.has(id))return cache.get(id).clone();
  const group=new T.Group(),batches=new Map();
  const [title,price]=ranges[id];
  group.name=title;
  function part(shape,color,x,y,z,w,h,d,kind="paint",angle=0){
    const g=shape.clone().scale(w,h,d).rotateZ(angle).translate(x,y,z);
    const tint=new T.Color(color),rgb=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<rgb.length;i+=3)tint.toArray(rgb,i);
    g.setAttribute("color",new T.BufferAttribute(rgb,3));
    if(!batches.has(kind))batches.set(kind,[]);
    batches.get(kind).push(g);
  }
  const box=(...args)=>part(cube,...args),disk=(...args)=>part(round,...args);
  const loop=(x,y,z,r,c=gold)=>part(ring,c,x,y,z,r,r,r,"metal");
  const shelf=y=>box(0xb98756,0,y-.03,0,1.6,.06,.8,"wood");
  shelf(.12);
  for(const x of [-.76,.76])box(ink,x,1,0,.045,2,.06,"metal");
  box(ink,0,1.97,0,1.6,.22,.08);
  function shirt(x,y,s,c){
    box(c,x,y,0,.41*s,.62*s,.13,"cloth");
    for(const side of [-1,1]){
      box(c,x+side*.258*s,y+.16*s,0,.16*s,.32*s,.12,"cloth",side*.48);
      box(ivory,x+side*.058*s,y+.248*s,.073,.135*s,.054*s,.018,"cloth",side*.63);
    }
    loop(x,y+.35*s,0,.095);
  }
  if([0,3,6,12].includes(id)){
    const kids=id===6;
    box(steel,0,1.74,0,1.5,.03,.03,"metal");
    for(const side of [-1,1]){
      const x=side*.365,s=kids?.72:1;
      shirt(x,1.74-.35*s,s,colors[(id+side+7)%6]);
      if(id===3)part(new T.CylinderGeometry(.18,.32,.44,12),ink,x,.91,0,1,1,.45,"cloth");
      if(id===12){
        box(ivory,x,.84,0,.36,.055,.12,"cloth");
        part(new T.CylinderGeometry(.17,.065,.15,8),colors[2],x,.74,0,1,1,.36,"cloth");
      }
      if(hasRetail() && id!==12){
        // Only submit the high-poly folds at inspection distance.
        const lod=new T.LOD(),detail=new T.Group();
        prop(detail,side>0?"denim":"folded",0,0,0,0,1.2);
        const bundle=new T.Mesh(cube,decor(side>0?ink:ivory,"cloth"));
        bundle.scale.set(.4,side>0?.28:.16,.5);
        bundle.position.y=bundle.scale.y/2;
        lod.addLevel(detail,0);lod.addLevel(bundle,12,.15);
        lod.position.set(x,.12,0);group.add(lod);
      }else for(let j=0;j<4;j++)box(colors[(j+id)%6],x,.18+.108*j,0,.55,.105,.61,"cloth");
    }
    if(kids){
      box(steel,0,1.17,0,1.5,.03,.03,"metal");
      for(const x of [-.365,.365])shirt(x,.92,.72,colors[x>0?3:2]);
    }
    if(id===12){
      box(steel,0,.84,0,1.5,.03,.03,"metal");
      for(let k=-3;k<=3;k++)part(oval,ivory,k*.18,.195,.34,.135,.15,.11,"cloth");
    }
  }else if(id===1){
    for(let i=0;i<3;i++){
      const y=.12+i*.57;
      shelf(y+.57);
      for(const x of [-.36,.36]){
        if(i===2)part(oval,ivory,x,y+.2,0,.7,.4,.69,"cloth");
        else for(let j=0;j<4;j++)box(colors[(i*2+j)%6],x,y+.061+j*.124,0,.67,.12,.68,"cloth");
      }
    }
  }else if(id===4){
    for(let i=0;i<3;i++){
      const y=.12+i*.57;
      if(i)shelf(y);
      for(const x of [-.37,.37]){
        if(i===0){
          box(colors[x>0?0:3],x,y+.19,0,.64,.38,.68);
          box(ivory,x,y+.4,0,.69,.055,.72);
          box(ink,x,y+.25,.345,.19,.04,.01);
        }else if(i===1){
          disk(steel,x,y+.15,0,.5,.3,.5,"metal");
          disk(ink,x,y+.31,0,.53,.035,.53);
          disk(ink,x,y+.36,0,.09,.07,.09);
          box(ink,x,y+.23,0,.67,.06,.08);
        }else for(let j=0;j<7;j++)disk(ivory,x,y+.024+j*.05,0,.49,.045,.49);
      }
    }
  }else if(id===7){
    const fabric=colors[0];
    box(fabric,-.235,.36,0,.91,.48,.75,"cloth");
    box(fabric,-.235,.85,-.28,.91,.6,.19,"cloth");
    for(const x of [-.64,.17])box(fabric,x,.61,0,.13,.43,.74,"cloth");
    part(oval,gold,-.25,.77,-.1,.47,.41,.22,"cloth");
    disk(ink,.5,.15,0,.39,.06,.39);
    disk(gold,.5,.81,0,.034,1.32,.034,"metal");
    part(new T.CylinderGeometry(.15,.23,1,16),ivory,.5,1.45,0,1,.36,1,"cloth");
  }else if(id===10){
    box(steel,0,1.74,-.2,1.56,.04,.04,"metal");
    for(let j=0;j<11;j++)disk(colors[2],-.63+j*.065,.96,-.22,.092,1.58,.14,"cloth");
    for(let j=0;j<5;j++){
      const h=1+j*.13;
      disk(colors[j],-.58+j*.286,.12+h/2,.14,.26,h,.26,"cloth");
      disk(ink,-.58+j*.286,.126+h,.14,.087,.015,.087);
      disk(ivory,-.58+j*.286,.63,.14,.265,.13,.265);
    }
  }else if(id===9 || id===13){
    for(let i=0;i<3;i++){
      const y=.12+i*.57;
      if(i)shelf(y);
      for(let j=0;j<3;j++){
        const x=(j-1)*.48,c=colors[(i*3+j)%6];
        if(id===9 && !i){
          for(const dx of [-.104,.104]){
            part(oval,ivory,x+dx,y+.04,0,.2,.085,.55);
            part(oval,c,x+dx,y+.117,0,.19,.16,.53,"cloth");
            box(c,x+dx,y+.16,-.12,.16,.145,.21,"cloth");
          }
        }else if(id===9){
          loop(x,y+.315,0,.265,ink);
          box(c,x,y+.145,0,.396,.29,.22,"cloth");
          box(gold,x,y+.18,.12,.07,.066,.02,"metal");
        }else if(hasRetail() && i===1 && j===1){
          prop(group,"perfume",x,y,0,0,1.85);
        }else if(!i){
          box(c,x,y+.107,0,.345,.214,.08,"cloth");
          box(gold,x+.12,y+.12,.043,.09,.045,.01,"metal");
        }else{
          part(oval,ink,x,y+.215,0,.36,.43,.18,"cloth");
          loop(x,y+.26,.095,.237);
          part(oval,c,x,y+.14,.1,.057,.08,.05);
        }
      }
    }
  }else if(id===8){
    box(steel,-.36,.95,0,.68,1.66,.68,"metal");
    box(ink,-.36,1.26,.345,.68,.019,.016);
    box(ink,-.114,1.04,.366,.04,.73,.042);
    box(ivory,.367,.565,0,.675,.89,.675);
    box(ink,.367,.91,.34,.61,.1,.023);
    part(oval,ink,.367,.514,.346,.45,.45,.055);
    loop(.367,.514,.359,.52,steel);
  }else if(id===14){
    for(let i=0;i<3;i++){
      const y=.12+i*.57;
      if(i)shelf(y);
      for(const x of [-.36,.36]){
        if(i===1){
          disk(ink,x,y+.06,0,.325,.12,.325);
          disk(steel,x,y+.25,0,.31,.31,.31,"metal");
          loop(x+.146,y+.25,0,.21,ink);
          disk(ink,x,y+.42,0,.24,.04,.24);
        }else{
          box(i?steel:colors[x>0?3:1],x,y+.15,0,.51,.3,.33,"metal");
          for(const dz of [-.07,.07])box(ink,x,y+.3,dz,.41,.015,.064);
          box(ink,x+.18,y+.12,.17,.053,.095,.02);
        }
      }
    }
  }else{
    function screen(x,y,w,h){
      box(ink,x,y,0,w,h,.06);
      for(const side of [-1,1]){
        box(0x275382,x,y,side*.032,w-.03,h-.03,.01);
        box(0x62b6d9,x,y-h*.23,side*.04,w-.04,h*.14,.008);
      }
    }
    if(id===2){
      shelf(.85);
      screen(0,1.35,1.39,.78);
      box(ink,0,.91,0,.26,.13,.08);
      for(const x of [-.36,.36]){
        screen(x,.41,.57,.36);
        box(ink,x,.18,0,.12,.12,.1);
        box(steel,x,.14,.23,.54,.04,.18,"metal");
      }
    }else for(let i=0;i<3;i++){
      const y=.12+i*.57;
      if(i)shelf(y);
      for(let k=-1;k<=1;k++){
        const x=k*.46;
        if(id===5 && i)screen(x,y+(i===1?.162:.204),i===1?.16:.33,i===1?.324:.408);
        else if(id===5){
          box(ink,x,y+.113,0,.364,.226,.16);
          box(ink,x,y+.246,0,.144,.05,.12);
          part(oval,ink,x,y+.11,.12,.16,.16,.19);
          loop(x,y+.11,.194,.14,steel);
        }else if(hasRetail() && i===1){
          for(const dx of [-.092,.092])prop(group,"headphones",x+dx,y,0,0,2.8);
        }else if(i===2){
          loop(x,y+.20,0,.35,ink);
          for(const side of [-1,1])part(oval,colors[k+2],x+side*.14,y+.14,0,.135,.202,.165);
        }else{
          box(ivory,x,y+.14,0,.285,.12,.139);
          for(const side of [-1,1]){
            part(oval,ivory,x+side*.126,y+.11,0,.139,.22,.16);
            part(oval,ink,x+side*.112,y+.139,.08,.055,.055,.034);
          }
        }
      }
    }
  }
  for(const [kind,parts] of batches){
    const mesh=new T.Mesh(mergeGeometries(parts),decor(0xffffff,kind,true));
    mesh.castShadow=mesh.receiveShadow=true;
    group.add(mesh);
  }
  const board=document.createElement("canvas");
  board.width=512;board.height=64;
  const ctx=board.getContext("2d");
  ctx.fillStyle="#152535";ctx.fillRect(0,0,512,64);
  ctx.fillStyle="#fff5dc";ctx.font="bold 29px Arial";ctx.fillText(title,12,42,364);
  ctx.fillStyle="#ffc268";ctx.fillText("from $"+price,386,42,116);
  const map=new T.CanvasTexture(board);map.colorSpace=T.SRGBColorSpace;
  const sign=new T.Mesh(new T.PlaneGeometry(1.58,.2),new T.MeshBasicMaterial({map}));
  sign.geometry.userData.shared=true;
  sign.position.set(0,1.97,.043);group.add(sign);
  const back=sign.clone();back.rotation.y=Math.PI;back.position.z=-.043;group.add(back);
  cache.set(id,group);
  return group.clone();
}

export function department(parent,index,x,y,z,width,depth){
  const count=Math.round(width/1.6),rack=new T.Group();
  rack.name="Department display";
  rack.position.set(x,y,z);
  rack.scale.set(width/(1.6*count),1,depth/.8);
  for(let i=0;i<count;i++){
    const item=bay((index+i)%ranges.length);
    item.position.x=(i-(count-1)/2)*1.6;
    rack.add(item);
  }
  parent.add(rack);
  return rack;
}
