import test from 'node:test';
import assert from 'node:assert/strict';
import { cardConfigForm, stubConfig } from '../src/card-editor.js';
import { normalizeConfig } from '../src/config.js';
import { sceneIdsForRoom, sceneColors } from '../src/hue-scenes.js';

const states = {
  'light.lamp': {attributes:{friendly_name:'Lamp'}},
  'light.room': {attributes:{friendly_name:'Example Room'}},
  'scene.example': {attributes:{group_name:'Example Room'}},
};
const hass = {states};
function fields(schema) {
  return schema.flatMap(item => item.schema ? fields(item.schema) : [item]);
}
test('room editor offers native selectors for every major feature', () => {
  const form = cardConfigForm('room');
  const byName = Object.fromEntries(fields(form.schema).map(field => [field.name,field]));
  assert.equal(byName.entity.selector.entity.domain,'light');
  assert.equal(byName.entity.required,true);
  assert.equal(byName.temperature_entity.selector.entity.domain,'sensor');
  assert.equal(byName.media_player.selector.entity.domain,'media_player');
  assert.equal(byName.scenes.selector.entity.multiple,true);
  assert.equal(byName.area.selector.area.constructor,Object);
  for (const name of ['detail','tablet_layout','compact_mode','shortcuts','environment_mode','scene_discovery','show_temperature','show_humidity','palette_entity','path','dashboard','additional_power_entities']) {
    assert.ok(byName[name],name);
  }
  assert.equal(new Set(Object.keys(byName)).size,fields(form.schema).length);
});
test('background opacity uses an optional percentage slider on room cards only', () => {
  const form = cardConfigForm('room');
  const field = fields(form.schema).find(x => x.name === 'background_opacity');
  assert.equal(field.default, 100);
  assert.deepEqual(field.selector.number, {min:0,max:100,step:1,mode:'slider',unit_of_measurement:'%'});
  assert.equal(form.computeLabel(field), 'Background opacity');
  for (const kind of ['grid','scene']) {
    assert.ok(!fields(cardConfigForm(kind).schema).some(x => x.name === field.name));
  }
});
test('scene color opacity uses an independent optional room-only slider', () => {
  const form = cardConfigForm('room');
  const field = fields(form.schema).find(x => x.name === 'scene_color_opacity');
  assert.deepEqual(field.selector.number,{min:0,max:100,step:1,mode:'slider',unit_of_measurement:'%'});
  assert.equal(field.default,100);
  assert.equal(form.computeLabel(field),'Scene color opacity');
  assert.match(form.computeHelper(field),/Defaults to 100%/);
  for (const kind of ['grid','scene']) {
    assert.ok(!fields(cardConfigForm(kind).schema).some(x=>x.name===field.name));
  }
});
test('glass effect is an optional room-only toggle', () => {
  const form = cardConfigForm('room');
  const field = fields(form.schema).find(x => x.name === 'glass_effect');
  assert.equal(field.default, false);
  assert.deepEqual(field.selector, {boolean:{}});
  assert.equal(form.computeLabel(field), 'Glass effect');
  for (const kind of ['grid','scene']) {
    assert.ok(!fields(cardConfigForm(kind).schema).some(x => x.name === field.name));
  }
});
test('grid and single scene editors have correct required entities', () => {
  const grid = fields(cardConfigForm('grid').schema);
  const single = fields(cardConfigForm('scene').schema);
  assert.equal(grid.find(x => x.name==='room').selector.entity.domain,'light');
  assert.equal(single.find(x => x.name==='entity').selector.entity.domain,'scene');
  assert.ok(single.find(x => x.name==='color_from'));
  assert.ok(single.find(x => x.name==='color_to'));
});
test('default cards prefer real Hue room groups and scenes', () => {
  assert.equal(stubConfig('room',hass,['light.lamp']).entity,'light.room');
  assert.equal(stubConfig('grid',hass,[]).room,'light.room');
  assert.equal(stubConfig('scene',hass,[]).entity,'scene.example');
  for (const kind of ['room','grid','scene']) assert.doesNotThrow(() => normalizeConfig(stubConfig(kind,{},null,null),kind));
});
test('cleared optional fields do not invalidate card config', () => {
  const config = normalizeConfig({entity:'light.room',media_player:'',palette_entity:null,environment_mode:'',temperature_entity:'',scenes:null},'room');
  assert.equal(config.media_player,undefined);
  assert.equal(config.palette_entity,undefined);
  assert.equal(config.environment_mode,'off');
  assert.equal(config.scenes,undefined);
});
test('scene discovery modes can switch without deleting manual selections', () => {
  const config = {scenes: ['scene.example']};
  assert.deepEqual(sceneIdsForRoom(states,'light.room',{...config,scene_discovery:'off'}),[]);
  assert.deepEqual(sceneIdsForRoom(states,'light.room',{scenes:[],scene_discovery:'auto'}),['scene.example']);
  assert.deepEqual(sceneIdsForRoom(states,'light.lamp',{...config,scene_discovery:'manual'}),['scene.example']);
  assert.deepEqual(sceneIdsForRoom(states,'light.room',{scene_discovery:'manual'}),[]);
});
test('single scene editor colors are validated and override provider', () => {
  const config = {color_from:'#123456',color_to:'#abcdef',scene_palettes:{'scene.example':['#111111','#222222']}};
  assert.deepEqual(sceneColors(states,'scene.example',config),['#123456','#abcdef']);
  assert.deepEqual(sceneColors(states,'scene.example',{...config,color_from:'red'}),['#111111','#222222']);
  assert.deepEqual(sceneColors(states,'scene.example',{...config,scene_colors:'neutral'}),['#8b8c98','#484b62']);
});
