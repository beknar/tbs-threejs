import * as T from "three";

// Broad phase for street props. The repeated interior keeps a single set of
// local-space colliders and transforms queries into each intersected building.
export function collisions(buildings, cars, props) {
  const cells = new Map();
  const cell = (n) => Math.floor(n / 25);
  function visit(x1, z1, x2, z2, fn) {
    for (let x = cell(x1); x <= cell(x2); x++)
      for (let z = cell(z1); z <= cell(z2); z++)
        if (fn(x * 10000 + z)) return true;
    return false;
  }
  for (const item of props) {
    const { min, max } = item.box;
    visit(min.x, min.z, max.x, max.z, (key) => {
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(item);
    });
  }
  function query(loX, loZ, hiX, hiZ, test) {
    if (
      visit(loX, loZ, hiX, hiZ, (key) =>
        cells.get(key)?.some((o) => test(o, 0, 0)),
      )
    )
      return true;
    for (const c of cars) if (test(c, 0, 0)) return true;
    for (const site of buildings.sites) {
      const { x, z } = site;
      if (x + site.w < loX || x - site.w > hiX || z + site.d < loZ || z - site.d > hiZ)
        continue;
      for (const wall of site.walls) if (test(wall, x, z)) return true;
      const {local,roomDoors}=buildings.ensure(site);
      for (const item of local) if (test(item,x,z)) return true;
      for (const door of roomDoors) if (test(door,x,z)) return true;
      for (let i=0;i<site.gates.length;i++)
        if (site.openings[i]<0.96 && test(site.gates[i],x,z)) return true;
      for (const door of site.doors) if (!door.passable && test(door,x,z)) return true;
    }
    return false;
  }
  function blocked(p, r = 0.4, h = 1.78) {
    return query(
      p.x - r,
      p.z - r,
      p.x + r,
      p.z + r,
      (item, x, z) => {
        const { layer, box: { min, max } }=item;
        if(item.disabled) return false;
        if (layer === "step" || layer === "slab") return false;
        if (p.y >= max.y || p.y + h <= min.y) return false;
        if(item.frame){
          const f=item.frame, dx=p.x-f.x, dz=p.z-f.z;
          return Math.abs(dx*f.c+dz*f.s)<f.w+r && Math.abs(dz*f.c-dx*f.s)<f.d+r;
        }
        return (
          p.x - x > min.x - r &&
          p.x - x < max.x + r &&
          p.z - z > min.z - r &&
          p.z - z < max.z + r
        );
      },
    );
  }
  function clip(from, to) {
    const direction=to.clone().sub(from).normalize();
    const ray = new T.Ray(from.clone(), direction.clone()),
      hit = new T.Vector3();
    let distance = from.distanceTo(to),
      changed = false;
    query(
      Math.min(from.x, to.x),
      Math.min(from.z, to.z),
      Math.max(from.x, to.x),
      Math.max(from.z, to.z),
      ({ box,frame,disabled }, x, z) => {
        if(disabled)return;
        ray.origin.set(from.x - x, from.y, from.z - z);
        ray.direction.copy(direction);
        if(frame){
          const {x,z,c,s}=frame,dx=from.x-x,dz=from.z-z;
          ray.origin.set(dx*c+dz*s,from.y,dz*c-dx*s);
          const {x:u,y:v,z:w}=ray.direction;
          ray.direction.set(u*c+w*s,v,w*c-u*s);
        }
        if (ray.intersectBox(frame?.box??box, hit)) {
          const d = hit.distanceTo(ray.origin);
          if (d < distance) {
            distance = d;
            changed = true;
          }
        }
      },
    );
    if (changed)
      to.copy(from).addScaledVector(
        direction,
        Math.max(0.05, distance - 0.16),
      );
    return changed;
  }
  return { blocked, clip };
}
