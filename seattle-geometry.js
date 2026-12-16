import * as T from "three";

function bounds(x,y,z,w,h,d){
  return new T.Box3().setFromCenterAndSize(new T.Vector3(x,y,z),new T.Vector3(w,h,d));
}

export function inside(rings,x,z) {
  let hit=false;
  for(const ring of rings){
    for(let i=0,j=ring.length-1;i<ring.length;j=i++){
      const [a,b]=ring[i], [c,d]=ring[j];
      if((b>z)!==(d>z) && x<(c-a)*(z-b)/(d-b)+a) hit=!hit;
    }
  }
  return hit;
}

// The spatial index uses a world AABB. Player and camera queries test the
// tighter local box so a diagonal street doesn't have a stair-step boundary.
export function solid(x,y,z,w,h,d,angle=0,layer="shell"){
  const c=Math.cos(angle),s=Math.sin(angle);
  return {layer,box:bounds(x,y,z,Math.abs(c*w)+Math.abs(s*d),h,Math.abs(c*d)+Math.abs(s*w)),
    frame:{x,z,c,s,w:w/2,d:d/2,box:bounds(0,y,0,w,h,d)}};
}
export function segments(path,fn,closed=false){
  for(let i=0;i<path.length-(closed?0:1);i++){
    const [x,z]=path[i],[u,v]=path[(i+1)%path.length];
    const length=Math.hypot(u-x,v-z);
    if(length>.001) fn(x,z,u,v,length,Math.atan2(v-z,u-x),i);
  }
}

// Adjacent OSM footprints can describe the same wall in opposite directions.
// Resolve ownership across the entire map before splitting it into draw batches.
// Key the result by each ring's starting vertex, so an empty list suppresses
// only that edge's triangles, never the site's collisions or floor plan.
export function sharedWallSpans(sites) {
  const edges = new Map(), spans = new Map();
  function collect(shape, bottom, top) {
    for (const ring of shape.rings) {
      ring.forEach((a, i) => {
        const b = ring[(i+1)%ring.length];
        const key = a[0]<b[0] || (a[0]===b[0] && a[1]<b[1]) ? a+";"+b : b+";"+a;
        const edge = {a, bottom, top, door:ring===shape.rings[0] && shape.door?.[0]===i};
        const previous = edges.get(key);
        if (!previous) edges.set(key, edge);
        else if (Array.isArray(previous)) previous.push(edge);
        else edges.set(key, [previous, edge]);
      });
    }
  }
  for (const s of sites) {
    const split = s.tower ? s.tower.start*s.pitch : s.height;
    collect(s, 0, split);
    if (s.tower) collect(s.tower, split, s.height);
  }
  for (const group of edges.values()) {
    if (!Array.isArray(group)) continue;
    // Never close an entrance. The current maps have no shared door edges.
    if (group.some(e => e.door) || !group.some((e,i) =>
      group.some((f,j) => j<i && f.bottom<e.top && e.bottom<f.top))) continue;
    const cuts = [...new Set(group.flatMap(e => [e.bottom,e.top]))].sort((a,b)=>a-b);
    for (const e of group) spans.set(e.a, []);
    for (let i=1; i<cuts.length; i++) {
      const lo=cuts[i-1], hi=cuts[i];
      const covering=group.filter(e=>e.bottom<=lo && e.top>=hi);
      if (covering.length) spans.get(covering[0].a).push({lo,hi,shared:covering.length>1});
    }
  }
  return spans;
}

// Batch textured triangles per neighbourhood and material. World coordinates
// stay in metres, including courtyard holes and concave footprint edges.
export class Batch {
  a=[]; uv=[]; colors=[]; lightUV=[];
  // Project split panels, door lintels and tower bands into the original edge.
  wallPatch(index,atlas,x,z,u,v,base,top){
    const dx=u-x,dz=v-z, k=3/(dx*dx+dz*dz);
    const {width,height}=atlas.image, columns=width/4;
    const left=index%columns*4+.5, bottom=Math.floor(index/columns)*4+.5;
    this.patch=(px,y,pz)=>this.lightUV.push(
      (left+((px-x)*dx+(pz-z)*dz)*k)/width,
      (bottom+3*(y-base)/(top-base))/height
    );
  }
  point(x,y,z,u,v,color){
    this.a.push(x,y,z);this.uv.push(u,v);
    this.colors.push(color.r,color.g,color.b);
  }
  plane(rings,y,hex){
    const paths=rings.map(r=>r.map(p=>new T.Vector2(...p)));
    const tris=T.ShapeUtils.triangulateShape(paths[0],paths.slice(1));
    const points=paths.flat(), color=new T.Color(hex);
    let area=0;
    for(const tri of tris){
      const [a,b,c]=tri.map(i=>points[i]);
      area+=Math.abs((b.x-a.x)*(c.y-a.y)-(c.x-a.x)*(b.y-a.y))/2;
      for(const {x,y:z} of [a,c,b])this.point(x,y,z,x/3,z/3,color);
    }
    const expected=paths.reduce((sum,ring,i)=>sum+(i?-1:1)*Math.abs(T.ShapeUtils.area(ring)),0);
    if(Math.abs(area-expected)>.05) throw Error("Incomplete map polygon at "+rings[0][0]);
  }
  ribbon(x,z,u,v,y,width,hex){
    const k=width/(2*Math.hypot(u-x,v-z)),dx=(v-z)*k,dz=(x-u)*k;
    const color=new T.Color(hex);
    for(const [a,b,c] of [[x,z,1],[x,z,-1],[u,v,1],[u,v,1],[x,z,-1],[u,v,-1]])
      this.point(a+c*dx,y,b+c*dz,(a+c*dx)/5,(b+c*dz)/5,color);
  }
  wall(x,z,u,v,base,top,levels,hex,firstLevel=0){
    const color=new T.Color(hex), bays=Math.max(1,Math.round(Math.hypot(x-u,z-v)/3.3));
    for(const [a,b] of [[0,0],[0,1],[1,0],[1,0],[0,1],[1,1]]){
      this.point(a?u:x,b?top:base,a?v:z,a*bays,firstLevel+b*levels,color);
      this.patch?.(a?u:x,b?top:base,a?v:z);
    }
  }
  geometry(){
    const geo=new T.BufferGeometry();
    geo.setAttribute("position",new T.Float32BufferAttribute(this.a,3));
    geo.setAttribute("uv",new T.Float32BufferAttribute(this.uv,2));
    if(this.lightUV.length)geo.setAttribute("uv1",new T.Float32BufferAttribute(this.lightUV,2));
    geo.setAttribute("color",new T.Float32BufferAttribute(this.colors,3));
    geo.computeVertexNormals();
    return geo;
  }
}

export function facadeMaterial(i){
  const c=document.createElement("canvas");c.width=c.height=256;
  const b=c.getContext("2d");
  b.fillStyle=["#c6a48a","#d6d1c9","#99b4c9","#ba7660","#c6c9c6"][i];
  b.fillRect(0,0,256,256);
  const brick=i===3 || i===0;
  const step=brick?10:64;
  for(let y=0;y<256;y+=step){
    b.fillStyle="#15111735";b.fillRect(0,y,256,1);
    for(let x=0;x<256;x+=step*2)b.fillRect(x+y%(step*2),y,1,step);
  }
  const margin=[32,22,4,46,29][i],top=[38,25,6,49,30][i];
  b.fillStyle="#403d40";b.fillRect(margin-5,top-5,266-margin*2,257-top*2);
  const g=b.createLinearGradient(0,top,0,240-top);
  g.addColorStop(0,"#284053");g.addColorStop(.65,"#7fa1b5");g.addColorStop(1,"#455c6e");
  b.fillStyle=g;b.fillRect(margin,top,256-margin*2,246-top*2);
  b.fillStyle="#233443";b.fillRect(125,top,6,246-top*2);b.fillRect(margin,top+38,256-margin*2,5);
  b.fillStyle="#ffffff77";b.fillRect(margin-3,248-top,262-margin*2,4);
  // Cast sill shadows and break up the repeating pane with reflected sky and blinds.
  const shadow=b.createLinearGradient(0,top,0,top+23);
  shadow.addColorStop(0,"#101921bb");shadow.addColorStop(1,"#10192100");
  b.fillStyle=shadow;b.fillRect(margin,top,256-2*margin,23);
  b.fillStyle="#dee3dc4a";
  for(let y=top+43;y<top+71;y+=4)b.fillRect(margin,y,124-margin,2);
  b.fillStyle="#131a2166";b.fillRect(margin-5,252-top,266-margin*2,4);
  b.fillStyle="#fff6e499";b.fillRect(0,0,256,3);
  b.fillStyle="#18202777";b.fillRect(0,3,256,5);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=4;
  return new T.MeshStandardMaterial({map,vertexColors:true,side:T.DoubleSide,roughness:i===2 ? .23 : .58});
}
