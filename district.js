import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const loader = new GLTFLoader();
const colors = {
  bench: 0x805039,
  light: 0x434955,
  signal: 0x363d49,
  stop: 0x31485e,
  hydrant: 0xda3925,
  road: 0xffce58,
};
const towers = ["office", "hotel", "tower"];
const models = {};
await Promise.all(
  [...towers, ...Object.keys(colors)].map(async (key) => {
    const { scene } = await loader.loadAsync("/city/" + key + ".glb");
    const bounds = new T.Box3().setFromObject(scene);
    const size = bounds.getSize(new T.Vector3());
    const ctr = bounds.getCenter(new T.Vector3());
    let i = 0;
    scene.traverse((mesh) => {
      if (!mesh.isMesh) return;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.material = new T.MeshStandardMaterial({
        color: colors[key] ?? 0x8296ab,
        metalness: 0.22,
        roughness: 0.51,
      });
      if (key === "stop" && i === 1) {
        mesh.material.transparent = true;
        mesh.material.opacity = 0.45;
      }
      i++;
    });
    const model = new T.Group();
    if (towers.includes(key)) {
      scene.position.set(-ctr.x, -bounds.min.y, -ctr.z);
      model.scale.set(34 / size.x, 65 / size.y, 34 / size.z);
    } else scene.position.y = -bounds.min.y;
    model.add(scene);
    models[key] = model;
  }),
);
export function district(scene, glass, props) {
  const details = [];
  const placed = [];
  for (const name of towers) {
    const model = models[name];
    model.updateMatrixWorld(true);
    model.traverse((o) => {
      if (!o.isMesh) return;
      // Project the facade pattern in metres across each elevation.
      const geo = o.geometry.clone().applyMatrix4(o.matrixWorld);
      const { position, normal } = geo.attributes;
      const uv = new T.BufferAttribute(new Float32Array(position.count * 2), 2);
      for (let i = 0; i < position.count; i++)
        uv.setXY(
          i,
          (Math.abs(normal.getX(i)) > 0.6
            ? position.getZ(i)
            : position.getX(i)) / 28,
          position.getY(i) / 48,
        );
      o.geometry = o.geometry.clone();
      o.geometry.setAttribute("uv", uv);
      o.material = glass;
    });
  }
  function place(key, x, y, z, angle = 0) {
    const model = models[key].clone();
    model.position.set(x, y, z);
    model.rotation.y = angle;
    scene.add(model);
    placed.push(model);
    if (["hydrant", "stop", "bench"].includes(key))
      props.push({ layer: "street", box: new T.Box3().setFromObject(model) });
    if (["light", "signal"].includes(key)) {
      const h = key === "light" ? 7.8 : 7.5;
      props.push({
        layer: "pole",
        box: new T.Box3().setFromCenterAndSize(
          new T.Vector3(x, h / 2, z),
          new T.Vector3(0.32, h, 0.32),
        ),
      });
      const arm = new T.Box3().setFromObject(model);
      arm.min.y = h - 1.5;
      props.push({ layer: "signal", box: arm });
    }
    if (!towers.includes(key)) details.push(model);
    return model;
  }
  for (let i = -5; i < 5; i++)
    for (let j = -5; j < 5; j++) {
      const x = i * 100 + 50,
        z = j * 100 + 50;
      for (const a of [-1, 1])
        for (const b of [-1, 1]) {
          const h = i * 31 + j * 13 + a * 5 + b * 3 + 900;
          const tower = place(towers[h % 3], x + a * 18, 8, z + b * 18);
          tower.scale.y *= 0.46 + (h % 11) * 0.08;
        }
      for (const s of [-1, 1]) {
        const edge = x + s * 38;
        place("light", edge, 0.11, z, s < 0 ? Math.PI : 0);
        place("signal", edge, 0.11, z + s * 36, s < 0 ? Math.PI : 0);
        place("signal", x - s * 36, 0.11, z + s * 38, (-s * Math.PI) / 2);
        place("bench", edge, 0.11, z + s * 25, s < 0 ? Math.PI : 0);
        place("hydrant", x + s * 39, 0.11, z - s * 32);
        place("stop", edge, 0.11, z - s * 14, s < 0 ? Math.PI : 0);
        place("light", x, 0.11, z + s * 38, (-s * Math.PI) / 2);
        for (let k = -36; k < 40; k += 8) {
          if (s > 0 || i === -5) place("road", x + s * 50, 0.014, z + k);
          if (s > 0 || j === -5) place("road", x + k, 0.014, z + s * 50);
        }
      }
    }
  // These transforms stay fixed even when the visibility radius moves.
  for (const obj of placed) {
    obj.updateMatrixWorld(true);
    obj.traverse((child) => (child.matrixAutoUpdate = false));
  }
  return (p) => {
    for (const m of details)
      m.visible = m.position.distanceToSquared(p) < 72 * 72;
  };
}
