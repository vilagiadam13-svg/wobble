import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const urls=[process.env.BASELINE_AUDIT_URL,process.env.AUDIT_URL].map(x=>new URL(x));
assert.ok(urls.every(u=>u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
function pixels(a,b){
 assert.equal(a.length,b.length);
 let any=0,large=0,max=0;
 for(let i=0;i<a.length;i+=4){const d=Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]),Math.abs(a[i+3]-b[i+3]));any+=d>0;large+=d>4;max=Math.max(max,d);}
 return {any,large,max,total:a.length/4};
}
try{
 for(const touch of [false,true]){
  const pair=[];
  for(const [index,url] of urls.entries()){
   const page=await browser.newPage(touch?{viewport:{width:414,height:896},isMobile:true,hasTouch:true,deviceScaleFactor:1}:{viewport:{width:1200,height:800},deviceScaleFactor:1}),errors=[];
   page.on('pageerror',e=>errors.push(String(e)));
   await page.route('**/src/ragdoll-main.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),anchor='function controls()';
    assert.ok(source.includes(anchor));
    await route.fulfill({response,body:source.replace(anchor,'window.__eyeBatchAudit={view,lab,clock,step,place,selectKind,controllers,match:()=>match}; '+anchor)});
   });
   await page.goto(new URL('/ragdoll.html?debug=1',url).href);
   await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
   await page.selectOption('#render-quality','50');
   pair.push(await page.evaluate(async index=>{
    const {view,lab,clock,step,place,selectKind,controllers,match}=window.__eyeBatchAudit;
    const THREE=await import('/node_modules/.vite/deps/three.js');
    clock.advance=()=>0;
    document.querySelector('#randomize').checked=false;document.querySelector('#seed').value='42';
    document.querySelector('#arena').value='grid';document.querySelector('#ffa').checked=false;
    document.querySelector('#reset').click();clock.setPaused(true);
    document.querySelector('#team-red').click();selectKind('plain');
    for(let i=0;i<16;i++)place({x:(i%4-1.5)*2.7,y:0,z:(Math.floor(i/4)-1.5)*2.7},0);
    if(lab.dummyCount!==16)throw Error('fixture placement failed');
    const canvas=view.renderer.domElement,ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
    const rows=[],faces=[];
    const promote=(name,eye,target,shadow=false)=>{
     view.camera.position.set(...eye);view.controls.target.set(...target);view.controls.update();
     view.setShadows(shadow);view.setHealth(match().health);view.sync(lab,1,null);
     view.renderer.render(view.scene,view.camera);
     const data=view.renderer.info.render,pupils=view.eyePupils?.batches;
     const pv=new THREE.Matrix4().multiplyMatrices(view.camera.projectionMatrix,view.camera.matrixWorldInverse),f=new THREE.Frustum().setFromProjectionMatrix(pv,view.camera.coordinateSystem),actual=[],submitted=[];
     for(const w of view.eyes)if(w.root.visible)for(const e of w.eyes)if(f.intersectsObject(e.pupil)){
      actual.push({shape:Math.fround(e.pupil.geometry.parameters.thetaLength),matrix:e.pupil.matrixWorld.elements.map(Math.fround),normal:new THREE.Matrix3().getNormalMatrix(e.pupil.matrixWorld).elements.map(Math.fround)});
      if(e.pupil.visible)throw Error('pupil submitted twice');
     }
     let groups=0;
     if(pupils)for(const [geometry,batch] of pupils)if(batch.mesh.count){
      groups++;
      for(let i=0;i<batch.mesh.count;i++){
       const shape=batch.apertures?.getX(i)??Math.fround(geometry.parameters.thetaLength);
       const m=new THREE.Matrix4(),normal=batch.normal.flatMap(n=>[n.getX(i),n.getY(i),n.getZ(i)]);
       batch.mesh.getMatrixAt(i,m);submitted.push({shape,matrix:m.elements,normal});
      }
     }
     actual.sort((a,b)=>a.shape-b.shape);submitted.sort((a,b)=>a.shape-b.shape);
     ctx.canvas.width=canvas.width;ctx.canvas.height=canvas.height;ctx.drawImage(canvas,0,0);
     const bytes=ctx.getImageData(0,0,canvas.width,canvas.height).data;
     let binary='';for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768));
     rows.push({name,draws:data.calls,triangles:data.triangles,groups,actual,submitted,bitmap:btoa(binary),repairs:lab.integrityRepairs});
    };
    for(let n=0;n<100;n++)clock.singleStep(step);
    promote('crowd',[0,8,14],[0,1.1,.1]);
    for(const f of lab.faces.values()){f.x=.89;f.y=-.67;}
    promote('camera-close-gaze',[4.05,2.1,7],[4.05,2,4.05]);
    promote('side-shadow',[10,3.8,5],[0,1.24,2],true);
    match().fighters[2].hp=0;controllers[2].goLimp();
    for(let n=0;n<67;n++)clock.singleStep(step);
    promote('knockout',[0,8,14],[0,1.1,.1]);
    lab.removeDummy(2);delete controllers[2];clock.singleStep(step);
    promote('packed-removal',[0,8,14],[0,1.1,.1]);
    for(const [id,f] of lab.faces)faces.push([id,f.x,f.y,f.age,f.death?.age]);
    return {rows,faces};
   },index));
   assert.deepEqual(errors,[]);await page.close();
  }
  assert.deepEqual(pair[0].faces,pair[1].faces);
  for(const [i,old] of pair[0].rows.entries()){
   const changed=pair[1].rows[i];assert.equal(old.name,changed.name);
   assert.equal(old.repairs,0);assert.equal(changed.repairs,0);
   assert.deepEqual(old.actual,changed.actual);
   assert.deepEqual(changed.actual,changed.submitted);
   assert.equal(changed.submitted.length,old.actual.length);
   const p=pixels(Buffer.from(old.bitmap,'base64'),Buffer.from(changed.bitmap,'base64'));
   assert.ok(p.large<=8,JSON.stringify({name:old.name,p}));
   assert.equal(old.triangles,changed.triangles);
   assert.equal(changed.groups,old.actual.length?1:0);
   assert.equal(old.draws-changed.draws,old.groups-changed.groups);
   assert.ok(old.groups>=changed.groups);
   console.log('EYE_SINGLE_PUPIL_BATCH_FRAME',JSON.stringify({touch,name:old.name,eyes:old.actual.length,groups:[old.groups,changed.groups],draws:[old.draws,changed.draws],triangles:old.triangles,pixels:p}));
  }
 }
}finally{await browser.close();}
