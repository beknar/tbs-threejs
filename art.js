import { buildings } from "./buildings.js";
import { traffic } from "./traffic.js";
import { collisions } from "./collision.js";
import { district } from "./district.js";
import * as T from "three";

const cube = new T.BoxGeometry(),
  mats = new Map();
function part(parent, geo, color, x, y, z, w, h, d) {
  if (!mats.has(color))
    mats.set(
      color,
      color.isMaterial
        ? color
        : new T.MeshStandardMaterial({ color, roughness: 0.52 }),
    );
  const o = new T.Mesh(geo, mats.get(color));
  o.position.set(x, y, z);
  o.scale.set(w, h, d);
  o.castShadow = o.receiveShadow = true;
  parent.add(o);
  return o;
}
const box = (p, ...a) => part(p, cube, ...a);
function surface(glass) {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const ctx = c.getContext("2d");
  if (glass) {
    for (let x = 0; x < 512; x += 32)
      for (let y = 0; y < 512; y += 32) {
        const v = Math.random() * 36;
        ctx.fillStyle = "rgb(" + [39 + v, 66 + v, 97 + v] + ")";
        ctx.fillRect(x, y, 32, 32);
        ctx.fillStyle = "#182435";
        ctx.fillRect(x, y, 32, 6);
        ctx.fillStyle = "#afbccc";
        ctx.fillRect(x, y, 1, 32);
        ctx.fillRect(x, y, 32, 1);
        if (Math.random() < 0.12) {
          ctx.fillStyle = "#ffe5b9";
          ctx.fillRect(x + 5, y + 9, 19, 1);
        }
      }
  } else {
    for (let i = 0; i < 512 * 512; i++) {
      const v = 65 + Math.random() * 60;
      ctx.fillStyle = "rgb(" + [v, v, v + 5] + ")";
      ctx.fillRect(i % 512, i >> 9, 1, 1);
    }
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  if (!glass) map.repeat.set(6, 28);
  return new T.MeshStandardMaterial({ map });
}
export function city(scene) {
  const glass = surface(true),
    road = surface(false);
  road.map.repeat.set(165, 165);
  box(scene, road, 0, -0.11, 0, 1100, 0.2, 1100).castShadow = false;
  const g = new T.Group(),
    sites = buildings(scene, box, glass, g),
    props = [],
    update = district(scene, glass, props),
    vehicles = traffic(scene),
    physics = collisions(sites, vehicles.cars, props);
  for (let i = -5; i < 5; i++)
    for (let j = -5; j < 5; j++) {
      const x = i * 100 + 50,
        z = j * 100 + 50;
      box(g, 0xbcbcbc, x, 0.05, z, 80, 0.12, 80);
      for (const a of [-1, 1])
        for (const b of [-1, 1]) sites.add(x + a * 18, z + b * 18, a, b);
      for (const a of [-1, 1]) {
        box(g, 0xf7c145, x, 0.01, z + a * 49.83, 80, 0.01, 0.14);
        box(g, 0xf7c145, x + a * 49.83, 0.01, z, 0.14, 0.01, 80);
        for (let k = -36; k <= 36; k += 8) {
          box(g, 0xffffff, x + k, 0, z + a * 45, 4, 0.01, 0.14);
          box(g, 0xffffff, x + a * 45, 0, z + k, 0.14, 0.01, 4);
        }
        for (let k = -8; k <= 8; k += 2) {
          box(g, 0xffffff, x + 42, 0.01, z + a * 50, 3, 0.01, 1);
          box(g, 0xffffff, x + a * 50, 0.01, z + 42, 1, 0.01, 3);
        }
      }
    }
  const sets = new Map();
  for (const o of g.children) {
    if (!sets.has(o.material)) sets.set(o.material, []);
    o.updateMatrix();
    sets.get(o.material).push(o.matrix);
  }
  for (const [mat, transforms] of sets) {
    const m = new T.InstancedMesh(cube, mat, transforms.length);
    transforms.forEach((t, i) => m.setMatrixAt(i, t));
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
  }
  return {
    update,
    ...physics,
    sites,
    vehicles,
    radar(ctx, p) {
      for (let i = -5; i <= 5; i++) {
        ctx.fillRect((100 * i - p.x) * 5 - 50, -250, 100, 500);
        ctx.fillRect(-250, (100 * i - p.z) * 5 - 50, 500, 100);
      }
    },
  };
}
