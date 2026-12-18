import * as THREE from 'three';
import type {Team} from './ragdoll.ts';

// Soft streetwear on the same live rig, not armor or an elegant dress suit.
export function thunderSuitColor(name:string,team:Team){
 const red=team==='red';
 if(name==='head'||name.endsWith('hand'))return undefined;
 if(name.endsWith('foot'))return red?0x292326:0x1e2732;
 if(name==='torso')return red?0x42444b:0x303d49;
 if(name.endsWith('upper arm'))return red?0x503b3c:0x354858;
 if(name.endsWith('forearm'))return red?0x34383e:0x252f38;
 return red?0x333237:0x273440;
}
type Point=[number,number,number];
export function makeThunderSuitDetail(capacity:number){
 const points:number[]=[],colors:number[]=[];
 const panel=(hex:number,...face:Point[])=>{
  const c=new THREE.Color(hex);
  for(let i=2;i<face.length;i++)for(const p of [face[0],face[i-1],face[i]]){
   points.push(...p);colors.push(c.r,c.g,c.b);
  }
 };
 // Chamfered front/side fabric gives the jacket its own silhouette,
 // with a slight flare at the hem. Keep its armholes open over the rig.
 const hem:Point[]=[[-.40,-.48,.46],[-.50,-.40,.27],[-.49,-.40,-.31],[-.37,-.46,-.47],[.38,-.46,-.47],[.50,-.40,-.29],[.50,-.40,.28],[.39,-.48,.46]];
 const waist:Point[]=[[-.40,-.13,.478],[-.515,-.09,.34],[-.51,-.09,-.34],[-.40,-.13,-.477],[.41,-.13,-.477],[.516,-.09,-.34],[.525,-.09,.34],[.40,-.13,.478]];
 const crest:Point[]=[[-.38,.35,.427],[-.49,.28,.31],[-.486,.29,-.31],[-.365,.355,-.445],[.365,.355,-.445],[.496,.29,-.31],[.497,.29,.31],[.39,.35,.427]];
 for(const [i,tone] of [0x39464e,0x35424b,0x4c5760,0x4c5c61,0x48585e,0x333e47,0x4d5d68,0x43505c].entries()){
  const j=(i+1)%hem.length;
  panel(tone,hem[i],hem[j],waist[j],waist[i]);
  panel(tone,waist[i],waist[j],crest[j],crest[i]);
 }
 // Dropped cloth panels sit above the hip rather than reading as a belt.
 panel(0x46525b,[-.339,-.392,.501],[-.02,-.40,.512],[-.07,-.60,.465],[-.29,-.572,.433]);
 panel(0x384750,[.046,-.39,.508],[.338,-.39,.501],[.287,-.57,.433],[.078,-.60,.468]);
 // Cropped technical jacket. High stand collar and folded shoulders
 // have real low-poly volume; off-centre closure reads as sportswear.
 const collar:Point[]=[[-.26,.42,.29],[-.34,.57,.30],[-.19,.67,.26],[.18,.66,.23],[.33,.58,.29],[.27,.42,.31]];
 panel(0x414951,...collar);
 panel(0x232b32,collar[1],[-.26,.59,-.15],[-.12,.66,-.20],collar[2]);
 panel(0x48535a,collar[2],[-.12,.66,-.20],[.14,.66,-.20],collar[3]);
 panel(0x2a343b,collar[3],[.14,.66,-.20],[.28,.58,-.16],collar[4]);
 panel(0x636e72,collar[2],collar[3],[.16,.625,.245],[-.185,.637,.275]);
 // Broad stitched yoke, offset zipper seam and diagonal zip pocket.
 panel(0x55646d,[-.39,.33,.490],[-.23,.468,.412],[.30,.436,.447],[.40,.31,.492],[.25,.25,.511],[-.35,.265,.513]);
 panel(0x333c45,[-.40,.27,.506],[-.11,.26,.517],[.03,-.385,.510],[-.34,-.380,.489]);
 panel(0x4c6069,[-.125,.32,.517],[-.102,.325,.520],[.05,-.399,.513],[.024,-.402,.513]);
 panel(0xa6b1a9,[-.130,.155,.527],[-.087,.165,.527],[-.064,.066,.529],[-.105,.056,.529]);
 panel(0x303a42,[.105,-.095,.514],[.353,.04,.506],[.373,-.018,.513],[.135,-.159,.515]);
 panel(0x9cad9d,[.103,-.101,.520],[.337,.026,.519],[.351,.014,.520],[.111,-.120,.520]);
 panel(0x748e8e,[.20,.279,.52],[.355,.303,.514],[.349,.274,.515],[.202,.25,.522]);
 panel(0x252e36,[-.34,-.39,.499],[.37,-.392,.501],[.34,-.454,.455],[-.315,-.454,.454]);
 // A rear yoke and short center seam, so the wardrobe holds up while orbiting.
 panel(0x4b6067,[-.36,.32,-.504],[.36,.32,-.504],[.29,.155,-.518],[-.28,.11,-.518]);
 panel(0x798986,[-.25,.288,-.518],[.25,.289,-.518],[.22,.262,-.520],[-.259,.265,-.520]);
 panel(0x3c4751,[-.02,.16,-.519],[.013,.16,-.519],[.019,-.40,-.508],[-.014,-.40,-.508]);
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
 g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.computeVertexNormals();
 const detail=new THREE.InstancedMesh(g,new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.95,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}),capacity);
 detail.name='thunder-suit-cloth';detail.count=0;detail.visible=false;detail.receiveShadow=true;detail.frustumCulled=false;
 detail.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
 return detail;
}
