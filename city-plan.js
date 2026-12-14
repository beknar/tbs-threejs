import { parcels } from "./lots.js";

export const defaultSeed = "classic";
export function normalizeSeed(raw) {
  return (raw ?? "").trim().normalize("NFC").slice(0,48).trim() || defaultSeed;
}

// Independent streams keep a change to a tree or road from rerolling lots.
export function hash(text) {
  let h=2166136261;
  for(const ch of text) h=Math.imul(h^ch.codePointAt(0),16777619);
  h=Math.imul(h^(h>>>16),0x7feb352d);
  h=Math.imul(h^(h>>>15),0x846ca68b);
  return (h^(h>>>16))>>>0;
}
export function stream(key) {
  let n=hash(key);
  return ()=>{
    n=(Math.imul(n,1664525)+1013904223)>>>0;
    return n/4294967296;
  };
}

const zones=[
  {name:"Financial Quarter",types:[0,0,1,4,4,5,6]},
  {name:"Garden Heights",types:[8,8,9,9,2,7]},
  {name:"Market District",types:[2,5,6,7,7,1]},
  {name:"Port District",types:[10,10,10,0,3,7]},
];
export function cityPlan(raw) {
  const seed=normalizeSeed(raw), classic=seed===defaultSeed;
  const roads={};
  for(const axis of ["x","z"]) {
    const random=stream(seed+"/roads/"+axis);
    const skip=[-100*(1+Math.floor(random()*4)),100*(1+Math.floor(random()*4))];
    roads[axis]=Array.from({length:11},(_,i)=>100*i-500)
      .filter(n=>classic || !skip.includes(n));
  }
  const blocks=[];
  for(const [i,left] of roads.x.slice(0,-1).entries())
    for(const [j,top] of roads.z.slice(0,-1).entries()){
      const right=roads.x[i+1], bottom=roads.z[j+1];
      blocks.push({x:(left+right)/2,z:(top+bottom)/2,w:right-left-20,d:bottom-top-20});
    }
  const tiles=[];
  const order=zones.map((zone,i)=>({zone,rank:hash(seed+"/zone/"+i)})).sort((a,b)=>a.rank-b.rank);
  for(let x=-450;x<=450;x+=100) for(let z=-450;z<=450;z+=100){
    const zone=order[Number(x>0)*2+Number(z>0)].zone;
    const salt=classic?0:hash(seed+"/lot/"+x+"/"+z);
    const label=classic || Math.max(Math.abs(x),Math.abs(z))<150?"Central District":zone.name;
    const lots=parcels(x,z,salt);
    if(label===zone.name){
      const roll=stream(seed+"/uses/"+x+"/"+z);
      for(const lot of lots) if(roll()<.56) lot.type=zone.types[Math.floor(roll()*zone.types.length)];
    }
    tiles.push({x,z,salt,label,lots});
  }
  if(!classic) for(const zone of zones){
    const candidates=tiles.filter(t=>t.label===zone.name).sort((a,b)=>a.salt-b.salt);
    for(const t of candidates.slice(0,2)){
      t.land=zone===zones[3]?"harbor":"park";
      t.lots=[];
    }
  }
  function tileAt(p) {
    const index=n=>Math.max(0,Math.min(9,Math.floor((n+500)/100)));
    return tiles[index(p.x)*10+index(p.z)];
  }
  return {seed,roads,blocks,tiles,tileAt};
}
