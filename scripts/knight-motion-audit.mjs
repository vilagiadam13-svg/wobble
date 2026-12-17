import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
const base=new URL(process.env.AUDIT_URL||'http://127.0.0.1:4173');
assert.ok(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname));
await mkdir('audit-results',{recursive:true});
const browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:1250,height:900},deviceScaleFactor:1});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto(new URL('/prototypes/equipment/knight-motion.html',base).href,{waitUntil:'networkidle'});
 await page.waitForFunction(()=>!!window.__knightMotion);
 assert.equal(await page.evaluate(()=>window.__knightMotion.state().referenceActive),false,'normal viewer does not run a second solver');
 await page.evaluate(()=>window.__knightMotion.manual(true));
 assert.equal(await page.evaluate(()=>window.__knightMotion.state().referenceActive),true,'audit enables paired solver');
 const state=()=>page.evaluate(()=>window.__knightMotion.state());
 const advance=async n=>{for(let i=0;i<n;i+=60)await page.evaluate(n=>window.__knightMotion.step(n),Math.min(60,n-i));};
 const capture=async name=>{await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await page.locator('#viewport canvas').screenshot({path:'audit-results/knight-motion-'+name+'.png'});};
 function validate(s){assert.ok(s.finite);assert.ok(s.positionError<1e-6&&s.rotationError<1e-6,'cosmetic attachment does not change physics');assert.ok(s.attachmentError<.001,'actual part transforms');assert.equal(s.bodies,s.refBodies);assert.equal(s.colliders,s.refColliders);assert.equal(s.joints,s.refJoints);assert.equal(s.repairs,s.refRepairs);assert.ok(s.swordBindError<1e-6&&s.shieldBindError<1e-6);}
 await page.locator('#stand').click();await advance(120);const standing=await state();validate(standing);assert.equal(standing.armorPieces,10);await capture('standing');
 await page.locator('#walk').click();await advance(240);const walking=await state();validate(walking);assert.ok(Math.hypot(walking.pelvis.x-standing.pelvis.x,walking.pelvis.z-standing.pelvis.z)>.5,'actual walking travel');await capture('walking');
 await page.locator('#turn').click();await advance(180);const turning=await state();validate(turning);await capture('turning');
 await page.locator('#armor').uncheck();await page.locator('#weapons').uncheck();const bare=await state();validate(bare);assert.equal(bare.armorPieces,0);assert.ok(bare.triangles<turning.triangles&&bare.drawMeshes<turning.drawMeshes);await capture('bare');
 await page.locator('#armor').check();await page.locator('#weapons').check();await page.locator('#fall').click();await advance(30);const shoved=await state();validate(shoved);await capture('shove');
 await page.locator('#recover').click();await advance(30);const fallen=await state();validate(fallen);await capture('fallen');
 const recovery=[];for(let i=0;i<20;i++){await advance(60);const s=await state();validate(s);recovery.push({tick:s.tick,state:s.state,y:s.pelvis.y});}
 const recovered=await state();await capture('recovery');
 console.log('KNIGHT_MOTION_RESULTS',JSON.stringify({standing,walking,turning,bare,shoved,fallen,recovery,recovered}));
 assert.ok(recovery.some(s=>s.state==='recovering'||s.state==='balancing'),'controller attempts recovery');
 await page.evaluate(()=>window.__knightMotion.manual(false));assert.equal((await state()).referenceActive,false,'audit solver released on return to live viewing');
 assert.deepEqual(errors,[]);console.log('KNIGHT_MOTION_OK');
}finally{await browser.close();}
