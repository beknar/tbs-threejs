import * as T from "three";
import { nameSites, uses } from "./lots.js";

// All storefronts share one texture and one draw call, including rear doors.
export function directory(sites) {
  nameSites(sites);
  const canvas = document.createElement("canvas");
  canvas.width=4096;
  canvas.height=2048;
  const c=canvas.getContext("2d");
  const positions=[],uv=[],indices=[];
  const colors=["#192633","#442a32","#772d22","#112f51","#123e39","#272538",
    "#204651","#643d22","#263c33","#34313b","#4b3525"];
  sites.forEach((site,i)=>{
    const col=i%16,row=Math.floor(i/16);
    c.save();
    c.translate(col*256,row*64);
    c.fillStyle=colors[site.type];
    c.fillRect(0,0,256,64);
    c.textAlign="center";
    c.fillStyle="#fff4da";
    c.font=site.type===2?"bold italic 31px Georgia":"bold 26px Arial";
    c.fillText(site.name,128,30,240);
    c.fillStyle="#7fffe0";
    c.font="bold 13px Arial";
    c.fillText(uses[site.type].toUpperCase()+"   /   ↓  ENTRANCE",128,51,238);
    c.restore();
    for(const {face} of site.doors) {
      const start=positions.length/3;
      for(const v of [0,1]) for(const u of [0,1]){
        positions.push(site.x+face*(u-.5)*7,3.61+v*1.7,site.z+face*(site.d+2.02));
        uv.push((col*256+2+252*u)/4096,1-(row*64+62-60*v)/2048);
      }
      for(const n of [0,1,2,2,1,3]) indices.push(start+n);
    }
  });
  const geo=new T.BufferGeometry();
  geo.setAttribute("position",new T.Float32BufferAttribute(positions,3));
  geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return new T.Mesh(geo,new T.MeshBasicMaterial({map}));
}
