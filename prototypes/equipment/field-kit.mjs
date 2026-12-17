import * as THREE from 'three';

const steel=0x9caab0,edge=0xd2d8d6,iron=0x58656a,wood=0x94714a,leather=0x514132;
function material(color){return new THREE.MeshStandardMaterial({color,roughness:.82,metalness:.15,flatShading:true});}
function part(parent,name,geometry,color,x=0,y=0,z=0){
 const m=new THREE.Mesh(geometry,material(color));m.name=name;m.position.set(x,y,z);parent.add(m);return m;
}
// Triangle soup with deliberate per-face colors and no coincident decorative layers.
function builder(){
 const positions=[],colors=[];
 function tri(a,b,c,color){const rgb=new THREE.Color(color);for(const p of [a,b,c]){positions.push(...p);colors.push(rgb.r,rgb.g,rgb.b);}}
 function quad(a,b,c,d,color){tri(a,b,c,color);tri(a,c,d,color);}
 function mesh(name){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.computeVertexNormals();
  const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.78,metalness:.12,flatShading:true}));m.name=name;return m;}
 return {tri,quad,mesh};
}
export function makeSpear(team=0xa84339){
 const root=new THREE.Group();root.name='field-spear';
 // Grip center at origin, shaft direction +Y. Total length 2.05m.
 part(root,'ash shaft',new THREE.CylinderGeometry(.032,.035,1.79,8,1),wood,0,.045,0);
 part(root,'leather grip',new THREE.CylinderGeometry(.043,.043,.23,8,1),leather,0,-.02,0);
 part(root,'team binding',new THREE.CylinderGeometry(.044,.044,.045,8,1),team,0,.12,0);
 const b=builder(),ring=(y,w,d)=>[[-w,y,0],[0,y,-d],[w,y,0],[0,y,d]];
 const base=ring(.932,.033,.026),shoulder=ring(1.015,.072,.020),tip=[0,1.20,0];
 for(let i=0;i<4;i++){const j=(i+1)%4,c=i%2?edge:steel;b.quad(base[i],shoulder[i],shoulder[j],base[j],c);b.tri(shoulder[i],tip,shoulder[j],c);}
 b.tri(base[0],base[1],base[2],iron);b.tri(base[0],base[2],base[3],iron);
 root.add(b.mesh('forged spearhead'));
 return root;
}

// Convex polygon clipping creates adjacent board panels, rather than layered
// coplanar boxes. Winding is counterclockwise when viewed from +Z.
const perimeter=[[0,-.46],[.25,-.28],[.35,-.06],[.39,.31],[.34,.46],[-.34,.46],[-.39,.31],[-.35,-.06],[-.25,-.28]];
function clipX(poly,x,keepRight){
 const out=[],inside=p=>keepRight?p[0]>=x-1e-10:p[0]<=x+1e-10;
 for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],ai=inside(a),bi=inside(b);
  if(ai)out.push(a);if(ai!==bi){const t=(x-a[0])/(b[0]-a[0]);out.push([x,a[1]+(b[1]-a[1])*t]);}
 }return out;
}
export function makeShield(team=0xa84339){
 const root=new THREE.Group();root.name='field-shield';
 const b=builder(),n=perimeter.length,inner=perimeter.map(([x,y])=>[x*.88,y*.89]),front=inner.map(([x,y])=>[x,y,.045]),rim=perimeter.map(([x,y])=>[x,y,.015]),back=perimeter.map(([x,y])=>[x,y,-.045]);
 // Metal bevel and continuous wooden edge. Back face has its own outward normal.
 for(let i=0;i<n;i++){const j=(i+1)%n;b.quad(front[i],rim[i],rim[j],front[j],iron);b.quad(rim[i],back[i],back[j],rim[j],0x72583d);b.tri([0,0,-.045],back[j],back[i],0x806344);}
 const bands=[[-1,-.20,0xab8453],[-.20,-.075,0x9c7749],[-.075,.075,team],[.075,.20,0xab8453],[.20,1,0x9c7749]];
 for(const [lo,hi,color] of bands){const poly=clipX(clipX(inner,lo,true),hi,false);
  for(let i=1;i+1<poly.length;i++)b.tri([...poly[0],.045],[...poly[i],.045],[...poly[i+1],.045],color);
 }
 root.add(b.mesh('board panel and rolled rim'));
 // Raised octagonal iron boss. Open underside meets the wood, avoiding a
 // duplicate face on the board plane.
 const boss=builder(),ring=(r,z)=>Array.from({length:8},(_,i)=>[Math.cos(i*Math.PI/4)*r,Math.sin(i*Math.PI/4)*r,z]);
 const outer=ring(.112,.045),mid=ring(.081,.091);
 for(let i=0;i<8;i++){const j=(i+1)%8;boss.quad(outer[i],outer[j],mid[j],mid[i],iron);boss.tri(mid[i],mid[j],[0,0,.122],steel);}
 root.add(boss.mesh('raised iron boss'));
 // One continuous rear U-grip, with the .18m hand centered on its .23m
 // vertical grasp region. Brackets meet the back surface, no extra bodies.
 const h=builder(),stations=[[-.155,-.045],[-.155,-.145],[.155,-.145],[.155,-.045]],rings=stations.map(([y,z],i)=>{
  const dy=i===0||i===3?.025:.023,dz=.023;
  return [[-.027,y-dy,z-dz],[.027,y-dy,z-dz],[.027,y+dy,z+dz],[-.027,y+dy,z+dz]];
 });
 // A cross-section swept along the grip's centerline; end stations have
 // their opening inside the back board. Cross-sections are oriented to tangent.
 for(let i=0;i<stations.length;i++){
  const [y,z]=stations[i],prev=stations[Math.max(0,i-1)],next=stations[Math.min(stations.length-1,i+1)],dy=next[0]-prev[0],dz=next[1]-prev[1],len=Math.hypot(dy,dz),ny=-dz/len*.024,nz=dy/len*.024;
  rings[i]=[[-.027,y-ny,z-nz],[.027,y-ny,z-nz],[.027,y+ny,z+nz],[-.027,y+ny,z+nz]];
 }
 for(let i=0;i<rings.length-1;i++)for(let j=0;j<4;j++){const k=(j+1)%4;h.quad(rings[i][j],rings[i][k],rings[i+1][k],rings[i+1][j],i===1?leather:iron);}
 root.add(h.mesh('rear hand grip'));
 return root;
}
export function modelStats(root){
 root.updateMatrixWorld(true);
 const box=new THREE.Box3().setFromObject(root),size=box.getSize(new THREE.Vector3()),seen=new Set();let triangles=0,finite=true,degenerate=0,duplicate=0;
 const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),ab=new THREE.Vector3(),ac=new THREE.Vector3();
 const key=p=>[p.x,p.y,p.z].map(x=>Math.round(x*1e6)).join(',');
 root.traverse(o=>{if(!o.isMesh)return;const g=o.geometry,p=g.getAttribute('position'),index=g.index,n=index?index.count:p.count;
  for(let i=0;i<p.count;i++)finite=finite&&Number.isFinite(p.getX(i))&&Number.isFinite(p.getY(i))&&Number.isFinite(p.getZ(i));
  for(let i=0;i<n;i+=3){triangles++;a.fromBufferAttribute(p,index?index.getX(i):i).applyMatrix4(o.matrixWorld);b.fromBufferAttribute(p,index?index.getX(i+1):i+1).applyMatrix4(o.matrixWorld);c.fromBufferAttribute(p,index?index.getX(i+2):i+2).applyMatrix4(o.matrixWorld);
   if(ab.subVectors(b,a).cross(ac.subVectors(c,a)).lengthSq()<1e-14)degenerate++;
   const k=[key(a),key(b),key(c)].sort().join('|');if(seen.has(k))duplicate++;seen.add(k);
  }
 });return {triangles,finite,degenerate,duplicate,size:size.toArray(),min:box.min.toArray(),max:box.max.toArray()};
}
