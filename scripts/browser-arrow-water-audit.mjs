import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
try {
 const page=await browser.newPage({viewport:{width:1250,height:850}}),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 page.on('console',m=>{if(m.type()==='error'&&/shader|GL_INVALID|WebGLProgram/i.test(m.text()))errors.push(m.text());});
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text();
  assert.ok(source.includes('function controls()'));
  await route.fulfill({response,body:source.replace('function controls()','window.__arrowWaterAudit={audio,view,lab,step,clock,match:()=>match}; function controls()')});
 });
 await page.goto(new URL('/ragdoll.html',base).href,{waitUntil:'domcontentloaded'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await page.selectOption('#arena','timber');await page.selectOption('#render-quality','50');
 await page.locator('#audio-toggle').click();
 await page.waitForFunction(()=>window.__arrowWaterAudit.audio.active&&window.__arrowWaterAudit.audio.fixed.ready('arrow-water'));
 const result=await page.evaluate(async()=>{
  const {audio,view,step,clock,match}=window.__arrowWaterAudit,m=match();
  clock.advance=()=>0;clock.setPaused(true);
  let sample=null;const heard=[];
  const old=audio.play.bind(audio),get=audio.option.bind(audio);
  audio.option=(...args)=>{const entry=get(...args);if(entry)sample=entry.take;return entry;};
  audio.play=(cue,gain,rank,p,...tail)=>{
   sample=null;const ok=old(cue,gain,rank,p,...tail);
   if(ok&&cue==='arrow-water')heard.push({x:p.x,z:p.z,gain,bank:sample?.bank,id:sample?.id});
   return ok;
  };
  const rings=[],splash=view.arrowSplash.bind(view);let artwork=null;
  view.arrowSplash=p=>{rings.push(p);return splash(p);};
  const endpoints=[];
  for(const [x,z] of [[-4,15.7],[2.5,15],[-4,5]]){
   view.clearImpacts();const previous=rings.length;
   view.camera.position.set(x+.8,2.4,z+3.1);view.controls.target.set(x,.45,z);view.controls.update();
   audio.listener(view.camera.position,view.controls.target);
   const id=m.bows.launch(-1,{x,y:1.35,z},{x:0,y:-1,z:0});
   for(let i=0;i<24;i++){
    step();
    if(rings.length>previous&&!artwork){
     const effect=view.creekRipples,t=performance.now();effect.update(.14);view.render(t);
     const on=view.renderer.domElement.toDataURL(),liveDraws=view.renderer.info.render.calls,count=effect.mesh.count;
     const visible=effect.mesh.visible,animate=effect.update;effect.mesh.visible=false;effect.update=()=>{};view.render(t);
     const off=view.renderer.domElement.toDataURL(),idleDraws=view.renderer.info.render.calls;effect.mesh.visible=visible;effect.update=animate;
     artwork={on,off,liveDraws,idleDraws,count};
    }
    if(i%6===5)await new Promise(r=>setTimeout(r,42));
   }
   endpoints.push({id,stuck:m.bows.arrows.find(a=>a.id===id)?.stuck,newRings:rings.length-previous});
  }
  view.clearImpacts();audio.mute();
  const previous=rings.length,mutedSource=m.bows.launch(-1,{x:-4,y:1.35,z:15.7},{x:0,y:-1,z:0});
  for(let i=0;i<24;i++)step();
  const muted={active:audio.active,ring:rings.length-previous,id:mutedSource};
  view.clearImpacts();
  return {heard,endpoints,artwork,muted,resetCount:view.creekRipples.mesh.count};
 });
 assert.ok(result.endpoints.every(a=>a.stuck),JSON.stringify(result));
 assert.equal(result.heard.length,1,JSON.stringify(result));
 assert.equal(result.heard[0].x,-4);assert.ok(result.heard[0].id.startsWith('arrow-water-'));
 assert.equal(result.heard[0].bank,'arrow-water');
 assert.deepEqual(errors,[]);
 assert.deepEqual(result.endpoints.map(e=>e.newRings),[1,0,0]);
 assert.equal(result.artwork.count,1);
 assert.equal(result.artwork.liveDraws-result.artwork.idleDraws,1);
 assert.notEqual(result.artwork.on,result.artwork.off,'actual framebuffer includes the single water ripple');
 assert.equal(result.muted.active,false);assert.equal(result.muted.ring,1);assert.equal(result.resetCount,0);
 if(process.env.CREEK_RIPPLE_IMAGES){
  await mkdir('audit-results',{recursive:true});
  for(const key of ['on','off'])await writeFile('audit-results/arrow-ripple-'+key+'.png',Buffer.from(result.artwork[key].split(',')[1],'base64'));
 }
 const {artwork:{on,off,...draws},...report}=result;
 console.log('ARROW_WATER_BROWSER_OK',JSON.stringify({...report,draws}));
}finally{await browser.close();}
