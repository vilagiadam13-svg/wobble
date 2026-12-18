import * as THREE from 'three';

type BonePose={position:THREE.Vector3;rotation:THREE.Quaternion};
const pose=():BonePose=>({position:new THREE.Vector3(),rotation:new THREE.Quaternion()});
const STEP_TRAVEL=.108,STEP_TURN=.39;

// These helpers only own rendered poses. The torso frame moves with the
// ragdoll, so the cosmetic blend cannot lag behind the real body in world space.
export class BowArmTransition{
 private readonly from=[pose(),pose(),pose()];
 private readonly goal=[pose(),pose(),pose()];
 private readonly inverse=new THREE.Quaternion();
 private tick:number|null=null;
 private transitioning=false;
 clear(){this.tick=null;this.transitioning=false;}
 apply(now:number,torso:THREE.Object3D,nodes:readonly [THREE.Object3D,THREE.Object3D,THREE.Object3D],guided:boolean){
  const elapsed=this.tick===null||now<this.tick?null:Math.min(3,now-this.tick);
  this.tick=now;this.inverse.copy(torso.quaternion).invert();
  for(let i=0;i<3;i++){
   const g=this.goal[i],n=nodes[i];
   g.position.copy(n.position).sub(torso.position).applyQuaternion(this.inverse);
   g.rotation.copy(this.inverse).multiply(n.quaternion);
  }
  if(elapsed===null||!guided&&!this.transitioning){
   for(let i=0;i<3;i++){this.from[i].position.copy(this.goal[i].position);this.from[i].rotation.copy(this.goal[i].rotation);}
   this.transitioning=guided;return guided;
  }
  let fraction=1;
  for(let i=0;i<3;i++){
   const p=this.from[i],g=this.goal[i],distance=p.position.distanceTo(g.position),angle=p.rotation.angleTo(g.rotation);
   if(distance>.00001)fraction=Math.min(fraction,STEP_TRAVEL*elapsed/distance);
   if(angle>.00001)fraction=Math.min(fraction,STEP_TURN*elapsed/angle);
  }
  this.transitioning=guided||fraction<1;
  for(let i=0;i<3;i++){
   const p=this.from[i],g=this.goal[i],n=nodes[i];
   p.position.lerp(g.position,fraction);p.rotation.slerp(g.rotation,fraction);
   n.position.copy(p.position).applyQuaternion(torso.quaternion).add(torso.position);
   n.quaternion.copy(torso.quaternion).multiply(p.rotation);
  }
  return this.transitioning;
 }
}

export class BowTurnTransition{
 private readonly local=new THREE.Quaternion();
 private readonly target=new THREE.Quaternion();
 private tick:number|null=null;
 clear(){this.tick=null;}
 apply(now:number,torso:THREE.Quaternion,world:THREE.Quaternion){
  this.target.copy(torso).invert().multiply(world);
  if(this.tick===null||now<this.tick)this.local.copy(this.target);
  else this.local.rotateTowards(this.target,Math.min(3,now-this.tick)*STEP_TURN);
  this.tick=now;world.copy(torso).multiply(this.local);
 }
}

export const BOW_REST_DEPTH=.19;
const STRING_RETURN_TICKS=3;
// A released or aborted draw relaxes the visible string over a few
// simulation ticks, never delaying the authoritative projectile launch.
export class BowStringRecovery{
 private heldDepth=BOW_REST_DEPTH;
 private age=STRING_RETURN_TICKS;
 private tick:number|null=null;
 clear(){this.heldDepth=BOW_REST_DEPTH;this.age=STRING_RETURN_TICKS;this.tick=null;}
 apply(now:number,heldDepth:number|null){
  if(heldDepth!==null){this.heldDepth=heldDepth;this.age=0;}
  else if(this.tick===null||now<this.tick)this.clear();
  else this.age=Math.min(STRING_RETURN_TICKS,this.age+now-this.tick);
  this.tick=now;
  return BOW_REST_DEPTH+(this.heldDepth-BOW_REST_DEPTH)*(1-this.age/STRING_RETURN_TICKS);
 }
}
