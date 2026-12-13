import * as T from "three";
import { combat, Stamina } from "./combat.js";
import { createSights } from "./sights.js";
import { setupRecording } from "./recording.js";
import * as audio from "./audio.js";
import { agent, creature } from "./models.js";
import { effects } from "./effects.js";
import { opponent } from "./kit.js";
import { city } from "./art.js";
const $ = (id) => document.getElementById(id);
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(51, 1, 0.04, 230);
const renderer = new T.WebGLRenderer({ antialias: true });
document.body.append(renderer.domElement);
const recordFrame = setupRecording(renderer.domElement);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setSize(innerWidth, innerHeight);
}
resize();
window.onresize = resize;
scene.background = new T.Color(0x95cfff);
scene.fog = new T.FogExp2(0xc9def6, 0.008);
scene.add(new T.HemisphereLight(0xf1f7ff, 0xbac4e0, 1.75));
const sun = new T.DirectionalLight(0xfff3de, 2.45);
sun.position.set(12, 40, -22);
sun.castShadow = true;
Object.assign(sun.shadow.camera, {
  left: -35,
  right: 35,
  top: 35,
  bottom: -35,
});
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.normalBias = 0.025;
scene.add(sun);
const world = city(scene),
  player = agent(),
  p = player.position;
scene.add(player);
scene.add(sun.target);
const fx = effects(scene, player.muzzle);
let stamina = new Stamina();
let clearedIn = 0;
const battle = combat(scene, world, fx, p, camera, (amount) => {
  if (state !== "playing") return;
  hp = Math.max(0, hp - amount);
  damage = 0.4;
  audio.injured();
  if (!hp) show("lost");
});
const sights = createSights(player.sights);
let aiming = false,
  walking = false,
  rightHeld = false,
  focus = 0;
function dropAim() {
  aiming = false;
  focus = 0;
  player.visible = true;
}
let vertical = 0,
  orbit = false,
  spin = 0,
  tilt = 0,
  jump = false;
const keys = new Set(),
  enemies = [],
  ray = new T.Raycaster(),
  center = new T.Vector2();
let reserve,
  yaw,
  pitch,
  hp,
  ammo,
  cool,
  reload,
  damage,
  hit,
  state,
  down = false,
  previous = false,
  phase,
  time = 0;
let weapon = "rifle",
  lastWeapon = "rifle",
  inventory,
  action = false,
  buttons = [],
  trigger = false;
let exploring = false,
  recoil = 0,
  pressed = false;
function equip(name) {
  dropAim();
  if (weapon) {
    inventory[weapon].ammo = ammo;
    inventory[weapon].reserve = reserve;
  }
  weapon = name;
  if (name) {
    lastWeapon = name;
    ({ ammo, reserve } = inventory[name]);
  }
  player.equip(name);
  cool = 0.22;
  reload = recoil = 0;
  down = pressed = false;
}
function command(code) {
  if (code === "KeyH") equip(weapon ? null : lastWeapon);
  if (code === "Digit1") equip("rifle");
  if (code === "Digit2") equip("pistol");
  if (code === "KeyE") action = true;
}
function show(status) {
  rightHeld = false;
  dropAim();
  audio.mission(
    status,
    exploring ? "roam.mp3" : phase ? "battle10.mp3" : "battle8.mp3",
  );
  state = status;
  down = pressed = false;
  const titles = {
    ready: "Contract 01　/　Clear the boulevard",
    paused: exploring ? "Free roam paused" : "Contract paused",
    empty: "Out of ammunition",
    lost: "Agent down",
    won: "District secured",
    next: "Contract 02　/　Stop the machines",
  };
  const labels = {
    ready: "ACCEPT",
    paused: "RESUME",
    empty: "RETRY",
    lost: "RETRY",
    won: "PLAY AGAIN",
    next: "ACCEPT",
  };
  $("brief").hidden = status === "playing";
  if (status === "playing") return;
  if (document.pointerLockElement) document.exitPointerLock();
  $("brief").innerHTML =
    "<small>MR JOHNSON　 /　 SECURE LINE</small><strong>" +
    titles[status] +
    "</strong><em>" +
    labels[status] +
    "　 ·　 CLICK / A</em><p>WASD / L move　 Mouse / R look　 Click / RT fire　 R / X reload<br>Hold right mouse / LT to aim down sights<br>Shift / LS sprint　 Space / A jump　 Hold C / LB to orbit<br>1 / 2 or Y switch　 H / B holster or draw　 E / RB lift<br>F / Back · " +
    (exploring ? "Return to contracts" : "Explore without enemies") +
    "</p>";
}
function reset(n, keepBodies = false) {
  clearedIn = 0;
  battle.clear(keepBodies);
  stamina = new Stamina();
  exploring = false;
  phase = n;
  vertical = spin = tilt = 0;
  orbit = jump = false;
  for (const e of enemies) {
    battle.detach(e);
    scene.remove(e);
  }
  enemies.length = 0;
  p.set(0, 0, 11);
  yaw = pitch = cool = reload = damage = hit = 0;
  hp = 120;
  world.sites.reset();
  weapon = null;
  action = false;
  trigger = false;
  inventory = {
    rifle: { ammo: 28, reserve: 140, capacity: 28 },
    pistol: { ammo: 12, reserve: 60, capacity: 12 },
  };
  equip("rifle");
  cool = 0;
  const wave = n
    ? [
        ["construct", 1, -6],
        ["drone", -4, 0],
        ["drone", 4, -4],
        ["construct", -3, -14],
      ]
    : [
        ["thug", -2, -2],
        ["alien", 3, -6],
        ["monster", 1, -13],
      ];
  for (const [type, x, z] of wave) {
    const e = type === "monster" ? creature() : opponent(type);
    e.stun = 0;
    e.type = type;
    e.position.set(x, type === "drone" ? 2 : 0, z);
    e.health = { thug: 3, alien: 4, monster: 8, construct: 6, drone: 2 }[type];
    e.speed = { thug: 1.55, alien: 2.5, monster: 1.25, construct: 1, drone: 2 }[
      type
    ];
    e.delay = 1;
    battle.attach(e, enemies.length);
    enemies.push(e);
    scene.add(e);
  }
  show(n ? "next" : "ready");
}
reset(0);
function toggleExplore(mouse) {
  clearedIn = 0;
  if (exploring) {
    reset(0);
    return;
  }
  for (const e of enemies) {
    battle.detach(e);
    scene.remove(e);
  }
  battle.clear(true);
  enemies.length = 0;
  exploring = true;
  equip(null);
  show("playing");
  if (mouse) document.body.requestPointerLock();
}
function start(mouse) {
  audio.unlock();
  if (["empty", "lost", "won"].includes(state))
    reset(state === "won" ? 0 : phase);
  show("playing");
  if (mouse) document.body.requestPointerLock();
}
window.onmousedown = (e) => {
  if (e.button === 2 && state === "playing") {
    rightHeld = true;
    return;
  }
  if (e.button !== 0) return;
  audio.unlock();
  if (state !== "playing") start(true);
  else if (document.pointerLockElement) down = pressed = true;
  else document.body.requestPointerLock();
};
window.oncontextmenu = (e) => e.preventDefault();
window.onmouseup = (e) => {
  if (e.button === 0) down = false;
  if (e.button === 2) rightHeld = false;
};
document.onpointerlockchange = () => {
  if (!document.pointerLockElement && state === "playing") show("paused");
};
window.onblur = () => {
  keys.clear();
  if (state === "playing") show("paused");
};
window.onkeydown = (e) => {
  if (!e.repeat) audio.unlock();
  if (state !== "playing" && e.code === "KeyF" && !e.repeat) {
    toggleExplore(true);
    return;
  }
  if (e.code === "KeyM" && !e.repeat) audio.toggle();
  if (state === "playing" && !e.repeat) command(e.code);
  keys.add(e.code);
  if (e.code === "Space" && !e.repeat && state === "playing") jump = true;
  if (e.code === "Escape" && state === "playing") show("paused");
};
window.onkeyup = (e) => keys.delete(e.code);
window.onmousemove = (e) => {
  if (document.pointerLockElement && state === "playing") {
    if (orbit || keys.has("KeyC")) {
      spin -= e.movementX * 0.004;
      tilt = T.MathUtils.clamp(tilt - e.movementY * 0.004, -1.3, 0.24);
      return;
    }
    const sensitivity = aiming ? 0.001 : 0.002;
    yaw -= e.movementX * sensitivity;
    pitch = T.MathUtils.clamp(pitch - e.movementY * sensitivity, -0.7, 0.65);
  }
};
function move(pos, x, z) {
  const valid = () =>
    !world.blocked(pos) &&
    !enemies.some(
      (o) =>
        o.position !== pos &&
        Math.abs(o.position.y - pos.y) < 1.55 &&
        Math.hypot(o.position.x - pos.x, o.position.z - pos.z) < 0.78,
    );
  const old = pos.clone();
  pos.x = T.MathUtils.clamp(pos.x + x, -500, 500);
  if (!valid()) pos.x = old.x;
  pos.z = T.MathUtils.clamp(pos.z + z, -500, 500);
  if (!valid()) pos.z = old.z;
}
function view() {
  player.rotation.y = yaw;
  const fov = 51 - focus * (weapon === "pistol" ? 12 : 19);
  if (camera.fov !== fov) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  player.visible = !aiming;
  camera.rotation.set(orbit ? tilt : pitch, orbit ? yaw + spin : yaw, 0, "YXZ");
  camera.position
    .set(
      orbit ? 0 : Math.min(0.73, camera.aspect * 0.48),
      0,
      orbit ? 3.2 : aiming ? 0 : 1.78,
    )
    .applyQuaternion(camera.quaternion)
    .add(p);
  const pivot = p.clone();
  pivot.y += orbit ? 0.94 : 1.49;
  camera.position.y += pivot.y - p.y;
  camera.position.y = Math.max(0.22, camera.position.y);
  world.clip(pivot, camera.position);
  sun.target.position.copy(p);
  sun.position.copy(p).add(new T.Vector3(12, 40, -22));
  camera.updateMatrixWorld();
}
function shoot() {
  cool = weapon === "pistol" ? 0.32 : 0.112;
  recoil = weapon === "pistol" ? 0.27 : 0;
  ammo--;
  if (aiming) sights.fire(weapon);
  else fx.fire();
  audio.shot(weapon);
  for (const enemy of enemies) enemy.updateMatrixWorld(true);
  ray.setFromCamera(center, camera);
  const result = ray.intersectObjects(enemies, true)[0];
  if (!result) return;
  if (world.clip(camera.position, result.point.clone())) return;
  let target = result.object;
  while (target.parent !== scene) target = target.parent;
  hit = 0.12;
  target.stun = 0.32;
  const power = weapon === "pistol" ? 2 : 1;
  audio.enemy(target.health <= power ? "death" : "hit", target, p, yaw);
  fx.impact(result.point, ["construct", "drone"].includes(target.type));
  if ((target.health -= power) <= 0) {
    battle.kill(target);
    enemies.splice(enemies.indexOf(target), 1);
    if (!enemies.length) {
      battle.clear(true);
      clearedIn = target.type === "monster" ? 2.7 : 1.4;
    }
  }
}
function tick(dt) {
  const pad = Array.from(navigator.getGamepads?.() ?? []).find(Boolean);
  const button = (i) => pad?.buttons[i]?.pressed,
    axis = (i) => (Math.abs(pad?.axes[i]) > 0.16 ? pad.axes[i] : 0);
  const a = button(0);
  if (button(8) && !buttons[8] && state !== "playing") toggleExplore(false);
  buttons[8] = button(8);
  if (button(9) && !buttons[9] && state === "playing") show("paused");
  buttons[9] = button(9);
  if (a && !previous) {
    if (state === "playing") jump = true;
    else start(false);
  }
  previous = a;
  if (state !== "paused") battle.settle(dt);
  if (state !== "playing") return;
  if (clearedIn > 0) {
    clearedIn -= dt;
    if (clearedIn <= 0) {
      if (phase) show("won");
      else reset(1, true);
    }
    return;
  }
  time += dt;
  for (const [index, code] of [
    [3, lastWeapon === "pistol" ? "Digit1" : "Digit2"],
    [1, "KeyH"],
    [5, "KeyE"],
  ]) {
    if (button(index) && !buttons[index]) command(code);
    buttons[index] = button(index);
  }
  world.vehicles.update(dt, time, p, enemies);
  const wasRiding = world.sites.riding;
  world.sites.update(p, dt, action);
  action = false;
  orbit = keys.has("KeyC") || !!button(4);
  aiming = !!weapon && !orbit && reload <= 0 && (rightHeld || !!button(6));
  focus = T.MathUtils.damp(focus, aiming ? 1 : 0, 22, dt);
  if (orbit) {
    spin -= axis(2) * dt * 3;
    tilt = T.MathUtils.clamp(tilt - axis(3) * dt * 2, -1.3, 0.24);
  } else {
    spin = tilt = 0;
    const look = dt * (aiming ? 0.5 : 1);
    yaw -= axis(2) * look * 2.4;
    pitch = T.MathUtils.clamp(pitch - axis(3) * look * 1.7, -0.7, 0.65);
  }
  const v = new T.Vector3(
    keys.has("KeyD") - keys.has("KeyA") + axis(0),
    0,
    keys.has("KeyS") - keys.has("KeyW") + axis(1),
  )
    .clampLength(0, 1)
    .applyAxisAngle(new T.Vector3(0, 1, 0), yaw);
  const run =
    !stamina.exhausted &&
    v.lengthSq() > 0.01 &&
    !aiming &&
    (keys.has("ShiftLeft") || keys.has("ShiftRight") || button(10));
  const step = dt * (aiming ? 2 : run ? 8 : 3.6);
  const before = p.clone();
  if (!wasRiding && !world.sites.riding) {
    const grounded = vertical === 0;
    move(p, v.x * step, v.z * step);
    const ground = world.sites.floor(p);
    if (jump && grounded) vertical = 6.6;
    if (vertical !== 0) {
      vertical -= 17 * dt;
      p.y = Math.max(ground, p.y + vertical * dt);
      if (p.y <= ground) vertical = 0;
    } else p.y = ground;
    audio.movement(
      !vertical ? p.distanceTo(before) : 0,
      run,
      grounded && vertical > 0,
      !grounded && !vertical,
    );
  } else vertical = 0;
  stamina.update(
    dt,
    run && Math.hypot(p.x - before.x, p.z - before.z) > 0.0001,
  );
  jump = false;
  const locomotion =
    v.length() > 0.05 && !world.sites.riding ? (run ? "run" : "walk") : "idle";
  walking = Math.hypot(p.x - before.x, p.z - before.z) > 0.0001 && !vertical;
  recoil = Math.max(0, recoil - dt);
  const animation = !weapon
    ? locomotion + ".001"
    : reload > 0
      ? weapon + "_reload"
      : recoil > 0
        ? "pistol_fire"
        : weapon + "_" + locomotion;
  player.animate(
    animation,
    dt * (reload > 0 ? 1.7 : animation === "pistol_fire" ? 2.8 : 1),
  );
  view();
  damage -= dt;
  hit -= dt;
  cool -= dt;
  const firing = down || pressed || button(7);
  if (weapon) {
    const capacity = inventory[weapon].capacity;
    if (reload > 0) {
      reload -= dt;
      if (reload <= 0) {
        const count = Math.min(capacity - ammo, reserve);
        ammo += count;
        reserve -= count;
      }
    } else if (!ammo && !reserve) {
      const other = weapon === "pistol" ? "rifle" : "pistol";
      if (inventory[other].ammo + inventory[other].reserve) equip(other);
      else show("empty");
    } else if (
      reserve &&
      (!ammo || ((keys.has("KeyR") || button(2)) && ammo < capacity))
    ) {
      reload = 1.25;
      audio.reload();
    } else if (
      !orbit &&
      firing &&
      (weapon === "rifle" || !trigger || pressed) &&
      cool <= 0
    )
      shoot();
  }
  trigger = firing;
  pressed = false;
  if (state !== "playing") return;
  battle.advance(dt);
  if (state !== "playing") return;
  for (const e of enemies) {
    const d = p.clone().sub(e.position);
    d.y = 0;
    const range = d.length();
    if (e.type === "monster" && !e.roared && range < 19) {
      audio.roar();
      e.roared = true;
    }
    d.normalize();
    e.rotation.y = Math.atan2(d.x, d.z);
    if (e.type === "drone") e.position.y = 1.85 + 0.35 * Math.sin(time * 3);
    e.stun = Math.max(0, e.stun - dt);
    e.rotation.order = "YXZ";
    e.rotation.x = -0.18 * Math.sin((Math.PI * e.stun) / 0.32);
    battle.update(e, dt, range, d, move, yaw);
    if (state !== "playing") return;
  }
}
const ctx = $("radar").getContext("2d");
function hud() {
  battle.hud(enemies, state === "playing");
  $("stamina").value = stamina.value;
  $("stamina").classList.toggle("tired", stamina.exhausted);
  $("energy").textContent =
    (stamina.exhausted ? "RECOVERING" : "STAMINA") +
    "  " +
    Math.ceil(stamina.value) +
    "%";
  $("sound").textContent = audio.label();
  document.getElementById("reserve").textContent = reserve;
  $("hp").textContent = $("life").value = hp;
  $("ammo").textContent = reload > 0 ? "↻" : ammo;
  $("objective").textContent = exploring
    ? "Blue entrances · Explore"
    : clearedIn > 0
      ? "Area clear"
      : state === "won"
        ? "Contracts complete"
        : enemies.length + " hostiles remaining";
  $("hurt").style.opacity = Math.max(0, damage * 2);
  $("aim").style.borderColor = hit > 0 ? "white" : "";
  $("aim").hidden = orbit || !weapon;
  $("aim").classList.toggle("ads", aiming);
  $("rounds").hidden = !weapon;
  $("weapon").textContent =
    weapon === "pistol"
      ? "PISTOL  /  SEMI"
      : weapon
        ? "RAVEN-9  /  AUTO"
        : "HOLSTERED · H / B";
  $("district").textContent = world.sites.hint(p);
  ctx.fillStyle = "#0a111bf5";
  ctx.fillRect(0, 0, 320, 320);
  ctx.save();
  ctx.translate(160, 160);
  ctx.rotate(yaw + (orbit ? spin : 0));
  ctx.fillStyle = "#374352";
  world.radar(ctx, p);
  ctx.fillStyle = "#ff5359";
  for (const e of enemies) {
    const v = e.position.clone().sub(p).multiplyScalar(5).clampLength(0, 146);
    ctx.beginPath();
    ctx.arc(v.x, v.z, 8, 0, 7);
    ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = "#84deff";
  ctx.beginPath();
  ctx.moveTo(160, 145);
  ctx.lineTo(149, 172);
  ctx.lineTo(171, 172);
  ctx.fill();
}
world.vehicles.update(0, 0, p, enemies);
world.sites.update(p, 0, false);
let last = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = T.MathUtils.clamp((now - last) / 1000, 0, 0.05);
  fx.update(dt);
  tick(dt);
  last = now;
  view();
  hud();
  world.update(p);
  renderer.render(scene, camera);
  sights.render(renderer, camera, aiming ? weapon : null, dt, walking);
  recordFrame(now);
});
