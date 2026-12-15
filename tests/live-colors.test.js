import test from 'node:test';
import assert from 'node:assert/strict';
import {liveLightColors, FALLBACK_COLORS} from '../src/hue-colors.js';
import {roomBackgroundColors} from '../src/hue-scenes.js';

const room = 'light.room';
const scene = 'scene.room_evening';
const saved = ['#123456', '#abcdef'];
const bulb = (rgb, state = 'on', mode = 'xy') => ({state, attributes:{rgb_color:rgb,color_mode:mode}});
function fixture(active = 'inactive') {
  return {
    [room]: {state:'on',attributes:{entity_id:['light.a','light.b'],rgb_color:[255,44,0],brightness:108}},
    'light.a':bulb([255,44,0]), 'light.b':bulb([255,44,0]),
    [scene]:{state:'2026-01-01T00:00:00Z',attributes:{group_name:'Room'}},
    'sensor.provider':{state:'1',attributes:{palette_provider:'hue_scene_palette_companion',palette_schema:1,
      playback_schema:1,palettes:{[scene]:saved},scene_playback:{[scene]:{active,dynamic:active==='dynamic_palette'}}}},
  };
}

test('zone recall overrides the inactive room scene, across rooms', () => {
  const states = fixture();
  states['light.other_room'] = {state:'on',attributes:{entity_id:['light.c']}};
  states['light.c'] = bulb([255,44,0]);
  assert.deepEqual(roomBackgroundColors(states,room,[scene]),['#ff2c00','#ff2c00']);
  assert.deepEqual(roomBackgroundColors(states,'light.other_room',[]),['#ff2c00','#ff2c00']);
});

test('mixed actual colors are stable regardless of membership order and duplicates', () => {
  const states = fixture();
  states['light.b'] = bulb([0,0,255]);
  states['light.c'] = bulb([100,100,100]);
  states[room].attributes.entity_id.push('light.c');
  const expected = ['#0000ff','#ff2c00'];
  assert.deepEqual(liveLightColors(states,room),expected);
  states[room].attributes.entity_id = ['light.b','light.c','light.a','light.b',room,'switch.not_a_light'];
  assert.deepEqual(liveLightColors(states,room),expected);
});

test('only lit valid color-capable members contribute, including color temperature', () => {
  const states = fixture();
  states['light.a'] = bulb([255,200,120],'on','color_temp');
  for (const [id, value] of Object.entries({
    off:bulb([0,0,255],'off'), unavailable:bulb([0,255,0],'unavailable'),
    invalid:bulb([300,0,0]), malformed:bulb(['255',0,0]), switch:bulb([0,255,0],'on','onoff'),
    dimmer:bulb([0,255,0],'on','brightness'),
  })) states['light.'+id] = value;
  states[room].attributes.entity_id = ['light.a','light.off','light.unavailable','light.invalid',
    'light.malformed','light.switch','light.dimmer','light.missing'];
  assert.deepEqual(liveLightColors(states,room),['#ffc878','#ffc878']);
});

test('room group RGB fallback supports missing members and standalone lights', () => {
  const states = fixture();
  states[room].attributes.entity_id = ['light.missing'];
  assert.deepEqual(liveLightColors(states,room),['#ff2c00','#ff2c00']);
  assert.deepEqual(liveLightColors(states,'light.a'),['#ff2c00','#ff2c00']);
  states[room].state = 'off';
  assert.equal(liveLightColors(states,room),null);
  assert.equal(liveLightColors(states,'light.missing'),null);
});
test('confirmed static and dynamic room palettes take precedence over bulb changes', () => {
  for (const active of ['static','dynamic_palette']) {
    const states = fixture(active);
    assert.deepEqual(roomBackgroundColors(states,room,[scene]),saved);
    states['light.a'] = bulb([0,255,0]);
    assert.deepEqual(roomBackgroundColors(states,room,[scene]),saved);
    states['sensor.provider'].attributes.scene_playback[scene].active = 'inactive';
    assert.deepEqual(roomBackgroundColors(states,room,[scene]),['#00ff00','#ff2c00']);
  }
});

test('live colors work without companion or a scene and after manual color changes', () => {
  const states = fixture();
  delete states['sensor.provider'];
  const config = {scene_palettes:{[scene]:saved}};
  assert.deepEqual(roomBackgroundColors(states,room,[scene],config),['#ff2c00','#ff2c00']);
  states['light.a'] = states['light.b'] = bulb([255,220,170],'on','color_temp');
  assert.deepEqual(roomBackgroundColors(states,room,[scene],config),['#ffdcaa','#ffdcaa']);
  assert.deepEqual(roomBackgroundColors(states,room,[],{scene_discovery:'off'}),['#ffdcaa','#ffdcaa']);
  assert.equal(roomBackgroundColors(states,room,[scene],{scene_colors:'neutral'}),FALLBACK_COLORS);
});

test('no live data: only unknown playback permits a historical fallback', () => {
  const states = fixture();
  delete states[room].attributes.rgb_color;
  delete states['light.a']; delete states['light.b'];
  assert.equal(roomBackgroundColors(states,room,[scene]),null);
  states['sensor.provider'].attributes.scene_playback[scene].active = 'unknown';
  assert.deepEqual(roomBackgroundColors(states,room,[scene]),saved);
  assert.equal(roomBackgroundColors(states,room,[]),null);
});

test('confirmed active scene without palette falls back to live colors', () => {
  const states = fixture('static');
  delete states['sensor.provider'].attributes.palettes[scene];
  assert.deepEqual(roomBackgroundColors(states,room,[scene]),['#ff2c00','#ff2c00']);
});

test('unknown dynamic playback and unavailable companion do not pin stale colors', () => {
  const states = fixture('unknown');
  states['sensor.provider'].attributes.scene_playback[scene].dynamic = true;
  assert.deepEqual(roomBackgroundColors(states,room,[scene]),['#ff2c00','#ff2c00']);
  states['light.a'] = states['light.b'] = bulb([0,0,255]);
  assert.deepEqual(roomBackgroundColors(states,room,[scene]),['#0000ff','#0000ff']);
  states['sensor.provider'].state = 'unavailable';
  states['sensor.provider'].attributes.scene_playback[scene].active = 'dynamic_palette';
  assert.deepEqual(roomBackgroundColors(states,room,[scene]),['#0000ff','#0000ff']);
});

test('fractional RGB rounds safely; null, sparse and nonfinite RGB are ignored', () => {
  const states = fixture();
  states['light.a'] = bulb([254.6,44.1,0]);
  states['light.b'] = bulb(null,'on','white');
  states['light.c'] = bulb([255,,0]);
  states['light.d'] = bulb([Infinity,0,0]);
  states[room].attributes.entity_id.push('light.c','light.d');
  assert.deepEqual(liveLightColors(states,room),['#ff2c00','#ff2c00']);
});

test('neutral mode without scenes keeps no-scene background', () => {
  const states = fixture();
  assert.equal(roomBackgroundColors(states,room,[],{scene_colors:'neutral'}),null);
});

test('multiple confirmed scenes prefer most recent activation', () => {
  const states = fixture('static');
  const newer = 'scene.room_newer';
  states[newer] = {state:'2026-02-01T00:00:00Z',attributes:{group_name:'Room'}};
  states['sensor.provider'].attributes.scene_playback[newer] = {active:'dynamic_palette',dynamic:true};
  states['sensor.provider'].attributes.palettes[newer] = ['#00ff00','#0000ff'];
  assert.deepEqual(roomBackgroundColors(states,room,[scene,newer]),['#00ff00','#0000ff']);
});
