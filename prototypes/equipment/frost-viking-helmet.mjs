import * as THREE from 'three';
const tau=2*Math.PI,axis=new THREE.Vector3(0,0,1);
const steel=[0x304b60,0x405e73,0x3b566a,0x557180,0x638091,0x354f60];
const bronze=[0xa28049,0x735837,0xbc9961,0x896a46];
const horn=[0xe9d9a8,0xe0c896,0xc0ad83,0xf5e6b9,0xcdbb93,0xe8cfa0];
function piece(parent,name,rings,tones,metalness=.1,cap=false){
 const positions=[],colors=[],tint=new THREE.Color(),n=rings[0].length;
 const tri=(a,b,c,k)=>{tint.setHex(tones[k%tones.length]);for(const p of [a,b,c]){positions.push(...p);colors.push(tint.r,tint.g,tint.b);}};
 for(let k=0;k<rings.length-1;k++)for(let i=0;i<n;i++){
  const j=(i+1)%n;tri(rings[k][i],rings[k][j],rings[k+1][i],i+k);
  tri(rings[k][j],rings[k+1][j],rings[k+1][i],i+k+(i%3===0?1:0));
 }
 if(cap){const r=rings.at(-1),center=r.reduce((p,v)=>p.map((x,j)=>x+v[j]/n),[0,0,0]);for(let i=0;i<n;i++)tri(center,r[i],r[(i+1)%n],i);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.computeVertexNormals();
 const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:0xffffff,vertexColors:true,metalness,roughness:.72,flatShading:true,side:THREE.DoubleSide}));
 m.name=name;parent.add(m);return m;
}
function solid(root,name,g,color,p,scale=[1,1,1],metalness=.1){
 const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color,roughness:.71,metalness,flatShading:true,side:THREE.DoubleSide}));
 m.name=name;m.position.set(...p);m.scale.set(...scale);root.add(m);return m;
}
function hornRings(points,n=7){
 return points.map(([x,y,z,rx,rz],i)=>{
  const t=new THREE.Vector3(...points[Math.min(i+1,points.length-1)].slice(0,3)).sub(new THREE.Vector3(...points[Math.max(0,i-1)].slice(0,3))).normalize();
  const u=new THREE.Vector3().crossVectors(t,axis).normalize(),w=new THREE.Vector3().crossVectors(u,t),p=new THREE.Vector3(x,y,z);
  return Array.from({length:n},(_,k)=>p.clone().addScaledVector(u,Math.cos(k*tau/n)*rx).addScaledVector(w,Math.sin(k*tau/n)*rz).toArray());
 });
}
const rimY=[.161,.145,.116,.067,.002,-.046,-.074,-.046,.002,.067,.116,.145];
const domeRing=(rx,rz,y,center,ys)=>Array.from({length:12},(_,i)=>[Math.sin(i*tau/12)*rx,ys?.[i]??y,center+Math.cos(i*tau/12)*rz]);
export function addFrostVikingHelmet(head){
 const group=new THREE.Group();group.name='frost-viking-helmet';head.add(group);
 const shell=domeRing(.278,.272,.075,-.022,rimY);
 piece(group,'forged-blue-steel-shell',[shell,domeRing(.266,.246,.199,-.026),domeRing(.200,.190,.294,-.032),domeRing(.105,.100,.346,-.031),domeRing(.026,.029,.358,-.028)],steel,.28,true);
 piece(group,'bronze-rim-and-leather-liner',[domeRing(.268,.262,0,-.021,rimY.map(y=>y-.023)),domeRing(.283,.279,0,-.021,rimY.map(y=>y-.014)),domeRing(.282,.278,0,-.019,rimY.map(y=>y+.010)),domeRing(.270,.268,0,-.022,rimY.map(y=>y+.016))],bronze,.33);
 const crest=[[0,.166,.258],[0,.214,.221],[0,.312,.155],[0,.357,.066],[0,.368,-.030],[0,.355,-.120],[0,.317,-.200],[0,.217,-.268]];
 piece(group,'riveted-crown-spine',crest.map(([x,y,z])=>[[-.018+x,y,z],[x,y+.010,z+.006],[.018+x,y,z]]),[0x718997,0x577080,0x91a5a9],.33);
 for(const side of [-1,1]){
  const key=side<0?'left':'right',height=side===1?.018:0;
  piece(group,key+'-bronze-horn-socket',hornRings([[side*.248,.132,-.023,.081,.082],[side*.283,.148,-.020,.074,.078],[side*.306,.161,-.019,.063,.068]]),bronze,.34,true);
  piece(group,key+'-small-carved-horn',hornRings([[side*.299,.156,-.019,.061,.061],[side*.339,.193,-.014,.054,.052],[side*.368,.240+height*.4,-.014,.041,.039],[side*.376,.293+height,-.022,.028,.027],[side*.363,.342+height,-.038,.017,.016],[side*.344,.363+height,-.056,.004,.004]]),horn,0,true);
  const studs=[0,1,2].map(n=>[side*(.071+n*.055),.155-n*.019,.262-n*.021]);
  studs.push([side*.267,.125,.065],[side*.274,.090,-.093],[side*.154,-.054,-.252]);
  for(const [i,p] of studs.entries())solid(group,key+'-hammered-rivet-'+i,new THREE.IcosahedronGeometry(.012,0),i===1?0xc1aa73:0x9b8055,p,[1,1,.72],.36);
  // Tied leather ear flaps stop above the jaw: no face guard and no horn near the nock.
  const x=side*.236;
  piece(group,key+'-leather-ear-flap',[
   [[x,.046,.110],[x+side*.033,.044,.070],[x+side*.030,.04,-.045],[x,.039,-.068]],
   [[x*.96,-.091,.084],[x+side*.019,-.104,.044],[x+side*.021,-.120,-.043],[x*.98,-.119,-.066]],
  ],[0x483e35,0x5c4c3c,0x4a423b]);
 }
 const clasp=solid(group,'etched-ice-forehead-pin',new THREE.OctahedronGeometry(.027,0),0x92d5d9,[0,.189,.263],[.72,1.08,.40],.18);
 clasp.rotation.z=.12;
 return group;
}
