import * as T from "three";
import { vehicle } from "./kit.js";
export function traffic(scene,roads) {
  const cars = [],
    signals = [],
    red = new T.MeshBasicMaterial({ color: 0xff3020 }),
    green = new T.MeshBasicMaterial({ color: 0x22ff95 }),
    amber = new T.MeshBasicMaterial({ color: 0xffbe24 });
  const paints = [0xc62d27, 0x254670, 0xe4e4e1, 0x353b45, 0x008583];
  const box = new T.BoxGeometry(1, 1, 1),
    lamp = new T.SphereGeometry(0.19, 10, 8),
    dark = new T.MeshStandardMaterial({ color: 0x232837 });
  function signal(x, z, axis, sign) {
    const g = new T.Group();
    g.position.set(x, 0, z);
    g.rotation.y =
      axis === "z" ? (sign > 0 ? Math.PI : 0) : (-sign * Math.PI) / 2;
    const housing = new T.Mesh(box, dark);
    housing.scale.set(0.62, 1.66, 0.54);
    housing.position.y = 6.7;
    g.add(housing);
    const lamps = [green, amber, red].map((material, i) => {
      const bulb = new T.Mesh(lamp, material);
      bulb.position.set(0, 6.24 + i * 0.46, 0.27);
      g.add(bulb);
      return bulb;
    });
    signals.push({ g, lamps, axis });
    scene.add(g);
  }
  for (const axis of ["x", "z"])
    for (const street of roads[axis==="x"?"z":"x"].slice(1,-1))
      for (const sign of [-1, 1]) {
        const fixed = street + sign * (axis === "x" ? 3.1 : -3.1);
        const stops=roads[axis].map(n=>n*sign-16).sort((a,b)=>a-b);
        for (let i = 0; i < 5; i++) {
          const model = vehicle(paints[(i + street/100 + 5) % 5]);
          model.rotation.y =
            axis === "z" ? (sign > 0 ? 0 : Math.PI) : (sign * Math.PI) / 2;
          const cross = axis === "z" ? "x" : "z";
          model.position[cross] = fixed;
          const s =
            -450 + i * 200 + (sign < 0 ? 50 : 0) + (axis === "x" ? 25 : 0);
          model.position[axis] = s * sign;
          scene.add(model);
          cars.push({
            model,
            axis,
            cross,
            sign,
            stops,
            s,
            speed: 0,
            box: new T.Box3(),
            layer: "traffic",
          });
        }
        for (const n of roads[axis].slice(1,-1)) {
          const approach = n - 14 * sign;
          const arm = street + sign * (axis === "x" ? 4.15 : -4.15);
          signal(
            axis === "x" ? approach : arm,
            axis === "z" ? approach : arm,
            axis,
            sign,
          );
        }
      }
  function phase(axis, t) {
    const cycle = (t + (axis === "x" ? 14 : 0)) % 28;
    return cycle < 9 ? 0 : cycle < 11 ? 1 : 2;
  }
  function update(dt, t, p, actors) {
    const pedestrians = [p, ...actors.map((a) => a.position)];
    for (const { g, lamps, axis } of signals) {
      g.visible = g.position.distanceToSquared(p) < 130 ** 2;
      if (g.visible)
        lamps.forEach((l, i) => (l.visible = phase(axis, t) === i));
    }
    for (const car of cars) {
      const { model, axis, cross, sign, s, box } = car;
      const next = car.stops.find(stop=>stop>=s) ?? car.stops[1]+1000;
      let gap = phase(axis, t) === 0 ? Infinity : next - s;
      if (phase(axis, t) === 1 && gap < 7) gap = Infinity;
      for (const q of pedestrians) {
        const ahead = q[axis] * sign - s;
        if (
          ahead > 0 &&
          q.y < 1.6 &&
          Math.abs(q[cross] - model.position[cross]) < 1.65
        )
          gap = Math.min(gap, Math.max(0, ahead - 3.55));
      }
      for (const other of cars) {
        if (
          other === car ||
          other.axis !== axis ||
          other.model.position[cross] !== model.position[cross]
        )
          continue;
        gap = Math.min(gap, Math.max(0, ((other.s - s + 1000) % 1000) - 6));
      }
      car.speed = Math.min(10, car.speed + dt * 4, Math.sqrt(12 * gap));
      const step = Math.min(gap, dt * car.speed);
      car.s += step;
      if (car.s > 500) car.s -= 1000;
      model.position[axis] = car.s * sign;
      model.visible = model.position.distanceToSquared(p) < 110 ** 2;
      if (model.visible)
        for (const w of model.wheels) w.rotation.x += step / 0.33;
      box.min.copy(model.position);
      box.max.copy(model.position);
      box.min[axis] -= 2.5;
      box.max[axis] += 2.5;
      box.min[cross] -= 1;
      box.max[cross] += 1;
      box.max.y = 1.5;
    }
  }
  return { cars, update };
}
