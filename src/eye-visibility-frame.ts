import type {Camera} from 'three';

// Rendering can continue while gameplay is paused. The eye batches
// need a visibility pass only when their pose revision or the exact
// view/projection changes. Do not round camera or pose movement.
export class EyeVisibilityFrame{
 private revision=-1;
 private layers=-1;
 private coordinates=-1;
 private readonly previous=new Float64Array(32);
 invalidate(){this.revision=-1;}
 changed(camera:Camera,revision:number){
  const a=camera.projectionMatrix.elements,b=camera.matrixWorldInverse.elements;
  if(this.revision===revision&&this.layers===camera.layers.mask&&this.coordinates===camera.coordinateSystem){
   let same=true;
   for(let i=0;i<16;i++)if(this.previous[i]!==a[i]||this.previous[16+i]!==b[i]){same=false;break;}
   if(same)return false;
  }
  this.revision=revision;this.layers=camera.layers.mask;this.coordinates=camera.coordinateSystem;
  this.previous.set(a,0);this.previous.set(b,16);return true;
 }
}
