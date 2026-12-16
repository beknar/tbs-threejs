import * as T from "three";
import { brick, tile, paint } from "./finishes.js";
import { shell } from "./structure.js";

const glass = [0.22,0.37,0.5].map(opacity=>new T.MeshStandardMaterial({
  color:0x83bfd5, transparent:true, opacity, roughness:0.13,
  metalness:0.14, depthWrite:false,
}));
const beacon = new T.MeshBasicMaterial({color:0x68ffdb});
const variants = new Map();

// Project the three cladding textures in metres from each instance.
function cladding(base) {
  if (!variants.has(base)) {
    const material=base.clone();
    material.userData.cladding=true;
    material.vertexColors=false;
    material.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader.replace("#include <uv_vertex>",`
        #include <uv_vertex>
        vec2 facadeUV = uv * vec2(length(instanceMatrix[abs(normal.x) > .5 ? 2 : 0].xyz),
          length(instanceMatrix[1].xyz)) / ${base.userData.meters.toFixed(3)};
        #ifdef USE_MAP
          vMapUv = facadeUV;
        #endif
        #ifdef USE_NORMALMAP
          vNormalMapUv = facadeUV;
        #endif
        #ifdef USE_ROUGHNESSMAP
          vRoughnessMapUv = facadeUV;
        #endif
      `);
    };
    material.customProgramCacheKey=()=>"cladding-"+base.id;
    variants.set(base,material);
  }
  return variants.get(base);
}

export function frontage(group,box,site,a,b) {
  const {x,z,type,levels,roof} = site;
  const style=type===10?4:(site.seed>>>4)%5;
  const trim=[0x253746,0x685044,0x35413f,0x826849,0x504748][style];
  const skin=cladding([tile,brick,paint,tile,brick][style]);
  const retail=[2,5,6,7].includes(type);
  const offset = new T.Vector3(-x,0,-z);
  function panel(dx,y,dz,w,h,d,material) {
    const mesh = box(group,material,x+dx,y,z+dz,w,h,d);
    site.walls.push({layer:"shell",box:new T.Box3().setFromObject(mesh).translate(offset)});
    // Slab ends and perpendicular wall caps reach the structural boundary.
    // Extend the finish 3 cm past it, still behind the 51 cm window piers.
    // Keep the structural collision box and entrance width unchanged.
    if (w<1) mesh.scale.x += .06;
    else mesh.scale.z += .06;
  }
  for (const [dx,y,dz,w,h,d] of shell(site)) {
    const side = w<1;
    const length = side ? d : w;
    if (h<roof || (side ? dx*a<0 : dz*b<0) || (style===4 && side)) {
      panel(dx,y,dz,w,h,d,skin);
      continue;
    }
    const bays = Math.ceil(length/(style===2?3.1:4.6));
    const band = (cy,height,material) => panel(dx,cy,dz,w,height,d,material);
    for (const base of levels) {
      const sill = base===0 && retail ? 0.35 : [0.5,1.1,1.25,1,1.45][style];
      const top = style===0 || (!base && retail) ? 3.5 : 3.05;
      band(base+sill/2,sill,skin);
      band(base+(sill+top)/2,top-sill,glass[base===0?0:1+type%2]);
      band(base+(top+4)/2,4-top,skin);
      box(group,trim,x+dx,base+sill,z+dz,side?0.55:w,0.095,side?d:0.55);
    }
    for (let i=0;i<=bays*2;i++) {
      const u = (i/bays-1)*length/2;
      if (style && i%2) continue;
      const pier=style && i>0 && i<bays*2;
      const size = pier ? [0,1.3,1.15,.77,2.25][style] : i%2 ? 0.07 : 0.27;
      box(group,pier?skin:trim,x+dx+(side?0:u),roof/2,z+dz+(side?u:0),side?0.51:size,roof,side?size:0.51);
    }
  }
  // Patterned canopies follow the street-facing storefront only.
  if (retail) {
    const cloth=[0x94332b,0x285e57,0xb87338,0x24516e][site.seed%4];
    for(const side of [-1,1]){
      const end=site.shape==="ell" && b<0 && side>0 ? 8 : site.w;
      const n=Math.ceil((end-4)/.85);
      for(let i=0;i<n;i++){
        const width=(end-4)/n;
        const cx=x+side*(3.5+(i+.5)*width);
        const color=i%2?cloth:0xf0dfc2;
        box(group,color,cx,3.27,z+b*(site.d+.63),width,.12,1.5).rotation.x=b*.29;
        box(group,color,cx,2.94,z+b*(site.d+1.34),width,.29,.08);
      }
    }
  }
  if(site.shape!=="block" || levels.length<5) {
    for(const dx of [-5,-1]){
      box(group,0x778087,x+dx,roof+.86,z,3.2,1.45,2.7);
      for(let i=0;i<5;i++) box(group,trim,x+dx,roof+.45+i*.21,z+1.37,2.9,.1,.06);
    }
  }
  for (const [l,t,r,bottom] of site.rects)
    box(group,trim,x+(l+r)/2,roof+0.14,z+(t+bottom)/2,r-l,0.08,bottom-t);
  for (const b of [-1,1]) {
  box(group,trim,x,3.56,z+b*(site.d+0.88),5.6,0.28,2.2);
  box(group,beacon,x,3.5,z+b*(site.d+2),5.55,0.11,0.04);
  for (const s of [-1,1]) {
    box(group,beacon,x+s*2,1.77,z+b*(site.d+0.09),0.1,3.32,0.12);
    box(group,beacon,x+s*1.8,0.125,z+b*(site.d+1),0.1,0.025,2);
  }
}
}
