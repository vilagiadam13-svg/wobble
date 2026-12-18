import {test} from 'node:test';
import assert from 'node:assert/strict';
import {modePreferences,mergeModePreferences,normalizeConfig,parseStoredConfig,PLAYABLE_CONFIG_IDS} from '../src/sandbox-config.ts';
test('normal sandbox ignores all saved experimental settings',()=>{
 const legacy={arena:'grid','spawn-team':'blue',shadows:false,'render-quality':'75',randomize:false,seed:'42',gravity:'0',solver:'1','active-balance':false,'auto-recovery':false,'muscle-strength':'0.25','idle-motion':false,ffa:false,'physical-damage':false,'remove-corpses':false,colliders:true,anchors:true,speed:.25,preset:'side',advanced:true};
 assert.deepEqual(modePreferences(legacy,false),{arena:'grid','spawn-team':'blue',shadows:false,'render-quality':'75'});
 assert.deepEqual(modePreferences(legacy,true),normalizeConfig(legacy));
 assert.deepEqual(Object.keys(modePreferences(legacy,false)).sort(),[...PLAYABLE_CONFIG_IDS].filter(id=>id!=='blood-level').sort());
 const current={...legacy,'blood-level':'off'};
 assert.deepEqual(Object.keys(modePreferences(current,false)).sort(),[...PLAYABLE_CONFIG_IDS].sort());
 assert.equal(modePreferences(current,false)['blood-level'],'off');
});
test('normal save preserves existing engineering fields and explicit false graphics setting',()=>{
 const prior={gravity:'3',randomize:false,seed:'314159',shadows:true,'render-quality':'100',speed:.25,advanced:true,ffa:false};
 const result=mergeModePreferences(prior,{shadows:false,'render-quality':'50',gravity:'9.81',speed:1,ffa:true,seed:'999',advanced:false},false);
 assert.deepEqual(result,{...prior,shadows:false,'render-quality':'50'});
 assert.deepEqual(mergeModePreferences(result,{shadows:true},false),{...result,shadows:true});
 assert.deepEqual(mergeModePreferences(prior,{'render-quality':'200'},false),prior);
 assert.deepEqual(mergeModePreferences({}, {shadows:false,'render-quality':'100'},false),{shadows:false,'render-quality':'100'});
});
test('debug config retains validation and partial preference behavior',()=>{
 assert.deepEqual(mergeModePreferences({shadows:false,gravity:'3'},{gravity:'9.81',speed:.5},true),{shadows:false,gravity:'9.81',speed:.5});
 assert.throws(()=>modePreferences(null,false),/Invalid settings object/);
});

test('corrupt local records are recoverable without treating valid v1 data as corrupt',()=>{
 for(const raw of ['{','[]','null','42','"text"','true']){
  const parsed=parseStoredConfig(raw);assert.deepEqual(parsed,{settings:{},recovered:true});
  assert.deepEqual(mergeModePreferences(parsed.settings,{shadows:true,'render-quality':'50'},false),{shadows:true,'render-quality':'50'});
 }
 assert.deepEqual(parseStoredConfig(null),{settings:{},recovered:false});
 const valid={shadows:false,'render-quality':'75',gravity:'3.2',speed:.25};
 assert.deepEqual(parseStoredConfig(JSON.stringify(valid)),{settings:valid,recovered:false});
});
