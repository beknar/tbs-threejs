import { defineConfig } from "vite";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir, rename, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { existsSync, readdirSync } from "node:fs";
const local = fileURLToPath(new URL("./public/local/", import.meta.url));

const directory = fileURLToPath(new URL("./examples/", import.meta.url));
function recordings(server) {
  server.middlewares.use("/api/record", async (req, res) => {
    const host = req.headers.host;
    if (
      req.method !== "POST" ||
      !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) ||
      req.headers.origin !== "http://" + host ||
      req.headers["content-type"] !== "video/webm"
    ) {
      res.writeHead(403).end();
      return;
    }
    const size = Number(req.headers["content-length"]);
    if (!size || size > 512 * 1024 ** 2) {
      res.writeHead(413).end("Recording exceeds 512 MB");
      return;
    }
    const name =
      "gameplay-" +
      new Date().toISOString().replaceAll(":", "-") +
      "-" +
      randomUUID().slice(0, 8) +
      ".mp4";
    const temp = join(directory, "." + name + ".part");
    try {
      await mkdir(directory, { recursive: true });
      await new Promise((resolve, reject) => {
        const encoder = spawn(
          "ffmpeg",
          [
            "-v",
            "error",
            "-nostdin",
            "-f",
            "webm",
            "-i",
            "pipe:0",
            "-vf",
            "fps=30,pad=ceil(iw/2)*2:ceil(ih/2)*2",
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-crf",
            "19",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            "-movflags",
            "+faststart",
            "-f",
            "mp4",
            temp,
          ],
          { windowsHide: true, stdio: ["pipe", "ignore", "inherit"] },
        );
        encoder.once("error", reject);
        encoder.once("close", (code) =>
          code === 0 ? resolve() : reject(new Error("Encoding failed")),
        );
        encoder.stdin.on("error", () => req.resume());
        req.once("aborted", () => encoder.kill());
        req.pipe(encoder.stdin);
      });
      await rename(temp, join(directory, name));
      res.end("examples/" + name);
    } catch (error) {
      await rm(temp, { force: true });
      res
        .writeHead(500)
        .end(
          error.code === "ENOENT" ? "FFmpeg unavailable" : "Could not save MP4",
        );
    }
  });
}
export default defineConfig({
  define: {
    __LOCAL_MEDIA__: JSON.stringify(
      existsSync(local) ? readdirSync(local) : [],
    ),
  },
  server: { watch: { ignored: ["**/examples/**"] } },
  plugins: [
    {
      name: "local-recordings",
      configureServer: recordings,
      configurePreviewServer: recordings,
    },
  ],
});
