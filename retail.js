import * as T from "three";

// Local Fab assets use metres, but the source pivots vary by mesh.
const templates=new Map();
export function installRetail(scene){
  for(const model of [...scene.children]){
    const name=model.name;
    const bounds=new T.Box3().setFromObject(model);
    const center=bounds.getCenter(new T.Vector3());
    model.position.set(-center.x,-bounds.min.y,-center.z);
    model.traverse(m=>{
      if(!m.isMesh)return;
      m.castShadow=m.receiveShadow=true;
      if(name==="cafeChair" || name==="denim"){
        m.material=m.material.clone();
        m.material.color.setHex(name==="denim"?0x738fc8:0x448891);
      }
    });
    const group=new T.Group();
    group.name=name;
    group.add(model);
    templates.set(name,group);
  }
}

export const hasRetail=()=>templates.has("checkout");
export function prop(parent,name,x,y,z,yaw=0,scale=1){
  const item=templates.get(name).clone();
  item.position.set(x,y,z);
  item.rotation.y=yaw;
  item.scale.setScalar(scale);
  parent.add(item);
  return item;
}

// Keep the terminals and merchandise on the counter in one collider.
export function checkout(parent,x,y,z,yaw=0,compact=false){
  const counter=prop(parent,"checkout",x,y,z,yaw);
  if(compact)counter.scale.x=.85;
  prop(counter,"register",.32,1.099,0);
  prop(counter,"screen",.32,1.22,0);
  prop(counter,"scanner",.7,1.099,0);
  return counter;
}

export function diningSet(parent,x,y,z,round,solid){
  const table=prop(parent,round?"cafeTable":"diningTable",x,y,z);
  const top=y+(round?.778:.8);
  solid(table);
  for(const side of [-1,1]){
    for(const dx of round?[0]:[-.5,.5]){
      const angle=(side>0)===round?Math.PI:0;
      solid(prop(parent,round?"cafeChair":"diningChair",x+dx,y,z+side*(round?.93:.8),angle));
      prop(parent,"plate",x+dx,top,z+side*(round?.38:.29));
      prop(parent,"mug",x+dx+.234,top,z+side*.24);
    }
  }
}
