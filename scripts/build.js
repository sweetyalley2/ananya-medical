'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const STATIC_ASSETS = ['index.html', 'styles.css', 'store.js', 'globe.js', 'app.js'];

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

for (const file of STATIC_ASSETS) {
  fs.copyFileSync(path.join(ROOT, file), path.join(DIST, file));
}

console.log(`Built ${STATIC_ASSETS.length} static assets into dist/`);
