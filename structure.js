export const stair = { x: -3, halfWidth: 2, end: 5 };
export const lift = { x: 4, halfWidth: 1.65, end: 1.65 };
const heights = [[5,8],[5,7],[2,3],[2,4],[3,6],[3,5],[2,4],[2,3],[4,6],[5,8],[2,3]];

export function design(x,z,type,w,d,salt=0) {
  const hash = Math.imul(x+513,73856093)^Math.imul(z+507,19349663)^salt;
  const seed = (hash ^ (hash>>>16))>>>0;
  const [low,high] = heights[type];
  const count = low + (seed%97)%(high-low+1);
  const levels = Array.from({length:count},(_,i)=>4*i);
  const shape = type===2 || type===10 ? "block" : ["block","ell",w>=17?"court":"block","block"][(seed>>>9)%4];
  // A through lobby separates the full west wing and the variable east wing.
  const rects = [[-w,-d,8,d]];
  const wings = [[-1,-d,d]];
  if (shape==="court") {
    rects.push([8,-d,w,-5],[8,5,w,d],[15,-5,w,5]);
    wings.push([1,-d,-5],[1,5,d]);
  } else {
    const start = shape==="ell" ? 0 : -d;
    rects.push([8,start,w,d]);
    wings.push([1,start,d]);
  }
  return {w,d,seed,shape,levels,roof:count*4,rects,wings};
}

export function shell({w,d,roof,shape}) {
  const walls=[];
  function run(axis,position,l,r,base=0) {
    const mid=(l+r)/2, height=roof-base;
    walls.push(axis==="x" ? [position,base+height/2,mid,0.4,height,r-l]
      : [mid,base+height/2,position,r-l,height,0.4]);
  }
  run("x",-w+0.2,-d,d);
  run("x",w-0.2,shape==="ell"?0:-d,d);
  for (const face of [-1,1]) {
    const z=face*(d-0.2);
    run("z",z,-w,-2);
    run("z",z,2,shape==="ell" && face<0 ? 8 : w);
    run("z",z,-2,2,3.4);
  }
  if (shape==="ell") {
    run("x",7.8,-d,0.4);
    run("z",0.2,8,w);
  }
  if (shape==="court") {
    run("x",7.8,-5,-1.2);
    run("x",7.8,1.2,5);
    run("x",7.8,-1.2,1.2,3.4);
    run("x",15.2,-5,5);
    for (const s of [-1,1]) run("z",s*5.2,8,15.4);
  }
  return walls;
}

// Check every rectangle between consecutive edges, including narrow seams
// that a fixed sampling grid can miss. Allow only floating point roundoff.
function cover(name, area, rectangles) {
  const [left, right, bottom, top] = area;
  const edges = [left, right];
  for (const [a, b] of rectangles) edges.push(Math.max(left,a), Math.min(right,b));
  edges.sort((a,b) => a-b);
  rectangles.sort((a,b) => a[2]-b[2]);
  for (let i=1; i<edges.length; i++) {
    const x = (edges[i-1]+edges[i])/2;
    if (x<left || x>right || edges[i]-edges[i-1]<1e-6) continue;
    let end = bottom;
    for (const [a,b,c,d] of rectangles) {
      if (a>x || b<x) continue;
      if (c>end+1e-6) break;
      end = Math.max(end,d);
    }
    if (end<top-1e-6) throw Error(name+" gap at local coordinates "+x+", "+end);
  }
}

export function auditFloors(local,{levels,roof,rects}) {
  for (const y of [...levels, roof]) {
    const spans = [];
    for (const {layer,box:{min,max}} of local)
      if (layer==="slab" && Math.abs(max.y-y-0.12)<1e-6)
        spans.push([min.x,max.x,min.z,max.z]);
    if (y>0 && y<roof)
      for (const {x,halfWidth,end} of [stair,lift])
        spans.push([x-halfWidth,x+halfWidth,-end,end]);
    for (const [l,t,r,b] of rects) cover("Floor at "+y,[l,r,t,b],spans);
  }
}


export function auditShell(site) {
  const boxes = [...site.walls,...site.doors].map(item=>item.box);
  // Open ground-floor arch between the lobby and the enclosed garden.
  if(site.shape==="court") boxes.push({min:{x:7.6,y:0,z:-1.2},max:{x:8,y:3.4,z:1.2}});
  for (const [x,,z,w,,d] of shell(site)) {
    const axis=w<1?"x":"z", along=w<1?"z":"x";
    const plane=w<1?x:z, mid=w<1?z:x, half=(w<1?d:w)/2;
    const spans=[];
    for (const {min,max} of boxes)
      if (min[axis]<=plane+1e-6 && max[axis]>=plane-1e-6)
        spans.push([min[along],max[along],min.y,max.y]);
    cover("Building "+site.x+","+site.z+" wall "+axis+plane,[mid-half,mid+half,0,site.roof],spans);
  }
}
