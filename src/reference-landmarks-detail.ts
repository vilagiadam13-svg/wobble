// Spatial placeholders for the smaller landmarks visible in the selected
// Timber Fort reference. Deliberately simple, batched shapes, not final art.
// Solid landmarks are explicitly tagged; small foliage, fabric and trim remain visual.
import {WORKSHOP,CAMP,CRANE,CRANE_STONE_OFFSET} from './reference-anchors.ts';
import {TIMBER_BUNDLES,timberRope} from './reference-timber.ts';
import type {ArenaDecoration} from './arena-layout.ts';
import type {V,Q} from './ragdoll.ts';
import {terrainHeight,CROSSINGS,BRIDGE_WIDTH,creekCenter} from './timber-terrain.ts';
const v=(x:number,y:number,z:number):V=>({x,y,z});
const I={x:0,y:0,z:0,w:1};
const wood=0x92623d,dark=0x60412b,rope=0xbda16b,blue=0x426db0,cream=0xeedcba;
export const REFERENCE_STUMPS=[[-13.4,-.3,.46,.74],[-15.3,16.3,.58,.78],[-6.0,12.0,.38,.50],[6.8,12.0,.55,.72],[11.5,18.85,.56,.67],[-3.0,19.1,.48,.70]] as const;
export const REFERENCE_LAMPS=[[-2.68,1.8,-13.02],[2.68,1.8,-13.02],[-18.15,3.8,3.35],[-15.85,3.8,.85],[12.35,.95,-3.15],[WORKSHOP.x-1.9,1.65,WORKSHOP.z+1.70],[CAMP.x-.65,.96,CAMP.z-.5]] as const;
export function stumpBase(x:number,z:number,r:number){let y=terrainHeight(x,z);for(let i=0;i<8;i++){const t=i*Math.PI/4;y=Math.min(y,terrainHeight(x+Math.cos(t)*r,z+Math.sin(t)*r));}return y-.025;}
export function referenceSmallLandmarks():ArenaDecoration[]{
 const a:ArenaDecoration[]=[];
 const add=(shape:ArenaDecoration['shape'],p:V,size:V,color:number,q:Q=I)=>a.push({shape,p,size,color,q});
 const box=(x:number,y:number,z:number,w:number,h:number,d:number,c:number,q:Q=I)=>add('box',v(x,y,z),v(w,h,d),c,q);
 const rod=(p:V,q:V,width:number,c:number)=>{
  const dx=q.x-p.x,dy=q.y-p.y,dz=q.z-p.z,len=Math.hypot(dx,dy,dz);
  if(len<.001)return;
  // Quaternion from +Y to the segment direction, including vertical down.
  const k=1+dy/len,n=Math.hypot(dz/len,k,dx/len);
  const rot=n<1e-6?{x:1,y:0,z:0,w:0}:{x:dz/len/n,y:0,z:-dx/len/n,w:k/n};
  box((p.x+q.x)/2,(p.y+q.y)/2,(p.z+q.z)/2,width,len,width,c,rot);
 };
 // Rope bridge rail silhouettes: the existing physical walking surface
 // remains unchanged. Primary bridge and secondary crossing are retained.
 for(const x of CROSSINGS)for(const side of [-1,1]){
  const bx=x+side*(BRIDGE_WIDTH/2-.08),zs=[12.48,14.18,15.82,17.52];
  for(const z of zs){box(bx,.47,z,.15,.86,.15,dark);a[a.length-1].solid={tag:'bridge-post',bridge:true};box(bx,.92,z,.20,.09,.20,wood);}
  for(let i=1;i<zs.length;i++){
   const z0=zs[i-1],z1=zs[i],mid=(z0+z1)/2;
   rod(v(bx,.83,z0),v(bx,.61,mid),.055,rope);a[a.length-1].solid={tag:'bridge-rope',bridge:true};
   rod(v(bx,.61,mid),v(bx,.83,z1),.055,rope);a[a.length-1].solid={tag:'bridge-rope',bridge:true};
  }
 }
 // Warm lamp markers at the actual reference positions, with little
 // bracket, base and cap. Actual emissive lighting is a later pass.
 for(const [x,y,z] of REFERENCE_LAMPS){
  box(x,y,z,.20,.34,.20,0xffbb4b);
  for(const dy of [-.20,.20])box(x,y+dy,z,.28,.075,.28,dark);
  // Brackets attach to their actual post face. Table and freestanding
  // lamps sit on a support below and do not have a floating hook.
  if(Math.abs(x)<3)rod(v(x,y+.24,z),v(x,y+.40,-13.18),.065,dark);
  else if(x===WORKSHOP.x-1.9)rod(v(x,y+.24,z),v(x,y+.40,WORKSHOP.z+1.45),.065,dark);
  else if(x< -15)rod(v(x,y+.24,z),v(x,y+.40,z+(z>2?-.15:.15)),.065,dark);
 }
 // The free-standing lamp beside the log ramp needs a real visual support.
 const lampBase=terrainHeight(12.35,-3.15)-.04;
 box(12.35,(lampBase+.75)/2,-3.15,.28,.75-lampBase,.28,dark);a[a.length-1].solid={tag:'lamp-post'};
 // Additional blue pennants between gate and towers, and crossed-tool
 // emblem markers on the existing tower banners.
 for(const x of [-4.6,4.6]){
  box(x,2.77,-13.5,.67,1.36,.055,blue);
  rod(v(x-.16,2.92,-13.463),v(x+.16,2.55,-13.463),.055,cream);
  rod(v(x+.16,2.92,-13.463),v(x-.16,2.55,-13.463),.055,cream);
 }
 for(const [x,y,z] of [[-7.3,2.7,-10.433],[7.3,2.7,-10.433],[-17,2.15,3.505]]){
  rod(v(x-.23,y+.23,z),v(x+.23,y-.23,z),.075,cream);
  rod(v(x+.23,y+.23,z),v(x-.23,y-.23,z),.075,cream);
 }
 // Camp canopy emblem lies on the front roof plane rather than floating.
 const cx=CAMP.x,cz=CAMP.z;
 const roof=(x:number,z:number)=>v(cx+x,2.96-(z-.72)*Math.tan(.32)+.067,cz+z);
 rod(roof(-.55,.27),roof(.55,1.12),.11,cream);
 rod(roof(.55,.27),roof(-.55,1.12),.11,cream);
 // Stump footprints: cut surface, roots and the prominent camp-side axe.
 for(const [x,z,r,h] of REFERENCE_STUMPS){
  const ground=terrainHeight(x,z),y=stumpBase(x,z,r);
  if(ground<-.22)continue;
  add('cylinder',v(x,y+h/2,z),v(2*r,h,2*r),wood);a[a.length-1].solid={tag:'stump',shape:'cylinder'};
  add('cylinder',v(x,y+h+.012,z),v(r*1.76,.024,r*1.76),0xd6b17c);
  for(let k=0;k<4;k++){
   const t=k*Math.PI/2+.24;
   const xx=x+Math.cos(t)*r*1.42,zz=z+Math.sin(t)*r*1.42;rod(v(x,y+.25,z),v(xx,terrainHeight(xx,zz)+.025,zz),.13,dark);a[a.length-1].solid={tag:'stump-root',navIgnore:true};
  }
 }
 const ax=6.8,az=12,ay=stumpBase(ax,az,.55)+.72;
 rod(v(ax,ay+.03,az),v(ax-.42,ay+.58,az-.12),.085,wood);a[a.length-1].solid={tag:'axe-handle',navIgnore:true};
 box(ax-.06,ay+.10,az,.32,.23,.09,0x89949a,{x:0,y:0,z:-.27,w:Math.sqrt(1-.27*.27)});a[a.length-1].solid={tag:'axe-head',navIgnore:true};
 // Crane sling: rope cage around the existing suspended stone, still
 // visual only (not the removed swinging ram mechanic).
 const sx=CRANE.x+CRANE_STONE_OFFSET,sz=CRANE.z;
 for(const t of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
  const p=v(sx+Math.cos(t)*.49,1.86,sz+Math.sin(t)*.49);
  rod(v(sx,2.39,sz),p,.045,rope);rod(p,v(sx,1.34,sz),.045,rope);
 }
 // Ropes follow the actual outer tangent of the packed logs.
 for(const bundle of TIMBER_BUNDLES.slice(2))for(const side of [-1,1]){
  const points=timberRope(bundle,side*bundle.length*.28);
  for(let i=0;i<points.length;i++)rod(points[i],points[(i+1)%points.length],.045,rope);
 }
 // Secondary cascade on the high right cliff in the reference.
 // No flow physics, and deliberately away from the mine opening.
 box(19.2,2.6,-7.2,.11,3.9,.65,0x70adb7);
 // Small vegetation groups are explicitly placed rather than carpeting
 // combat lanes. Keep each as a few readable low-poly shapes.
 let seed=49283;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const patches=[[-16.1,12.3],[-13.3,14.0],[-7.8,12.7],[-4.5,6.1],[1.6,5.1],[4.0,10.8],[8.8,12.4],[14.5,12.8],[-15.4,19.0],[-5.7,18.9],[5.7,18.9],[13.2,19.1],[-13.8,-11.6],[18.4,-8.8]];
 for(const [x,z] of patches)for(let i=0;i<6;i++){
  const xx=x+(rand()-.5)*1.25,zz=z+(rand()-.5)*1.0,y=terrainHeight(xx,zz);
  if(y<-.18||CROSSINGS.some(c=>Math.abs(xx-c)<1.9&&zz>11.8))continue;
  const h=.14+rand()*.23;
  add('cone',v(xx,y+h/2,zz),v(.12,h,.12),0x6a873e);
  if(i%2===0){add('rock',v(xx,y+h,zz),v(.16,.065,.16),0xf5ebca);add('cylinder',v(xx,y+h+.035,zz),v(.065,.035,.065),0xe6be54);}
 }
 for(const [x,z] of [[-16.5,19.1],[-16.05,19.4],[14.6,19.3],[15.0,19.65]]){
  const y=terrainHeight(x,z);if(y<-.18)continue;
  add('cylinder',v(x,y+.12,z),v(.11,.24,.11),cream);
  add('cone',v(x,y+.28,z),v(.39,.20,.39),0xb74732);
  for(const t of [0,2.1,4.2])add('rock',v(x+Math.cos(t)*.09,y+.35,z+Math.sin(t)*.09),v(.07,.035,.07),cream);
 }
 for(const x of [-15.6,-13.6,-8.0,-5.7,.1,5.4,10.1]){
  const z=creekCenter(x)+2.05,y=terrainHeight(x,z);
  if(CROSSINGS.some(c=>Math.abs(x-c)<2.05))continue;
  for(let k=0;k<3;k++){
   const xx=x+(k-1)*.12,h=.48+k*.12;
   const base=terrainHeight(xx,z);rod(v(xx,base-.025,z),v(xx+.10,base+h,z-.08),.045,0x718747);
   add('cylinder',v(xx+.10,base+h,z-.08),v(.08,.14,.08),wood);
  }
 }
 // Scattered stepping stones at the near bridge bank, and a short
 // cut timber beam beside the crane, as shown in the reference.
 for(const [x,z] of [[1.8,18.55],[2.5,18.93],[3.1,19.28]]){
  const y=terrainHeight(x,z);add('rock',v(x,y+.045,z),v(.65,.12,.43),0xb9a082);
 }
 let logBase=-Infinity;for(let i=0;i<=16;i++)logBase=Math.max(logBase,terrainHeight(-13.7+(i/16-.5)*1.55,7.0));
 add('cylinder',v(-13.7,logBase+.23-.018,7.0),v(.46,1.55,.46),wood,{x:0,y:0,z:Math.SQRT1_2,w:Math.SQRT1_2});a[a.length-1].solid={tag:'cut-log',shape:'cylinder'};
 // Ivy is generated from actual rock geometry in arena-layout, not world-space guesses.
 return a;
}
