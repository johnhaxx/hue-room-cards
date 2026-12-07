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

test('glass effect defaults to off, including cleared optional fields', () => {
  for (const value of [undefined, null, '', false]) {
    assert.equal(normalizeConfig({...base,glass_effect:value},'room').glass_effect,false);
  }
  assert.equal(normalizeConfig({...base,glass_effect:true,background_opacity:0},'room').glass_effect,true);
});
test('glass effect rejects non-boolean values', () => {
  for (const value of ['true','false',0,1,[],{}]) {
    assert.throws(()=>normalizeConfig({...base,glass_effect:value},'room'),/glass_effect/);
  }
});

test('scene color opacity inherits the neutral opacity unless explicitly set', () => {
  for (const value of [undefined, null, '']) {
    assert.equal(normalizeConfig({...base,background_opacity:30,scene_color_opacity:value},'room').scene_color_opacity,30);
  }
  for (const value of [0,1,75,100]) {
    assert.equal(normalizeConfig({...base,background_opacity:30,scene_color_opacity:value},'room').scene_color_opacity,value);
  }
  assert.equal(normalizeConfig(base,'room').scene_color_opacity,100);
});
test('scene color opacity rejects invalid values', () => {
  for (const value of [-1,101,75.5,NaN,Infinity,'75',true,false,[],{}]) {
    assert.throws(()=>normalizeConfig({...base,scene_color_opacity:value},'room'),/scene_color_opacity/);
  }
});
