import { PropertyBinding } from 'three';

const WALK_BONES = [
  'mixamorig:Hips',
  'mixamorig:LeftUpLeg',
  'mixamorig:LeftLeg',
  'mixamorig:LeftFoot',
  'mixamorig:LeftToeBase',
  'mixamorig:RightUpLeg',
  'mixamorig:RightLeg',
  'mixamorig:RightFoot',
  'mixamorig:RightToeBase'
];

export function findCourierBone(model, sourceName) {
  const sanitizedName = PropertyBinding.sanitizeNodeName(sourceName);
  const directMatch = model.getObjectByName(sourceName) ?? model.getObjectByName(sanitizedName);
  if (directMatch) return directMatch;

  let duplicateMatch;
  model.traverse((object) => {
    if (!duplicateMatch && object.name.startsWith(`${sanitizedName}_`)) duplicateMatch = object;
  });
  return duplicateMatch;
}

export function measureCourierRootTravel(clip, hips) {
  const track = findBoneTrack(clip, hips, 'position');
  if (!track || track.getValueSize() !== 3 || track.values.length !== track.times.length * 3 || track.times.length < 2) {
    return { distance: 0, duration: 0 };
  }
  const values = track.values;
  const first = values.length - 3;
  const x = values[first] - values[0];
  const z = values[first + 2] - values[2];
  return { distance: Math.hypot(x, z), duration: track.times.at(-1) - track.times[0] };
}

export function normalizeCourierAnimationRootMotion(clip, hips, preserveVerticalMotion = true) {
  const track = findBoneTrack(clip, hips, 'position');
  if (!track || track.getValueSize() !== 3 || track.values.length !== track.times.length * 3) return false;

  const values = track.values;
  const firstY = values[1] ?? hips.position.y;
  for (let index = 0; index < values.length; index += 3) {
    values[index] = hips.position.x;
    values[index + 1] = preserveVerticalMotion
      ? hips.position.y + (values[index + 1] - firstY)
      : hips.position.y;
    values[index + 2] = hips.position.z;
  }
  return true;
}

export function createCourierWalkClip(runClip, model, legSwingWeight = 0.82) {
  const walkClip = runClip.clone();
  walkClip.name = 'walk';
  const weight = clamp(legSwingWeight, 0, 1);

  for (const track of walkClip.tracks) {
    if (!track.name.endsWith('.quaternion') || track.getValueSize() !== 4) continue;
    const trackBoneName = track.name.slice(0, -'.quaternion'.length);
    const sourceName = WALK_BONES.find((name) => {
      return trackBoneName === name || trackBoneName === PropertyBinding.sanitizeNodeName(name);
    });
    if (!sourceName) continue;
    const bone = findCourierBone(model, sourceName);
    if (!bone) continue;
    const rest = bone.quaternion;
    const values = track.values;
    for (let index = 0; index < values.length; index += 4) {
      const blended = slerpQuaternion(rest.x, rest.y, rest.z, rest.w,
        values[index], values[index + 1], values[index + 2], values[index + 3], weight);
      values[index] = blended[0];
      values[index + 1] = blended[1];
      values[index + 2] = blended[2];
      values[index + 3] = blended[3];
    }
  }

  return walkClip;
}

function findBoneTrack(clip, bone, property) {
  const possibleNames = new Set([bone.name, PropertyBinding.sanitizeNodeName(bone.name)]);
  const suffix = `.${property}`;
  return clip.tracks?.find((candidate) => {
    return candidate.name.endsWith(suffix) && possibleNames.has(candidate.name.slice(0, -suffix.length));
  });
}

function slerpQuaternion(ax, ay, az, aw, bx, by, bz, bw, amount) {
  let dot = ax * bx + ay * by + az * bz + aw * bw;
  if (dot < 0) {
    bx = -bx;
    by = -by;
    bz = -bz;
    bw = -bw;
    dot = -dot;
  }

  if (dot > 0.9995) {
    const x = ax + (bx - ax) * amount;
    const y = ay + (by - ay) * amount;
    const z = az + (bz - az) * amount;
    const w = aw + (bw - aw) * amount;
    const inverseLength = 1 / Math.hypot(x, y, z, w);
    return [x * inverseLength, y * inverseLength, z * inverseLength, w * inverseLength];
  }

  const angle = Math.acos(clamp(dot, -1, 1));
  const inverseSine = 1 / Math.sin(angle);
  const leftWeight = Math.sin((1 - amount) * angle) * inverseSine;
  const rightWeight = Math.sin(amount * angle) * inverseSine;
  return [
    ax * leftWeight + bx * rightWeight,
    ay * leftWeight + by * rightWeight,
    az * leftWeight + bz * rightWeight,
    aw * leftWeight + bw * rightWeight
  ];
}

function clamp(value, minimum, maximum) {
  return Math.max(minimum, Math.min(maximum, value));
}
