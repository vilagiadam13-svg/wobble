import * as THREE from 'three';
import {MAX_BOW_ARROWS,type Arrow} from './bowman.ts';

const LENGTH=.46,EDGE=.028;
// Pure presentation. Only previously travelled, unobstructed tip
// segments are used. A stopped shaft gets no fake extra travel.
export class BowFlightStreaks{
 readonly mesh:THREE.LineSegments;
 private readonly positions=new THREE.BufferAttribute(new Float32Array(MAX_BOW_ARROWS*12),3).setUsage(THREE.DynamicDrawUsage);
 private count=0;
 constructor(){
  const g=new THREE.BufferGeometry();g.setAttribute('position',this.positions);
  const c=new Float32Array(MAX_BOW_ARROWS*12);
  for(let i=0;i<MAX_BOW_ARROWS;i++)c.set([.10,.062,.025,.75,.49,.20,.10,.062,.025,.75,.49,.20],i*12);
  g.setAttribute('color',new THREE.BufferAttribute(c,3));
  this.mesh=new THREE.LineSegments(g,new THREE.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.67,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false}));
  this.mesh.name='bow-flight-streaks';this.mesh.frustumCulled=false;this.mesh.renderOrder=6;
  this.clear();
 }
 clear(){this.count=0;this.mesh.visible=false;this.mesh.geometry.setDrawRange(0,0);}
 sync(arrows:readonly Arrow[]){
  let n=0,dirty=false;
  const values=this.positions.array;
  for(const arrow of arrows){
   const a=arrow.flightFrom,b=arrow.point;if(arrow.stuck||!a)continue;
   const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,length=Math.hypot(dx,dy,dz);
   if(!Number.isFinite(length)||length<.06)continue;
   const trim=Math.max(0,1-LENGTH/length);
   const fromX=a.x+dx*trim,fromY=a.y+dy*trim,fromZ=a.z+dz*trim;
   // The center line would be hidden inside the arrow shaft. Put
   // two fine glints along its edges, near the width of the tip.
   const ux=dx/length,uy=dy/length,uz=dz/length;
   const side=Math.hypot(ux,uz),sx=side>.05?-ux*uy/side:1,sy=side>.05?side:0,sz=side>.05?-uz*uy/side:0;
   for(let i=0;i<2;i++){
    const edge=i===0?EDGE:-EDGE,x=sx*edge,y=sy*edge,z=sz*edge,j=n*12+i*6;
    const ax=Math.fround(fromX+x),ay=Math.fround(fromY+y),az=Math.fround(fromZ+z);
    const bx=Math.fround(b.x+x),by=Math.fround(b.y+y),bz=Math.fround(b.z+z);
    if(n>=this.count||values[j]!==ax||values[j+1]!==ay||values[j+2]!==az||values[j+3]!==bx||values[j+4]!==by||values[j+5]!==bz){
     this.positions.setXYZ(n*4+i*2,ax,ay,az);this.positions.setXYZ(n*4+i*2+1,bx,by,bz);dirty=true;
    }
   }
   if(++n===MAX_BOW_ARROWS)break;
  }
  this.count=n;this.mesh.visible=n>0;this.mesh.geometry.setDrawRange(0,n*4);
  if(dirty){this.positions.clearUpdateRanges();this.positions.addUpdateRange(0,n*12);this.positions.needsUpdate=true;}
 }
}
