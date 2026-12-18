import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const origins=[new URL(process.env.BASELINE_AUDIT_URL||'http://127.0.0.1:4258'),new URL(process.env.AUDIT_URL||'http://127.0.0.1:4259')];
assert.ok(origins.every(x=>x.protocol==='http:'&&['127.0.0.1','localhost'].includes(x.hostname)&&!x.username&&!x.password));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
await mkdir('audit-results',{recursive:true});
try{
 const scenes=[];
 for(const phone of [false,true])for(const [index,url] of origins.entries()){
  const page=await browser.newPage(phone?{viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1}:{viewport:{width:1440,height:950},deviceScaleFactor:1}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__armorBatch={view,lab,clock,match:()=>match}; '+anchor)});
  });
  await page.goto(new URL('/ragdoll.html',url).href,{waitUntil:'domcontentloaded'});
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.selectOption('#arena','grid');await page.locator('#reset').click();
  const {png,shadowPng,...info}=await page.evaluate(async phone=>{
   const {view,lab,clock,match}=window.__armorBatch,m=match();
   const {footmanArmor,ARMOR_IDS}=await import('/src/footman-armor.ts');
   const a=footmanArmor(lab);
   clock.advance=()=>0;clock.setPaused(true);
   view.setShadows(false);
   view.camera.position.set(phone?0:1.55,phone?13:9,phone?14:12);view.controls.target.set(0,.70,0);view.controls.update();
   const render=()=>{
    lab.collapse();view.sync(lab,1,null);view.render(performance.now());
    return {draws:view.renderer.info.render.calls,triangles:view.renderer.info.render.triangles};
   };
   const before=render();
   for(let i=0;i<16;i++){
    const x=(i%4-1.5)*2.12,z=(Math.floor(i/4)-1.5)*2.05,team=i%2?'blue':'red',yaw=.13*(i%4)-(team==='red'?.14:0),shell=i>=12;
    const k=lab.addDummyAt({x,y:0,z},yaw,42+i,team);
    m.addFighter(k);m.equipFootmanWeapons(k,shell);a.equip(k,shell);
   }
   const visible=render(),png=view.renderer.domElement.toDataURL();
   const armors=[...view.footmen.armor.values()],batches=()=>view.footmen.root.children.filter(o=>o.isInstancedMesh&&o.visible);
   const instanced=batches().filter(b=>b.name!=='pristine-armor-short-tabard').reduce((n,b)=>n+b.count,0),solo=armors.filter(b=>b.mesh.visible).length;
   view.setShadows(true);
   const shadows=render(),shadowPng=view.renderer.domElement.toDataURL();
   const visor=a.pieces(0).find(p=>p.id==='faceplate'),local=armors[0];
   visor.marks.push({point:{x:0,y:-.12,z:.36},normal:{x:0,y:0,z:1},impulse:16});
   render();
   const dent=view.footmen.armor.get(visor);
   const wearOK=dent.mesh.visible&&dent.wear.owned&&dent.wear.maxDent>0;
   const bodyCount=lab.world.bodies.len(),colliderCount=lab.world.colliders.len(),count=lab.dummyCount;
   lab.reset('standing',42,true,'grid');view.setShadows(false);
   const reset=render();
   return {png,shadowPng,before,visible,shadows,reset,instanced,solo,armorParts:armors.length,expected:12*ARMOR_IDS.length+4*(ARMOR_IDS.length-1),wearOK,bodyCount,colliderCount,count,leftover:batches().length};
  },phone);
  const suffix=(phone?'phone':'desktop')+(index?'-after':'-before');
  for(const [name,value] of [['',png],['-shadow',shadowPng]]){
   const buffer=Buffer.from(value.split(',')[1],'base64');assert.ok(buffer.length>14000);
   await writeFile('audit-results/armor-'+suffix+name+'.png',buffer);
  }
  assert.deepEqual(errors,[]);
  assert.equal(info.count,16);assert.equal(info.armorParts,info.expected);assert.ok(info.wearOK);assert.equal(info.leftover,0);
  assert.deepEqual(info.before,info.reset);
  await page.close();scenes.push(info);
 }
 for(let i=0;i<scenes.length;i+=2){
  const [old,next]=scenes.slice(i,i+2);
  assert.equal(old.visible.triangles,next.visible.triangles);
  assert.equal(old.shadows.triangles,next.shadows.triangles);
  assert.equal(old.solo,old.armorParts);
  assert.equal(next.instanced,next.armorParts);
  assert.ok(old.visible.draws-next.visible.draws>90);
  assert.equal(old.bodyCount,next.bodyCount);assert.equal(old.colliderCount,next.colliderCount);
 }
 console.log('ARMOR_BATCH_BROWSER_OK',JSON.stringify(scenes));
}finally{await browser.close();}
