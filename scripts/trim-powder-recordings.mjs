import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
const directory=process.argv[2];if(!directory)throw Error('Provide verified Freesound HQ preview files named <id>-source.mp3.');
const zero='https://creativecommons.org/publicdomain/zero/1.0/';
const specs=[
 {id:'462363',who:'keng-wai-chane-chick-te',ownerId:'7522579',title:'EXPLODE_FIRECRACKER.wav',license:zero,hash:'cd46741a2f3144938589aefa1a9c5880c9a574cf5b02d1d1384d2538d7d4fc59',cue:'powder-thump',bank:'powder-blast',start:.385,duration:.50,gain:-6.2,hp:32,fadeIn:.001,fadeOut:.12},
 {id:'609588',who:'unfa',ownerId:'1038806',title:'Firecracker Explosion',license:zero,hash:'871155f41b4ae9da9e0136dbc420cbb03062cfaceb7f49286c23bad6510a5a85',cue:'powder-backup',bank:'powder-blast-backup',start:0,duration:.24,gain:-3.9,hp:32,fadeIn:.00035,fadeOut:.08},
 {id:'193297',who:'tim.kahn',ownerId:'7037',title:'match strike 04.wav',license:'https://creativecommons.org/licenses/by/4.0/',hash:'4a5df43b794744cbf63f76de028cced1a2f615aa864eb2a1348c814f07c5f956',cue:'powder-warning',bank:'powder-fuse',start:.503,duration:.21,gain:2.4,hp:380,fadeIn:.022,fadeOut:.065},
];
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const provenance=[],index={};
for(const spec of specs){
 const input=resolve(directory,spec.id+'-source.mp3');
 assert.equal(hash(readFileSync(input)),spec.hash,'unexpected input waveform '+spec.id);
 const filter=['atrim=start='+spec.start+':duration='+spec.duration,'asetpts=PTS-STARTPTS',
  'highpass=f='+spec.hp,'volume='+spec.gain+'dB','afade=t=in:st=0:d='+spec.fadeIn,
  'afade=t=out:st='+((spec.duration-spec.fadeOut).toFixed(6))+':d='+spec.fadeOut].join(',');
 const file='audio/'+spec.bank+'.wav';
 const r=spawnSync('ffmpeg',['-v','error','-y','-i',input,'-af',filter,'-ar','48000','-ac','1','-c:a','pcm_s16le',file],{encoding:'utf8'});
 assert.equal(r.status,0,r.stderr);
 const take={id:spec.cue+'-clean-01',bank:spec.bank,start:0,duration:spec.duration};
 index[spec.cue]=[take];
 provenance.push({...spec,take,file,source:'https://freesound.org/people/'+spec.who+'/sounds/'+spec.id+'/',preview:'https://cdn.freesound.org/previews/'+spec.id.slice(0,3)+'/'+spec.id+'_'+spec.ownerId+'-hq.mp3',outputHash:hash(readFileSync(file))});
}
writeFileSync('src/recorded-clean-powder-index.ts','// Individual raw field recordings; see audio/POWDER-CLEAN-SOURCES.json.\nexport const CLEAN_POWDER_RECORDINGS='+JSON.stringify(index)+' as const;\n');
writeFileSync('audio/POWDER-CLEAN-SOURCES.json',JSON.stringify({method:'Each cue is one independently recorded source, trimmed, gently filtered and faded without mixing, repeating, time-stretching, or synthesizing any sound.',format:'48 kHz mono PCM 16-bit from verified public HQ preview',provenance},null,2)+'\n');
