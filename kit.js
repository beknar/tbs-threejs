import * as T from "three";
import { installRetail } from "./retail.js";
import { finish } from "./decor-materials.js";
import { MeshoptSimplifier } from "three/addons/libs/meshopt_simplifier.module.js";
import { localMedia } from "./media.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
const gltf = new GLTFLoader(),
  textures = new T.TextureLoader();
const retailURL=localMedia("retail.glb");
const retailReady=retailURL && gltf.loadAsync(retailURL)
  .then(asset=>installRetail(asset.scene))
  .catch(error=>console.warn("Using standard store interiors",error));
const paint = {
  desk: 0xb67d4e,
  chair: 0x233849,
  coffee: 0xceab7b,
  sofa: 0x327779,
  reception: 0xb88659,
  table: 0x895238,
};
const skins = {},
  assets = {};
const finishes = [...Object.keys(paint), "stairs", "plant", "car"];
const parts = [
  "car",
  "car_Glass",
  "car_Wheel",
  ...[1, 2, 3, 4].flatMap((i) => [
    "car_Door_0" + i,
    "car_Door_0" + i + "_Glass",
  ]),
];
const types = ["construct", "alien", "thug", "drone", "pistol"];
await Promise.all(
  [...types, "head", "hair", ...finishes].map(async (name) => {
    const map = await textures.loadAsync(
      "/kit/" + (finishes.includes(name) ? "room_" : "") + name + ".jpg",
    );
    map.colorSpace = T.SRGBColorSpace;
    map.flipY = false;
    map.wrapS = map.wrapT = T.RepeatWrapping;
    skins[name] = map;
  }),
);
await Promise.all(
  [
    ...types,
    ...parts,
    ...Object.keys(paint),
    "stairs",
    "plant",
    "lift",
    "monitor",
    "ThirdPersonIdle",
    "ThirdPersonWalk",
    ...["ThirdPersonRun", "MM_Death_Back_01", "MM_Death_Front_01"].filter((k) =>
      localMedia(k + ".glb"),
    ),
  ].map(async (name) => {
    const asset = await gltf.loadAsync(
      localMedia(name + ".glb") ?? "/kit/" + name + ".glb",
    );
    if (asset.animations.length) {
      const clip = asset.animations[0];
      clip.tracks = clip.tracks.filter(
        (t) =>
          (t.name.endsWith(".quaternion") && !t.name.startsWith("root.")) ||
          (name.includes("Death") && t.name === "pelvis.position"),
      );
      assets[name] = clip;
      return;
    }
    const root = asset.scene;
    let i = 0;
    root.traverse((o) => {
      if (!o.isMesh) return;
      const key =
        name === "thug" ? ["thug", "head", "hair", "hair", "thug"][i] : name;
      const glass = name.includes("Glass");
      const mechanical = ["drone", "construct", "pistol"].includes(name);
      o.castShadow = o.receiveShadow = true;
      o.material = new T.MeshStandardMaterial({
        color:
          name === "monitor"
            ? 0x202937
            : name === "lift"
              ? 0x648199
              : glass
                ? 0x183045
                : name === "car_Wheel"
                  ? 0x151923
                  : name.startsWith("car") && i
                    ? 0x202530
                    : 0xffffff,
        map: skins[key] ?? null,
        metalness: mechanical || glass ? 0.38 : 0.09,
        roughness: glass ? 0.23 : 0.56,
        side: name === "thug" ? T.DoubleSide : T.FrontSide,
      });
      if(o.geometry.attributes.uv && (name in paint || name==="monitor" || name==="lift")){
        const kind=["chair","sofa"].includes(name)?"cloth":name in paint?"wood":"metal";
        Object.assign(o.material,finish(kind),{map:skins[key]??finish(kind).map});
      }
      i++;
    });
    if (name === "lift") {
      root.children[0].children.forEach(
        (part, index) => (part.visible = [1, 2, 5, 6].includes(index)),
      );
      root.position.set(-2.5, 0, 0.2);
    } else if (name in paint || name === "plant" || name === "monitor") {
      const b = new T.Box3().setFromObject(root),
        c = b.getCenter(new T.Vector3());
      root.position.set(-c.x, -b.min.y, -c.z);
    }
    assets[name] = root;
  }),
);
// Reuse vertex buffers and UVs. Only the distant index buffer changes.
const distant={};
if(MeshoptSimplifier.supported){
  await MeshoptSimplifier.ready;
  for(const name of [...Object.keys(paint),"plant","monitor"]){
    const low=assets[name].clone();
    let changed=false;
    low.traverse(o=>{
      const geo=o.geometry, pos=geo?.attributes.position;
      if(!geo?.index || geo.index.count<3000 || !pos?.array || pos.isInterleavedBufferAttribute || !(pos.array instanceof Float32Array))return;
      const [indices]=MeshoptSimplifier.simplify(geo.index.array,pos.array,3,3*Math.floor(geo.index.count/15),.003);
      if(indices.length>=geo.index.count*.8 || !indices.length)return;
      const reduced=new T.BufferGeometry();
      for(const [key,value] of Object.entries(geo.attributes))reduced.setAttribute(key,value);
      reduced.setIndex(new T.BufferAttribute(indices,1));
      o.geometry=reduced;
      changed=true;
    });
    if(changed)distant[name]=low;
  }
}
export function furniture(name) {
  if(distant[name]){
    const lod=new T.LOD();
    lod.addLevel(assets[name].clone(),0);
    lod.addLevel(distant[name].clone(),22,.12);
    return lod;
  }
  const g = new T.Group();
  g.add(assets[name].clone());
  return g;
}
await retailReady;
assets.console=(await gltf.loadAsync("/console.glb")).scene;
export function sidearm() {
  return assets.pistol;
}
export function opponent(type) {
  const g = new T.Group(),
    model = clone(assets[type]);
  g.add(model);
  model.rotation.y = 0;
  g.updateMatrixWorld(true);
  const b = new T.Box3().setFromObject(model, true);
  const factor =
    { thug: 1.84, construct: 2.27, alien: 2.18, drone: 0.44 }[type] /
    (b.max.y - b.min.y);
  model.scale.multiplyScalar(factor);
  model.position.y = -b.min.y * factor - (type === "drone" ? 0.22 : 0);
  if (type === "drone") return g;
  const mixer = new T.AnimationMixer(model);
  const death = type === "alien" ? "MM_Death_Front_01" : "MM_Death_Back_01";
  const actions = [
    "ThirdPersonIdle",
    "ThirdPersonWalk",
    "ThirdPersonRun",
    death,
  ].map((key) => {
    if (!assets[key]) return null;
    const clip = assets[key].clone();
    clip.tracks = clip.tracks.filter((t) =>
      model.getObjectByName(t.name.split(".")[0]),
    );
    return mixer.clipAction(clip);
  });
  let current;
  if (actions[3])
    g.death = () => {
      current?.fadeOut(0.12);
      const action = actions[3];
      action.clampWhenFinished = true;
      action.reset().setLoop(T.LoopOnce, 1).fadeIn(0.12).play();
      let falling = false;
      return {
        duration: action.getClip().duration,
        update(dt) {
          // Release the bent-over stagger into a relaxed pose during the fall.
          if (!falling && action.time > 0.38) {
            falling = true;
            actions[0].reset().fadeIn(0.48).play();
            action.fadeOut(0.48);
          }
          mixer.update(dt);
        },
      };
    };
  g.animate = (name, dt) => {
    const action =
      name === "run"
        ? (actions[2] ?? actions[1])
        : actions[Number(name === "walk")];
    if (current !== action) {
      current?.fadeOut(0.15);
      action.reset().fadeIn(0.15).play();
      current = action;
    }
    mixer.update(dt);
  };
  g.animate("idle", 0.2);
  return g;
}
export function vehicle(color) {
  const car = new T.Group(),
    wheels = [];
  const body = new T.MeshStandardMaterial({
    color,
    map: skins.car,
    metalness: 0.32,
    roughness: 0.3,
  });
  function add(name, x = 0, y = 0, z = 0) {
    const item = assets[name].clone();
    item.position.set(x, y, z);
    item.traverse((o) => {
      if (o.isMesh && o.material.color.getHex() === 0xffffff) o.material = body;
    });
    car.add(item);
    return item;
  }
  add("car");
  add("car_Glass");
  for (let i = 1; i <= 4; i++) {
    const side = i < 3 ? 1 : -1;
    const front = i % 2;
    for (const suffix of ["", "_Glass"])
      add("car_Door_0" + i + suffix, side * 0.93, 0.33, front ? 1.24 : -0.09);
    const wheel = add("car_Wheel", side * 0.86, 0.33, front ? 1.58 : -1.42);
    if (side < 0) wheel.rotation.y = Math.PI;
    wheels.push(wheel);
  }
  car.wheels = wheels;
  return car;
}
