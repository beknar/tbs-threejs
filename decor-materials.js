import * as T from "three";

// Tileable microrelief, with colour and roughness following the same grain.
const maps=new Map(), materials=new Map();
export function finish(kind){
  if(maps.has(kind))return maps.get(kind);
  const n=128, heights=new Float32Array(n*n);
  const pixels=()=>new Uint8ClampedArray(n*n*4);
  const albedo=pixels(), normal=pixels(), rough=pixels();
  let state=523;
  const noise=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)-.5;
  for(let y=0;y<n;y++){
    const stripe=noise();
    for(let x=0;x<n;x++){
      const u=x*Math.PI*2/n,v=y*Math.PI*2/n;
      heights[y*n+x]=kind==="cloth" ? .32*Math.cos(24*u)*Math.cos(24*v)+.3*noise()
        :kind==="wood" ? .28*Math.sin(13*v+2*Math.sin(u)+Math.cos(3*u+v))+.24*stripe+.22*noise()
        :kind==="metal" ? .19*stripe+.14*noise() : .3*noise();
    }
  }
  for(let i=0;i<n*n;i++){
    const h=heights[i],j=i*4,x=i%n;
    const dx=heights[i+(x? -1:n-1)]-heights[i+(x===n-1?1-n:1)];
    const dy=heights[(i+n*n-n)%(n*n)]-heights[(i+n)%(n*n)];
    const a=236+42*h;
    albedo.set([a,a,a,255],j);
    normal.set([128+55*dx,128+55*dy,251,255],j);
    rough.set([255,213-75*h,255,255],j);
  }
  function texture(data){
    const t=new T.DataTexture(new Uint8Array(data.buffer),n,n);
    t.wrapS=t.wrapT=T.RepeatWrapping;
    t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;
    t.needsUpdate=true;
    return t;
  }
  const map=texture(albedo);
  map.colorSpace=T.SRGBColorSpace;
  const result={map,normalMap:texture(normal),roughnessMap:texture(rough),
    roughness:kind==="cloth"?.98:kind==="metal"?.44:.75,metalness:kind==="metal"?.69:0};
  maps.set(kind,result);
  return result;
}
export function decor(color,kind="paint",vertexColors=false){
  const key=[color,kind,vertexColors].join("/");
  if(!materials.has(key))materials.set(key,new T.MeshStandardMaterial({color,vertexColors,...finish(kind)}));
  return materials.get(key);
}
