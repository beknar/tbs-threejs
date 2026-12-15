import { localMedia } from "./media.js";
// One audio graph for the mission, with separate music and effects levels.
const samples = {
  cast: "Player_Cast_Fire_01",
  walk0: "Player_Step_01",
  walk1: "Player_Step_02",
  run0: "Player_Run_01",
  run1: "Player_Run_02",
  hurt: "Player_Hurt_01",
  death: "Player_Death_05",
  jump: "Player_Whoosh_01",
  attack: "Monster_Horned_Attack_01",
  growl: "Monster_Horned_Hurt_02",
  roar: "Monster_Horned_Roar_02",
  fall: "Monster_Horned_Death_01",
  impact: "Blood_Splat_04",
  body: "Env_BodyFall_01",
};
let capture,
  ctx,
  master,
  music,
  active = false,
  foot = 0,
  distance = 0;
const buffers = new Map();
const voices = ["soldier", "mage", "martial", "medic"];
const lastTake = new Map();
let reaction;
let muted = localStorage.getItem("muted") === "true";

export function unlock() {
  if (!window.AudioContext) return;
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.74;
    const output = master.connect(ctx.createDynamicsCompressor());
    output.connect(ctx.destination);
    capture = ctx.createMediaStreamDestination();
    output.connect(capture);
    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    buffers.set("noise", noise);
    function load(name, url) {
      if (!url) return;
      fetch(url)
        .then((r) => r.arrayBuffer())
        .then((b) => ctx.decodeAudioData(b))
        .then((b) => buffers.set(name, b))
        .catch(console.warn);
    }
    for (const [name, file] of Object.entries(samples)) {
      load(name, name==="cast" ? localMedia(file+".wav") : "/audio/" + file + ".wav");
    }
    for (const voice of voices) {
      for (const event of ["hurt0", "hurt1", "hurt2", "death"]) {
        const key = voice + "-" + event;
        load(key, localMedia(key + ".wav"));
      }
    }
    const track = new Audio();
    track.loop = true;
    track.volume = 0.21;
    music = track;
    ctx.createMediaElementSource(track).connect(master);
  }
  if (ctx.state === "suspended") ctx.resume().catch(console.warn);
  if (active && music.paused) music.play().catch(() => {});
}
export function recordingTrack() {
  unlock();
  return capture.stream.getAudioTracks()[0].clone();
}
export function toggle() {
  muted = !muted;
  localStorage.setItem("muted", muted);
  if (master)
    master.gain.setTargetAtTime(muted ? 0 : 0.74, ctx.currentTime, 0.012);
}
export function label() {
  return muted
    ? "M · MUTED"
    : active && ctx?.state !== "running"
      ? "CLICK FOR AUDIO"
      : "M · SOUND ON";
}

function output(source, volume, pan = 0) {
  const gain = ctx.createGain(),
    stereo = ctx.createStereoPanner();
  gain.gain.value = volume;
  stereo.pan.value = pan;
  source.connect(gain).connect(stereo).connect(master);
  return gain.gain;
}
export function abilitySound(mage) {
  sample(mage && buffers.has("cast") ? "cast" : "jump",0.52,0,mage?1:0.84);
}
function sample(name, volume = 1, pan = 0, rate = 1) {
  if (!buffers.has(name)) return;
  const s = ctx.createBufferSource();
  s.buffer = buffers.get(name);
  s.playbackRate.value = rate;
  output(s, volume, pan);
  s.start();
  return s;
}
// Short pitch sweeps and filtered noise provide transient effects.
function pulse(type, hz, end, length, volume, delay = 0, pan = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  let source, node, freq;
  if (type === "noise") {
    source = ctx.createBufferSource();
    source.buffer = buffers.get("noise");
    node = ctx.createBiquadFilter();
    source.connect(node);
    freq = node.frequency;
  } else {
    node = source = ctx.createOscillator();
    source.type = type;
    freq = source.frequency;
  }
  freq.setValueAtTime(hz, t);
  freq.exponentialRampToValueAtTime(end, t + length);
  const gain = output(node, volume, pan);
  gain.setValueAtTime(volume, t);
  gain.exponentialRampToValueAtTime(0.0001, t + length);
  source.start(t);
  source.stop(t + length);
}
export function mission(status, track) {
  active = status === "playing";
  if (!ctx) return;
  if (active) {
    const path = localMedia(track) ?? "/audio/combat.mp3";
    if (music.getAttribute("src") !== path) music.src = path;
    music.play().catch(() => {});
  } else music.pause();
  if (status === "ready" || status === "next") reaction?.stop();
  if (["playing", "next", "won", "empty"].includes(status)) {
    const notes =
      status === "empty"
        ? [220, 155]
        : status === "won"
          ? [440, 554, 659, 880]
          : [440, 660];
    notes.forEach((hz, i) => pulse("sine", hz, hz, 0.33, 0.17, i * 0.11));
  }
}
export function shot(weapon) {
  if (weapon === "pistol") {
    pulse("noise", 11000, 750, 0.22, 0.76);
    pulse("sine", 300, 68, 0.2, 0.48);
    return;
  }
  pulse("noise", 9000, 320, 0.34, 0.85);
  pulse("sine", 185 + Math.random() * 25, 40, 0.22, 0.55);
  pulse("noise", 1400, 130, 0.55, 0.33, 0.045);
}
export function reload() {
  for (const delay of [0, 0.12, 0.72, 0.93, 1.02]) {
    pulse("noise", 5200, 700, 0.13, 0.36, delay);
    pulse("triangle", delay < 0.5 ? 720 : 1250, 220, 0.08, 0.17, delay);
  }
}
export function movement(meters, run, jumped, landed) {
  if (jumped) sample("jump", 0.33);
  if (landed) {
    sample("body", 0.5);
    distance = 0;
  }
  distance += meters;
  if (distance > (run ? 1.85 : 1.4)) {
    distance = 0;
    foot = 1 - foot;
    sample((run ? "run" : "walk") + foot, 0.55, 0, 0.95 + Math.random() * 0.1);
  }
}
export function enemy(event, e, player, yaw) {
  const dx = e.position.x - player.x,
    dz = e.position.z - player.z;
  const dist = Math.hypot(dx, dz);
  const pan = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(1, dist);
  const level = Math.min(1, 10 / Math.max(1, dist));
  const machine = ["construct", "drone"].includes(e.type);
  if (machine) {
    const hz = e.type === "drone" ? 1650 : 720;
    pulse(
      "triangle",
      hz,
      event === "death" ? 60 : hz * 0.5,
      event === "death" ? 0.7 : 0.18,
      0.32 * level,
      0,
      pan,
    );
    pulse("noise", 4200, 550, 0.22, 0.46 * level, 0, pan);
  } else {
    if (event !== "attack") sample("impact", level * 0.7, pan);
    if (e.type === "monster" || e.type === "alien")
      sample(
        { attack: "attack", hit: "growl", death: "fall" }[event],
        level * 0.65,
        pan,
        e.type === "alien" ? 1.35 : 1,
      );
    if (event === "death") sample("body", level * 0.7, pan);
  }
}
export function roar() {
  sample("roar", 0.42);
}
export function ranged(kind, source, player, yaw) {
  const dx = source.x - player.x,
    dz = source.z - player.z;
  const distance = Math.max(1, Math.hypot(dx, dz));
  const pan = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / distance;
  const level = Math.min(1, 12 / distance);
  if (kind === "bolt") pulse("sawtooth", 1400, 95, 0.34, 0.13 * level, 0, pan);
  if (kind === "fire") pulse("noise", 550, 120, 0.68, 0.65 * level, 0, pan);
  if (kind === "blade") sample("jump", 0.7 * level, pan, 1.35);
  if (kind === "round") pulse("noise", 6500, 450, 0.24, 0.45 * level, 0, pan);
}
export function injured(classId, lethal) {
  if (!ctx) return;
  // Avoid layering cries from simultaneous hits. Defeat always takes priority.
  if (reaction && !lethal) return;
  reaction?.stop();
  const voice = voices[classId];
  let key = voice + "-death";
  if (!lethal) {
    const takes = [0, 1, 2].map(i => voice + "-hurt" + i).filter(k => buffers.has(k));
    const choices = takes.length > 1 ? takes.filter(k => k !== lastTake.get(voice)) : takes;
    key = choices[Math.floor(Math.random() * choices.length)];
    if (key) lastTake.set(voice, key);
  }
  const volume = lethal ? 0.75 : 0.6;
  // Checkouts without the voice library still have distinct fallback pitches.
  const source = sample(key, volume) ??
    sample(lethal ? "death" : "hurt", volume, 0, [0.91, 1.12, 1, 1.05][classId]);
  reaction = source;
  if (source) source.onended = () => {
    if (reaction === source) reaction = undefined;
  };
}
