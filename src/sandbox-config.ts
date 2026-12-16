export const CONFIG_KEY='wobble.lab.preferences.v1';
export const BOOL_IDS=['randomize','active-balance','auto-recovery','idle-motion','ffa','physical-damage','remove-corpses','colliders','anchors','shadows','advanced'] as const;
export type SandboxConfig=Record<string,string|boolean|number>;
const ranges:Record<string,[number,number]>={seed:[0,4294967295],gravity:[0,20],solver:[1,12],'muscle-strength':[.25,2]};
export function normalizeConfig(input:unknown):SandboxConfig{
 if(!input||typeof input!=='object'||Array.isArray(input))throw new Error('Invalid settings object');
 const x=input as Record<string,unknown>,out:SandboxConfig={};
 for(const id of BOOL_IDS)if(typeof x[id]==='boolean')out[id]=x[id];
 if(x.arena==='grid'||x.arena==='timber')out.arena=x.arena;
 if(x['spawn-team']==='red'||x['spawn-team']==='blue')out['spawn-team']=x['spawn-team'];
 if(typeof x.preset==='string'&&['standing','upright','side'].includes(x.preset))out.preset=x.preset;
 for(const [id,[lo,hi]] of Object.entries(ranges)){const val=x[id];if((typeof val==='number'||typeof val==='string'&&val.trim()!=='')&&Number.isFinite(Number(val)))out[id]=String(Math.max(lo,Math.min(hi,Number(val))));}
 if(typeof x.speed==='number'&&[.25,.5,1].includes(x.speed))out.speed=x.speed;
 return out;
}
export function encodeConfig(input:SandboxConfig){return JSON.stringify({format:'wobble-config',version:1,settings:normalizeConfig(input)},null,2);}
export function decodeConfig(text:string){const x=JSON.parse(text);if(!x||x.format!=='wobble-config'||x.version!==1)throw new Error('Unsupported Wobble config');const s=normalizeConfig(x.settings);if(!Object.keys(s).length)throw new Error('Config contains no supported settings');return s;}
