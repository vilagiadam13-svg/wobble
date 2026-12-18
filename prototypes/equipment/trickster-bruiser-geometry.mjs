// Visual-only workshop: the accepted nominal Footman body and exact weapon bind.
import * as THREE from 'three';
import {createKnight,RIG} from './knight-geometry.mjs';
import {makeThunderBat} from '../../src/thunder-bat-model.ts';
import {BAT_SCALE,GRIP_ROTATION,litSegments} from '../../src/thunder-bat.ts';
import {makeSpringFist} from '../../src/spring-fist-model.ts';
import {REST} from '../../src/spring-fist.ts';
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
function jesterCowl(h,accent,secondary){
 // Deep cloth panels build the cap volume instead of tracing a round scalp.
 // The large, genuinely open aperture frames the actual eyes and bare face.
 const N=12,verts=[],colors=[],tint=new THREE.Color();
 const polar=(i)=>i*Math.PI*2/N,roll=a=>Math.sin(a)*.021;
 const ring=(y,rx,rz,z=0)=>Array.from({length:N},(_,i)=>{
  const a=polar(i);return [Math.sin(a)*rx,y+roll(a),Math.cos(a)*rz+z];
 });
 const opening=Array.from({length:N},(_,i)=>{
  const a=polar(i),front=Math.max(0,Math.cos(a));
  return [Math.sin(a)*.288,-.14+.355*front**2+roll(a),Math.cos(a)*.26-.009];
 });
 const rings=[opening,ring(.22,.319,.27,-.025),ring(.31,.292,.235,-.048),ring(.38,.178,.13,-.055)];
 const dark=t=>new THREE.Color(t).multiplyScalar(.69).getHex();
 const tones=[accent,secondary],trim=[dark(accent),dark(secondary)];
 const face=(a,b,c,color)=>{tint.setHex(color);for(const v of [a,b,c]){verts.push(...v);colors.push(tint.r,tint.g,tint.b);}};
 for(let k=0;k<rings.length-1;k++)for(let i=0;i<N;i++){
  const j=(i+1)%N,side=i<N/2?0:1,c=k===0&&i%3===0?trim[side]:tones[side];
  face(rings[k][i],rings[k][j],rings[k+1][i],c);
  face(rings[k][j],rings[k+1][j],rings[k+1][i],c);
 }
 for(let i=0;i<N;i++)face(rings[3][i],rings[3][(i+1)%N],[0,.398,-.055],tones[i<N/2?0:1]);
 for(let i=0;i<N;i++){
  const j=(i+1)%N,a=opening[i],b=opening[j],lip=([x,y,z])=>[x*1.014,y+.026,z*1.025];
  face(a,b,lip(a),palette.cream);face(b,lip(b),lip(a),palette.cream);
 }
 const geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.computeVertexNormals();
 mesh(h,'jester-cap',geo,0xffffff,[0,0,0],[1,1,1],[0,0,0],{vertexColors:true,side:THREE.DoubleSide});
 fold(h,'jester-front-crown-seam',[[0,.211,.258],[.022,.219,.268],[.025,.314,.208],[.015,.382,.078],[0,.381,.081]],palette.ink);
 horn(h,'left-floppy-cap',[[-.16,.283,-.072],[-.273,.431,-.101],[-.402,.367,-.11],[-.444,.233,-.115]],[.134,.099,.058,.008],accent);
 horn(h,'right-floppy-cap',[[.152,.289,-.071],[.273,.389,-.099],[.396,.455,-.123],[.475,.326,-.137]],[.125,.089,.057,.008],secondary);
}
function trickster(m,accent,secondary){
 const h=m.get('head'),t=m.get('torso'),p=m.get('pelvis');
 jesterCowl(h,accent,secondary);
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
}
function bruiser(m,accent){
 const h=m.get('head'),t=m.get('torso'),p=m.get('pelvis');
 cuff(h,'fighter-headband',.151,.054,.215,.198,accent,1.04);
 box(h,'headband-knot',[.02,.155,-.221],[.082,.071,.061],palette.ink,[0,0,.2]);
 cloth(h,'headband-tail',[[.02,.15,-.25],[.10,.15,-.25],[.115,-.02,-.29],[.054,.01,-.28]],accent);
 // Tapered sleeveless cloth shell over the original torso. Team shirt visible
 // between asymmetric front edges; broad faceted lapels and raised seam detail.
 garment(t,'vest-shell',[[-.269,.283,.168],[-.18,.316,.187],[.06,.306,.179],[.235,.322,.181],[.283,.292,.164]],[palette.ink,palette.ink]);
 fold(t,'team-shirt-opening',[[-.093,.285,.188],[.093,.285,.188],[.045,.104,.203],[.037,-.254,.202],[-.037,-.254,.202],[-.045,.104,.203]],accent);
 for(const s of [-1,1]){
  fold(t,'vest-front-'+s,[[s*.046,.254,.199],[s*.225,.244,.191],[s*.276,-.06,.188],[s*.22,-.244,.21],[s*.042,-.244,.215]],0x42464b);
  fold(t,'vest-lapel-'+s,[[s*.058,.274,.211],[s*.216,.265,.203],[s*.173,.151,.221],[s*.071,.055,.23]],accent);
  fold(t,'vest-pocket-'+s,[[s*.115,-.06,.219],[s*.23,-.045,.211],[s*.215,-.16,.22],[s*.118,-.17,.23]],palette.ink);
  box(t,'pocket-seam-'+s,[s*.17,-.058,.229],[.116,.016,.012],palette.leather);
  const f=m.get((s<0?'left':'right')+' forearm'),shin=m.get((s<0?'left':'right')+' shin');
  cuff(f,'wrap-base-'+s,-.055,.23,.087,.096,palette.wrap);
  for(const y of [-.135,-.065,.005])cuff(f,'wrap-strip-'+s+'-'+y,y,.018,.099,.100,palette.cream);
  mesh(shin,'knee-pad-'+s,new THREE.IcosahedronGeometry(1,1),palette.ink,[0,.145,.087],[.105,.115,.045]);
  cuff(shin,'knee-strap-'+s,.14,.045,.099,.100,accent,1.08);
 }
 box(t,'vest-back-seam',[0,-.025,-.193],[.014,.43,.015],palette.leather);
 fold(t,'back-team-yoke',[[-.25,.25,-.196],[.25,.25,-.196],[.18,.13,-.215],[-.18,.13,-.215]],accent);
 box(p,'fighter-belt',[0,.085,0],[.554,.075,.342],palette.leather);box(p,'fighter-buckle',[0,.085,.184],[.089,.066,.023],palette.iron);
 shoes(m,accent,'bruiser');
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
 if(kind==='trickster')trickster(mounts,accent,secondary);else bruiser(mounts,accent);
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
 return {root,mounts,weapon,setPose,updateCharge:c=>bat?.update(c),stats};
}
export function modelStats(root){
 let meshes=0,triangles=0,finite=true;const materials=new Set();
 root.traverse(o=>{if(!o.isMesh)return;meshes++;const p=o.geometry.getAttribute('position');triangles+=(o.geometry.index?.count??p.count)/3;materials.add(o.material);for(const x of p.array)if(!Number.isFinite(x))finite=false;});
 root.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(root);
 return {meshes,triangles,materials:materials.size,finite,bounds:{min:box.min.toArray(),max:box.max.toArray()}};
}
export function compareBats(){return {old:makeThunderBat(),simplified:makeSimplifiedBat()};}

// Runtime and workshop use the same authored cosmetic geometry. Runtime
// supplies the skin/eyes and solved mounts; no demo props or IK here.
export function createTricksterWardrobe(team='red'){
 if(!['red','blue'].includes(team))throw Error('unknown Trickster team');
 const mounts=new Map(RIG.map(([name])=>[name,new THREE.Group()]));
 trickster(mounts,team==='red'?0xa83f46:0x3f79ac,team==='red'?0x765291:0x337f78);
 for(const mount of mounts.values())mount.updateMatrixWorld(true);
 return mounts;
}
