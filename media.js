// Only expose media installed on this machine. Fresh checkouts use the bundled defaults.
const files = new Set(__LOCAL_MEDIA__);
export function localMedia(file) {
  return files.has(file) ? "/local/" + file : null;
}
