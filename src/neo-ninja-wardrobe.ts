import * as THREE from 'three';
import type {Team} from './ragdoll.ts';

type Point=[number,number,number];
type Stitch=(tone:number,...face:Point[])=>void;

// Built from new cloth geometry, not an imported character. The negative
// space around the eyes and oversized cowl drive the silhouette.
export function createNeoNinjaWardrobe(team:Team){
 const red=team==='red',body=red?0x443738:0x344653,ink=red?0x222029:0x1d2b37,lit=red?0x5c4a4b:0x4d6371,
  fold=red?0x342b36:0x263645,edge=red?0x806968:0x718992,accent=red?0x784c50:0x476879;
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
 const rear=[48,72,96,120,144,168,192,216,240,264,288,312],top=[0,24,48,72,96,120,144,168,192,216,240,264,288,312,336];
 piece('head','deep-hood-shell',face=>{
  const cheek=rear.map(a=>arc(a,-.135+.018*Math.sin(a),.258,.274,-.018));
  const brow=profile(rear,.128,.321,.315,.004);
  const brim=profile(rear,.217,.279,.268,.009);
  join(face,[cheek,brow,brim],[ink,body,fold,body],false);
  const crown=profile(top,.197,.282,.299,-.023),crest=profile(top,.290,.204,.223,-.062),peak=profile(top,.331,.070,.105,-.095);
  join(face,[crown,crest,peak],[ink,body,fold,lit]);
  for(let i=0;i<top.length;i++)face(body,peak[i],peak[(i+1)%top.length],[0,.343,-.096]);
  const lip:Point[]=[[-.236,.051,.23],[-.194,.127,.268],[-.105,.171,.282],[.004,.182,.290],[.111,.165,.281],[.197,.124,.258],[.244,.055,.214]];
  const bound=lip.map(([x,y,z])=>[x*1.11,y+.034,z+.008] as Point);
  join(face,[lip,bound],[fold,body,lit],false);
  const seam=bound.map(([x,y,z])=>[x*1.013,y+.009,z+.004] as Point);
  join(face,[bound,seam],[edge,lit],false);
  // Fill the rear of the hood opening with a fabric bevel, rather than a
  // free trim strip floating above the brow or punching through the skin.
  const inside=bound.map(([x,y,z],i)=>{
   const a=[-58,-43,-24,0,24,43,58][i];
   return arc(a,y+.097,.319,.314,-.034);
  });
  join(face,[seam,inside],[lit,body,fold],false);
 });
 piece('head','layered-lower-mask',face=>{
  const span=[-111,-80,-54,-27,0,27,54,80,111];
  const high=span.map(a=>arc(a,-.034-Math.abs(a)*.00014,.281,.292,.012));
  const middle=span.map(a=>arc(a,-.123+Math.abs(a)*.00019,.272,.261,.021));
  const low=span.map(a=>arc(a,-.227+Math.abs(a)*.00074,.191,.196,.006));
  join(face,[high,middle,low],[body,ink,fold,body],false);
  join(face,[high,high.map(([x,y,z])=>[x*1.005,y-.024,z+.005] as Point)],[edge,lit,accent],false);
  face(fold,[-.17,-.135,.233],[-.104,-.172,.260],[.13,-.101,.283],[.198,-.059,.234]);
  face(lit,[-.13,-.155,.251],[-.09,-.170,.268],[.121,-.104,.289],[.151,-.091,.275]);
  face(accent,[-.249,-.081,-.107],[-.307,-.108,-.123],[-.428,-.193,-.196],[-.375,-.122,-.202]);
  face(lit,[-.259,-.093,-.126],[-.304,-.128,-.143],[-.339,-.232,-.227],[-.281,-.189,-.206]);
 });
 piece('torso','volume-cut-wrap-tunic',face=>{
  // A full shell and overlapping collar, not details painted on a box.
  const waist=tailored(-.31,.327,.205),mid=tailored(-.07,.338,.220),
   shoulder=tailored(.28,.353,.229),seam=tailored(.30,.310,.210),neck=tailored(.374,.223,.171);
  join(face,[waist,mid,shoulder,seam,neck],[body,fold,body,ink,lit]);
  // The soft neck wrap bridges the visual gap under the hood without
  // being attached to, or constraining, the turning physical head.
  const roll=(r:Point[],height:number)=>r.map(([x,y,z])=>[x,y+height*(.45+x+z),z] as Point);
  join(face,[
   roll(tailored(.274,.316,.240),.018),roll(tailored(.316,.300,.252),.021),
   roll(tailored(.371,.245,.224),.038),roll(tailored(.430,.184,.174),.026),
   roll(tailored(.451,.167,.162),.012)
  ],[fold,body,lit,accent]);
  // The left fold physically overlaps the right, with an inset between.
  // One continuous fabric lap crosses from the scarf down to the belt.
  // Its folded ridge stands forward of the seam. No crossing decals.
  join(face,[
   [[-.262,.250,.232],[-.166,.264,.259],[-.112,.278,.235]],
   [[-.152,.095,.244],[-.056,.107,.266],[.014,.120,.239]],
   [[-.008,-.099,.244],[.087,-.098,.264],[.157,-.100,.237]],
   [[.095,-.224,.232],[.183,-.218,.249],[.252,-.213,.232]]
  ],[lit,body,fold],false);
  face(accent,[-.314,-.226,.228],[.319,-.195,.229],[.299,-.299,.230],[-.313,-.310,.213]);
  face(lit,[-.295,-.249,.233],[.294,-.215,.235],[.274,-.243,.239],[-.290,-.271,.236]);
  face(fold,[-.33,.176,-.165],[.335,.181,-.168],[.237,.043,-.196],[-.247,.024,-.199]);
 });
 piece('pelvis','belt-and-split-cloth',face=>{
  join(face,[tailored(-.163,.321,.204),tailored(.016,.338,.210),tailored(.143,.329,.197)],[fold,body,accent,fold]);
  face(lit,[-.274,.064,.211],[-.032,.053,.233],[-.044,-.234,.252],[-.264,-.172,.231]);
  face(fold,[.043,.065,.222],[.275,.064,.210],[.263,-.196,.237],[.109,-.231,.252]);
  face(accent,[.183,.075,.249],[.251,.048,.253],[.28,-.103,.274],[.195,-.205,.265]);
  face(body,[-.281,.077,-.212],[.247,.077,-.219],[.21,-.205,-.239],[-.242,-.165,-.229]);
 });
 for(const side of ['left','right']){
  const a=side==='left'?1:-1;
  piece(side+' upper arm','structured-soft-sleeve',face=>{
   join(face,[oct(-.14,.122,.128),oct(-.030,.147,.152),oct(.105,.156,.160),oct(.180,.115,.119)],[body,fold,body,lit]);
   join(face,[oct(-.13,.124,.131),oct(-.102,.135,.141)],[edge,body]);
  });
  piece(side+' forearm','spiral-cloth-wrap',face=>{
   const rings=[oct(-.172,.090,.096,.008),oct(-.137,.109,.115,.008),
    oct(-.092,.119,.122,.011),oct(-.045,.106,.113,.010),oct(.005,.118,.123,.011),
    oct(.052,.109,.113,.008),oct(.103,.116,.119,.008),oct(.143,.097,.100,.007)];
   for(const row of rings)for(const p of row)p[1]+=p[0]*a*.10;
   join(face,rings,[body,fold,lit,body]);
  });
  piece(side+' thigh','loose-folded-trousers',face=>{
   join(face,[oct(-.25,.100,.108),oct(-.122,.132,.138),oct(.015,.149,.158),
    oct(.168,.153,.159),oct(.225,.119,.123)],[ink,body,fold,body]);
  });
  piece(side+' shin','folded-shin-wrap',face=>{
   join(face,[oct(-.211,.090,.101),oct(-.156,.116,.126),
    oct(-.10,.129,.135),oct(-.049,.119,.126),oct(.003,.128,.138),
    oct(.063,.116,.125),oct(.120,.125,.132),oct(.164,.100,.115)],[fold,body,lit,body]);
  });
  piece(side+' foot','split-sole-shoe-cover',face=>{
   join(face,[oct(-.091,.135,.238,.012),oct(-.066,.143,.241,.001)],[ink,fold]);
   join(face,[oct(-.066,.143,.241,.001),oct(.064,.131,.217,.007),oct(.094,.092,.146,-.015)],[body,ink,fold]);
  });
 }
 for(const root of mounts.values())root.updateMatrixWorld(true);
 return mounts;
}
