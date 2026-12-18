// Runs in the Playwright page context, against the real catalog and solver.
// Keep both fixed-frame and replay audits on the same roster/seed/poses.
export async function makeTimberTwentyFixture(){
  const {view,lab,clock,step,reset,addCatalogFighter,match}=window.__audit;
  const {planCrowdTrial}=await import('/src/demo-battle.ts');
  clock.advance=()=>0;
  reset(true);clock.setPaused(true);
  document.querySelector('#remove-corpses').checked=false;
  const plan=planCrowdTrial(lab,20);
  if(plan?.length!==20)throw Error('built-in legal 10v10 anchors were unavailable');
  for(const [i,{kind,point,yaw,team,seed}] of plan.entries())if(addCatalogFighter(kind,point,yaw,team,seed)!==i)throw Error('catalog refused registered anchor '+i);
  for(let i=0;i<200;i++)step();
  lab.collapse();view.setHealth(match().health);view.sync(lab,1,null);
  // Suppress the UI's RAF draw only. The diagnostic calls the original draw
  // with the same timestamp and exact existing solved scene in every case.
  if(!window.__audit.draw)window.__audit.draw=view.render.bind(view);
  view.render=()=>{};
  const gl=view.renderer.getContext(),e=gl.getExtension('WEBGL_debug_renderer_info');
  return {renderer:e?gl.getParameter(e.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),tick:lab.simulationTick,count:lab.dummyCount,
   living:match().living,hits:match().hits,repairs:lab.integrityRepairs,version:document.querySelector('.version').textContent};
}
