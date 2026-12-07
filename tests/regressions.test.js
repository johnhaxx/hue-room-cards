/**
 * Regression tests for the fixes in CODE_REVIEW.md (B1-B9, I1, I2).
 * DOM-dependent behavior is covered again in tests/browser-smoke.html.
 */
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { bindDragSlider, KEY_COMMIT_DELAY_MS, TAP_MAX_MS } from '../src/drag-slider.js';
import { cardConfigForm, fieldHelper } from '../src/card-editor.js';
import { normalizeConfig } from '../src/config.js';
import { reportActivationError } from '../src/notify.js';
import {
  activeSceneId, PlaybackUnavailableError, recallScene, roomLightForScene, sceneDisplayName, sceneIdsForRoom,
} from '../src/hue-scenes.js';

// ---- B1: refused playback requests are reported, not swallowed ------------------

const dynamicScene = { 'scene.dyn': { state: 'unknown', attributes: { is_dynamic: true } } };

test('B1: explicit static recall without companion rejects with a typed error and no service call', async () => {
  const calls = [];
  const hass = { states: dynamicScene, services: { hue: { activate_scene: {} } }, callService: async (...a) => calls.push(a) };
  await assert.rejects(recallScene(hass, 'scene.dyn', 'static'), PlaybackUnavailableError);
  assert.equal(calls.length, 0);
});

test('B1: explicit dynamic recall without any dynamic service rejects with a typed error', async () => {
  const hass = { states: dynamicScene, services: {}, callService: async () => {} };
  await assert.rejects(recallScene(hass, 'scene.dyn', 'dynamic'), PlaybackUnavailableError);
});

test('B1: refused requests raise hass-notification; service failures do not (HA already shows a toast)', () => {
  const element = new EventTarget();
  const events = [];
  element.addEventListener('hass-notification', event => events.push(event));
  const error = mock.method(console, 'error', () => {});
  try {
    reportActivationError(element, new PlaybackUnavailableError('needs companion'), 'test');
    reportActivationError(element, new Error('service failed'), 'test');
  } finally {
    error.mock.restore();
  }
  assert.equal(events.length, 1);
  assert.equal(events[0].detail.message, 'needs companion');
  assert.equal(events[0].bubbles, true);
  assert.equal(events[0].composed, true);
});

// ---- B2 / B4: slider keyboard batching and thumb tap --------------------------

class FakeElement extends EventTarget {
  constructor() { super(); this.attributes = {}; }
  getAttribute(name) { return this.attributes[name] ?? null; }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  setPointerCapture() {}
  getBoundingClientRect() { return { width: 200 }; }
}

function event(type, props = {}) {
  return Object.assign(new Event(type, { cancelable: true }), props);
}

function slider(options = {}) {
  const track = new FakeElement();
  const thumb = new FakeElement();
  const state = { value: 50, dragging: false, commits: [], resets: 0, taps: 0 };
  const controller = bindDragSlider({
    track, thumb,
    getValue: () => state.value,
    preview: value => { state.value = Math.max(0, Math.min(100, Math.round(value))); },
    commit: () => state.commits.push(state.value),
    reset: () => { state.resets += 1; },
    setDragging: value => { state.dragging = value; },
    isDragging: () => state.dragging,
    onTap: () => { state.taps += 1; },
    ...options,
  });
  return { track, thumb, state, controller };
}

test('B2: held arrow keys preview immediately and commit once after the keys stop', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const { track, state } = slider();
  for (let i = 0; i < 20; i++) track.dispatchEvent(event('keydown', { key: 'ArrowRight' }));
  assert.equal(state.value, 100, 'preview follows every key');
  assert.deepEqual(state.commits, [], 'nothing sent while keys are still arriving');
  assert.equal(state.dragging, true, 'Home Assistant updates are held off meanwhile');
  t.mock.timers.tick(KEY_COMMIT_DELAY_MS - 1);
  assert.deepEqual(state.commits, []);
  t.mock.timers.tick(1);
  assert.deepEqual(state.commits, [100], 'exactly one service call with the final value');
  assert.equal(state.dragging, false);
});

test('B2: blur sends pending keyboard input at once; cancel discards it', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const first = slider();
  first.track.dispatchEvent(event('keydown', { key: 'ArrowLeft' }));
  first.track.dispatchEvent(new Event('blur'));
  assert.deepEqual(first.state.commits, [45]);
  t.mock.timers.tick(KEY_COMMIT_DELAY_MS);
  assert.deepEqual(first.state.commits, [45], 'no second commit from the timer');

  const second = slider();
  second.track.dispatchEvent(event('keydown', { key: 'ArrowLeft' }));
  second.controller.cancel();
  t.mock.timers.tick(KEY_COMMIT_DELAY_MS);
  assert.deepEqual(second.state.commits, []);
  assert.equal(second.state.dragging, false);
});

test('B2: keyboard input on a slider that became unavailable is reset, not sent', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const { track, state } = slider();
  track.dispatchEvent(event('keydown', { key: 'ArrowUp' }));
  track.setAttribute('aria-disabled', 'true');
  t.mock.timers.tick(KEY_COMMIT_DELAY_MS);
  assert.deepEqual(state.commits, []);
  assert.equal(state.resets, 1);
});

test('B2: volume slider omits End, so a key never jumps a speaker to full volume', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const { track, state } = slider({ jumpKeys: ['Home'] });
  track.dispatchEvent(event('keydown', { key: 'End' }));
  t.mock.timers.tick(KEY_COMMIT_DELAY_MS);
  assert.deepEqual(state.commits, []);
  track.dispatchEvent(event('keydown', { key: 'Home' }));
  t.mock.timers.tick(KEY_COMMIT_DELAY_MS);
  assert.deepEqual(state.commits, [0]);
});

test('B4: a stationary thumb tap calls onTap and changes nothing; drags and long presses do not', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const { thumb, track, state } = slider();
  const press = (x = 0) => thumb.dispatchEvent(event('pointerdown', { button: 0, pointerId: 1, clientX: x }));
  const release = (x = 0) => thumb.dispatchEvent(event('pointerup', { pointerId: 1, clientX: x }));

  press(); release();
  assert.equal(state.taps, 1);
  assert.deepEqual(state.commits, []);
  assert.equal(state.value, 50);

  press(); thumb.dispatchEvent(event('pointermove', { pointerId: 1, clientX: 40 })); release(40);
  assert.equal(state.taps, 1, 'a drag is not a tap');
  assert.deepEqual(state.commits, [70]);

  press(); t.mock.timers.tick(TAP_MAX_MS + 1); release();
  assert.equal(state.taps, 1, 'a long press is not a tap');

  track.dispatchEvent(event('pointerdown', { button: 0, pointerId: 2, clientX: 0 }));
  assert.equal(state.taps, 1, 'the track still ignores taps');

  track.setAttribute('aria-disabled', 'true');
  press(); release();
  assert.equal(state.taps, 1, 'disabled sliders ignore taps');
});

// ---- B3: editor defaults ---------------------------------------------------------

test('B3: every dropdown with a default states it; boolean and number defaults stay in the schema', () => {
  const fields = schema => schema.flatMap(item => item.schema ? fields(item.schema) : [item]);
  for (const kind of ['room', 'grid', 'scene']) {
    const form = cardConfigForm(kind);
    for (const field of fields(form.schema)) {
      if (field.selector?.select && (field.default !== undefined || field.name === 'environment_mode')) {
        assert.match(form.computeHelper(field), /Default: /, kind + '.' + field.name);
      }
      if (field.selector?.boolean && field.name.startsWith('show_')) assert.equal(field.default, true, field.name);
    }
  }
  assert.match(fieldHelper('environment_mode'), /detail layout/);
  assert.equal(fieldHelper('name'), undefined);
});

// ---- B6 / I2: discovery in common Hue layouts ------------------------------------

const hueEntities = ids => Object.fromEntries(ids.map(id => [id, { platform: 'hue', config_entry_id: 'bridge' }]));

test('B6: a single bulb named after its room does not hide the room scenes', () => {
  const states = {
    'light.office': { attributes: { friendly_name: 'Office', is_hue_group: true, hue_type: 'room' } },
    'light.office_bulb': { attributes: { friendly_name: 'Office' } },
    'scene.office_read': { attributes: { group_name: 'Office', group_type: 'room' } },
  };
  const entities = hueEntities(Object.keys(states));
  assert.deepEqual(sceneIdsForRoom(states, 'light.office', {}, entities), ['scene.office_read']);
  assert.equal(roomLightForScene(states, 'scene.office_read', entities), 'light.office');
});

test('B6: a room and a zone with the same name each get their own scenes', () => {
  const states = {
    'light.lounge_room': { attributes: { friendly_name: 'Lounge', is_hue_group: true, hue_type: 'room' } },
    'light.lounge_zone': { attributes: { friendly_name: 'Lounge', is_hue_group: true, hue_type: 'zone' } },
    'scene.room_relax': { attributes: { group_name: 'Lounge', group_type: 'room' } },
    'scene.zone_relax': { attributes: { group_name: 'Lounge', group_type: 'zone' } },
  };
  const entities = hueEntities(Object.keys(states));
  assert.deepEqual(sceneIdsForRoom(states, 'light.lounge_room', {}, entities), ['scene.room_relax']);
  assert.deepEqual(sceneIdsForRoom(states, 'light.lounge_zone', {}, entities), ['scene.zone_relax']);
  assert.equal(roomLightForScene(states, 'scene.zone_relax', entities), 'light.lounge_zone');
});

test('B6: two Hue groups of the same type and name stay ambiguous', () => {
  const states = {
    'light.a': { attributes: { friendly_name: 'Den', is_hue_group: true, hue_type: 'room' } },
    'light.b': { attributes: { friendly_name: 'Den', is_hue_group: true, hue_type: 'room' } },
    'scene.den': { attributes: { group_name: 'Den', group_type: 'room' } },
  };
  assert.deepEqual(sceneIdsForRoom(states, 'light.a', {}, hueEntities(Object.keys(states))), []);
});

test('I2: hue_group on a non-Hue light group finds that Hue group\'s scenes, unless ambiguous', () => {
  const states = {
    'light.helper': { attributes: { friendly_name: 'Downstairs' } },
    'scene.living_relax': { attributes: { group_name: 'Living Room', group_type: 'room' } },
  };
  const entities = { 'light.helper': { platform: 'group', config_entry_id: 'helper' }, 'scene.living_relax': { platform: 'hue', config_entry_id: 'bridge1' } };
  assert.deepEqual(sceneIdsForRoom(states, 'light.helper', { hue_group: 'Living Room' }, entities), ['scene.living_relax']);
  const twoBridges = { ...states, 'scene.other_bridge': { attributes: { group_name: 'Living Room', group_type: 'room' } } };
  const twoEntities = { ...entities, 'scene.other_bridge': { platform: 'hue', config_entry_id: 'bridge2' } };
  assert.deepEqual(sceneIdsForRoom(twoBridges, 'light.helper', { hue_group: 'Living Room' }, twoEntities), []);
  assert.deepEqual(sceneIdsForRoom(states, 'light.helper', {}, entities), [], 'no override, no discovery');
});

// ---- B9: option types --------------------------------------------------------------

test('B9: text options accept YAML numbers as text and reject other types', () => {
  const config = normalizeConfig({ entity: 'light.room', path: 2, name: 2024 }, 'room');
  assert.equal(config.path, '2');
  assert.equal(config.name, '2024');
  assert.throws(() => normalizeConfig({ entity: 'light.room', path: { view: 'x' } }, 'room'), /path must be text/);
  assert.throws(() => normalizeConfig({ entity: 'light.room', dashboard: true }, 'room'), /dashboard must be text/);
  assert.throws(() => normalizeConfig({ entity: 'scene.x', color_from: ['#123456'] }, 'scene'), /color_from must be text/);
});

test('B9: scene_palettes must map scene IDs to lists; invalid colors still fall back', () => {
  assert.throws(() => normalizeConfig({ entity: 'light.room', scene_palettes: ['#123456'] }, 'room'));
  assert.throws(() => normalizeConfig({ entity: 'light.room', scene_palettes: { 'light.x': ['#123456', '#654321'] } }, 'room'));
  assert.throws(() => normalizeConfig({ entity: 'light.room', scene_palettes: { 'scene.x': '#123456' } }, 'room'));
  const config = normalizeConfig({ entity: 'light.room', scene_palettes: { 'scene.x': ['bad', 'bad'] }, path: null }, 'room');
  assert.deepEqual(config.scene_palettes, { 'scene.x': ['bad', 'bad'] });
  assert.equal('path' in config, false);
});

// ---- B5 (source half; the bundle is checked in bundle.test.js) ------------------

test('B5: scene labels no longer rely on String.prototype.replaceAll', () => {
  assert.equal(sceneDisplayName({}, 'scene.reading_light_low'), 'reading light low');
});

// ---- I1: room background follows the bridge's active scene ---------------------

test('I1: activeSceneId prefers the scene the companion reports as live', () => {
  const provider = active => ({ state: '2', attributes: {
    palette_provider: 'hue_scene_palette_companion', palette_schema: 1, playback_schema: 1,
    scene_playback: { 'scene.a': { dynamic: false, active: active.a }, 'scene.b': { dynamic: true, active: active.b } },
  } });
  const states = active => ({ 'scene.a': { state: '2026-01-02T00:00:00Z' }, 'scene.b': { state: '2026-01-01T00:00:00Z' }, 'sensor.p': provider(active) });
  assert.equal(activeSceneId(states({ a: 'inactive', b: 'dynamic_palette' }), ['scene.a', 'scene.b']), 'scene.b');
  assert.equal(activeSceneId(states({ a: 'inactive', b: 'inactive' }), ['scene.a', 'scene.b']), null);
  assert.equal(activeSceneId(states({ a: 'static', b: 'static' }), ['scene.a', 'scene.b']), 'scene.a', 'most recent wins a tie');
  assert.equal(activeSceneId({ 'scene.a': { state: 'x' } }, ['scene.a']), null, 'no companion, no opinion');
});

test('Cancel discards an in-progress pointer gesture, including its later release', () => {
  const { thumb, controller, state } = slider();
  thumb.dispatchEvent(event('pointerdown', {button: 0, pointerId: 1, clientX: 0}));
  thumb.dispatchEvent(event('pointermove', {pointerId: 1, clientX: 40}));
  controller.cancel();
  thumb.dispatchEvent(event('pointerup', {pointerId: 1, clientX: 40}));
  assert.deepEqual(state.commits, []);
  assert.equal(state.taps, 0);
  assert.equal(state.dragging, false);
});

test('Group override fails closed if bridge metadata cannot prove a single bridge', () => {
  const states = {
    'light.helper': {attributes: {friendly_name: 'Helper'}},
    'scene.a': {attributes: {group_name: 'Den'}},
    'scene.b': {attributes: {group_name: 'Den'}},
    'scene.c': {attributes: {group_name: 'Den'}},
  };
  const entities = {
    'light.helper': {platform: 'group'}, 'scene.a': {platform: 'hue'},
    'scene.b': {platform: 'hue', config_entry_id: 'one'},
    'scene.c': {platform: 'hue', config_entry_id: 'two'},
  };
  assert.deepEqual(sceneIdsForRoom(states, 'light.helper', {hue_group: 'Den'}, entities), []);
});

test('Reverse scene lookup does not select a known incompatible Hue group', () => {
  const states = {
    'light.zone': {attributes: {friendly_name: 'Den', is_hue_group: true, hue_type: 'zone'}},
    'scene.room': {attributes: {group_name: 'Den', group_type: 'room'}},
  };
  assert.equal(roomLightForScene(states, 'scene.room', hueEntities(Object.keys(states))), null);
});
