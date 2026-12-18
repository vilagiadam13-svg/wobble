import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const origins=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4263'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4264')];
assert.ok(origins.every(x=>x.protocol==='http:'&&['127.0.0.1','localhost'].includes(x.hostname)&&!x.username&&!x.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
await mkdir('audit-results',{recursive:true});
try {
 const rows=[];
 for(const phone of [false,true])for(const [version,url] of origins.entries()){
  const page=await browser.newPage(phone?{viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1}:{viewport:{width:1440,height:950},deviceScaleFactor:1}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__propBatch={view,grab,lab,clock,step}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',url).href,{waitUntil:'domcontentloaded'});
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.selectOption('#arena','grid');await page.locator('#reset').click();
  await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
  const {png,xy,...info}=await page.evaluate(phone=>{
   const {view,lab,clock}=window.__propBatch;
   clock.advance=()=>0;clock.setPaused(true);
   view.setShadows(false);
   view.camera.position.set(0,phone?14:11,phone?15:13);view.controls.target.set(0,.35,0);view.controls.update();
   const render=()=>{lab.collapse();view.sync(lab,1,null);view.render(performance.now());return {draws:view.renderer.info.render.calls,triangles:view.renderer.info.render.triangles};};
   const before=render(),parts=[];
   for(let i=0;i<24;i++){
    const x=(i%6-2.5)*1.45,z=(Math.floor(i/6)-1.5)*1.60,kind=['crate','barrel','block'][i%3];
    parts.push(lab.spawnProp(kind,{x,y:kind==='barrel'?.47:.42,z},i*.11));
   }
   for(let n=0;n<40;n++)lab.step();
   const frame=render(),png=view.renderer.domElement.toDataURL();
   const chosen=parts[14],p0=chosen.body.translation(),r=view.renderer.domElement.getBoundingClientRect();
   const p=view.camera.position.clone().set(p0.x,p0.y,p0.z).project(view.camera);
   const xy={x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2};
   window.__propTarget=chosen;
   return {png,xy,before,frame,props:lab.props.length,bodies:lab.world.bodies.len(),colliders:lab.world.colliders.len(),batches:view.propBatches?.root.children.map(b=>b.count)??[]};
  },phone);
  const buffer=Buffer.from(png.split(',')[1],'base64');assert.ok(buffer.length>14000);
  await writeFile('audit-results/prop-batches-'+(phone?'touch':'desktop')+(version?'-after':'-before')+'.png',buffer);
  if(phone){
   const session=await page.context().newCDPSession(page);
   await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:xy.x,y:xy.y,id:1}]});
   try{assert.ok(await page.evaluate(()=>window.__propBatch.grab.part===window.__propTarget),'the physical body stays pickable on touch');}
   finally{await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
  }else{
   await page.mouse.move(xy.x,xy.y);await page.mouse.down();
   try{assert.ok(await page.evaluate(()=>window.__propBatch.grab.part===window.__propTarget),'the physical body stays pickable with the mouse');}
   finally{await page.mouse.up();}
  }
  const after=await page.evaluate(()=>{
   const {view,lab,clock}=window.__propBatch;
   const source=lab.props.find(p=>p.def.name==='Crate'),t=source.body.translation();
   const stone=lab.spawnProp('block',{x:t.x,y:t.y+2.05,z:t.z},0);stone.body.setLinvel({x:0,y:-9,z:0},true);
   for(let n=0;n<70;n++){lab.step();lab.resolveDestruction();}
   lab.collapse();view.sync(lab,1,null);view.render(performance.now());
   const broken=lab.destruction.cratesBroken,fragments=lab.props.filter(p=>p.def.name==='Wood fragment'),rendered=fragments.filter(p=>view.propMeshes.get(p)?.visible).length;
   lab.reset('standing',42,true,'grid');clock.setPaused(true);lab.collapse();view.sync(lab,1,null);view.render(performance.now());
   return {broken,fragments:fragments.length,rendered,leftover:view.propBatches?.root.children.length??0,draws:view.renderer.info.render.calls,triangles:view.renderer.info.render.triangles};
  });
  assert.ok(after.broken>0&&after.fragments>0&&after.fragments===after.rendered,JSON.stringify(after));
  assert.equal(after.leftover,0);assert.equal(after.draws,info.before.draws);assert.equal(after.triangles,info.before.triangles);
  assert.deepEqual(errors,[]);
  rows.push({phone,version,...info,after});await page.close();
 }
 for(let i=0;i<rows.length;i+=2){
  const [a,b]=rows.slice(i,i+2);
  assert.ok(a.props===24&&b.props===24);
  assert.equal(a.bodies,b.bodies);assert.equal(a.colliders,b.colliders);
  assert.equal(a.frame.triangles,b.frame.triangles);assert.equal(a.frame.draws-b.frame.draws,21);
  assert.deepEqual(b.batches.sort((x,y)=>x-y),[8,8,8]);
 }
 console.log('INTACT_PROP_BATCH_BROWSER_OK',JSON.stringify(rows));
}finally{await browser.close();}
