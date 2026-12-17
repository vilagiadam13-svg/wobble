import type RAPIER from '@dimforge/rapier3d-compat';
import {add,sub,mul,rotate,inv,mulQ,v,snapshot,type V,type Q,type RagdollLab,type Part} from './ragdoll.ts';
import {ThunderBat,GRIP_ROTATION} from './thunder-bat.ts';
import {SpringFist} from './spring-fist.ts';
type Weapon=ThunderBat|SpringFist;
const norm=(a:V)=>Math.hypot(a.x,a.y,a.z);
const cross=(a:V,b:V)=>v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
export const PICKUP_GRIP_RADIUS=.42;
function blendQ(a:Q,b:Q,t:number):Q{
 const s=a.x*b.x+a.y*b.y+a.z*b.z+a.w*b.w<0?-1:1;
 const q={x:a.x*(1-t)+b.x*t*s,y:a.y*(1-t)+b.y*t*s,z:a.z*(1-t)+b.z*t*s,w:a.w*(1-t)+b.w*t*s};
 const n=Math.hypot(q.x,q.y,q.z,q.w);return {x:q.x/n,y:q.y/n,z:q.z/n,w:q.w/n};
}
export function pickupSupport(lab:RagdollLab,p:V){return lab.supportHeight(p.x,p.z,p.y+.10);}
export function canApproachPickup(lab:RagdollLab,hand:Part,w:Weapon){
 if(w.joint||w instanceof SpringFist&&(w.age>0||w.extension>.12))return false;
 const a=hand.body.translation(),b=w.body.translation();
 return norm(sub(a,b))<=PICKUP_GRIP_RADIUS&&norm(sub(hand.body.linvel(),w.body.linvel()))<=2.5&&norm(w.body.linvel())<1.6&&norm(w.body.angvel())<10;
}
// Check actual collider shapes at interpolated poses, including the fist
// rail's second body. The object can leave an existing shallow floor
// contact, but must not cross a new obstacle or finish inside any solid.
// Only the intended palm and fist housing's own mount are exempt. No world mutation on reject.
export function assistPickup(lab:RagdollLab,w:Weapon,hand:Part,diagnose?:(reason:string,detail?:unknown)=>void){
 if(!canApproachPickup(lab,hand,w)){diagnose?.('motion');return false;}
 const from=snapshot(w.body),to={p:hand.body.translation(),q:w instanceof ThunderBat?mulQ(hand.body.rotation(),GRIP_ROTATION):hand.body.rotation()};
 const bodies=w instanceof SpringFist?[w.body,w.glove]:[w.body];
 const shapes=(w instanceof ThunderBat?[w.collider,w.handleCollider]:[w.housingCollider,w.collider]).map(c=>({
  c,local:rotate(sub(c.translation(),from.p),inv(from.q)),rotation:mulQ(inv(from.q),c.rotation())
 }));
 const obstacles:RAPIER.Collider[]=[];
 lab.world.forEachCollider(c=>{if(c.isEnabled()&&!c.isSensor()&&c.handle!==hand.collider.handle&&!bodies.some(b=>b.handle===c.parent()?.handle))obstacles.push(c);});
 const receivingForearm=hand.unit<12&&w instanceof SpringFist?lab.get('right forearm',hand.unit).collider:null;
 const sourceAxis=rotate(v(0,1,0),from.q);
 const align=cross(sourceAxis,v(0,1,0)),alignW=1+sourceAxis.y,alignNorm=Math.hypot(align.x,align.y,align.z,alignW);
 const upQ=mulQ(alignNorm>1e-5?{x:align.x/alignNorm,y:align.y/alignNorm,z:align.z/alignNorm,w:alignW/alignNorm}:{x:1,y:0,z:0,w:0},from.q);
 const pathClear=(lift:number,overhead=false)=>{for(const shape of shapes)for(const obstacle of obstacles){
  // The fist housing's intended mounting envelope overlaps the receiving
  // forearm, which the factory-equipped collision mask excludes. No
  // exemption for the moving glove or any other body/solid.
  if(w instanceof SpringFist&&shape.c===w.housingCollider&&obstacle.handle===receivingForearm?.handle)continue;
  // Compare exact narrow-phase contacts, not guessed object bounds.
  const initial=obstacle.contactShape(shape.c.shape,shape.c.translation(),shape.c.rotation(),0);
  const oldDepth=Math.max(0,-(initial?.distance??0));
  const steps=overhead?24:8;
  for(let i=1;i<=steps;i++){
   const t=i/steps,q=overhead?(t<=.5?blendQ(from.q,upQ,t*2):blendQ(upQ,to.q,(t-.5)*2)):blendQ(from.q,to.q,t),p=add(add(add(mul(from.p,1-t),mul(to.p,t)),v(0,lift*Math.sin(Math.PI*t),0)),rotate(shape.local,q)),r=mulQ(q,shape.rotation);
   const hit=obstacle.contactShape(shape.c.shape,p,r,0);
   if(hit&&hit.distance< -(i===steps?.012:Math.max(.018,oldDepth+.006))){
    const owner=lab.parts.find(p=>p.collider.handle===obstacle.handle);
    diagnose?.((i===steps?'destination:':'sweep:')+(owner?.def.name??(obstacle===lab.ground?'ground':'solid')),{
     lift,step:i,oldDepth,depth:-hit.distance,point:p,from:from.p,to:to.p,
     fromAxis:rotate(v(0,1,0),from.q),toAxis:rotate(v(0,1,0),to.q),
     shape:shape.c===w.collider?'distal':'housing/handle',terrain:lab.supportHeight(p.x,p.z,p.y+.10)
    });
    return false;
   }
  }
 }return true;};
 // Some naturally grounded long items need to lift out of their current
 // resting contact before turning. A small upward arc is still tested
 // against all real solid geometry; never accept an obstructed final pose.
 // The shortest quaternion arc can drive a long barrel downward when
 // its source and receiving directions oppose. Try the upper hemisphere
 // instead, with exact contact checks throughout and the same final pose.
 if(!pathClear(0)&&!pathClear(.14)&&!(w instanceof ThunderBat&&lab.arena==='timber'&&pathClear(.22,true)))return false;
 const omega=hand.body.angvel(),linear=hand.body.linvel(),handCom=hand.body.worldCom();
 for(const body of bodies){
  const old=snapshot(body),local=rotate(sub(old.p,from.p),inv(from.q)),q=mulQ(to.q,mulQ(inv(from.q),old.q)),p=add(to.p,rotate(local,to.q));
  body.setTranslation(p,true);body.setRotation(q,true);
  body.setLinvel(add(linear,cross(omega,sub(body.worldCom(),handCom))),true);body.setAngvel(omega,true);
 }
 lab.world.propagateModifiedBodyPositionsToColliders();
 w.previous=w.current=snapshot(w.body);
 if(w instanceof SpringFist)w.glovePrevious=w.gloveCurrent=snapshot(w.glove);
 return true;
}
