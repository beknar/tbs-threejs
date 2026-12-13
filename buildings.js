import * as T from "three";
import { furniture } from "./kit.js";
import { surface, tile, paint, ceiling, wood, brick } from "./finishes.js";

const v = (x, y, z) => new T.Vector3(x, y, z);
export const bounds = (x, y, z, w, h, d) =>
  new T.Box3(
    v(x - w / 2, y - h / 2, z - d / 2),
    v(x + w / 2, y + h / 2, z + d / 2),
  );
const inside = (p, b) => Math.abs(p.x - b.x) < 18 && Math.abs(p.z - b.z) < 18;
const onStairs = (x, z) => Math.abs(x + 3) < 1.76 && Math.abs(z) < 5;
const inLift = (x, z) => Math.abs(x - 4) < 1.65 && Math.abs(z) < 1.65;
export function buildings(scene, box, glass, facade) {
  const interiors = new T.Group(),
    local = [],
    sites = [],
    pool = [];
  const wall = paint,
    trim = 0x19344b,
    blue = 0x29b6dc;
  function solid(layer, x, y, z, w, h, d, color) {
    local.push({ layer, box: bounds(x, y, z, w, h, d) });
    if (color === undefined) return;
    const material =
      layer === "slab"
        ? y > 7
          ? ceiling
          : tile
        : layer === "shaft" || layer === "rail"
          ? brick
          : color;
    const mesh = box(interiors, material, x, y, z, w, h, d);
    if (material.isMaterial) surface(mesh, material);
    if (layer === "partition") {
      const base = y - h / 2;
      box(interiors, trim, x, base + 0.22, z, w + 0.045, 0.24, d + 0.045);
      box(interiors, trim, x, base + 3.65, z, w + 0.045, 0.12, d + 0.045);
      surface(
        box(interiors, wood, x, base + 0.82, z, w + 0.02, 0.96, d + 0.02),
        wood,
      );
      box(interiors, 0x524634, x, base + 1.32, z, w + 0.055, 0.04, d + 0.055);
    }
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
  for (const s of [-1, 1]) {
    for (const a of [-1, 1]) {
      solid("shell", s * 10, 4, a * 17.8, 16, 8, 0.4);
      solid("shell", s * 17.8, 4, a * 10, 0.4, 8, 16);
    }
    solid("shell", 0, 5.5, s * 17.8, 4, 5, 0.4);
    solid("shell", s * 17.8, 5.5, 0, 0.4, 5, 4);
  }
  // Floor plates leave openings over both vertical circulation paths.
  const plate = (x, z, w, d) => solid("slab", x, 3.88, z, w, 0.24, d, 0x808e99);
  plate(-11.38, 0, 12.76, 35.5);
  plate(0.675, 0, 3.35, 35.5);
  plate(11.7, 0, 12.1, 35.5);
  for (const s of [-1, 1]) {
    plate(-3, s * 11.375, 4, 12.75);
    plate(4, s * 9.7, 3.3, 16.1);
    solid("rail", -3 + 1.88 * s, 2.5, 0, 0.22, 5, 10, trim);
    solid("shaft", 4 + 1.74 * s, 4, 0, 0.18, 8, 3.6, trim);
  }
  solid("shaft", 4, 4, 1.72, 3.5, 8, 0.2, trim);
  solid("rail", -3, 4.5, -5, 4, 1, 0.12, trim);
  solid("slab", 0, 8, 0, 36, 0.24, 36, 0xa8b2be);
  surface(box(interiors, tile, 0, 0.06, 0, 35.5, 0.12, 35.5), tile);
  for (let i = 0; i < 20; i++) {
    const h = (i + 1) * 0.2;
    solid("step", -3, h / 2, -4.75 + i * 0.5, 3.6, h, 0.5);
  }
  for (let i = 0; i < 7; i++) {
    const flight = furniture("stairs");
    flight.rotation.y = Math.PI / 2;
    flight.scale.set(10 / 7, 4 / (7 * 0.59), 1.77);
    flight.position.set(-3, (4 * i) / 7, -5 + (i * 10) / 7);
    interiors.add(flight);
  }
  label("STAIRS  ↑  02", -3, 3, -5.12, Math.PI);
  label("STAIRS  ↓  01", -3, 6.35, 5.12);
  for (const y of [0, 4]) {
    label("LIFT   /   0" + (y ? 2 : 1), 4, y + 2.8, -1.82, Math.PI);
    box(interiors, blue, 4, y + 0.15, -2, 3.4, 0.03, 0.45);
    const lift = furniture("lift");
    lift.rotation.y = Math.PI;
    lift.position.set(4, y + 0.12, 1.38);
    interiors.add(lift);
    label("LIFT   /   0" + (y ? 2 : 1), 4, y + 3.3, 1.2, Math.PI);
    for (const a of [-1, 1])
      for (const b of [-1, 1]) furnish("plant", a * 6.6, y + 0.12, b * 14.5);
    for (const s of [-1, 1]) {
      for (const side of [-1, 1])
        solid("partition", s * 8, y + 2, side * 4.25, 0.28, 4, 4.5, wall);
      for (const a of [-1, 1]) {
        solid("partition", s * 8, y + 2, a * 13.5, 0.28, 4, 8, wall);
        for (const [offset, len] of [
          [9.6, 3.2],
          [15.75, 3.5],
        ])
          solid("partition", s * offset, y + 2, a * 2, len, 4, 0.24, wall);
        box(interiors, trim, s * 7.82, y + 2.5, a * 8, 0.32, 0.14, 3.4);
        surface(
          box(interiors, wood, s * 12.5, y + 0.135, a * 9, 8, 0.025, 11),
          wood,
        );
      }
    }
    furnish("table", 12.7, y + 0.15, 10);
    for (const x of [11, 13, 15])
      for (const a of [-1, 1])
        furnish("chair", x, y + 0.15, 10 + 2 * a, a === 1 ? 0 : Math.PI);
    for (const z of [-6, -12]) {
      furnish("desk", 12.8, y + 0.15, z);
      furnish("monitor", 12.7, y + 0.95, z, Math.PI);
      furnish("chair", 14.5, y + 0.15, z, Math.PI / 2);
      furnish("desk", -13, y + 0.15, z, Math.PI);
      furnish("monitor", -13, y + 0.95, z);
      furnish("chair", -14.6, y + 0.15, z, -Math.PI / 2);
    }
    for (const a of [-1, 1])
      furnish("sofa", -13, y + 0.15, 10 + 2 * a, a === 1 ? 0 : Math.PI);
    furnish("coffee", -13, y + 0.15, 10);
    furnish("reception", -4, y + 0.12, 12, Math.PI / 2);
    for (const z of [-11, 11])
      for (const x of [-12, 0, 12])
        box(
          interiors,
          new T.MeshBasicMaterial({ color: 0xe9fcff }),
          x,
          y + 3.72,
          z,
          4,
          0.06,
          0.62,
        );
  }
  function add(x, z, a, b) {
    sites.push({ x, z });
    for (const s of [-1, 1]) {
      for (const k of [-1, 1]) {
        box(facade, glass, x + s * 10, 4, z + k * 17.8, 16, 8, 0.4);
        box(facade, glass, x + s * 17.8, 4, z + k * 10, 0.4, 8, 16);
      }
      box(facade, trim, x, 5.5, z + s * 17.8, 4, 5, 0.4);
      box(facade, trim, x + s * 17.8, 5.5, z, 0.4, 5, 4);
      box(facade, trim, x, 4, z + s * 17.8, 36, 0.35, 0.7);
      box(facade, trim, x + s * 17.8, 4, z, 0.7, 0.35, 36);
    }
    box(facade, blue, x + a * 18.05, 3.1, z, 0.4, 0.22, 4.4);
    box(facade, blue, x, 3.1, z + b * 18.05, 4.4, 0.22, 0.4);
  }
  // Only light nearby fixtures. Keep a fixed light count as the player moves.
  const fixtures = Array.from({ length: 4 }, () => {
    const lamp = new T.PointLight(0xffeed6, 0, 10, 2);
    scene.add(lamp);
    return lamp;
  });
  let ride = null;
  function update(p, dt, use) {
    const nearby = [];
    let count = 0;
    for (const site of sites) {
      const x = p.x - site.x,
        z = p.z - site.z;
      if (Math.abs(x) > 25 || Math.abs(z) > 25) continue;
      for (const dx of [-12, 0, 12])
        for (const dz of [-11, 0, 11]) {
          const position = v(site.x + dx, p.y > 3.65 ? 7.5 : 3.5, site.z + dz);
          const distance = position.distanceTo(p);
          if (distance < 10) nearby.push({ position, distance });
        }
      if (!pool[count]) {
        const room = interiors.clone();
        box(room, 0x8297a0, 4, 0, 0, 3.3, 0.2, 3.3);
        scene.add(room);
        pool.push(room);
      }
      const room = pool[count++];
      room.visible = true;
      room.position.set(site.x, 0, site.z);
      const platform = room.children.at(-1);
      platform.position.y = p.y >= 3.7 ? 4.04 : 0.04;
      if (!inside(p, site)) continue;
      if (
        use &&
        !ride &&
        inLift(x, z) &&
        Math.abs(p.y - (p.y >= 3.7 ? 4 : 0)) < 0.25
      ) {
        ride = { from: p.y, to: p.y >= 3.7 ? 0 : 4, t: 0 };
      }
      if (ride) {
        ride.t = Math.min(1, ride.t + dt / 2);
        p.y = T.MathUtils.lerp(
          ride.from,
          ride.to,
          ride.t ** 2 * (3 - 2 * ride.t),
        );
        platform.position.y = p.y + 0.04;
        if (ride.t === 1) ride = null;
      }
    }
    nearby.sort((a, b) => a.distance - b.distance);
    fixtures.forEach((lamp, i) => {
      const fixture = nearby[i];
      if (fixture) lamp.position.copy(fixture.position);
      lamp.intensity = fixture
        ? 24 * (1 - T.MathUtils.smoothstep(fixture.distance, 6, 10))
        : 0;
    });
    for (let i = count; i < pool.length; i++) pool[i].visible = false;
  }
  function floor(p) {
    const site = sites.find((s) => inside(p, s));
    if (!site)
      return Math.abs(p.x - Math.round(p.x / 100) * 100) > 10 &&
        Math.abs(p.z - Math.round(p.z / 100) * 100) > 10
        ? 0.11
        : 0;
    const x = p.x - site.x,
      z = p.z - site.z;
    if (onStairs(x, z)) return (z + 5) * 0.4 + 0.12;
    return p.y >= 3.65 ? 4.12 : 0.12;
  }
  function hint(p) {
    const site = sites.find((s) => inside(p, s));
    if (!site) return "CENTRAL DISTRICT";
    if (ride) return "LIFT IN MOTION";
    if (inLift(p.x - site.x, p.z - site.z))
      return "E / RB · LIFT TO " + (p.y > 2 ? "01" : "02");
    return "OFFICES  /  " + (p.y > 2 ? "02" : "01");
  }
  return {
    sites,
    local,
    add,
    update,
    floor,
    hint,
    get riding() {
      return !!ride;
    },
    reset() {
      ride = null;
    },
  };
}
