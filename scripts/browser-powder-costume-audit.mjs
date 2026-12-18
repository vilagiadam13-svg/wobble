import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
import {mkdir} from 'node:fs/promises';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4809');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
const old=process.env.LEGACY_COSTUME==='1';
try {
 await mkdir('audit-results',{recursive:true});
 for(const touch of [false,true]){
  const page=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1180,height:910},deviceScaleFactor:1});
  page.on('pageerror',e=>errors.push(String(e)));
  const action=s=>touch?page.locator('#'+s).tap():page.locator('#'+s).click();
  await page.goto(new URL('/prototypes/equipment/powder-juggler.html',base).href);
  await page.waitForFunction(()=>window.__juggler?.renderStats()?.triangles>0);
  for(const [team,pose,view] of [['red','ready','front'],['red','ready','quarter'],['blue','throw','rear'],['blue','throw','quarter']]){
   await action(team);await action(pose);await action(view);
   const p=await page.evaluate(()=>({stats:window.__juggler.stats(),frame:window.__juggler.frameBounds(),calls:window.__juggler.renderStats().calls}));
   assert.ok(p.stats.finite&&p.stats.eyeVisible&&p.stats.triangles<5934&&p.frame<.96&&p.calls<=75);
   await page.locator('#viewport').screenshot({path:'audit-results/juggler-'+[team,pose,view,touch?'touch':'desktop',old?'old':'new'].join('-')+'.png'});
   console.log('POWDER_COSTUME',JSON.stringify({touch,team,pose,view,meshes:p.stats.meshes,triangles:p.stats.triangles,frame:p.frame,calls:p.calls}));
  }
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
