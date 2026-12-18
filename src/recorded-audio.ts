import {FROST_RECORDINGS} from './recorded-frost-index.ts';
import {CLEAN_POWDER_RECORDINGS} from './recorded-clean-powder-index.ts';
import {VOICE_FOLEY_REPLACEMENTS} from './recorded-voice-foley-index.ts';
import {GUARD_REPLACEMENTS,GUARD_FALLBACKS} from './recorded-guard-index.ts';
import {LOG_BLAST_RECORDINGS} from './recorded-log-blast-index.ts';
import {ARROW_WATER_RECORDINGS} from './recorded-arrow-water-index.ts';
import {SPRING_READY_RECORDINGS} from './recorded-spring-ready-index.ts';
import {LOOSE_BOW_RECORDINGS} from './recorded-loose-bow-index.ts';
import {TIMBER_CONTACT_RECORDINGS} from './recorded-timber-contact-index.ts';
import {BOWMAN_RECORDINGS} from './recorded-bowman-index.ts';
import {RECORDINGS} from './recorded-audio-index.ts';
import {CONTACT_RECORDINGS} from './recorded-contact-index.ts';
import {THUNDER_RECORDINGS} from './recorded-thunder-index.ts';
import {POWDER_RECORDINGS} from './recorded-powder-index.ts';
import {RAM_RECORDINGS} from './recorded-ram-index.ts';
export type AudioTake={id:string;bank:AudioBankName;start:number;duration:number;performer?:string};
export type AudioBankName='steps'|'impacts'|'stream'|'contact-props'|'contact-details'|'thunder'|'bowman'|'ram'|'waterfall'|'timber-contacts'|'powder'|'loose-bow'|'spring-ready'|'knight-shove'|'knight-parry'|'arrow-water'|'log-blast'|'shield-foley'|'voice-foley'|'powder-blast'|'powder-blast-backup'|'powder-fuse'|'timber-wind-clean'|'frost';
const assets:Record<AudioBankName,URL>={
 frost:new URL('../audio/frost.wav',import.meta.url),
 'powder-blast':new URL('../audio/powder-blast.wav',import.meta.url),
 'powder-blast-backup':new URL('../audio/powder-blast-backup.wav',import.meta.url),
 'powder-fuse':new URL('../audio/powder-fuse.wav',import.meta.url),
 'voice-foley':new URL('../audio/voice-foley.wav',import.meta.url),
 'shield-foley':new URL('../audio/shield-foley.wav',import.meta.url),
 'log-blast':new URL('../audio/log-blast.wav',import.meta.url),
 'arrow-water':new URL('../audio/arrow-water.mp3',import.meta.url),
 'knight-parry':new URL('../audio/knight-parry.wav',import.meta.url),
 'knight-shove':new URL('../audio/knight-shove.wav',import.meta.url),
 'spring-ready':new URL('../audio/spring-ready.mp3',import.meta.url),
 'loose-bow':new URL('../audio/loose-bow.mp3',import.meta.url),
 bowman:new URL('../audio/bowman.mp3',import.meta.url),
 steps:new URL('../audio/steps.mp3',import.meta.url),
 impacts:new URL('../audio/impacts.mp3',import.meta.url),
 'timber-wind-clean':new URL('../audio/timber-wind-clean.mp3',import.meta.url),
 waterfall:new URL('../audio/waterfall.mp3',import.meta.url),
 'timber-contacts':new URL('../audio/timber-contacts.mp3',import.meta.url),
 stream:new URL('../audio/stream.mp3',import.meta.url),
 'contact-props':new URL('../audio/contact-props.mp3',import.meta.url),
 powder:new URL('../audio/powder.mp3',import.meta.url),
 ram:new URL('../audio/ram.mp3',import.meta.url),
 thunder:new URL('../audio/thunder.mp3',import.meta.url),
 'contact-details':new URL('../audio/contact-details.mp3',import.meta.url),
};
// Do not ship or register legacy character voices; the approved bank is fail-closed.
const {cry:_cry,idle:_idle,effort:_effort,hurt:_hurt,bird:_bird,wind:_wind,stream,...baseRecordings}=RECORDINGS;
const all:Record<string,readonly AudioTake[]>={...baseRecordings,...LOG_BLAST_RECORDINGS,...THUNDER_RECORDINGS,...BOWMAN_RECORDINGS,...FROST_RECORDINGS,...LOOSE_BOW_RECORDINGS,...SPRING_READY_RECORDINGS,'knight-shove':Object.values(GUARD_REPLACEMENTS).filter(t=>t.bank==='knight-shove'),'knight-parry':Object.values(GUARD_REPLACEMENTS).filter(t=>t.bank==='knight-parry'),...ARROW_WATER_RECORDINGS,...RAM_RECORDINGS,...POWDER_RECORDINGS,...CLEAN_POWDER_RECORDINGS,stream:stream.filter(t=>t.id==='stream-01'),'timber-wind-clean':[{id:'timber-wind-clean-01',bank:'timber-wind-clean',start:0,duration:22.4}],fallwater:[{id:'mammoth-cave-falls-01',bank:'waterfall',start:0,duration:14.4}]};
for(const [cue,takes] of Object.entries(CONTACT_RECORDINGS))all[cue]=[...(all[cue]??[]),...takes];
for(const [cue,takes] of Object.entries(TIMBER_CONTACT_RECORDINGS))all[cue]=[...(all[cue]??[]),...takes];
// Align the principal strike in these approved collision takes. Keep the
// original bank and provenance, and leave the rolling/sliding takes intact.
const logStrikes:Readonly<Record<string,readonly [number,number]>>={
 'log-05':[.430,.595],
 'log-07':[.202,.394036],
 'log-08':[.2264,.531655],
};
all.log=all.log.map(take=>{
 const cut=logStrikes[take.id];
 return cut?{...take,start:take.start+cut[0],duration:cut[1]-cut[0]}:take;
});
// Keep event/take IDs stable, but never schedule the original unverified
// waveforms, including where those sources turned up in layered banks.
const guard:Readonly<Record<string,AudioTake>>=GUARD_REPLACEMENTS;
const guardFallback:Readonly<Record<string,string>>=GUARD_FALLBACKS;
for(const [cue,takes] of Object.entries(all))all[cue]=takes.map(take=>guard[take.id]??take);
for(const cue of ['idle','effort','hurt'])all[cue]=Object.values(VOICE_FOLEY_REPLACEMENTS).filter(t=>t.id.startsWith(cue+'-'));
export const recordings:Readonly<Record<string,readonly AudioTake[]>>=all;
const baseBanks=['steps','impacts'] as const;
const extraBanks=['contact-props','contact-details','thunder','bowman','ram','powder','powder-blast','powder-blast-backup','powder-fuse','loose-bow','spring-ready','knight-shove','knight-parry','arrow-water','log-blast','shield-foley','voice-foley'] as const;
const pause=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));
export class RecordedAudio{
 private decoded=new Map<AudioBankName,AudioBuffer>();
 private inflight=new Map<AudioBankName,Promise<boolean>>();
 private byId=new Map<string,AudioTake>();
 private warming:Promise<void>|null=null;
 constructor(){for(const takes of Object.values(recordings))for(const take of takes)this.byId.set(take.id,take);}
 async load(ctx:AudioContext,name:AudioBankName){
  if(this.decoded.has(name))return true;
  const pending=this.inflight.get(name);if(pending)return pending;
  const work=(async()=>{
   const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),12000);
   try{
    const response=await fetch(assets[name],{signal:controller.signal});if(!response.ok)return false;
    const b=await ctx.decodeAudioData(await response.arrayBuffer());
    if(!b.length||!Number.isFinite(b.duration))return false;
    this.decoded.set(name,b);return true;
   }catch{return false;}finally{clearTimeout(timeout);this.inflight.delete(name);}
  })();
  this.inflight.set(name,work);return work;
 }
 async prime(ctx:AudioContext, frostPrototype=false){
  const essentials=Promise.all(baseBanks.map(name=>this.load(ctx,name)));
  const banks:readonly AudioBankName[]=frostPrototype?[...extraBanks,'frost']:extraBanks;
  if(!this.warming)this.warming=Promise.all(banks.map(async name=>{
   if(await this.load(ctx,name))return;
   await pause(450);
   await this.load(ctx,name);
  })).then(()=>{}).finally(()=>{this.warming=null;});
  // Start with footsteps and physical combat. One custom kit timing out must
  // not silence the arena or the other kits; retry it once in the background.
  const optional=this.warming,states=await essentials;
  if(!states.every(Boolean))return false;
  await Promise.race([optional,pause(350)]);
  return true;
 }
 ready(name:AudioBankName){return this.decoded.has(name);}
 take(id:string){
  let t=this.byId.get(id);if(!t)return null;
  let buffer=this.decoded.get(t.bank);
  if(!buffer&&t.bank==='shield-foley'&&guardFallback[id]){
   t=this.byId.get(guardFallback[id]);if(!t)return null;
   buffer=this.decoded.get(t.bank);
  }
  if(!buffer||t.start<0||t.duration<=0||t.start+t.duration>buffer.duration+.025)return null;
  return {buffer,start:t.start,duration:Math.min(t.duration,buffer.duration-t.start),take:t};
 }
}
