import {FIXED_DT} from './clock.ts';
import {add,sub,mul,v,rotate,type V,type Part,type RagdollLab} from './ragdoll.ts';
import type {ActiveRagdollController} from './active-ragdoll.ts';
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const len=(p:V)=>Math.hypot(p.x,p.y,p.z);
const bound=(p:V,max:number)=>{const n=len(p);return n>max?mul(p,max/n):p;};
const flat=(p:V)=>{const n=Math.hypot(p.x,p.z);return n>1e-6?v(p.x/n,0,p.z/n):v(0,0,1);};
const dot=(a:V,b:V)=>a.x*b.x+a.y*b.y+a.z*b.z;
export function impactDamage(impulse:number,closingSpeed:number,zone:string){
 if(!Number.isFinite(impulse)||!Number.isFinite(closingSpeed)||impulse<.35||closingSpeed<.65)return 0;
 const factor=zone==='head'?1.5:zone==='torso'?1:zone==='pelvis'?.8:.45;
 return clamp(((impulse-.35)*2.8+Math.max(0,closingSpeed-.65)*.85)*factor,0,40);
}
export type CombatAction='approach'|'guard'|'windup'|'strike'|'recover'|'block'|'dodge'|'counter'|'down';
type Fighter={hp:number;phase:number;side:number;striking:boolean;hit:boolean;cooldown:number;action:CombatAction;defense:number;defenseCooldown:number;counterWindow:number;countering:boolean;dodgeSign:number;seenThreat:number;serial:number;deadAge:number;targetId:number|null};
type Candidate={attacker:number;victim:number;hand:Part;part:Part;speed:number};
export class BoxingMatch{
 fighters:Fighter[]=[];hits=0;blocks=0;dodgeAttempts=0;blockAttempts=0;counters=0;defensiveReactions=0;lastDamage=0;lastImpulse=0;lastSpeed=0;lastZone='';winner:number|null=null;finished=false;private pending:Candidate[]=[];private lab:RagdollLab;
 private continuous:boolean;eliminations=0;
 constructor(lab:RagdollLab,continuous=false){this.lab=lab;this.continuous=continuous;for(let i=0;i<lab.units.length;i++)if(lab.units[i].size)this.addFighter(i);}
 addFighter(i:number){if(!this.lab.units[i]?.size)return;this.fighters[i]={hp:100,phase:i*.27,side:i%2,striking:false,hit:false,cooldown:0,action:'approach',defense:0,defenseCooldown:0,counterWindow:0,countering:false,dodgeSign:i%2?1:-1,seenThreat:-1,serial:0,deadAge:0,targetId:null};this.finished=false;this.winner=null;for(const f of this.fighters)if(f){f.targetId=null;f.seenThreat=-1;}}
 get living(){return this.fighters.reduce((n,f,i)=>n+(f&&this.alive(i)?1:0),0);}
 removeDefeated(held:number|null=null,delay=1.5){
  const removed:number[]=[];
  for(let i=0;i<this.fighters.length;i++){const f=this.fighters[i];if(f&&f.hp<=0&&f.deadAge>=delay&&held!==i&&this.lab.removeDummy(i)){removed.push(i);}}
  return removed;
 }
 get actions(){return this.fighters.filter((f,i)=>f&&this.alive(i)).map(f=>f.action);}
 lean(i:number):V|null{const f=this.fighters[i],t=this.target(i);if(!f||!t||f.action!=='dodge'||f.defense<=0)return null;const dir=flat(sub(t,this.lab.get('torso',i).body.translation()));return v(dir.z*f.dodgeSign*.30,0,-dir.x*f.dodgeSign*.30);}
 get health(){return Array.from({length:this.lab.units.length},(_,i)=>this.lab.units[i]?.size?(this.fighters[i]?.hp??100):-1);}
 alive(i:number){return !!this.lab.units[i]?.size&&(this.fighters[i]?.hp??0)>0;}
 opponent(i:number){if((this.finished&&!this.continuous)||!this.alive(i))return null;let best=Infinity,other:number|null=null;const p=this.lab.get('pelvis',i).body.translation();for(let j=0;j<this.fighters.length;j++){if(i===j||!this.alive(j))continue;const q=this.lab.get('pelvis',j).body.translation(),d=Math.hypot(q.x-p.x,q.z-p.z);if(d<best){best=d;other=j;}}return other;}
 target(i:number){const j=this.opponent(i);return j===null?null:this.lab.get('torso',j).body.translation();}
 goal(i:number):V|null{const t=this.target(i);if(!t)return null;const p=this.lab.get('pelvis',i).body.translation(),d=Math.hypot(t.x-p.x,t.z-p.z);
  if(!this.continuous)return d>1.0?v(t.x,0,t.z):null;
  // Actual backward steps at clinch range; body keeps facing the opponent.
  if(d<.82){const dir=flat(sub(t,p));const dest=add(p,mul(dir,-1.15));return v(clamp(dest.x,-10,10),0,clamp(dest.z,-10,10));}
  return d>1.16?v(t.x,0,t.z):null;
 }
 private pullHand(hand:Part,torso:Part,target:V,cap:number,kp:number,kd:number){
  const error=sub(target,hand.body.translation()),vel=sub(hand.body.linvel(),torso.body.linvel());
  const impulse=mul(bound(sub(mul(error,kp),mul(vel,kd)),cap),FIXED_DT);
  hand.body.applyImpulse(impulse,true);torso.body.applyImpulse(mul(impulse,-1),true);
 }
 beforeStep(controllers:ActiveRagdollController[],strength=1,held:number|null=null){
  this.pending=[];if(this.finished)return;
  // Read a common snapshot before issuing commands: neither fighter gets a
  // one-tick advantage from array order. A defense reacts to an approaching fist.
  const snapshot=this.fighters.map(f=>({...f}));
  for(let i=0;i<this.fighters.length;i++){
   const f=this.fighters[i];if(!f||!this.alive(i))continue;f.striking=false;f.cooldown=Math.max(0,f.cooldown-FIXED_DT);
   f.defenseCooldown=Math.max(0,f.defenseCooldown-FIXED_DT);f.counterWindow=Math.max(0,f.counterWindow-FIXED_DT);
   const j=this.opponent(i),c=controllers[i];
   if(j===null||!c||c.state!=='balancing'||held===i||c.tiltDegrees>55){f.action=j===null?'guard':'down';f.defense=0;f.phase=0;f.countering=false;continue;}
   const torso=this.lab.get('torso',i),p=torso.body.translation(),enemy=this.lab.get('torso',j),q=enemy.body.translation(),d=Math.hypot(q.x-p.x,q.z-p.z),dir=flat(sub(q,p));
   const facing=flat(rotate(v(0,0,1),torso.body.rotation()));
   if(d>1.38||dot(dir,facing)<.45){f.phase=i%2?-.23:0;f.defense=0;f.countering=false;f.action='approach';continue;}
   if(f.targetId!==j){f.targetId=j;f.seenThreat=-1;}
   // In FFA also defend against an attacker who is targeting this fighter.
   const attacking=this.continuous?snapshot.findIndex((a,k)=>a&&k!==i&&this.alive(k)&&a.targetId===i&&a.striking&&len(sub(this.lab.get(a.side?'right hand':'left hand',k).body.translation(),p))<1.2):-1;
   const threatId=attacking>=0?attacking:j,threat=snapshot[threatId],incoming=this.lab.get(threat.side?'right hand':'left hand',threatId);
   const incomingPos=incoming.body.translation(),toMe=sub(p,incomingPos),gap=len(toMe);
   const closing=gap>1e-6?dot(sub(incoming.body.linvel(),torso.body.linvel()),mul(toMe,1/gap)):0;
   // Alternate defense choices deterministically, with a reaction threshold and
   // refractory interval so two fighters cannot remain in permanent guard.
   const telegraph=threat.action==='windup'&&threat.phase>.105&&gap<1.25;
   const incomingStrike=threat.striking&&gap<1.20&&closing>.25;
   if(f.defense<=0&&f.defenseCooldown<=0&&!f.countering&&(telegraph||incomingStrike)&&(threat.serial+threatId*100000)!==f.seenThreat){
    f.seenThreat=threat.serial+threatId*100000;f.defense=.40;f.defenseCooldown=1.35;
    f.action=(threat.serial+i)%3===1?'dodge':'block';f.dodgeSign=dot(sub(incomingPos,p),v(dir.z,0,-dir.x))>0?-1:1;
    if(f.action==='dodge')this.dodgeAttempts++;else this.blockAttempts++;
    f.phase=0;f.hit=false;this.defensiveReactions++;
   }
   const right=v(dir.z,0,-dir.x);
   if(f.defense>0){
    const wasDodge=f.action==='dodge';
    // Guard is a moving physical hand target, not a damage immunity flag.
    for(const side of [-1,1]){
     const hand=this.lab.get(side<0?'left hand':'right hand',i);
     const predicted=add(incomingPos,mul(incoming.body.linvel(),.055));
     const height=clamp(predicted.y-p.y,.08,.52);
     const lateral=clamp(dot(sub(predicted,p),right),-.16,.16);
     const guard=add(p,add(mul(dir,wasDodge?.29:.46),add(mul(right,side*.13+lateral*.60),v(0,height,0))));
     this.pullHand(hand,torso,guard,wasDodge?155*strength:300*strength,560,21);
    }
    f.defense=Math.max(0,f.defense-FIXED_DT);
    if(f.defense===0){
     f.counterWindow=.50;f.action='recover';
    }
    continue;
   }
   if(f.counterWindow>0&&!f.countering&&f.phase<.19){f.phase=.19;f.countering=true;f.hit=false;f.serial++;f.counterWindow=0;this.counters++;}
   f.phase+=FIXED_DT;
   if(f.phase>=.78){f.phase-=.78;f.side=1-f.side;f.hit=false;f.countering=false;f.serial++;}
   const striking=f.phase>=.19&&f.phase<(this.continuous?.42:.48)&&(!this.continuous||d>=.72);
   f.action=striking?(f.countering?'counter':'strike'):f.phase<.19?'windup':'recover';
   const hand=this.lab.get(f.side?'right hand':'left hand',i);
   const other=this.lab.get(f.side?'left hand':'right hand',i);
   const side=f.side?1:-1;
   const guard=add(p,add(mul(dir,.39),add(mul(right,-side*.25),v(0,.15,0))));
   this.pullHand(other,torso,guard,105*strength,220,16);
   const aimHead=(Math.floor((i+f.side+this.hits)/3)%3===1);
   const aim=aimHead?this.lab.get('head',j):enemy;
   const target=striking?add(aim.body.translation(),mul(dir,this.continuous?.025:.13)):add(p,add(mul(dir,f.phase<.19?.04:.36),add(mul(right,side*.30),v(0,.11,0))));
   this.pullHand(hand,torso,target,(striking?360:145)*strength,striking?700:300,striking?11:19);
   f.striking=striking;
   if(!striking||f.hit||f.cooldown>0)continue;
   for(const victim of (this.continuous?this.fighters.map((_,k)=>k).filter(k=>k!==i&&this.alive(k)):[j]))for(const name of ['head','torso','pelvis','left upper arm','right upper arm','left forearm','right forearm','left hand','right hand']){
    const part=this.lab.get(name,victim),delta=sub(part.body.translation(),hand.body.translation()),n=len(delta);
    if(n>1.15)continue;
    const rel=sub(hand.body.linvel(),part.body.linvel());
    const speed=n>1e-6?Math.max(0,dot(rel,mul(delta,1/n))):len(rel);
    this.pending.push({attacker:i,victim,hand,part,speed});
   }
  }
 }
 afterStep(){
  if(this.continuous){for(let i=0;i<this.fighters.length;i++){const f=this.fighters[i];if(!f||!this.lab.units[i]?.size)continue;if(f.hp>0&&this.lab.get('pelvis',i).body.translation().y< -3){f.hp=0;f.action='down';this.eliminations++;}if(f.hp<=0)f.deadAge+=FIXED_DT;}}
  if(this.finished)return;
  const best=new Map<number,{victim:number;damage:number;impulse:number;speed:number;zone:string}>();
  for(const a of this.pending){
   let impulse=0;
   this.lab.world.contactPair(a.hand.collider,a.part.collider,m=>{for(let k=0;k<m.numContacts();k++)impulse+=Math.max(0,m.contactImpulse(k));});
   const damage=impactDamage(impulse,a.speed,a.part.def.name);
   if(damage>(best.get(a.attacker)?.damage??0))best.set(a.attacker,{victim:a.victim,damage,impulse,speed:a.speed,zone:a.part.def.name});
  }
  for(const [i,h] of best){
   const f=this.fighters[i],victim=this.fighters[h.victim];
   if(victim.action==='block'&&/hand|forearm|upper arm/.test(h.zone))this.blocks++;
   const previousHp=victim.hp;victim.hp=Math.max(0,victim.hp-h.damage);if(previousHp>0&&victim.hp===0){this.eliminations++;victim.action='down';victim.deadAge=0;}f.hit=true;f.cooldown=.25;this.hits++;
   this.lastDamage=h.damage;this.lastImpulse=h.impulse;this.lastSpeed=h.speed;this.lastZone=h.zone;
  }
  const survivors=this.fighters.map((f,i)=>f&&this.alive(i)?i:-1).filter(i=>i>=0);
  if(this.fighters.length>=2&&survivors.length<=1){this.finished=true;this.winner=survivors[0]??null;}
  this.pending=[];
 }
}
