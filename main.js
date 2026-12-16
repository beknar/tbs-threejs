import { cities } from "./cities.js";
import { options, optionsButton, mouseScale, adjustMouse, vsync } from "./options.js";
import { powers } from "./powers.js";
import { citizens } from "./citizens.js";
import { atlas } from "./atlas.js";
import * as T from "three";
import { damageEnemy, combat, Stamina } from "./combat.js";
import { createSights } from "./sights.js";
import { setupRecording } from "./recording.js";
import * as audio from "./audio.js";
import { agent, creature } from "./models.js";
import { effects } from "./effects.js";
import { opponent } from "./kit.js";
import { city } from "./art.js";
import { skybox } from "./sky.js";
import { normalizeSeed } from "./city-plan.js";
const $ = (id) => document.getElementById(id);
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(51, 1, 0.04, 230);
let gpu, renderer;
if (navigator.gpu && new URL(location.href).searchParams.get("renderer")!=="webgl") {
  try {
    gpu=await import("./gpu-lighting.js");
    renderer=await gpu.createGPU();
  } catch (error) {
    console.warn("Using WebGL lighting",error);
    gpu=null;
  }
}
renderer ??= new T.WebGLRenderer({ antialias: true });
renderer.toneMapping=T.ACESFilmicToneMapping;
renderer.domElement.dataset.renderer=gpu?"webgpu":"webgl";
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
scene.fog = new T.Fog(0xa6bfd9, 32, 228);
scene.add(new T.HemisphereLight(0xe2efff, 0xc4b6a9, 1.32));
const sun = new T.DirectionalLight(0xffefd6, 3.65);
sun.position.set(12, 40, -22);
sun.castShadow = true;
Object.assign(sun.shadow.camera, {
  left: -35,
  right: 35,
  top: 35,
  bottom: -35,
});
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.normalBias = 0.035;
sun.shadow.bias = -0.000035;
// Keep static walls on the same shadow texels as the player moves.
// The two axes match the directional light camera's lookAt basis.
const sunOffset = sun.position.clone();
const lightAxis = sunOffset.clone().normalize();
const shadowX = new T.Vector3().crossVectors(sun.up, lightAxis).normalize();
const shadowY = new T.Vector3().crossVectors(lightAxis, shadowX);
const shadowCamera = sun.shadow.camera;
const texelX = (shadowCamera.right - shadowCamera.left) / sun.shadow.mapSize.x;
const texelY = (shadowCamera.top - shadowCamera.bottom) / sun.shadow.mapSize.y;
function trackSun(position) {
  const x = Math.round(position.dot(shadowX) / texelX) * texelX;
  const y = Math.round(position.dot(shadowY) / texelY) * texelY;
  sun.target.position.copy(shadowX).multiplyScalar(x)
    .addScaledVector(shadowY, y)
    .addScaledVector(lightAxis, Math.round(position.dot(lightAxis)));
  sun.position.copy(sun.target.position).add(sunOffset);
}
scene.add(sun);
const moveClouds=(gpu?.sky ?? skybox)(scene,sun);
const lighting=gpu ?? await import("./webgl-lighting.js");
const renderCity=lighting.pipeline(renderer,scene,camera);
let classId = 0;
const seedField=$("citySeed");
const seed=normalizeSeed(new URL(location.href).searchParams.get("seed"));
seedField.value=seed;
function generateCity(value) {
  const url=new URL(location.href);
  url.searchParams.delete("city");
  url.searchParams.set("seed",normalizeSeed(value));
  location.assign(url);
}
$("seedForm").onsubmit=e=>{
  e.preventDefault();
  generateCity(seedField.value);
};
$("shuffle").onclick=()=>generateCity(crypto.getRandomValues(new Uint32Array(1))[0].toString(36));
const cityId=new URL(location.href).searchParams.get("city");
const imported=Object.hasOwn(cities,cityId);
const [spawnX,spawnZ]=imported && cities[cityId].spawn || [0,0];
for(const [id,{label,landmark,district,extent}] of Object.entries(cities)){
  const link=document.createElement("a");
  link.id=id;
  link.href="?city="+id;
  link.textContent=label;
  link.title=(landmark??district)+" · "+(extent/500)**2+" km²";
  if(id===cityId)link.setAttribute("aria-current","page");
  $("cityList").append(link);
}
if(imported)$("roster").textContent="Loading "+cities[cityId].label+"…";
const world = imported ? await (await import("./seattle.js")).mappedCity(scene,cityId) : await city(scene,seed),
  player = agent(),
  p = player.position;
if(imported){
  $("location").textContent="THE BEAUTIFUL SYNDICATE　 /　 "+world.plan.label.toUpperCase();
  $("osm").hidden=false;
  $("mapData").textContent="Save "+world.plan.label+" map";
  $("mapData").download=cityId+"-map.json";
}
world.crowd=citizens(scene,world);
const cityMap = atlas(world.sites.sites,p,world.plan);
function toggleMap() {
  cityMap.toggle();
  keys.clear();
  down = pressed = rightHeld = jump = action = false;
  dropAim();
}
scene.add(player);
scene.add(sun.target);
const fx = effects(scene, player.muzzle);
let stamina = new Stamina();
let clearedIn = 0;
const battle = combat(scene, world, fx, p, camera, (amount,attacker) => {
  if (state !== "playing") return;
  amount=skills.incoming(amount,attacker,hp);
  if(amount===0)return;
  hp = Math.max(0, hp - amount);
  damage = 0.4;
  audio.injured(classId, hp === 0);
  if (!hp) show("lost");
});
const sights = createSights(player.sights);
gpu?.adaptMaterials(scene,player.sights);
let aiming = false,
  walking = false,
  rightHeld = false,
  focus = 0,
  aimProgress = 0;
function dropAim() {
  aiming = false;
  focus = aimProgress = 0;
  player.visible = true;
}
let vertical = 0,
  supportHeight = 0,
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
const skills=powers(scene,world,player,camera,enemies,battle,applyHit,amount=>{
  hp=T.MathUtils.clamp(hp+amount,1,120);
});
const primary = id => ["rifle", "pistol", "pistol", "smg"][id];
function equip(name) {
  if (name && name!=="pistol" && name!==primary(classId)) return;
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
const panel = $("floors");
let cabin, restoreMouse;
function closePanel(target) {
  const current = cabin;
  panel.close();
  cabin = null;
  if (target !== undefined) current.go(target);
  if (restoreMouse && document.hasFocus()) document.body.requestPointerLock();
}
$("cancelLift").onclick = () => closePanel();
panel.oncancel = e => { e.preventDefault(); closePanel(); };
function openPanel(inside) {
  cabin = inside;
  restoreMouse = !!document.pointerLockElement;
  keys.clear();
  down = pressed = rightHeld = jump = action = false;
  dropAim();
  $("liftName").textContent = inside.name + "  /  ELEVATOR";
  const rows = inside.levels.map((_,i)=>i).reverse().map(i => {
    const row = document.createElement("button");
    row.disabled = i === inside.current;
    const label = row.disabled ? "You are here" : i ? "Floor "+(i+1) : "Lobby · Street";
    row.innerHTML = "<strong>"+String(i+1).padStart(2,"0")+"</strong>"+label;
    row.onclick = () => closePanel(i);
    return row;
  });
  $("destinations").replaceChildren(...rows);
  panel.querySelector("p").textContent = "Select with 1–"+Math.min(9,inside.levels.length)+", arrow keys or click a floor.";
  panel.showModal();
  if (restoreMouse) document.exitPointerLock();
  rows.find(row=>!row.disabled).focus();
}
function cycleFloor(direction) {
  const rows = [...panel.querySelectorAll("#destinations button:enabled")];
  rows[(rows.indexOf(document.activeElement)+direction+rows.length)%rows.length].focus();
}
function command(code) {
  if(classId && !world.sites.riding){
    if(code==="KeyZ")skills.cycle(-1);
    if(code==="KeyX")skills.cycle(1);
    if(code==="KeyG")skills.cast();
    if(classId===2 && code==="KeyV")skills.cast("Dash");
    if(classId===2 && code==="KeyB")skills.cast("Roll");
  }
  if (code==="KeyE" || code==="KeyQ") {
    const inside = world.sites.cabin(p);
    if (inside) return openPanel(inside);
  }
  if (code === "KeyH") equip(weapon ? null : lastWeapon);
  if (code === "Digit1") equip(primary(classId));
  if (code === "Digit2") equip("pistol");
  if (code === "KeyE") action = true;
}
function show(status) {
  if(cityMap.open) toggleMap();
  $("powers").hidden=true;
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
    (classId?"　 ·　 CLICK / A</em><p>"+(classId===3?"1 SMG · 2 pistol · Y switch":"Pistol only")+" · H / B draw · R / X reload<br>Z / X or D-pad left / right select · G / D-pad down use<br>"+(classId===2?"V dash · B roll<br>":"")+"Tab map · E interact · K classes<br>F / Back · ":
    "　 ·　 CLICK / A</em><p>WASD / L move　 Mouse / R look　 Click / RT fire　 R / X reload<br>Hold right mouse / LT to aim down sights<br>Shift / LS sprint　 Space / A jump　 Hold C / LB to orbit<br>1 / 2 or Y switch　 H / B holster or draw　 E / RB doors and lift<br>Tab / Back map　 Lift · Click or digits / D-pad + A<br>K / Y classes　 F / Back · ") +
    (exploring ? "Return to contracts" : "Explore without enemies") +
    "<br>K / Right stick click during play · Switch class and restart" +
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
  p.set(spawnX, 0, spawnZ+11);
  yaw = pitch = cool = reload = damage = hit = 0;
  hp = 120;
  skills.reset(classId);
  world.sites.reset();
  weapon = null;
  action = false;
  trigger = false;
  inventory = {
    rifle: { ammo: 28, reserve: 140, capacity: 28 },
    smg: { ammo: 32, reserve: 160, capacity: 32 },
    pistol: { ammo: 12, reserve: 60, capacity: 12 },
  };
  equip(primary(classId));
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
    e.position.set(spawnX+x, type === "drone" ? 2 : 0, spawnZ+z);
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
const roster = $("roster");
const choices = ["Soldier","Mage","Martial Artist","Medic"];
let preview = 0;
function previewClass(id) {
  if(!player.available[id]) return;
  preview=id;
  player.select(id);
  sights.setBareArms(id === 2 ? player.bareArms : null);
  player.equip(id===3 ? null : primary(id));
  player.rotation.y=0;
}
function selectClass(id){
  if(!player.available[id]) return;
  classId=id;
  previewClass(id);
  $("classes").hidden=true;
  reset(0);
}
function pickClass(){
  if(cityMap.open) toggleMap();
  if(panel.open) {
    restoreMouse=false;
    closePanel();
  }
  down = pressed = rightHeld = jump = action = false;
  $("classes").querySelector("h1").textContent = state==="playing" || state==="paused"
    ? "Choose to restart" : "Choose your class";
  p.set(spawnX, 0, spawnZ+11);
  if(document.pointerLockElement) document.exitPointerLock();
  state="select";
  $("classes").hidden=false;
  $("brief").hidden=true;
  keys.clear();
  dropAim();
  previewClass(classId);
  roster.children[classId].focus();
}
roster.replaceChildren(...choices.map((name,i)=>{
  const row=document.createElement("button");
  row.disabled=!player.available[i];
  const feature=["Rifle and pistol · Sustained fire","Pistol · Elemental spells","Pistol · Chi strikes and evasive movement","SMG and pistol · Heal, regenerate and sedate"][i];
  row.innerHTML="<small>0"+(i+1)+"</small><span>"+name+"</span><p>"+(row.disabled?"Model unavailable":feature)+"</p>";
  row.onfocus=()=>previewClass(i);
  row.onmouseenter=()=>{if(document.activeElement!==seedField)row.focus()};
  row.onclick=()=>selectClass(i);
  return row;
}));
function cycleClass(dir){
  let id=preview;
  do id=(id+dir+choices.length)%choices.length; while(!player.available[id]);
  roster.children[id].focus();
}
reset(0);
pickClass();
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
  stamina = new Stamina();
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
function openOptions() {
  if (cityMap.open || panel.open || options.open) return;
  if (state === "playing") show("paused");
  keys.clear();
  jump = false;
  options.showModal();
}
optionsButton.onclick = openOptions;
options.onclose = () => optionsButton.blur();
window.onmousedown = (e) => {
  if (options.open || optionsButton.contains(e.target)) return;
  if (state==="select" || cityMap.open || panel.open) return;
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
window.addEventListener("wheel",e=>{
  if(state==="playing" && classId && !cityMap.open && !panel.open){
    e.preventDefault();
    skills.cycle(Math.sign(e.deltaY));
  }
},{passive:false});
window.onmouseup = (e) => {
  if (e.button === 0) down = false;
  if (e.button === 2) rightHeld = false;
};
document.onpointerlockchange = () => {
  if (!panel.open && !document.pointerLockElement && state === "playing") show("paused");
};
window.onblur = () => {
  if (panel.open) closePanel();
  keys.clear();
  if (state === "playing") show("paused");
};
window.onkeydown = (e) => {
  if (options.open) {
    if (e.code === "KeyO" && !e.repeat) options.close();
    return;
  }
  if (e.code === "KeyO" && !e.repeat && !e.ctrlKey && !e.metaKey && !$("seedForm").contains(e.target)) {
    openOptions();
    return;
  }
  if(state==="select"){
    if($("seedForm").contains(e.target))return;
    if(e.repeat)return;
    if(/^[1234]$/.test(e.key))selectClass(+e.key-1);
    else if(e.key==="ArrowUp"||e.key==="ArrowDown")cycleClass(e.key==="ArrowUp"?-1:1);
    return;
  }
  if (!e.repeat && e.code==="KeyK") return pickClass();
  if (!panel.open && state==="playing" && e.code==="Tab") {
    e.preventDefault();
    if(!e.repeat) toggleMap();
    return;
  }
  if (cityMap.open) {
    keys.add(e.code);
    return;
  }
  if (panel.open) {
    if (!e.repeat && /^[1-9]$/.test(e.key) && Number(e.key)<=cabin.levels.length) closePanel(Number(e.key)-1);
    else if (e.key==="ArrowUp" || e.key==="ArrowDown")
      cycleFloor(e.key==="ArrowUp" ? -1 : 1);
    return;
  }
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
// Returning false here would cancel native Space activation in dialogs.
window.onkeyup = (e) => { keys.delete(e.code); };
window.onmousemove = (e) => {
  if(cityMap.open) return;
  if (document.pointerLockElement && state === "playing") {
    if (orbit || keys.has("KeyC")) {
      spin -= e.movementX * 0.004 * mouseScale;
      tilt = T.MathUtils.clamp(tilt - e.movementY * 0.004 * mouseScale, -1.3, 0.24);
      return;
    }
    const sensitivity = (aiming ? 0.001 : 0.002) * mouseScale;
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
  const limit=world.plan.extent??500;
  pos.x = T.MathUtils.clamp(pos.x + x, -limit, limit);
  if (!valid()) pos.x = old.x;
  pos.z = T.MathUtils.clamp(pos.z + z, -limit, limit);
  if (!valid()) pos.z = old.z;
}
function view() {
  if(state==="select"){
    const offset=Math.min(1.45,camera.aspect*0.74);
    camera.position.set(p.x+offset,p.y+1.13,p.z-2.75);
    camera.lookAt(p.x+offset,p.y+0.95,p.z);
    camera.updateMatrixWorld();
    return;
  }
  player.rotation.y = yaw;
  const fov = 51 - focus * (weapon === "pistol" ? 12 : 19);
  if (camera.fov !== fov) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  // Travel alongside the shoulder first. Only turn inward once the
  // third-person rig is out of view, including on a reversed transition.
  const shoulder = Math.min(0.73, camera.aspect * 0.48);
  const clearance = T.MathUtils.lerp(
    shoulder, Math.max(shoulder, 0.62), T.MathUtils.smoothstep(focus, 0, 0.4),
  );
  const inward = T.MathUtils.smoothstep(focus, 0.55, 1);
  camera.rotation.set(orbit ? tilt : pitch, orbit ? yaw + spin : yaw, 0, "YXZ");
  camera.position
    .set(
      orbit ? 0 : T.MathUtils.lerp(clearance, 0.42, inward),
      0,
      orbit ? 3.2 : 1.78 * (1 - focus),
    )
    .applyQuaternion(camera.quaternion)
    .add(p);
  const pivot = p.clone();
  pivot.y += orbit ? 0.94 : 1.49;
  camera.position.y += pivot.y - p.y;
  camera.position.y = Math.max(0.22, camera.position.y);
  const clipped = world.clip(pivot, camera.position);
  const tooClose = clipped && camera.position.distanceToSquared(pivot) < 0.85 ** 2;
  player.visible = !tooClose && (orbit || focus < 0.55);
  trackSun(p);
  camera.updateMatrixWorld();
}
function shoot() {
  world.crowd.alarm(p);
  cool = weapon === "pistol" ? 0.32 : weapon === "smg" ? 0.078 : 0.112;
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
  applyHit(target,result.point,weapon==="pistol"?2:1);
}
function applyHit(target,point,power) {
  if(!enemies.includes(target))return;
  hit=0.12;
  target.stun=0.32;
  const lethal = damageEnemy(target, power);
  audio.enemy(lethal ? "death" : "hit", target, p, yaw);
  fx.impact(point, ["construct", "drone"].includes(target.type));
  if (lethal) {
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
  if (options.open || (state !== "playing" && button(2) && !buttons[2])) {
    if (!options.open) openOptions();
    else if ((a && !previous) || (button(1) && !buttons[1])) options.close();
    else if (button(3) && !buttons[3]) vsync.click();
    else if (button(14) && !buttons[14]) adjustMouse(-1);
    else if (button(15) && !buttons[15]) adjustMouse(1);
    previous = a;
    for (const i of [1,2,3,14,15]) buttons[i] = button(i);
    return;
  }
  buttons[2] = button(2);
  const switchClass = button(11) && !buttons[11];
  buttons[11] = button(11);
  if(state==="playing" && switchClass) {
    previous=a;
    return pickClass();
  }
  if(state==="select"){
    buttons[3]=button(3);
    if(button(12)&&!buttons[12]) cycleClass(-1);
    if(button(13)&&!buttons[13]) cycleClass(1);
    buttons[12]=button(12); buttons[13]=button(13);
    if(a&&!previous) selectClass(preview);
    previous=a;
    if(state==="select")player.animate(preview===3?"idle.001":primary(preview)+"_idle",dt);
    return;
  }
  if(state!=="playing"){
    const select=button(3) && !buttons[3];
    buttons[3]=button(3);
    if(select){pickClass();return}
  }
  if (panel.open) {
    const confirm = (a&&!previous) || (button(5)&&!buttons[5]);
    const cancel = button(1)&&!buttons[1];
    if (button(12)&&!buttons[12]) cycleFloor(-1);
    if (button(13)&&!buttons[13]) cycleFloor(1);
    previous = a;
    for (const i of [1,5,12,13]) buttons[i]=button(i);
    if (cancel) closePanel();
    else if (confirm) document.activeElement.click();
    return;
  }
  if (button(8) && !buttons[8]) {
    if (state==="playing") toggleMap();
    else toggleExplore(false);
  }
  buttons[8] = button(8);
  if(cityMap.open) {
    cityMap.draw(dt,keys,button,axis,yaw);
    previous=a;
    buttons[12]=button(12);
    return;
  }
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
    [12, "KeyQ"],
    [14,"KeyZ"],[15,"KeyX"],[13,"KeyG"],
  ]) {
    if (button(index) && !buttons[index]) command(code);
    buttons[index] = button(index);
    if (panel.open) return;
  }
  skills.update(dt);
  if(clearedIn>0)return;
  world.vehicles.update(dt, time, p, enemies);
  const wasRiding = world.sites.riding;
  world.sites.update(p, dt, action);
  world.crowd.update(p,dt);
  action = false;
  orbit = keys.has("KeyC") || !!button(4);
  aiming = !!weapon && !skills.active && !orbit && reload <= 0 && (rightHeld || !!button(6));
  if(classId) player.showSidearm(weapon==="pistol" && !skills.active);
  aimProgress = orbit ? 0 : T.MathUtils.clamp(
    aimProgress + (aiming ? dt : -dt) / 0.26, 0, 1,
  );
  focus = T.MathUtils.smoothstep(aimProgress, 0, 1);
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
    const ground = world.sites.floor(p, grounded ? before.y : supportHeight);
    supportHeight = ground;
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
  if (!exploring) stamina.update(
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
    skills.clip ?? animation,
    dt * (reload > 0 ? 1.7 : animation === "pistol_fire" ? 2.8 : 1),
  );
  view();
  damage -= dt;
  hit -= dt;
  cool -= dt;
  const firing = !skills.active && (down || pressed || button(7));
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
      const other = weapon === "pistol" ? primary(classId) : "pistol";
      if (primary(classId)==="pistol") equip(null);
      else if (inventory[other].ammo + inventory[other].reserve) equip(other);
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
      (weapon !== "pistol" || !trigger || pressed) &&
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
    battle.update(e, dt*skills.speed(e), range, d, move, yaw);
    if (state !== "playing") return;
  }
}
const ctx = $("radar").getContext("2d");
function hud() {
  battle.hud(enemies, state === "playing");
  $("stamina").value = stamina.value;
  $("stamina").classList.toggle("tired", stamina.exhausted);
  $("energy").textContent = exploring ? "STAMINA  ∞" :
    (stamina.exhausted ? "RECOVERING" : "STAMINA") +
    "  " +
    Math.ceil(stamina.value) +
    "%";
  $("sound").textContent = audio.label();
  document.getElementById("reserve").textContent = reserve;
  $("hp").textContent = $("life").value = Math.ceil(hp);
  $("ammo").textContent = reload > 0 ? "↻" : ammo;
  $("objective").textContent = exploring
    ? "Mint markers · E / RB for entry"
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
        ? (weapon==="smg" ? "SMG  /  AUTO" : "RAVEN-9  /  AUTO")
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
let last = performance.now(), fpsSince=last, frames=0;
function renderFrame(now) {
  const dt = T.MathUtils.clamp((now - last) / 1000, 0, 0.05);
  frames++;
  if(now-fpsSince>=500){
    $("fps").textContent=Math.round(frames*1000/(now-fpsSince))+" FPS";
    fpsSince=now; frames=0;
  }
  fx.update(dt);
  moveClouds(dt);
  tick(dt);
  last = now;
  if(cityMap.open) return;
  view();
  if(state!=="select") hud();
  world.update(p);
  const sightAlpha = T.MathUtils.smoothstep(focus, 0.55, 0.95);
  const sightWeapon=state!=="select" && sightAlpha ? weapon : null;
  renderCity(dt,!!sightWeapon,()=>sights.render(renderer,camera,sightWeapon,dt,walking,sightAlpha));
  recordFrame(now);
}

// Keep one frame in flight across mode changes. A posted task yields to
// input without waiting for a repaint or incurring nested timer clamping.
const frameTasks = new MessageChannel();
function nextFrame() {
  if (!document.hidden) renderFrame(performance.now());
  if (vsync.checked || document.hidden || cityMap.open) requestAnimationFrame(nextFrame);
  else frameTasks.port2.postMessage(null);
}
frameTasks.port1.onmessage = nextFrame;
requestAnimationFrame(nextFrame);
