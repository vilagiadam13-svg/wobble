import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createHash} from 'node:crypto';
const origins=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4472'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4473')];
assert.ok(origins.every(x=>x.protocol==='http:'&&['127.0.0.1','localhost'].includes(x.hostname)&&!x.username&&!x.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const rows=[];
try{
 for(const [index,url] of origins.entries()){
  const page=await browser.newPage({viewport:{width:1440,height:950},deviceScaleFactor:1}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__settledProps={view,grab,lab,clock}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',url).href,{waitUntil:'domcontentloaded'});
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.selectOption('#arena','grid');await page.locator('#reset').click();
  const result=await page.evaluate(()=>{
   const {view,lab,clock}=window.__settledProps;
   clock.advance=()=>0;clock.setPaused(true);
   view.setShadows(false);
   view.camera.position.set(0,12,16);view.controls.target.set(0,.65,0);view.controls.update();
   const props=[];
   for(let i=0;i<24;i++){
    const kind=['crate','barrel','block'][i%3];
    props.push(lab.spawnProp(kind,{x:(i%6-2.5)*1.58,y:kind==='barrel'?.47:.42,z:(Math.floor(i/6)-1.5)*2.02},i*.11));
   }
   for(let n=0;n<150;n++)lab.step();
   for(const p of props)p.body.sleep();
   lab.collapse();view.sync(lab,1,null);view.render(performance.now());
   let inSync=false,transforms=0;const batches=view.propBatches.root.children;
   const version=()=>batches.reduce((n,b)=>n+b.instanceMatrix.version,0),start=version();
   for(const mesh of view.propMeshes.values()){
    const update=mesh.updateMatrixWorld.bind(mesh);
    mesh.updateMatrixWorld=(...args)=>{if(inSync)transforms++;return update(...args);};
   }
   const frames=[];
   function capture(){
    frames.push([...view.propMeshes.values()].map(m=>m.matrix.toArray()));
   }
   for(let n=0;n<120;n++){
    lab.step();
    inSync=true;view.sync(lab,(n%9)/8,null);inSync=false;
    capture();
    if(n%4===0)view.render(performance.now());
   }
   const steadyUpdates=transforms,steadyUploads=version()-start;
   const move=props[10],original=move.body.translation();
   move.body.setTranslation({x:original.x,y:original.y+.68,z:original.z},true);
   move.body.setLinvel({x:.38,y:.45,z:0},true);
   const moving=[],mesh=view.propMeshes.get(move);
   for(let n=0;n<26;n++){
    lab.step();inSync=true;view.sync(lab,.77,null);inSync=false;
    moving.push(mesh.matrix.toArray());
    if(n%4===0)view.render(performance.now());
   }
   const chosen=mesh.position.clone();
   lab.removeProp(move);
   const replacement=lab.spawnProp('barrel',{x:chosen.x,y:1.72,z:chosen.z},0);
   lab.step();view.sync(lab,1,null);view.render(performance.now());
   assertIsReplacement();
   function assertIsReplacement(){if(view.propMeshes.has(move)||!view.propMeshes.has(replacement))throw Error('stale prop proxy');}
   const still=props.filter(p=>p!==move).every(p=>!!view.propMeshes.get(p));
   const image=view.renderer.domElement.toDataURL(),draws=view.renderer.info.render.calls,triangles=view.renderer.info.render.triangles;
   lab.reset('standing',42,true,'grid');view.sync(lab,1,null);view.render(performance.now());
   return {steadyUpdates,steadyUploads,totalUpdates:transforms,frames,moving,image,draws,triangles,still,left:view.propBatches.root.children.length,meshes:view.propMeshes.size};
  });
  assert.deepEqual(errors,[]);
  const {frames,moving,image,...rest}=result,hash=v=>createHash('sha256').update(v).digest('hex');
  rows.push({index,...rest,frames:hash(JSON.stringify(frames)),moving:hash(JSON.stringify(moving)),frame:hash(image)});
  await page.close();
 }
 const [old,next]=rows;
 assert.ok(old.still&&next.still);
 assert.equal(old.left+old.meshes+next.left+next.meshes,0);
 assert.equal(old.frames,next.frames);assert.equal(old.moving,next.moving);assert.equal(old.frame,next.frame);
 assert.equal(old.draws,next.draws);assert.equal(old.triangles,next.triangles);
 assert.ok(old.steadyUpdates>2700&&next.steadyUpdates===0);
 assert.ok(old.steadyUploads>0&&next.steadyUploads===0);
 assert.ok(next.totalUpdates>0,'waking and moving props must still update their exact pose');
 console.log('SETTLED_PROP_REUSE_BROWSER_OK',JSON.stringify(rows));
}finally{await browser.close();}
