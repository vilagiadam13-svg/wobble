import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const base=process.env.AUDIT_URL||'http://127.0.0.1:4173';
assert.ok(['localhost','127.0.0.1'].includes(new URL(base).hostname));
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text();
  assert.ok(source.includes('function controls()'));
  await route.fulfill({response,body:source.replace('function controls()','window.__audit={view,lab,step,clock}; function controls()')});
 });
 await page.goto(base+'/ragdoll.html',{waitUntil:'networkidle'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:30000});
 await page.selectOption('#arena','grid');
 await page.evaluate(()=>window.__audit.clock.setPaused(true));
 await page.locator('#mode-grab').click();
 await page.evaluate(()=>{
  const {view,lab}=window.__audit;
  lab.setGravity(0);
  const barrel=lab.spawnProp('barrel',{x:0,y:1,z:0});
  const stone=lab.spawnProp('block',{x:2,y:1,z:0});
  window.__testBarrel=barrel;window.__testStone=stone;
  view.camera.position.set(1.8,2.4,4.6);view.controls.target.set(0,1,0);view.controls.update();view.sync(lab,1,null);
 });
 await page.waitForTimeout(500);
 const canvas=page.locator('#viewport canvas');await canvas.scrollIntoViewIfNeeded();
 await canvas.screenshot({path:'/tmp/barrel-intact.png'});
 await page.evaluate(()=>{window.__testStone.body.setLinvel({x:-12,y:0,z:0},true);for(let i=0;i<24;i++)window.__audit.step();const {view,lab}=window.__audit;const pieces=lab.props.filter(p=>p.def.name==='Barrel fragment');const center=pieces.reduce((s,p)=>{const a=p.body.translation();return s.add(new view.camera.position.constructor(a.x,a.y,a.z));},new view.camera.position.constructor()).multiplyScalar(1/pieces.length);view.controls.target.copy(center);view.camera.position.copy(center).add(new view.camera.position.constructor(1.8,2.4,4.6));view.controls.update();view.sync(lab,1,null);});
 await page.waitForTimeout(500);
 const broken=await page.evaluate(()=>{const {lab,view}=window.__audit;const pieces=lab.props.filter(p=>p.def.name==='Barrel fragment');return {count:lab.destruction.barrelsBroken,pieces:pieces.length,visible:pieces.filter(p=>view.propMeshes.get(p)?.visible).length,triangles:pieces.reduce((s,p)=>s+(view.propMeshes.get(p)?.geometry.getAttribute('position').count||0)/3,0)};});
 console.log('BARREL_BROWSER',JSON.stringify(broken));assert.equal(broken.count,1);assert.ok(broken.pieces>=5&&broken.pieces<=6);assert.equal(broken.visible,broken.pieces);
 await canvas.screenshot({path:'/tmp/barrel-broken.png'});
 await page.locator('#reset').click();await page.waitForFunction(()=>[...window.__audit.view.propMeshes.keys()].every(p=>p.def.name!=='Barrel fragment'),null,{timeout:15000});
 assert.equal(await page.evaluate(()=>window.__audit.lab.destruction.barrelsBroken),0);
 assert.equal(await page.evaluate(()=>[...window.__audit.view.propMeshes.keys()].filter(p=>p.def.name==='Barrel fragment').length),0);
 assert.deepEqual(errors,[]);console.log('BARREL_BROWSER_OK');
}finally{await browser.close();}
