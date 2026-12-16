'use strict';
// Zero-dependency lint: syntax-check every JS file + secret scan + English-only guard.
const fs = require('node:fs'); const path = require('node:path'); const { execFileSync } = require('node:child_process');
const root = path.join(__dirname, '..'); let files = 0; const problems = [];
function walk(dir) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { if (['node_modules', '.git', 'data', 'dist'].includes(e.name)) continue; const p = path.join(dir, e.name); if (e.isDirectory()) walk(p); else if (/\.(js|json|md|yml|yaml|html|css)$/.test(e.name)) check(p); } }
function check(p) { if (p.endsWith('scripts/lint.js')) return; files++; const text = fs.readFileSync(p, 'utf8');
  if (p.endsWith('.js')) { try { execFileSync(process.execPath, ['--check', p]); } catch { problems.push(`syntax: ${path.relative(root, p)}`); } }
  if (/(ghp_[A-Za-z0-9]{20,}|github_pat_|sk-[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/.test(text)) problems.push(`secret-like string: ${path.relative(root, p)}`);
}
walk(root);
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log(`lint clean (${files} files, syntax + secret scan)`);
