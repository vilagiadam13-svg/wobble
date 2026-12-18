import {add,sub,rotate,inv,v,type V,type Q} from './ragdoll.ts';

// Normal shots still originate at the real left grip. On the wrong side
// of the torso, use the same forward hand anchor for release, clearance
// and rendering, so a tangled arm cannot fire through its own jerkin.
export function bowFiringAnchor(physical:V,torso:V,orientation:Q):V{
 const local=rotate(sub(physical,torso),inv(orientation));
 const badDepth=(-.10-local.z)/.32;
 const hanging=Math.min((-.32-local.y)/.18,(.39-local.z)/.245);
 const w=Math.min(1,Math.max(0,badDepth,hanging));
 if(w<=0)return physical;
 const s=w*w*(3-2*w);
 return add(torso,rotate(v(local.x+(-.305-local.x)*s,local.y+(.01-local.y)*s,local.z+(.67-local.z)*s),orientation));
}
