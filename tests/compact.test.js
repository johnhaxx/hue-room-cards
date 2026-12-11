import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig } from '../src/config.js';
import { cardConfigForm } from '../src/card-editor.js';

const base = { entity: 'light.example' };

test('compact mode is opt-in and accepts cleared optional values', () => {
  for (const value of [undefined, null, '', false, true]) {
    assert.equal(normalizeConfig({ ...base, compact_mode: value }, 'room').compact_mode, value === true);
  }
  for (const value of ['true', 'false', 0, 1, [], {}]) {
    assert.throws(() => normalizeConfig({ ...base, compact_mode: value }, 'room'), /compact_mode/);
  }
});

test('compact mode is a room-only native boolean editor option', () => {
  const fields = schema => schema.flatMap(field => field.schema ? fields(field.schema) : [field]);
  const form = cardConfigForm('room');
  const field = fields(form.schema).find(field => field.name === 'compact_mode');
  assert.equal(field.default, false);
  assert.deepEqual(field.selector, { boolean: {} });
  assert.equal(form.computeLabel(field), 'Compact mode');
  assert.match(form.computeHelper(field), /Tablet layout takes precedence/);
  for (const kind of ['grid', 'scene']) {
    assert.ok(!fields(cardConfigForm(kind).schema).some(field => field.name === 'compact_mode'));
  }
});
