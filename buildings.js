import { directory } from "./signage.js";
import * as T from "three";
import { furniture } from "./kit.js";
import { elevator } from "./elevator.js";
import { surface, tile, ceiling, brick } from "./finishes.js";

const v = (x, y, z) => new T.Vector3(x, y, z);
export const bounds = (x, y, z, w, h, d) =>
  new T.Box3(
    v(x - w / 2, y - h / 2, z - d / 2),
    v(x + w / 2, y + h / 2, z + d / 2),
  );
const inside = (p, b) => b.rects.some(([l,t,r,d])=>p.x-b.x>=l && p.x-b.x<=r && p.z-b.z>=t && p.z-b.z<=d);
import { design, stair, lift as shaft, auditShell, auditFloors } from "./structure.js";
import { frontage } from "./facade.js";
import { floorPlan } from "./rooms.js";
export function buildings(scene, box, plan, facade) {
  const sites = [], active = new Set();
  const doorGeo = new T.BoxGeometry(1, 1, 1),
    doorMat = new T.MeshStandardMaterial({color:0x354450,metalness:0.48,roughness:0.36}),
    paneMat = new T.MeshStandardMaterial({color:0x7faabc,transparent:true,opacity:0.27,roughness:0.22});
  const doorLeaves = new T.InstancedMesh(doorGeo,doorMat,8000),
    doorPanes = new T.InstancedMesh(doorGeo,paneMat,1600),
    transform = new T.Object3D();
  scene.add(doorLeaves,doorPanes);
  function doorMatrix(x,z,side,face,angle,y,width,height,depth,offset=0.92) {
    transform.position.set(x+side*1.85,y,z);
    transform.rotation.set(0,angle,0);
    transform.position.x += Math.cos(angle) * (-side*offset);
    transform.position.z -= Math.sin(angle) * (-side*offset);
    transform.scale.set(width,height,depth);
    transform.updateMatrix();
    return transform.matrix;
  }
  function setDoor(door, leaf, angle) {
    const side = leaf ? 1 : -1;
    const matrix = (...args)=>doorMatrix(door.px,door.pz,side,door.face,angle,...args);
    const index = (door.index+leaf)*5;
    doorLeaves.setMatrixAt(index,matrix(0.3,1.84,0.4,0.14));
    doorLeaves.setMatrixAt(index+1,matrix(3.29,1.84,0.22,0.14));
    doorLeaves.setMatrixAt(index+2,matrix(1.84,0.11,2.68,0.14,0.055));
    doorLeaves.setMatrixAt(index+3,matrix(1.84,0.11,2.68,0.14,1.785));
    doorLeaves.setMatrixAt(index+4,matrix(1.42,0.07,0.74,0.3,1.58));
    doorPanes.setMatrixAt(door.index+leaf,matrix(1.84,1.63,2.68,0.04));
  }
  const fixtureMaterial = new T.MeshBasicMaterial({ color: 0xe9fcff });
  function createInterior(site) {
  const {levels,roof,d,rects} = site;
  const interiors = new T.Group(), local = [];
  const trim = 0x19344b,
    blue = 0x29b6dc;
  function solid(layer, x, y, z, w, h, d, color) {
    if (color === undefined) {
      local.push({ layer, box: bounds(x, y, z, w, h, d) });
      return;
    }
    const material = layer === "shaft" || layer === "rail" ? brick : color;
    const mesh = box(interiors, material, x, y, z, w, h, d);
    local.push({ layer, box: new T.Box3().setFromObject(mesh) });
    if (material.isMaterial) surface(mesh, material);
  }
  function label(text, x, y, z, angle = 0) {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 96;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#132d40";
    ctx.fillRect(0, 0, 512, 96);
    ctx.fillStyle = "#8eeaff";
    ctx.font = "bold 52px Arial";
    ctx.textAlign = "center";
    ctx.fillText(text, 256, 66);
    const map = new T.CanvasTexture(c);
    map.colorSpace = T.SRGBColorSpace;
    const sign = new T.Mesh(
      new T.PlaneGeometry(3, 0.56),
      new T.MeshBasicMaterial({ map }),
    );
    sign.position.set(x, y, z);
    sign.rotation.y = angle;
    interiors.add(sign);
  }
  function furnish(name, x, y, z, angle = 0) {
    const obj = furniture(name);
    obj.userData.kind = name;
    obj.position.set(x, y, z);
    obj.rotation.y = angle;
    interiors.add(obj);
    const bounds = new T.Box3().setFromObject(obj);
    local.push({ layer: "furniture", box: bounds });
    if (name !== "monitor") {
      const size = bounds.getSize(new T.Vector3());
      const shade = new T.Mesh(shadowPlane, contact);
      shade.rotation.x = -Math.PI / 2;
      shade.scale.set(size.x * 1.5 + 0.3, size.z * 1.5 + 0.3, 1);
      shade.position.set(x, y + 0.004, z);
      interiors.add(shade);
    }
  }
  const shadowPlane = new T.PlaneGeometry();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 96;
  const context = canvas.getContext("2d");
  const gradient = context.createRadialGradient(48, 48, 0, 48, 48, 48);
  gradient.addColorStop(0, "#130e0b99");
  gradient.addColorStop(0.55, "#130e0b55");
  gradient.addColorStop(1, "#130e0b00");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 96, 96);
  const contact = new T.MeshBasicMaterial({
    map: new T.CanvasTexture(canvas),
    transparent: true,
    depthWrite: false,
  });
  // Stack the three flights directly over each other. Each landing has
  // a descending flight at +Z and an ascending flight at -Z.
  for (const y of [...levels,roof]) {
    for (const [l,t,r,b] of rects) {
      const plate=(x1,z1,x2,z2)=>solid("slab",(x1+x2)/2,y||0.06,(z1+z2)/2,x2-x1,y?0.24:0.12,z2-z1,y===roof?ceiling:tile);
      let left=l;
      if(y && y!==roof && l<0) for(const {x,halfWidth,end} of [stair,shaft]){
        plate(left,t,x-halfWidth,b);
        plate(x-halfWidth,t,x+halfWidth,-end);
        plate(x-halfWidth,end,x+halfWidth,b);
        left=x+halfWidth;
      }
      plate(left,t,r,b);
    }
  }
  auditFloors(local,site);
  for (const s of [-1,1]) {
    solid("rail", stair.x + s*1.89, roof/2, 0, 0.22, roof, 10, trim);
    solid("shaft", 4 + 1.74*s, roof/2, 0, 0.18, roof, 3.6, trim);
  }
  solid("shaft", 4, roof/2, 1.72, 3.5, roof, 0.2, trim);
  // Close the underside of the first flight and the nonexistent roof flight.
  solid("rail", stair.x, 1.8, stair.end, 4, 3.6, 0.12, trim);
  solid("rail", stair.x, roof-1.88, -stair.end, 4, 4, 0.12, trim);
  for (const y of levels) {
    if (y < roof-4) {
      for (let i=0; i<20; i++)
        solid("step", stair.x, y+i*0.2+0.22, -4.75+i*0.5, 3.6, 0.2, 0.5);
      for (let i=0; i<7; i++) {
        const flight = furniture("stairs");
        flight.rotation.y = Math.PI/2;
        flight.scale.set(10/7, 4/(7*0.59), 1.77);
        flight.position.set(stair.x, y+0.12+4*i/7, -5+10*i/7);
        interiors.add(flight);
      }
      label("STAIRS  ↑  0"+(y/4+2), stair.x, y+3, -5.12, Math.PI);
    }
    if (y>0) label("STAIRS  ↓  0"+y/4, stair.x, y+2.35, 5.12);
    label("LIFT   /   0" + (y / 4 + 1), 4, y + 3.18, -1.85, Math.PI);
    box(interiors, blue, 4, y + 0.15, -2, 3.4, 0.03, 0.45);
    for (const side of [-1,1])
      solid("jamb",4+side*1.45,y+1.39,-1.77,0.72,2.66,0.25);
    solid("lintel",4,y+3.27,-1.72,3.6,1.22,0.16);
    for (const a of [-1, 1])
      for (const b of [-1, 1]) furnish("plant", a * 6.6, y + 0.12, b * (d-2));
    // Room partitions and furnishings are supplied by the building's plan.
    for (const z of [-11, 11])
      for (const x of [-12, 0, 12]) if (inside({x:site.x+x,z:site.z+z},site))
        box(
          interiors,
          fixtureMaterial,
          x,
          y + 3.72,
          z,
          4,
          0.06,
          0.62,
        );
  }
    const plan = floorPlan(site,box,label);
    interiors.add(plan.model);
    const roomDoors = plan.entries.map(entry=>({
      ...entry, layer:"roomDoor",progress:0,box:entry.box.clone()
    }));
    const setLift = elevator(interiors,box,levels);
    interiors.position.set(site.x,0,site.z);
    // Keep the structural plates and shaft visible at all heights. Furnishings
    // on other storeys are hidden by the slab when viewed from indoors.
    const floors=levels.map(()=>[]);
    for (const child of plan.model.children) {
      const index=Math.floor(child.position.y/4);
      if (floors[index]) floors[index].push(child);
    }
    const dispose=()=>{
      interiors.traverse(o=>{
        if(o.isInstancedMesh) o.dispose();
        if (o.geometry?.userData.roomSurface) o.geometry.dispose();
        if (o.geometry?.type==="PlaneGeometry" && !o.geometry.userData.shared && o.material.map?.isCanvasTexture) {
          o.geometry.dispose();o.material.map.dispose();o.material.dispose();
        }
      });
    };
    return {room:interiors,layout:plan.model,setLift,roomDoors,floors,dispose,local:local.concat(plan.solids)};
  }
  function ensure(site) {
    if (!site.interior) {
      site.interior=createInterior(site);
      active.add(site);
    }
    return site.interior;
  }
  function add({x,z,a,b,type,w,d:depth},salt) {
    const site={x,z,type,walls:[],doors:[],...design(x,z,type,w,depth,salt)};
    const {levels,d}=site;
    frontage(facade,box,site,a,b);
    const makeDoor=(face,index)=>({
      px:x,pz:z+face*(d-0.2),side:face,face,index,open:false,angles:[0,0],
      layer:"door",box:bounds(0,1.7,face*(d-0.2),4,3.4,0.4)
    });
    site.doors.push(makeDoor(b,sites.length*4),makeDoor(-b,sites.length*4+2));
    auditShell(site);
    site.openings = levels.map(() => 0);
    site.gates = levels.map(y => ({
      layer:"liftDoor", box:bounds(4,y+1.4,-1.7,2.2,2.56,0.12)
    }));
    sites.push(site);
    for (const door of site.doors) {
    for (let sideIndex=0;sideIndex<2;sideIndex++) setDoor(door,sideIndex,0);
    }
    doorPanes.count=sites.length*4;
    doorLeaves.count=doorPanes.count*5;
    doorLeaves.instanceMatrix.needsUpdate=doorPanes.instanceMatrix.needsUpdate=true;

  }
  // Only light nearby fixtures. Keep a fixed light count as the player moves.
  const fixtures = Array.from({ length: 4 }, () => {
    const lamp = new T.PointLight(0xffeed6, 0, 10, 2);
    scene.add(lamp);
    return lamp;
  });
  let ride = null;
  let waterWalk = 0;
  function update(p, dt, use) {
    waterWalk = Math.max(0,waterWalk-dt);
    const nearby = [];
    for (const site of active) {
      const dist=Math.max(Math.abs(site.x-p.x)-site.w,Math.abs(site.z-p.z)-site.d);
      site.interior.room.visible=dist<=42;
      if(dist>56) {
        scene.remove(site.interior.room);
        site.interior.dispose();
        site.interior=null;
        active.delete(site);
      }
    }
    for (const site of sites) {
      const x = p.x - site.x,
        z = p.z - site.z;
      if (Math.abs(x) > site.w+42 || Math.abs(z) > site.d+42) continue;
      for (const dx of [-12, 0, 12])
        for (const dz of [-11, 0, 11]) {
        const position = v(site.x + dx, Math.floor(p.y / 4) * 4 + 3.5, site.z + dz);
          const distance = position.distanceTo(p);
          if (distance < 10) nearby.push({ position, distance });
        }
      const {room,layout,setLift,roomDoors,floors}=ensure(site);
      const indoors=inside(p,site);
      const visibleLevel=indoors ? Math.floor(p.y/4) : -1;
      if (room.userData.level!==visibleLevel) {
        room.userData.level=visibleLevel;
        floors.forEach((objects,i)=>{
          const visible=indoors ? Math.abs(i-visibleLevel)<=1 : i===0;
          for (const obj of objects) obj.visible=visible;
        });
      }
      if(!room.parent) scene.add(room);
      const {levels}=site;
      for (const entry of roomDoors) {
        const near = Math.abs(p.y-entry.base)<2 && Math.abs(x-entry.x)<2.6 &&
          Math.abs(z-entry.z)<entry.gap/2+0.7;
        entry.progress = T.MathUtils.clamp(entry.progress+(near?1:-1)*dt*2.8,0,1);
        const shift = entry.gap*T.MathUtils.smoothstep(entry.progress,0,1);
        layout.children[entry.index].position.z = entry.z-shift;
        entry.box.min.z = entry.z-entry.gap/2-shift;
        entry.box.max.z = entry.z+entry.gap/2-shift;
      }
      for(const door of site.doors){
      const distance = Math.hypot(p.x-door.px,p.z-door.pz);
      if (use && distance<3.5 && p.y<2 && (!door.open || distance>2.2))
        door.open = !door.open;
      if (Math.abs(Math.abs(door.angles[0]) - (door.open ? 1.25 : 0)) > 0.001) {
        for (let side=0;side<2;side++) {
          const direction=side===0?-1:1;
          door.angles[side]=T.MathUtils.damp(door.angles[side],door.open ? direction*(door.side<0?1.25:-1.25) : 0,8,dt);
          setDoor(door,side,door.angles[side]);
        }
        door.passable = Math.abs(door.angles[0]) > 0.85;
        doorLeaves.instanceMatrix.needsUpdate=doorPanes.instanceMatrix.needsUpdate=true;
      }
      }
      const riding = ride?.site === site;
      const level = T.MathUtils.clamp(Math.round((p.y-0.12)/4),0,levels.length-1);
      const near = Math.abs(x-4)<1.8 && z>-4.7 && z<1.65;
      for (let i=0;i<levels.length;i++) {
        const open = near && i===level && (!riding || ride.t===1);
        site.openings[i] = T.MathUtils.clamp(site.openings[i]+(open?1:-1)*dt/0.62,0,1);
      }
      if (riding && ride.t===1) {
        if (site.openings[level]===1) ride=null;
      } else if (riding && site.openings.every(value=>value===0)) {
        ride.t = Math.min(1,ride.t+dt/ride.duration);
        p.y = T.MathUtils.lerp(ride.from,ride.to,T.MathUtils.smoothstep(ride.t,0,1));
      }
      setLift(riding ? p.y : levels[level]+0.12,site.openings);
    }
    nearby.sort((a, b) => a.distance - b.distance);
    fixtures.forEach((lamp, i) => {
      const fixture = nearby[i];
      if (fixture) lamp.position.copy(fixture.position);
      lamp.intensity = fixture
        ? 24 * (1 - T.MathUtils.smoothstep(fixture.distance, 6, 10))
        : 0;
    });

  }
  function floor(p, support = p.y) {
    if(waterWalk && support<1 && sites.some(s=>s.shape==="court" &&
      Math.abs(p.x-s.x-11.5)<2.55 && Math.abs(p.z-s.z)<2.05)) return 0.4;
    const site = sites.find((s) => inside(p, s));
    if (!site)
      return plan.roads.x.some(x=>Math.abs(p.x-x)<=10) ||
        plan.roads.z.some(z=>Math.abs(p.z-z)<=10) ? 0 : 0.11;
    const x = p.x - site.x,
      z = p.z - site.z;
    if (Math.abs(x-stair.x)<stair.halfWidth && Math.abs(z)<stair.end) {
      const rise = (z+stair.end)*2/stair.end;
      const flight = T.MathUtils.clamp(Math.round((support-0.12-rise)/4),0,site.levels.length-2);
      return flight*4 + rise + 0.12;
    }
    return T.MathUtils.clamp(Math.round((support-0.12)/4),0,site.levels.length-1)*4 + 0.12;
  }
  function hint(p) {
    const site = sites.find((s) => inside(p, s));
    if(p.y<2) for(const s of sites) for(const door of s.doors)
      if(Math.hypot(p.x-door.px,p.z-door.pz)<3.5)
        return s.name+" · "+(door.open?"ENTRANCE":"E / RB  OPEN DOORS");
    if (!site) return plan.tileAt(p).label.toUpperCase();
    if (ride) return "LIFT  /  "+(ride.t===0?"CLOSING":ride.t===1?"ARRIVED":"MOVING")+"  ·  0"+(ride.target+1);
    if (Math.abs(p.x-site.x-4)<1.25 && Math.abs(p.z-site.z)<1.15)
      return "LIFT  ·  E / RB  CHOOSE FLOOR";
    if (Math.abs(p.x-site.x-4)<1.8 && p.z-site.z>-4.7 && p.z-site.z<1.65)
      return "LIFT  ·  STEP INSIDE";
    return site.name + "  /  FLOOR " + String(Math.floor(p.y / 4)+1).padStart(2,"0") + " OF "+String(site.levels.length).padStart(2,"0");
  }
  return {
    sites,
    signs:()=>scene.add(directory(sites)),
    ensure,
    set waterWalk(seconds){waterWalk=seconds},
    add,
    update,
    floor,
    hint,
    cabin(p) {
      if (ride) return;
      const site = sites.find(s=>Math.abs(p.x-s.x-4)<1.25 && Math.abs(p.z-s.z)<1.15);
      const current = Math.round((p.y-0.12)/4);
      if(!site) return;
      const {levels}=site;
      if (Math.abs(p.y-levels[current]-0.12)>0.08) return;
      return {current, levels, name:site.name, go(target) {
        if (target===current || !levels.includes(levels[target])) return;
        const to = levels[target]+0.12;
        ride = {site, target, from:p.y, to, t:0, duration:1+Math.abs(to-p.y)/3};
      }};
    },
    get riding() {
      return !!ride;
    },
    reset() {
      waterWalk = 0;
      ride = null;
    },
  };
}
