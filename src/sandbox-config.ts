export const BLOOD_LEVELS=['off','low','standard'] as const;
export type BloodLevel=typeof BLOOD_LEVELS[number];
export function isBloodLevel(value:unknown):value is BloodLevel{return BLOOD_LEVELS.some(l=>l===value);}
export const CONFIG_KEY='wobble.lab.preferences.v1';
export const BOOL_IDS=['randomize','active-balance','auto-recovery','idle-motion','ffa','physical-damage','remove-corpses','colliders','anchors','shadows','advanced'] as const;
export const RENDER_QUALITIES=['100','75','50'] as const;
export type RenderQuality=typeof RENDER_QUALITIES[number];
export function isRenderQuality(value:unknown):value is RenderQuality{return RENDER_QUALITIES.some(q=>q===value);}
export function renderPixelRatio(quality:RenderQuality,dpr:number,coarse:boolean){return Math.min(Number.isFinite(dpr)&&dpr>0?dpr:1,coarse?1:1.5)*Number(quality)/100;}
export type SandboxConfig=Record<string,string|boolean|number>;
export const PLAYABLE_CONFIG_IDS=['arena','spawn-team','shadows','render-quality','blood-level'] as const;
// The live sandbox reads only player-facing settings; engineering preferences
// remain available to explicit debug mode in the same v1 storage record.
export function modePreferences(input:unknown,debug:boolean):SandboxConfig{
 const p=normalizeConfig(input);if(debug)return p;
 const out:SandboxConfig={};for(const id of PLAYABLE_CONFIG_IDS)if(id in p)out[id]=p[id];return out;
}
export function mergeModePreferences(previous:unknown,current:unknown,debug:boolean):SandboxConfig{
 return {...normalizeConfig(previous),...modePreferences(current,debug)};
}
// Corrupt local records are not imports: keep defaults and allow the next
// intentional save to repair the record. Valid v1 preferences are retained.
export function parseStoredConfig(raw:string|null):{settings:SandboxConfig;recovered:boolean}{
 if(raw===null)return {settings:{},recovered:false};
 try{return {settings:normalizeConfig(JSON.parse(raw)),recovered:false};}
 catch{return {settings:{},recovered:true};}
}
const ranges:Record<string,[number,number]>={seed:[0,4294967295],gravity:[0,20],solver:[1,12],'muscle-strength':[.25,2]};
export function normalizeConfig(input:unknown):SandboxConfig{
 if(!input||typeof input!=='object'||Array.isArray(input))throw new Error('Invalid settings object');
 const x=input as Record<string,unknown>,out:SandboxConfig={};
 for(const id of BOOL_IDS)if(typeof x[id]==='boolean')out[id]=x[id];
 if(x.arena==='grid'||x.arena==='timber')out.arena=x.arena;
 if(x['spawn-team']==='red'||x['spawn-team']==='blue')out['spawn-team']=x['spawn-team'];
 if(typeof x.preset==='string'&&['standing','upright','side'].includes(x.preset))out.preset=x.preset;
 for(const [id,[lo,hi]] of Object.entries(ranges)){const val=x[id];if((typeof val==='number'||typeof val==='string'&&val.trim()!=='')&&Number.isFinite(Number(val)))out[id]=String(Math.max(lo,Math.min(hi,Number(val))));}
 if(isRenderQuality(x['render-quality']))out['render-quality']=x['render-quality'];
 if(isBloodLevel(x['blood-level']))out['blood-level']=x['blood-level'];
 if(typeof x.speed==='number'&&[.25,.5,1].includes(x.speed))out.speed=x.speed;
 return out;
}
export function encodeConfig(input:SandboxConfig){return JSON.stringify({format:'wobble-config',version:1,settings:normalizeConfig(input)},null,2);}
export function decodeConfig(text:string){const x=JSON.parse(text);if(!x||x.format!=='wobble-config'||x.version!==1)throw new Error('Unsupported Wobble config');const s=normalizeConfig(x.settings);if(!Object.keys(s).length)throw new Error('Config contains no supported settings');return s;}
