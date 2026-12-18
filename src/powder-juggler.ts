import RAPIER from '@dimforge/rapier3d-compat';
import {FIXED_DT} from './clock.ts';
import {add,sub,mul,v,rotate,snapshot,rigCollisionBit,type V,type RagdollLab,type Pose,type Part} from './ragdoll.ts';
import {footmanArmor} from './footman-armor.ts';

export const TOY_CAP=12,TOY_RADIUS=3.15,TOY_RANGE=6.2,TOY_MIN=.60;
const WINDUP=.62,FUSE=84,SHORT_FUSE=66,TIGHT_FUSE=56,NEAR_LOB=2.75,PROP_BLAST_RADIUS=2.55,ALT_LANE_CLEARANCE=2.05;
const length=(d:V)=>Math.hypot(d.x,d.y,d.z);
const normal=(d:V)=>mul(d,1/Math.max(.00001,length(d)));
const clamp=(x:number,min:number,max:number)=>Math.min(max,Math.max(min,x));
type PowderAim={target:number;rig:Map<string,Part>;point:V;redirected:boolean};
export type PowderState={rig:Map<string,Part>;wind:number;cooldown:number;shots:number;drops:number;aimTarget:number|null;committed?:PowderAim;redirects:number};
export type PowderToy={id:number;owner:number;body:RAPIER.RigidBody;collider:RAPIER.Collider;previous:Pose;current:Pose;age:number;fuse:number;warned:boolean;lastBounce:number;velocity:V};
export type PowderCue='prepare'|'lob'|'drop'|'bounce'|'warning'|'pop';
export const POWDER_FOLEY:Readonly<Record<PowderCue,string>>={prepare:'powder-prepare',lob:'powder-lob',drop:'powder-drop',bounce:'powder-bounce',warning:'powder-warning',pop:'powder-pop'};
export type PowderEvent={cue:PowderCue;point:V;id:number;velocity?:V};
export class PowderJugglerCombat{
 readonly units=new Map<number,PowderState>();
 readonly toys:PowderToy[]=[];
 private serial=0;
 private events:PowderEvent[]=[];
 private readonly lab:RagdollLab;
 constructor(lab:RagdollLab){this.lab=lab;}
 equip(i:number){
  const rig=this.lab.units[i];if(!rig?.size||this.units.get(i)?.rig===rig)return false;
  this.units.set(i,{rig,wind:0,cooldown:.5+i%4*.19,shots:0,drops:0,aimTarget:null,redirects:0});return true;
 }
 private clearPath(a:V,b:V,occlude:(c:RAPIER.Collider)=>boolean){
  const d=sub(b,a),range=length(d);if(range<.05)return true;
  return !this.lab.world.castRay(new RAPIER.Ray(a,normal(d)),range-.035,true,undefined,undefined,undefined,undefined,c=>!c.isSensor()&&occlude(c));
 }
 private fixed(c:RAPIER.Collider){const owner=c.parent();return !owner||owner.isFixed();}
 private zone(i:number){return this.lab.get('pelvis',i).body.translation();}
 handPoint(i:number){
  const hand=this.lab.get('right hand',i).body,torso=this.lab.get('torso',i).body;
  return add(hand.translation(),rotate(v(.04,.16,.12),torso.rotation()));
 }
 private clearAim(state:PowderState){state.wind=0;state.aimTarget=null;state.committed=undefined;}
 cancelWind(i:number){const state=this.units.get(i);if(state)this.clearAim(state);}
 private windUp(i:number,state:PowderState,aim:PowderAim){
  const rig=this.lab.units[aim.target];
  if(rig===aim.rig&&rig.size&&!this.lab.limpUnits.has(aim.target)){
   const pelvis=this.lab.get('pelvis',aim.target).body,next=add(pelvis.translation(),mul(pelvis.linvel(),.12));
   const delta=sub(next,aim.point);
   // Track one target gently after commitment, without new acquisition,
   // range, facing or line-of-sight decisions during the animation.
   aim.point=add(aim.point,mul(delta,Math.min(.22,.058/Math.max(.058,length(delta)))));
  }
  state.wind=Math.min(1,state.wind+FIXED_DT/WINDUP);
  if(state.wind<1)return;
  const from=this.handPoint(i),delta=sub(aim.point,from),reach=Math.hypot(delta.x,delta.z);
  const own=this.zone(i),distance=Math.hypot(aim.point.x-own.x,aim.point.z-own.z);
  const torso=this.lab.get('torso',i).body,ahead=rotate(v(0,0,1),torso.rotation());
  const dir=reach>.08?normal(v(delta.x,0,delta.z)):normal(v(ahead.x,0,ahead.z));
  const short=distance<NEAR_LOB,speed=short?clamp(reach/1.02,.58,3.8):clamp(reach/.76,3.4,7.6);
  const rise=short?1.33+reach*.29:3.1;
  const toy=this.launch(i,from,v(dir.x*speed,rise,dir.z*speed),false,short);
  if(!toy)return; // A saturated global pool delays release, not the held pose.
  state.shots++;if(aim.redirected)state.redirects++;
  this.emit('lob',from,toy.id);state.cooldown=4.65+i%5*.19;this.clearAim(state);
 }
 step(i:number,target:number|null,enabled:boolean,facing:number,interrupted=!enabled){
  const state=this.units.get(i);if(!state)return;
  state.cooldown=Math.max(0,state.cooldown-FIXED_DT);
  if(interrupted){this.interrupt(i);return;}
  if(state.committed){this.windUp(i,state,state.committed);return;}
  if(!enabled||target===null||facing<.32||!this.lab.units[target]?.size||this.lab.limpUnits.has(target))return;
  // Decide once when a free toy can actually be committed. Do not query
  // teammates, hand transforms or cover on each frame of an existing windup.
  if(state.cooldown>0||this.toys.length>=TOY_CAP||this.toys.some(t=>t.owner===i))return;
  const own=this.zone(i);
  let to=this.zone(target),chosen=target;
  const range=Math.hypot(own.x-to.x,own.z-to.z);
  if(range<TOY_MIN||range>TOY_RANGE||Math.abs(own.y-to.y)>1.1||range>=NEAR_LOB&&facing<.64)return;
  const allyNear=(except:number,p:V,radius=1.26)=>this.lab.units.some((rig,j)=>j!==i&&j!==except&&rig.size&&!this.lab.limpUnits.has(j)&&!this.lab.enemies(i,j)&&length(sub(this.zone(j),p))<radius);
  let from:V|undefined;
  const clear=(p:V)=>this.clearPath(from??=this.handPoint(i),p,c=>this.fixed(c));
  if(allyNear(target,to))return;
  if(!clear(to)){
   // Already-facing alternate lanes only. Preserve the same stand-off,
   // ally safety, fixed cover, charge time and single physical toy.
   const facing=rotate(v(0,0,1),this.lab.get('torso',i).body.rotation()),heading=Math.hypot(facing.x,facing.z);
   let best=Infinity;
   if(heading>.1)for(const [j,rig] of this.lab.units.entries()){
    if(j===target||j===i||!rig.size||this.lab.limpUnits.has(j)||!this.lab.enemies(i,j))continue;
    const p=this.zone(j),x=p.x-own.x,z=p.z-own.z,d=Math.hypot(x,z);
    if(d>=best||d<TOY_MIN||d>TOY_RANGE||Math.abs(p.y-own.y)>1.1||(x*facing.x+z*facing.z)/(d*heading)<.76)continue;
    if(allyNear(j,p,ALT_LANE_CLEARANCE)||!clear(p))continue;
    best=d;chosen=j;to=p;
   }
   if(chosen===target)return;
  }
  if(!from)return;
  state.aimTarget=chosen===target?null:chosen;
  state.committed={target:chosen,rig:this.lab.units[chosen],point:to,redirected:chosen!==target};
  this.emit('prepare',from,-1-i);this.windUp(i,state,state.committed);
 }
 interrupt(i:number){
  const state=this.units.get(i);if(!state||state.wind<=0)return false;
  const drop=state.wind>=.30;this.clearAim(state);
  if(!drop)return false;
  state.cooldown=4.65+i%5*.19;
  const point=this.handPoint(i),toy=this.launch(i,point,mul(this.lab.get('right hand',i).body.linvel(),.22),true);
  if(!toy)return false;state.drops++;this.emit('drop',point,toy.id);return true;
 }
 cancel(){for(const j of this.units.values())this.clearAim(j);}
 launch(owner:number,p:V,velocity:V,dropped=false,short=false){
  if(this.toys.length>=TOY_CAP||this.toys.some(t=>t.owner===owner))return null;
  const body=this.lab.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x,p.y,p.z).setLinvel(velocity.x,velocity.y,velocity.z).setAngvel(v(2,4,1)).setCcdEnabled(true).setLinearDamping(.25).setAngularDamping(.35));
  const collider=this.lab.world.createCollider(RAPIER.ColliderDesc.ball(.176).setMass(.43).setFriction(.67).setRestitution(.5).setCollisionGroups((0x4000<<16)|(0xffff&~rigCollisionBit(owner))),body);
  const pose=snapshot(body),id=++this.serial,toy={id,owner,body,collider,previous:pose,current:pose,velocity,age:0,fuse:dropped?TIGHT_FUSE:short?SHORT_FUSE:FUSE,warned:false,lastBounce:-60};
  this.toys.push(toy);return toy;
 }
 private emit(cue:PowderCue,point:V,id:number,velocity?:V){this.events.push(velocity?{cue,point,id,velocity}:{cue,point,id});}
 takeEvents(){return this.events.splice(0);}
 advance(hit:(i:number,p:V,dir:V,damage:number,impulse:number)=>void){
  for(const [i,s] of this.units)if(this.lab.units[i]!==s.rig||!s.rig.size)this.units.delete(i);
  // Only process bodies already in the snapshot; a reacting fighter may
  // drop a new toy, which starts its own independent lifecycle next tick.
  for(const t of [...this.toys]){
   t.age++;t.previous=t.current;t.current=snapshot(t.body);
   const p=t.current.p;
   if(t.age===10)t.collider.setCollisionGroups((0x4000<<16)|0xffff);
   if(p.y< -4){this.remove(t);continue;}
   if(!t.warned&&t.age>=t.fuse-22){t.warned=true;this.emit('warning',p,t.id);}
   if(t.age>=t.fuse){const velocity=t.body.linvel();this.remove(t);this.emit('pop',p,t.id,velocity);this.react(p,hit);continue;}
   const velocity=t.body.linvel();
   if(t.age-t.lastBounce>9&&length(sub(velocity,t.velocity))>.82){
    let touched=false;
    this.lab.world.contactPairsWith(t.collider,c=>this.lab.world.contactPair(t.collider,c,m=>{if(m.numSolverContacts()>0)touched=true;}));
    if(touched){t.lastBounce=t.age;this.emit('bounce',p,t.id);}
   }
   t.velocity=velocity;
  }
 }
 private remove(t:PowderToy){this.toys.splice(this.toys.indexOf(t),1);this.lab.world.removeRigidBody(t.body);}
 private react(point:V,hit:(i:number,p:V,dir:V,damage:number,impulse:number)=>void){
  const start=add(point,v(0,.12,0));
  for(let i=0;i<this.lab.units.length;i++){
   const rig=this.lab.units[i];if(!rig.size||this.lab.limpUnits.has(i))continue;
   const body=this.lab.get('pelvis',i).body,p=body.translation(),horizontal=Math.hypot(p.x-point.x,p.z-point.z);
   const d=Math.hypot(horizontal,Math.max(0,Math.abs(p.y-point.y)-.75));
   if(d>=TOY_RADIUS||!this.clearPath(start,p,c=>this.fixed(c)))continue;
   const kit=this.lab.footmanWeapons.get(i),plates=footmanArmor(this.lab).attached(i);
   const shoulder=plates.some(p=>p.id==='breastplate'||p.id==='backplate')?.72:1;
   const solid=new Set(kit?.shield.joint?kit.shield.colliders.map(c=>c.handle):[]);
   const shield=solid.size&&!this.clearPath(start,p,c=>solid.has(c.handle))?.44:1;
   // Substantial near-hit force with a soft edge. A solid wall still cancels
   // both the impulse and the damage; armor and shields retain their roles.
   const proximity=1-d/TOY_RADIUS,swell=proximity*proximity*(3-2*proximity);
   const damage=(16*proximity+62*swell)*shoulder*shield;
   const radial=Math.max(.32,horizontal),dir=normal(v(p.x-point.x,.59*radial,p.z-point.z));
   hit(i,point,dir,damage,(175*Math.sqrt(proximity)+310*swell)*shield);
  }
  for(const prop of this.lab.props){
   const kind=prop.def.name,p=prop.body.worldCom(),delta=sub(p,point);
   if(!prop.body.isDynamic()||kind==='Log'&&!this.lab.destruction.logsReleased)continue;
   const d=Math.hypot(delta.x,delta.z,Math.max(0,Math.abs(delta.y)-.35));
   if(d>=PROP_BLAST_RADIUS||!this.clearPath(start,p,c=>this.fixed(c)))continue;
   const proximity=1-d/PROP_BLAST_RADIUS,swell=proximity*proximity*(3-2*proximity);
   const kick=normal(v(delta.x,Math.max(.32,.44*Math.hypot(delta.x,delta.z)),delta.z));
   // Inherit this motion if the ordinary prop fracture system sheds panels.
   prop.body.applyImpulse(mul(kick,Math.min(130,prop.body.mass()*(.95*proximity+5.8*swell))),true);
   this.lab.destruction.addPowderStress(prop,106*swell);

  }
 }
}
