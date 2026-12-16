import * as T from "three";

// Keep the full atlas and collisions independent of the renderer. Distances
// use actual object bounds so long buildings crossing a cell stay visible.
export function cityStream(scene,staticScene,sites){
  const entries=staticScene.children.map(mesh=>{
    const bounds=new T.Box3().setFromObject(mesh);
    return {mesh,bounds,full:mesh.geometry};
  });
  staticScene.clear();
  const cells=new Map();
  const cell=n=>Math.floor(n/100);
  for(const s of sites){
    if(!s.door)continue;
    for(let x=cell(s.x-s.w-90);x<=cell(s.x+s.w+90);x++)
      for(let z=cell(s.z-s.d-90);z<=cell(s.z+s.d+90);z++){
        const key=x+","+z;
        if(!cells.has(key))cells.set(key,[]);
        cells.get(key).push(s);
      }
  }
  const local=p=>cells.get(cell(p.x)+","+cell(p.z))??[];
  const anchor=new T.Vector2(Infinity,Infinity),last=new T.Vector2(Infinity,Infinity);
  let resident=[],attached=new Set();
  function distanceSq({bounds:{min,max}},p){
    return Math.max(0,min.x-p.x,p.x-max.x)**2+Math.max(0,min.z-p.z,p.z-max.z)**2;
  }
  function update(p){
    const refresh=(anchor.x-p.x)**2+(anchor.y-p.z)**2>=500**2;
    if(refresh){
      anchor.set(p.x,p.z);
      resident=entries.filter(e=>distanceSq(e,p)<=1000**2);
    }
    if(!refresh && (last.x-p.x)**2+(last.y-p.z)**2<12**2)return;
    last.set(p.x,p.z);
    // Camera far plane is 230 m. Leave room for orbit and the next update.
    const next=new Set();
    for(const e of resident){
      const d=distanceSq(e,p);
      if(d>270**2)continue;
      next.add(e);
      if(!attached.has(e))scene.add(e.mesh);
      const low=e.mesh.userData.farGeometry;
      if(low)e.mesh.geometry=d>125**2?low:e.full;
    }
    for(const e of attached)if(!next.has(e))scene.remove(e.mesh);
    attached=next;
  }
  return {update,local};
}
