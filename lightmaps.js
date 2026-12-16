import * as T from "three";

async function load(id) {
  try {
    const map=await new T.TextureLoader().loadAsync("/lightmaps/"+id+".png");
    map.channel=1;
    map.colorSpace=T.NoColorSpace;
    return map;
  } catch {
    console.warn("Missing lightmap for "+id+". Using dynamic lighting.");
    return null;
  }
}

export async function facadeLight(id) {
  const atlas=await load(id+"-walls");
  if(!atlas)return null;
  // Adjacent patches can belong to different buildings. A mip chain would
  // average across those boundaries. Each UV stays inside the outer texel centres.
  atlas.generateMipmaps=false;
  atlas.minFilter=T.LinearFilter;
  return atlas;
}

// Blender's XY ground plane corresponds to game X and -Z. Use separate UVs
// for irradiance so material repetition and the city projection are independent.
export function groundUV(geometry,extent,matrix) {
  const pos=geometry.getAttribute("position"), p=new T.Vector3();
  const uv=new T.BufferAttribute(new Float32Array(pos.count*2),2);
  for(let i=0;i<pos.count;i++){
    p.fromBufferAttribute(pos,i);
    if(matrix)p.applyMatrix4(matrix);
    uv.setXY(i,.5+p.x/(2*extent),.5-p.z/(2*extent));
  }
  geometry.setAttribute("uv1",uv);
  return geometry;
}

export async function groundLight(id,extent) {
  if (!id) return null;
  const map=await load(id);
  if(!map)return null;
  map.anisotropy=4;
  return {
    material(base) {
      const mat=base.clone();
      mat.lightMap=map;
      mat.lightMapIntensity=1.25;
      return mat;
    },
    mesh(mesh) {
      mesh.updateMatrix();
      mesh.geometry=groundUV(mesh.geometry.clone(),extent,mesh.matrix);
      mesh.material=this.material(mesh.material);
    }
  };
}
