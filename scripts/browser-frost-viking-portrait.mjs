import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const origin=new URL(process.env.AUDIT_URL||'http://127.0.0.1:40450');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname)&&!origin.username&&!origin.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try {
 const page=await browser.newPage({viewport:{width:1440,height:1000},deviceScaleFactor:1});
 page.on('pageerror',err=>errors.push(String(err)));
 await page.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'timber',randomize:false,seed:'42','render-quality':'100',ffa:true,shadows:false})));
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text(),anchor='function controls()';
  assert.ok(source.includes(anchor));
  await route.fulfill({response,body:source.replace(anchor,'clock.advance=()=>0;window.__portrait={view,lab,step,match:()=>match}; '+anchor)});
 });
 await page.goto(new URL('/ragdoll.html?debug=1&prototype=frost',origin).href);
 await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 async function spawn(team,id,x,z,n){
  for(const key of ['team-'+team,id])await page.locator('#'+key).click();
  for(let i=0;i<n;i++)await page.locator('#place-right').click();
  const canvas=page.locator('#viewport canvas');await canvas.scrollIntoViewIfNeeded();
  const pt=await page.evaluate(({x,z})=>{
   const {view,lab}=window.__portrait,p=lab.groundHeight(x,z);
   view.camera.position.set(x+.10,p+9.1,z+.78);view.controls.target.set(x,p,z);view.controls.update();view.camera.updateMatrixWorld(true);
   const r=view.renderer.domElement.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};
  },{x,z});
  await page.mouse.click(pt.x,pt.y);await page.keyboard.press('KeyF');
 }
 await spawn('red','add-frost-bowman',0,-8,0);
 await spawn('blue','add-dummy',0,-1.8,12);
 await page.locator('#mode-grab').click();
 async function frame(drawing,side=1){
  return page.evaluate(({drawing,side})=>{
   const {lab,view,step,match}=window.__portrait,m=match();
   if(lab.dummyCount!==2||m.bows.units.get(0)?.kit!=='frost')throw Error('catalog spawn failed');
   for(let i=0;drawing&&i<106&&m.bows.units.get(0).draw<.94;i++){step();view.sync(lab,1,null);}
   view.spawnFX.clear();
   const torso=lab.get('torso',0).body,head=lab.get('head',0).body.translation(),p=torso.translation(),q=torso.rotation();
   const yaw=Math.atan2(2*(q.w*q.y+q.x*q.z),1-2*(q.y*q.y+q.z*q.z));
   const cross=(drawing?2.45:2.55)*side,forward=drawing?3.20:4.85;
   view.camera.position.set(p.x+Math.cos(yaw)*cross+Math.sin(yaw)*forward,p.y+(drawing?.69:.56),p.z-Math.sin(yaw)*cross+Math.cos(yaw)*forward);
   view.controls.target.set(p.x+(drawing?Math.sin(yaw)*.25:0),drawing?(head.y+p.y)*.5-.12:p.y-.36,p.z+(drawing?Math.cos(yaw)*.25:0));
   view.controls.update();view.camera.updateMatrixWorld(true);view.sync(lab,1,null);view.render(performance.now());
   return {helmet:!!view.scene.getObjectByName('frost-viking-helmet'),oldHood:!!view.scene.getObjectByName('hood-crown'),draw:m.bows.units.get(0).draw,visibleArrow:view.bowmen.units.get(0).arrow.visible,tick:lab.simulationTick,repairs:lab.integrityRepairs};
  },{drawing,side});
 }
 const ready=await frame(false);assert.ok(ready.helmet&&!ready.oldHood&&ready.draw===0);
 const screenshot=async suffix=>{if(process.env.FROST_CAPTURE)await page.locator('#viewport canvas').screenshot({path:process.env.FROST_CAPTURE+'-'+suffix+'.png',timeout:45000});};
 await screenshot('ready');
 const draw=await frame(true,-1);assert.ok(draw.helmet&&draw.draw>=.94&&draw.visibleArrow&&!draw.repairs,JSON.stringify(draw));
 await screenshot('drawn');
 await frame(true,1);await screenshot('other-angle');
 assert.deepEqual(errors,[]);
 console.log('FROST_VIKING_PORTRAIT',JSON.stringify({ready,draw}));
} finally {await browser.close();}
