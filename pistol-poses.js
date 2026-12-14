import * as T from "three";

const rotation = bone => bone.getWorldQuaternion(new T.Quaternion());
const position = bone => bone.getWorldPosition(new T.Vector3());

// Capture the actual character's two-handed pose in sight-model space.
// The ADS rig then moves this grip as a unit through stride and recoil.
export function bareArms(body, pistol) {
  body.parent.updateMatrixWorld(true);
  const skin = body.getObjectByProperty("isSkinnedMesh", true);
  const { index, attributes: { skinIndex, uv, normal } } = skin.geometry;
  const arm = skin.skeleton.bones.map(b =>
    /^(lowerarm|hand|index|middle|ring|pinky|thumb)_/.test(b.name));
  const transform = pistol.matrixWorld.clone().invert().multiply(skin.matrixWorld);
  const points = [], normals = [], coords = [], faces = [], used = new Map();
  const v = new T.Vector3(), n = new T.Vector4();
  for (let i = 0; i < index.count; i += 3) {
    const tri = [index.getX(i), index.getX(i+1), index.getX(i+2)];
    if (!tri.every(j => arm[skinIndex.getX(j)])) continue;
    for (const j of tri) {
      if (!used.has(j)) {
        used.set(j, points.length / 3);
        skin.getVertexPosition(j, v).applyMatrix4(transform).toArray(points, points.length);
        n.set(normal.getX(j), normal.getY(j), normal.getZ(j), 0);
        skin.applyBoneTransform(j, n).applyMatrix4(transform);
        v.copy(n).normalize().toArray(normals, normals.length);
        coords.push(uv.getX(j), uv.getY(j));
      }
      faces.push(used.get(j));
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  geometry.setAttribute("uv", new T.Float32BufferAttribute(coords, 2));
  geometry.setAttribute("normal", new T.Float32BufferAttribute(normals, 3));
  geometry.setIndex(faces);
  return new T.Mesh(geometry, skin.material.clone());
}

// Match the arm axis and palm roll even when the bind poses are A and T.
function frame(scene, name) {
  const [, part, side] = /^(upperarm|lowerarm|hand)_([lr])$/.exec(name);
  const point = joint => position(scene.getObjectByName(joint + "_" + side));
  const end = { upperarm: "lowerarm", lowerarm: "hand", hand: "middle_01" };
  const axis = point(end[part]).sub(point(part)).normalize();
  const across = point("index_01").sub(point("pinky_01"));
  return new T.Quaternion().setFromRotationMatrix(
    new T.Matrix4().lookAt(axis, new T.Vector3(), across),
  );
}

export function pistolPoses(source, target) {
  return retargetClips(source,target,source.animations.filter(c=>c.name.startsWith("pistol_")));
}

export function retargetClips(source,target,clips){
  const from = source.scene, to = target.scene;
  const corrections = new Map();
  from.traverse(bone => {
    const other = to.getObjectByName(bone.name);
    if (!bone.isBone || !other) return;
    const correction = rotation(bone).invert();
    const arm = /^(upperarm|lowerarm|hand)(?:_twist_01)?_([lr])$/.exec(bone.name);
    if (arm || /^(index|middle|ring|pinky|thumb)_/.test(bone.name)) {
      const joint = arm ? arm[1] + "_" + arm[2] : "hand_" + bone.name.slice(-1);
      correction.multiply(frame(from, joint)).multiply(frame(to, joint).invert());
    }
    corrections.set(bone.name, correction.multiply(rotation(other)));
  });

  // Convert each rotation through its parent's space. Extra spine and
  // metacarpal bones keep their bind transforms on the Martial Artist.
  for (const clip of clips) {
    const tracks = [];
    for (const track of clip.tracks) {
      const [name, property] = track.name.split(".");
      const post = corrections.get(name);
      if (!post) continue;
      const a = from.getObjectByName(name), b = to.getObjectByName(name);
      const pre = rotation(b.parent).invert().multiply(rotation(a.parent));
      const parent = corrections.get(a.parent.name);
      if (parent) {
        const ancestor = to.getObjectByName(a.parent.name);
        pre.copy(rotation(b.parent).invert()).multiply(rotation(ancestor))
          .multiply(parent.clone().invert());
      }
      if (property === "quaternion") {
        const out = track.clone(), q = new T.Quaternion();
        for (let i = 0; i < out.values.length; i += 4) {
          q.fromArray(track.values, i).premultiply(pre).multiply(post).normalize().toArray(out.values, i);
        }
        tracks.push(out);
      } else if (property === "position" && (name === "pelvis" || name === "root")) {
        const out = track.clone(), delta = new T.Vector3();
        for (let i = 0; i < out.values.length; i += 3) {
          delta.fromArray(track.values, i).sub(a.position).applyQuaternion(pre).add(b.position).toArray(out.values, i);
        }
        tracks.push(out);
      }
    }
    // Spread the support shoulder to account for the narrower torso.
    if(clip.name.startsWith("pistol_")){
      const shoulder = to.getObjectByName("clavicle_l");
      const offset = shoulder.parent.name === "spine_05"
        ? new T.Vector3(-.019,-.012,-.030) : new T.Vector3(-.029,.003,-.024);
      tracks.push(new T.VectorKeyframeTrack("clavicle_l.position", [0],
        shoulder.position.clone().add(offset).toArray()));
    }
    target.animations.push(new T.AnimationClip(clip.name, clip.duration, tracks));
  }
  const palm = scene => position(scene.getObjectByName("middle_01_r"))
    .distanceTo(position(scene.getObjectByName("hand_r")));
  return { rotation: corrections.get("hand_r").clone().invert(), size: palm(to) / palm(from) };
}
