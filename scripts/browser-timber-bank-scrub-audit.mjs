import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const origins=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4582'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4583')];
assert.ok(origins.every(x=>x.protocol==='http:'&&['127.0.0.1','localhost'].includes(x.hostname)));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[],rows=[];
const folder=process.env.AUDIT_IMAGES||'';
if(folder)await mkdir(folder,{recursive:true});
try{
 for(const [index,url] of origins.entries())for(const touch of [false,true]){
  const page=await browser.newPage(touch?{viewport:{width:414,height:830},isMobile:true,hasTouch:true}:{viewport:{width:950,height:700}});
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__scrubAudit={view,lab,clock,reset}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',url).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  const data=await page.evaluate(async()=>{
   const a=window.__scrubAudit,{lab,view,clock}=a;
   const {TIMBER}=await import('/src/arena-layout.ts');
   clock.advance=()=>0;
   document.querySelector('#randomize').checked=false;document.querySelector('#seed').value='42';document.querySelector('#arena').value='timber';
   a.reset(true);clock.setPaused(true);
   const bank=TIMBER.decor.filter(d=>d.color===0x718747),focus=bank.reduce((best,d)=>Math.hypot(d.p.x+13.96,d.p.z-10.98)<Math.hypot(best.p.x+13.96,best.p.z-10.98)?d:best).p;
   view.setShadows(false);view.controls.enableDamping=false;
   view.sync(lab,1,null);view.camera.position.set(focus.x+1.15,focus.y+1.08,focus.z+2.35);
   view.controls.target.set(focus.x,focus.y+.08,focus.z);view.controls.update();view.render(2000);
   const image=view.renderer.domElement.toDataURL(),draws=view.renderer.info.render.calls,tri=view.renderer.info.render.triangles;
   const dune=view.fort.group.children.find(c=>c.isMesh);
   view.resetCamera();view.render(2000);
   return {bank:bank.map(d=>({p:d.p,size:d.size,q:d.q})),scrub:bank.filter(d=>d.shape==='scrub').length,draws,tri,geometry:dune.geometry.attributes.position.count/3,
    colliders:lab.world.colliders.len(),bodies:lab.world.bodies.len(),physics:lab.staticColliders.length,focus,image,wide:view.renderer.domElement.toDataURL()};
  });
  const {image,wide,...row}=data;rows.push({index,touch,...row,images:[image,wide]});
  if(folder){
   const store=(suffix,value)=>writeFile(folder+'/'+index+'-'+(touch?'phone':'desktop')+'-'+suffix+'.png',Buffer.from(value.split(',')[1],'base64'));
   await store('near',image);await store('wide',wide);
  }
  await page.close();
 }
 for(const i of [0,1]){
  const old=rows[i],next=rows[i+2];
  assert.deepEqual(old.bank,next.bank);
  assert.ok(next.scrub>=18);assert.equal(old.scrub,0);
  assert.equal(next.draws,old.draws);assert.equal(next.geometry,old.geometry-next.scrub);
  for(const key of ['bodies','colliders','physics'])assert.equal(next[key],old[key]);
  assert.notEqual(next.images[0],old.images[0]);
 }
 assert.deepEqual(errors,[]);
 console.log('TIMBER_BANK_SCRUB_BROWSER',JSON.stringify(rows.map(({bank,images,...r})=>({...r,locations:bank.length}))));
}finally{await browser.close();}
