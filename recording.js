import { recordingTrack } from "./audio.js";

export function setupRecording(game) {
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
  const webm = "video/webm;codecs=vp8,opus";
  const supported = (type) => window.MediaRecorder?.isTypeSupported(type);
  const mimeType = (local ? [webm] : [])
    .concat(["video/mp4;codecs=avc1.420028,mp4a.40.2", "video/mp4", webm])
    .find(supported);
  const upload = local && mimeType === webm;
  const format = upload || mimeType?.startsWith("video/mp4") ? "MP4" : "WebM";
  const button = document.querySelector("#record"),
    message = document.querySelector("#recordStatus");
  const canvas = document.createElement("canvas"),
    ctx = canvas.getContext("2d", { alpha: false });
  let recorder,
    started,
    timer,
    last = 0;
  function notify(text) {
    clearTimeout(timer);
    message.textContent = text;
    timer = setTimeout(() => (message.textContent = ""), 9000);
  }
  function frame(now) {
    if (recorder?.state !== "recording" || now - last < 1000 / 32) return;
    last = now;
    const w = canvas.width,
      h = canvas.height;
    ctx.drawImage(game, 0, 0, w, h);
    ctx.save();
    ctx.scale(w / innerWidth, h / innerHeight);
    const radar = document.querySelector("#radar"),
      rect = radar.getBoundingClientRect();
    ctx.drawImage(radar, rect.x, rect.y, rect.width, rect.height);
    if (!document.querySelector("#aim").hidden) {
      ctx.strokeStyle = "#ff827d";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(
        innerWidth / 2,
        innerHeight / 2,
        document.querySelector("#aim").classList.contains("ads") ? 3 : 19,
        0,
        Math.PI * 2,
      );
      ctx.stroke();
      ctx.fillStyle = "white";
      ctx.fillRect(innerWidth / 2 - 2, innerHeight / 2 - 2, 4, 4);
    }
    for (const selector of ["header", "aside", "footer", "#brief"]) {
      const panel = document.querySelector(selector);
      if (panel.hidden) continue;
      const r = panel.getBoundingClientRect();
      ctx.fillStyle = "#09111edb";
      ctx.fillRect(r.x, r.y, r.width, r.height);
      ctx.fillStyle = "#8bdaff";
      ctx.fillRect(r.x, r.y, 3, r.height);
      ctx.font = "bold 14px Arial";
      const lines = panel.innerText.trim().split(/\n+/).filter(Boolean);
      lines.forEach((line, i) => {
        ctx.fillStyle = i ? "white" : "#8bdaff";
        ctx.fillText(
          line,
          r.x + 14,
          r.y + (r.height * (i + 0.5)) / lines.length + 5,
          r.width - 28,
        );
      });
    }
    ctx.restore();
    button.textContent =
      "■ Stop · " + Math.floor((now - started) / 1000) + "s · F8";
  }
  function finish() {
    button.disabled = true;
    button.textContent = "Saving " + format + "…";
    recorder.stop();
  }
  function reset() {
    recorder?.stream.getTracks().forEach((track) => track.stop());
    recorder = null;
    button.disabled = false;
    button.textContent = "● Record " + format + " · F8";
    button.setAttribute("aria-pressed", "false");
  }
  function download(blob) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    const stamp = new Date().toISOString().replaceAll(":", "-");
    link.download =
      "gameplay-" +
      stamp +
      (blob.type.startsWith("video/mp4") ? ".mp4" : ".webm");
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    notify("Downloading " + link.download);
  }
  function toggle() {
    if (button.disabled) return;
    if (recorder) {
      finish();
      return;
    }
    let stream;
    try {
      if (!mimeType || !canvas.captureStream)
        throw Error("This browser does not support game recording.");
      const scale = Math.min(1, 1920 / game.width, 1080 / game.height);
      canvas.width = 2 * Math.round((game.width * scale) / 2);
      canvas.height = 2 * Math.round((game.height * scale) / 2);
      stream = canvas.captureStream(30);
      stream.addTrack(recordingTrack());
      const chunks = [];
      let bytes = 0,
        failed = false;
      recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 6000000,
      });
      recorder.ondataavailable = ({ data }) => {
        chunks.push(data);
        bytes += data.size;
        if (bytes >= 500 * 1024 ** 2 && recorder.state === "recording")
          finish();
      };
      recorder.onerror = () => (failed = true);
      recorder.onstop = async () => {
        const blob = new Blob(chunks, { type: mimeType.split(";")[0] });
        try {
          if (failed || !bytes) throw Error("No recording captured");
          if (!upload) return download(blob);
          const response = await fetch("/api/record", {
            method: "POST",
            body: blob,
          });
          const path = await response.text();
          if (!response.ok || !path.startsWith("examples/"))
            throw Error(
              response.status === 500
                ? path
                : "Save failed. Use the local Vite server.",
            );
          notify("Saved " + path);
        } catch (e) {
          if (upload && !failed && bytes) download(blob);
          else notify(e.message);
        } finally {
          reset();
        }
      };
      recorder.start(1000);
      started = performance.now();
      last = 0;
      button.setAttribute("aria-pressed", "true");
      button.textContent = "■ Stop · F8";
      message.textContent = "";
    } catch (e) {
      stream?.getTracks().forEach((track) => track.stop());
      reset();
      notify(e.message);
    }
  }
  reset();
  button.onmousedown = (e) => e.stopPropagation();
  button.onclick = () => {
    button.blur();
    toggle();
  };
  window.addEventListener("keydown", (e) => {
    if (e.code === "F8") {
      e.preventDefault();
      if (!e.repeat) toggle();
    }
  });
  return frame;
}
