import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const cloth=new T.MeshStandardMaterial({vertexColors:true,roughness:.83,side:T.DoubleSide});
const cache=new Map();
const V=T.Vector3;
const cream=0xf1eee1, brass=0xe6b859, leather=0x241d1c;
const casual=[0x286e76,0x9c453d,0x657344,0xb26b34,0x475991,0x713f64];

// Make fitted outer layers in joint space. Meshes on the same joint share one draw.
export function dress(g,type,id){
  const police=type===3,guard=(type===4||type===6)&&id%3===0;
  const uniform=police||guard, suit=!uniform && [0,1,4].includes(type);
  const cafe=type===2, cargo=type===10;
  const coat=uniform?(police?0x1b3353:0x353a41):suit?(type===1?0x692637:[0x243248,0x524b46,0x343845][id%3]):
    cafe?cream:cargo?0xda6924:casual[id%casual.length];
  const pants=suit||uniform?coat:[0x22374d,0x465872,0x564c43][id%3];
  const key=[type,id%12].join("/");
  const bone=name=>g.getObjectByName(name);
  if(!cache.has(key)){
    const groups=new Map();
    const h=bone("head").position.y, small=h<1.5, broad=id%4>=2;
    function add(joint,geo,color){
      const a=geo.index?geo.toNonIndexed():geo;
      for(const attr of Object.keys(a.attributes))if(attr!=="position")a.deleteAttribute(attr);
      const rgb=new T.Color(color),values=new Float32Array(a.attributes.position.count*3);
      for(let i=0;i<values.length;i+=3)rgb.toArray(values,i);
      a.setAttribute("color",new T.BufferAttribute(values,3));
      if(!groups.has(joint))groups.set(joint,[]);
      groups.get(joint).push(a);
    }
    function tube(joint,a,b,r1,r2,color){
      const axis=b.clone().sub(a);
      const geo=new T.CylinderGeometry(r2,r1,axis.length(),16);
      geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(new V(0,1,0),axis.normalize()));
      add(joint,geo.translate(...a.clone().lerp(b,.5).toArray()),color);
    }
    function oval(joint,x,y,z,w,height,d,color){
      add(joint,new T.SphereGeometry(1,16,10).scale(w,height,d).translate(x,y,z),color);
    }
    // Height relative to the neck, half width, front and back clearances in metres.
    const wide=broad?.012:0,belly=broad?.052:0;
    const profile=[
      [suit?.55:.60,.134,.098+belly,.109],
      [.63,.131,.098+belly,.108],
      [.72,.112,.101+belly,.099],
      [.82,.121,.109+belly*.4,.117],
      [.89,.13,.108,.125],
      [.935,.124,.085,.119],
      [.96,.095,.062,.095],
      [.972,.048,.036,.068]
    ].map(([y,w,f,b])=>[y,w*h+wide,f*h,b*h]);
    function point(x,y,lift=0){
      const i=Math.max(1,profile.findIndex(row=>row[0]>=y));
      const a=profile[i-1],b=profile[i];
      const at=j=>T.MathUtils.lerp(a[j],b[j],(y-a[0])/(b[0]-a[0]));
      const front=at(2),back=at(3);
      return [x,h*y,(front-back+(front+back)*Math.sqrt(Math.max(0,1-(x/at(1))**2)))/2+lift];
    }
    const faces=[];
    function ring(i,j){
      const [y,w,f,b]=profile[i],t=j*Math.PI/12;
      return [Math.sin(t)*w,y*h,(f-b+(f+b)*Math.cos(t))/2];
    }
    for(let i=1;i<profile.length;i++)for(let j=0;j<24;j++){
      const a=ring(i-1,j),b=ring(i-1,j+1),c=ring(i,j),d=ring(i,j+1);
      faces.push(...a,...b,...c,...c,...b,...d);
    }
    const triangles=xyz=>new T.BufferGeometry().setAttribute("position",new T.Float32BufferAttribute(xyz,3));
    add("root",triangles(faces),coat);
    function panel(color,rows,lift=.006){
      const xyz=[];
      for(let i=1;i<rows.length;i++){
        const [y,l,r]=rows[i-1],[v,a,b]=rows[i];
        const steps=Math.ceil(Math.abs(v-y)*120);
        const across=Math.ceil(Math.max(Math.abs(l-r),Math.abs(a-b))/.035);
        const edge=(j,k)=>point(T.MathUtils.lerp(T.MathUtils.lerp(l,r,k/across),
          T.MathUtils.lerp(a,b,k/across),j/steps),T.MathUtils.lerp(y,v,j/steps),lift);
        for(let j=0;j<steps;j++)for(let k=0;k<across;k++)
          xyz.push(...edge(j,k),...edge(j+1,k),...edge(j,k+1),
            ...edge(j,k+1),...edge(j+1,k),...edge(j+1,k+1));
      }
      add("root",triangles(xyz),color);
    }
    if(suit){
      panel(cream,[[.972,-.055,.055],[.8,0,0]]);
      panel(0x9f363c,[[.972,-.019,.019],[.946,-.009,.009],[.82,-.017,.017],[.8,0,0]],.012);
    }else if(cafe){
      panel(0x42322d,[[.875,-.098,.098],[.605,-.145,.145]],.009);
      for(const sign of [-1,1])panel(0x42322d,[[.964,.055*sign,.07*sign],[.875,.076*sign,.094*sign]]);
    }else if(!uniform){
      panel(0xd9d5c6,[[.972,-.055,.055],[.93,0,0]]);
    }
    for(const sign of [-1,1]){
      const side=sign===1?"L":"R",arm="upper_arm_"+side,leg="thigh_"+side;
      const fore="forearm_"+side,knee="shin_"+side;
      const elbow=bone(fore).position,shin=bone(knee).position;
      const origin=new V(),sleeve=small?.074:.082;
      oval(arm,0,0,0,sleeve,sleeve,sleeve,coat);
      tube(arm,origin,elbow.clone().multiplyScalar(1.06),sleeve,sleeve*.8,coat);
      // Forearms angle forward in the source rest pose, unlike the upper arm.
      const dir=new V(.63*sign,-1,small?.22:.12).normalize();
      tube(fore,dir.clone().multiplyScalar(-.027),dir.clone().multiplyScalar(small?.2:.236),sleeve*.8,.052,coat);
      tube(fore,dir.clone().multiplyScalar(small?.186:.218),dir.clone().multiplyScalar(small?.21:.244),.057,.055,suit?cream:coat);
      tube(leg,origin,shin.clone().multiplyScalar(1.06),small?.104:.12,.084,pants);
      tube(knee,new V(0,.038,0),new V(0,shin.y*.91,0),.087,.073,pants);
      tube(knee,new V(0,shin.y*.87,0),new V(0,shin.y*.93,0),.077,.078,pants);
      if(suit||uniform){
        const fold=new T.Color(coat).multiplyScalar(1.65);
        panel(fold,[[.972,.044*sign,.049*sign],[.93,.032*sign,.116*sign],
          [.918,.029*sign,.085*sign],[.907,.025*sign,.107*sign],[suit?.775:.88,0,0]],.017);
        panel(fold,[[.857,.054*sign,.134*sign],[.842,.055*sign,.134*sign]],.013);
      }
      if(uniform){
        panel(0x131d2a,[[.84,.055*sign,.135*sign],[.787,.055*sign,.131*sign]],.009);
        oval(arm,0,.069,0,.048,.022,.077,brass);
      }
    }
    if(uniform||suit){
      for(const y of [.755,.708,.661])oval("root",...point(0,y,.008),.008,.008,.006,uniform?brass:leather);
    }
    if(uniform){
      oval("root",...point(-.085,.877,.014),.021,.028,.008,brass);
      oval("head",0,.181,.015,.116,.069,.125,coat);
      oval("head",0,.163,.112,.11,.013,.095,leather);
      oval("head",0,.199,.137,.018,.023,.006,brass);
      add("root",new T.BoxGeometry(.058,.041,.019).translate(...point(0,.621,.009)),brass);
    }
    if(cargo)for(const y of [.69,.79])panel(0xf8df58,[[y,-.125,.125],[y-.027,-.125,.125]],.045);
    const parts=[];
    for(const [name,geometries] of groups){
      const geometry=mergeGeometries(geometries);
      geometry.computeVertexNormals();
      // Smooth coincident vertices across the curved panels but keep trim edges crisp.
      const {normal,position}=geometry.attributes;
      const normals=new Map();
      const vertex=i=>[position.getX(i),position.getY(i),position.getZ(i)].map(v=>Math.round(v*10000)).join();
      for(let i=0;i<normal.count;i++){
        const k=vertex(i),n=new V().fromBufferAttribute(normal,i);
        if(!normals.has(k))normals.set(k,n);
        else if(normals.get(k).dot(n)>.45)normals.get(k).add(n);
      }
      for(let i=0;i<normal.count;i++){
        const n=normals.get(vertex(i)).normalize();
        if(n.dot(new V().fromBufferAttribute(normal,i))>.45)normal.setXYZ(i,n.x,n.y,n.z);
      }
      parts.push([name,geometry]);
    }
    cache.set(key,parts);
  }
  for(const [name,geometry] of cache.get(key)){
    const garment=new T.Mesh(geometry,cloth);
    garment.name="Tailored "+name;garment.castShadow=true;
    bone(name).add(garment);
  }
  return {shirt:coat,pants};
}
