import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const url=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4780');
assert.ok(url.protocol==='http:'&&['127.0.0.1','localhost'].includes(url.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const errors=[];
await mkdir('audit-results',{recursive:true});
try{
 for(const touch of [false,true]){
  const p=await browser.newPage(touch?{...devices['iPhone 13'],deviceScaleFactor:1}:{viewport:{width:1366,height:900}});
  p.on('pageerror',e=>errors.push(String(e)));
  await p.addInitScript(()=>localStorage.setItem('wobble.lab.preferences.v1',JSON.stringify({arena:'grid',randomize:false,seed:1640531537,ffa:true,'render-quality':'100'})));
  await p.route('**/src/ragdoll-main.ts*',async route=>{
   const response=await route.fetch(),source=await response.text(),anchor='function controls()';
   assert.ok(source.includes(anchor));
   await route.fulfill({response,body:source.replace(anchor,'window.__audit={view,lab,clock,step,place,armor:()=>footmanArmor(lab),match:()=>match}; '+anchor)});
  });
  await p.goto(new URL('/ragdoll.html?debug=1',url).href);
  await p.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await p.evaluate(()=>{window.__audit.clock.advance=()=>0;window.__audit.clock.setPaused(true);});
  const press=s=>touch?p.locator(s).tap():p.locator(s).click();
  for(const [team,z,angle] of [['red',-2.5,0],['blue',2.5,Math.PI]]){
   await press('#team-'+team);await press('#add-footman');
   await p.evaluate(({z,angle})=>window.__audit.place({x:0,y:0,z},angle),{z,angle});
  }
  await p.waitForFunction(()=>window.__audit.lab.dummyCount===2);
  const proof=await p.evaluate(async()=>{
   const a=window.__audit,{view,lab,step}=a,armor=a.armor(),m=a.match();
   let shader=0,photos=null,first=null,markCount=0,maxDent=0;
   view.renderer.debug.onShaderError=()=>shader++;
   const encountered=new Set(),styles={};
   for(let i=1;i<=920;i++){
    step();
    for(const piece of [...armor.pieces(0),...armor.pieces(1)])for(const mark of piece.marks){
     if(encountered.has(mark))continue;
     encountered.add(mark);markCount++;
     styles[mark.kind??'legacy']=(styles[mark.kind??'legacy']??0)+1;
     first??={i,piece:piece.id,kind:mark.kind};
     if(i<110||photos||(!piece.id.includes('plate')&&piece.id!=='bucket-shell'))continue;
     view.sync(lab,1,null);
     const visual=view.footmen.armor.get(piece);if(!visual?.wear.owned)continue;
     maxDent=Math.max(maxDent,visual.wear.maxDent);
     const mesh=visual.mesh,focus=view.camera.position.clone().copy(mark.point).applyMatrix4(mesh.matrixWorld);
     const n=view.camera.position.clone().copy(mark.normal).applyQuaternion(mesh.quaternion);
     const old=view.camera.position.clone(),t=view.controls.target.clone(),now=performance.now();
     const renders=[];
     for(const [label,d] of [['close',1.45],['duel',3.3],['overview',8.4]]){
      view.camera.position.copy(focus).addScaledVector(n,d);view.camera.position.y+=d*.16;
      view.controls.target.copy(focus);view.controls.update();view.render(now);
      renders.push({label,data:view.renderer.domElement.toDataURL(),draws:view.renderer.info.render.calls});
     }
     view.camera.position.copy(old);view.controls.target.copy(t);view.controls.update();
     photos={tick:i,piece:piece.id,kind:mark.kind,renders};
    }
   }
   const bodies=[];
   lab.world.forEachRigidBody(b=>{if(b.isDynamic())bodies.push([b.handle,b.translation(),b.rotation(),b.linvel(),b.angvel()]);});
   const replay={health:m.health,hits:m.hits,living:m.living,armor:[...armor.pieces(0),...armor.pieces(1)].map(p=>p.damage),repairs:lab.integrityRepairs,bodies};
   const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(replay))));
   return {physical:[...digest].map(x=>x.toString(16).padStart(2,'0')).join(''),hits:m.hits,first,styles,markCount,maxDent,shader,repairs:lab.integrityRepairs,photos};
  });
  assert.equal(proof.shader+proof.repairs,0);
  assert.ok(proof.markCount>0&&proof.photos&&proof.photos.renders.length===3&&proof.maxDent>0);
  if(!process.env.LEGACY)assert.ok(Object.keys(proof.styles).some(k=>k!=='legacy'));
  const {photos,...report}=proof;
  for(const {label,data} of photos.renders)await writeFile('audit-results/armor-wear-'+(touch?'touch':'desktop')+'-'+label+'.png',Buffer.from(data.split(',')[1],'base64'));
  console.log('KNIGHT_WEAR_BROWSER',JSON.stringify({touch,...report,visual:{tick:photos.tick,piece:photos.piece,kind:photos.kind,draws:photos.renders.map(r=>r.draws)}}));
  await p.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
