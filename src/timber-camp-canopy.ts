import * as THREE from 'three';
import type {V} from './ragdoll.ts';

const X=[-2.08,-1.96,-1.85,-1.32,-.69,0,.70,1.30,1.85,1.96,2.08];
const Z=[-1.54,-1.45,-1.26,-1.06,-.68,-.32,-.08,0,.08,.32,.68,1.06,1.26,1.45,1.54];
const cloth=new THREE.Color(0xa34b41),edge=new THREE.Color(0x74312e),thread=new THREE.Color(0xe4cfa8);
const base=(x:number,z:number)=>{
 const d=Math.abs(z),between=1-Math.min(1,Math.abs(x)/1.85)**2;
 // Keep the fabric on the original ridge and eaves. Slack exists only
 // between the rafters; a small loose hem extends beyond the eave.
 const slack=between*.075*Math.sin(Math.PI*Math.min(1,d/1.35));
 const fold=.021*between*Math.sin(5.2*x+.4*d)*Math.sin(Math.PI*Math.min(1,d/1.35));
 const hem=Math.max(0,d-1.37)*(.22+.16*(.5+.5*Math.cos(x*5.7)));
 const free=3.214-d*.315-slack+fold-hem;
 // The cloth bends over the actual timber thickness, including the
 // corners of the square ridge and eaves rather than just their axes.
 if(d<=.08)return Math.max(free,3.211);
 if(d>=1.26&&d<=1.45)return Math.max(free,2.786);
 return free;
};
function segment(value:number,knots:readonly number[]){
 for(let i=0;i<knots.length-2;i++)if(value<=knots[i+1])return i;
 return knots.length-2;
}
export function campCanopyHeight(x:number,z:number){
 const i=segment(x,X),j=segment(z,Z),a=X[i],b=X[i+1],c=Z[j],d=Z[j+1];
 const u=THREE.MathUtils.clamp((x-a)/(b-a),0,1),v=THREE.MathUtils.clamp((z-c)/(d-c),0,1);
 return u+v<=1?(1-u-v)*base(a,c)+u*base(b,c)+v*base(a,d)
  :(u+v-1)*base(b,d)+(1-v)*base(b,c)+(1-u)*base(a,d);
}
export function makeCampCanopy(at:V){
 const points:number[]=[],colors:number[]=[];
 const vertex=(x:number,z:number,offset:number,color:THREE.Color,shade:number)=>{
  points.push(at.x+x,at.y+campCanopyHeight(x,z)+offset,at.z+z);
  colors.push(color.r*shade,color.g*shade,color.b*shade);
 };
 type P=readonly [number,number];
 const tri=(a:P,b:P,c:P,color:THREE.Color,shade:number,offset=0)=>{
  vertex(...a,offset,color,shade);vertex(...b,offset,color,shade);vertex(...c,offset,color,shade);
 };
 for(let i=0;i<X.length-1;i++)for(let j=0;j<Z.length-1;j++){
  const a=[X[i],Z[j]] as const,b=[X[i+1],Z[j]] as const,c=[X[i],Z[j+1]] as const,d=[X[i+1],Z[j+1]] as const;
  const sel=i===0||i===X.length-2||j===0||j===Z.length-2?edge:cloth;
  const shade=.91+.045*Math.sin(i*1.7+j*.48)+.043*(1-Math.abs(j-(Z.length-2)*.5)/((Z.length-2)*.5));
  tri(a,c,b,sel,shade);tri(b,c,d,sel,shade*1.018);
  tri(a,b,c,sel,shade*.66,-.002);tri(b,d,c,sel,shade*.68,-.002);
 }
 // The crossed marker stays printed onto the sloping cloth rather than
 // standing proud as two wood bars. Sample the identical faceted height.
 for(const side of [-1,1]){
  const n=18,offset=side<0?.009:.011;
  const point=(t:number,margin:number):P=>[side*(-.55+t*1.1)+margin*.56,.27+t*.85-margin*.82*side];
  for(let i=0;i<n;i++){
   const a=point(i/n,-.053),b=point(i/n,.053),c=point((i+1)/n,-.053),d=point((i+1)/n,.053);
   const area=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
   const shade=.94+.055*Math.sin(i*.62);
   if(area<0){tri(a,b,c,thread,shade,offset);tri(b,d,c,thread,shade,offset);}
   else{tri(a,c,b,thread,shade,offset);tri(b,c,d,thread,shade,offset);}
  }
 }
 const result=new THREE.BufferGeometry();
 result.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
 result.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
 result.computeVertexNormals();
 return result;
}
