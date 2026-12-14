// Keep traffic on the avenue grid. Split the buildable land independently
// on each side of a pedestrian lane, or reserve a whole block for one site.
export function parcels(x,z,salt=0) {
  let state=((x+500)*1009+z+501)^salt;
  function roll(n) {
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    return Math.floor(state/4294967296*n);
  }
  const lots=[];
  function plot(cx,cz,w,d,a,b) {
    const uses = w>23 && d>22 ? [0,1,3,4,5,6,8,9]
      : w>23 ? [0,1,2,5,6,8] : [0,1,2,2,3,4,5,7,7,8,9];
    lots.push({x:x+cx,z:z+cz,w,d,a,b,type:uses[roll(uses.length)]});
  }
  const pattern=roll(10);
  if (!pattern) plot(0,0,26+roll(8),24+roll(8),1,1);
  else if (pattern===1) {
    for (const a of [-1,1]) plot(a*18,0,14+roll(3),23+roll(9),a,a);
  } else {
    const lane=roll(3)-1;
    for (const b of [-1,1]) {
      // Leave at least eight metres between facing doors so the canopies
      // and interaction ranges of opposite buildings never overlap.
      const d=14-b*lane-(roll(2) && !lane ? 1 : 0);
      const cz=b*(32-d);
      if (pattern===2 || (pattern<=6 && b===(pattern%2?1:-1))) {
        plot(roll(5)-2,cz,24+roll(9),d,1,b);
      } else {
        const split=roll(7)-3;
        for(const a of [-1,1]){
          const w=15-a*Math.sign(split)+roll(2);
          plot(a*(34-w),cz,w,d,a,b);
        }
      }
    }
  }
  return lots;
}

export const uses = ["Office","Hotel","Restaurant","Police","Bank","Department Store",
  "Shopping Center","Street Retail","Apartments","Condominiums","Warehouse"];
const first = ["Westcoast Realty","The Meridian","Steak King","Central Precinct",
  "Bank of Terminro","Harrison's","Harbor Galleria","Corner Market","Alder Court","The Pinnacle","Breakwater Freight"];
const districts = ["Bayside","Maple","Hudson","Granite","Sunset","Fairview","Riverside",
  "Linden","Eastgate","Oakwood","Pacific","Beacon","Sterling","Ashford","Hillcrest","Vista"];
const brands = [
  ["Realty","Design","Legal","Partners","Media","Engineering"],
  ["Grand","Suites","Inn","Hotel","Lodge"],
  ["Grill","Bistro","Noodles","Trattoria","Sushi","Steakhouse","Kitchen"],
  ["Precinct","Police HQ","Patrol","Station"],
  ["Credit Union","Trust","Bank","Savings","Capital"],
  ["Outfitters","Emporium","Home","Dept. Store","Exchange"],
  ["Arcade","Plaza","Mall","Shops","Center"],
  ["Flowers","Books","Pharmacy","Bikes","Electronics","Market","Fashion"],
  ["Gardens","Heights","Court","Flats","Terrace"],
  ["Residences","Towers","Lofts","House","Point"],
  ["Cargo","Storage","Logistics","Freight","Supply","Shipping"],
];
export function nameSites(sites) {
  const counts = uses.map(()=>0);
  // Put the signature businesses within walking distance of the start.
  for(const s of [...sites].sort((a,b)=>Math.hypot(a.x,a.z)-Math.hypot(b.x,b.z))) {
    const i=counts[s.type]++;
    const suffix=brands[s.type];
    const n=i-1, cycle=districts.length*suffix.length;
    s.name = !i ? first[s.type] : districts[n%districts.length]+" "+
      suffix[(n+Math.floor(n/districts.length))%suffix.length]+
      (n>=cycle?" "+(1+Math.floor(n/cycle)):"");
  }
}
