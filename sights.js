import * as T from "three";
import { effects } from "./effects.js";
import { pistolHands } from "./pistol-hands.js";

// Keep the first-person meshes in their own depth pass so nearby walls
// never cut through the sights. Hits still use the main camera's center ray.
export function createSights(models) {
  const view = new T.Scene();
  const camera = new T.PerspectiveCamera(48, 1, 0.01, 6);
  const key = new T.DirectionalLight(0xffefde, 2.6);
  key.position.set(-2, 4, 1);
  view.add(key, new T.HemisphereLight(0xe1efff, 0x8491a8, 1.65));
  const muzzle = new T.Object3D();
  const fx = effects(view, muzzle);
  for (const model of Object.values(models)) {
    model.scale.setScalar(1);
    model.rotation.set(0, Math.PI, 0);
    view.add(model);
  }
  // The shoulder model shares the original material with this clone.
  // Keep transitions from fading the pistol carried by the character.
  for(const asset of [models.pistol,models.smg])asset.traverse((o) => {
    if (o.isMesh) o.material = o.material.clone();
  });
  const hands = pistolHands(view, models.pistol);
  // The imported optic has an opaque lens. Cut a circular aperture in
  // this view only, keeping the third-person material unchanged.
  models.rifle.traverse((o) => {
    if (!o.isMesh) return;
    o.material = o.material.clone();
    o.material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <clipping_planes_fragment>",
        "#include <clipping_planes_fragment>\nif (length(vViewPosition.xy) < 0.064 * vViewPosition.z) discard;",
      );
    };
  });
  let kick = 0;
  function pose(weapon) {
    const pistol = weapon === "pistol";
    const model = models[weapon];
    const smg=weapon==="smg";
    if (pistol && hands) {
      model.add(muzzle);
      muzzle.position.set(0, 0.05, 0.15);
      return;
    }
    model.position.set(
      0,
      (pistol ? -0.08 : smg ? -.126 : -0.135) - kick * 0.006,
      (pistol ? -0.31 : smg ? -.446 : -0.205) + kick * 0.026,
    );
    model.rotation.x = kick * (pistol ? 0.075 : 0.026);
    model.add(muzzle);
    muzzle.position.set(0, pistol ? 0.05 : smg ? .065 : 0.084, pistol ? 0.15 : smg ? .29 : 0.49);
  }
  return {
    setBareArms(arms) {
      hands?.setBareArms(arms);
    },
    fire(weapon) {
      if (weapon === "pistol") hands?.fire();
      kick = 1;
      pose(weapon);
      fx.fire();
    },
    render(renderer, worldCamera, weapon, dt, moving, alpha = 1) {
      hands?.update(weapon === "pistol" && alpha > 0.01, moving, dt, alpha);
      fx.update(dt);
      kick = Math.max(0, kick - dt * 10);
      if (!weapon) return;
      camera.aspect = worldCamera.aspect;
      camera.updateProjectionMatrix();
      models.rifle.visible = weapon === "rifle" && alpha > 0.01;
      models.pistol.visible = weapon === "pistol" && alpha > 0.01;
      models.smg.visible = weapon === "smg" && alpha > 0.01;
      for (const model of Object.values(models)) model.traverse((o) => {
        if (!o.isMesh) return;
        for (const material of Array.isArray(o.material) ? o.material : [o.material]) {
          if (material.userData.sightOpacity === undefined) {
            material.userData.sightOpacity = material.opacity;
            material.userData.sightTransparent = material.transparent;
            material.userData.sightDepthWrite = material.depthWrite;
          }
          material.opacity = material.userData.sightOpacity * alpha;
          material.transparent = material.userData.sightTransparent || alpha < 0.999;
          material.depthWrite = alpha >= 0.999 && material.userData.sightDepthWrite;
        }
      });
      pose(weapon);
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(view, camera);
      renderer.autoClear = true;
    },
  };
}
