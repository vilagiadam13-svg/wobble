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
  const c=piece.id==='wobbler-eyes'||skin?piece.colors[i]:piece.part.endsWith('foot')?palette.boot:piece.part.endsWith('thigh')||piece.part.endsWith('shin')?0x403d36:piece.part.endsWith('upper arm')?team==='blue'?0x3c6485:0x984d40:0x594e41;
  col.setHex(c);for(const j of piece.faces[i]){positions.push(...piece.vertices[j]);colors.push(col.r,col.g,col.b);}
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.computeVertexNormals();
 const m=new THREE.Mesh(g,material(0xffffff,{vertexColors:true,side:THREE.DoubleSide}));m.name=piece.id;return m;
}
// Sculpted polygon surfaces with intentionally varied facet colors. Each
// ring is an authored cross-section; no sphere stretched over the head.
function loft(parent,id,rings,colors,{closed=true,caps=false}={}){
 const positions=[],tints=[],c=new THREE.Color(),n=rings[0].length;
 const tri=(a,b,d,color)=>{c.setHex(color);for(const p of [a,b,d]){positions.push(...p);tints.push(c.r,c.g,c.b);}};
 for(let k=0;k<rings.length-1;k++)for(let i=0;i<(closed?n:n-1);i++){
  const j=(i+1)%n,a=rings[k][i],b=rings[k][j],d=rings[k+1][i],e=rings[k+1][j],color=colors[(i+2*k)%colors.length];
  tri(a,b,d,color);tri(b,e,d,colors[(i+2*k+(i%3===0?1:0))%colors.length]);
 }
 if(caps)for(const k of [0,rings.length-1]){const r=rings[k],mid=r.reduce((a,p)=>a.map((x,i)=>x+p[i]/n),[0,0,0]);for(let i=0;i<n;i++)tri(mid,r[i],r[(i+1)%n],colors[i%colors.length]);}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(tints,3));geo.computeVertexNormals();
 const m=solid(parent,id,geo,0xffffff);m.material.vertexColors=true;m.material.side=THREE.DoubleSide;return m;
}
function cord(parent,id,points,r,color,closed=false){
 const positions=[],indices=[],n=5;
 for(let i=0;i<points.length;i++){
  const p=vec(points[i]),before=vec(points[closed?(i+points.length-1)%points.length:Math.max(i-1,0)]),after=vec(points[closed?(i+1)%points.length:Math.min(i+1,points.length-1)]),t=after.sub(before).normalize(),u=new THREE.Vector3(0,0,1);
  if(Math.abs(t.dot(u))>.92)u.set(1,0,0);u.addScaledVector(t,-u.dot(t)).normalize();const w=new THREE.Vector3().crossVectors(t,u);
  for(let j=0;j<n;j++){const a=j*Math.PI*2/n;positions.push(...p.clone().addScaledVector(u,r*Math.cos(a)).addScaledVector(w,r*Math.sin(a)).toArray());}
 }
 for(let i=0;i<(closed?points.length:points.length-1);i++)for(let j=0;j<n;j++){const a=i*n+j,b=i*n+(j+1)%n,d=((i+1)%points.length)*n+j,e=((i+1)%points.length)*n+(j+1)%n;indices.push(a,b,d,b,e,d);}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setIndex(indices);geo.computeVertexNormals();return solid(parent,id,geo,color);
}
const clothTones=[0xb17a48,0xb98551,0xa36c40,0xc08d58,0x96633c,0xa87446];
const seamTone=0x6a462f;
function hood(head,accent){
 // Aperture remains in front of the eyes, with a projecting brow, broad
 // cheek walls, pointed crown and genuine depth from lip to back.
 const aperture=[
  [0,.205,.365],[.141,.186,.367],[.231,.112,.341],[.251,-.032,.322],[.217,-.169,.345],[.113,-.224,.361],
  [0,-.238,.372],[-.113,-.224,.361],[-.217,-.169,.345],[-.251,-.032,.322],[-.231,.112,.341],[-.141,.186,.367]];
 const lip=[
  [0,.257,.388],[.168,.238,.387],[.282,.151,.350],[.300,-.042,.334],[.257,-.202,.364],[.126,-.265,.393],
  [0,-.278,.405],[-.126,-.265,.393],[-.257,-.202,.364],[-.300,-.042,.334],[-.282,.151,.350],[-.168,.238,.387]];
 const crown=[
  [0,.408,-.065],[.193,.322,.032],[.300,.208,.071],[.326,-.025,.032],[.291,-.210,.002],[.142,-.271,.112],
  [0,-.285,.143],[-.142,-.271,.112],[-.291,-.210,.002],[-.326,-.025,.032],[-.300,.208,.071],[-.193,.322,.032]];
 const back=[
  [0,.345,-.211],[.174,.275,-.222],[.275,.153,-.204],[.283,-.039,-.220],[.216,-.191,-.211],[.112,-.247,-.178],
  [0,-.259,-.169],[-.112,-.247,-.178],[-.216,-.191,-.211],[-.283,-.039,-.220],[-.275,.153,-.204],[-.174,.275,-.222]];
 const closure=back.map(([x,y,z])=>[x*.37,y*.52+.035,-.310]);
 loft(head,'hood-crown',[lip,crown,back,closure],clothTones,{caps:false});
 // Closing rear fan is tucked behind head; front remains a true open hole.
 loft(head,'hood-back-and-cheeks',[closure,closure.map(([x,y,z])=>[x*.02,.035+y*.02,z-.008])],[0x98633e,0x825232],{caps:true});
 loft(head,'hood-thick-lip',[lip,aperture,aperture.map(([x,y,z])=>[x*.98,y*.96,z-.042])],[0x966239,0x70472e,0x835634,0xb8844f]);
 cord(head,'hood-opening-binding',lip,.012,0xc39661,true);
 cord(head,'hood-crown-seam',[lip[0],crown[0],back[0],closure[0]],.009,seamTone);
 for(const sign of [-1,1]){
  const i=sign===1?2:10,j=sign===1?4:8;
  cord(head,'hood-side-fold-'+sign,[crown[i],[(crown[i][0]+lip[j][0])*.5,-.05,.17],lip[j]],.009,0x875a37);
 }
 // Short colored cloth tabs are integrated into the mantle, not a helmet band.
}
function torsoArmor(t,accent){
 const shellRings=[
  [[-.245,-.279,.147],[0,-.287,.181],[.245,-.279,.147],[.286,-.275,0],[.225,-.267,-.166],[0,-.275,-.190],[-.225,-.267,-.166],[-.286,-.275,0]],
  [[-.282,-.095,.177],[0,-.122,.205],[.282,-.095,.177],[.322,-.087,0],[.262,-.082,-.182],[0,-.095,-.214],[-.262,-.082,-.182],[-.322,-.087,0]],
  [[-.284,.104,.170],[0,.077,.197],[.284,.104,.170],[.315,.096,0],[.264,.098,-.174],[0,.109,-.202],[-.264,.098,-.174],[-.315,.096,0]],
  [[-.229,.244,.156],[0,.212,.171],[.229,.244,.156],[.258,.248,0],[.217,.249,-.145],[0,.242,-.173],[-.217,.249,-.145],[-.258,.248,0]]];
 loft(t,'leather-jerkin',shellRings,[0x4c382a,0x604535,0x73513a,0x543d2e,0x684936],{caps:true});
 // Broad angular shoulder cowl: high neckline, shoulder crests, then
 // low irregular front bib and short rear cape. Separate layers have real volume.
 const neck=[[0,.312,.149],[.132,.307,.124],[.190,.301,.064],[.190,.307,-.049],[.130,.311,-.132],[0,.309,-.167],[-.130,.311,-.132],[-.190,.307,-.049],[-.190,.301,.064],[-.132,.307,.124]];
 const shoulder=[[0,.183,.249],[.195,.214,.231],[.392,.214,.151],[.416,.212,-.069],[.253,.219,-.217],[0,.197,-.253],[-.253,.219,-.217],[-.416,.212,-.069],[-.392,.214,.151],[-.195,.214,.231]];
 const hem=[[0,-.061,.274],[.202,.035,.256],[.422,.105,.170],[.438,.087,-.084],[.270,.029,-.245],[0,-.034,-.278],[-.270,.029,-.245],[-.438,.087,-.084],[-.422,.105,.170],[-.202,.035,.256]];
 const underside=hem.map(([x,y,z])=>[x*.96,y+.028,z*.94]);
 loft(t,'shoulder-mantle',[neck,shoulder,hem,underside],[0x9a663d,0xb27d4b,0x865635,0xa47143,0x785034,0xa06b40]);
 cord(t,'mantle-bound-hem',hem,.016,0xb78c55,true);
 cord(t,'mantle-neck-seam',neck,.012,0x765034,true);
 // Raised cloth folds continue from the collar into the cape rather than
 // covering the chest with stacked rectangular plates.
 for(const i of [1,3,7,9])cord(t,'mantle-fold-'+i,[neck[i],shoulder[i],hem[i]],.009,0x7d5234);
 const bib=[[[-.18,.13,.256],[0,.115,.28],[.18,.13,.256]], [[-.145,.005,.268],[0,-.047,.298],[.145,.005,.268]], [[-.09,-.092,.231],[0,-.13,.263],[.09,-.092,.231]]];
 loft(t,'hoodie-front-bib',bib,[0xb88550,0x9b683e,0xc08c56,0xaa7546],{closed:false});
 cord(t,'bib-fold',[bib[0][0],bib[1][1],bib[2][1],bib[1][2]],.009,0x8e5c38);
 // Small tie, metal clasp, team-colored fabric tucked into the cowl.
 for(const sign of [-1,1]){
  cord(t,'hood-tie-'+sign,[[sign*.075,.21,.272],[sign*.047,.10,.305],[sign*.090,.045,.300]],.012,0x5b3e2d);
  solid(t,'mantle-clasp-'+sign,new THREE.DodecahedronGeometry(.028,0),0xc0a172,[sign*.071,.206,.28],[1,1,.48]);
 }
 const tabRings=[[[-.06,.02,.28],[.06,.02,.28]], [[-.045,-.066,.28],[.045,-.066,.28]],[[0,-.095,.262],[.001,-.095,.262]]];
 loft(t,'team-tab',tabRings,[accent],{closed:false});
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
