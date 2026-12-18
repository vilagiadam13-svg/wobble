import type {Quaternion,QuaternionLike} from 'three';
import type {Pose} from './ragdoll.ts';

// Rapier returns float32 quaternions whose length may be a few ulps from
// one. Slerping identical non-unit snapshots can introduce tiny alpha-
// dependent rotation changes, even for sleeping bodies. Preserve the
// exact constant pose; retain the existing interpolation for real motion.
export function interpolateRotation(out:Quaternion,a:QuaternionLike,b:QuaternionLike,alpha:number,scratch:Quaternion){
 if(a.x===b.x&&a.y===b.y&&a.z===b.z&&a.w===b.w)return out.copy(b);
 return out.copy(a).slerp(scratch.copy(b),alpha);
}

export type InterpolationFrame={a:Pose;b:Pose;alpha:number};
function samePose(a:Pose,b:Pose){
 return a===b||a.p.x===b.p.x&&a.p.y===b.p.y&&a.p.z===b.p.z&&a.q.x===b.q.x&&a.q.y===b.q.y&&a.q.z===b.q.z&&a.q.w===b.q.w;
}
// Rapier's sleeping snapshots may use new wrappers around identical
// coordinates each step. An arbitrarily small genuine change still syncs.
export function sameInterpolationFrame(previous:InterpolationFrame,a:Pose,b:Pose,alpha:number){
 return samePose(a,previous.a)&&samePose(b,previous.b)&&(alpha===previous.alpha||samePose(a,b));
}
