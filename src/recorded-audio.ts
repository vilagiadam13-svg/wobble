import {LOG_BLAST_RECORDINGS} from './recorded-log-blast-index.ts';
import {ARROW_WATER_RECORDINGS} from './recorded-arrow-water-index.ts';
import {KNIGHT_PARRY_RECORDINGS} from './recorded-knight-parry-index.ts';
import {KNIGHT_SHOVE_RECORDINGS} from './recorded-knight-shove-index.ts';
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
export type AudioBankName='voices'|'steps'|'impacts'|'birds'|'wind'|'stream'|'contact-props'|'contact-details'|'thunder'|'bowman'|'ram'|'waterfall'|'timber-contacts'|'powder'|'loose-bow'|'spring-ready'|'knight-shove'|'knight-parry'|'arrow-water'|'log-blast';
const assets:Record<AudioBankName,URL>={
 'log-blast':new URL('../audio/log-blast.mp3',import.meta.url),
 'arrow-water':new URL('../audio/arrow-water.mp3',import.meta.url),
 'knight-parry':new URL('../audio/knight-parry.mp3',import.meta.url),
 'knight-shove':new URL('../audio/knight-shove.mp3',import.meta.url),
 'spring-ready':new URL('../audio/spring-ready.mp3',import.meta.url),
 'loose-bow':new URL('../audio/loose-bow.mp3',import.meta.url),
 bowman:new URL('../audio/bowman.mp3',import.meta.url),
 voices:new URL('../audio/voices.mp3',import.meta.url),
 steps:new URL('../audio/steps.mp3',import.meta.url),
 impacts:new URL('../audio/impacts.mp3',import.meta.url),
 birds:new URL('../audio/birds.mp3',import.meta.url),
 wind:new URL('../audio/wind.mp3',import.meta.url),
 waterfall:new URL('../audio/waterfall.mp3',import.meta.url),
 'timber-contacts':new URL('../audio/timber-contacts.mp3',import.meta.url),
 stream:new URL('../audio/stream.mp3',import.meta.url),
 'contact-props':new URL('../audio/contact-props.mp3',import.meta.url),
 powder:new URL('../audio/powder.mp3',import.meta.url),
 ram:new URL('../audio/ram.mp3',import.meta.url),
 thunder:new URL('../audio/thunder.mp3',import.meta.url),
 'contact-details':new URL('../audio/contact-details.mp3',import.meta.url),
};
const all:Record<string,readonly AudioTake[]>={...RECORDINGS,...LOG_BLAST_RECORDINGS,...THUNDER_RECORDINGS,...BOWMAN_RECORDINGS,...LOOSE_BOW_RECORDINGS,...SPRING_READY_RECORDINGS,...KNIGHT_SHOVE_RECORDINGS,...KNIGHT_PARRY_RECORDINGS,...ARROW_WATER_RECORDINGS,...RAM_RECORDINGS,...POWDER_RECORDINGS,fallwater:[{id:'mammoth-cave-falls-01',bank:'waterfall',start:0,duration:14.4}]};
for(const [cue,takes] of Object.entries(CONTACT_RECORDINGS))all[cue]=[...(all[cue]??[]),...takes];
for(const [cue,takes] of Object.entries(TIMBER_CONTACT_RECORDINGS))all[cue]=[...(all[cue]??[]),...takes];
export const recordings:Readonly<Record<string,readonly AudioTake[]>>=all;
const baseBanks=['voices','steps','impacts'] as const;
const extraBanks=['contact-props','contact-details','thunder','bowman','ram','powder','loose-bow','spring-ready','knight-shove','knight-parry','arrow-water','log-blast'] as const;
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
 async prime(ctx:AudioContext){
  const essentials=Promise.all(baseBanks.map(name=>this.load(ctx,name)));
  if(!this.warming)this.warming=Promise.all(extraBanks.map(async name=>{
   if(await this.load(ctx,name))return;
   await pause(450);
   await this.load(ctx,name);
  })).then(()=>{}).finally(()=>{this.warming=null;});
  // Start with voices, steps, and combat. One custom kit timing out must
  // not silence the arena or the other kits; retry it once in the background.
  const optional=this.warming,states=await essentials;
  if(!states.every(Boolean))return false;
  await Promise.race([optional,pause(350)]);
  return true;
 }
 ready(name:AudioBankName){return this.decoded.has(name);}
 take(id:string){
  const t=this.byId.get(id);if(!t)return null;
  const buffer=this.decoded.get(t.bank);
  if(!buffer||t.start<0||t.duration<=0||t.start+t.duration>buffer.duration+.025)return null;
  return {buffer,start:t.start,duration:Math.min(t.duration,buffer.duration-t.start),take:t};
 }
}
