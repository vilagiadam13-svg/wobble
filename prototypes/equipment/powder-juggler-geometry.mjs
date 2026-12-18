// Actual Three.js visual fitting study only; no physics or projectile behavior.
import * as THREE from 'three';
import {createKnight,RIG} from './knight-geometry.mjs';
const color={hide:0x976d48,dark:0x634936,edge:0xc2a47e,linen:0xd9cbb0,ink:0x373a38,brass:0xb49b61,clay:0x58596b,slate:0x444655};
const v=a=>new THREE.Vector3(...a);
const mat=(c,extra={})=>new THREE.MeshStandardMaterial({color:c,roughness:.9,flatShading:true,...extra});
function solid(g,n,geo,c,p=[0,0,0],s=[1,1,1],r=[0,0,0],extra={}){
 const m=new THREE.Mesh(geo,mat(c,extra));m.name=n;m.position.set(...p);m.scale.set(...s);m.rotation.set(...r);g.add(m);return m;
}
function box(g,n,p,s,c,r=[0,0,0]){return solid(g,n,new THREE.BoxGeometry(...s),c,p,[1,1,1],r);}
function cuff(g,n,p,h,a,b,c,s=[1,1,1]){return solid(g,n,new THREE.CylinderGeometry(a,b,h,10,1),c,p,s);}
function patch(g,n,points,c){
 // Closed thin shaped leather or fabric panel. Body-local, not a loose collider.
 const N=points.length,verts=[...points,...points.map(([x,y,z])=>[x,y,z-.012])].flat(),f=[];
 for(let i=1;i<N-1;i++)f.push(0,i,i+1,N,N+i+1,N+i);
 for(let i=0;i<N;i++){const j=(i+1)%N;f.push(i,N+i,j,j,N+i,N+j);}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));geo.setIndex(f);geo.computeVertexNormals();
 return solid(g,n,geo,c,[0,0,0],[1,1,1],[0,0,0],{side:THREE.DoubleSide});
}
function body(p,team){
 const ps=[],cs=[],tint=new THREE.Color();
 for(let i=0;i<p.faces.length;i++){
  const leg=/thigh|shin/.test(p.part),foot=p.part.endsWith('foot');
  tint.setHex(p.id==='wobbler-eyes'?p.colors[i]:leg?0x65564b:foot?color.ink:p.colors[i]);
  for(const idx of p.faces[i]){ps.push(...p.vertices[idx]);cs.push(tint.r,tint.g,tint.b);}
 }
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(ps,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(cs,3));geo.computeVertexNormals();
 const m=new THREE.Mesh(geo,mat(0xffffff,{vertexColors:true,side:THREE.DoubleSide}));m.name=p.id;return m;
}
function cap(head,accent){
 // Full soft sculpted crown above the eyes, broad folded band, slumped point at rear.
 const geo=new THREE.LatheGeometry([[0,0],[.245,0],[.289,.055],[.277,.135],[.214,.215],[.11,.26],[0,.275]].map(([r,y])=>new THREE.Vector2(r,y)),12);
 const pos=geo.attributes.position;for(let i=0;i<pos.count;i++){const y=pos.getY(i);pos.setZ(i,pos.getZ(i)-.12*(y/.275)**2);pos.setX(i,pos.getX(i)+.055*(y/.275)**2);}geo.computeVertexNormals();
 solid(head,'soft-cap-crown',geo,0x927c60,[0,.13,-.005],[1,1,1.04],[0,0,0],{side:THREE.DoubleSide});
 cuff(head,'soft-cap-band',[0,.144,-.006],.075,.273,.255,color.dark,[1,1,1.06]);
 patch(head,'cap-team-tab',[[.245,.121,-.070],[.272,.142,-.052],[.270,.216,-.047],[.231,.213,-.064]],accent);
 // A real faceted black mustache sits against the head surface; no
 // mouth or eyebrows. The eyes keep their original expressive rig.
 const shade=0x161719;
 const wing=[[-.004,-.055,.248],[.040,-.036,.249],[.081,-.052,.243],[.125,-.072,.226],[.152,-.056,.210],[.148,-.098,.213],[.105,-.111,.226],[.056,-.108,.239],[.007,-.082,.246]];
 for(const sign of [-1,1])patch(head,'mustache-'+(sign<0?'left':'right'),wing.map(([x,y,z])=>[x*sign,y,z]),shade);
}
function outfit(m,accent){
 const t=m.get('torso'),p=m.get('pelvis');cap(m.get('head'),accent);
 // Sculpted apron wraps the front and both sides of the existing block torso.
 patch(t,'apron-bib',[[-.20,.232,.17],[.20,.232,.17],[.255,-.125,.189],[.21,-.255,.204],[-.21,-.255,.204],[-.255,-.125,.189]],color.hide);
 for(const s of [-1,1]){
  box(t,'apron-strap-'+s,[s*.165,.224,.16],[.056,.13,.04],color.dark,[.48,0,s*.14]);
  box(t,'apron-back-strap-'+s,[s*.178,.027,-.17],[.056,.49,.038],color.dark,[0,0,s*.38]);
  box(t,'strap-button-'+s,[s*.165,.19,.201],[.038,.036,.016],color.brass);
  patch(t,'apron-side-'+s,[[s*.21,.18,.174],[s*.288,.13,.09],[s*.29,-.21,.09],[s*.24,-.25,.19]],color.hide);
  cuff(m.get((s<0?'left':'right')+' forearm'),'rolled-cuff-'+s,[0,-.05,0],.17,.094,.084,color.linen);
  cuff(m.get((s<0?'left':'right')+' shin'),'ankle-wrap-'+s,[0,-.126,0],.12,.104,.102,color.dark,[1,1,1.1]);
 }
 box(p,'utility-belt',[0,.088,0],[.56,.075,.348],color.dark);
 box(p,'belt-buckle',[0,.09,.19],[.078,.063,.029],color.brass);
 patch(p,'apron-skirt',[[-.25,.052,.18],[.25,.052,.18],[.238,-.25,.218],[.055,-.29,.232],[-.22,-.25,.218]],color.hide);
 patch(p,'apron-repair-patch',[[-.19,-.10,.23],[-.065,-.105,.231],[-.05,-.21,.242],[-.18,-.21,.239]],accent);
 for(let i=0;i<3;i++)box(p,'repair-stitch-'+i,[-.177+i*.048,-.113,.244],[.022,.008,.01],color.linen,[0,0,-.3]);
 box(t,'bib-team-patch',[.102,.088,.202],[.092,.07,.018],accent,[0,0,-.10]);
 // Bulky padded storage satchel at hip, not a working mechanism.
 const satchel=new THREE.Group();satchel.name='cartoon-prop-pouch';satchel.position.set(-.31,-.02,-.075);satchel.rotation.z=-.13;p.add(satchel);
 solid(satchel,'pouch-bag',new THREE.IcosahedronGeometry(1,1),color.dark,[0,0,0],[.153,.183,.14]);
 cuff(satchel,'pouch-rim',[0,.108,0],.07,.145,.127,color.edge,[1,1,.95]);
 patch(satchel,'pouch-flap',[[-.132,.12,.112],[.132,.12,.112],[.102,-.017,.148],[-.102,-.017,.148]],color.hide);
 box(satchel,'pouch-clasp',[0,-.01,.158],[.056,.045,.02],color.brass);
}
// A deliberately exaggerated cartoon fuse path, shared with the flight art.
export function makeCartoonStem(){
 return new THREE.CatmullRomCurve3([[0,.191,0],[.041,.239,0],[.109,.247,.006],[.138,.300,.014]].map(v));
}
export function makeCartoonProp(){
 const g=new THREE.Group();g.name='round-cartoon-prop';
 solid(g,'round-shell',new THREE.IcosahedronGeometry(.176,2),color.clay,[0,0,0],[1,1,1]);
 cuff(g,'cartoon-top',[0,.163,0],.08,.044,.058,color.slate);
 const curve=makeCartoonStem(),tip=curve.getPoint(1);
 solid(g,'curled-stem',new THREE.TubeGeometry(curve,8,.014,5,false),color.linen);
 solid(g,'fuse-knot',new THREE.OctahedronGeometry(.021),color.edge,tip.toArray(),[.90,1.18,.90]);
 return g;
}
function arm(m,side,handTarget,bendHint){
 const sign=side==='left'?-1:1,shoulder=v([sign*.39,1.8,0]),hand=v(handTarget),dir=hand.clone().sub(shoulder),d=dir.length(),a=.45,b=.47;
 if(d>=a+b||d<=Math.abs(a-b))throw Error('preview arm out of reach');dir.normalize();
 const along=(a*a-b*b+d*d)/(2*d),height=Math.sqrt(a*a-along*along),bend=v(bendHint);bend.addScaledVector(dir,-bend.dot(dir)).normalize();
 const elbow=shoulder.clone().addScaledVector(dir,along).addScaledVector(bend,height),upper=elbow.clone().sub(shoulder).normalize(),lower=hand.clone().sub(elbow).normalize(),down=v([0,-1,0]);
 const set=(name,at,q)=>{const g=m.get(side+' '+name);g.position.copy(at);g.quaternion.copy(q);};
 const uq=new THREE.Quaternion().setFromUnitVectors(down,upper),lq=new THREE.Quaternion().setFromUnitVectors(down,lower);
 set('upper arm',shoulder.clone().addScaledVector(upper,.225),uq);set('forearm',elbow.clone().addScaledVector(lower,.1875),lq);set('hand',hand,lq);
 return [shoulder.distanceTo(elbow),elbow.distanceTo(hand)];
}
export function modelStats(root){
 let meshes=0,triangles=0,finite=true;root.traverse(o=>{if(!o.isMesh)return;meshes++;const p=o.geometry.getAttribute('position');triangles+=(o.geometry.index?.count??p.count)/3;for(const x of p.array)if(!Number.isFinite(x))finite=false;});
 root.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(root);return {meshes,triangles,finite,bounds:{min:bounds.min.toArray(),max:bounds.max.toArray()}};
}
export function createPowderJuggler(team='red'){
 if(!['red','blue'].includes(team))throw Error('invalid team');
 const root=new THREE.Group(),mounts=new Map(),accent=team==='red'?0xae4c44:0x487fac;
 for(const [name,,at] of RIG){const mount=new THREE.Group();mount.name='mount:'+name;mount.position.set(...at);root.add(mount);mounts.set(name,mount);}
 for(const p of createKnight(team).pieces.filter(p=>p.kind==='body'))mounts.get(p.part).add(body(p,team));
 outfit(mounts,accent);
 const hand=mounts.get('right hand'),prop=makeCartoonProp();
 // Palm-relative prop center, oriented above the hand; shell touches palm, not wrist.
 const socket=new THREE.Group();socket.name='prop-socket';hand.add(socket);socket.add(prop);prop.position.set(0,.235,0);
 let pose,fit;
 function setPose(p='ready'){
  if(!['ready','throw'].includes(p))throw Error('invalid pose');pose=p;
  const throwing=p==='throw';
  fit={left:arm(mounts,'left',throwing?[-.71,1.42,.25]:[-.43,1.20,.32],[-1,-.5,-.15]),right:arm(mounts,'right',throwing?[.68,2.13,-.20]:[.45,1.30,.48],[1,.2,-.6])};
  // The wrist follows the forearm. Counter-orient the prop socket independently.
  socket.quaternion.copy(hand.quaternion).invert();
  const pad=throwing?[.075,.207,.048]:[.022,.215,.022];
  prop.position.set(...pad).setLength(.235);
  mounts.get('head').rotation.y=throwing?.12:-.12;
  root.updateMatrixWorld(true);
 }
 function stats(){const z=new THREE.Vector3(0,-1,0),a=z.clone().applyQuaternion(hand.quaternion),b=z.clone().applyQuaternion(mounts.get('right forearm').quaternion);return {team,pose,fit,eyeVisible:root.getObjectByName('wobbler-eyes').visible,gripError:socket.getWorldPosition(new THREE.Vector3()).distanceTo(hand.getWorldPosition(new THREE.Vector3())),propOffset:prop.position.length(),wristAlignment:a.dot(b),...modelStats(root)};}
 setPose();return {root,mounts,prop,socket,setPose,stats};
}
