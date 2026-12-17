import {add,sub,mul,rotate,inv,mulQ,v,type V,type Part} from './ragdoll.ts';

const norm=(a:V)=>Math.hypot(a.x,a.y,a.z);
const finite=(a:V)=>[a.x,a.y,a.z].every(Number.isFinite);
const bound=(a:V,n:number)=>{const d=norm(a);return d>n?mul(a,n/d):a;};
const cross=(a:V,b:V)=>v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
const clamp=(x:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,x));

export type PunchReaction={linear:V;angular:V;targetDeltaOmega:V};

/**
 * Extra arcade recoil for one already-scored physical unarmed contact.
 * Caller must supply the actual solver contact point and retain existing
 * hit arbitration, damage, guarding and death logic. Never call on windup
 * or proximity alone. This helper has no HP or controller side effects.
 */
export function applyPunchReaction(parts:readonly Part[],hit:Part,point:V,direction:V,normalImpulse:number,damage:number,killed=false):PunchReaction|null{
 if(!parts.includes(hit)||!hit.body.isDynamic()||!finite(point)||!finite(direction)||!Number.isFinite(normalImpulse)||!Number.isFinite(damage)||normalImpulse<=0||damage<=0||(!killed&&(normalImpulse<1.8||damage<7)))return null;
 const dynamic=parts.filter(p=>p.body.isDynamic());
 const mass=dynamic.reduce((n,p)=>n+p.body.mass(),0);
 if(!Number.isFinite(mass)||mass<=0||dynamic.some(p=>!Number.isFinite(p.body.mass())||p.body.mass()<=0))return null;
 const directionLength=norm(direction);if(directionLength<1e-6)return null;
 const incoming=mul(direction,1/directionLength);
 // Stronger than the old punch cap, but not a weapon-class launch.
 const total=clamp((12+normalImpulse*3.1+damage*1.45)*1.18*(killed?1.12:1),0,150);
 const linear=mul(bound(v(incoming.x,incoming.y*.55+.20,incoming.z),1),total);
 // Distribute most recoil coherently to avoid large wrist/neck/ankle gaps.
 const local=mul(linear,.12);
 for(const p of dynamic)p.body.applyImpulse(mul(linear,.88*p.body.mass()/mass),true);
 hit.body.applyImpulse(local,true);
 // Use the real contact lever, never an invented head twist. Clamp the
 // lever and the inertia-normalized angular delta before application.
 const lever=bound(sub(point,hit.body.worldCom()),.35),raw=cross(lever,local);
 const frame=mulQ(hit.body.rotation(),hit.body.principalInertiaLocalFrame()),localRaw=rotate(raw,inv(frame)),I=hit.body.principalInertia();
 const safe=(n:number,i:number)=>i>1e-8&&Number.isFinite(i)?n/i:0;
 const delta=bound(v(safe(localRaw.x,I.x),safe(localRaw.y,I.y),safe(localRaw.z,I.z)),hit.def.name==='head'?5.5:4.5);
 const angular=rotate(v(delta.x*I.x,delta.y*I.y,delta.z*I.z),frame);
 if(finite(angular)&&norm(angular)>1e-8)hit.body.applyTorqueImpulse(angular,true);
 return {linear,angular,targetDeltaOmega:rotate(delta,frame)};
}
