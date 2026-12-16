import * as T from "three";
import { localMedia } from "./media.js";

const loader = new T.TextureLoader();
async function texture(key, kind) {
  const url = localMedia(key + "-" + kind + ".jpg");
  if (!url) return null;
  const map = await loader.loadAsync(url);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 8;
  if (kind === "basecolor") map.colorSpace = T.SRGBColorSpace;
  return map;
}
async function finish(key, meters, color, strength, roughness) {
  const [map, normalMap, roughnessMap] = await Promise.all(
    ["basecolor", "normal", "roughness"].map((k) => texture(key, k)),
  );
  const mat = new T.MeshStandardMaterial({
    map,
    normalMap,
    roughnessMap,
    color,
    vertexColors: true,
    normalScale: new T.Vector2(strength, -strength),
    roughness,
  });
  mat.userData.meters = meters;
  return mat;
}
export const [tile, paint, ceiling, brick, wood] = await Promise.all([
  finish("granite", 2.2, 0xe5e2dc, 1.12, 0.52),
  finish("plaster", 1.45, 0xfff5e6, 1.25, 0.91),
  finish("ceiling", 2.4, 0xf2f1ee, 0.65, 0.96),
  finish("brick", 1.55, 0xe2c9b9, 0.85, 0.88),
  finish(
    localMedia("wood-basecolor.jpg") ? "wood" : "oak",
    2.1,
    0xe7c69d,
    0.98,
    0.59,
  ),
]);

// Cut fine joints into the granite in world-aligned UVs. Filter the lines at
// distance so they don't shimmer as the camera moves along the corridor.
tile.onBeforeCompile = shader => {
  shader.vertexShader = "varying vec2 vStone;\n"+shader.vertexShader.replace(
    "#include <uv_vertex>", "#include <uv_vertex>\nvStone=uv*2.0;");
  shader.fragmentShader = "varying vec2 vStone;\n"+shader.fragmentShader.replace(
    "#include <map_fragment>", `#include <map_fragment>
    vec2 distToEdge = abs(fract(vStone + 0.5)-0.5);
    vec2 pixel = max(fwidth(vStone),vec2(0.0001));
    vec2 edge = 1.0-smoothstep(vec2(0.001),vec2(0.003)+pixel,distToEdge);
    edge *= min(vec2(1.),0.006/pixel);
    diffuseColor.rgb *= 1.0-0.55*max(edge.x,edge.y);`);
};

// Align UVs in building metres so adjacent floor plates share the same grout lines.
export function surface(mesh, material) {
  const geo = (mesh.geometry = mesh.geometry.clone());
  // BufferGeometry.clone shares userData. Only this private copy may be
  // transformed by wall batching or disposed when an interior unloads.
  geo.userData = {...geo.userData,roomSurface:true};
  const { position, normal, uv } = geo.attributes;
  const colors = new T.BufferAttribute(new Float32Array(position.count * 3), 3);
  const point = new T.Vector3();
  for (let i = 0; i < position.count; i++) {
    point
      .fromBufferAttribute(position, i)
      .multiply(mesh.scale)
      .add(mesh.position);
    const nx = normal.getX(i),
      ny = normal.getY(i),
      nz = normal.getZ(i);
    const face = ny < 0 && material === tile ? ceiling : material;
    const m = face.userData.meters;
    const u = nx ? -nx * point.z : nz ? nz * point.x : point.x;
    const v = ny ? -ny * point.z : point.y;
    uv.setXY(i, u / m, v / m);
    const brightness = ny ? 1 : position.getY(i) < 0 ? 0.62 : 1;
    colors.setXYZ(i, brightness, brightness, brightness);
  }
  geo.setAttribute("color", colors);
  if (material === tile)
    mesh.material = [tile, tile, tile, ceiling, tile, tile];
  return mesh;
}
