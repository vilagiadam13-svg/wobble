import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4187');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
try {
 const page=await browser.newPage({viewport:{width:1440,height:950},deviceScaleFactor:1});
 page.on('pageerror',e=>errors.push(String(e)));
 await page.addInitScript(()=>{
  window.__bowAudioStarts=[];
  const original=AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start=function(at,offset,duration){
   if(offset!==undefined)window.__bowAudioStarts.push({offset,duration,bank:this.buffer?.duration});
   return original.apply(this,arguments);
  };
 });
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text(),anchor='function controls()';
  assert.ok(source.includes(anchor));
  await route.fulfill({response,body:source.replace(anchor,'window.__bowAudit={view,lab,clock,step,controllers,grab,audio,match:()=>match}; '+anchor)});
 });
 await page.goto(new URL('/ragdoll.html',base).href,{waitUntil:'networkidle'});
 await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await page.selectOption('#arena','grid');
 await page.locator('#reset').click();
 await page.evaluate(()=>window.__bowAudit.clock.setPaused(true));
 await page.locator('#audio-toggle').click();
 await page.waitForFunction(()=>document.querySelector('#audio-toggle').getAttribute('aria-pressed')==='true'&&window.__bowAudit.audio.fixed.ready('bowman'));
 async function spawn(team,z,yaw,count,button){
  await page.locator('#team-'+team).click();await page.locator('#'+button).click();
  await page.locator('#viewport canvas').scrollIntoViewIfNeeded();
  const point=await page.evaluate(z=>{const a=window.__bowAudit,r=a.view.renderer.domElement.getBoundingClientRect();a.view.camera.updateMatrixWorld(true);const p=a.view.camera.position.clone().set(0,0,z).project(a.view.camera);return {x:Math.round(r.left+(p.x+1)*r.width/2),y:Math.round(r.top+(1-p.y)*r.height/2)};},z);
  await page.mouse.click(point.x,point.y);
  for(let i=0;i<yaw;i++)await page.keyboard.press('KeyE');
  await page.keyboard.press('KeyF');await page.waitForFunction(n=>window.__bowAudit.lab.dummyCount===n,count);
 }
 await spawn('red',-3,0,1,'add-bowman');
 await spawn('blue',3,12,2,'add-bowman');
 const res=await page.evaluate(()=>{
  const a=window.__bowAudit,m=a.match(),seen=new Set();let grounded=0,drawShown=false,maxDraw=0,down=0,wristSamples=0;
  a.clock.setPaused(true);
  for(let j=0;j<800;j++){
   a.step();
   for(const [i,b] of m.bows.units){
    if(b.draw){seen.add('draw');grounded+=Number(a.controllers[i].footGroundMask!==0);maxDraw=Math.max(maxDraw,b.draw);}
    if(b.draw>.42){const q=a.lab.get('right hand',i).body.rotation();const tipY=-(1-2*(q.x*q.x+q.z*q.z));wristSamples++;if(tipY<-.20)down++;}
    if(b.draw>.6&&!drawShown){a.lab.collapse();a.view.sync(a.lab,1,null);a.view.render(performance.now());drawShown=a.view.bowmen.root.getObjectByName('bow')?.children.some(o=>o.isGroup&&o.visible)??false;}
    if(b.shots)seen.add('release');
   }
   if(m.bows.arrows.some(a=>a.stuck))seen.add('stuck');
   if(m.arrowHits>0&&drawShown&&seen.size>=3)break;
  }
  a.lab.collapse();a.view.sync(a.lab,1,null);a.view.render(performance.now());
  return {seen:[...seen],drawShown,grounded,health:m.health,hits:m.arrowHits,maxDraw,shots:[...m.bows.units.values()].map(b=>b.shots),
   wristSamples,down,arrowStuck:m.bows.arrows.filter(a=>a.stuck).length,kit:!!a.view.bowmen.root.getObjectByName('hood-crown'),repairs:a.lab.integrityRepairs,draws:a.view.renderer.info.render.calls};
 });
 console.log('PLAYABLE_BOWMAN',JSON.stringify(res));
 assert.deepEqual(res.seen,['draw','release','stuck']);assert.ok(res.hits>0&&res.health.some(h=>h<100));
 const starts=await page.evaluate(async ()=>{
  const {BOWMAN_RECORDINGS}=await import('/src/recorded-bowman-index.ts');
  return Object.entries(BOWMAN_RECORDINGS).filter(([,takes])=>takes.some(t=>window.__bowAudioStarts.some(x=>Math.abs(x.offset-t.start)<.00001&&Math.abs(x.duration-t.duration)<.001))).map(([cue])=>cue);
 });
 console.log('PLAYABLE_BOWMAN_AUDIO',JSON.stringify(starts));
 assert.ok(starts.includes('arrow-draw')&&starts.includes('arrow-release'),'dedicated recorded bow takes reach AudioBufferSource.start');
 assert.ok(res.wristSamples>15&&res.down/res.wristSamples>=.85,'drawing wrist faces down across the held draw');
 assert.ok(res.kit&&res.draws>0&&res.drawShown&&res.grounded>15&&res.arrowStuck>0&&res.maxDraw>.9);assert.equal(res.repairs,0);
 await page.locator('#mode-grab').click();
 const loose=await page.evaluate(async()=>{
  const a=window.__bowAudit,m=a.match(),events=[];
  a.clock.advance=()=>0;
  a.view.camera.position.set(6,4,8);a.view.controls.target.set(3,.8,0);a.view.controls.update();
  a.audio.listener(a.view.camera.position,a.view.controls.target);
  const old=a.audio.prop.bind(a.audio);
  a.audio.prop=(cue,...args)=>{const played=old(cue,...args);if(cue.startsWith('bow-')&&played)events.push(cue);return played;};
  const item=m.bows.drop(0),part=item.part;
  part.body.setTranslation({x:3,y:2,z:0},true);part.body.setLinvel({x:0,y:-2,z:0},true);
  part.body.setRotation({x:0,y:0,z:0,w:1},true);part.body.setAngvel({x:0,y:0,z:0},true);
  for(let i=0;i<110;i++){a.step();if(i%16===15)await new Promise(r=>setTimeout(r,45));}
  a.view.sync(a.lab,1,null);a.view.render(performance.now());
  const shown=a.view.bowmen.loose.get(item.id)?.mesh;
  const r=a.view.renderer.domElement.getBoundingClientRect();
  const p=a.view.camera.position.clone().setFromMatrixPosition(shown.matrixWorld).project(a.view.camera);
  return {x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2,shown:!!shown,armed:m.bows.hasBow(0),events};
 });
 assert.ok(loose.shown&&!loose.armed&&loose.events.includes('bow-wood'),JSON.stringify(loose));
 await page.mouse.move(loose.x,loose.y);await page.mouse.down();
 assert.equal(await page.evaluate(()=>window.__bowAudit.grab.part?.def.name),'Loose Bow');
 await page.mouse.move(loose.x+75,loose.y-90);
 const lifted=await page.evaluate(()=>{const a=window.__bowAudit,body=a.grab.part.body,y=body.translation().y;for(let i=0;i<60;i++)a.step();return body.translation().y-y;});
 assert.ok(lifted>.15,'the ray-selected bow lifts with the existing physical grab');
 await page.mouse.up();
 console.log('LOOSE_BOW_BROWSER',JSON.stringify({events:loose.events,lifted}));
 await page.locator('#reset').click();await page.waitForFunction(()=>window.__bowAudit.lab.dummyCount===0&&window.__bowAudit.match().bows.arrows.length===0&&window.__bowAudit.view.bowmen.root.children.length===0);
 const mobile=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1});
 mobile.on('pageerror',e=>errors.push(String(e)));
 await mobile.goto(new URL('/ragdoll.html',base).href,{waitUntil:'networkidle'});
 await mobile.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await mobile.selectOption('#arena','grid');
 await mobile.locator('#add-bowman').tap();
 await mobile.locator('#viewport canvas').scrollIntoViewIfNeeded();
 const xy=await mobile.evaluate(()=>{const r=document.querySelector('#viewport canvas').getBoundingClientRect();return {x:r.left+r.width*.51,y:r.top+r.height*.66};});
 await mobile.touchscreen.tap(xy.x,xy.y);
 await mobile.waitForFunction(()=>document.querySelector('#dummy-count').textContent.startsWith('1 /'));
 assert.deepEqual(errors,[]);
 console.log('PLAYABLE_BOWMAN_BROWSER_OK');
}finally{await browser.close();}
