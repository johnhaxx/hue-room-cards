import test from 'node:test';
import assert from 'node:assert/strict';
import { sceneColors } from '../src/hue-scenes.js';
import { FALLBACK_COLORS } from '../src/hue-colors.js';
const id = 'scene.example';
const palette = ['#123456', '#abcdef'];
test('no companion required', () => assert.deepEqual(sceneColors({}, id), FALLBACK_COLORS));
test('explicit palette', () => assert.deepEqual(sceneColors({}, id, {scene_palettes: {[id]: palette}}), palette));
test('configured palette provider', () => assert.deepEqual(sceneColors({'sensor.example': {attributes: {palettes: {[id]: palette}}}}, id, {palette_entity: 'sensor.example'}), palette));
test('invalid palette rejected', () => assert.deepEqual(sceneColors({}, id, {scene_palettes: {[id]: ['bad', 'bad']}}), FALLBACK_COLORS));
test('neutral overrides colors', () => assert.deepEqual(sceneColors({}, id, {scene_colors: 'neutral', scene_palettes: {[id]: palette}}), FALLBACK_COLORS));

test('companion is automatically discovered by protocol, not entity name', () => {
  const id = 'scene.example';
  const expected = ['#123456', '#abcdef'];
  const companion = {state:'1',attributes:{palette_provider:'hue_scene_palette_companion',palette_schema:1,palettes:{[id]:expected}}};
  const states = {'sensor.renamed_provider':companion};
  assert.deepEqual(sceneColors(states,id),expected);
  assert.deepEqual(sceneColors({'sensor.renamed_provider':{...companion,state:'unavailable'}},id),FALLBACK_COLORS);
  assert.deepEqual(sceneColors({'sensor.unrelated':{state:'1',attributes:{palette_schema:1,palettes:{[id]:expected}}}},id),FALLBACK_COLORS);
  const explicit = {'sensor.explicit':{state:'1',attributes:{palettes:{[id]:['#111111','#222222']}}}};
  assert.deepEqual(sceneColors({...states,...explicit},id,{palette_entity:'sensor.explicit'}),['#111111','#222222']);
});
