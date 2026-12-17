// #88 compare real pooled weapon visuals with the original full scan.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)&&!base.username&&!base.password);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const report={scenes:[],notes:['Same physical pose; original full-capacity control visits each slot.','Actual equipped, loose, dropped, transferred, removed and reused weapons.','No claim of hardware FPS.']};
await mkdir('audit-results',{recursive:true});const save=()=>writeFile('audit-results/active-visual-slots.json',JSON.stringify(report,null,2)+'\n');
try{
 const page=await browser.newPage({viewport:{width:1100,height:780},deviceScaleFactor:1}),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.route('**/src/ragdoll-main.ts*',async route=>{
  const response=await route.fetch(),source=await response.text(),anchor='function controls()';assert.ok(source.includes(anchor));
  await route.fulfill({response,body:source.replace(anchor,'window.__slotAudit={view,lab,clock,step,controllers,match:()=>match,Controller:ActiveRagdollController}; '+anchor)});
 });
 await page.goto(new URL('/ragdoll.html?debug=1',base).href,{waitUntil:'networkidle'});await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
 await page.evaluate(()=>{
  const a=window.__slotAudit,{view}=a,r=view.renderer,gl=r.getContext();
  let native=false,counts=null;
  for(const tracker of [view.activeFists,view.activeBats]){
   const actual=tracker.sync;
   tracker.sync=function(slots,items,update,hide){
    const u=(m,w)=>{if(counts)counts.updates++;update(m,w);},h=m=>{if(counts)counts.hides++;hide(m);};
    if(native){
     this.active.clear();
     for(let i=0;i<slots.length;i++){if(counts)counts.lookups++;const w=items.get(i);if(w){this.active.add(i);u(slots[i],w);}else h(slots[i]);}
    }else{
     const has=items.has,iterator=items[Symbol.iterator];
     if(counts){items.has=function(i){counts.lookups++;return has.call(this,i);};items[Symbol.iterator]=function*(){for(const pair of iterator.call(this)){counts.entries++;yield pair;}};}
     try{actual.call(this,slots,items,u,h);}finally{if(counts){delete items.has;delete items[Symbol.iterator];}}
    }
   };
  }
  a.render=view.render.bind(view);view.render=()=>{};a.now=performance.now();a.draw=()=>a.render(a.now);
  a.sync=(useNative,alpha=1)=>{native=useNative;counts={lookups:0,entries:0,updates:0,hides:0};view.setHealth(a.match().health);view.sync(a.lab,alpha,null);const result=counts;counts=null;return result;};
  a.visible=()=>({bats:view.bats.flatMap((m,i)=>m.group.visible?[i]:[]),fists:view.fists.flatMap((m,i)=>m.housing.visible&&m.glove.visible?[i]:[]),spring:view.fists.flatMap((m,i)=>m.spring.visible?[i]:[])});
  a.capture=()=>{
   a.draw();const pixels=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
   return {pixels,visible:a.visible(),draws:r.info.render.calls,triangles:r.info.render.triangles};
  };
  a.compare=(alpha=1)=>{
   const activeCounts=a.sync(false,alpha),active=a.capture(),nativeCounts=a.sync(true,alpha),full=a.capture();
   let changed=0,nonuniform=0;for(let i=0;i<active.pixels.length;i++){if(active.pixels[i]!==full.pixels[i])changed++;if(active.pixels[i]!==active.pixels[i%4])nonuniform++;}
   const strip=({pixels,...rest})=>rest;
   return {changed,nonuniform,bytes:active.pixels.length,active:strip(active),full:strip(full),activeCounts,nativeCounts,expected:{bats:[...a.lab.weapons.keys()].sort((x,y)=>x-y),fists:[...a.lab.fists.keys()].sort((x,y)=>x-y)}};
  };
 });
 const reset=async arena=>{await page.selectOption('#arena',arena);await page.locator('#reset').click();await page.waitForFunction(a=>window.__slotAudit.lab.arena===a&&window.__slotAudit.view.arena===a&&window.__slotAudit.clock.paused,arena);await page.locator('#shadows').check();};
 const check=(p,label)=>{
  assert.ok(p.nonuniform>100,label+' nonblank');assert.equal(p.changed,0,label+' exact pixels');assert.deepEqual(p.active,p.full,label+' identical visibility/draw workload');
  assert.deepEqual(p.active.visible.bats,p.expected.bats);assert.deepEqual(p.active.visible.fists,p.expected.fists);
  const n=p.expected.bats.length+p.expected.fists.length;
  assert.equal(p.nativeCounts.lookups,128);assert.equal(p.nativeCounts.updates,n);assert.equal(p.activeCounts.entries,n);assert.equal(p.activeCounts.updates,n);
  assert.ok(p.activeCounts.lookups<=128);assert.ok(p.activeCounts.hides<=p.nativeCounts.hides);
 };
 for(const arena of ['grid','timber']){
  await reset(arena);
  const result=await page.evaluate(()=>{
   const a=window.__slotAudit,{lab,view,step,Controller,controllers}=a,m=a.match();
   document.getElementById('remove-corpses').checked=false;
   const spawn=(x,z,index,isDead)=>{
    const team=index%2?'blue':'red',id=lab.addDummyAt({x,y:lab.groundHeight(x,z),z},0,42+index,team);if(id===null)throw Error('spawn');
    controllers[id]=new Controller(lab,id);m.addFighter(id);if(isDead){m.fighters[id].hp=0;m.defeat(id,controllers);}return id;
   };
   for(let i=0;i<8;i++)spawn(i%2?-1.5:1.5,(Math.floor(i/2)-1.5)*3,i,true);
   for(let i=0;i<180;i++)step();
   const living=[];for(let i=0;i<7;i++)living.push(spawn(i%2?-5:5,(Math.floor(i/2)-1.5)*2,8+i,false));
   const bat=m.equipThunder(living[0]),fist=m.equipFist(living[1]);if(!bat||!fist)throw Error('equip');
   const looseBat=m.spawnLoose('thunder',{x:0,y:lab.groundHeight(0,7)+.4,z:7},.7),looseFist=m.spawnLoose('fist',{x:2,y:lab.groundHeight(2,7)+.4,z:7},-.7);if(!looseBat||!looseFist)throw Error('loose');
   view.camera.position.set(12,13,18);view.controls.target.set(0,1,0);view.controls.update();lab.collapse();
   const initial=a.compare(),steady=a.compare();
   bat.drop();if(!m.preserveDropped(living[0]))throw Error('transfer');const transferredSlot=bat.owner;
   const transfer=a.compare(),replacement=m.equipFist(living[0]);if(!replacement)throw Error('re-equip');
   const replaced=a.compare();fist.drop();for(let i=0;i<4;i++)step();const moving=a.compare(.53);
   if(!lab.removeDummy(living[0]))throw Error('remove equipped');const removed=a.compare();
   return {initial,steady,transfer,replaced,moving,removed,transferredSlot,units:lab.dummyCount};
  });
  assert.equal(result.units,14);assert.ok(result.transferredSlot>=32);
  report.scenes.push({arena,...result});await save();console.log('ACTIVE_VISUAL_SLOTS_WINDOW',JSON.stringify({arena,...result}));
  for(const label of ['initial','steady','transfer','replaced','moving','removed'])check(result[label],arena+' '+label);
  assert.equal(result.steady.activeCounts.hides,0);assert.ok(result.transfer.activeCounts.hides>=1);assert.ok(result.removed.activeCounts.hides>=1);
 }
 await reset('grid');const after=await page.evaluate(()=>{const a=window.__slotAudit;return {units:a.lab.dummyCount,parity:a.compare(),steady:a.compare()};});
 check(after.parity,'reset');check(after.steady,'empty');assert.equal(after.units,0);assert.equal(after.steady.activeCounts.entries+after.steady.activeCounts.lookups+after.steady.activeCounts.hides,0);assert.deepEqual(errors,[]);
 console.log('ACTIVE_VISUAL_SLOTS_AUDIT_OK',JSON.stringify(after));
}finally{await save();await browser.close();}
