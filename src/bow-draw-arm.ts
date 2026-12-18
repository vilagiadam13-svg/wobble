import * as THREE from 'three';

export const BOW_ARM_NAMES=['right upper arm','right forearm','right hand','left upper arm','left forearm','left hand'] as const;
const down=new THREE.Vector3(0,-1,0);
const hints=[new THREE.Vector3(.47,.37,1),new THREE.Vector3(.22,.85,1),new THREE.Vector3(.2,.05,1),new THREE.Vector3(.32,-.50,1),new THREE.Vector3(.34,1,.65)];
const lowerAxis=new THREE.Vector3(),upperAxis=new THREE.Vector3(),grip=new THREE.Vector3(),shoulder=new THREE.Vector3();
const target=new THREE.Vector3(),d=new THREE.Vector3(),hint=new THREE.Vector3(),elbow=new THREE.Vector3(),sample=new THREE.Vector3();
const x=new THREE.Vector3(),y=new THREE.Vector3(),z=new THREE.Vector3(),basis=new THREE.Matrix4(),inv=new THREE.Quaternion();
const unit=new THREE.Vector3();
const aimDepths=[0,-.045,.045,-.09,.09,-.135,.135,-.18,.18,-.225,.225,-.27,.27];
const clamp=THREE.MathUtils.clamp;
const gap=(p:THREE.Vector3)=>Math.max(Math.abs(p.x)-.30,Math.abs(p.y+.025)-.265,Math.abs(p.z)-.23);

export type BowDrawPose={depth:number;hand:THREE.Vector3;forearm:THREE.Vector3;upper:THREE.Vector3;qHand:THREE.Quaternion;qFore:THREE.Quaternion;qUpper:THREE.Quaternion};
export function createBowDrawPose():BowDrawPose{return {depth:.19,hand:new THREE.Vector3(),forearm:new THREE.Vector3(),upper:new THREE.Vector3(),qHand:new THREE.Quaternion(),qFore:new THREE.Quaternion(),qUpper:new THREE.Quaternion()};}
export function fitBowDrawArm(out:BowDrawPose,torso:THREE.Object3D,origin:THREE.Vector3,axis:THREE.Vector3,shoulderX:number,preferredDepth:number,foreLength:number,upperLength:number){
 // Solve in the torso's frame. The line and joint origins move with the
 // simulated left hand and body. Compare clips before applying the pose.
 inv.copy(torso.quaternion).invert();
 target.copy(origin).sub(torso.position).applyQuaternion(inv);
 unit.copy(axis).applyQuaternion(inv);
 shoulder.set(shoulderX,.16,0);
 for(const offset of aimDepths){
  const depth=clamp(preferredDepth+offset,.155,.62);
  grip.copy(target).addScaledVector(unit,-depth);
  // Fingers pinch at the nock, with the palm bulb just behind the cord.
  grip.addScaledVector(unit,-.034);
  if(gap(grip)<.091)continue;
  d.subVectors(grip,shoulder);const dist=d.length();
  if(dist>=upperLength+foreLength-.004||dist<.17)continue;
  d.multiplyScalar(1/dist);
  for(const outside of hints){
  hint.copy(outside).addScaledVector(d,-outside.dot(d));
  if(hint.lengthSq()<.001)continue;
  hint.normalize();
  const along=(upperLength*upperLength-foreLength*foreLength+dist*dist)/(2*dist);
  const height=Math.sqrt(Math.max(0,upperLength*upperLength-along*along));
  elbow.copy(shoulder).addScaledVector(d,along).addScaledVector(hint,height);
  if(gap(elbow)<.07||gap(sample.lerpVectors(elbow,grip,.58))<.091||gap(sample.lerpVectors(shoulder,elbow,.73))<.01)continue;
  upperAxis.subVectors(elbow,shoulder).normalize();lowerAxis.subVectors(grip,elbow).normalize();
  // Same hinge plane for the two bones. Keep the wrist longitudinally
  // aligned with the forearm; choose roll around it, not an unattached twist.
  x.crossVectors(upperAxis,lowerAxis).normalize().negate();
  if(x.lengthSq()<.001)continue;
  const bone=(out:THREE.Quaternion,dir:THREE.Vector3)=>{
   y.copy(dir).negate();z.crossVectors(x,y).normalize();out.setFromRotationMatrix(basis.makeBasis(x,y,z)).premultiply(torso.quaternion);
  };
  bone(out.qUpper,upperAxis);bone(out.qFore,lowerAxis);
  y.copy(lowerAxis).negate();z.copy(down).addScaledVector(y,-down.dot(y));
  if(z.lengthSq()<.001)z.copy(x).cross(y);
  z.normalize();x.crossVectors(y,z).normalize();
  out.qHand.setFromRotationMatrix(basis.makeBasis(x,y,z)).premultiply(torso.quaternion);
  out.upper.copy(shoulder).lerp(elbow,.5).applyQuaternion(torso.quaternion).add(torso.position);
  out.forearm.copy(elbow).addScaledVector(lowerAxis,(foreLength-.092)*.5).applyQuaternion(torso.quaternion).add(torso.position);
  out.hand.copy(grip).applyQuaternion(torso.quaternion).add(torso.position);
  out.depth=depth;
  return true;
  }
 }
 return false;
}

// If a forward, extended stance misses the ordinary shoulder pivot,
// let the draw-side shoulder roll up to six centimetres inward. The
// usual pose wins first, and all new solutions use the same clearance
// checks. The bow, nock axis and Rapier parts don't move.
export function fitBowPresentedDrawArm(out:BowDrawPose,torso:THREE.Object3D,origin:THREE.Vector3,axis:THREE.Vector3,preferredDepth:number,foreLength:number,upperLength:number){
 if(fitBowDrawArm(out,torso,origin,axis,.39,preferredDepth,foreLength,upperLength))return true;
 if(target.z<.70||target.x>-.15||target.y<-.31||target.y>.22)return false;
 return fitBowDrawArm(out,torso,origin,axis,.36,preferredDepth,foreLength,upperLength)||
  fitBowDrawArm(out,torso,origin,axis,.33,preferredDepth,foreLength,upperLength);
}

// The guided anchor is only used for a tangled bow hand. Match its visual
// arm to the emitted arrow rather than leaving the bow floating off-palm.
export function fitBowSupportArm(out:BowDrawPose,torso:THREE.Object3D,hand:THREE.Vector3,upperLength:number,foreLength:number){
 inv.copy(torso.quaternion).invert();
 shoulder.set(-.39,.16,0);
 grip.copy(hand).sub(torso.position).applyQuaternion(inv);
 d.subVectors(grip,shoulder);const dist=d.length();
 if(dist>=upperLength+foreLength-.004||dist<.17)return false;
 d.multiplyScalar(1/dist);
 const along=(upperLength*upperLength-foreLength*foreLength+dist*dist)/(2*dist);
 hint.set(-.8,-1,.3);hint.addScaledVector(d,-hint.dot(d)).normalize();
 elbow.copy(shoulder).addScaledVector(d,along).addScaledVector(hint,Math.sqrt(Math.max(0,upperLength*upperLength-along*along)));
 if(gap(elbow)<.05)return false;
 upperAxis.subVectors(elbow,shoulder).normalize();lowerAxis.subVectors(grip,elbow).normalize();
 x.crossVectors(upperAxis,lowerAxis).normalize().negate();
 if(x.lengthSq()<.001)return false;
 y.copy(upperAxis).negate();z.crossVectors(x,y).normalize();out.qUpper.setFromRotationMatrix(basis.makeBasis(x,y,z)).premultiply(torso.quaternion);
 y.copy(lowerAxis).negate();z.crossVectors(x,y).normalize();out.qFore.setFromRotationMatrix(basis.makeBasis(x,y,z)).premultiply(torso.quaternion);
 out.qHand.copy(out.qFore);
 out.upper.copy(shoulder).lerp(elbow,.5).applyQuaternion(torso.quaternion).add(torso.position);
 out.forearm.copy(elbow).addScaledVector(lowerAxis,(foreLength-.092)*.5).applyQuaternion(torso.quaternion).add(torso.position);
 out.hand.copy(hand);
 return true;
}
