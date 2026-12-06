import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig } from '../src/config.js';
import { environmentReadings, formatReading } from '../src/environment.js';
import { sceneIdsForRoom, roomLightForScene, rankByActivation, chooseShortcuts } from '../src/hue-scenes.js';

const sensor = (kind, state, unit) => ({ state, attributes: {device_class: kind, unit_of_measurement: unit} });
const hass = {
  states: {
    'sensor.t1': sensor('temperature', '21.5', 'C'),
    'sensor.t2': sensor('temperature', '72', 'F'),
    'sensor.t3': sensor('temperature', 'unavailable', 'C'),
    'sensor.h1': sensor('humidity', '50', '%'),
    'sensor.h2': sensor('humidity', '0', '%'),
  },
  entities: {
    'light.room': {device_id: 'group'},
    'sensor.t1': {area_id: 'other'},
    'sensor.t2': {area_id: 'room'},
    'sensor.t3': {area_id: 'room'},
    'sensor.h1': {device_id: 'group'},
    'sensor.h2': {area_id: 'room', hidden_by: 'user'},
  },
  devices: {group: {area_id: 'room'}},
};
const base = {entity: 'light.room', environment_mode: 'auto'};
test('auto discovery respects area, hidden entities, and availability', () => {
  assert.deepEqual(environmentReadings(hass, base).map(r => r.id), ['sensor.t2','sensor.h1']);
});
test('explicit sensors override area', () => {
  assert.equal(environmentReadings(hass, {...base, environment: ['sensor.t1']})[0].id, 'sensor.t1');
});
test('manual, disabled and no-area modes', () => {
  assert.deepEqual(environmentReadings(hass, {...base, environment_mode:'manual'}), []);
  assert.deepEqual(environmentReadings(hass, {...base, environment_mode:'off', environment:['sensor.t1']}), []);
  assert.deepEqual(environmentReadings(hass, {...base, entity:'light.unknown'}), []);
});
test('humidity can be disabled and zero is valid', () => {
  assert.equal(environmentReadings(hass, {...base, show_humidity:false}).length, 1);
  assert.equal(environmentReadings(hass, {...base, environment_mode:'manual', environment:['sensor.h2']})[0].value, 0);
});
test('unit and locale formatting', () => {
  assert.equal(formatReading({kind:'temperature',value:21.5,unit:'C'}, 'de-DE'), '21,5 C');
});
test('configuration defaults and validation', () => {
  assert.equal(normalizeConfig({entity:'light.room', detail:true}, 'room').environment_mode,'auto');
  assert.throws(() => normalizeConfig({entity:'switch.room'}, 'room'));
  assert.throws(() => normalizeConfig({entity:'light.room', environment_mode:'oops'}, 'room'));
  assert.throws(() => normalizeConfig({room:'light.room',columns:Infinity}, 'grid'));
  assert.throws(() => normalizeConfig({entity:'light.room',shortcuts:99}, 'room'));
});
const states = {
  'light.renamed': {attributes:{friendly_name:'Living Room'}},
  'light.other': {attributes:{friendly_name:'Living Room'}},
  'scene.alpha': {state:'2025-01-01T00:00:00Z',attributes:{group_name:'Living Room'}},
  'scene.beta': {state:'2025-02-01T00:00:00Z',attributes:{group_name:'Living Room'}},
  'scene.gamma': {attributes:{group_name:'Living Room Annex'}},
  'scene.delta': {attributes:{group_name:'Living Room'}},
};
const entities = Object.fromEntries(Object.keys(states).map(id => [id, {config_entry_id: ['light.other','scene.delta'].includes(id) ? 'bridge2' : 'bridge1'}]));
test('scene discovery is independent of ID names and separates known bridges', () => {
  assert.deepEqual(sceneIdsForRoom(states,'light.renamed',{},entities), ['scene.alpha','scene.beta']);
  assert.equal(roomLightForScene(states,'scene.delta',entities),'light.other');
});
test('explicit scenes override group names, including empty list', () => {
  assert.deepEqual(sceneIdsForRoom(states,'light.renamed',{scenes:['scene.gamma']}), ['scene.gamma']);
  assert.deepEqual(sceneIdsForRoom(states,'light.renamed',{scenes:[]}), []);
});
test('recent scenes ranked correctly and shortcut count bounded', () => {
  const ids = ['scene.alpha','scene.beta','scene.gamma'];
  assert.deepEqual(rankByActivation(states, ids), ['scene.beta','scene.alpha']);
  assert.deepEqual(chooseShortcuts(ids,['scene.beta'],2), ['scene.beta','scene.alpha']);
});

test('device registry identifies separate bridges without entity config-entry fields', () => {
  const entries = Object.fromEntries(Object.keys(entities).map(id => [id, {device_id:entities[id].config_entry_id}]));
  const devices = {bridge1:{config_entries:['one']},bridge2:{config_entries:['two']}};
  assert.deepEqual(sceneIdsForRoom(states,'light.renamed',{},entries,devices), ['scene.alpha','scene.beta']);
});
test('ambiguous rooms require explicit selection', () => {
  assert.deepEqual(sceneIdsForRoom(states,'light.renamed'), []);
});

test('explicit numeric sensors need not have device-class metadata', () => {
  const fixture = {states:{'sensor.raw':{state:'42',attributes:{unit_of_measurement:'%'}}}};
  const result = environmentReadings(fixture,{entity:'light.room',environment_mode:'manual',humidity_entity:'sensor.raw'});
  assert.equal(result[0].value,42);
  assert.equal(result[0].kind,'humidity');
});

test('scene discovery tolerates partially loaded registries', () => {
  assert.doesNotThrow(() => sceneIdsForRoom(states,'light.renamed',{},null,null));
  const entries = {'light.renamed':{device_id:'one',config_entries:{}},'light.other':{device_id:'two'},'scene.alpha':{device_id:'one'},'scene.beta':{device_id:'one'},'scene.delta':{device_id:'two'}};
  const devices = {one:{config_entry_id:'bridge1',config_entries:{}},two:{config_entry_id:'bridge2'}};
  assert.deepEqual(sceneIdsForRoom(states,'light.renamed',{},entries,devices),['scene.alpha','scene.beta']);
});

test('sensor area index refreshes when registry snapshot changes', () => {
  const changed = {...hass,entities:{...hass.entities,'sensor.t2':{area_id:'other'},'sensor.t1':{area_id:'room'}}};
  assert.equal(environmentReadings(hass,base)[0].id,'sensor.t2');
  assert.equal(environmentReadings(changed,base)[0].id,'sensor.t1');
});
test('scene group index refreshes on state snapshot replacement', () => {
  assert.deepEqual(sceneIdsForRoom(states,'light.renamed',{},entities), ['scene.alpha','scene.beta']);
  const changed = {...states,'scene.beta':{...states['scene.beta'],attributes:{group_name:'Elsewhere'}}};
  assert.deepEqual(sceneIdsForRoom(changed,'light.renamed',{},entities), ['scene.alpha']);
});
