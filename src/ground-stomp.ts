import {FIXED_DT} from './clock.ts';
import {add,sub,mul,v,rotate,type V,type Part,type RagdollLab} from './ragdoll.ts';

const len=(a:V)=>Math.hypot(a.x,a.y,a.z);
const flatLen=(a:V)=>Math.hypot(a.x,a.z);
const dot=(a:V,b:V)=>a.x*b.x+a.y*b.y+a.z*b.z;
const bound=(a:V,max:number)=>{const n=len(a);return n>max?mul(a,max/n):a;};
const clamp=(a:number,l:number,h:number)=>Math.max(l,Math.min(h,a));
const mix=(a:V,b:V,t:number)=>add(a,mul(sub(b,a),t));
const ease=(t:number)=>{t=clamp(t,0,1);return t*t*(3-2*t);};
export const STOMP_LIFT=.50,STOMP_STRIKE=.32,STOMP_RECOVER=.40;
export const STOMP_DURATION=STOMP_LIFT+STOMP_STRIKE+STOMP_RECOVER;
export const STOMP_COOLDOWN=1.35;
export type StompPlan={attacker:number;victim:number;foot:Part;support:Part;pelvis:Part;target:Part;start:V;endpoint:V;lift:V};
export type StompCommand={phase:'lift'|'strike'|'recover';point:V;active:boolean};
export type StompContact={part:Part;impulse:number;speed:number;direction:V};

// Real fixed floor support only. No standing on a living opponent,
// sideways wall contact, or reliance on an estimated terrain height.
export function stompSupport(lab:RagdollLab,foot:Part){
 let supported=false;
 lab.world.contactPairsWith(foot.collider,other=>{
  if(supported||!other.parent()?.isFixed())return;
  lab.world.contactPair(foot.collider,other,(m,flip)=>{
   if(m.normal().y*(flip?-1:1)>-.48)return;
   for(let i=0;i<m.numSolverContacts();i++)if(m.solverContactDist(i)<.035)supported=true;
  });
 });
 return supported;
}

// Check JS object identity before touching any Rapier handle. A slot can be
// reused after deletion or reset; its numeric ID is not a lifetime token.
export function validStompPlan(lab:RagdollLab,plan:StompPlan,alive:(id:number)=>boolean){
 const a=lab.units[plan.attacker],b=lab.units[plan.victim];
 return !!a?.size&&!!b?.size&&a.get('pelvis')===plan.pelvis&&a.get(plan.foot.def.name)===plan.foot&&a.get(plan.support.def.name)===plan.support&&b.get('torso')===plan.target&&alive(plan.attacker)&&alive(plan.victim)&&!lab.limpUnits.has(plan.attacker)&&!lab.limpUnits.has(plan.victim)&&lab.enemies(plan.attacker,plan.victim)&&lab.gravity>.1;
}
export function stompTargetDown(lab:RagdollLab,plan:StompPlan){
 const t=plan.target.body.translation(),floor=lab.supportHeight(t.x,t.z,t.y+.12);
 return rotate(v(0,1,0),plan.target.body.rotation()).y<=.55&&t.y-floor<=.68&&t.y-floor>=-.04;
}
export function planStomp(lab:RagdollLab,attacker:number,victim:number,alive:(id:number)=>boolean):StompPlan|null{
 if(attacker===victim||!alive(attacker)||!alive(victim)||!lab.enemies(attacker,victim)||lab.limpUnits.has(attacker)||lab.limpUnits.has(victim)||lab.gravity<.1)return null;
 if(!lab.units[attacker]?.size||!lab.units[victim]?.size)return null;
 const pelvis=lab.get('pelvis',attacker),p=pelvis.body.translation(),torso=lab.get('torso',attacker),q=torso.body.translation(),target=lab.get('torso',victim),t=target.body.translation();
 const floor=lab.supportHeight(t.x,t.z,t.y+.12);
 const upright=rotate(v(0,1,0),torso.body.rotation()),enemyUp=rotate(v(0,1,0),target.body.rotation()),delta=sub(t,p);
 if(upright.y<.85||enemyUp.y>.55||t.y-floor>.68||t.y-floor<-.04||flatLen(delta)<.28||flatLen(delta)>.91||p.y-q.y>-.12)return null;
 const endpoint=target.collider.projectPoint(add(t,v(0,2,0)),true)?.point;
 if(!endpoint)return null;
 const feet=[lab.get('left foot',attacker),lab.get('right foot',attacker)];
 let best:StompPlan|null=null,bestCost=Infinity;
 for(let k=0;k<2;k++){
  const foot=feet[k],support=feet[1-k],start=foot.body.translation(),plant=support.body.translation();
  if(!stompSupport(lab,support)||flatLen(sub(plant,p))>.48||len(sub(endpoint,p))>1.10||flatLen(sub(endpoint,start))>.88)continue;
  // Aim the sole through the projected upper surface; the real solver stops it.
  const goal=add(endpoint,v(0,-.14,0)),lift=v(goal.x,Math.min(p.y-.14,Math.max(start.y,endpoint.y)+.27),goal.z);
  if(lift.y<goal.y+.13)continue;
  const cost=flatLen(sub(goal,start));
  if(cost<bestCost){bestCost=cost;best={attacker,victim,foot,support,pelvis,target,start,endpoint:goal,lift};}
 }
 return best;
}
export function stompCommand(plan:StompPlan,age:number):StompCommand{
 if(age<STOMP_LIFT)return {phase:'lift',point:mix(plan.start,plan.lift,ease(age/STOMP_LIFT)),active:false};
 if(age<STOMP_LIFT+STOMP_STRIKE){
  const u=clamp((age-STOMP_LIFT)/STOMP_STRIKE,0,1);
  // A committed downward foot path, never a body pose setter.
  return {phase:'strike',point:mix(plan.lift,plan.endpoint,u),active:true};
 }
 return {phase:'recover',point:mix(plan.endpoint,plan.start,ease((age-STOMP_LIFT-STOMP_STRIKE)/STOMP_RECOVER)),active:false};
}
export function driveStomp(lab:RagdollLab,plan:StompPlan,age:number,strength:number,alive:(id:number)=>boolean):StompCommand|null{
 if(!validStompPlan(lab,plan,alive)||!stompSupport(lab,plan.support)||!Number.isFinite(age)||age<0||age>=STOMP_DURATION||!Number.isFinite(strength)||strength<=0)return null;
 const command=stompCommand(plan,age),pelvis=plan.pelvis.body,p=pelvis.translation(),q=pelvis.rotation();
 const side=plan.foot.def.name.startsWith('left')?-1:1,hip=add(p,rotate(v(side*.16,-.02,0),q));
 const ankle=add(command.point,rotate(v(0,.10,-.075),q)),delta=sub(ankle,hip);
 const axis=mul(delta,1/Math.max(.001,len(delta))),distance=clamp(len(delta),.34,.995),a=.55,b=.45;
 const along=(a*a-b*b+distance*distance)/(2*distance),forward=rotate(v(0,0,1),q);
 const perp=sub(forward,mul(axis,dot(forward,axis))),bend=mul(perp,1/Math.max(.01,len(perp)));
 const knee=add(hip,add(mul(axis,along),mul(bend,Math.sqrt(Math.max(0,a*a-along*along)))));
 const thigh=lab.get(plan.foot.def.name.replace('foot','thigh'),plan.attacker),shin=lab.get(plan.foot.def.name.replace('foot','shin'),plan.attacker);
 const drives:[Part,V,number][]=[[thigh,mix(hip,knee,.5),240],[shin,mix(knee,ankle,.5),210],[plan.foot,command.point,command.active?390:320]];
 const originVelocity=pelvis.linvel(),omega=pelvis.angvel(),scale=clamp(strength,0,1);
 for(const [part,goal,cap] of drives){
  const pos=part.body.translation(),r=sub(pos,p),spin=v(omega.y*r.z-omega.z*r.y,omega.z*r.x-omega.x*r.z,omega.x*r.y-omega.y*r.x);
  const relative=sub(part.body.linvel(),add(originVelocity,spin));
  const force=bound(sub(mul(sub(goal,pos),command.active?780:650),mul(relative,command.active?16:24)),cap*scale);
  const impulse=mul(force,FIXED_DT);
  part.body.applyImpulse(impulse,true);
  // Share the reciprocal load with the grounded core, as in the
  // locomotion support actuator. A virtual lever at the distant shoe
  // otherwise injects a large direct pitch torque into the pelvis.
  pelvis.applyImpulse(mul(impulse,-.75),true);
  lab.get('torso',plan.attacker).body.applyImpulse(mul(impulse,-.25),true);
 }
 return command;
}
// Capture before stepping the solver; only a descending foot qualifies.
export function stompClosingSpeed(plan:StompPlan,part:Part){
 const relative=sub(plan.foot.body.linvel(),part.body.linvel()),delta=sub(part.body.translation(),plan.foot.body.translation()),n=len(delta);
 return relative.y<-.65&&n>1e-6?Math.max(0,dot(relative,mul(delta,1/n))):0;
}
// Read actual post-solver contacts, not an overlap or distance hit.
// The existing match owns HP, per-move arbitration and recoil.
export function readStompContact(lab:RagdollLab,plan:StompPlan,part:Part,closingSpeed:number):StompContact|null{
 if(!validStompPlan(lab,plan,()=>true)||part.unit!==plan.victim||lab.units[plan.victim]?.get(part.def.name)!==part||!Number.isFinite(closingSpeed)||closingSpeed<.65)return null;
 let impulse=0;
 lab.world.contactPair(plan.foot.collider,part.collider,m=>{for(let k=0;k<m.numContacts();k++)impulse+=Math.max(0,m.contactImpulse(k));});
 return impulse>=.35?{part,impulse,speed:closingSpeed,direction:v(0,-1,0)}:null;
}

// Isolated move lifecycle: caller retains ordinary controller and HP authority.
// A scored move may finish recovery but never yield another scoring event.
export class GroundStompMove{
 private plan:StompPlan|null=null;
 private age=0;
 private cooldown=0;
 private scored=false;
 private armed=false;
 private ended=false;
 get active(){return this.plan!==null;}
 get foot(){return this.plan?.foot??null;}
 get remainingCooldown(){return this.cooldown;}
 advance(){
  this.cooldown=Math.max(0,this.cooldown-FIXED_DT);
  if(this.ended){this.plan=null;this.ended=false;this.armed=false;}
 }
 start(lab:RagdollLab,attacker:number,victim:number,alive:(id:number)=>boolean){
  if(this.plan||this.cooldown>0)return false;
  const plan=planStomp(lab,attacker,victim,alive);if(!plan)return false;
  this.plan=plan;this.age=0;this.scored=false;this.armed=false;this.ended=false;return true;
 }
 cancel(){
  if(this.plan)this.cooldown=Math.max(this.cooldown,STOMP_COOLDOWN);
  this.plan=null;this.armed=false;this.ended=false;
 }
 requestedFoot(lab:RagdollLab,alive:(id:number)=>boolean,held=false){
  const p=this.plan;if(!p)return null;
  if(held||!validStompPlan(lab,p,alive)||!stompSupport(lab,p.support)||!this.scored&&this.age<STOMP_LIFT+STOMP_STRIKE&&!stompTargetDown(lab,p)){this.cancel();return null;}
  return p.foot;
 }
 drive(lab:RagdollLab,accepted:Part|null,strength:number,alive:(id:number)=>boolean,held=false){
  this.armed=false;
  const foot=this.requestedFoot(lab,alive,held),p=this.plan;
  if(!p||!foot||accepted!==foot){this.cancel();return null;}
  const cmd=driveStomp(lab,p,this.age,strength,alive);
  if(!cmd){this.cancel();return null;}
  this.armed=cmd.active&&!this.scored;
  this.age+=FIXED_DT;
  if(this.age>=STOMP_DURATION){this.ended=true;this.cooldown=STOMP_COOLDOWN;}
  return cmd;
 }
 capture(lab:RagdollLab,alive:(id:number)=>boolean){
  const p=this.plan;if(!p||!this.armed||this.scored||!validStompPlan(lab,p,alive))return [];
  return Array.from(lab.units[p.victim].values(),part=>({part,speed:stompClosingSpeed(p,part)})).filter(x=>x.speed>=.65);
 }
 resolve(lab:RagdollLab,samples:readonly {part:Part;speed:number}[],alive:(id:number)=>boolean){
  const p=this.plan;if(!p||!this.armed||this.scored||!validStompPlan(lab,p,alive))return null;
  this.armed=false;
  let best:StompContact|null=null;
  for(const sample of samples){const hit=readStompContact(lab,p,sample.part,sample.speed);if(hit&&(!best||hit.impulse>best.impulse))best=hit;}
  if(best)this.scored=true;
  return best;
 }
}
