import { sidearm } from "./kit.js";
import { pistolPoses, bareArms } from "./pistol-poses.js";
import { localMedia } from "./media.js";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";

const loader = new GLTFLoader();
const [warrior, rifle, monster] = await Promise.all(
  ["warrior3", "warrior-rifle", "dungeon-monster"].map((name) =>
    loader.loadAsync("/models/" + name + ".glb"),
  ),
);

const specialists = await Promise.all(["mage","martialartist3"].map(async name=>{
  const url=localMedia(name+".glb");
  if(!url) return null;
  const asset=await loader.loadAsync(url);
  for(const clip of asset.animations) {
    const locomotion = /^(walk|run|idle)(\.001)?$/i.exec(clip.name);
    if(locomotion) clip.name=locomotion[1].toLowerCase()+".001";
  }
  if(!asset.animations.some(a=>a.name==="idle.001")){
    const idle=asset.animations.find(a=>a.name==="walk.001").clone();
    idle.name="idle.001";
    for (const track of idle.tracks) {
      const size=track.getValueSize();
      const pose=track.createInterpolant().evaluate(idle.duration*0.22).slice();
      for(let i=0;i<track.values.length;i+=size)track.values.set(pose,i);
    }
    asset.animations.push(idle);
  }
  asset.grip = pistolPoses(warrior, asset);
  return asset;
}));

function character(asset, height) {
  const root = new T.Group(),
    body = clone(asset.scene);
  root.add(body);
  const mixer = new T.AnimationMixer(body);
  const actions = new Map(
    asset.animations.map((clip) => [clip.name, mixer.clipAction(clip)]),
  );
  let current;
  if (actions.has("dead"))
    root.death = () => {
      current?.fadeOut(0.1);
      const action = actions.get("dead");
      action.clampWhenFinished = true;
      action.reset().setLoop(T.LoopOnce, 1).fadeIn(0.1).play();
      return {
        duration: action.getClip().duration,
        update: (dt) => mixer.update(dt),
      };
    };
  root.animate = (name, dt) => {
    const action = actions.get(name) ?? actions.get(name.replace("pistol_","")+".001") ?? actions.get("idle.001") ?? actions.get("walk.001");
    if (current !== action) {
      current?.fadeOut(0.1);
      action.reset().fadeIn(0.1).play();
      current = action;
    }
    mixer.update(dt);
  };
  // Evaluate skinning first. The creature's bind pose uses different units.
  root.animate(asset === monster ? "idle" : asset===warrior ? "rifle_idle":"idle.001", 0.12);
  root.updateMatrixWorld(true);
  const bounds = new T.Box3().setFromObject(body, true);
  const scale = height / (bounds.max.y - bounds.min.y);
  body.scale.multiplyScalar(scale);
  body.position.y -= bounds.min.y * scale;
  if(specialists.includes(asset)){
    const center=bounds.getCenter(new T.Vector3());
    body.position.x-=center.x*scale;
    body.position.z-=center.z*scale;
  }
  body.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.frustumCulled = false;
    }
  });
  return root;
}
export function agent() {
  const root = character(warrior, 1.78);
  root.children[0].rotation.y = Math.PI;
  const gun = rifle.scene;
  // Match the hand space used by the source project's Warrior3 rig.
  const z = new T.Vector3(0.186, 0.955, -0.23).normalize();
  const x = new T.Vector3(-0.982, 0.188, -0.014).cross(z).normalize();
  gun.quaternion.setFromRotationMatrix(
    new T.Matrix4().makeBasis(x, z.clone().cross(x), z),
  );
  gun.position.set(0.02, 0.04, -0.02);
  gun.scale.setScalar(0.78);
  root.getObjectByName("hand_r").add(gun);
  const pistol = sidearm();
  const forward = new T.Vector3(0.137, 0.984, -0.11).normalize();
  const right = new T.Vector3(-0.957, 0.103, -0.273).cross(forward).normalize();
  pistol.quaternion.setFromRotationMatrix(
    new T.Matrix4().makeBasis(right, forward.clone().cross(right), forward),
  );
  pistol.position.set(-0.005, 0.035, -0.014);
  pistol.scale.setScalar(0.64);
  root.getObjectByName("hand_r").add(pistol);
  root.sights = { rifle: gun.clone(), pistol: pistol.clone() };
  root.showSidearm = visible => {pistol.visible=visible};
  root.muzzle = new T.Object3D();
  root.equip = (weapon) => {
    gun.visible = weapon === "rifle";
    pistol.visible = weapon === "pistol";
    const model = pistol.visible ? pistol : gun;
    model.add(root.muzzle);
    root.muzzle.position.set(
      0,
      pistol.visible ? 0.05 : 0.084,
      pistol.visible ? 0.15 : 0.49,
    );
  };
  const original = root.children[0];
  const bodies = [original,...specialists.map((asset,i)=>{
    if(!asset) return null;
    const body=character(asset,i===0?1.74:1.77);
    body.rotation.y=Math.PI;
    body.visible=false;
    root.add(body);
    return body;
  })];
  const animateWarrior=root.animate;
  const grip = { position: pistol.position.clone(), quaternion: pistol.quaternion.clone() };
  root.available=bodies.map(Boolean);
  root.select=(index)=>{
    bodies.forEach((body,i)=>{ if(body) body.visible=i===index; });
    const body=bodies[index];
    const fit = specialists[index-1]?.grip;
    pistol.position.copy(grip.position);
    pistol.quaternion.copy(grip.quaternion);
    pistol.scale.setScalar(0.64);
    if (fit) {
      pistol.position.multiplyScalar(fit.size).applyQuaternion(fit.rotation);
      pistol.quaternion.premultiply(fit.rotation);
      pistol.scale.multiplyScalar(original.scale.x/body.children[0].scale.x);
      pistol.translateZ((index === 1 ? 0.032 : 0.047)*pistol.scale.x);
      pistol.translateY(0.020*pistol.scale.x);
      pistol.translateX(0.016*pistol.scale.x);
    }
    body.getObjectByName("hand_r").add(pistol);
    root.animate=index===0?animateWarrior:body.animate;
    root.animate(index?"pistol_idle":"rifle_idle",0.12);
    if (index === 2 && !root.bareArms) root.bareArms = bareArms(body, pistol);
  };
  root.equip("rifle");
  root.animate("rifle_idle", 0.12);
  return root;
}
export function creature() {
  const root = character(monster, 2.7);
  root.animate("idle", 0.12);
  return root;
}
