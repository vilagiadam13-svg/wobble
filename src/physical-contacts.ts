import type RAPIER from '@dimforge/rapier3d-compat';
import {add,sub,mul,v,rotate,type V,type RagdollLab,type Part} from './ragdoll.ts';
import type {ThunderBat} from './thunder-bat.ts';
import type {SpringFist} from './spring-fist.ts';
const dot=(a:V,b:V)=>a.x*b.x+a.y*b.y+a.z*b.z;
const cross=(a:V,b:V)=>v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
const len=(a:V)=>Math.hypot(a.x,a.y,a.z);
const unit=(a:V)=>len(a)>1e-6?mul(a,1/len(a)):v(0,1,0);
type ObjectInfo={collider:RAPIER.Collider;body:RAPIER.RigidBody|null;part?:Part;bat?:ThunderBat;fist?:SpringFist;barrel?:boolean;glove?:boolean;pos:V;com:V;vel:V;omega:V;rot:{x:number;y:number;z:number;w:number}};
export type PhysicalImpact={part:Part;impulse:number;speed:number;direction:V;damage:number;bat?:ThunderBat;fist?:SpringFist;key:string};
export function collisionDamage(impulse:number,speed:number,zone:string){
 if(!Number.isFinite(impulse)||!Number.isFinite(speed)||speed<2.4||impulse<2)return 0;
 const zoneFactor=zone==='head'?1.5:zone==='torso'?1:zone==='pelvis'?.8:.45;
 return Math.min(42,Math.max(0,(impulse-2)*.34+(speed-2.4)*1.25)*zoneFactor);
}
export class PhysicalContacts{
 private entries=new Map<number,ObjectInfo>();
 private cooling=new Map<string,number>();private tick=0;
 private groundMotion=new Map<number,{down:number;torsoDown:number;upright:number}>();
 capture(lab:RagdollLab){
  this.tick++;for(const [k,t] of this.cooling)if(t<=this.tick)this.cooling.delete(k);
  this.entries.clear();this.groundMotion.clear();
  for(const [i,parts] of lab.units.entries()){const pelvis=parts.get('pelvis'),torso=parts.get('torso');if(pelvis&&torso)this.groundMotion.set(i,{down:-pelvis.body.linvel().y,torsoDown:-torso.body.linvel().y,upright:rotate(v(0,1,0),torso.body.rotation()).y});}
  const addEntry=(collider:RAPIER.Collider,body:RAPIER.RigidBody|null,extra:Partial<ObjectInfo>={})=>{
   this.entries.set(collider.handle,{collider,body,pos:collider.translation(),com:body?.worldCom()??collider.translation(),vel:body?.linvel()??v(0,0,0),omega:body?.angvel()??v(0,0,0),rot:collider.rotation(),...extra});
  };
  if(lab.ground)addEntry(lab.ground,null);
  for(const p of lab.parts)addEntry(p.collider,p.body,{part:p});
  for(const p of lab.props)addEntry(p.collider,p.body);
  for(const w of lab.weapons.values()){addEntry(w.collider,w.body,{bat:w,barrel:true});addEntry(w.handleCollider,w.body);}
  for(const w of lab.fists.values()){addEntry(w.housingCollider,w.body);addEntry(w.collider,w.glove,{fist:w,glove:true});}
 }
 read(lab:RagdollLab):PhysicalImpact[]{
  const results:PhysicalImpact[]=[];
  for(const a of this.entries.values()){
   if(!a.part)continue;
   lab.world.contactPairsWith(a.collider,col=>{
    const b=this.entries.get(col.handle);if(!b||a.body===b.body)return;
    // Internal rig contacts are joint/pose corrections, not external impacts.
    if(b.part?.unit===a.part!.unit)return;
    if(!b.body){
     const motion=this.groundMotion.get(a.part!.unit);if(!motion)return;
     // A fast-moving foot during active balance is not a falling body.
     // Use descent of the central mass, or a tumbling upper body, as well.
     const fall=motion.down>2.6||motion.torsoDown>2.6&&motion.upright<.72;
     if(!fall||a.vel.y> -3.2)return;
    }
    if(b.bat?.joint&&b.bat.owner===a.part!.unit||b.fist?.joint&&b.fist.owner===a.part!.unit)return;
    const source=b.part?'unit:'+b.part.unit:b.bat?'bat:'+b.bat.owner:b.fist?'fist:'+b.fist.owner:'object:'+b.collider.handle;
    const key=a.part!.unit+'/'+source;if(this.cooling.has(key))return;
    let impulse=0,speed=0,direction=v(0,1,0);
    lab.world.contactPair(a.collider,b.collider,(m,flipped)=>{
     const n=m.normal(),normal=flipped?mul(n,-1):n;
     for(let k=0;k<m.numContacts();k++){
      const j=Math.max(0,m.contactImpulse(k));if(j<=0)continue;impulse+=j;
      // Use the pre-solver velocities, including rotational tip velocity.
      const pa=m.localContactPoint1(k),pb=m.localContactPoint2(k);
      const la=flipped?pb:pa,lb=flipped?pa:pb;
      const pointA=la?add(a.pos,rotate(la,a.rot)):a.pos;
      const pointB=lb?add(b.pos,rotate(lb,b.rot)):b.pos;
      const va=add(a.vel,cross(a.omega,sub(pointA,a.com))),vb=add(b.vel,cross(b.omega,sub(pointB,b.com)));
      const rel=sub(va,vb),closing=Math.max(0,dot(rel,normal));
      if(closing>speed){speed=closing;direction=mul(normal,-1);}
     }
    });
    if(!b.body)speed=Math.min(speed,Math.max(0,-a.vel.y));
    const damage=collisionDamage(impulse,speed,a.part!.def.name);
    const electric=b.barrel&&b.bat?.charged&&impulse>=.65&&speed>=.8;
    if(damage>0||electric)results.push({part:a.part!,impulse,speed,direction,damage,bat:b.barrel?b.bat:undefined,fist:b.glove?b.fist:undefined,key});
   });
  }
  return results;
 }
 consume(key:string){this.cooling.set(key,this.tick+12);}
}
