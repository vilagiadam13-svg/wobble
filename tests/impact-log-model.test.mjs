import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {makeArenaProp,makeLogGeometry} from '../src/arena-prop-models.ts';
function stats(g){
 const p=g.getAttribute('position'),c=g.getAttribute('color'),n=g.getAttribute('normal'),edges=new Map(),triangles=new Set();
 const key=v=>v.toArray().map(x=>Math.round(x*1e6)).join(',');
 let volume=0,area=0,degenerate=0,duplicate=0;
 const a=new THREE.Vector3(),b=new THREE.Vector3(),d=new THREE.Vector3(),ab=new THREE.Vector3(),ad=new THREE.Vector3();
 for(let i=0;i<p.count;i+=3){
  a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,i+1);d.fromBufferAttribute(p,i+2);
  const A=key(a),B=key(b),D=key(d),tk=[A,B,D].sort().join('|');if(triangles.has(tk))duplicate++;triangles.add(tk);
  for(const [x,y] of [[A,B],[B,D],[D,A]]){const k=x<y?x+'|'+y:y+'|'+x,v=edges.get(k)||[0,0];v[0]++;v[1]+=x<y?1:-1;edges.set(k,v);}
  const ar=ab.subVectors(b,a).cross(ad.subVectors(d,a)).length()/2;area+=ar;if(ar<1e-10)degenerate++;
  volume+=a.dot(ab.copy(b).cross(d))/6;
 }
 g.computeBoundingBox();const finite=[p,c,n].every(x=>x&&x.array.every(Number.isFinite));
 return {triangles:p.count/3,volume,area,degenerate,duplicate,finite,edgeErrors:[...edges.values()].filter(([count,direction])=>count!==2||direction!==0).length,bounds:[g.boundingBox.min.toArray(),g.boundingBox.max.toArray()]};
}
test('enchanted log has the exact ordinary log envelope and closed outward surface',()=>{
 const normal=makeLogGeometry(),explicit=makeLogGeometry(false),impact=makeLogGeometry(true);
 try{
  for(const name of ['position','color','normal'])assert.deepEqual(normal.getAttribute(name).array,explicit.getAttribute(name).array,'ordinary default unchanged');
  const a=stats(normal),b=stats(impact);
  console.log('IMPACT_LOG_GEOMETRY',JSON.stringify({normal:a,impact:b}));
  for(const s of [a,b]){assert.ok(s.finite&&s.volume>0);assert.equal(s.degenerate,0);assert.equal(s.duplicate,0);assert.equal(s.edgeErrors,0);}
  assert.deepEqual(b.bounds,a.bounds,'same outer envelope');assert.ok(Math.abs(a.volume-b.volume)<1e-6&&Math.abs(a.area-b.area)<1e-6,'inset motifs partition existing surfaces');
  assert.equal(a.triangles,672);assert.equal(b.triangles,720);assert.ok(b.triangles<800);
  const p=impact.getAttribute('position'),c=impact.getAttribute('color'),bright=new THREE.Color(0xffa43e);
  let accents=0,ends=0;const sideQuadrants=new Set();
  for(let i=0;i<p.count;i+=3){
   if(Math.abs(c.getX(i)-bright.r)<1e-6&&Math.abs(c.getY(i)-bright.g)<1e-6&&Math.abs(c.getZ(i)-bright.b)<1e-6){
    accents++;const x=(p.getX(i)+p.getX(i+1)+p.getX(i+2))/3,z=(p.getZ(i)+p.getZ(i+1)+p.getZ(i+2))/3;sideQuadrants.add(Math.floor(((Math.atan2(z,x)+Math.PI*2)%(Math.PI*2))/(Math.PI/2)));
   }
   if(Math.abs(Math.abs(p.getY(i))-.5)<1e-7&&Math.abs(Math.abs(p.getY(i+1))-.5)<1e-7&&Math.abs(Math.abs(p.getY(i+2))-.5)<1e-7&&c.getX(i)>.7&&c.getY(i)<.6)ends|=p.getY(i)>0?1:2;
  }
  assert.equal(accents,4);assert.ok(sideQuadrants.size>=3,'side identification from multiple directions');assert.equal(ends,3,'both exposed end grains have amber accent');
 }finally{normal.dispose();explicit.dispose();impact.dispose();}
});
test('factory supplies one cached mesh per impact log, no extra objects or materials',()=>{
 const a=makeArenaProp('impact-log'),b=makeArenaProp('impact-log'),ordinary=makeArenaProp('log');
 assert.ok(a.isMesh&&b.isMesh&&a!==b);assert.equal(a.name,'arena-impact-log');assert.equal(ordinary.name,'arena-log');
 assert.equal(a.geometry,b.geometry);assert.notEqual(a.geometry,ordinary.geometry);assert.equal(a.material,ordinary.material);
 assert.equal(a.children.length,0);assert.equal(a.castShadow,true);assert.equal(a.receiveShadow,true);
 assert.deepEqual(a.geometry.boundingBox.min.toArray(),ordinary.geometry.boundingBox.min.toArray());
 assert.deepEqual(a.geometry.boundingBox.max.toArray(),ordinary.geometry.boundingBox.max.toArray());
});
