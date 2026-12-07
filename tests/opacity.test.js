import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig } from '../src/config.js';

const base = {entity:'light.example'};

test('background opacity defaults to the original appearance', () => {
  for (const value of [undefined, null, '']) {
    assert.equal(normalizeConfig({...base,background_opacity:value},'room').background_opacity,100);
  }
  assert.equal(normalizeConfig(base,'room').background_opacity,100);
});
test('background opacity accepts the full percentage range including zero', () => {
  for (const value of [0,1,35,50,99,100]) {
    assert.equal(normalizeConfig({...base,background_opacity:value},'room').background_opacity,value);
  }
});
test('background opacity rejects invalid percentages and types', () => {
  for (const value of [-1,101,35.5,NaN,Infinity,'35',true,false,[],{}]) {
    assert.throws(()=>normalizeConfig({...base,background_opacity:value},'room'),/background_opacity/);
  }
});
