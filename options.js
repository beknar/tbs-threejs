const slider = document.getElementById("mouseSpeed");
const value = document.getElementById("mouseValue");
const storageKey = "mouseSensitivityPercent";
export const options = document.getElementById("options");
export const optionsButton = document.getElementById("openOptions");
export let mouseScale = 1;
export const vsync = document.getElementById("vsync");
const syncValue = document.getElementById("syncValue");
try { vsync.checked = localStorage.getItem("vsync") !== "off"; }
catch { /* Use the checked default. */ }
function showSync() {
  syncValue.textContent = vsync.checked ? "On" : "Off";
}
showSync();
vsync.onchange = () => {
  showSync();
  try { localStorage.setItem("vsync", vsync.checked ? "on" : "off"); }
  catch { /* Keep the choice for this session. */ }
};

function update(save) {
  mouseScale = slider.valueAsNumber / 100;
  value.textContent = slider.value + "%";
  slider.setAttribute("aria-valuetext", value.textContent);
  if (save) {
    try { localStorage.setItem(storageKey, slider.value); }
    catch { /* Keep the current setting when storage is unavailable. */ }
  }
}
try {
  const saved = Number(localStorage.getItem(storageKey));
  if (saved >= +slider.min && saved <= +slider.max) slider.value = saved;
} catch { /* Use the default in restricted browsers. */ }
update(false);
slider.oninput = () => update(true);
document.getElementById("resetMouse").onclick = () => {
  slider.value = slider.defaultValue;
  update(true);
  slider.focus();
};
export function adjustMouse(direction) {
  slider.stepUp(direction);
  update(true);
}

// Sample only the game origin. HTTP round trips include server processing
// and browser scheduling, so the value is distinct from an ICMP ping.
const status = document.getElementById("network");
const text = document.getElementById("latency");
function display(ms) {
  const offline = ms === null;
  const [quality, color, width] = offline ? ["Offline", "#ff596b", 100]
    : ms <= 80 ? ["Good", "#71edaa", 100]
    : ms <= 160 ? ["Fair", "#f4d45f", 72]
    : ms <= 300 ? ["Slow", "#ff9d47", 46]
    : ["Poor", "#ff596b", 22];
  status.style.color = color;
  status.style.setProperty("--signal", width + "%");
  text.textContent = offline ? quality : quality + " · " + Math.round(ms) + " ms";
}
let pending, timer;
async function probe() {
  clearTimeout(timer);
  pending?.abort();
  if (document.hidden) return;
  if (!navigator.onLine) display(null);
  const controller = new AbortController();
  pending = controller;
  const timeout = setTimeout(() => controller.abort(), 3000);
  const start = performance.now();
  try {
    const response = await fetch("/index.html", {
      method: "HEAD", cache: "no-store", redirect: "error", signal: controller.signal,
    });
    if (pending === controller) display(response.ok ? performance.now() - start : null);
  } catch {
    if (pending === controller) display(null);
  } finally {
    clearTimeout(timeout);
    if (pending === controller && !document.hidden) {
      pending = null;
      timer = setTimeout(probe, 5000);
    }
  }
}
document.addEventListener("visibilitychange", probe);
window.addEventListener("online", probe);
window.addEventListener("offline", probe);
probe();
