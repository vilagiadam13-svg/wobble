import {FIXED_DT} from './clock.ts';
import {add,sub,rotate,v,type Pose} from './ragdoll.ts';

const EDGE_CENTER=v(0,.63,0);
// Sound describes the blade moving through the air, not a hit. It
// follows actual solved motion, including a fast committed miss.
export function solvedSwordMotion(previous:Pose,current:Pose){
 const a=add(previous.p,rotate(EDGE_CENTER,previous.q)),b=add(current.p,rotate(EDGE_CENTER,current.q));
 const d=sub(b,a),distance=Math.hypot(d.x,d.y,d.z);
 if(!Number.isFinite(distance)||distance<.044||distance>.34)return null;
 return {point:b,speed:distance/FIXED_DT};
}
