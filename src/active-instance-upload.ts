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

// A matrix row that already equals the stored Float32 representation does
// not need a CPU write or GPU upload. Keep a single contiguous dirty span
// per sync (cheap on moving crowds), including unrendered earlier syncs.
type Span={first:number;end:number};
const pending=new WeakMap<InstancedBufferAttribute,Span>();
export function writeChangedMatrix(attribute:InstancedBufferAttribute,row:number,values:readonly number[]){
 const start=row*16,array=attribute.array;
 let changed=false;
 for(let k=0;k<16;k++)if(!Object.is(array[start+k],Math.fround(values[k]))){changed=true;break;}
 if(!changed)return false;
 array.set(values,start);
 const span=pending.get(attribute);
 if(span){span.first=Math.min(span.first,start);span.end=Math.max(span.end,start+16);}
 else pending.set(attribute,{first:start,end:start+16});
 return true;
}
export function flushChangedMatrices(attribute:InstancedBufferAttribute){
 const span=pending.get(attribute);if(!span)return false;
 // WebGLAttributes clears these after an actual sub-upload. Until then,
 // preserve prior writes even if the mesh shrinks or sync is repeated.
 for(const range of attribute.updateRanges){
  span.first=Math.min(span.first,range.start);span.end=Math.max(span.end,range.start+range.count);
 }
 attribute.clearUpdateRanges();attribute.addUpdateRange(span.first,span.end-span.first);
 attribute.needsUpdate=true;pending.delete(attribute);return true;
}
