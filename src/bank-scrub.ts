import * as THREE from 'three';
type Point=[number,number,number];

// Five small sprays on a crooked perennial instead of a green rock.
// The old marker had 36 triangles. This replacement uses 35 in the same
// merged landscape batch, with no textures, instancing or new colliders.
export function bankScrubGeometry(){
 const verts:number[]=[],shades:number[]=[];
 const triangle=(a:Point,b:Point,c:Point,color:number,faceUp=false)=>{
  const up=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]);
  verts.push(...a,...(faceUp&&up<0?c:b),...(faceUp&&up<0?b:c));
  shades.push(color,color,color);
 };
 for(let i=0;i<5;i++){
  const angle=i*2.39996323+.31,dx=Math.sin(angle),dz=Math.cos(angle);
  const reach=.29+(i%3)*.035,tipY=.46-(i%3)*.09;
  const along=(f:number,side:number,y:number):Point=>[dx*reach*f+dz*side,y,dz*reach*f-dx*side];
  triangle(along(0,-.017,-.49),along(.03,.017,-.49),along(1,0,tipY),.70+i*.025);
  for(let j=0;j<3;j++){
   const k=.35+j*.21,side=j===1?-1:1,rootY=-.38+k*(tipY+.38);
   const length=.15+(i+j)%3*.019,width=.078+j*.012;
   const start=along(k,0,rootY);
   const end=along(k+.40,side*length,rootY+.16+j*.015);
   const mid=along(k+.25,side*length*.53,rootY+.19);
   const low:[number,number,number]=[mid[0]-dx*width,mid[1]-.085,mid[2]-dz*width];
   const high:[number,number,number]=[mid[0]+dx*width,mid[1]-.05,mid[2]+dz*width];
   const tone=.79+j*.12+(i%3)*.048;
   triangle(start,low,end,tone*.88,true);triangle(start,end,high,tone,true);
  }
 }
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));g.computeVertexNormals();
 return {g,shades};
}
