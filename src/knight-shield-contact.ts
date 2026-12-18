// A real solver-contact gate for the Knight's timed shield defense.
// Match code must supply only a validated living enemy's active strike and
// an open parry window; this module never awards damage or a parry by itself.
import type RAPIER from '@dimforge/rapier3d-compat';
import {add,sub,mul,v,rotate,type V} from './ragdoll.ts';
type World=RAPIER.World;
type Motion={position:V;rotation:{x:number;y:number;z:number;w:number};com:V;velocity:V;omega:V};
const dot=(a:V,b:V)=>a.x*b.x+a.y*b.y+a.z*b.z;
const cross=(a:V,b:V)=>v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
function capture(c:RAPIER.Collider):Motion{
 const b=c.parent(),position=c.translation();
 return {position,rotation:c.rotation(),com:b?.worldCom()??position,velocity:b?.linvel()??v(0,0,0),omega:b?.angvel()??v(0,0,0)};
}
const velocityAt=(m:Motion,p:V)=>add(m.velocity,cross(m.omega,sub(p,m.com)));
export type ShieldContactFrame={world:World;shield:RAPIER.Collider;source:RAPIER.Collider;tick:number;plate:Motion;strike:Motion};
export type ShieldContact={point:V;normal:V;impulse:number;closingSpeed:number;incomingSpeed:number;frontDot:number};
export function captureShieldContact(world:World,shield:RAPIER.Collider,source:RAPIER.Collider,tick:number,windowOpen:boolean):ShieldContactFrame|null{
 if(!windowOpen||shield===source||!Number.isSafeInteger(tick)||tick<0)return null;
 const a=shield.parent(),b=source.parent();
 if(!a||!b||a.handle===b.handle||!b.isDynamic())return null;
 return {world,shield,source,tick,plate:capture(shield),strike:capture(source)};
}
export function readShieldContact(world:World,frame:ShieldContactFrame,tick:number,mode:'parry'|'shove'='parry'):ShieldContact|null{
 if(world!==frame.world||tick!==frame.tick+1)return null;
 // Only the actual outer plate collider is supplied, not the grip.
 // +Z is the approved shield's local outward face.
 const front=rotate(v(0,0,1),frame.plate.rotation);
 let best:ShieldContact|null=null;
 world.contactPair(frame.shield,frame.source,(m,flipped)=>{
  const normal=flipped?mul(m.normal(),-1):m.normal(),frontDot=dot(normal,front);
  if(frontDot<.55)return;
  for(let k=0;k<m.numContacts();k++){
   const impulse=m.contactImpulse(k);if(!Number.isFinite(impulse)||impulse<(mode==='parry'?.35:1.6))continue;
   const la=flipped?m.localContactPoint2(k):m.localContactPoint1(k);
   const lb=flipped?m.localContactPoint1(k):m.localContactPoint2(k);
   // Rear surface / grip contact must not award a frontal parry.
   if(!la||!lb||la.z<.13)continue;
   const pa=add(frame.plate.position,rotate(la,frame.plate.rotation));
   const pb=add(frame.strike.position,rotate(lb,frame.strike.rotation));
   const va=velocityAt(frame.plate,pa),vb=velocityAt(frame.strike,pb);
   const closingSpeed=dot(sub(va,vb),normal),incomingSpeed=mode==='parry'?-dot(vb,front):dot(va,front);
   if(!Number.isFinite(closingSpeed)||!Number.isFinite(incomingSpeed)||closingSpeed<(mode==='parry'?.65:1.10)||incomingSpeed<(mode==='parry'?.45:.85))continue;
   // Strongest qualifying manifold point only, never sum repeated contacts
   // into multiple rewards. Match owns per-strike arbitration across ticks.
   if(!best||impulse>best.impulse)best={point:add(frame.shield.translation(),rotate(la,frame.shield.rotation())),normal,impulse,closingSpeed,incomingSpeed,frontDot};
  }
 });
 return best;
}
