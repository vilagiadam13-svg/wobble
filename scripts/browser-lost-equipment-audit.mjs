import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const origins=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4473'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4474')];
assert.ok(origins.every(x=>x.protocol==='http:'&&['127.0.0.1','localhost'].includes(x.hostname)&&!x.username&&!x.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const rows=[];
try{
 for(const [index,url] of origins.entries()){
  const page=await browser.newPage({viewport:{width:1250,height:850}}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__lostGear={view,lab,clock,step,match:()=>match}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',url).href,{waitUntil:'domcontentloaded'});
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.selectOption('#arena','grid');await page.locator('#reset').click();await page.locator('#ffa').uncheck();
  const result=await page.evaluate(()=>{
   const {view,lab,clock,step,match}=window.__lostGear,m=match();
   clock.advance=()=>0;clock.setPaused(true);
   const bat=m.spawnLoose('thunder',{x:15,y:1.55,z:0}),fist=m.spawnLoose('fist',{x:-15,y:1.55,z:0});
   const floor=m.spawnLoose('thunder',{x:2,y:1.55,z:0});
   const count=()=>({bodies:lab.world.bodies.len(),colliders:lab.world.colliders.len()});
   const start=count(),oldSlot=bat.owner;
   for(let j=0;j<175;j++)step();
   lab.collapse();view.sync(lab,1,null);view.render(performance.now());
   const after=count(),valid=[bat.body.isValid(),fist.body.isValid(),fist.glove.isValid(),floor.body.isValid()];
   const visible=[view.bats[bat.owner].group.visible,view.fists[fist.owner].housing.visible,view.bats[floor.owner].group.visible];
   const restored=m.spawnLoose('thunder',{x:-2,y:1.55,z:0}).owner===oldSlot;
   lab.collapse();view.sync(lab,1,null);view.render(performance.now());
   return {start,after,valid,visible,restored,draws:view.renderer.info.render.calls,floorP:floor.current.p};
  });
  assert.deepEqual(errors,[]);assert.ok(result.draws>0&&result.floorP.y>0);
  rows.push({index,...result});await page.close();
 }
 assert.deepEqual(rows[0].valid,[true,true,true,true]);assert.deepEqual(rows[0].visible,[true,true,true]);
 assert.deepEqual(rows[1].valid,[false,false,false,true]);assert.deepEqual(rows[1].visible,[false,false,true]);
 assert.deepEqual(rows[1].floorP,rows[0].floorP);
 assert.equal(rows[0].restored,false);assert.equal(rows[1].restored,true);
 assert.equal(rows[1].start.bodies-rows[1].after.bodies,3);
 console.log('LOST_GEAR_BROWSER_OK',JSON.stringify(rows));
}finally{await browser.close();}
