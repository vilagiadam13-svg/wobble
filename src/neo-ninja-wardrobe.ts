import * as THREE from 'three';
import type {Team} from './ragdoll.ts';

type Point=[number,number,number];
type Stitch=(tone:number,...face:Point[])=>void;

// Original geometry fitted to the Wobbler rig. Keep the referenced hood,
// face band and slate fabrics, not the silhouette of a plated fighter.
export function createNeoNinjaWardrobe(team:Team){
 const red=team==='red',body=red?0x343432:0x303335,ink=red?0x282827:0x242729,
  lit=red?0x40403d:0x3d4143,fold=red?0x30302d:0x2d3032,edge=red?0x555550:0x525659,
  accent=red?0x625e56:0x5c6060;
 const mounts=new Map<string,THREE.Group>();
 const piece=(mount:string,name:string,make:(face:Stitch)=>void)=>{
  let root=mounts.get(mount);if(!root){root=new THREE.Group();mounts.set(mount,root);}
  const xyz:number[]=[],colors:number[]=[],c=new THREE.Color();
  make((hex,...p)=>{
   c.setHex(hex);
   for(let i=2;i<p.length;i++)for(const q of [p[0],p[i-1],p[i]]){xyz.push(...q);colors.push(c.r,c.g,c.b);}
  });
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.computeVertexNormals();
  const mesh=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.96,flatShading:true,side:THREE.DoubleSide}));mesh.name=name;root.add(mesh);
 };
 const join=(face:Stitch,rings:Point[][],tones:number[],closed=true)=>{
  for(let k=0;k<rings.length-1;k++)for(let i=0;i<rings[k].length-(closed?0:1);i++){
   const j=(i+1)%rings[k].length;
   face(tones[(2*i+k)%tones.length],rings[k][i],rings[k][j],rings[k+1][j],rings[k+1][i]);
  }
 };
 const arc=(degrees:number,y:number,x:number,z:number,front=0):Point=>{
  const a=degrees*Math.PI/180;return [x*Math.sin(a),y,z*Math.cos(a)+front];
 };
 const profile=(angles:number[],y:number,x:number,z:number,front=0)=>angles.map(a=>arc(a,y,x,z,front));
 const oct=(y:number,x:number,z:number,f=0)=>profile([22.5,67.5,112.5,157.5,202.5,247.5,292.5,337.5],y,x,z,f);
 const tailored=(y:number,x:number,z:number):Point[]=>[
  [-x*.90,y,z],[x*.90,y,z],[x,y,z*.66],[x,y,-z*.66],
  [x*.90,y,-z],[-x*.90,y,-z],[-x,y,-z*.66],[-x,y,z*.66]
 ];
 const angles=Array.from({length:12},(_,i)=>(i>6?i-12:i)*30);
 const fabric=(a:number,y:number,x:number,z:number,offset=0,power=.80):Point=>{
  const r=a*Math.PI/180,c=Math.cos(r),sn=Math.sin(r);
  return [x*Math.sign(sn)*Math.abs(sn)**power,y,z*Math.sign(c)*Math.abs(c)**power+offset];
 };
 piece('head','fitted-charcoal-hood',face=>{
  const edgeY=(a:number)=>{
   const q=Math.abs(a);
   return q<=30?.109:q<=45?.079:q<=60?-.029:q<=90?-.129:-.165;
  };
  const lip=angles.map(a=>fabric(a,edgeY(a),.265,.271,.006));
  const inside=angles.map(a=>fabric(a,edgeY(a)+.002,.248,.249,.003));
  const band=angles.map(a=>fabric(a,edgeY(a)+.026,.269,.274,.006));
  const temple=angles.map(a=>fabric(a,Math.max(.046,edgeY(a)+.045),.277,.278,.003));
  const crown=angles.map(a=>fabric(a,.235,.213,.216,-.021));
  const top=angles.map(a=>fabric(a,.269,.125,.132,-.029));
  join(face,[inside,lip,band],[ink,fold]);
  join(face,[band,temple,crown,top],[body,lit,body,fold,body,lit]);
  for(let i=0;i<top.length;i++)face(body,top[i],top[(i+1)%top.length],[0,.280,-.028]);
 });
 piece('head','single-matte-face-band',face=>{
  const span=[-135,-105,-75,-50,-25,0,25,50,75,105,135];
  const high=span.map(a=>fabric(a,-.008-Math.abs(a)*.00031,.267,.273,.014,.66));
  const hem=span.map(a=>fabric(a,-.031-Math.abs(a)*.00018,.268,.273,.014,.66));
  const middle=span.map(a=>fabric(a,-.123+Math.abs(a)*.00007,.257,.244,.017,.66));
  const low=span.map(a=>fabric(a,-.204+Math.abs(a)*.00017,.218,.193,.007,.75));
  join(face,[high,hem],[ink,fold],false);
  join(face,[hem,middle,low],[lit,edge,lit,body,lit,body],false);
  const inside=low.map(([x,y,z])=>[x*.95,y+.015,z*.93] as Point);
  join(face,[low,inside],[ink,body],false);
 });
 piece('torso','soft-wrap-jacket',face=>{
  const waist=tailored(-.302,.306,.174),mid=tailored(-.11,.312,.181),
   shoulder=tailored(.24,.333,.183),neck=tailored(.300,.249,.159);
  join(face,[waist,mid,shoulder,neck],[body,fold,body,lit,body,fold]);
  join(face,[tailored(.218,.260,.186),tailored(.266,.246,.191),tailored(.317,.218,.167),tailored(.338,.176,.141)],[body,ink,fold,lit]);
  // One flush wrap fold, shaped like the quiet diagonal in the reference.
  join(face,[
   [[.123,.239,.189],[.198,.248,.197],[.258,.260,.187]],
   [[.027,.109,.188],[.099,.118,.195],[.166,.126,.189]],
   [[-.084,-.052,.187],[-.017,-.045,.194],[.051,-.041,.187]],
   [[-.183,-.205,.181],[-.115,-.210,.187],[-.054,-.215,.180]],
   [[-.218,-.268,.181],[-.163,-.266,.184],[-.107,-.264,.178]]
  ],[edge,accent,edge,lit],false);
 });
 piece('pelvis','soft-grey-belt',face=>{
  join(face,[tailored(-.154,.283,.168),tailored(.027,.300,.175),tailored(.141,.291,.164)],[fold,body,body,ink]);
  join(face,[tailored(.044,.302,.178),tailored(.073,.308,.181),tailored(.104,.307,.181),tailored(.124,.297,.175)],[accent,edge,lit,edge,accent]);
  join(face,[
   [[.118,.099,.184],[.183,.092,.190],[.212,.080,.183]],
   [[.133,.008,.179],[.179,.004,.191],[.207,.016,.185]],
   [[.143,-.126,.180],[.176,-.132,.187],[.195,-.121,.182]]
  ],[edge,accent,fold],false);
 });
 for(const side of ['left','right']){
  const bias=side==='left'?1:-1;
  piece(side+' upper arm','plain-shaped-sleeve',face=>{
   join(face,[oct(-.198,.086,.093),oct(-.075,.109,.117,.001),oct(.087,.112,.119,.005),oct(.170,.097,.106),oct(.213,.055,.064)],[body,fold,body,lit]);
  });
  piece(side+' forearm','small-cuff-sleeve',face=>{
   join(face,[oct(-.162,.082,.086),oct(-.103,.091,.095),oct(.044,.097,.100),oct(.138,.090,.094)],[body,fold,body,lit]);
   join(face,[oct(-.144,.087,.090),oct(-.117,.092,.097),oct(-.103,.092,.096)],[ink,edge,body]);
  });
  piece(side+' thigh','simple-wide-trousers',face=>{
   join(face,[oct(-.253,.108,.122),oct(-.166,.136,.144),oct(-.021,.146,.150),
    oct(.142,.143,.151),oct(.237,.105,.120)],[ink,body,fold,body,lit]);
  });
  piece(side+' shin','single-soft-gaiter',face=>{
   join(face,[oct(-.206,.087,.096),oct(-.155,.100,.105),oct(-.030,.108,.113),oct(.111,.111,.120),oct(.170,.097,.107)],[fold,body,lit,body]);
   for(const at of [-.138,-.046]){
    const rings=[oct(at-.015,.102,.108),oct(at,.110,.117),oct(at+.015,.108,.114)];
    for(const row of rings)for(const p of row)p[1]+=p[0]*bias*.14;
    join(face,rings,[body,edge,lit,ink]);
   }
  });
  piece(side+' foot','flat-cloth-shoe',face=>{
   join(face,[oct(-.087,.120,.205,.007),oct(-.071,.124,.208,.007),oct(.045,.120,.195,.009),oct(.092,.092,.133,-.025)],[ink,fold,body,lit,body]);
  });
 }
 for(const root of mounts.values())root.updateMatrixWorld(true);
 return mounts;
}
