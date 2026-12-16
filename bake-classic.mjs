import {cityPlan} from './city-plan.js';
import {design} from './structure.js';
const sites=[];
for(const t of cityPlan('classic').tiles)for(const {x,z,w,d,type} of t.lots){
 const {rects,roof}=design(x,z,type,w,d,t.salt);
 for(const [l,a,r,b] of rects)sites.push({rings:[[[x+l,z+a],[x+l,z+b],[x+r,z+b],[x+r,z+a]]],height:roof});
}
console.log(JSON.stringify({sites}));
