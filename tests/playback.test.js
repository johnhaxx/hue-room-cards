import test from 'node:test';
import assert from 'node:assert/strict';
import {scenePlayback, recallScene} from '../src/hue-scenes.js';
import {normalizeConfig} from '../src/config.js';
const id='scene.example';
function fixture(active='dynamic_palette', dynamic=true) {
  const calls=[];
  const hass={
    states:{[id]:{state:'unknown',attributes:{is_dynamic:dynamic}},
      'sensor.renamed':{state:'1',attributes:{palette_provider:'hue_scene_palette_companion',palette_schema:1,playback_schema:1,scene_playback:{[id]:{active,dynamic,auto_dynamic:true}}}}},
    services:{hue_scene_palette_companion:{recall_scene:{}},hue:{activate_scene:{}}},
    callService:async (...args)=>calls.push(args),
  };
  return {hass,calls};
}
test('actual bridge status is discovered independently of palette selection',()=>{
  const {hass}=fixture();
  assert.deepEqual(scenePlayback(hass.states,id),{dynamic:true,autoDynamic:true,active:'dynamic_palette',companion:true,effects:[]});
});
test('follow preserves saved autoplay; explicit modes use companion recall',async()=>{
  const {hass,calls}=fixture();
  await recallScene(hass,id,'follow');
  await recallScene(hass,id,'static');
  await recallScene(hass,id,'dynamic');
  assert.deepEqual(calls,[
    ['scene','turn_on',{entity_id:id}],
    ['hue_scene_palette_companion','recall_scene',{entity_id:id,mode:'static'}],
    ['hue_scene_palette_companion','recall_scene',{entity_id:id,mode:'dynamic'}],
  ]);
});
test('without companion, native dynamic is available but explicit static must not silently auto-play',async()=>{
  const {hass,calls}=fixture();
  delete hass.states['sensor.renamed'];
  assert.equal(scenePlayback(hass.states,id).active,'unknown');
  await recallScene(hass,id,'dynamic');
  assert.deepEqual(calls.at(-1),['hue','activate_scene',{entity_id:id,dynamic:true}]);
  await assert.rejects(recallScene(hass,id,'static'));
});
test('non-dynamic scenes remain normally activatable',async()=>{
  const {hass,calls}=fixture('inactive',false);
  await recallScene(hass,id,'dynamic');
  assert.equal(calls.at(-1)[0],'scene');
  await recallScene(hass,id,'static');
  assert.equal(calls.at(-1)[0],'scene');
  assert.equal(normalizeConfig({entity:id},'scene').activation_mode,'follow');
  assert.throws(()=>normalizeConfig({entity:id,activation_mode:'bad'},'scene'));
});
