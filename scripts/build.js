'use strict';
// Build = assemble a distributable dist/ (server + public + docs) and verify entry points.
const fs = require('node:fs'); const path = require('node:path');
const root = path.join(__dirname, '..'); const dist = path.join(root, 'dist');
fs.rmSync(dist, { recursive: true, force: true }); fs.mkdirSync(dist, { recursive: true });
for (const item of ['src', 'public', 'docs', 'assets', 'package.json', 'README.md', 'LICENSE', 'Dockerfile', 'docker-compose.yml']) {
  const from = path.join(root, item); if (!fs.existsSync(from)) continue;
  fs.cpSync(from, path.join(dist, item), { recursive: true });
}
for (const required of ['src/cli.js', 'src/server.js', 'public/index.html', 'public/app.js']) {
  if (!fs.existsSync(path.join(dist, required))) { console.error(`missing ${required}`); process.exit(1); }
}
console.log('build ok -> dist/');
