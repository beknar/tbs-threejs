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
    if (pistol && hands) {
      model.add(muzzle);
      muzzle.position.set(0, 0.05, 0.15);
      return;
    }
    model.position.set(
      0,
      (pistol ? -0.08 : -0.135) - kick * 0.006,
      (pistol ? -0.31 : -0.205) + kick * 0.026,
    );
    model.rotation.x = kick * (pistol ? 0.075 : 0.026);
    model.add(muzzle);
    muzzle.position.set(0, pistol ? 0.05 : 0.084, pistol ? 0.15 : 0.49);
  }
  return {
    fire(weapon) {
      if (weapon === "pistol") hands?.fire();
      kick = 1;
      pose(weapon);
      fx.fire();
    },
    render(renderer, worldCamera, weapon, dt, moving) {
      hands?.update(weapon === "pistol", moving, dt);
      fx.update(dt);
      kick = Math.max(0, kick - dt * 10);
      if (!weapon) return;
      camera.aspect = worldCamera.aspect;
      camera.updateProjectionMatrix();
      models.rifle.visible = weapon === "rifle";
      models.pistol.visible = weapon === "pistol";
      pose(weapon);
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(view, camera);
      renderer.autoClear = true;
    },
  };
}
