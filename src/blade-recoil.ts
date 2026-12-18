import {applyPunchReaction} from './punch-reaction.ts';
import {mul,v,type Part,type V} from './ragdoll.ts';

// A verified exposed sword contact can tip the upper body away from the
// same incoming line. The paired impulses change posture, not total
// linear momentum; the scored HP, recoil cap and solved contacts stay put.
export function applyBladeRecoil(parts:readonly Part[],hit:Part,point:V,direction:V,normalImpulse:number,damage:number,killed=false){
 const recoil=applyPunchReaction(parts,hit,point,direction,normalImpulse,damage,killed);
 if(!recoil)return null;
 const torso=parts.find(p=>p.def.name==='torso'&&p.body.isDynamic()),hip=parts.find(p=>p.def.name==='pelvis'&&p.body.isDynamic());
 const len=Math.hypot(direction.x,direction.z);
 if(!torso||!hip||len<1e-5||damage<11)return {...recoil,tip:0};
 const mid=hip.body.worldCom(),t=torso.body.worldCom();
 const height=Math.max(.31,Math.min(1.0,(point.y-mid.y)/Math.max(.32,t.y-mid.y)));
 const magnitude=Math.min(9.4,Math.max(0,.27*(damage-9)+.46*(normalImpulse-1.8)))*height;
 const lean=mul(v(direction.x/len,0,direction.z/len),magnitude);
 torso.body.applyImpulse(lean,true);hip.body.applyImpulse(mul(lean,-1),true);
 return {...recoil,tip:magnitude};
}
