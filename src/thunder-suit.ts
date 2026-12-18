import * as THREE from 'three';
import type {Team} from './ragdoll.ts';

// Nonphysical Neo Ninja cloth; skin and the original Wobbler eyes stay.
export function thunderSuitColor(name:string,team:Team){
 const red=team==='red';
 if(name==='head'||name.endsWith('hand'))return undefined;
 if(name.endsWith('foot'))return red?0x29272b:0x222b33;
 if(name==='torso')return red?0x443738:0x30424c;
 if(name.endsWith('upper arm'))return red?0x433742:0x334651;
 if(name.endsWith('forearm'))return red?0x322c34:0x2a3943;
 return red?0x3c353d:0x2d3a44;
}
type Point=[number,number,number];
function garment(capacity:number,name:string,make:(panel:(hex:number,...face:Point[])=>void)=>void){
 const points:number[]=[],colors:number[]=[];
 const panel=(hex:number,...face:Point[])=>{
  const c=new THREE.Color(hex);
  for(let i=2;i<face.length;i++)for(const p of [face[0],face[i-1],face[i]]){
   points.push(...p);colors.push(c.r,c.g,c.b);
  }
 };
 make(panel);
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
 g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.computeVertexNormals();
 const detail=new THREE.InstancedMesh(g,new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.96,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}),capacity);
 detail.name=name;detail.count=0;detail.visible=false;detail.receiveShadow=true;detail.frustumCulled=false;
 detail.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
 return detail;
}
export function makeThunderSuitDetail(capacity:number){
 return garment(capacity,'thunder-suit-cloth',panel=>{
  // Asymmetric folded tabard, contrasting diagonal sash and fasteners.
  panel(0x505c63,[-.44,.36,.45],[-.17,.48,.43],[.06,.40,.51],[-.22,.19,.544]);
  panel(0x57646d,[-.22,.19,.544],[.06,.40,.51],[.31,.445,.468],[.42,.24,.45],[.33,.16,.531]);
  panel(0x43535c,[-.22,.19,.544],[.33,.16,.531],[.303,.075,.527],[-.136,.122,.548]);
  panel(0x596971,[-.42,.355,.454],[-.50,.28,.30],[-.49,.14,.31],[-.42,.21,.475]);
  panel(0x43515b,[.34,.42,.465],[.50,.28,.31],[.51,.157,.27],[.42,.18,.46]);
  panel(0x39464d,[-.39,.31,.492],[-.28,.39,.468],[.36,-.31,.497],[.22,-.414,.507],[-.26,.105,.508]);
  panel(0x69767b,[-.315,.396,.473],[-.277,.387,.473],[.365,-.304,.514],[.332,-.33,.514]);
  panel(0x87938c,[-.195,.25,.526],[-.143,.286,.518],[-.07,.201,.524],[-.118,.17,.529]);
  panel(0x303a41,[-.37,-.35,.501],[.348,-.333,.512],[.37,-.44,.472],[-.32,-.464,.455]);
  panel(0x4c5d66,[-.295,-.337,.514],[.31,-.317,.519],[.29,-.350,.520],[-.29,-.375,.519]);
  panel(0x4f616a,[-.318,.35,-.502],[.33,.353,-.508],[.13,.052,-.519],[-.20,.135,-.521]);
  panel(0x718078,[-.014,.258,-.526],[.01,.26,-.526],[.02,-.40,-.515],[-.018,-.40,-.515]);
 });
}
export function makeThunderNinjaHead(capacity:number){
 return garment(capacity,'thunder-ninja-head-wrap',panel=>{
  // Wrap the rear, cheeks and crown. The center front stays genuinely
  // open: nothing is drawn across the negative space around both eyes.
  const at=(deg:number,y:number,r:number):Point=>[Math.sin(deg*Math.PI/180)*r,y,Math.cos(deg*Math.PI/180)*r];
  const drape=(deg:number,y:number,r:number)=>at(deg,y,r*1.16);
  const colors=[0x333e47,0x414c56,0x38454f,0x4d565b];
  const rows:[number,number][]=[[-.31,.405],[-.045,.512],[.22,.465],[.395,.35],[.508,.13]];
  for(let k=0;k<rows.length-1;k++)for(let i=0;i<12;i++){
   const cover=k>=2,from=(cover?0:56),span=(cover?360:248),a=from+i*span/12,b=a+span/12;
   const [y0,r0]=rows[k],[y1,r1]=rows[k+1];
   panel(colors[(i+k)%colors.length],at(a,y0,r0*1.08),at(b,y0,r0*1.08),at(b,y1,r1*1.08),at(a,y1,r1*1.08));
   if(k===rows.length-2)panel(0x3b454d,at(a,y1,r1*1.08),at(b,y1,r1*1.08),[0,.527,0]);
  }
  // Faceted cloth gaiter: rim sits below the actual whites, wraps tightly
  // around the cheeks, and tapers underneath the chin.
  const angles=[-76,-51,-25,0,25,51,76];
  const upper=angles.map(a=>drape(a,-.087+Math.abs(a)*.00085,.512));
  const mid=angles.map(a=>drape(a,-.214+Math.abs(a)*.0016,.463));
  const lower=angles.map(a=>drape(a,-.420+Math.abs(a)*.0021,.29+Math.abs(a)*.0014));
  for(let i=0;i<angles.length-1;i++){
   panel(i%2?0x47535d:0x3b4953,upper[i],upper[i+1],mid[i+1],mid[i]);
   panel(i%2?0x38414a:0x323d46,mid[i],mid[i+1],lower[i+1],lower[i]);
   const hem=(p:Point):Point=>[p[0]*.987,p[1]-.033,p[2]+.006];
   panel(0x677579,upper[i],upper[i+1],hem(upper[i+1]),hem(upper[i]));
  }
  // Cloth headband, side knot and short ends (no new collider).
  const seam=[-180,-150,-120,-90,-60,-30,0,30,60,90,120,150,180];
  for(let i=0;i<seam.length-1;i++){
   const a=seam[i],b=seam[i+1],tilt=(d:number)=>Math.sin(d*Math.PI/180)*.027;
   panel(i%3?0x4e676f:0x608087,at(a,.252+tilt(a),.504),at(b,.252+tilt(b),.504),at(b,.315+tilt(b),.461),at(a,.315+tilt(a),.461));
  }
  panel(0x52676e,[-.389,.25,-.21],[-.487,.255,-.27],[-.42,.335,-.28],[-.322,.325,-.20]);
  panel(0x465b64,[-.445,.27,-.23],[-.53,.22,-.327],[-.65,.17,-.41],[-.570,.127,-.445],[-.43,.243,-.27]);
  panel(0x3d5059,[-.41,.253,-.25],[-.48,.21,-.37],[-.49,.109,-.51],[-.417,.136,-.50],[-.374,.254,-.27]);
 });
}
