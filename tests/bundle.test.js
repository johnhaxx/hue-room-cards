/**
 * B5: the bundle must load on browsers served by Home Assistant's legacy
 * frontend. Builds in memory with the release options and checks the output.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as esbuild from 'esbuild';
import { parse } from 'acorn';
import { BUILD_OPTIONS } from '../scripts/build.mjs';

const result = await esbuild.build({ ...BUILD_OPTIONS, write: false });
const code = result.outputFiles[0].text;

test('bundle parses as ECMAScript 2019', () => {
  assert.doesNotThrow(() => parse(code, { ecmaVersion: 2019, sourceType: 'module' }));
});

test('bundle avoids built-ins newer than its syntax target', () => {
  for (const api of ['Object.hasOwn', '.replaceAll(', '.at(', 'structuredClone', '.findLast(', 'Array.prototype.at']) {
    assert.equal(code.includes(api), false, api);
  }
});

test('styles avoid the inset shorthand, which older browsers ignore', () => {
  assert.equal(/[\s;{]inset\s*:/.test(code), false);
});

test('build is self-contained and carries the package version', () => {
  const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.ok(code.startsWith('/* Hue Room Cards ' + version + ' */'));
  assert.equal(/^\s*import\s/m.test(code), false, 'no unresolved imports');
});

test('standalone release asset includes the full project license', () => {
  const license = readFileSync(new URL('../LICENSE', import.meta.url), 'utf8').trimEnd();
  assert.ok(code.includes('SPDX-License-Identifier: Apache-2.0'));
  assert.ok(code.includes(license));
});

test('tracked distribution matches the release build', () => {
  assert.equal(readFileSync(new URL('../dist/hue-room-cards.js', import.meta.url),'utf8'),code);
});
