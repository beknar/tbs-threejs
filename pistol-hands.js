import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { localMedia } from "./media.js";

const rigURL = localMedia("pistol-hands.glb");
const skinURL = localMedia("pistol-hands.jpg");
const assets =
  rigURL && skinURL
    ? await Promise.all([
        new GLTFLoader().loadAsync(rigURL),
        new T.TextureLoader().loadAsync(skinURL),
      ])
    : null;

export function pistolHands(view, pistol) {
  if (!assets) return null;
  const [{ scene: arms, animations }, map] = assets;
  map.flipY = false;
  map.colorSpace = T.SRGBColorSpace;
  const fabric = new T.MeshStandardMaterial({ map, roughness: 0.8 });
  arms.traverse((o) => {
    if (o.isMesh) {
      o.material = fabric;
      o.frustumCulled = false;
    }
  });
  const mixer = new T.AnimationMixer(arms);
  const actions = Object.fromEntries(
    animations.map((clip) => [clip.name, mixer.clipAction(clip)]),
  );
  const { idle, walk, shot } = actions;
  idle.play();
  walk.play().setEffectiveWeight(0);
  shot.setLoop(T.LoopOnce, 1);
  shot.clampWhenFinished = true;
  mixer.update(0);
  // Match the sight clip's neutral frame to the existing first-person model,
  // then let the hand bone drive both the weapon and the flash attachment.
  const group = new T.Group();
  group.add(arms);
  group.rotation.y = Math.PI;
  group.position.set(0, -1.57, 0.06);
  view.add(group);
  group.updateMatrixWorld(true);
  pistol.position.set(0, -0.08, -0.31);
  pistol.updateMatrixWorld(true);
  arms.getObjectByName("hand_r").attach(pistol);
  let stride = 0;
  let bare = null;
  return {
    setBareArms(mesh) {
      bare?.removeFromParent();
      bare = mesh;
      if (bare) pistol.add(bare);
      // Keep the animated bones visible to the mixer and hide only the gloves.
      fabric.visible = !bare;
    },
    fire() {
      shot.reset().play();
    },
    update(active, moving, dt, alpha = 1) {
      group.visible = active;
      fabric.transparent = alpha < 0.999;
      fabric.opacity = alpha;
      fabric.depthWrite = alpha >= 0.999;
      if (!active) {
        shot.stop();
        return;
      }
      stride = T.MathUtils.damp(stride, moving ? 1 : 0, 14, dt);
      const weight = shot.isRunning()
        ? 1 - T.MathUtils.smoothstep(shot.time, 0.21, 0.3)
        : 0;
      shot.setEffectiveWeight(weight);
      idle.setEffectiveWeight((1 - weight) * (1 - stride));
      walk.setEffectiveWeight((1 - weight) * stride);
      mixer.update(dt);
    },
  };
}
