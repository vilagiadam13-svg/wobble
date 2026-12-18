import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {TIMBER,LOG_TRAP,localLogCentres,logTrapPoint,mineLanternSpill,LANDMARKS} from './arena-layout.ts';
import {timberBoardFinish} from './timber-board-finish.ts';
import {coplanarBoxGeometry} from './coplanar-boxes.ts';
import {unitRockGeometry,unitConeGeometry} from './reference-rock.ts';
import {isTimberStone,timberStoneColors} from './stone-palette.ts';
import {bankScrubGeometry} from './bank-scrub.ts';
import {makeTimberFortMaterial,timberRoofCoordinates} from './timber-roof-finish.ts';
import {makeCampCanopy} from './timber-camp-canopy.ts';
import {FortFrustumTiles} from './fort-frustum-tiles.ts';
export function makeTimberFort(){
 const group=new THREE.Group(),pieces:THREE.BufferGeometry[]=[coplanarBoxGeometry(TIMBER.decor,timberBoardFinish)];
 timberRoofCoordinates(pieces[0],false);
 let stoneIndex=0;
 for(const d of TIMBER.decor){
  let g:THREE.BufferGeometry,shades:number[]|undefined;
  if(d.shape==='box')continue;
  if(d.shape==='scrub')({g,shades}=bankScrubGeometry());
  else if(d.shape==='cone')g=unitConeGeometry(d.size.x);
  else if(d.shape==='rock'){g=unitRockGeometry();}else g=new THREE.CylinderGeometry(.5,.5,1,7);
  if(g.index){const n=g.toNonIndexed();g.dispose();g=n;}
  timberRoofCoordinates(g,d.solid?.tag==='tower-roof');
  g.scale(d.size.x,d.size.y,d.size.z);g.applyQuaternion(new THREE.Quaternion(d.q.x,d.q.y,d.q.z,d.q.w));g.translate(d.p.x,d.p.y,d.p.z);
  g.deleteAttribute('uv');const c=new THREE.Color(d.color),count=g.getAttribute('position').count,a=new Float32Array(count*3);
  if(isTimberStone(d))a.set(timberStoneColors(g,stoneIndex++));
  else for(let i=0;i<count;i++){const t=shades?.[i]??1;a[i*3]=c.r*t;a[i*3+1]=c.g*t;a[i*3+2]=c.b*t;}
  g.setAttribute('color',new THREE.BufferAttribute(a,3));pieces.push(g);
 }
 const canopy=makeCampCanopy(LANDMARKS.camp);timberRoofCoordinates(canopy,false);pieces.push(canopy);
 const geometry=mergeGeometries(pieces);for(const g of pieces)g.dispose();if(!geometry)throw Error('Timber geometry merge failed');
 // Bake the light on the nearest stone facets and door timbers into
 // their existing vertex stream. No new meshes, lights, or shadow passes.
 const pos=geometry.getAttribute('position'),paint=geometry.getAttribute('color');
 const warm=new THREE.Color(0xe4ab69),col=new THREE.Color(),mine=LANDMARKS.mine;
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),z=pos.getZ(i);
  if(Math.abs(x-mine.x)>4||Math.abs(z-mine.z)>4)continue;
  const y=pos.getY(i);if(y<.02||y>3.32)continue;
  const weight=mineLanternSpill(x,z,y);
  if(weight<=0)continue;
  col.setRGB(paint.getX(i),paint.getY(i),paint.getZ(i));
  if(col.r>=warm.r)continue; // Do not dim the glass or the light source.
  // Blackened steel reflects less of the glow than the pale stone.
  const response=THREE.MathUtils.smoothstep(Math.max(col.r,col.g,col.b),.07,.23);
  col.lerp(warm,weight*.31*response);
  paint.setXYZ(i,col.r,col.g,col.b);
 }
 geometry.computeBoundingSphere();const mesh=new THREE.Mesh(geometry,makeTimberFortMaterial());mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);
 const tiles=new FortFrustumTiles(mesh);
 const lashings=new THREE.Group(),rope=new THREE.MeshStandardMaterial({color:0xc2a06c,roughness:1});
 // The convex envelope of the five-log stack in ramp coordinates.
 // Walk the outward arcs of its four corner logs, joining tangent points.
 const centres=localLogCentres(),hull=[centres[0],centres[2],centres[4],centres[3]],s=Math.sin(LOG_TRAP.angle),c=Math.cos(LOG_TRAP.angle),r=LOG_TRAP.radius+.022;
 const snapped=new THREE.Group(),piecesRope:{mesh:THREE.Mesh;side:number}[]=[];
 const snapMaterial=rope.clone();snapMaterial.transparent=true;
 for(const x of [LOG_TRAP.p.x-1.10,LOG_TRAP.p.x+1.10]){
  const pts:THREE.Vector3[]=[];
  // Convex polygon is counterclockwise in coordinates (downslope, normal).
  for(let i=0;i<hull.length;i++){
   const prev=hull[(i+hull.length-1)%hull.length],p=hull[i],next=hull[(i+1)%hull.length];
   const angle=(a:typeof p,b:typeof p)=>Math.atan2((b.y-a.y)*c+(b.z-a.z)*s,(b.z-a.z)*c-(b.y-a.y)*s);
   const from=angle(prev,p)-Math.PI/2;let to=angle(p,next)-Math.PI/2;while(to<from)to+=Math.PI*2;
   for(let j=0;j<=8;j++){const t=from+(to-from)*j/8;const a=logTrapPoint({x,y:p.y+r*(-s*Math.cos(t)+c*Math.sin(t)),z:p.z+r*(c*Math.cos(t)+s*Math.sin(t))});pts.push(new THREE.Vector3(a.x,a.y,a.z));}
  }
  const path=new THREE.CurvePath<THREE.Vector3>();
  for(let i=0;i<pts.length;i++)path.add(new THREE.LineCurve3(pts[i],pts[(i+1)%pts.length]));
  const m=new THREE.Mesh(new THREE.TubeGeometry(path,100,.026,6,true),rope);m.castShadow=true;m.receiveShadow=true;lashings.add(m);
  // Two open strands of the original loop: separate, recoil, fall and fade.
  for(let half=0;half<2;half++){
   const strand=new THREE.CurvePath<THREE.Vector3>();const start=half*.5+.008,end=(half+1)*.5-.008;
   const samples=Array.from({length:31},(_,i)=>path.getPoint(start+(end-start)*i/30));
   for(let i=0;i<samples.length-1;i++)strand.add(new THREE.LineCurve3(samples[i],samples[i+1]));
   const mesh=new THREE.Mesh(new THREE.TubeGeometry(strand,40,.026,6,false),snapMaterial);mesh.castShadow=true;snapped.add(mesh);piecesRope.push({mesh,side:half===0?-1:1});
  }
 }
 group.add(lashings,snapped);snapped.visible=false;
 let age=-1;
 function updateRopes(released:boolean,dt:number){
  if(!released){age=-1;lashings.visible=true;snapped.visible=false;return;}
  if(age<0)age=0;age+=dt;lashings.visible=false;snapped.visible=age<.85;
  if(!snapped.visible)return;
  const recoil=1-Math.exp(-age*12);snapMaterial.opacity=Math.min(1,Math.max(0,(.85-age)/.23));
  for(const {mesh,side} of piecesRope)mesh.position.set(side*(.16*Math.cos(LOG_TRAP.yaw)+.48*Math.sin(LOG_TRAP.yaw))*recoil,-3.6*age*age,side*(.48*Math.cos(LOG_TRAP.yaw)-.16*Math.sin(LOG_TRAP.yaw))*recoil);
 }
 return {group,mesh,tiles,lashings,updateRopes};
}
