import * as T from "three";
import { decor } from "./decor-materials.js";
import { vehicle } from "./kit.js";
import { segments,solid,inside } from "./seattle-geometry.js";
import { box } from "./art.js";

// Decorative plaza details are a local interpretation of Westlake Park.
function plaza(scene,batch,props,ring,trees){
  for(let z=-42;z<64;z+=1.8){
    for(let x=-32;x<20;x++){
      if(!inside([ring],x,z))continue;
      batch.ribbon(x,z,x+1,z+.55,.026,.37,0xdac3a4);
    }
  }
  for(const [x,z] of [[-19,-18],[-13,-9],[-9,-1],[9,-23],[10,-11],[11,2],[9,22],[12,36]]){
    trees.push([x,z]);
    box(scene,0x807875,x,.31,z,2.8,.56,2.6);
    box(scene,0x476246,x,.67,z,2.6,.23,2.42);
    props.push(solid(x,.4,z,2.8,.8,2.6,0,"planter"));
    const bx=x-Math.sign(x)*1.74;
    for(const h of [.51,.79,1.03])box(scene,decor(0x965833,"wood"),bx+(h>.6?Math.sign(x)*.27:0),h,z,h>.6?.11:.65,.18,2.64);
    for(const a of [-1,1])box(scene,0x262e38,bx,.29,z+a,.45,.46,.13);
    props.push(solid(bx,.6,z,.68,1.14,2.65,0,"bench"));
  }
  const sign=document.createElement("canvas");sign.width=768;sign.height=192;
  const ctx=sign.getContext("2d");ctx.fillStyle="#10483e";ctx.fillRect(0,0,768,192);
  ctx.fillStyle="#aee2bc";ctx.font="bold 32px Arial";ctx.fillText("S E A T T L E    P A R K S",32,56);
  ctx.fillStyle="white";ctx.font="bold 88px Georgia";ctx.fillText("Westlake Park",28,151);
  const map=new T.CanvasTexture(sign);map.colorSpace=T.SRGBColorSpace;
  const board=new T.Mesh(new T.PlaneGeometry(5,1.25),new T.MeshBasicMaterial({map}));
  board.position.set(-6.3,1.45,-15.86);scene.add(board);
  box(scene,0x244837,-6.3,1.45,-16,5.15,1.39,.23);
  for(const x of [-8.2,-4.4])box(scene,0x3f4b46,x,.49,-16,.16,.98,.16);
  props.push(solid(-6.3,1,-16,5.15,2.17,.28,0,"sign"));
}

export function streetPlan(data,batch,props,scene){
  const {roads,parks,paths,water,signals,trees}=data;
  const line=(path,width,y,color)=>segments(path,(x,z,u,v)=>batch.ribbon(x,z,u,v,y,width,color));
  for(const [name,rings] of parks){
    if(name==="Westlake Park")plaza(scene,batch,props,rings[0],trees);
    batch.plane(rings,name==="Westlake Park"?.012:.017,name==="Westlake Park"?0xb5977d:0x668456);
  }
  for(const [width,path] of paths) line(path,width,.02,0xd3cbbb);
  for(const [width,path,,oneway] of roads){
    segments(path,(x,z,u,v,len,angle)=>{
      const c=Math.cos(angle),s=Math.sin(angle),pad=Math.min(1.5,width*.18);
      batch.ribbon(x-c*pad,z-s*pad,u+c*pad,v+s*pad,.032,width,0x484b50);
      if(width<6)return;
      if(!oneway)batch.ribbon(x,z,u,v,.046,.14,0xe4b554);
      else for(let k=0;k<len-3;k+=7)
        batch.ribbon(x+k*c,z+k*s,x+(k+3)*c,z+(k+3)*s,.046,.1,0xe8e5d9);
    });
  }
  for(const rings of water){
    batch.plane(rings,.055,0x38758c);
    for(const ring of rings)segments(ring,(x,z,u,v,len,a)=>{
      batch.ribbon(x,z,u,v,.07,.45,0x97918a);
      props.push(solid((x+u)/2,.45,(v+z)/2,len,1,.28,a,"quay"));
    },true);
  }
  function instances(geometry,color,positions,farGeometry){
    const material=color.isMaterial?color:decor(color);
    const cells=new Map();
    for(const pos of positions){
      const key=Math.floor(pos[0]/180)+","+Math.floor(pos[2]/180);
      if(!cells.has(key))cells.set(key,[]);
      cells.get(key).push(pos);
    }
    for(const cell of cells.values()){
      const mesh=new T.InstancedMesh(geometry,material,cell.length);
      if(farGeometry)mesh.userData.farGeometry=farGeometry;
      const transform=new T.Object3D();
      cell.forEach(([x,y,z,r,h],i)=>{
        transform.position.set(x,y,z);transform.scale.set(r,h,r);
        transform.rotation.y=i*2.4;transform.updateMatrix();mesh.setMatrixAt(i,transform.matrix);
      });
      mesh.castShadow=mesh.receiveShadow=!material.isMeshBasicMaterial;scene.add(mesh);
    }
  }
  instances(new T.CylinderGeometry(.1,.18,1,7),decor(0x674d39,"wood"),trees.map(([x,z])=>{
    props.push(solid(x,1.8,z,.36,3.6,.36,0,"tree"));
    return [x,1.8,z,1,3.6];
  }),new T.CylinderGeometry(.1,.18,1,4));
  instances(new T.IcosahedronGeometry(1,1),0x417043,
    trees.flatMap(([x,z],i)=>[[x,4.2,z,1.65+i%5*.16,2.15],[x+.8,5,z-.45,1.43,1.74]]),
    new T.IcosahedronGeometry(1,0));
  const poles=[];
  for(const [width,path,,,kind] of roads) {
    if(kind==="service")continue;
    segments(path,(x,z,u,v,l,a)=>{
      for(let k=16;k<l-10;k+=38){
        const px=x+k*Math.cos(a)-(width/2+.75)*Math.sin(a),pz=z+k*Math.sin(a)+(width/2+.75)*Math.cos(a);
        poles.push([px,3,pz,1,6]);
        props.push(solid(px,3,pz,.17,6,.17,0,"pole"));
      }
    });
  }
  instances(new T.CylinderGeometry(.06,.09,1,6),decor(0x414750,"metal"),poles,new T.CylinderGeometry(.06,.09,1,4));
  instances(new T.BoxGeometry(.42,.2,.91),0xe8e5d3,poles.map(([x,,z])=>[x,6,z,1,1]));
  const lights=new T.MeshBasicMaterial();
  instances(new T.SphereGeometry(.27,8,6),lights,signals.map(([x,z])=>[x,5.65,z,1,1]));
  return lights;
}

export function seattleTraffic(scene,data,lights){
  const cars=[],red=new T.Color(0xff4433),green=new T.Color(0x4df289);
  const colors=[0x29425e,0xac4136,0xced3cc,0x463e41,0x927b56];
  for(const [points,oneway] of data.routes){
    const route=new T.CurvePath(),stops=[];
    segments(points,(x,z,u,v,len,a)=>{
      const start=route.getLength();
      const c=Math.cos(a),s=Math.sin(a);
      for(const [sx,sz] of data.signals){
        const along=(sx-x)*c+(sz-z)*s;
        if(along>=0 && along<len && Math.abs((sx-x)*s-(sz-z)*c)<8)
          stops.push(start+along-7);
      }
      route.add(new T.LineCurve3(new T.Vector3(x,0,z),new T.Vector3(u,0,v)));
    });
    const length=route.getLength();
    const count=Math.max(1,Math.round(length/160));
    for(let i=0;i<count;i++){
      const model=vehicle(colors[cars.length%5]);
      cars.push({model,route,stops,length,reverse:!oneway && i%2===1,oneway,
        t:(i+.37)*length/count,layer:"traffic",box:new T.Box3()});
    }
  }
  let last;
  const localCars=[];
  return {cars:localCars,update(dt,time,p,actors){
    localCars.length=0;
    const stop=time%20>13;
    if(stop!==last){
      lights.color.copy(stop?red:green);last=stop;
    }
    for(const car of cars){
      const {model,route,length,reverse,oneway,stops,box}=car;
      const direction=reverse?-1:1;
      const dist=reverse?length-car.t:car.t;
      const stopped=stop && stops.some(d=>Math.abs(d+(reverse?14:0)-dist)<.65);
      // Keep route progress and lights exact while skipping distant transforms.
      if(car.skip>0 && car.t>9 && length-car.t>9 &&
        (model.position.x-p.x)**2+(model.position.z-p.z)**2>180**2){
        car.skip-=dt;
        if(!stopped)car.t=(car.t+dt*8)%length;
        continue;
      }
      const pos=route.getPoint(dist/length);
      if((pos.x-p.x)**2+(pos.z-p.z)**2>170**2){
        model.removeFromParent();model.position.copy(pos);car.skip=1;
        if(!stopped)car.t=(car.t+dt*8)%length;
        continue;
      }
      car.skip=0;
      const tangent=route.getTangent(dist/length).multiplyScalar(direction);
      const offset=oneway ? .7 : 1.5;
      pos.x-=tangent.z*offset;pos.z+=tangent.x*offset;
      const close=q=>q.y<2 && Math.hypot(pos.x-q.x,pos.z-q.z)<5 &&
        (q.x-pos.x)*tangent.x+(q.z-pos.z)*tangent.z>0;
      if(!close(p) && !actors.some(a=>close(a.position)) &&
        !stopped)
        car.t=(car.t+dt*8)%length;
      model.position.copy(pos);model.rotation.y=Math.atan2(tangent.x,tangent.z);
      model.visible=pos.distanceToSquared(p)<145**2;
      if(!model.parent)scene.add(model);
      localCars.push(car);
      box.min.set(pos.x-1-Math.abs(tangent.x)*1.35,0,pos.z-1-Math.abs(tangent.z)*1.35);
      box.max.set(2*pos.x-box.min.x,1.5,2*pos.z-box.min.z);
    }
  }};
}
