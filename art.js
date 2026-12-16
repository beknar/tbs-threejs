import { streets } from "./streets.js";
import { decor } from "./decor-materials.js";
import { groundLight, groundUV } from "./lightmaps.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { cityPlan, stream } from "./city-plan.js";
import { buildings } from "./buildings.js";
import { traffic } from "./traffic.js";
import { collisions } from "./collision.js";
import { district } from "./district.js";
import * as T from "three";

const cube = new T.BoxGeometry(),
  mats = new Map();
function part(parent, geo, color, x, y, z, w, h, d) {
  if (!mats.has(color))
    mats.set(
      color,
      color.isMaterial
        ? color
        : decor(color),
    );
  const o = new T.Mesh(geo, mats.get(color));
  o.position.set(x, y, z);
  o.scale.set(w, h, d);
  o.castShadow = o.receiveShadow = true;
  parent.add(o);
  return o;
}
export const box = (p, ...a) => part(p, cube, ...a);
function pavement(random) {
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=512;
  const ctx=canvas.getContext("2d");
  ctx.fillStyle="#837f76";
  ctx.fillRect(0,0,512,512);
  for(let x=0;x<512;x+=128) for(let z=0;z<512;z+=128){
    const shade=174+Math.floor(random()*17);
    ctx.fillStyle="rgb("+[shade+5,shade+2,shade-4]+")";
    ctx.fillRect(x+1,z+1,126,126);
    ctx.fillStyle="#ffffff44";
    ctx.fillRect(x+1,z+1,126,1);
  }
  for(let i=0;i<32000;i++){
    ctx.fillStyle=i%2?"#ffffff22":"#20191017";
    ctx.fillRect(random()*512,random()*512,1.5,1.5);
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.repeat.set(10,10);
  map.anisotropy=8;
  return new T.MeshStandardMaterial({map,roughness:.94});
}
function surface(glass,random) {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const ctx = c.getContext("2d");
  if (glass) {
    for (let x = 0; x < 512; x += 32)
      for (let y = 0; y < 512; y += 32) {
        const v = random() * 36;
        ctx.fillStyle = "rgb(" + [39 + v, 66 + v, 97 + v] + ")";
        ctx.fillRect(x, y, 32, 32);
        ctx.fillStyle = "#182435";
        ctx.fillRect(x, y, 32, 6);
        ctx.fillStyle = "#afbccc";
        ctx.fillRect(x, y, 1, 32);
        ctx.fillRect(x, y, 32, 1);
        if (random() < 0.12) {
          ctx.fillStyle = "#ffe5b9";
          ctx.fillRect(x + 5, y + 9, 19, 1);
        }
      }
  } else {
    for (let i = 0; i < 512 * 512; i++) {
      const v = 65 + random() * 60;
      ctx.fillStyle = "rgb(" + [v, v, v + 5] + ")";
      ctx.fillRect(i % 512, i >> 9, 1, 1);
    }
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  if (!glass) map.repeat.set(6, 28);
  return new T.MeshStandardMaterial({ map, roughness:glass ? .24 : .69 });
}
export async function city(scene,seed) {
  const plan=cityPlan(seed), {roads}=plan;
  const lighting=await groundLight(plan.seed==="classic"?"classic":null,500);
  const random=stream(plan.seed+"/surfaces");
  const glass = surface(true,random),
    sidewalk = pavement(random),
    road = surface(false,random);
  road.map.repeat.set(165, 165);
  const asphalt=box(scene, road, 0, -0.11, 0, 1100, 0.2, 1100);
  asphalt.castShadow=false;
  lighting?.mesh(asphalt);
  const g = new T.Group(),
    sites = buildings(scene, box, plan, g),
    props = [],
    vehicles = traffic(scene,roads),
    lots = sites.sites;
  for (const {x,z,w,d} of plan.blocks) {
    box(g, sidewalk, x, .05, z, w, .12, d);
    for(const side of [-1,1]) {
      for(const alongX of [true,false]){
        const length=alongX?w:d;
        const edge=(alongX?d:w)/2;
        function stripe(color,offset,h,across,l,thickness,width){
          const u=side*across;
          box(g,color,x+(alongX?offset:u),h,z+(alongX?u:offset),
            alongX?l:width,thickness,alongX?width:l);
        }
        stripe(0xaca9a0,0,.06,edge-.16,length,.14,.32);
        stripe(0xf7c145,0,.01,edge+9.83,length,.01,.14);
        for(const end of [-1,1])
          stripe(0xd6a551,end*(length/2-3),.124,edge-.9,3,.018,.8);
        for(let k=4;k<length-1;k+=8) stripe(0xffffff,k-length/2,0,edge+5,4,.01,.14);
        for(let k=-8;k<=8;k+=2) stripe(0xffffff,length/2+2,.01,edge+10+k,3,.01,1);
      }
    }
  }
  for (const tile of plan.tiles)
    for(const lot of tile.lots) sites.add(lot,tile.salt);
  sites.signs();
  streets(g,box,props,lots,plan);
  const update = district(scene, glass, props, lots, roads);
  const physics = collisions(sites, vehicles.cars, props);
  const sets = new Map();
  for (const o of [...g.children]) {
    if (!o.isMesh || o.isInstancedMesh) { scene.add(o); continue; }
    if (!sets.has(o.material)) sets.set(o.material, []);
    o.updateMatrix();
    sets.get(o.material).push(o.matrix);
  }
  for (const [mat, transforms] of sets) {
    if(mat===sidewalk && lighting){
      const geometry=mergeGeometries(transforms.map(matrix=>cube.clone().applyMatrix4(matrix)));
      const mesh=new T.Mesh(groundUV(geometry,500),lighting.material(mat));
      mesh.receiveShadow=true;
      scene.add(mesh);
      continue;
    }
    const m = new T.InstancedMesh(cube, mat, transforms.length);
    transforms.forEach((t, i) => m.setMatrixAt(i, t));
    m.castShadow = !mat.transparent;
    m.receiveShadow = true;
    scene.add(m);
  }
  return {
    plan,
    update,
    ...physics,
    sites,
    vehicles,
    radar(ctx, p) {
      for(const x of roads.x) ctx.fillRect((x-p.x)*5-50,-250,100,500);
      for(const z of roads.z) ctx.fillRect(-250,(z-p.z)*5-50,500,100);
      for (const site of lots) for (const door of site.doors) {
        const dx = (door.px-p.x)*5, dz = (door.pz-p.z)*5;
        const range = Math.hypot(dx,dz);
        if (range > 225) continue;
        const scale = 139/Math.max(139,range);
        ctx.save();
        ctx.translate(dx*scale,dz*scale);
        if (scale<1) ctx.globalAlpha=0.68;
        ctx.scale(1,door.face);
        ctx.fillStyle="#071b26";
        ctx.fillRect(-13,-10,26,22);
        ctx.strokeStyle="#68ffdb";
        ctx.lineWidth=4;
        ctx.strokeRect(-10,-7,20,16);
        ctx.beginPath();
        ctx.moveTo(-7,18);
        ctx.lineTo(0,11);
        ctx.lineTo(7,18);
        ctx.stroke();
        ctx.restore();
      }
    },
  };
}
