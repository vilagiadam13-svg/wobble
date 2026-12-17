import type {Quaternion,QuaternionLike} from 'three';

// Rapier returns float32 quaternions whose length may be a few ulps from
// one. Slerping identical non-unit snapshots can introduce tiny alpha-
// dependent rotation changes, even for sleeping bodies. Preserve the
// exact constant pose; retain the existing interpolation for real motion.
export function interpolateRotation(out:Quaternion,a:QuaternionLike,b:QuaternionLike,alpha:number,scratch:Quaternion){
 if(a.x===b.x&&a.y===b.y&&a.z===b.z&&a.w===b.w)return out.copy(b);
 return out.copy(a).slerp(scratch.copy(b),alpha);
}
