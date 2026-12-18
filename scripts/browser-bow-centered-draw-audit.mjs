import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const u=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4797');
assert.ok(u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname));
const legacy=process.env.LEGACY_BOW==='1';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
await mkdir('audit-results',{recursive:true});
try{
 for(const [touch,arena] of (process.env.BOW_QUICK==='1'?[[false,'grid']]:[[false,'grid'],[true,'grid'],[false,'timber'],[true,'timber']])){
  const p=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
  p.on('pageerror',e=>errors.push(String(e)));
  await p.addInitScript(arena=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena,randomize:false,seed:42,ffa:true,'render-quality':'100'})),arena);
  await p.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,place,match:()=>match}; '+anchor)});
  });
  await p.goto(new URL('/ragdoll.html?debug=1',u).href);
  await p.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await p.evaluate(()=>{window.__audit.clock.advance=()=>0;window.__audit.clock.setPaused(true);});
  const press=s=>touch?p.locator(s).tap():p.locator(s).click();
  // Same actual catalog placement flow and fixed-step fight as a user would see.
  for(const [team,z,angle] of [['blue',-3.1,0],['red',3.3,Math.PI]]){
   await press('#team-'+team);await press('#add-bowman');
   await p.evaluate(({x,z,angle})=>{const a=window.__audit;a.place({x,y:a.lab.groundHeight(x,z),z},angle);},{x:arena==='timber'?-4.4:0,z:arena==='timber'?z-5.0:z,angle});
  }
  await p.waitForFunction(()=>window.__audit.lab.dummyCount===2);
  const proof=await p.evaluate(async()=>{
   const {view,lab,step,match}=window.__audit,m=match();
   const {meshEnvelopeClips,sphereEnvelopeClip}=await import('/prototypes/equipment/pose-clearance.mjs');
   const chest={center:[0,-.025,0],half:[.275,.247,.213],margin:.022,label:'drawing arm into jerkin'};
   let clipDepth=0,clothSamples=0,clipExamples=[];
   let missed=[];let peak=0,photos=null,searching=0,stringMismatch=0,relNockError=0,relTipError=0,hipSample=0,drawingFrame=0,shots=0,streak=false;
   const handVertical=[],handRadius=[],fitRadius=[],drawDepth=[],samples=[],gripGaps=[],palmLocalZ=[];
   view.sync(lab,1,null);
   const maxSteps=940;
   for(let i=1;i<=maxSteps;i++){
    step();
    // Update the visible pose on every simulated render frame, including
    // the carry-to-draw transition before the sampled full-draw frames.
    view.sync(lab,1,null);
    if(m.bows.arrows.some(a=>!a.stuck)){
     streak||=!!view.scene.getObjectByName('bow-flight-streaks')?.visible;
    }
    const b=m.bows.units.get(0);
    peak=Math.max(peak,b.draw);
    if(b.draw<.5||i%3!==0)continue;
    const kit=view.bowmen.units.get(0),{weapon,strings,arrow}=kit;
    if(!arrow.visible){
     if(missed.length<9){
      const torso=kit.mounts.get('torso'),p=weapon.getWorldPosition(weapon.position.clone());
      const axis=weapon.position.clone().set(0,0,1).applyQuaternion(weapon.getWorldQuaternion(weapon.quaternion.clone())).applyQuaternion(torso.quaternion.clone().invert());
      const l=b.rig.get('right forearm'),u=b.rig.get('right upper arm');
      missed.push({take:i,origin:torso.worldToLocal(p).toArray(),axis:axis.toArray(),u:u.def.size.y,l:l.def.size.y});
     }
     searching++;continue;
    }
    weapon.updateWorldMatrix(true,true);
    const v=view.camera.position.clone(),q=view.camera.quaternion.clone();
    const [a,c]=strings.map(line=>[-.5,.5].map(y=>v.clone().set(0,y,0).applyMatrix4(line.matrixWorld)));
    let A=a[0],C=c[0],sep=Infinity;
    for(const x of a)for(const y of c){const d=x.distanceTo(y);if(d<sep){A=x;C=y;sep=d;}}
    const nock=weapon.worldToLocal(A.clone().lerp(C,.5)),arrowNock=arrow.position.clone().add(v.clone().set(0,0,-.91));
    const hold=kit.mounts.get('right hand').getWorldPosition(v.clone());
    const axis=weapon.worldToLocal(hold.clone());
    const handHeight=(hold.y-weapon.getWorldPosition(v.clone()).y);
    const torso=kit.mounts.get('torso');
    const cuff=meshEnvelopeClips(kit.mounts.get('right forearm'),torso,chest);
    const palm=sphereEnvelopeClip(hold,torso,{...chest,radius:.083});
    clothSamples+=cuff.sampled;clipDepth=Math.max(clipDepth,cuff.depth,palm.depth);
    if(cuff.depth||palm.depth)clipExamples.push({i,cuff,palm});

    if(b.draw>.62&&i%3===0){gripGaps.push([i,axis.distanceTo(nock)]);palmLocalZ.push(kit.mounts.get('torso').worldToLocal(hold.clone()).z);}

    relNockError=Math.max(relNockError,Math.hypot(nock.x,nock.y));relTipError=Math.max(relTipError,Math.hypot(arrow.position.x,arrow.position.y));
    stringMismatch=Math.max(stringMismatch,Math.hypot(nock.x-arrowNock.x,nock.y-arrowNock.y,nock.z-arrowNock.z),sep);
    handVertical.push(handHeight);handRadius.push(Math.hypot(axis.x,axis.y));if(nock.z<-.30)fitRadius.push(Math.hypot(axis.x,axis.y));drawDepth.push(nock.z);
    const w=kit.mounts.get('right hand').getWorldQuaternion(q);
    const down=v.clone().set(0,0,1).applyQuaternion(w);
    hipSample+=Number(down.y<-.20);drawingFrame++;
    if(samples.length<4)samples.push({take:i,draw:b.draw,nock:nock.toArray(),tip:arrow.position.toArray(),hand:axis.toArray()});
    if(!photos&&b.draw>.65&&nock.z<-.24){
     const center=weapon.getWorldPosition(v.clone()),look=weapon.getWorldQuaternion(q);
     const shotDirection=v.clone().set(0,0,1).applyQuaternion(look);
     const right=v.clone().set(1,0,0).applyQuaternion(look);
     view.camera.position.copy(center).addScaledVector(right,2.38).addScaledVector(shotDirection,.79);view.camera.position.y+=.45;
     view.controls.target.copy(center).addScaledVector(shotDirection,-.29);view.controls.update();view.render(performance.now());
     photos=view.renderer.domElement.toDataURL();
    }
   }
   for(const b of m.bows.units.values())shots+=b.shots;
   const q=(a,r)=>a.slice().sort((x,y)=>x-y)[Math.floor((a.length-1)*r)]??null;
   return {peak,drawingFrame,searching,missed,clothSamples,clipDepth,clipExamples,hipSample,relNockError,relTipError,stringMismatch,handYMedian:q(handVertical,.5),handRadiusP75:q(handRadius,.75),gripGaps:gripGaps.map(x=>[...x]),palmLocalZ,pulledHandRadiusP75:q(fitRadius,.75),pulledFrames:fitRadius.length,minDepth:Math.min(...drawDepth),samples,shots,hits:m.arrowHits,streak,repairs:lab.integrityRepairs,photos};
  });
  assert.equal(proof.repairs,0);
  assert.ok(proof.photos&&proof.drawingFrame>6&&proof.shots>0&&proof.hits>0,JSON.stringify({...proof,photos:undefined}));
  if(!legacy){
   assert.ok(proof.relNockError<.006&&proof.relTipError<.006&&proof.stringMismatch<.009,JSON.stringify({touch,arena,...proof,photos:undefined}));
   assert.ok(proof.minDepth<-.24&&proof.gripGaps.every(([,g])=>g<.043),JSON.stringify({touch,arena,...proof,photos:undefined}));
   assert.ok(proof.hipSample/proof.drawingFrame>=.80);
   assert.ok(proof.clothSamples>500&&proof.clipDepth===0,JSON.stringify({touch,arena,samples:proof.clothSamples,depth:proof.clipDepth,examples:proof.clipExamples.slice(0,4)}));
   assert.ok(proof.searching/(proof.drawingFrame+proof.searching)<.25,JSON.stringify({touch,arena,visible:proof.drawingFrame,unfitted:proof.searching,missed:proof.missed}));
   assert.equal(proof.streak,false);
  }
  const {photos,gripGaps,palmLocalZ,...x}=proof;
  x.maxGripGap=Math.max(...gripGaps.map(([,d])=>d));
  await writeFile('audit-results/bow-draw-'+arena+'-'+(touch?'touch':'desktop')+(legacy?'-old':'-new')+'.png',Buffer.from(photos.split(',')[1],'base64'));
  console.log('BOW_CENTERED_DRAW',JSON.stringify({touch,arena,...x}));
  await p.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
