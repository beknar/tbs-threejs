import * as T from "three";
export function effects(scene, muzzle) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d"),
    g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "white");
  g.addColorStop(0.32, "#ffffffa0");
  g.addColorStop(1, "#fff0");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const map = new T.CanvasTexture(canvas);
  const light = new T.PointLight(0xff9a42, 0, 3);
  muzzle.add(light);
  const pool = Array.from({ length: 160 }, () => {
    const s = new T.Sprite(
      new T.SpriteMaterial({ map, transparent: true, depthWrite: false }),
    );
    scene.add(s);
    s.visible = false;
    s.velocity = new T.Vector3();
    return s;
  });
  let cursor = 0;
  function spawn(
    position,
    color,
    size,
    duration,
    gravity,
    velocity,
    additive = false,
  ) {
    const s = pool[cursor++ % pool.length];
    s.visible = true;
    s.position.copy(position);
    s.velocity.copy(velocity);
    s.material.color.set(color);
    s.material.opacity = 1;
    s.material.blending = additive ? T.AdditiveBlending : T.NormalBlending;
    s.scale.setScalar(size);
    Object.assign(s, { size, duration, life: duration, gravity });
  }
  return {
    trail(start, end, color, size) {
      for (let i = 0; i < 5; i++) {
        spawn(
          start.clone().lerp(end, i / 5),
          color,
          size,
          0.15 + Math.random() * 0.1,
          0,
          new T.Vector3(0, 0.25, 0),
          true,
        );
      }
    },
    fire() {
      const pos = muzzle.getWorldPosition(new T.Vector3()),
        dir = muzzle.getWorldDirection(new T.Vector3());
      light.intensity = 6;
      spawn(pos, 0xffaa33, 0.55, 0.085, 0, dir.clone().multiplyScalar(2), true);
      spawn(pos, 0xfff9ce, 0.23, 0.065, 0, dir.clone().multiplyScalar(3), true);
      for (let i = 0; i < 4; i++)
        spawn(
          pos,
          0xaeb5c3,
          0.12,
          0.45 + Math.random() * 0.32,
          1,
          dir
            .clone()
            .multiplyScalar(Math.random())
            .add(new T.Vector3(Math.random() * 0.4 - 0.2, 0.32, 0)),
        );
    },
    impact(pos, machine) {
      for (let i = 0; i < 24; i++) {
        const v = new T.Vector3()
          .randomDirection()
          .multiplyScalar(1 + Math.random() * 3);
        v.y += 1;
        spawn(
          pos,
          machine ? 0xffb330 : 0xb40519,
          machine ? 0.084 : 0.14,
          0.25 + Math.random() * 0.33,
          -9,
          v,
          machine,
        );
      }
    },
    update(dt) {
      light.intensity = Math.max(0, light.intensity - dt * 80);
      for (const s of pool)
        if (s.visible) {
          s.life -= dt;
          if (s.life <= 0) {
            s.visible = false;
            continue;
          }
          const t = s.life / s.duration;
          s.velocity.y += s.gravity * dt;
          s.position.addScaledVector(s.velocity, dt);
          s.material.opacity = s.gravity === 1 ? t * 0.5 : t;
          s.scale.setScalar(s.size * (s.gravity === 1 ? 5 - 4 * t : 1));
        }
    },
  };
}
