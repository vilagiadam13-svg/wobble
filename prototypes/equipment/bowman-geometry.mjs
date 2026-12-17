// Visual-only body-local equipment model. +Z is the neutral rig's front.
// Reuses the accepted Footman body and eye geometry, never its steel plates.
import * as THREE from 'three';
import {createKnight,RIG} from './knight-geometry.mjs';
export const BOW_TIPS=[[0,-.79,-.19],[0,.79,-.19]];
const palette={leather:0x805031,light:0xa26b40,dark:0x4d3023,edge:0xc38a51,cloth:0x605447,boot:0x49382d,metal:0xa6a098,wood:0x9b6840,woodLight:0xc49a61,string:0xd9ccb1};
const vec=a=>new THREE.Vector3(...a);
const material=(color,extra={})=>new THREE.MeshStandardMaterial({color,roughness:.88,flatShading:true,...extra});
function solid(parent,id,g,color,p=[0,0,0],scale=[1,1,1],rot=[0,0,0]){
 const m=new THREE.Mesh(g,material(color));m.name=id;m.position.set(...p);m.scale.set(...scale);m.rotation.set(...rot);parent.add(m);return m;
}
function box(parent,id,p,s,color,rot=[0,0,0]){return solid(parent,id,new THREE.BoxGeometry(...s),color,p,[1,1,1],rot);}
function cylinder(parent,id,p,h,rt,rb,scale,color,n=8){return solid(parent,id,new THREE.CylinderGeometry(rt,rb,h,n,1),color,p,scale);}
function segment(parent,id,a,b,r0,r1,color,n=6){
 a=vec(a);b=vec(b);const delta=b.clone().sub(a);
 const m=cylinder(parent,id,a.clone().add(b).multiplyScalar(.5).toArray(),delta.length(),r1,r0,[1,1,1],color,n);
 m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());return m;
}
function baseMesh(piece,team){
 const positions=[],colors=[],col=new THREE.Color();
 for(let i=0;i<piece.faces.length;i++){
  const skin=piece.part==='head'||piece.part.endsWith('hand');
  const c=piece.id==='wobbler-eyes'||skin?piece.colors[i]:piece.part.endsWith('foot')?palette.boot:piece.part.endsWith('thigh')||piece.part.endsWith('shin')?0x63554a:team==='blue'?0x586e80:0x815b50;
  col.setHex(c);for(const j of piece.faces[i]){positions.push(...piece.vertices[j]);colors.push(col.r,col.g,col.b);}
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.computeVertexNormals();
 const m=new THREE.Mesh(g,material(0xffffff,{vertexColors:true,side:THREE.DoubleSide}));m.name=piece.id;return m;
}
function hood(head,accent){
 // Top cap plus side/back skirt; leave actual eyes and entire lower face open.
 const cap=solid(head,'hood-crown',new THREE.SphereGeometry(.278,12,5,0,Math.PI*2,0,1.10),palette.leather,[0,.015,-.015],[1,1.08,1.02]);
 cap.material.side=THREE.DoubleSide;
 const skirt=solid(head,'hood-back-and-cheeks',new THREE.SphereGeometry(.277,12,5,Math.PI*.78,Math.PI*1.44,1.10,1.18),palette.dark,[0,.015,-.015],[1,1.08,1.02]);skirt.material.side=THREE.DoubleSide;
 // A narrow seam follows the crown, not a helmet visor.
 const brim=solid(head,'hood-brow-seam',new THREE.TorusGeometry(.244,.018,5,16,Math.PI*.86),palette.edge,[0,.147,.027],[1,1,.7],[Math.PI/2,0,Math.PI*.07]);
 const band=cylinder(head,'hood-team-band',[0,.171,-.009],.036,.225,.245,[1,1,1.04],accent,12);
 return [cap,skirt,brim,band];
}
function torsoArmor(t,accent){
 const shell=cylinder(t,'leather-jerkin',[0,-.007,0],.49,.31,.272,[1,1,.65],palette.leather,8);
 // Flat overlapping chest panels mounted on the front, distinct from steel.
 for(let i=0;i<3;i++){
  const y=.142-i*.145,w=.48-i*.025;
  box(t,'jerkin-panel-'+i,[0,y,.181],[w,.143,.055],i===0?palette.light:palette.leather,[0,0,0]);
  box(t,'jerkin-seam-'+i,[0,y-.059,.214],[w-.035,.013,.012],palette.dark);
  for(const s of [-1,1])box(t,'stitch-'+i+'-'+s,[s*(w*.42),y,.215],[.012,.055,.012],palette.edge);
 }
 for(const s of [-1,1]){
  box(t,'shoulder-strap-'+s,[s*.207,.219,.147],[.077,.15,.080],palette.dark,[.48,0,s*.14]);
  box(t,'shoulder-fastener-'+s,[s*.205,.18,.208],[.040,.038,.020],palette.metal);
 }
 box(t,'team-tab',[0,.166,.218],[.102,.074,.013],accent);
 return shell;
}
function beltAndLegs(m,accent){
 const p=m.get('pelvis');cylinder(p,'waist-belt',[0,.083,0],.090,.294,.294,[1,1,.62],palette.dark,8);
 box(p,'belt-buckle',[0,.083,.194],[.098,.080,.030],palette.metal);
 box(p,'belt-buckle-inset',[0,.083,.211],[.054,.040,.008],palette.dark);
 for(const s of [-1,1]){
  const side=s<0?'left':'right';
  box(p,side+'-leather-skirt',[s*.146,-.075,.184],[.244,.218,.048],palette.leather,[.14,0,s*.07]);
  cylinder(m.get(side+' shin'),side+'-boot-cuff',[0,-.087,0],.27,.110,.106,[1,1,1.08],palette.boot,8);
  cylinder(m.get(side+' shin'),side+'-boot-trim',[0,.051,0],.048,.119,.119,[1,1,1.08],palette.dark,8);
 }
 box(p,'belt-pouch',[.29,-.006,-.025],[.13,.185,.16],palette.dark,[0,0,-.08]);
 box(p,'belt-pouch-flap',[.30,.063,.056],[.145,.080,.035],palette.light);
 box(p,'team-belt-tail',[-.17,-.16,.217],[.103,.118,.020],accent);
}
function bracers(m){
 for(const side of ['left','right']){
  const g=m.get(side+' forearm'),heavy=side==='left';
  cylinder(g,side+'-leather-bracer',[0,0,0],heavy?.30:.19,heavy?.111:.093,.092,[1,1,1.10],palette.dark,8);
  for(const y of heavy?[-.10,.10]:[-.057,.057])cylinder(g,side+'-bracer-strap-'+y,[0,y,0],.039,.117,.117,[1,1,1.07],palette.light,8);
  if(heavy)box(g,'bow-arm-guard',[0,0,.117],[.132,.23,.034],palette.leather);
 }
}
function quiver(t,accent){
 const q=new THREE.Group();q.name='back-quiver';q.position.set(.13,-.04,-.245);q.rotation.z=-.29;t.add(q);
 cylinder(q,'quiver-body',[0,.04,0],.69,.105,.076,[1,1,.84],palette.dark,8);
 cylinder(q,'quiver-mouth',[0,.39,0],.085,.121,.121,[1,1,.84],palette.light,8);
 cylinder(q,'quiver-bottom',[0,-.30,0],.065,.082,.084,[1,1,.84],palette.leather,8);
 for(const y of [-.16,.25])cylinder(q,'quiver-wrap-'+y,[0,y,0],.041,.112,.112,[1,1,.84],palette.leather,8);
 for(let i=0;i<3;i++){
  const x=(i-1)*.056,z=(i%2)*.036-.018,top=.69+i*.045;
  segment(q,'quiver-arrow-'+i,[x,.28,z],[x,top,z],.009,.009,palette.woodLight,6);
  for(let j=0;j<3;j++)box(q,'quiver-fletch-'+i+'-'+j,[x,top-.063,z],[.064,.095,.008],i===1?accent:0xe1d6b7,[0,j*Math.PI/3,0]);
 }
 box(t,'quiver-cross-strap',[0,.02,.223],[.060,.58,.020],palette.dark,[0,0,-.62]);
}
function bow(left){
 const g=new THREE.Group();g.name='bow';left.add(g);
 const points=[[0,-.79,-.19],[0,-.63,-.042],[0,-.41,.054],[0,-.18,.035],[0,0,0],[0,.18,.035],[0,.41,.054],[0,.63,-.042],[0,.79,-.19]];
 // Continuous faceted limb silhouette: one indexed swept tube, no visible segment seams.
 const vertices=[],indices=[],n=8;
 for(let i=0;i<points.length;i++){
  const p=vec(points[i]),t=vec(points[Math.min(i+1,points.length-1)]).sub(vec(points[Math.max(0,i-1)])).normalize(),u=new THREE.Vector3(1,0,0),w=new THREE.Vector3().crossVectors(t,u).normalize(),r=.018+.024*(1-Math.abs(i-4)/4);
  for(let j=0;j<n;j++){const a=j*Math.PI*2/n;vertices.push(...p.clone().addScaledVector(u,r*Math.cos(a)).addScaledVector(w,r*.74*Math.sin(a)).toArray());}
 }
 for(let i=0;i<points.length-1;i++)for(let j=0;j<n;j++){const a=i*n+j,b=i*n+(j+1)%n,c=b+n,d=a+n;indices.push(a,b,d,b,c,d);}
 for(let j=1;j<n-1;j++){indices.push(0,j+1,j);const a=(points.length-1)*n;indices.push(a,a+j,a+j+1);}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geo.setIndex(indices);geo.computeVertexNormals();const limb=solid(g,'bow-wood-limbs',geo,palette.wood);limb.material.side=THREE.DoubleSide;
 cylinder(g,'bow-grip',[0,0,0],.22,.047,.047,[1,1,.8],palette.dark,8);
 for(const y of [-.086,-.043,0,.043,.086])cylinder(g,'grip-wrap-'+y,[0,y,0],.012,.050,.050,[1,1,.8],palette.light,8);
 return g;
}
function solveArm(m,side,handTarget,bendHint){
 const sign=side==='left'?-1:1,shoulder=new THREE.Vector3(sign*.39,1.8,0),hand=vec(handTarget),dir=hand.clone().sub(shoulder),d=dir.length(),a=.45,b=.47;
 if(d>=a+b||d<=Math.abs(a-b))throw Error('preview arm target outside nominal reach');
 dir.normalize();const along=(a*a-b*b+d*d)/(2*d),height=Math.sqrt(a*a-along*along),bend=vec(bendHint);
 bend.addScaledVector(dir,-bend.dot(dir)).normalize();const elbow=shoulder.clone().addScaledVector(dir,along).addScaledVector(bend,height);
 const upper=elbow.clone().sub(shoulder).normalize(),lower=hand.clone().sub(elbow).normalize(),down=new THREE.Vector3(0,-1,0);
 const place=(name,pos,q)=>{const g=m.get(side+' '+name);g.position.copy(pos);g.quaternion.copy(q);};
 const uq=new THREE.Quaternion().setFromUnitVectors(down,upper),lq=new THREE.Quaternion().setFromUnitVectors(down,lower);
 place('upper arm',shoulder.clone().addScaledVector(upper,.225),uq);
 place('forearm',elbow.clone().addScaledVector(lower,.1875),lq);place('hand',hand,lq);
 return {upper:shoulder.distanceTo(elbow),lower:elbow.distanceTo(hand)};
}
function disposeChildren(g){g.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});g.clear();}
export function createBowman(team='blue'){
 const root=new THREE.Group();root.name='bowman';const mounts=new Map(),accent=team==='blue'?0x386f9e:0xa3443d;
 for(const [name,,at] of RIG){const g=new THREE.Group();g.name='mount:'+name;g.position.set(...at);root.add(g);mounts.set(name,g);}
 for(const p of createKnight(team).pieces.filter(p=>p.kind==='body'))mounts.get(p.part).add(baseMesh(p,team));
 hood(mounts.get('head'),accent);torsoArmor(mounts.get('torso'),accent);beltAndLegs(mounts,accent);bracers(mounts);quiver(mounts.get('torso'),accent);
 const weapon=bow(mounts.get('left hand')),stringGroup=new THREE.Group();stringGroup.name='bow-string-and-nocked-arrow';weapon.add(stringGroup);
 let pose='ready',fit;
 function setPose(next='ready'){
  if(!['ready','draw'].includes(next))throw Error('unknown bowman pose');pose=next;
  const draw=pose==='draw',left=draw?[-1.00,1.64,.27]:[-.55,1.12,.28],right=draw?[-.075,1.64,.27]:[.40,1.09,.22];
  fit={left:solveArm(mounts,'left',left,draw?[0,-1,-.15]:[-1,0,0]),right:solveArm(mounts,'right',right,draw?[1,.65,-.55]:[1,0,0])};
  // Bow grip at palm origin; bow faces away from the drawing palm.
  const aim=draw?vec(left).sub(vec(right)).normalize():new THREE.Vector3(-.25,0,1).normalize();
  mounts.get('left hand').quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),aim);
  mounts.get('head').rotation.y=draw?-.72:0;
  root.updateMatrixWorld(true);disposeChildren(stringGroup);
  const notch=draw?weapon.worldToLocal(mounts.get('right hand').getWorldPosition(new THREE.Vector3())).toArray():[0,0,-.19];
  for(let i=0;i<2;i++)segment(stringGroup,'bow-string-'+i,BOW_TIPS[i],notch,.0055,.0055,palette.string,5);
  if(draw){
   segment(stringGroup,'nocked-arrow-shaft',notch,[0,0,.13],.010,.010,palette.woodLight,6);
   segment(stringGroup,'nocked-arrow-head',[0,0,.13],[0,0,.225],.026,0,palette.metal,4);
   for(let i=0;i<3;i++)box(stringGroup,'nocked-arrow-fletch-'+i,[0,0,notch[2]+.085],[.056,.012,.12],i===1?accent:0xe1d6b7,[0,0,i*Math.PI/3]);
  }
  root.updateMatrixWorld(true);
 }
 function stats(){
  let meshes=0,triangles=0,finite=true;root.traverse(o=>{if(!o.isMesh)return;meshes++;const p=o.geometry.getAttribute('position');triangles+=(o.geometry.index?.count??p.count)/3;for(const x of p.array)if(!Number.isFinite(x))finite=false;});
  const right=mounts.get('right hand').getWorldPosition(new THREE.Vector3()),left=mounts.get('left hand').getWorldPosition(new THREE.Vector3());
  return {team,pose,meshes,triangles,finite,fit,gripError:weapon.getWorldPosition(new THREE.Vector3()).distanceTo(left),drawDistance:left.distanceTo(right),hasArrow:!!root.getObjectByName('nocked-arrow-shaft'),eyeVisible:root.getObjectByName('wobbler-eyes').visible};
 }
 setPose();
 return {root,mounts,weapon,setPose,stats,dispose:()=>disposeChildren(root)};
}
