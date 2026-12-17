import type {InstancedBufferAttribute} from 'three';

// Three uploads the complete allocation when no update range is supplied.
// The renderer rewrites every active instance, never reads the inactive
// tail, and may sync several times before a render. Replace pending ranges
// with the latest exact active prefix; do not resize/reallocate buffers.
export function markActiveInstances(attribute:InstancedBufferAttribute,count:number){
 if(!Number.isInteger(count)||count<0||count>attribute.count)throw RangeError('Invalid active instance count');
 attribute.clearUpdateRanges();
 if(count===0)return;
 attribute.addUpdateRange(0,count*attribute.itemSize);
 attribute.needsUpdate=true;
}
