import type {ArenaBlock} from './arena-layout.ts';
import {add,inv,mul,rotate,sub,v,type V,type Q} from './ragdoll.ts';

type Face={p:V;normal:V;top:V;inverse:Q;halfX:number;halfZ:number};
const CELL=2;
const key=(x:number,z:number)=>x+','+z;

// Static layout only. Build a new index if the layout itself changes.
// Keep original block order in every bin. The broad phase is conservative:
// the sphere around the box (including the original 1mm local tolerance)
// contains its whole top face, regardless of tilt. No nearest-face guessing.
export class StaticSupportIndex{
 private readonly bins=new Map<string,Face[]>();
 private readonly faces:Face[]=[];
 constructor(blocks:readonly ArenaBlock[]){
  for(const b of blocks){
   if(!b.walkable)continue;
   const normal=rotate(v(0,1,0),b.q),top=add(b.p,mul(normal,b.size.y/2));
   if(normal.y<.5)continue;
   const face={p:{...b.p},normal,top,inverse:inv(b.q),halfX:b.size.x/2+.001,halfZ:b.size.z/2+.001};
   this.faces.push(face);
   const radius=Math.hypot(face.halfX,b.size.y/2,face.halfZ)+.01;
   const minX=Math.floor((b.p.x-radius)/CELL),maxX=Math.floor((b.p.x+radius)/CELL),minZ=Math.floor((b.p.z-radius)/CELL),maxZ=Math.floor((b.p.z+radius)/CELL);
   for(let x=minX;x<=maxX;x++)for(let z=minZ;z<=maxZ;z++){
    const k=key(x,z),cell=this.bins.get(k);if(cell)cell.push(face);else this.bins.set(k,[face]);
   }
  }
 }
 get faceCount(){return this.faces.length;}
 private candidates(x:number,z:number){return Number.isFinite(x)&&Number.isFinite(z)?this.bins.get(key(Math.floor(x/CELL),Math.floor(z/CELL)))??[]:this.faces;}
 candidateCount(x:number,z:number){return this.candidates(x,z).length;}
 height(x:number,z:number,maxY:number,ground:number){
  let h=ground;
  // This is the original narrow phase, with the original operation order
  // and comparisons, including ground returned even when above maxY.
  for(const b of this.candidates(x,z)){
   const {normal,top}=b;
   const y=top.y-(normal.x*(x-top.x)+normal.z*(z-top.z))/normal.y;
   if(y>maxY+.001||y<h)continue;
   const local=rotate(sub(v(x,y,z),b.p),b.inverse);
   if(Math.abs(local.x)<=b.halfX&&Math.abs(local.z)<=b.halfZ)h=y;
  }
  return h;
 }
}
