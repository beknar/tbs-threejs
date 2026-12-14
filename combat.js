import * as T from "three";
import * as audio from "./audio.js";

export class Stamina {
  value = 100;
  exhausted = false;
  rest = 0;
  update(dt, running) {
    if (running) {
      this.value = Math.max(0, this.value - 20 * dt);
      this.rest = 0.8;
      if (this.value < 0.001) {
        this.value = 0;
        this.exhausted = true;
      }
    } else {
      this.rest = Math.max(0, this.rest - dt);
      if (!this.rest) this.value = Math.min(100, this.value + 16 * dt);
      if (this.value >= 25) this.exhausted = false;
    }
  }
}

const attacks = {
  thug: {
    kind: "blade",
    color: 0xfef5c8,
    speed: 16,
    power: 10,
    reach: 21,
    pause: 3.3,
    windup: 0.75,
  },
  monster: {
    kind: "fire",
    color: 0xff5d17,
    speed: 12,
    power: 16,
    reach: 28,
    pause: 4,
    windup: 1,
  },
  alien: {
    kind: "bolt",
    color: 0x49dfff,
    speed: 22,
    power: 11,
    reach: 24,
    pause: 3.2,
    windup: 0.8,
  },
  construct: {
    kind: "round",
    color: 0xffb146,
    speed: 40,
    power: 9,
    reach: 32,
    pause: 3.1,
    windup: 0.65,
  },
  drone: {
    kind: "round",
    color: 0xffb146,
    speed: 34,
    power: 6,
    reach: 27,
    pause: 3.5,
    windup: 0.65,
  },
};
const V = T.Vector3;
const up = new V(0, 1, 0);
const heights = {
  thug: 1.35,
  alien: 1.65,
  monster: 1.9,
  construct: 1.65,
  drone: 0,
};
function origin(enemy) {
  return enemy.position.clone().addScaledVector(up, heights[enemy.type]);
}
const base = new T.BoxGeometry();
const sphere = new T.IcosahedronGeometry(1, 1);
const materials = new Map();
function shape(parent, geo, color, w, h, d) {
  if (!materials.has(color))
    materials.set(color, new T.MeshBasicMaterial({ color }));
  const mesh = new T.Mesh(geo, materials.get(color));
  mesh.scale.set(w, h, d);
  parent.add(mesh);
  return mesh;
}
const mint = 0x79f6bb;
function meter() {
  const group = new T.Group();
  shape(group, base, 0x12202c, 1.16, 0.168, 0.012);
  group.fill = shape(group, base, mint, 1.1, 0.028, 0.014);
  group.fill.position.y = -0.026;
  group.health = shape(group, base, 0xff5867, 1.1, 0.063, 0.014);
  group.health.position.y = 0.034;
  return group;
}
// Resolve fractional power damage and update the meter before a lethal hit detaches it.
export function damageEnemy(enemy, amount) {
  const remaining = enemy.health - amount;
  enemy.health = remaining < 1e-9 ? 0 : remaining;
  const fill = enemy.bar.health;
  fill.scale.x = 1.1 * (enemy.health / enemy.maxHealth);
  fill.position.x = (fill.scale.x - 1.1) / 2;
  return enemy.health === 0;
}
function projectile(spec) {
  const g = new T.Group();
  if (spec.kind === "blade") {
    for (let i = 0; i < 3; i++) {
      const blade = shape(g, base, spec.color, 0.44, 0.06, 0.047);
      blade.rotation.z = (i * Math.PI) / 3;
    }
    shape(g, sphere, 0x43454a, 0.085, 0.085, 0.06);
  } else if (spec.kind === "round") {
    shape(g, base, spec.color, 0.05, 0.05, 0.85);
    shape(g, base, 0xffffda, 0.06, 0.06, 0.28);
  } else {
    const size = spec.kind === "fire" ? 0.23 : 0.13;
    shape(g, sphere, spec.color, size, size, size);
    shape(g, sphere, 0xffffff, size * 0.64, size * 0.64, size * 1.25);
    if (spec.kind === "bolt")
      for (let i = 0; i < 8; i++) shape(g, base, spec.color, 0.046, 0.046, 0.3);
  }
  return g;
}
export function combat(scene, world, fx, player, camera, hurt) {
  const shots = [],
    bodies = [];
  function attach(e, index) {
    e.stamina = new Stamina();
    e.spec = attacks[e.type];
    e.cooldown = 1.2 + index * 0.62;
    e.charge = 0;
    e.maxHealth = e.health;
    e.bar = meter();
    e.warning = shape(scene, sphere, e.spec.color, 0.01, 0.01, 0.01);
    e.warning.visible = false;
    scene.add(e.bar);
  }
  function detach(e) {
    scene.remove(e.bar, e.warning);
  }
  function clear(keepBodies = false) {
    for (const s of shots) scene.remove(s.mesh);
    shots.length = 0;
    if (!keepBodies) {
      for (const body of bodies) scene.remove(body.e);
      bodies.length = 0;
    }
  }
  function kill(e) {
    detach(e);
    e.rotation.x = 0;
    e.rotation.order = "YXZ";
    const floor = world.sites.floor(e.position);
    const clip = e.death?.();
    bodies.push({
      e,
      floor,
      clip,
      age: 0,
      startY: e.position.y,
      phase: e.type === "drone" ? 0.72 : (clip?.duration ?? 0.9),
    });
  }
  function settle(dt) {
    for (const body of bodies) {
      const { e, floor, startY, clip, phase } = body;
      if (body.age >= phase) continue;
      body.age += dt;
      const t = Math.min(1, body.age / phase);
      if (e.type === "drone") {
        e.rotation.z = t * 3.34;
        e.rotation.y += dt * 5;
        e.position.y = T.MathUtils.lerp(startY, floor + 0.22, t * t);
        if (t === 1) fx.impact(e.position, true);
      } else if (e.type === "monster" && clip) {
        clip.update(dt);
      } else {
        // The humanoid clips end at the handoff to Unreal's ragdoll.
        // Carry the animated pose into a fall around the feet.
        clip?.update(dt);
        const fall = T.MathUtils.smoothstep(t, 0.23, 0.94);
        e.rotation.x = (e.type === "alien" ? 1 : -1) * Math.PI * 0.5 * fall;
        e.position.y = floor + 0.32 * fall;
        if (t > 0.72 && t < 1) {
          e.updateMatrixWorld(true);
          const lowest = new T.Box3().setFromObject(e, true).min.y;
          e.position.y +=
            (floor + 0.012 - lowest) * T.MathUtils.smoothstep(t, 0.72, 1);
        }
      }
      if (t === 1) {
        e.updateMatrixWorld(true);
        const bounds = new T.Box3().setFromObject(e, true);
        e.position.y += floor + 0.012 - bounds.min.y;
      }
    }
  }
  function launch(e, yaw) {
    world.crowd.alarm(e.position);
    const { spec, target } = e;
    const mesh = projectile(spec);
    mesh.position.copy(origin(e));
    const velocity = target.clone().sub(mesh.position);
    const flight = velocity.length() / spec.speed;
    velocity.normalize().multiplyScalar(spec.speed);
    const gravity = spec.kind === "blade" ? 6 : 0;
    velocity.y += (gravity * flight) / 2;
    mesh.lookAt(target);
    scene.add(mesh);
    shots.push({ attacker:e, mesh, velocity, spec, gravity, life: flight + 0.55 });
    audio.ranged(spec.kind, e.position, player, yaw);
  }
  function advance(dt) {
    const hitbox = new T.Box3().setFromCenterAndSize(
      player.clone().addScaledVector(up, 0.92),
      new V(0.84, 1.74, 0.84),
    );
    for (let i = shots.length - 1; i >= 0; i--) {
      const { mesh, velocity, spec, gravity } = shots[i];
      const point = mesh.position,
        prev = point.clone();
      point.addScaledVector(velocity, dt);
      velocity.y -= gravity * dt;
      const blocked = world.clip(prev, point);
      const path = new T.Ray(prev, point.clone().sub(prev).normalize());
      const strike = path.intersectBox(hitbox, new V());
      const hit =
        hitbox.containsPoint(prev) ||
        (strike &&
          strike.distanceToSquared(prev) <= point.distanceToSquared(prev));
      shots[i].life -= dt;
      if (hit || blocked || point.y < 0 || shots[i].life <= 0) {
        if (hit) hurt(spec.power,shots[i].attacker);
        else if (blocked || point.y < 0) fx.impact(point, true);
        scene.remove(mesh);
        shots.splice(i, 1);
        continue;
      }
      if (spec.kind === "blade") mesh.rotateZ(dt * 20);
      if (spec.kind === "bolt") {
        let last = new V();
        for (const segment of mesh.children.slice(2)) {
          const next = new V(
            Math.random() * 0.32 - 0.16,
            Math.random() * 0.32 - 0.16,
            last.z - 0.25,
          );
          segment.position.lerpVectors(last, next, 0.5);
          segment.scale.z = next.distanceTo(last);
          segment.quaternion.setFromUnitVectors(
            new V(0, 0, 1),
            next.clone().sub(last).normalize(),
          );
          last = next;
        }
      }
      if (spec.kind !== "round")
        fx.trail(prev, point, spec.color, spec.kind === "fire" ? 0.48 : 0.14);
    }
  }
  function update(e, dt, range, dir, move, yaw) {
    const { spec, stamina } = e;
    const before = e.position.clone();
    let running = false;
    e.cooldown -= dt;
    if (e.stun > 0) {
      e.charge = 0;
      e.cooldown = Math.max(0.6, e.cooldown);
      move(e.position, -dir.x * dt, -dir.z * dt);
      e.animate?.("hit", dt);
    } else if (e.charge > 0) {
      e.charge = Math.max(0, e.charge - dt);
      e.animate?.("attack", dt);
      if (!e.charge) {
        launch(e, yaw);
        e.cooldown = spec.pause;
      }
    } else if (range > 1.75) {
      const target = player.clone().addScaledVector(up, 0.96);
      if (
        range < spec.reach &&
        range > 4 &&
        e.cooldown <= 0 &&
        !world.clip(origin(e), target)
      ) {
        e.target = target;
        e.charge = spec.windup;
      } else {
        running =
          !stamina.exhausted &&
          range > 7 &&
          (e.cooldown > 0 || range > spec.reach);
        const step = e.speed * dt * (running ? 2.15 : 1);
        move(e.position, dir.x * step, dir.z * step);
        if (e.type !== "drone") e.position.y = world.sites.floor(e.position);
        e.animate?.(running ? "run" : "walk", dt);
      }
    } else {
      e.animate?.("attack", dt);
      if (
        Math.abs(player.y - e.position.y) <= 2.3 &&
        !world.clip(origin(e), player.clone().addScaledVector(up, 1))
      ) {
        e.delay -= dt;
        if (e.delay <= 0) {
          world.crowd.alarm(e.position);
          audio.enemy("attack", e, player, yaw);
          hurt(e.type === "monster" ? 26 : 14,e);
          e.delay = 1;
        }
      }
    }
    stamina.update(
      dt,
      running && before.distanceToSquared(e.position) > 0.000001,
    );
    e.warning.visible = e.charge > 0;
    if (e.warning.visible) {
      e.warning.position.copy(origin(e)).addScaledVector(dir, 0.52);
      e.warning.scale.setScalar(0.07 + 0.16 * (1 - e.charge / spec.windup));
    }
  }
  function hud(enemies, visible) {
    for (const e of enemies) {
      const { bar, stamina } = e;
      bar.position
        .copy(e.position)
        .addScaledVector(
          up,
          { monster: 3, alien: 2.45, thug: 2.1, drone: 0.62, construct: 2.55 }[
            e.type
          ],
        );
      bar.visible =
        visible &&
        bar.position.distanceTo(player) < 40 &&
        !world.clip(camera.position, bar.position.clone());
      if (!bar.visible) continue;
      bar.quaternion.copy(camera.quaternion);
      bar.fill.scale.x = (1.1 * stamina.value) / 100;
      bar.fill.position.x = (bar.fill.scale.x - 1.1) / 2;
      bar.fill.material =
        materials.get(stamina.exhausted ? 0xffb146 : mint) ??
        materials.get(mint);
    }
  }
  return {
    attach,
    detach,
    update,
    advance,
    settle,
    hud,
    kill,
    clear,
    bodies,
    shots,
  };
}
