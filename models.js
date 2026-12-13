import { sidearm } from "./kit.js";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";

const loader = new GLTFLoader();
const [warrior, rifle, monster] = await Promise.all(
  ["warrior3", "warrior-rifle", "dungeon-monster"].map((name) =>
    loader.loadAsync("/models/" + name + ".glb"),
  ),
);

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
    const action = actions.get(name);
    if (current !== action) {
      current?.fadeOut(0.1);
      action.reset().fadeIn(0.1).play();
      current = action;
    }
    mixer.update(dt);
  };
  // Evaluate skinning first. The creature's bind pose uses different units.
  root.animate(asset === monster ? "idle" : "rifle_idle", 0.12);
  root.updateMatrixWorld(true);
  const bounds = new T.Box3().setFromObject(body, true);
  const scale = height / (bounds.max.y - bounds.min.y);
  body.scale.multiplyScalar(scale);
  body.position.y -= bounds.min.y * scale;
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
  root.equip("rifle");
  root.animate("rifle_idle", 0.12);
  return root;
}
export function creature() {
  const root = character(monster, 2.7);
  root.animate("idle", 0.12);
  return root;
}
