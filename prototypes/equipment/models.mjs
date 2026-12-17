import * as THREE from 'three';

const steel=0x9caab0,edge=0xc9d2d3,shadow=0x53636b,leather=0x59402f,brass=0xb99a58;
function mat(color){return new THREE.MeshStandardMaterial({color,roughness:.78,metalness:.18,flatShading:true});}
function add(parent,name,geometry,color,x=0,y=0,z=0){
 const m=new THREE.Mesh(geometry,mat(color));m.name=name;m.position.set(x,y,z);parent.add(m);return m;
}
function surface(vertices,faces,colors){
 const positions=[],rgb=[];
 for(let i=0;i<faces.length;i++){
  const c=new THREE.Color(colors[i]);
  for(const j of faces[i]){positions.push(...vertices[j]);rgb.push(c.r,c.g,c.b);}
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));g.computeVertexNormals();return g;
}
function coloredMesh(name,g){const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.76,metalness:.20,flatShading:true,side:THREE.DoubleSide}));m.name=name;return m;}

export function makeSword(team=0xa84339){
 const root=new THREE.Group();root.name='footman-sword';
 // Grip center = local origin; +Y is the blade axis. Diamond section, no overlapping blade faces.
 const vertices=[],faces=[],colors=[];
 for(const [y,w,d] of [[.116,.071,.024],[.71,.051,.019]])vertices.push([-w,y,0],[0,y,-d],[w,y,0],[0,y,d]);
 vertices.push([0,.93,0]);
 const tri=(a,b,c,color)=>{faces.push([a,b,c]);colors.push(color);};
 for(let i=0;i<4;i++){const j=(i+1)%4,c=i%2?edge:steel;tri(i,j,j+4,c);tri(i,j+4,i+4,c);tri(i+4,j+4,8,c);}
 tri(0,2,1,shadow);tri(0,3,2,shadow);
 root.add(coloredMesh('diamond blade',surface(vertices,faces.map(([a,b,c])=>[a,c,b]),colors)));
 add(root,'crossguard',new THREE.BoxGeometry(.30,.055,.085),brass,0,.091,0);
 add(root,'leather grip',new THREE.CylinderGeometry(.040,.043,.202,6,1),leather,0,-.034,0);
 add(root,'team grip collar',new THREE.CylinderGeometry(.044,.044,.024,6,1),team,0,-.144,0);
 add(root,'faceted pommel',new THREE.OctahedronGeometry(.048),shadow,0,-.147,0);
 return root;
}

export function makeHelmet(team=0xa84339,damaged=false){
 const root=new THREE.Group();root.name=damaged?'footman-helmet-damaged':'footman-helmet';
 // Head center = local origin. +Z is the exposed face. The front opening
 // extends from 300 degrees through 0 to 60 degrees below the brow.
 const vertices=[],outer=[],colors=[],N=12,innerOffset=.018;
 const vertex=(x,y,z)=>{vertices.push([x,y,z]);return vertices.length-1;};
 const point=(i,r,y)=>{const a=i*Math.PI/6;return [Math.sin(a)*r,y,Math.cos(a)*r];};
 const top=vertex(0,.31,0),mid=[],brow=[],lower=new Map();
 for(let i=0;i<N;i++){mid.push(vertex(...point(i,.205,.245)));brow.push(vertex(...point(i,.302,.105)));}
 for(let i=2;i<=10;i++)lower.set(i,vertex(...point(i,.290,-.135)));
 const tri=(a,b,c,color)=>{outer.push([a,b,c]);colors.push(color);};
 for(let i=0;i<N;i++){const j=(i+1)%N;tri(top,mid[i],mid[j],steel);tri(mid[i],brow[i],brow[j],i%3===0?edge:steel);tri(mid[i],brow[j],mid[j],i%3===0?edge:steel);}
 for(let i=2;i<10;i++){tri(brow[i],lower.get(i),lower.get(i+1),team);tri(brow[i],lower.get(i+1),brow[i+1],team);}
 // Inner surface and actual rim thickness. No duplicated coplanar faces or invisible face cap.
 const count=vertices.length;
 for(let i=0;i<count;i++){const [x,y,z]=vertices[i],r=Math.hypot(x,z);const k=r>0?(r-innerOffset)/r:1;vertex(x*k,y-(y>.1?innerOffset:0),z*k);}
 if(damaged){ // Local shallow dent only; keep face opening and original intact model unchanged.
  for(const i of [mid[3],mid[4],brow[3]])for(const j of [i,i+count]){vertices[j][0]*=.86;vertices[j][1]-=.025;}
 }
 const faces=outer.slice(),palette=colors.slice();
 for(const [a,b,c] of outer){faces.push([a+count,c+count,b+count]);palette.push(shadow);}
 // Boundary edges of the shell are the only edges that get a rim.
 const boundary=new Map();
 for(const face of outer)for(let k=0;k<3;k++){
  const a=face[k],b=face[(k+1)%3],key=a<b?a+':'+b:b+':'+a;
  if(boundary.has(key))boundary.delete(key);else boundary.set(key,[a,b]);
 }
 for(const [a,b] of boundary.values()){faces.push([a,b,b+count],[a,b+count,a+count]);palette.push(brass,brass);}
 root.add(coloredMesh('open shell',surface(vertices,faces,palette)));
 return root;
}

export function modelStats(root){
 root.updateMatrixWorld(true);
 const box=new THREE.Box3().setFromObject(root),size=box.getSize(new THREE.Vector3());let triangles=0,finite=true,degenerate=0;
 const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),ab=new THREE.Vector3(),ac=new THREE.Vector3();
 root.traverse(o=>{if(!o.isMesh)return;const g=o.geometry,p=g.getAttribute('position'),index=g.index,n=index?index.count:p.count;triangles+=n/3;
  for(let i=0;i<p.count;i++)finite=finite&&Number.isFinite(p.getX(i))&&Number.isFinite(p.getY(i))&&Number.isFinite(p.getZ(i));
  for(let i=0;i<n;i+=3){a.fromBufferAttribute(p,index?index.getX(i):i);b.fromBufferAttribute(p,index?index.getX(i+1):i+1);c.fromBufferAttribute(p,index?index.getX(i+2):i+2);
   if(ab.subVectors(b,a).cross(ac.subVectors(c,a)).lengthSq()<1e-14)degenerate++;}
 });
 return {triangles,finite,degenerate,size:size.toArray()};
}
