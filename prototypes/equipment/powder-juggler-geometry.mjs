// Actual Three.js visual fitting study only; no physics or projectile behavior.
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {createKnight,RIG} from './knight-geometry.mjs';
const color={hide:0x705543,dark:0x473b32,edge:0xb29369,linen:0xd9cbb0,ink:0x343936,brass:0xba9d59,clay:0x58596b,slate:0x444655};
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
function mustacheWing(head,side){
 // Curve the visible surface over the nominal spherical cheek rather than
 // sinking a flat polygon into it. Battle scales this mount with the head.
 const r=.25,profile=[[.0007,-.055],[.040,-.036],[.081,-.052],[.125,-.072],[.152,-.056],[.148,-.098],[.105,-.111],[.056,-.108],[.007,-.082]];
 const shape=profile.map(([x,y])=>new THREE.Vector2(side*x,y));
 const position=[],center=new THREE.Vector2();
 for(const p of shape)center.add(p);center.divideScalar(shape.length);
 const tip=(p,front)=>[p.x,p.y,Math.sqrt(Math.max(0,r*r-p.x*p.x-p.y*p.y))+(front?.010+.005*(1-Math.min(1,p.distanceTo(center)/.10)):-.0015)];
 const face=(a,b,c,upper=true)=>position.push(...tip(a,upper),...tip(b,upper),...tip(c,upper));
 const halfway=(a,b)=>a.clone().lerp(b,.5);
 for(const [i,j,k] of THREE.ShapeUtils.triangulateShape(shape,[])){
  const a=shape[i],b=shape[j],c=shape[k],ab=halfway(a,b),bc=halfway(b,c),ca=halfway(c,a);
  // A coarse triangle is a chord; split the span so its middle also
  // clears the sphere. Keep the two faceted wings, not a floating card.
  face(a,ab,ca);face(ab,b,bc);face(ca,bc,c);face(ab,bc,ca);
 }
 for(let i=0;i<shape.length;i++){
  const a=shape[i],b=shape[(i+1)%shape.length],m=halfway(a,b);
  for(const [p,q] of [[a,m],[m,b]])position.push(...tip(p,true),...tip(q,true),...tip(p,false),...tip(q,true),...tip(q,false),...tip(p,false));
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(position,3));g.computeVertexNormals();
 return solid(head,'mustache-'+(side<0?'left':'right'),g,0x161719,[0,0,0],[1,1,1],[0,0,0],{side:THREE.DoubleSide});
}
function cap(head,accent){
 // Full soft sculpted crown above the eyes, broad folded band, slumped point at rear.
 const geo=new THREE.LatheGeometry([[0,0],[.245,0],[.289,.055],[.277,.135],[.214,.215],[.11,.26],[0,.275]].map(([r,y])=>new THREE.Vector2(r,y)),12);
 const pos=geo.attributes.position;for(let i=0;i<pos.count;i++){const y=pos.getY(i);pos.setZ(i,pos.getZ(i)-.12*(y/.275)**2);pos.setX(i,pos.getX(i)+.055*(y/.275)**2);}geo.computeVertexNormals();
 solid(head,'soft-cap-crown',geo,0x837456,[0,.13,-.005],[1,1,1.04],[0,0,0],{side:THREE.DoubleSide});
 solid(head,'soft-cap-band',new THREE.CylinderGeometry(.282,.258,.085,12,1,true),color.dark,[0,.144,-.006],[1,1,1.055],[0,0,0],{side:THREE.DoubleSide});
 solid(head,'cap-underturn',new THREE.RingGeometry(.219,.258,12),color.dark,[0,.102,-.006],[1,1.055,1],[Math.PI/2,0,0],{side:THREE.DoubleSide});
 solid(head,'cap-wrapped-binding',new THREE.TorusGeometry(.280,.007,4,12),color.edge,[0,.171,-.006],[1,1.045,1],[Math.PI/2,0,0]);
 const fold=[[-.237,.139],[-.182,.112],[-.128,.128],[-.143,.163],[-.224,.168]];
 patch(head,'cap-band-fold',fold.map(([x,y])=>[x,y,1.055*Math.sqrt((.266+(y-.124)*.282)**2-x*x)+.004]),0x62523e);
 patch(head,'cap-team-tab',[[.262,.124,-.070],[.281,.143,-.052],[.287,.216,-.047],[.275,.210,-.064]],accent);
 // A real faceted black mustache sits against the head surface; no
 // mouth or eyebrows. The eyes keep their original expressive rig.
 for(const side of [-1,1])mustacheWing(head,side);
}
function workShirt(t,cloth){
 // Closed cloth silhouette. Rows bow out over the back/waist rather
 // than treating the entire upper body as a naked team-color box.
 const ring=(y,x,z)=>[[-x*.79,y,z],[x*.79,y,z],[x,y,z*.57],[x,y,-z*.62],[x*.75,y,-z],[-x*.75,y,-z],[-x,y,-z*.62],[-x,y,z*.57]];
 const rows=[ring(-.276,.287,.178),ring(-.18,.306,.192),ring(.09,.305,.178),ring(.226,.289,.173),ring(.275,.258,.151),ring(.284,.172,.12)];
 const positions=[],colors=[];
 const shades=[1.01,.92,.97,.85],colorTmp=new THREE.Color();
 const emit=(a,b,c,k)=>{colorTmp.setHex(cloth).multiplyScalar(shades[k%shades.length]);for(const x of [a,b,c]){positions.push(...x);colors.push(colorTmp.r,colorTmp.g,colorTmp.b);}};
 for(let r=0;r<rows.length-1;r++)for(let i=0;i<8;i++){const j=(i+1)%8;emit(rows[r][i],rows[r][j],rows[r+1][i],i+r);emit(rows[r][j],rows[r+1][j],rows[r+1][i],i+r);}
 for(const r of [0,rows.length-1])for(let i=0;i<8;i++)emit([0,rows[r][0][1],0],rows[r][i],rows[r][(i+1)%8],r+i);
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.computeVertexNormals();
 return solid(t,'cut-workshirt',g,0xffffff,[0,0,0],[1,1,1],[0,0,0],{side:THREE.DoubleSide,vertexColors:true});
}
function shopBoot(m,s){
 const outline=(y,x,z)=>[[-x*.65,y,z],[x*.65,y,z],[x,y,z-.053],[x,y,-.145],[x*.57,y,-.182],[-x*.57,y,-.182],[-x,y,-.145],[-x,y,z-.053]];
 const sole=outline(-.10,.119,.205),welt=outline(-.057,.122,.206),upper=outline(.061,.108,.163),rim=outline(.099,.093,.106);
 const rows=[sole,welt,upper,rim],positions=[],tints=[],c=new THREE.Color();
 const colors=[0x302c28,0x3e3931,0x58483c,0x483e35];
 const tri=(a,b,d,color)=>{c.setHex(color);for(const v of [a,b,d]){positions.push(...v);tints.push(c.r,c.g,c.b);}};
 for(let r=0;r<3;r++)for(let i=0;i<8;i++){const j=(i+1)%8;colorPick(r,i,rows[r][i],rows[r][j],rows[r+1][i]);colorPick(r,i+1,rows[r][j],rows[r+1][j],rows[r+1][i]);}
 function colorPick(r,i,a,b,d){tri(a,b,d,r===0?colors[0]:colors[1+(i%3)]);}
 for(const r of [0,3])for(let i=0;i<8;i++)tri([0,rows[r][0][1],0],rows[r][i],rows[r][(i+1)%8],r===0?colors[0]:colors[1]);
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('color',new THREE.Float32BufferAttribute(tints,3));g.computeVertexNormals();
 solid(m,'work-boot-'+s,g,0xffffff,[0,0,0],[1,1,1],[0,0,0],{side:THREE.DoubleSide,vertexColors:true});
 box(m,'work-boot-lace-'+s,[0,.065,.078],[.10,.017,.024],color.edge,[.05,0,-.04*s]);
}
function outfit(m,accent){
 const t=m.get('torso'),p=m.get('pelvis');cap(m.get('head'),accent);
 const cloth=new THREE.Color(accent).lerp(new THREE.Color(0x34262d),.27).getHex();
 workShirt(t,cloth);
 // The same faceted kind of cloth folds the Bowman uses, in a separate
 // silhouette: apron and neck wrap rather than another armored hood.
 patch(t,'neck-kerchief',[[-.21,.246,.182],[-.133,.293,.200],[.132,.293,.200],[.205,.245,.189],[.126,.202,.228],[-.059,.155,.245],[-.158,.187,.219]],0xd7c9ae);
 patch(t,'kerchief-fold',[[-.149,.186,.230],[-.060,.155,.250],[.056,.181,.239],[.114,.212,.231],[-.034,.201,.234]],0xb29f80);
 // Sculpted apron wraps the front and both sides of the existing block torso.
 patch(t,'apron-bib',[[-.20,.232,.207],[.20,.232,.207],[.255,-.125,.213],[.21,-.255,.205],[-.21,-.255,.205],[-.255,-.125,.213]],color.hide);
 for(const s of [-1,1]){
  box(t,'apron-strap-'+s,[s*.165,.234,.215],[.056,.106,.023],color.dark,[.48,0,s*.14]);
  box(t,'apron-back-strap-'+s,[s*.145,.024,-.190],[.060,.49,.027],color.edge,[0,0,s*.58]);
  box(t,'strap-button-'+s,[s*.165,.196,.231],[.038,.036,.016],color.brass);
  patch(t,'apron-side-'+s,[[s*.21,.18,.208],[s*.305,.13,.116],[s*.303,-.21,.115],[s*.24,-.25,.205]],color.hide);
  const arm=m.get((s<0?'left':'right')+' upper arm'),forearm=m.get((s<0?'left':'right')+' forearm');
  const sleeve=new THREE.LatheGeometry([[0,-.18],[.082,-.18],[.100,-.135],[.111,-.053],[.103,.082],[.099,.157],[.084,.199],[.050,.225],[0,.232]].map(([r,y])=>new THREE.Vector2(r,y)),10);
  solid(arm,'gathered-work-sleeve-'+s,sleeve,cloth,[0,0,0],[1,1,1.05],[0,0,0],{side:THREE.DoubleSide});
  cuff(forearm,'rolled-cuff-'+s,[0,-.038,0],.174,.105,.094,color.linen,[1,1,1.02]);
  cuff(forearm,'cuff-binding-'+s,[0,.026,0],.026,.108,.103,color.edge);
  shopBoot(m.get((s<0?'left':'right')+' foot'),s);
  cuff(m.get((s<0?'left':'right')+' shin'),'ankle-seam-'+s,[0,-.104,0],.026,.108,.106,color.edge,[1,1,1.1]);
  cuff(m.get((s<0?'left':'right')+' shin'),'ankle-wrap-'+s,[0,-.126,0],.12,.104,.102,color.dark,[1,1,1.1]);
 }
 box(p,'utility-belt',[0,.088,0],[.56,.075,.348],color.dark);
 box(p,'belt-buckle',[0,.09,.19],[.090,.070,.034],color.brass);
 box(p,'buckle-recess',[.008,.09,.210],[.054,.031,.011],color.dark);
 patch(p,'apron-skirt',[[-.25,.052,.18],[.25,.052,.18],[.238,-.25,.218],[.055,-.29,.232],[-.22,-.25,.218]],color.hide);
 patch(p,'apron-fold',[[.031,.02,.203],[.105,.008,.214],[.215,-.225,.224],[.13,-.264,.238],[.092,-.251,.240]],0x826550);
 patch(p,'apron-repair-patch',[[-.19,-.10,.23],[-.065,-.105,.231],[-.05,-.21,.242],[-.18,-.21,.239]],accent);
 for(let i=0;i<3;i++)box(p,'repair-stitch-'+i,[-.177+i*.048,-.113,.244],[.022,.008,.01],color.linen,[0,0,-.3]);
 // Pocket top is thick enough to read past the strap and scarf at a distance.
 patch(t,'canvas-bib-pocket',[[-.143,.097,.238],[.105,.097,.239],[.144,-.013,.234],[.09,-.102,.233],[-.105,-.095,.234],[-.139,-.043,.236]],0x9a7a5a);
 box(t,'pocket-rolled-seam',[-.018,.083,.248],[.263,.030,.023],color.edge,[0,0,-.03]);
 // Bulky padded storage satchel at hip, not a working mechanism.
 const satchel=new THREE.Group();satchel.name='cartoon-prop-pouch';satchel.position.set(-.31,-.02,-.075);satchel.rotation.z=-.13;p.add(satchel);
 solid(satchel,'pouch-bag',new THREE.IcosahedronGeometry(1,1),color.dark,[0,0,0],[.153,.183,.14]);
 cuff(satchel,'pouch-rim',[0,.108,0],.07,.145,.127,color.edge,[1,1,.95]);
 patch(satchel,'pouch-flap',[[-.132,.12,.112],[.132,.12,.112],[.102,-.017,.148],[-.102,-.017,.148]],color.hide);
 box(satchel,'pouch-clasp',[0,-.01,.158],[.056,.045,.02],color.brass);
 for(const sign of [-1,1])box(satchel,'bound-pouch-seam-'+sign,[sign*.108,-.052,.101],[.019,.13,.026],color.edge,[.05,0,-sign*.16]);
 const propSleeve=new THREE.Group();propSleeve.name='spare-jar-loop';propSleeve.position.set(.30,.017,-.094);propSleeve.rotation.z=.21;p.add(propSleeve);
 cuff(propSleeve,'spare-jar-sleeve',[0,-.053,0],.168,.112,.083,color.dark,[1,1,.96]);
 solid(propSleeve,'spare-jar-cap',new THREE.CylinderGeometry(.062,.073,.059,8),color.clay,[0,.065,0],[1,1,1]);
 cuff(propSleeve,'spare-jar-band',[0,.004,0],.037,.117,.112,color.edge,[1,1,.97]);
}
// A deliberately exaggerated cartoon fuse path, shared with the flight art.
// Preserve authoring meshes in the workshop. In battle, only one
// vertex-colored garment shell follows each existing ragdoll part.
const bakedMaterial=mat(0xffffff,{vertexColors:true,side:THREE.DoubleSide});
export function bakePowderGarments(mounts){
 for(const [name,mount] of mounts){
  mount.updateWorldMatrix(true,true);
  const inverse=mount.matrixWorld.clone().invert(),geometries=[];
  for(const root of [...mount.children]){
   root.traverse(o=>{
    if(!o.isMesh)return;
    const source=o.geometry,g=source.index?source.toNonIndexed():source.clone(),n=g.attributes.position.count;
    const tint=o.material.color,old=o.material.vertexColors?g.getAttribute('color'):null,colors=new Float32Array(n*3);
    for(let i=0;i<n;i++){colors[i*3]=tint.r*(old?.getX(i)??1);colors[i*3+1]=tint.g*(old?.getY(i)??1);colors[i*3+2]=tint.b*(old?.getZ(i)??1);}
    g.deleteAttribute('uv');g.setAttribute('color',new THREE.BufferAttribute(colors,3));g.applyMatrix4(inverse.clone().multiply(o.matrixWorld));
    geometries.push(g);source.dispose();o.material.dispose();
   });
   mount.remove(root);
  }
  if(geometries.length){
   const merged=mergeGeometries(geometries);for(const g of geometries)g.dispose();
   if(!merged)throw Error('Powder garment mesh attributes did not match');
   const visual=new THREE.Mesh(merged,bakedMaterial);visual.name='powder-garment:'+name;mount.add(visual);
  }
 }
}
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
 const shirt=mounts.get('torso').getObjectByName('body-torso');if(shirt)shirt.scale.setScalar(.78);
 for(const side of ['left','right']){
  const base=mounts.get(side+' foot').getObjectByName('body-'+side+' foot');if(base)base.scale.setScalar(.75);
 }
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
