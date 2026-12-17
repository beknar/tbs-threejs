import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const models=(await new GLTFLoader().loadAsync("/products.glb")).scene;
const stock=[
  ["Carton","HARVEST","CORN FLAKES","#e5a125","3.49"],
  ["Drink","GROVE","ORANGE","#e35c20","2.29"],
  ["Tin","RIO","TOMATO","#b9382b","1.49"],
  ["Jar","BRAMBLE","BERRY JAM","#82214b","4.50"],
  ["Carton","ALPINE","ROLLED OATS","#337e68","4.29"],
  ["Drink","FJORD","MINERAL","#1688a0","1.89"],
  ["Tin","MOKA","COFFEE","#58382f","6.50"],
  ["Jar","BLOOM","HONEY","#d78d31","5.99"],
  ["Carton","LUMEN","EARBUDS","#28354d","39.00"],
  ["Drink","MIST","BODY WASH","#307676","7.50"],
  ["Carton","PIXEL","POCKET CAM","#7043a6","69.00"],
  ["Jar","FLEUR","BODY CREAM","#b96b85","9.95"],
];
// Each atlas cell contains a wraparound package and its own shelf-edge ticket.
const sheet=document.createElement("canvas");
sheet.width=2048;sheet.height=1536;
const pen=sheet.getContext("2d");
stock.forEach(([shape,brand,product,color,price],i)=>{
  pen.save();pen.translate(i%4*512,Math.floor(i/4)*512);
  pen.fillStyle=color;pen.fillRect(0,0,512,512);
  pen.fillStyle="#172334";pen.fillRect(0,0,512,shape==="Jar"?89:49);
  pen.fillRect(0,389,512,12);
  pen.fillStyle="#fff1cd";pen.fillRect(0,144,512,112);
  pen.fillStyle="#172334";pen.textAlign="center";
  pen.font="900 34px Arial";pen.fillText(brand,256,194,120);
  pen.font="bold 18px Arial";pen.fillText(product,256,227,115);
  for(let j=0;j<30;j++)pen.fillRect(49+j*2,165,1+j%2,68);
  pen.fillStyle="#fff1cd";
  pen.beginPath();pen.arc(256,314,39,0,Math.PI*2);pen.fill();
  pen.fillStyle=color;pen.font="bold 54px Georgia";pen.fillText(brand[0],256,331);
  pen.fillStyle="#ffedb1";pen.fillRect(0,412,512,100);
  pen.fillStyle="#151e29";pen.font="bold 46px Arial";pen.fillText(product,140,477,250);
  pen.font="900 75px Arial";pen.fillText("$"+price,385,487,209);
  pen.restore();
});
const map=new T.CanvasTexture(sheet);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
const finish=new T.MeshStandardMaterial({map,roughness:.51,side:T.DoubleSide});
function mapped(source,id,ticket=false){
  const geo=source.index?source.toNonIndexed():source.clone();
  for(const key of Object.keys(geo.attributes))if(!["position","normal","uv"].includes(key))geo.deleteAttribute(key);
  const uv=geo.attributes.uv;
  for(let i=0;i<uv.count;i++){
    const u=uv.getX(i),v=uv.getY(i);
    uv.setXY(i,(id%4*512+3+u*506)/2048,
      1-(Math.floor(id/4)*512+(ticket?416:3)+(ticket?1-v:v)*(ticket?92:397))/1536);
  }
  return geo;
}
// Bake each 1.6 m facing once. Repeated racks reuse geometry, material and texture.
const rows=new Map();
function facing(id){
  if(rows.has(id))return rows.get(id);
  const parts=[];
  for(let section=0;section<2;section++){
    const sku=id+section,shape=stock[sku][0],x=section*.8-.4;
    const [count,r,h]=({Carton:[4,.089,.34],Drink:[6,.056,.295],Tin:[6,.058,.165],Jar:[5,.069,.19]})[shape];
    const source=models.getObjectByName(shape).geometry;
    for(let k=0;k<count;k++){
      const item=mapped(source,sku);
      item.scale(r,h,r).translate(x+((k+.5)/count-.5)*.79,0,0);
      parts.push(item);
    }
    parts.push(mapped(new T.PlaneGeometry(.285,.054),sku,true).translate(x,-.031,.124));
  }
  const row=mergeGeometries(parts);
  rows.set(id,row);
  return row;
}
const displays=new Map();
export function merchandise(group,type,seed,x,y,z,width,depth){
  const sections=Math.max(1,Math.floor(width/1.6));
  const variety=type===7?4:6;
  const first=(seed>>>0)%variety;
  const key=[width,depth,variety,first].join("/");
  if(!displays.has(key)){
    const parts=[];
    for(const side of [1,-1])for(let i=0;i<sections;i++){
      const sku=2*((first+i+(side===1?0:1))%variety);
      const row=facing(sku).clone();
      if(side<0)row.rotateY(Math.PI);
      row.translate(((i+.5)/sections-.5)*width,0,side*(depth/2-.116));
      parts.push(row);
    }
    displays.set(key,mergeGeometries(parts));
  }
  const mesh=new T.Mesh(displays.get(key),finish);
  mesh.name="Priced merchandise";
  mesh.position.set(x,y,z);
  mesh.receiveShadow=true;
  group.add(mesh);
  return mesh;
}
