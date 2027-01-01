'use strict';

const fs = require('node:fs');
const { execFileSync } = require('node:child_process');

const files = ['package.json', 'package-lock.json', 'com.arishow.aitokens.plugin/manifest.json'];
const documents = files.map((file) => JSON.parse(fs.readFileSync(file, 'utf8')));
const parseVersion = (value) => {
  const match = /^(?:v)?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.exec(value);
  return match ? match.slice(1).map(Number) : null;
};
const current = documents.map((document) => parseVersion(document.version));
if (current.some((version) => !version)) throw new Error('Expected stable X.Y.Z versions in all version files');
const tags = execFileSync('git', ['tag', '--list', 'v*'], { encoding: 'utf8' })
  .split('\n').map(parseVersion).filter(Boolean);
const versions = [...current, ...tags];
versions.sort((a, b) => b[0] - a[0] || b[1] - a[1] || b[2] - a[2]);
const [major, minor, patch] = versions[0];
const next = `${major}.${minor}.${patch + 1}`;
for (let i = 0; i < files.length; i++) {
  const file = files[i];
  const original = fs.readFileSync(file, 'utf8');
  // Preserve formatting and avoid changing nested dependency or SDK versions.
  const updated = original.replace(/("version"\s*:\s*")[^"]+("\s*,)/, `$1${next}$2`);
  if (updated === original) throw new Error(`Could not update version in ${file}`);
  if (file === 'package-lock.json') {
    const root = JSON.parse(updated);
    if (!root.packages || !root.packages['']) throw new Error('Missing root package in lockfile');
    root.packages[''].version = next;
    fs.writeFileSync(file, `${JSON.stringify(root, null, 2)}\n`);
  } else {
    fs.writeFileSync(file, updated);
  }
}
console.log(`Updated version to ${next}`);
