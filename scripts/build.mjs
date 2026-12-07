/**
 * Single source of truth for the bundle. Used by `npm run build` and by the
 * bundle compatibility test, so both always see the same output.
 *
 * target es2019: older wall tablets still run Home Assistant's legacy
 * frontend; newer syntax would stop the whole module, and every card in it,
 * from loading. esbuild lowers syntax only; newer built-in APIs (for example
 * Object.hasOwn or String.prototype.replaceAll) must be avoided in src/.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve } from 'node:path';
import * as esbuild from 'esbuild';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { version } = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));

export const BUILD_OPTIONS = {
  absWorkingDir: root,
  entryPoints: ['src/index.js'],
  bundle: true,
  format: 'esm',
  target: 'es2019',
  outfile: 'dist/hue-room-cards.js',
  // The HACS asset is distributed independently of the repository.
  banner: { js: '/* Hue Room Cards ' + version + ' */\n/*! SPDX-License-Identifier: Apache-2.0\n' + readFileSync(resolve(root, 'LICENSE'), 'utf8').trimEnd() + '\n*/' },
  logLevel: 'warning',
};

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await esbuild.build(BUILD_OPTIONS);
}
