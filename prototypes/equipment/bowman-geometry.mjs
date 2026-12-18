// Visual-only body-local equipment model. +Z is the neutral rig's front.
// Reuses the accepted Footman body and eye geometry, never its steel plates.
import * as THREE from 'three';
import {createKnight,RIG} from './knight-geometry.mjs';
export const BOW_RISER_X=.058;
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
 // The cowl stops inboard of the rotating upper arms. The cape
 // stays deep fore/aft, but the sleeve openings have real side relief.
 const neck=[[0,.312,.149],[.132,.307,.124],[.190,.301,.064],[.190,.307,-.049],[.130,.311,-.132],[0,.309,-.167],[-.130,.311,-.132],[-.190,.307,-.049],[-.190,.301,.064],[-.132,.307,.124]];
 const shoulder=[[0,.183,.249],[.195,.214,.231],[.273,.236,.149],[.281,.231,-.090],[.235,.219,-.217],[0,.197,-.253],[-.235,.219,-.217],[-.281,.231,-.090],[-.273,.236,.149],[-.195,.214,.231]];
 const hem=[[0,-.061,.274],[.202,.035,.256],[.280,.155,.171],[.285,.154,-.109],[.261,.029,-.245],[0,-.034,-.278],[-.261,.029,-.245],[-.285,.154,-.109],[-.280,.155,.171],[-.202,.035,.256]];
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
function octRing(y,x,z,front=0){return [[-x*.70,y,z+front],[x*.70,y,z+front],[x,y,z*.45+front],[x,y,-z*.50+front],[x*.70,y,-z+front],[-x*.70,y,-z+front],[-x,y,-z*.50+front],[-x,y,z*.45+front]];}
function beltAndLegs(m,accent){
 const p=m.get('pelvis');
 const belt=[octRing(.035,.310,.194),octRing(.124,.309,.196)];loft(p,'waist-belt',belt,[0x61412b,0x714c32,0x493020],{caps:true});
 cord(p,'belt-upper-seam',belt[1],.008,0xb0834c,true);
 cord(p,'belt-lower-seam',belt[0],.007,0x3e2a20,true);
 const buckle=[[-.056,.039,.217],[.055,.039,.217],[.073,.063,.217],[.073,.117,.217],[.052,.137,.217],[-.052,.137,.217],[-.073,.117,.217],[-.073,.063,.217]];
 cord(p,'belt-buckle',buckle,.014,0xc0a172,true);
 segment(p,'belt-buckle-pin',[0,.088,.224],[.062,.088,.224],.008,.008,0xc0a172);
 for(const sign of [-1,1]){
  const side=sign<0?'left':'right',x=sign*.147;
  const panel=[
   [[x-.119,.037,.199],[x,.040,.223],[x+.119,.037,.199]],
   [[x-.115,-.088,.208],[x,-.100,.249],[x+.115,-.088,.208]],
   [[x-.087,-.197,.208],[x,-.218,.238],[x+.087,-.197,.208]]];
  loft(p,side+'-leather-skirt',panel,[0x875b37,0x9e6d44,0x6d492e],{closed:false});
  cord(p,side+'-skirt-edge',[panel[0][0],panel[1][0],...panel[2],panel[1][2],panel[0][2]],.008,0xb4814b);
  const shin=m.get(side+' shin');
  loft(shin,side+'-boot-cuff',[octRing(-.208,.110,.117),octRing(-.065,.119,.122),octRing(.097,.125,.129),octRing(.126,.132,.136)],[0x67472e,0x785238,0x583f2b,0x92633d],{caps:true});
  const cuff=[octRing(.082,.137,.140),octRing(.147,.139,.145),octRing(.166,.130,.135)];
  loft(shin,side+'-boot-trim',cuff,[0x9b6b43,0xae7e4f,0x7f5536],{caps:true});
  cord(shin,side+'-boot-front-seam',[[0,.082,.141],[.007,-.052,.131],[0,-.196,.125]],.008,0x4c3525);
  const foot=m.get(side+' foot');
  loft(foot,side+'-boot-shoe',[octRing(-.103,.123,.208,.012),octRing(-.063,.127,.211,.012),octRing(.054,.114,.187,.005),octRing(.105,.103,.119,-.048)],[0x705038,0x825c3e,0x634630,0x96663f],{caps:true});
  cord(foot,side+'-sole-edge',octRing(-.075,.127,.211,.012),.009,0x443226,true);
 }
 const pouch=new THREE.Group();pouch.name='belt-pouch';pouch.position.set(.296,-.043,-.043);pouch.rotation.z=-.12;p.add(pouch);
 loft(pouch,'pouch-body',[octRing(-.103,.060,.075),octRing(-.043,.089,.092),octRing(.064,.087,.085),octRing(.093,.069,.069)],[0x67432a,0x805536,0x573a29],{caps:true});
 loft(pouch,'pouch-flap',[[[-.075,.078,.073],[0,.089,.087],[.075,.078,.073]],[[-.070,.006,.094],[0,-.019,.112],[.070,.006,.094]]],[0x9e7046,0xb18050],{closed:false});
 solid(pouch,'pouch-stud',new THREE.DodecahedronGeometry(.015,0),0xc0a172,[0,.004,.115],[1,1,.6]);
}
function bracers(m){
 for(const side of ['left','right']){
  const g=m.get(side+' forearm'),heavy=side==='left',h=heavy?.154:.103;
  const rings=[octRing(-h,.088,.095),octRing(-h*.70,.102,.107),octRing(h*.72,heavy?.117:.105,heavy?.122:.110),octRing(h,.112,.117)];
  loft(g,side+'-leather-bracer',rings,[0x47372d,0x654a36,0x503b2e,0x75543b],{caps:true});
  for(const [i,y] of [ -h*.68,h*.72].entries()){
   const rr=i?heavy?.122:.111:.109;
   loft(g,side+'-bracer-strap-'+i,[octRing(y-.022,rr,rr*1.04),octRing(y+.022,rr,rr*1.04)],[0x88603c,0xa47748,0x705033],{caps:true});
   cord(g,side+'-bracer-clasp-'+i,[[.064,y-.018,.105],[.095,y-.018,.089],[.095,y+.018,.089],[.064,y+.018,.105]],.007,0xb99c72,true);
  }
  if(heavy){
   const guard=[[[-.078,-.12,.084],[0,-.148,.130],[.078,-.12,.084]],[[-.090,.035,.092],[0,.035,.147],[.090,.035,.092]],[[-.066,.136,.092],[0,.155,.137],[.066,.136,.092]]];
   loft(g,'bow-arm-guard',guard,[0x805736,0x92653f,0x664730],{closed:false});
   cord(g,'bow-arm-guard-ridge',[guard[0][1],guard[1][1],guard[2][1]],.008,0xb78452);
  }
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
 // A curved visible sling follows the leather surface, avoiding a floating block.
 const strap=[[[-.195,-.260,.207],[-.135,-.260,.217]],[[-.086,-.10,.228],[-.025,-.10,.234]],[[.050,.075,.298],[.111,.075,.300]],[[.174,.245,.267],[.229,.245,.252]]];
 loft(t,'quiver-cross-strap',strap,[0x4d3525,0x65452e,0x593d29],{closed:false});
 cord(t,'quiver-strap-edge',strap.map(row=>row[0]),.005,0xa17145);
 cord(t,'quiver-strap-clasp',[[.045,.066,.309],[.101,.066,.309],[.126,.104,.299],[.071,.104,.300]],.008,0xb79a69,true);
}
function bow(left){
 const g=new THREE.Group();g.name='bow';left.add(g);
 // A slim sideways riser creates clearance beside the hand at the
 // center shooting line, while both limb tips and the string stay centered.
 const riser=BOW_RISER_X;
 const points=[[0,-.79,-.19],[0,-.63,-.042],[.021,-.41,.054],[.049,-.18,.035],[riser,0,0],[.049,.18,.035],[.021,.41,.054],[0,.63,-.042],[0,.79,-.19]];
 // Continuous faceted limb silhouette: one indexed swept tube, no visible segment seams.
 const vertices=[],indices=[],n=8;
 for(let i=0;i<points.length;i++){
  const p=vec(points[i]),t=vec(points[Math.min(i+1,points.length-1)]).sub(vec(points[Math.max(0,i-1)])).normalize(),u=new THREE.Vector3(1,0,0),w=new THREE.Vector3().crossVectors(t,u).normalize(),r=.018+.024*(1-Math.abs(i-4)/4);
  for(let j=0;j<n;j++){const a=j*Math.PI*2/n;vertices.push(...p.clone().addScaledVector(u,r*Math.cos(a)).addScaledVector(w,r*.74*Math.sin(a)).toArray());}
 }
 for(let i=0;i<points.length-1;i++)for(let j=0;j<n;j++){const a=i*n+j,b=i*n+(j+1)%n,c=b+n,d=a+n;indices.push(a,b,d,b,c,d);}
 for(let j=1;j<n-1;j++){indices.push(0,j+1,j);const a=(points.length-1)*n;indices.push(a,a+j,a+j+1);}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geo.setIndex(indices);geo.computeVertexNormals();const limb=solid(g,'bow-wood-limbs',geo,palette.wood);limb.material.side=THREE.DoubleSide;
 cylinder(g,'bow-grip',[riser,0,0],.22,.047,.047,[1,1,.8],palette.dark,8);
 for(const y of [-.086,-.043,0,.043,.086])cylinder(g,'grip-wrap-'+y,[riser,y,0],.012,.050,.050,[1,1,.8],palette.light,8);
 return g;
}
function solveArm(m,side,handTarget,bendHint,anatomical=false){
 const sign=side==='left'?-1:1,shoulder=new THREE.Vector3(sign*.39,1.8,0),hand=vec(handTarget),dir=hand.clone().sub(shoulder),d=dir.length(),a=.45,b=.47;
 if(d>=a+b||d<=Math.abs(a-b))throw Error('preview arm target outside nominal reach');
 dir.normalize();const along=(a*a-b*b+d*d)/(2*d),height=Math.sqrt(a*a-along*along),bend=vec(bendHint);
 bend.addScaledVector(dir,-bend.dot(dir)).normalize();const elbow=shoulder.clone().addScaledVector(dir,along).addScaledVector(bend,height);
 const upper=elbow.clone().sub(shoulder).normalize(),lower=hand.clone().sub(elbow).normalize(),down=new THREE.Vector3(0,-1,0);
 const place=(name,pos,q)=>{const g=m.get(side+' '+name);g.position.copy(pos);g.quaternion.copy(q);};
 let uq=new THREE.Quaternion().setFromUnitVectors(down,upper),lq=new THREE.Quaternion().setFromUnitVectors(down,lower);
 // The elbow is a single flexion hinge, not two independently rolled
 // capsules. Both bone frames share the same hinge axis. +Z is the
 // flexion side; -Z is the rear/outside of the elbow.
 if(anatomical){
  const x=new THREE.Vector3().crossVectors(upper,lower).normalize().negate();
  const boneQ=axis=>{const y=axis.clone().negate(),z=new THREE.Vector3().crossVectors(x,y).normalize();return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,y,z));};
  uq=boneQ(upper);lq=boneQ(lower);
 }
 place('upper arm',shoulder.clone().addScaledVector(upper,.225),uq);
 place('forearm',elbow.clone().addScaledVector(lower,.1875),lq);place('hand',hand,lq);
 return {upper:shoulder.distanceTo(elbow),lower:elbow.distanceTo(hand),elbow:elbow.toArray(),bendDegrees:THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(upper.dot(lower),-1,1))),hingeAlignment:new THREE.Vector3(1,0,0).applyQuaternion(uq).dot(new THREE.Vector3(1,0,0).applyQuaternion(lq))};
}
function disposeChildren(g){g.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});g.clear();}
export function createBowman(team='blue',stance='extended'){
 if(!['original','extended','natural'].includes(stance))throw Error('unknown Bowman fitting stance');
 const original=stance==='original',natural=stance==='natural';
 const root=new THREE.Group();root.name='bowman';const mounts=new Map(),accent=team==='blue'?0x386f9e:0xa3443d;
 for(const [name,,at] of RIG){const g=new THREE.Group();g.name='mount:'+name;g.position.set(...at);root.add(g);mounts.set(name,g);}
 for(const p of createKnight(team).pieces.filter(p=>p.kind==='body'))mounts.get(p.part).add(baseMesh(p,team));
 hood(mounts.get('head'),accent);torsoArmor(mounts.get('torso'),accent);beltAndLegs(mounts,accent);bracers(mounts);quiver(mounts.get('torso'),accent);
 const weapon=bow(mounts.get('left hand')),stringGroup=new THREE.Group();
 // Small faceted thumb lobes make hand rotation readable while preserving the
 // Wobbler's round nominal hand, rather than inventing a human finger rig.
 const skin=team==='blue'?0x9abbe1:0xe6a28d;
 for(const side of ['left','right']){
  const hand=mounts.get(side+' hand'),base=hand.getObjectByName('body-'+side+' hand');
  base.scale.set(.93,1.10,.94);
  solid(hand,side+'-grip-thumb',new THREE.IcosahedronGeometry(.049,1),skin,[side==='left'?.059:-.059,-.015,.035],[.75,1.12,.79],[0,0,side==='left'?.25:-.25]);
 }stringGroup.name='bow-string-and-nocked-arrow';weapon.add(stringGroup);
 let pose='ready',fit;
 function setPose(next='ready'){
  if(!['ready','draw'].includes(next))throw Error('unknown bowman pose');pose=next;
  const draw=pose==='draw',left=natural?(draw?[-1.17,2.10,.36]:[-.65,1.13,.37]):original?(draw?[-1.00,1.64,.27]:[-.55,1.12,.28]):(draw?[-1.19,1.97,.30]:[-.65,1.13,.37]),right=natural?(draw?[.08,2.10,.36]:[.40,1.09,.22]):original?(draw?[-.075,1.64,.27]:[.40,1.09,.22]):(draw?[-.085,1.97,.30]:[.40,1.09,.22]);
  fit={left:solveArm(mounts,'left',left,draw?(natural?[0,-1,0]:original?[0,-1,-.15]:[0,-.55,-1]):[-1,0,0],natural),right:solveArm(mounts,'right',right,draw?(natural?[1,0,-.18]:original?[1,.65,-.55]:[1,.20,-1]):[1,0,0],natural)};
  // Keep the hand's longitudinal axis in line with its actual forearm.
  // Choose only its roll from the desired palm-side direction; never flip
  // the wrist to force the bow's world orientation. Bow grip remains at origin.
  const leftHand=mounts.get('left hand'),rightHand=mounts.get('right hand'),down=new THREE.Vector3(0,-1,0),up=new THREE.Vector3(0,1,0);
  function palmFrame(side,preferred){
   const hand=mounts.get(side+' hand'),arm=mounts.get(side+' forearm');
   const y=down.clone().applyQuaternion(arm.quaternion).negate();
   const z=preferred.clone().addScaledVector(y,-preferred.dot(y)).normalize();
   const x=new THREE.Vector3().crossVectors(y,z).normalize();
   hand.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,y,z));
  }
  if(natural){
   // Neutral wrist is the same frame as the forearm, not a second
   // independently twisted joint. The bow socket rotates in the palm.
   leftHand.quaternion.copy(mounts.get('left forearm').quaternion);
   rightHand.quaternion.copy(mounts.get('right forearm').quaternion);
  }else{
   palmFrame('left',draw?up:new THREE.Vector3(0,0,1));
   palmFrame('right',new THREE.Vector3(0,0,1));
  }
  // Art-only weapon bind: upright bow in draw; a relaxed tilted carry in ready.
  // The relative socket rotation is independent of the forearm/wrist fit.
  const aim=draw?vec(left).sub(vec(right)).normalize():new THREE.Vector3(original?-.25:-.35,0,1).normalize();
  const bowUp=draw||original?up:new THREE.Vector3(-.37,.91,-.1295).normalize();
  bowUp.addScaledVector(aim,-bowUp.dot(aim)).normalize();
  const bowX=new THREE.Vector3().crossVectors(bowUp,aim).normalize();
  const bowQ=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(bowX,bowUp,aim));
  weapon.quaternion.copy(leftHand.quaternion).invert().multiply(bowQ);
  mounts.get('head').rotation.y=draw?(original?-.72:-.83):0;
  root.updateMatrixWorld(true);disposeChildren(stringGroup);
  const depth=draw?weapon.worldToLocal(mounts.get('right hand').getWorldPosition(new THREE.Vector3())).z:-.19;
  const notch=[0,0,Math.min(-.19,depth)];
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
  const down=new THREE.Vector3(0,-1,0),wristAlignment=Object.fromEntries(['left','right'].map(side=>[side,down.clone().applyQuaternion(mounts.get(side+' hand').quaternion).dot(down.clone().applyQuaternion(mounts.get(side+' forearm').quaternion))]));
  const bowUp=new THREE.Vector3(0,1,0).applyQuaternion(weapon.getWorldQuaternion(new THREE.Quaternion())).y;
  const cheek=mounts.get('head').localToWorld(new THREE.Vector3(.12,-.205,.18)),cheekDistance=right.distanceTo(cheek);
  return {team,pose,stance,meshes,triangles,finite,fit,gripError:weapon.getWorldPosition(new THREE.Vector3()).distanceTo(left),drawDistance:left.distanceTo(right),wristAlignment,bowUp,cheekDistance,hasArrow:!!root.getObjectByName('nocked-arrow-shaft'),eyeVisible:root.getObjectByName('wobbler-eyes').visible};
 }
 setPose();
 return {root,mounts,weapon,setPose,stats,dispose:()=>disposeChildren(root)};
}
