import RAPIER from '@dimforge/rapier3d-compat';
import {FIXED_DT} from './clock.ts';
import {knightGrip,knightShield,type KnightMove} from './knight-moves.ts';
import {footmanArmor} from './footman-armor.ts';
import {add,sub,mul,v,rotate,mulQ,inv,snapshot,rigCollisionBit,type V,type Pose,type Part,type RagdollLab} from './ragdoll.ts';

type Q={x:number;y:number;z:number;w:number};
const axisQ=(axis:V,a:number):Q=>({x:axis.x*Math.sin(a/2),y:axis.y*Math.sin(a/2),z:axis.z*Math.sin(a/2),w:Math.cos(a/2)});
const identity:Q={x:0,y:0,z:0,w:1};
const norm=(a:V)=>Math.hypot(a.x,a.y,a.z);
const bound=(a:V,n:number)=>norm(a)>n?mul(a,n/norm(a)):a;
const dot=(a:V,b:V)=>a.x*b.x+a.y*b.y+a.z*b.z;
const unit=(a:V)=>norm(a)>1e-6?mul(a,1/norm(a)):v(0,0,1);
const cross=(a:V,b:V)=>v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
// Exact approved knight-motion viewer binds; body origin is palm/grip.
// Bind constants must be independent of ragdoll.ts initialization.
const bindMul=(a:Q,b:Q):Q=>({x:a.w*b.x+a.x*b.w+a.y*b.z-a.z*b.y,y:a.w*b.y-a.x*b.z+a.y*b.w+a.z*b.x,z:a.w*b.z+a.x*b.y-a.y*b.x+a.z*b.w,w:a.w*b.w-a.x*b.x-a.y*b.y-a.z*b.z});
export const FOOTMAN_SWORD_BIND=bindMul(bindMul(axisQ({x:0,y:0,z:1},-1.35),axisQ({x:1,y:0,z:0},.62)),axisQ({x:0,y:1,z:0},1));
// The previous diagonal bind required the limited left wrist to twist
// against the guard. Fit the plate to the actual neutral bent-arm pose
// measured on the live-sized rig (palm origin unchanged).
export const FOOTMAN_SHIELD_BIND:Q={x:.6021342815,y:-.2109343384,z:-.1254645944,w:.7597366075};
export type FootmanItemKind='sword'|'shield';
export class FootmanItem{
 readonly body:RAPIER.RigidBody;readonly collider:RAPIER.Collider;readonly colliders:RAPIER.Collider[];
 readonly hand:Part;readonly kind:FootmanItemKind;readonly owner:number;readonly lab:RagdollLab;readonly ram:boolean;
 joint:RAPIER.ImpulseJoint|null;previous:Pose;current:Pose;committedEdge=false;lastAudibleMove=-1;
 // Cosmetic only; match sets this after resolving a genuine shield parry.
 lastParryFlashTick=-Infinity;
 private riposte:{target:Part;attackSerial:number;expires:number}|null=null;
 private riposteReadyAt=0;
 armRiposte(target:Part,attackSerial:number,tick:number){
  if(this.kind!=='sword'||!this.joint||this.ram||tick<this.riposteReadyAt)return false;
  this.riposte={target,attackSerial,expires:tick+150};this.riposteReadyAt=tick+480;return true;
 }
 hasRiposte(tick:number){
  const r=this.riposte;
  return !!(r&&this.joint&&tick<r.expires&&!this.lab.limpUnits.has(this.owner)&&
   !this.lab.limpUnits.has(r.target.unit)&&this.lab.units[r.target.unit]?.get('pelvis')===r.target&&
   this.lab.enemies(this.owner,r.target.unit)&&this.lab.footmanWeapons.get(this.owner)?.shield.joint);
 }
 consumeRiposte(target:Part,attackSerial:number,tick:number,damage:number){
  const r=this.riposte;
  if(!r||r.target!==target||r.attackSerial===attackSerial||damage<7||!this.hasRiposte(tick))return 0;
  this.riposte=null;return Math.min(4,damage*.16);
 }
 private disposed=false;
 constructor(lab:RagdollLab,owner:number,kind:FootmanItemKind,ram=false){
  this.ram=ram;this.lab=lab;this.owner=owner;this.kind=kind;this.hand=lab.get(kind==='sword'?'right hand':'left hand',owner);
  const bind=kind==='sword'?FOOTMAN_SWORD_BIND:FOOTMAN_SHIELD_BIND,p=this.hand.body.translation(),q=mulQ(this.hand.body.rotation(),bind);
  this.body=lab.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x,p.y,p.z).setRotation(q).setGravityScale(1).setLinearDamping(.18).setAngularDamping(.8).setCcdEnabled(false).setSoftCcdPrediction(.18).setAdditionalSolverIterations(4));
  // Held fixed joints use solver-aware speculative CCD at every slot;
  // free hard-CCD bodies may clamp separately during shield clashes.
  // Explicit low-slot owner exclusion in broadphase/CCD, not just
  // solver contact hooks. This matches the equipped Thunder/Fist masks.
  // High slots retain owner-aware hooks (shared rig bit must not mask foes).
  const bit=owner<12?rigCollisionBit(owner):0x4000;
  const groups=((bit<<16)|(owner<12?0xffff^bit:0xffff))>>>0;
  const create=(desc:RAPIER.ColliderDesc,mass:number)=>lab.world.createCollider(desc.setMass(mass).setFriction(.55).setRestitution(.08).setCollisionGroups(groups),this.body);
  if(kind==='sword'){
   // Convex blade follows the approved diamond section and tapered tip.
   const vertices:number[]=[];
   for(const [y,w,d] of [[.134,.075,.026],[.727,.052,.019]])vertices.push(-w,y,0,0,y,d,w,y,0,0,y,-d);
   vertices.push(0,.955,0);
   const blade=RAPIER.ColliderDesc.convexHull(new Float32Array(vertices));if(!blade)throw Error('invalid sword blade hull');
   this.collider=create(blade,.58);
   this.colliders=[this.collider,create(RAPIER.ColliderDesc.cuboid(.155,.024,.0385).setTranslation(0,.111,0),.13),create(RAPIER.ColliderDesc.capsule(.077,.043).setTranslation(0,-.025,0),.19)];
  }else{
   // Convex physical shield follows the outer approved shield profile,
   // including thickness; there is no invisible blocking volume.
   const outline=ram?Array.from({length:12},(_,i)=>[Math.sin(i*Math.PI/6)*.425,Math.cos(i*Math.PI/6)*.425]):[[0,-.46],[.25,-.28],[.35,-.06],[.39,.31],[.34,.46],[-.34,.46],[-.39,.31],[-.35,-.06],[-.25,-.28]],vertices:number[]=[];
   for(const [x,y] of outline)vertices.push(x,y,ram?.097:.116,x,y,ram?.174:.166,x*.88,y*.89,ram?.194:.191);
   if(ram)vertices.push(0,0,.25);
   const plate=RAPIER.ColliderDesc.convexHull(new Float32Array(vertices));if(!plate)throw Error('invalid shield hull');
   this.collider=create(plate,ram?1.52:1.05);this.colliders=[this.collider,create(RAPIER.ColliderDesc.cuboid(.033,.125,.028),.15)];
  }
  for(const c of this.colliders)lab.registerWeaponCollider(c,owner);
  this.joint=lab.world.createImpulseJoint(RAPIER.JointData.fixed(v(0,0,0),bind,v(0,0,0),identity),this.hand.body,this.body,true);
  this.joint.setContactsEnabled(false);this.previous=this.current=snapshot(this.body);
 }
 get available(){return !this.disposed;}
 /** Deliberate original-owner pickup. The solver, not a pose setter,
  * closes this small, aligned gap; retain the same dynamic weapon body. */
 tryRegrip(){
  if(!this.available||this.joint||!this.body.isValid()||!this.hand.body.isValid()||
     this.lab.units[this.owner]?.get(this.hand.def.name)!==this.hand||this.lab.limpUnits.has(this.owner))return false;
  const hand=this.hand.body,at=hand.translation(),origin=this.body.translation(),delta=sub(origin,at),gap=norm(delta);
  if(gap>.16||norm(sub(this.body.linvel(),hand.linvel()))>1.3||norm(sub(this.body.angvel(),hand.angvel()))>4.5)return false;
  const bind=this.kind==='sword'?FOOTMAN_SWORD_BIND:FOOTMAN_SHIELD_BIND,q=this.body.rotation(),goal=mulQ(hand.rotation(),bind);
  const alignment=q.x*goal.x+q.y*goal.y+q.z*goal.z+q.w*goal.w;
  if(Math.abs(alignment)<.962)return false;
  const clear=(c:RAPIER.Collider)=>{
   if(!c.isEnabled()||c.isSensor())return false;
   const body=c.parent();
   return !body||body.handle!==this.body.handle&&this.lab.rigPartOfBody(body.handle)?.unit!==this.owner;
  };
  const ray=new RAPIER.Ray(at,gap>0?mul(delta,1/gap):v(0,1,0));
  const locals=[];
  for(const c of this.colliders){
   const p=c.translationWrtParent(),q=c.rotationWrtParent();
   if(!p||!q)return false;
   locals.push({shape:c.shape,p,q});
  }
  const samples:{shape:RAPIER.Shape;p:V;q:Q}[]=[];
  for(const t of [.25,.5,.75,1]){
   const s=t*Math.sign(alignment),r={x:q.x*(1-t)+goal.x*s,y:q.y*(1-t)+goal.y*s,z:q.z*(1-t)+goal.z*s,w:q.w*(1-t)+goal.w*s};
   const n=Math.hypot(r.x,r.y,r.z,r.w);r.x/=n;r.y/=n;r.z/=n;r.w/=n;
   const pos=add(origin,mul(sub(at,origin),t));
   for(const l of locals)samples.push({shape:l.shape,p:add(pos,rotate(l.p,r)),q:mulQ(r,l.q)});
  }
  // Direct collider queries include a newly moved prop before another
  // world step. Keep real walls, other gear and other Wobblers solid.
  let blocked=false;
  this.lab.world.forEachCollider(c=>{
   if(blocked||!clear(c))return;
   if(gap>.02){const t=c.castRay(ray,gap,true);if(t>=0&&t<=gap){blocked=true;return;}}
   for(const sample of samples)if(c.intersectsShape(sample.shape,sample.p,sample.q)){blocked=true;return;}
  });
  if(blocked)return false;
  const bit=this.owner<12?rigCollisionBit(this.owner):0x4000;
  const groups=((bit<<16)|(this.owner<12?0xffff^bit:0xffff))>>>0;
  for(const c of this.colliders)c.setCollisionGroups(groups);
  this.body.enableCcd(false);this.body.setSoftCcdPrediction(.18);
  this.joint=this.lab.world.createImpulseJoint(RAPIER.JointData.fixed(v(0,0,0),bind,v(0,0,0),identity),hand,this.body,true);
  this.joint.setContactsEnabled(false);this.body.wakeUp();return true;
 }
 capture(){if(this.available)this.previous=this.current;}
 sync(){if(this.available)this.current=snapshot(this.body);}
 get axis(){return rotate(v(0,1,0),this.body.rotation());}
 get tip(){return add(this.body.translation(),mul(this.axis,.955));}
 // Inertia-aware bounded angular assist. The torso receives the opposite
 // angular impulse. No teleportation or kinematic strike trajectory.
 steer(want:V,strength:number,attack=false,edge?:V){
  if(!this.joint)return;
  const axis=rotate(this.kind==='sword'?v(0,1,0):v(0,0,1),this.body.rotation()),desired=unit(want);
  const angle=Math.acos(Math.max(-1,Math.min(1,dot(axis,desired))));
  let e=cross(axis,desired);if(norm(e)<.001&&angle>2)e=cross(axis,Math.abs(axis.y)<.8?v(0,1,0):v(1,0,0));
  // Shield normal alone leaves the plate free to roll sideways. Align
  // its local +Y with world-up projected onto the desired plate plane.
  const swordDrive=!!edge&&attack&&this.kind==='sword';
  let angular=mul(unit(e),angle*(swordDrive?15:attack?12:7));
  if(this.kind==='shield'){
   const plateUp=rotate(v(0,1,0),this.body.rotation()),wantedUp=unit(sub(v(0,1,0),mul(desired,desired.y)));
   const roll=Math.atan2(dot(cross(plateUp,wantedUp),axis),dot(plateUp,wantedUp));
   angular=add(angular,mul(axis,roll*7));
  }else if(edge&&norm(edge)>.001){
   // The blade points along local +Y, but its cutting edge is local
   // ±X. Steering only the first axis left the wrist free to twist the
   // broad flat of the blade into a slash. Align the nearer cutting
   // edge in the actual perpendicular plane, keeping the fixed grip.
   const projected=sub(edge,mul(axis,dot(edge,axis)));
   if(norm(projected)>.08){
    const bladeEdge=rotate(v(1,0,0),this.body.rotation()),reference=unit(projected);
    const directed=dot(bladeEdge,reference)<0?mul(reference,-1):reference;
    const roll=Math.atan2(dot(cross(bladeEdge,directed),axis),dot(bladeEdge,directed));
    angular=add(angular,mul(axis,roll*(attack?6:3)));
   }
  }
  const target=bound(angular,swordDrive?16:attack?14:7);
  const dw=bound(mul(sub(target,this.body.angvel()),.55),(swordDrive?6:attack?5:3)*strength);
  const inertiaImpulse=(body:RAPIER.RigidBody)=>{
   const frame=mulQ(body.rotation(),body.principalInertiaLocalFrame()),local=rotate(dw,inv(frame)),I=body.principalInertia();
   return rotate(v(local.x*I.x,local.y*I.y,local.z*I.z),frame);
  };
  if(attack&&this.kind==='sword'){
   // Drive the grip and its attached sword together, not through a
   // large torque on the long blade alone. Share one capped budget.
   const blade=inertiaImpulse(this.body),palm=inertiaImpulse(this.hand.body),total=norm(blade)+norm(palm),scale=Math.min(1,(swordDrive?.82:.70)*strength/Math.max(total,1e-8));
   this.body.applyTorqueImpulse(mul(blade,scale),true);this.hand.body.applyTorqueImpulse(mul(palm,scale),true);
   this.lab.get('torso',this.owner).body.applyTorqueImpulse(mul(add(blade,palm),-scale),true);
  }else{
   const impulse=bound(inertiaImpulse(this.body),(attack?.85:.38)*strength);
   this.body.applyTorqueImpulse(impulse,true);this.lab.get('torso',this.owner).body.applyTorqueImpulse(mul(impulse,-1),true);
  }
 }
 drop(){
  this.riposte=null;
  if(!this.joint||this.disposed)return;
  this.lab.world.removeImpulseJoint(this.joint,true);this.joint=null;this.committedEdge=false;
  // Retain original owner exclusion while the grip overlaps the hand.
  // Other units and ground stay solid, with original release velocity.
  for(const c of this.colliders)c.setCollisionGroups((0x4000<<16)|(this.owner<12?0xffff^rigCollisionBit(this.owner):0xffff));
  this.body.setSoftCcdPrediction(0);this.body.enableCcd(true);this.body.wakeUp();
 }
 dispose(){
  if(this.disposed)return;this.drop();this.disposed=true;
  for(const c of this.colliders)this.lab.unregisterWeaponCollider(c);
  this.lab.world.removeRigidBody(this.body);
 }
}
export class FootmanWeapons{
 readonly sword:FootmanItem;readonly shield:FootmanItem;readonly lab:RagdollLab;readonly ram:boolean;readonly unit:number;
 private disposed=false;
 private guardTarget:RAPIER.Collider|null=null;ramLaunchTick=-1;ramBraceTick=-1;ramBraceProgress=0;
 constructor(lab:RagdollLab,unit:number,ram=false){
  this.ram=ram;this.lab=lab;this.unit=unit;lab.enableWeaponWrist(unit);
  this.sword=new FootmanItem(lab,unit,'sword');this.shield=new FootmanItem(lab,unit,'shield',ram);
 }
 capture(){this.sword.capture();this.shield.capture();}
 sync(){this.sword.sync();this.shield.sync();}
 drop(){this.sword.drop();this.shield.drop();}
 dispose(){if(this.disposed)return;this.disposed=true;this.sword.dispose();this.shield.dispose();}
 // One physical arm target per hand, with bounded equal/opposite impulse.
 // phase 0..1 is the attack sweep; undefined is the default carry pose.
 private visibleGuardDirection(enemy:number):V|null{
  if(!this.sword.joint)return null;
  const origin=this.sword.body.translation(),axis=this.sword.axis,shield=this.lab.footmanWeapons.get(enemy)?.shield;
  const candidates=footmanArmor(this.lab).attached(enemy).flatMap(p=>p.colliders);
  // Only actual nearby plate surfaces; retain a visible target while it
  // remains reachable so competing arm impulses do not chase every frame.
  const direction=(c:RAPIER.Collider):V|null=>{
   const point=c.projectPoint(origin,true)?.point;if(!point)return null;
   const delta=sub(point,origin),distance=norm(delta);
   if(distance<.15||distance>1.02)return null;
   const d=mul(delta,1/distance),ray=new RAPIER.Ray(origin,d);
   if(shield?.joint&&shield.colliders.some(x=>{const t=x.castRay(ray,distance,true);return Number.isFinite(t)&&t>=0&&t<distance-.005;}))return null;
   return d;
  };
  if(this.guardTarget&&candidates.includes(this.guardTarget)){
   const d=direction(this.guardTarget);if(d)return d;
  }
  this.guardTarget=null;let best=-Infinity,want:V|null=null;
  for(const c of candidates){const d=direction(c);if(!d)continue;const score=dot(axis,d);if(score>best){best=score;want=d;this.guardTarget=c;}}
  return want;
 }
 // Use a committed local attack line. The torso may turn, but an active
 // edge no longer snaps to the currently nearest piece of enemy armor.
 driveCommitted(target:V,strength:number,move:KnightMove,phase:number,lock:V|null,diagonal:boolean){
  if(this.disposed)return;
  const torso=this.lab.get('torso',this.unit),p=torso.body.translation();
  const live=unit(v(target.x-p.x,0,target.z-p.z)),dir=lock??live,right=v(dir.z,0,-dir.x);
  const local=(t:readonly[number,number,number])=>add(add(mul(dir,t[0]),mul(right,t[1])),v(0,t[2],0));
  const active=phase>=0&&phase<=1;
  const pull=(item:FootmanItem,goal:V,cap:number)=>{
   if(!item.joint)return;
   const hand=item.hand.body,h=hand.translation(),vel=sub(hand.linvel(),torso.body.linvel());
   const impulse=mul(bound(sub(mul(sub(goal,h),active?660:440),mul(vel,active?19:25)),cap*strength),FIXED_DT);
   hand.applyImpulse(impulse,true);torso.body.applyImpulse(mul(impulse,-1),true);
  };
  if(move==='shove'){
   const [f,r,u]=knightShield(this.ram&&active?Math.min(1,phase*1.35):phase);
   pull(this.shield,add(p,local([f,this.ram?r+.10:r,u])),active?(this.ram?470:395):155);
   this.shield.steer(dir,strength,active);
   pull(this.sword,add(p,local([.14,.42,-.39])),100);
   this.sword.steer(local([.80,.24,.63]),strength);
   return;
  }
  const pose=knightGrip(move,phase,diagonal);
  const handGoal=add(p,local(pose.grip));
  pull(this.sword,handGoal,active?(move==='overhead'?390:365):205);
  if(this.sword.joint&&phase<1.10){
   // Put the upper arm and forearm into the cut as well. A soft two-link
   // target guides the elbow; joint limits, inertia and contacts still
   // decide the actual position and follow-through.
   const shoulder=add(p,rotate(v(.39,.16,0),torso.body.rotation())),offset=sub(handGoal,shoulder);
   const length=Math.max(.31,Math.min(.86,norm(offset))),aim=unit(offset);
   const along=(.45*.45-.46*.46+length*length)/(2*length);
   const bias=v(right.x*.24,-1,right.z*.24);
   const elbow=add(shoulder,add(mul(aim,along),mul(unit(sub(bias,mul(aim,dot(bias,aim)))),Math.sqrt(Math.max(0,.45*.45-along*along)))));
   const arm=this.lab.get('right upper arm',this.unit),fore=this.lab.get('right forearm',this.unit);
   for(const [part,goal,cap] of [[arm,mul(add(shoulder,elbow),.5),active?145:90],[fore,add(elbow,mul(sub(handGoal,elbow),.40)),active?125:75]] as const){
    const body=part.body,at=body.translation(),relative=sub(body.linvel(),add(torso.body.linvel(),cross(torso.body.angvel(),sub(at,p))));
    const impulse=mul(bound(sub(mul(sub(goal,at),active?350:275),mul(relative,16)),cap*strength),FIXED_DT);
    body.applyImpulse(impulse,true);torso.body.applyImpulseAtPoint(mul(impulse,-1),at,true);
   }
  }
  const cuttingEdge=move==='thrust'?right:move==='overhead'?v(0,-1,0):local([0,-1,diagonal?.65:-.21]);
  this.sword.steer(local(pose.axis),strength,active||phase<0,cuttingEdge);
  // One arm commits while the other retracts. No simultaneous forward
  // bracing that wedges the two shield faces together between swings.
  const tuck=phase<=1?1:Math.max(0,2-phase);
  pull(this.shield,add(p,local([.35-.20*tuck,-.32-.19*tuck,-.23-.05*tuck])),120);
  this.shield.steer(unit(local([1,-.28*tuck,0])),strength*.8);
 }
 private shieldIntercept(sword:FootmanItem,torso:V,dir:V,right:V){
  if(!this.shield.joint||!sword.joint)return null;
  const h=sword.body.translation(),axis=sword.axis,vel=sword.body.linvel(),omega=sword.body.angvel();
  const ahead=add(torso,mul(dir,.45)),dt=.092;
  const predict=(along:number)=>{
   const offset=mul(axis,along);
   return add(add(h,offset),bound(mul(add(vel,cross(omega,offset)),dt),.55));
  };
  const lower=predict(.22),upper=predict(.90),segment=sub(upper,lower);
  const a=dot(sub(lower,ahead),dir),b=dot(sub(upper,ahead),dir),s=b-a;
  // Use only the observed blade near the guard plane. A late sidestep
  // or a sword passing elsewhere retains the ordinary guard.
  const t=Math.abs(s)>.08?Math.max(0,Math.min(1,-a/s)):(Math.abs(a)<Math.abs(b)?0:1);
  const q=add(lower,mul(segment,t)),delta=sub(q,torso);
  if(dot(delta,dir)<.08||dot(delta,dir)>1.30||norm(delta)>1.70)return null;
  const lateral=Math.max(-.52,Math.min(.26,dot(delta,right)*.82-.06));
  const vertical=Math.max(-.44,Math.min(.41,delta.y*.77-.04));
  const point=add(add(torso,mul(dir,.47)),add(mul(right,lateral),v(0,vertical,0)));
  const toward=unit(add(dir,add(mul(right,lateral*.46),v(0,vertical*.38,0))));
  return {point,toward};
 }
 drive(target:V,strength:number,phase?:number,guarded=false,variant=0,enemy?:number,incomingSword?:FootmanItem){
  if(this.disposed)return;
  const torso=this.lab.get('torso',this.unit),p=torso.body.translation(),dir=unit(v(target.x-p.x,0,target.z-p.z)),right=v(dir.z,0,-dir.x);
  const attack=phase!==undefined,winding=attack&&phase!<0,u=Math.max(0,Math.min(1,phase??0)),sweep=attack?Math.cos(Math.PI*u):.45;
  // A third, genuinely different cut opens a line over a high guard.
  // Existing slash variants retain their proven target/force behavior.
  const overhead=attack&&variant%3===2,wind=overhead&&winding?Math.max(0,Math.min(1,1+phase!)):1;
  const sweepDir=overhead?unit(add(mul(dir,winding?.20:1),add(mul(right,winding?.32:.12*(1-u)),v(0,winding?.95:1.05-1.80*u,0)))):unit(add(mul(dir,.85),add(mul(right,sweep*(attack?1.05:.30)),v(0,attack&&guarded?(variant%2===0?.85:-.45):attack?.12:.65,0))));
  if(!attack||!guarded||overhead&&winding)this.guardTarget=null;
  const aim=attack&&guarded&&enemy!==undefined&&!(overhead&&winding)?this.visibleGuardDirection(enemy):null;
  const swordDir=aim?unit(add(mul(aim,overhead?.75:.92),mul(sweepDir,overhead?.25:.08))):sweepDir;
  const pull=(item:FootmanItem,goal:V,cap:number)=>{
   if(!item.joint)return;const hand=item.hand,relative=sub(hand.body.linvel(),torso.body.linvel());
   const impulse=mul(bound(sub(mul(sub(goal,hand.body.translation()),attack?500:300),mul(relative,24)),cap*strength),FIXED_DT);
   hand.body.applyImpulse(impulse,true);torso.body.applyImpulse(mul(impulse,-1),true);
  };
  const handGoal=overhead?add(p,add(mul(dir,winding?.18-.18*wind:.10+.57*u),add(mul(right,winding?.43:.43-.16*u),v(0,winding?-.30+.82*wind:.52-.49*u,0)))):add(p,add(mul(dir,attack?.60:.18),add(mul(right,.36+sweep*.14),v(0,attack&&guarded?(variant%2===0?.24:-.30):attack?.04:-.46,0))));
  pull(this.sword,handGoal,overhead?(winding?230:390):attack?340:100);
  // During a committed sword cut, retract the real shield towards the
  // left hip instead of bracing both arms forward simultaneously.
  // This opens a physical window in the guard, not a damage exception.
  const retract=attack&&guarded,line=!attack&&incomingSword?this.shieldIntercept(incomingSword,p,dir,right):null;
  pull(this.shield,line?.point??add(p,add(mul(dir,retract?.12:.35),add(mul(right,retract?-.56:-.32),v(0,retract?-.35:-.23,0)))),line?218:retract?105:115);
  this.sword.steer(swordDir,strength,attack);
  this.shield.steer(line?.toward??(retract?unit(add(dir,mul(right,-.55))):dir),strength*(retract?.60:1));
 }
}
