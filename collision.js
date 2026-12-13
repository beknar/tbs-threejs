import * as T from "three";

// Broad phase for street props. The repeated interior keeps a single set of
// local-space colliders and transforms queries into each intersected building.
export function collisions(buildings, cars, props) {
  const cells = new Map();
  const cell = (n) => Math.floor(n / 25);
  function visit(x1, z1, x2, z2, fn) {
    for (let x = cell(x1); x <= cell(x2); x++)
      for (let z = cell(z1); z <= cell(z2); z++)
        if (fn(x * 100 + z)) return true;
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
    for (const { x, z } of buildings.sites) {
      if (x + 18 < loX || x - 18 > hiX || z + 18 < loZ || z - 18 > hiZ)
        continue;
      for (const o of buildings.local) if (test(o, x, z)) return true;
    }
    return false;
  }
  function blocked(p, r = 0.4, h = 1.78) {
    return query(
      p.x - r,
      p.z - r,
      p.x + r,
      p.z + r,
      ({ layer, box: { min, max } }, x, z) => {
        if (layer === "step" || layer === "slab") return false;
        if (p.y >= max.y || p.y + h <= min.y) return false;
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
    const ray = new T.Ray(from.clone(), to.clone().sub(from).normalize()),
      hit = new T.Vector3();
    let distance = from.distanceTo(to),
      changed = false;
    query(
      Math.min(from.x, to.x),
      Math.min(from.z, to.z),
      Math.max(from.x, to.x),
      Math.max(from.z, to.z),
      ({ box }, x, z) => {
        ray.origin.set(from.x - x, from.y, from.z - z);
        if (ray.intersectBox(box, hit)) {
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
        ray.direction,
        Math.max(0.05, distance - 0.16),
      );
    return changed;
  }
  return { blocked, clip };
}
