import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const origin=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try{
 for(const touch of [false,true]){
  const page=await browser.newPage(touch?{viewport:{width:414,height:896},isMobile:true,hasTouch:true,deviceScaleFactor:1}:{viewport:{width:1260,height:840},deviceScaleFactor:1});
  page.on('pageerror',e=>errors.push(String(e)));
  const click=id=>touch?page.locator('#'+id).tap():page.locator('#'+id).click();
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__streakAudit={view,lab,clock,step,audio,match:()=>match}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html?debug=1',origin).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.selectOption('#arena','grid');await page.evaluate(()=>{
   const {clock,view}=window.__streakAudit;clock.advance=()=>0;
   document.querySelector('#randomize').checked=false;document.querySelector('#seed').value='1640531537';
   view.camera.position.set(0,5,8);view.controls.target.set(0,.15,0);view.controls.update();
  });
  await click('reset');await page.locator('#ffa').check();
  for(const [team,z,n] of [['red',-3,1],['blue',3,2]]){
   await click('team-'+team);await click('add-bowman');
   if(team==='blue')for(let i=0;i<12;i++)await click('place-right');
   await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
   const pos=await page.evaluate(z=>{
    const a=window.__streakAudit,r=a.view.renderer.domElement.getBoundingClientRect();
    a.view.camera.updateMatrixWorld(true);
    const p=a.view.camera.position.clone().set(0,0,z).project(a.view.camera);
    return {x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2};
   },z);
   if(touch)await page.touchscreen.tap(pos.x,pos.y);else{await page.mouse.click(pos.x,pos.y);await page.keyboard.press('KeyF');}
   await page.waitForFunction(n=>window.__streakAudit.lab.dummyCount===n,n);
  }
  const r=await page.evaluate(()=>{
   const {view,lab,step,audio,match}=window.__streakAudit,m=match(),bow=view.bowmen;
   let before=true,flight=0,stuck=null,armed=false,glow=false,flightMeshes=0;
   for(let i=0;i<650;i++){
    step();view.sync(lab,1,null);
    glow||=!!view.scene.getObjectByName('bow-flight-streaks')?.visible;
    if(!m.bows.arrows.length&&flight===0)before&&=bow.flight.children.every(o=>!o.count);
    armed||=[...m.bows.units.values()].some(s=>s.draw>.65);
    const moving=m.bows.arrows.find(a=>!a.stuck&&a.flightFrom);
    if(moving){flight++;flightMeshes=bow.flight.children.filter(o=>o.count>0).length;}
    const lodged=m.bows.arrows.find(a=>a.stuck&&a.anchor?.isValid());
    if(lodged&&flight>0){
     stuck={valid:lodged.anchor.isValid(),previous:!!lodged.flightFrom,lodgedDraws:bow.flight.children.filter(o=>o.count>0).length};
     break;
    }
   }
   return {before,armed,flight,flightMeshes,stuck,glow,muted:!audio.active,shots:[...m.bows.units.values()].reduce((s,w)=>s+w.shots,0),repairs:lab.integrityRepairs};
  });
  assert.ok(r.before&&r.armed&&r.muted&&r.shots>0&&r.flight>0&&r.flightMeshes===3,JSON.stringify(r));
  assert.equal(r.glow,false);
  assert.deepEqual(r.stuck,{valid:true,previous:false,lodgedDraws:3});
  assert.equal(r.repairs,0);
  await click('reset');await page.waitForFunction(()=>window.__streakAudit.lab.dummyCount===0&&!window.__streakAudit.view.bowmen.flight.parent);
  console.log('ORDINARY_BOW_NO_STREAK_BROWSER',JSON.stringify({touch,...r}));
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
