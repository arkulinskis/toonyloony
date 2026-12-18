// node tools/3d/bundle.mjs : the parts of three.js listed in three-entry.js -> theme/assets/three-tl.js
// (run `npm install` in tools/3d once; rerun this only when three-entry.js changes).
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const here = path.dirname(fileURLToPath(import.meta.url));
await build({ entryPoints: [path.join(here, 'three-entry.js')], bundle: true, minify: true, format: 'iife', globalName: 'TL_THREE', target: 'es2019',
  outfile: path.join(here, '../../theme/assets/three-tl.js'), legalComments: 'none',
  banner: { js: '/* three.js r171 (MIT, (c) three.js authors) + RoomEnvironment. Built by tools/3d/bundle.mjs. */' },
  footer: { js: 'window.TL_THREE=TL_THREE;' } });
