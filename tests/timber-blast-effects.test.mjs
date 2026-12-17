import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {TimberEffects,DUST_CAP,DIRT_CAP} from '../src/timber-effects.ts';
import {BLAST_PARTICLE_CAP,BLAST_DRAW_CAP} from '../src/log-trap-blast-fx.ts';
import {terrainHeight} from '../src/timber-terrain.ts';
const point={x:8.6,y:terrainHeight(8.6,4.2),z:4.2},event={kind:'blast',point,strength:1,velocity:{x:-2,y:0,z:4}},cam=new THREE.Vector3(point.x+2,point.y+3,point.z+4);
const tick=(fx,n)=>{for(let i=0;i<n;i++)fx.update(1/60);};
function snapshot(fx){
 const result={};for(const [k,{mesh}] of Object.entries(fx.blast.pools)){const instances=[];
  for(let i=0;i<mesh.count;i++){const m=new THREE.Matrix4(),c=new THREE.Color();mesh.getMatrixAt(i,m);mesh.getColorAt(i,c);assert.ok(m.elements.every(Number.isFinite));assert.ok([c.r,c.g,c.b].every(Number.isFinite));instances.push({matrix:[...m.elements],color:c.toArray()});}
  result[k]=instances;
 }return result;
}
test('blast has distinct volumetric layers, early flash, delayed smoke, ballistic debris and finite decay',()=>{
 const fx=new TimberEffects();assert.equal(fx.group.children.length,2);
 fx.emit(event,cam);assert.equal(fx.group.children.length,3);assert.equal(fx.blast.group.parent,fx.group);
 tick(fx,2);const early=fx.blast.counts;assert.ok(early.flash>0&&early.core>0&&early.chips>0&&early.sparks>0);assert.equal(early.smoke,0);
 const a=snapshot(fx),y=a.sparks[0].matrix[13];tick(fx,5);const b=snapshot(fx);assert.ok(b.sparks[0].matrix[13]>y,'sparks rise initially');
 tick(fx,10);const mid=fx.blast.counts;assert.equal(mid.flash,0);assert.ok(mid.core>0&&mid.smoke>0&&mid.dust>0);assert.ok(mid.chips>0);
 tick(fx,20);const late=fx.blast.counts;assert.equal(late.flash+late.core+late.sparks,0);assert.ok(late.smoke>0);snapshot(fx);
 tick(fx,80);assert.equal(fx.activeCount,0);assert.equal(fx.group.children.length,2);assert.equal(fx.blast.group.parent,null);
 assert.ok(fx.shakeOffset(new THREE.Vector3()).length()<.001);
 console.log('BLAST_PHASES',JSON.stringify({early,mid,late,cap:BLAST_PARTICLE_CAP,drawCap:BLAST_DRAW_CAP}));
});
test('repeated bursts have a fixed pool budget, finite matrices and no shadow or rigid-body effect',()=>{
 const fx=new TimberEffects(),poolRefs=Object.values(fx.blast.pools).map(p=>({mesh:p.mesh,slots:p.slots,geometry:p.mesh.geometry,material:p.mesh.material}));
 for(let i=0;i<50;i++){fx.emit(event,cam);fx.emit({kind:'slam',point,strength:1,velocity:event.velocity},cam);fx.update(.016);}
 assert.ok(fx.blast.activeCount<=BLAST_PARTICLE_CAP);assert.ok(fx.activeCount<=BLAST_PARTICLE_CAP+DUST_CAP+DIRT_CAP);assert.equal(fx.blast.group.children.length,BLAST_DRAW_CAP);
 for(const [i,p] of Object.values(fx.blast.pools).entries()){
  assert.equal(p.mesh,poolRefs[i].mesh);assert.equal(p.slots,poolRefs[i].slots);assert.equal(p.mesh.geometry,poolRefs[i].geometry);assert.equal(p.mesh.material,poolRefs[i].material);
  assert.ok(p.mesh.count<=p.slots.length);assert.equal(p.mesh.castShadow,false);assert.equal(p.mesh.receiveShadow,false);
 }
 snapshot(fx);assert.ok(fx.shakeOffset(new THREE.Vector3()).length()<=.142);
 fx.clear();assert.equal(fx.activeCount,0);assert.equal(fx.group.children.length,2);assert.equal(fx.shakeOffset(new THREE.Vector3()).length(),0);
 assert.ok(Object.values(fx.blast.counts).every(n=>n===0));
});
test('reset preserves reproducible geometry and distance-bounded shake; ordinary effects stay independent',()=>{
 const near=new TimberEffects(),far=new TimberEffects();near.emit(event,cam);far.emit(event,new THREE.Vector3(point.x+70,point.y+30,point.z+70));tick(near,3);tick(far,3);
 const a=near.shakeOffset(new THREE.Vector3()).length(),b=far.shakeOffset(new THREE.Vector3()).length();assert.ok(a>b&&b>0);
 const first=snapshot(near);near.clear();near.emit(event,cam);tick(near,3);assert.deepEqual(snapshot(near),first);
 near.clear();near.emit({kind:'roll',point,strength:.5,velocity:event.velocity},cam);tick(near,1);
 assert.equal(near.blast.activeCount,0);assert.equal(near.group.children.length,2);assert.ok(near.dust.count>0);assert.equal(near.shakeOffset(new THREE.Vector3()).length(),0);
 near.clear();for(const e of [{...event,strength:0},{...event,strength:NaN},{...event,point:{...point,x:Infinity}},{...event,velocity:{...event.velocity,z:NaN}}])near.emit(e,cam);
 assert.equal(near.activeCount,0);assert.equal(near.group.children.length,2);
});

test('full-strength cartoon burst remains readable without covering the arena',()=>{
 const fx=new TimberEffects();fx.emit(event,cam);tick(fx,12);
 const layers=snapshot(fx),core=layers.core;
 assert.ok(core.length>=16);
 const size=m=>Math.max(Math.hypot(...m.slice(0,3)),Math.hypot(...m.slice(4,7)),Math.hypot(...m.slice(8,11)));
 const extent=core.map(x=>Math.hypot(x.matrix[12]-point.x,x.matrix[13]-point.y,x.matrix[14]-point.z)+size(x.matrix));
 console.log('CARTOON_BLAST_EXTENT',JSON.stringify({core:core.length,maxExtent:Math.max(...extent),maxParticle:Math.max(...core.map(x=>size(x.matrix))),active:fx.blast.activeCount}));
 assert.ok(Math.max(...extent)>1.65&&Math.max(...extent)<3.15,'compact but substantial orange core; previous 4.1m extent rejected by Director');
 assert.ok(Math.max(...core.map(x=>size(x.matrix)))>.50&&Math.max(...core.map(x=>size(x.matrix)))<1.10,'readable bounded fire facets');
 assert.ok(fx.blast.activeCount<=BLAST_PARTICLE_CAP);
 tick(fx,100);assert.equal(fx.activeCount,0);
});
