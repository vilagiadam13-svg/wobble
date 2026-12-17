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
  const c=p.id==='wobbler-eyes'||skin?p.colors[i]:kind==='bruiser'?0x29343d:p.part.endsWith('foot')?palette.ink:leg?0x55514f:p.colors[i];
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
// Neo-suit: lightweight angular conductive armor over a charcoal flexible suit.
// Each shell belongs to one rigid body; elbow, knee and hip gaps stay visible.
function neoPlate(g,name,outline,backDepth,tone,edgeTone=0x485763){
 const N=outline.length,positions=[],colors=[],tint=new THREE.Color();
 const center=outline.reduce((s,p)=>s.add(vec(p)),new THREE.Vector3()).multiplyScalar(1/N);
 const front=outline.map(p=>{const v=vec(p).lerp(center,.14);v.z+=backDepth*.32;return v.toArray();});
 const rear=outline.map(([x,y,z])=>[x,y,z-backDepth]);
 const tri=(a,b,c,color)=>{tint.setHex(color);for(const q of [a,b,c]){positions.push(...q);colors.push(tint.r,tint.g,tint.b);}};
 for(let i=1;i<N-1;i++){tri(front[0],front[i],front[i+1],tone);tri(rear[0],rear[i+1],rear[i],edgeTone);}
 for(let i=0;i<N;i++){const j=(i+1)%N;tri(outline[i],outline[j],front[j],edgeTone);tri(outline[i],front[j],front[i],edgeTone);tri(outline[i],rear[i],rear[j],edgeTone);tri(outline[i],rear[j],outline[j],edgeTone);}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.computeVertexNormals();
 return mesh(g,name,geo,0xffffff,[0,0,0],[1,1,1],[0,0,0],{vertexColors:true,side:THREE.DoubleSide});
}
function bruiser(m,accent){
 const h=m.get('head'),t=m.get('torso'),p=m.get('pelvis');
 const under=0x29343d,plate=0x657783,edge=0x435762,light=0x85969d,cyan=0x4ab8d2;
 // Sleek full-body base, matching the original Wobbler geometry.
 garment(t,'neo-undersuit',[[-.287,.282,.164],[-.18,.304,.171],[.07,.299,.173],[.234,.306,.17],[.287,.282,.159]],[under,under]);
 garment(p,'neo-hip-suit',[[-.14,.278,.165],[.02,.285,.17],[.14,.275,.16]],[under,under]);
 // Broad shallow breastplate with faceted bevels and small abdominal segments.
 neoPlate(t,'neo-chest',[[-.255,.217,.177],[-.165,.282,.164],[.165,.282,.164],[.255,.217,.177],[.227,.065,.185],[.127,-.024,.207],[-.127,-.024,.207],[-.227,.065,.185]],.045,plate,edge);
 neoPlate(t,'neo-abdominal',[[-.184,-.055,.186],[.184,-.055,.186],[.161,-.19,.188],[.104,-.252,.18],[-.104,-.252,.18],[-.161,-.19,.188]],.029,edge,under);
 neoPlate(t,'neo-keel',[[-.067,.181,.206],[.067,.181,.206],[.080,.074,.211],[0,.032,.221],[-.080,.074,.211]],.016,light,edge);
 box(t,'neo-team-chest',[0,.238,.205],[.082,.031,.013],accent);
 // Two restrained conductive seams, rather than a full neon body.
 for(const s of [-1,1]){
  const line=box(t,'neo-chest-conductor-'+s,[s*.144,.145,.207],[.115,.014,.014],cyan,[0,0,s*.27]);
  line.material.emissive.setHex(cyan);line.material.emissiveIntensity=.20;
 }
 const back=new THREE.Group();back.name='neo-back';back.rotation.y=Math.PI;t.add(back);
 neoPlate(back,'neo-back-plate',[[-.247,.222,.177],[-.153,.277,.162],[.153,.277,.162],[.247,.222,.177],[.21,-.105,.19],[.12,-.23,.177],[-.12,-.23,.177],[-.21,-.105,.19]],.035,plate,edge);
 neoPlate(back,'neo-back-spine',[[-.052,.176,.207],[.052,.176,.207],[.044,-.166,.207],[-.044,-.166,.207]],.022,edge,under);
 box(back,'neo-team-back',[0,.18,.213],[.16,.045,.013],accent);
 // Open headband/ear shells, deliberately no face mask or glowing visor.
 cuff(h,'neo-headband',.155,.052,.222,.208,under,1.05);
 for(const s of [-1,1]){
  mesh(h,'neo-temple-'+s,new THREE.IcosahedronGeometry(1,1),edge,[s*.222,.092,-.008],[.061,.108,.094]);
  box(h,'neo-temple-accent-'+s,[s*.277,.10,.018],[.012,.052,.038],accent,[0,0,s*.08]);
 }
 neoPlate(h,'neo-brow',[[-.16,.19,.158],[.16,.19,.158],[.183,.148,.184],[-.183,.148,.184]],.019,plate,edge);
 for(const s of [-1,1]){
  const side=s<0?'left':'right',upper=m.get(side+' upper arm'),f=m.get(side+' forearm'),thigh=m.get(side+' thigh'),shin=m.get(side+' shin');
  // Fitted textile sleeves and trousers, visible articulated joints between shells.
  cuff(upper,'neo-upper-sleeve-'+s,.012,.31,.095,.102,under,1.03);
  cuff(f,'neo-lower-sleeve-'+s,0,.255,.084,.093,under,1.04);
  cuff(thigh,'neo-thigh-suit-'+s,.003,.42,.118,.121,under,1.03);
  cuff(shin,'neo-shin-suit-'+s,-.015,.32,.096,.101,under,1.05);
  mesh(upper,'neo-shoulder-'+s,new THREE.IcosahedronGeometry(1,1),plate,[s*.064,.135,.015],[.134,.124,.130]);
  box(upper,'neo-team-shoulder-'+s,[s*.066,.151,.135],[.111,.044,.023],accent,[0,0,s*.15]);
  neoPlate(f,'neo-forearm-'+s,[[-.079,.115,.084],[.079,.115,.084],[.091,-.08,.099],[.051,-.156,.084],[-.051,-.156,.084],[-.091,-.08,.099]],.035,plate,edge);
  const marker=box(f,'neo-forearm-conductor-'+s,[0,-.013,.126],[.018,.14,.012],cyan);marker.material.emissive.setHex(cyan);marker.material.emissiveIntensity=.18;
  neoPlate(thigh,'neo-thigh-'+s,[[-.10,.178,.11],[.10,.178,.11],[.091,-.063,.122],[-.091,-.063,.122]],.024,edge,under);
  neoPlate(shin,'neo-knee-'+s,[[-.079,.19,.081],[.079,.19,.081],[.105,.101,.108],[0,.057,.137],[-.105,.101,.108]],.029,plate,edge);
  neoPlate(shin,'neo-shin-'+s,[[-.084,.025,.096],[.084,.025,.096],[.069,-.177,.099],[0,-.206,.102],[-.069,-.177,.099]],.025,edge,under);
  const foot=m.get(side+' foot');
  garment(foot,'neo-boot-'+s,[[-.097,.119,.205],[-.057,.128,.215],[.065,.124,.206],[.105,.108,.175]],[under,under]);
  neoPlate(foot,'neo-toe-'+s,[[-.095,.025,.209],[.095,.025,.209],[.105,-.051,.207],[-.105,-.051,.207]],.017,plate,edge);
 }
 box(p,'neo-belt',[0,.087,0],[.553,.052,.338],edge);
 neoPlate(p,'neo-belt-center',[[-.077,.111,.179],[.077,.111,.179],[.087,.058,.191],[0,.023,.20],[-.087,.058,.191]],.023,light,edge);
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
