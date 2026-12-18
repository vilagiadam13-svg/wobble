import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4471');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
try {
 const page=await browser.newPage({viewport:{width:1250,height:850}}),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text(),anchor='function controls()';
  assert.ok(source.includes(anchor));
  await route.fulfill({response,body:source.replace(anchor,'window.__wetProps={view,lab,clock,step,audio,objectAudio,match:()=>match}; '+anchor)});
 });
 await page.goto(new URL('/ragdoll.html',base).href,{waitUntil:'domcontentloaded'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await page.selectOption('#arena','timber');await page.locator('#reset').click();
 const info=await page.evaluate(()=>{
  const {view,lab,clock,step,audio,objectAudio,match}=window.__wetProps,m=match();
  clock.advance=()=>0;clock.setPaused(true);audio.mute();
  view.camera.position.set(-4,3.8,20);view.controls.target.set(-4,0,15.7);view.controls.update();
  const drops=[],splash=view.propSplash.bind(view);let bankRequests=0,wetOnly=0,full=0;
  view.propSplash=(p,s)=>{drops.push({x:p.x,z:p.z,scale:s});return splash(p,s);};
  const real=objectAudio.capture.bind(objectAudio);
  objectAudio.capture=(...args)=>{full++;return real(...args);};
  const collect=objectAudio.collect.bind(objectAudio);
  objectAudio.collect=(lab,sink)=>collect(lab,e=>{if(e.ripple)wetOnly++;return sink(e);});
  const play=audio.prop.bind(audio);audio.prop=(...args)=>{bankRequests++;return play(...args);};
  const v={x:0,y:-2.5,z:0};
  const stone=lab.spawnProp('block',{x:-4,y:1.34,z:15.7});stone.body.setLinvel(v,true);
  const bridgeBarrel=lab.spawnProp('barrel',{x:2.5,y:1.34,z:15});bridgeBarrel.body.setLinvel(v,true);
  const dryCrate=lab.spawnProp('crate',{x:-4,y:1.34,z:5});dryCrate.body.setLinvel(v,true);
  const unit=lab.addDummyAt({x:-3,y:0,z:9},0,42);
  if(!m.bows.equip(unit))throw Error('bow fixture missing');
  const bow=m.bows.drop(unit).part;
  bow.body.setTranslation({x:-5.5,y:1.42,z:15.7},true);bow.body.setLinvel(v,true);
  m.powder.launch(unit,{x:-2.5,y:1.42,z:15.7},v);
  m.powder.launch(-1,{x:-10,y:1.42,z:15},v);
  let visualMax=0;
  for(let i=0;i<80;i++){
   step();view.creekRipples.update(1/60);
   visualMax=Math.max(visualMax,view.creekRipples.mesh.count);
  }
  view.clearImpacts();
  return {drops,wetOnly,full,active:audio.active,visualMax,cleared:view.creekRipples.mesh.count,bankRequests};
 });
 assert.equal(info.active,false);assert.equal(info.cleared,0);assert.equal(info.full,0);
 assert.equal(info.wetOnly,3,JSON.stringify(info));
 assert.deepEqual(info.drops.map(d=>Math.round(d.x*2)/2).sort((a,b)=>a-b),[-5.5,-4,-2.5]);
 assert.deepEqual(info.drops.map(d=>d.scale).sort((a,b)=>a-b),[.86,.86,1.45]);
 assert.ok(info.visualMax>=1&&info.visualMax<=3);assert.deepEqual(errors,[]);
 console.log('MUTED_PROP_WATER_BROWSER_OK',JSON.stringify(info));
}finally{await browser.close();}
