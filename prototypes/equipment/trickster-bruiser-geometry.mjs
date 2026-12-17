// Visual-only workshop: the accepted nominal Footman body and exact weapon bind.
import * as THREE from 'three';
import {createKnight,RIG} from './knight-geometry.mjs';
import {makeThunderBat} from '../../src/thunder-bat-model.ts';
import {BAT_SCALE,GRIP_ROTATION,litSegments} from '../../src/thunder-bat.ts';
import {makeSpringFist} from '../../src/spring-fist-model.ts';
import {REST} from '../../src/spring-fist.ts';
import {makeFootmanWear,updateFootmanWear} from '../../src/footman-visual.ts';
const palette={ink:0x31343b,cream:0xe6d7b5,brass:0xc2a66b,leather:0x684d3c,wrap:0xbba88c,wood:0x8e6947,iron:0x707b7a,darkIron:0x435356,cyan:0x45dcff,off:0x294c55};
const material=(color,extra={})=>new THREE.MeshStandardMaterial({color,roughness:.88,flatShading:true,...extra});
const vec=a=>new THREE.Vector3(...a);
function mesh(parent,name,geometry,color,p=[0,0,0],scale=[1,1,1],rot=[0,0,0],extra={}){
 const m=new THREE.Mesh(geometry,material(color,extra));m.name=name;m.position.set(...p);m.scale.set(...scale);m.rotation.set(...rot);m.castShadow=true;parent.add(m);return m;
}
function box(g,n,p,s,c,r=[0,0,0]){return mesh(g,n,new THREE.BoxGeometry(...s),c,p,[1,1,1],r);}
function cuff(g,n,y,h,r0,r1,c,z=1){return mesh(g,n,new THREE.CylinderGeometry(r1,r0,h,8),c,[0,y,0],[1,1,z]);}
function orb(g,n,p,s,c){return mesh(g,n,new THREE.IcosahedronGeometry(1,1),c,p,s);}
function cloth(g,n,points,c){
 // A closed low-poly cloth flap with a folded central ridge, not a physics body.
 const v=points.map(a=>[...a]),N=v.length;for(const [x,y,z] of points)v.push([x,y,z-.012]);
 const f=[];for(let i=1;i<N-1;i++){f.push(0,i,i+1,N,N+i+1,N+i);}
 for(let i=0;i<N;i++){const j=(i+1)%N;f.push(i,N+i,j,j,N+i,N+j);}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(v.flat(),3));geo.setIndex(f);geo.computeVertexNormals();
 return mesh(g,n,geo,c,[0,0,0],[1,1,1],[0,0,0],{side:THREE.DoubleSide});
}
function bodyMesh(p,kind,team){
 const position=[],color=[],tint=new THREE.Color();
 for(let i=0;i<p.faces.length;i++){
  const skin=p.part==='head'||p.part.endsWith('hand'),leg=p.part.endsWith('thigh')||p.part.endsWith('shin');
  const c=p.id==='wobbler-eyes'||skin?p.colors[i]:p.part.endsWith('foot')?palette.ink:leg?0x55514f:p.colors[i];
  tint.setHex(c);for(const j of p.faces[i]){position.push(...p.vertices[j]);color.push(tint.r,tint.g,tint.b);}
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(position,3));g.setAttribute('color',new THREE.Float32BufferAttribute(color,3));g.computeVertexNormals();
 return mesh(new THREE.Group(),p.id,g,0xffffff,[0,0,0],[1,1,1],[0,0,0],{vertexColors:true,side:THREE.DoubleSide});
}
function horn(head,n,points,radii,c){
 const nSides=6,positions=[],indices=[];
 for(let i=0;i<points.length;i++){
  const p=vec(points[i]),t=vec(points[Math.min(i+1,points.length-1)]).sub(vec(points[Math.max(0,i-1)])).normalize(),u=new THREE.Vector3(0,0,1),w=new THREE.Vector3().crossVectors(t,u).normalize();
  for(let j=0;j<nSides;j++){const a=j*Math.PI*2/nSides;positions.push(...p.clone().addScaledVector(u,radii[i]*Math.cos(a)).addScaledVector(w,radii[i]*Math.sin(a)).toArray());}
 }
 for(let i=0;i<points.length-1;i++)for(let j=0;j<nSides;j++){const a=i*nSides+j,b=i*nSides+(j+1)%nSides;indices.push(a,b,a+nSides,b,b+nSides,a+nSides);}
 for(let j=1;j<nSides-1;j++){indices.push(0,j+1,j);const a=(points.length-1)*nSides;indices.push(a,a+j,a+j+1);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();
 mesh(head,n,g,c,[0,0,0],[1,1,1],[0,0,0],{side:THREE.DoubleSide});
 orb(head,n+'-bell',points.at(-1),[.044,.044,.044],palette.brass);
}
// Garment volume built as chamfered polygon lofts over the unchanged body.
// Eight vertices per ring, per-face two-tone cloth; no smooth plastic cylinders.
function garment(g,n,rings,colors){
 const ps=[],cs=[],tint=new THREE.Color();
 const outline=(x,z,y)=>[[-x*.78,y,z],[0,y,z],[x*.78,y,z],[x,y,z*.57],[x,y,-z*.57],[x*.78,y,-z],[0,y,-z],[-x*.78,y,-z],[-x,y,-z*.57],[-x,y,z*.57]];
 const rs=rings.map(([y,x,z])=>outline(x,z,y)),N=rs[0].length;
 const tri=(a,b,c,color)=>{tint.setHex(color);for(const q of [a,b,c]){ps.push(...q);cs.push(tint.r,tint.g,tint.b);}};
 for(let k=0;k<rs.length-1;k++)for(let i=0;i<N;i++){const j=(i+1)%N,a=rs[k][i],b=rs[k][j],c=rs[k+1][j],d=rs[k+1][i],tone=colors[(a[0]+b[0]+c[0]+d[0])<0?0:1];tri(a,d,b,tone);tri(b,d,c,tone);}
 for(const [k,flip] of [[0,true],[rs.length-1,false]])for(let i=0;i<N;i++){const j=(i+1)%N,a=rs[k][i],b=rs[k][j],ctr=[0,a[1],0],tone=colors[(a[0]+b[0])<0?0:1];flip?tri(ctr,b,a,tone):tri(ctr,a,b,tone);}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(ps,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(cs,3));geo.computeVertexNormals();
 return mesh(g,n,geo,0xffffff,[0,0,0],[1,1,1],[0,0,0],{vertexColors:true,side:THREE.DoubleSide});
}
function fold(g,n,points,c){return cloth(g,n,points,c);}
function shoes(m,accent,kind){
 for(const side of ['left','right']){
  const foot=m.get(side+' foot'),shin=m.get(side+' shin');
  // Shoe geometry fits around the existing foot and maintains the same ground plane.
  garment(foot,side+'-shoe-cover',[[-.097,.119,.205],[-.057,.128,.218],[.065,.124,.208],[.106,.108,.174]],[palette.ink,palette.ink]);
  box(foot,side+'-sole-edge',[0,-.071,.016],[.248,.035,.425],palette.leather);
  fold(foot,side+'-shoe-tongue',[[-.069,.106,.017],[.069,.106,.017],[.054,.078,.13],[-.054,.078,.13]],kind==='trickster'?accent:palette.wrap);
  cuff(shin,side+'-trouser-hem',-.142,.075,.106,.115,kind==='trickster'?accent:palette.leather,1.08);
 }
}
function trickster(m,accent,secondary){
 const h=m.get('head'),t=m.get('torso'),p=m.get('pelvis');
 mesh(h,'jester-cap',new THREE.SphereGeometry(.268,12,5,0,Math.PI*2,0,1.08),accent,[0,.020,-.006],[1,1.06,1]);
 cuff(h,'jester-cap-band',.151,.035,.231,.215,palette.ink);
 horn(h,'left-floppy-cap',[[-.12,.235,-.01],[-.25,.36,-.016],[-.35,.31,-.027],[-.40,.19,-.015]],[.118,.090,.052,.008],accent);
 horn(h,'right-floppy-cap',[[.10,.237,-.022],[.23,.37,-.042],[.35,.39,-.055],[.42,.27,-.06]],[.110,.079,.049,.008],secondary);
 // Fitted two-tone torso with chamfered seams and dimensional collar.
 garment(t,'sculpted-tunic',[[-.288,.282,.171],[-.19,.315,.187],[.04,.302,.179],[.215,.319,.184],[.285,.292,.164]],[accent,secondary]);
 box(t,'tunic-front-seam',[0,-.025,.190],[.016,.45,.018],palette.ink);
 box(t,'tunic-back-seam',[0,-.02,-.191],[.016,.43,.018],palette.ink);
 for(let i=0;i<3;i++)orb(t,'tunic-button-'+i,[.014,.06-i*.107,.203],[.019,.019,.012],palette.brass);
 for(const s of [-1,1]){
  const tone=s<0?accent:secondary;
  // Front and rear tails have ridge and offset hem, rather than flat rectangles.
  for(const z of [-1,1])fold(p,'cloth-tail-'+s+'-'+z,[[s*.027,.098,z*.184],[s*.238,.098,z*.184],[s*.266,-.10,z*.208],[s*.155,-.29,z*.246],[s*.071,-.18,z*.213]],tone);
  fold(t,'collar-point-'+s,[[s*.02,.292,.168],[s*.22,.284,.164],[s*.268,.196,.183],[s*.139,.094,.222]],palette.cream);
  fold(t,'collar-fold-'+s,[[s*.03,.278,.177],[s*.16,.248,.199],[s*.139,.12,.225]],0xc8b48e);
  orb(t,'collar-stud-'+s,[s*.139,.111,.229],[.024,.024,.016],palette.brass);
  fold(t,'shoulder-back-'+s,[[s*.025,.285,-.177],[s*.25,.26,-.182],[s*.144,.12,-.205]],palette.cream);
  const a=m.get((s<0?'left':'right')+' upper arm');
  cuff(a,'short-sleeve-'+s,.095,.225,.105,.116,tone);
  cuff(a,'sleeve-edge-'+s,-.014,.036,.114,.117,palette.cream);
  const f=m.get((s<0?'left':'right')+' forearm');
  cuff(f,'jester-wrist-'+s,-.108,.103,.085,.090,palette.cream);
  cuff(f,'jester-wrist-trim-'+s,-.145,.021,.092,.092,tone);
 }
 box(p,'soft-belt',[0,.085,0],[.554,.065,.341],palette.ink);box(p,'belt-clasp',[0,.085,.183],[.075,.061,.023],palette.brass);
 shoes(m,accent,'trickster');
 // A tiny original smirk below the approved eyes; no face paint or licensed likeness.
 box(h,'crooked-smile',[.035,-.086,.236],[.095,.019,.016],palette.ink,[0,0,-.14]);
}
// A compact armor kit using the exact nominal Knight geometry: the same
// IDs, same surfaces, same rig-local origins. No helmet, neon or full suit.
export const THUNDER_ARMOR_IDS=Object.freeze(['breastplate','backplate','left-pauldron','left-bracer','right-bracer']);
const steelPalette=new Map([[0x9aa9b1,0x687479],[0xbfcbd0,0x8c9898],[0x66757d,0x485256],[0xc4c9c4,0xa0aaa6],[0x42494d,0x343b3c],[0x78838a,0x596568],[0xaab8c0,0x7d898a],[0x93a4ae,0x68777c]]);
function plateMesh(p){
 const ps=[],cs=[],tint=new THREE.Color();
 for(let i=0;i<p.faces.length;i++){
  tint.setHex(steelPalette.get(p.colors[i])??p.colors[i]);
  for(const idx of p.faces[i]){ps.push(...p.vertices[idx]);cs.push(tint.r,tint.g,tint.b);}
 }
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(ps,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(cs,3));geo.computeVertexNormals();
 return mesh(new THREE.Group(),p.id,geo,0xffffff,[0,0,0],[1,1,1],[0,0,0],{vertexColors:true,side:THREE.DoubleSide,roughness:.72,metalness:.12});
}
function bruiser(m,accent,team){
 const p=m.get('pelvis');
 // Visible ordinary colored body/clothing, no additional sleeve or thigh shells.
 box(p,'utility-belt',[0,.075,0],[.545,.05,.33],palette.leather);
 box(p,'belt-clasp',[0,.075,.174],[.073,.043,.018],palette.iron);
 for(const side of ['left','right']){
  const foot=m.get(side+' foot');
  box(foot,side+'-boot-sole',[0,-.074,.008],[.226,.036,.386],palette.ink);
 }
 const armor=new Map();
 for(const piece of createKnight(team).pieces.filter(p=>THUNDER_ARMOR_IDS.includes(p.id))){
  const plate=plateMesh(piece);m.get(piece.part).add(plate);armor.set(piece.id,plate);
 }
 return armor;
}
function lathe(g,n,rings,c,glowing=false){
 const points=rings.map(([y,r])=>new THREE.Vector2(r*BAT_SCALE,(y-.205)*BAT_SCALE));
 return mesh(g,n,new THREE.LatheGeometry(points,8),c,[0,0,0],[1,1,1],[0,0,0],glowing?{emissive:palette.cyan,emissiveIntensity:1.35,roughness:.55}:{});
}
export function makeSimplifiedBat(){
 const group=new THREE.Group(),charges=[];group.name='simplified-thunder-bat';
 // Same grip origin, original overall length and approx barrel radius. Eight broad facets.
 lathe(group,'wood-shaft',[[0,0],[0,.055],[.05,.055],[.08,.044],[.38,.049],[.54,.065],[.73,.085],[.76,0]],palette.wood);
 lathe(group,'dark-grip',[[.05,.048],[.37,.048]],palette.leather);
 lathe(group,'iron-lower-collar',[[.68,.083],[.74,.088],[.78,.074]],palette.iron);
 lathe(group,'core-spine',[[.74,.057],[1.24,.057]],palette.darkIron);
 for(let i=0;i<4;i++){const y=.766+i*.108;charges.push(lathe(group,'charge'+i,[[y,.058],[y+.008,.069],[y+.086,.069],[y+.101,.058]],palette.cyan,true));}
 // Chunky top striking head, flat silhouette and a small charge-ready cap.
 lathe(group,'iron-head',[[1.18,.072],[1.25,.103],[1.54,.103],[1.64,.056],[1.65,0]],palette.iron);
 const tip=lathe(group,'tip',[[1.64,.035],[1.656,.035],[1.662,.025],[1.662,0]],palette.cyan,true);
 function update(charge){for(let i=0;i<4;i++){const on=i<litSegments(charge);charges[i].material.color.setHex(on?palette.cyan:palette.off);charges[i].material.emissiveIntensity=on?1.35:0;}tip.material.emissiveIntensity=charge>=1?1.8:0;}
 update(1);return {group,update};
}
function solveArm(m,side,handTarget,bendHint){
 const s=side==='left'?-1:1,shoulder=new THREE.Vector3(s*.39,1.8,0),hand=vec(handTarget),dir=hand.clone().sub(shoulder),d=dir.length(),a=.45,b=.47;
 if(d>=a+b||d<=Math.abs(a-b))throw Error('preview arm target outside nominal reach');
 dir.normalize();const along=(a*a-b*b+d*d)/(2*d),height=Math.sqrt(a*a-along*along),bend=vec(bendHint);
 bend.addScaledVector(dir,-bend.dot(dir)).normalize();const elbow=shoulder.clone().addScaledVector(dir,along).addScaledVector(bend,height);
 const upper=elbow.clone().sub(shoulder).normalize(),lower=hand.clone().sub(elbow).normalize(),down=new THREE.Vector3(0,-1,0);
 const uq=new THREE.Quaternion().setFromUnitVectors(down,upper),lq=new THREE.Quaternion().setFromUnitVectors(down,lower);
 const place=(name,pos,q)=>{const g=m.get(side+' '+name);g.position.copy(pos);g.quaternion.copy(q);};
 place('upper arm',shoulder.clone().addScaledVector(upper,.225),uq);place('forearm',elbow.clone().addScaledVector(lower,.1875),lq);place('hand',hand,lq);
 return [shoulder.distanceTo(elbow),elbow.distanceTo(hand)];
}
const bind=new THREE.Quaternion(GRIP_ROTATION.x,GRIP_ROTATION.y,GRIP_ROTATION.z,GRIP_ROTATION.w);
export function createCostume(kind='trickster',team='red'){
 if(!['trickster','bruiser'].includes(kind)||!['red','blue'].includes(team))throw Error('unknown costume');
 const root=new THREE.Group(),mounts=new Map(),accent=team==='red'?0xa83f46:0x3f79ac,secondary=team==='red'?0x765291:0x337f78;
 root.name=kind;
 for(const [name,,at] of RIG){const g=new THREE.Group();g.name='mount:'+name;g.position.set(...at);root.add(g);mounts.set(name,g);}
 for(const p of createKnight(team).pieces.filter(p=>p.kind==='body'))mounts.get(p.part).add(bodyMesh(p,kind,team));
 const armor=kind==='trickster'?(trickster(mounts,accent,secondary),new Map()):bruiser(mounts,accent,team);
 const hand=mounts.get('right hand'),weapon=new THREE.Group();weapon.name='held-weapon';hand.add(weapon);
 let bat=null;
 if(kind==='trickster'){
  const f=makeSpringFist();weapon.add(f.housing,f.glove);f.glove.position.z=REST;
  f.housing.name='fist-housing';f.glove.name='fist-glove';
 }else{bat=makeSimplifiedBat();weapon.quaternion.copy(bind);weapon.add(bat.group);}
 let fit,pose='ready';
 function setPose(p='ready'){
  if(!['ready','held'].includes(p))throw Error('unknown pose');pose=p;
  const held=p==='held';
  fit={left:solveArm(mounts,'left',held?[-.47,1.36,.38]:[-.43,1.04,.18],[-1,-.4,-.15]),right:solveArm(mounts,'right',held?[.47,1.40,.55]:[.48,1.03,.22],[1,-.5,-.35])};
  if(kind==='trickster')hand.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),new THREE.Vector3(.08,held?.08:-.28,1).normalize());
  root.updateMatrixWorld(true);
 }
 function stats(){
  const grip=weapon.getWorldPosition(new THREE.Vector3()).distanceTo(hand.getWorldPosition(new THREE.Vector3()));
  return {kind,team,pose,fit,gripError:grip,eyeVisible:root.getObjectByName('wobbler-eyes').visible,weaponBind:weapon.quaternion.toArray(),...modelStats(root)};
 }
 setPose();
 return {root,mounts,weapon,armor,setPose,updateCharge:c=>bat?.update(c),stats};
}
// Workshop-only staged damage states, using the same actual dent and scuff
// implementation as the playable Knight. These marks are illustrative;
// combat and detached bodies must come from the shared physical manager.
export function previewArmorDamage(model,stage){
 if(stage==='intact'||!model.armor.size)return;
 if(!['worn','missing'].includes(stage))throw Error('unknown armor preview');
 const marks={
  breastplate:[{point:{x:0,y:.015,z:.285},normal:{x:0,y:0,z:1},impulse:12},{point:{x:.13,y:.11,z:.24},normal:{x:.25,y:0,z:.97},impulse:9}],
  'left-bracer':[{point:{x:0,y:.025,z:.117},normal:{x:0,y:0,z:1},impulse:8}],
  'left-pauldron':[{point:{x:-.202,y:.105,z:0},normal:{x:-1,y:0,z:0},impulse:9}]
 };
 for(const [id,ms] of Object.entries(marks)){
  const plate=model.armor.get(id),wear=makeFootmanWear(plate);updateFootmanWear(plate,wear,ms);
 }
 if(stage==='missing')for(const id of ['breastplate','left-pauldron'])model.armor.get(id).removeFromParent();
}
export function modelStats(root){
 let meshes=0,triangles=0,finite=true;const materials=new Set();
 root.traverse(o=>{if(!o.isMesh)return;meshes++;const p=o.geometry.getAttribute('position');triangles+=(o.geometry.index?.count??p.count)/3;materials.add(o.material);for(const x of p.array)if(!Number.isFinite(x))finite=false;});
 root.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(root);
 return {meshes,triangles,materials:materials.size,finite,bounds:{min:box.min.toArray(),max:box.max.toArray()}};
}
export function compareBats(){return {old:makeThunderBat(),simplified:makeSimplifiedBat()};}
