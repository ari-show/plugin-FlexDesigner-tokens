#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

function checkFile(file, resolveTag) {
  let errors = 0;
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  for (const [index, line] of lines.entries()) {
    const match = line.match(/^\s*(?:-\s*)?uses:\s*([\w.-]+\/[\w.-]+)(?:\/[\w./-]+)?@([^\s#]+)(?:\s+#\s*(\S+))?\s*$/);
    if (!match) {
      if (/^\s*(?:-\s*)?uses:\s*[\w.-]+\/[\w.-]+(?:\/[^@\s]+)?@/.test(line)) {
        console.error(`${file}:${index + 1}: unsupported GitHub Actions reference or comment`);
        errors++;
      }
      continue;
    }
    const [, repo, sha, version] = match;
    const location = `${file}:${index + 1}`;
    if (!/^[a-f0-9]{40}$/.test(sha) || !/^v\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/.test(version || '')) {
      console.error(`${location}: ${repo} must use a full commit SHA and an exact version comment (for example, # v1.2.3)`);
      errors++;
      continue;
    }
    try {
      const expected = resolveTag(repo, version);
      if (sha !== expected) {
        console.error(`${location}: ${repo}@${version} resolves to ${expected}, but the workflow pins ${sha}`);
        errors++;
      }
    } catch (error) {
      console.error(`${location}: could not verify ${repo}@${version}: ${error.message}`);
      errors++;
    }
  }
  return errors;
}

function resolveTag(repo, version) {
  const ref = `refs/tags/${version}`;
  const output = execFileSync('git', ['ls-remote', '--', `https://github.com/${repo}.git`, ref, `${ref}^{}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000 });
  const refs = new Map(output.trim().split('\n').filter(Boolean).map(line => line.split(/\s+/).reverse()));
  const commit = refs.get(`${ref}^{}`) || refs.get(ref);
  if (!commit) throw new Error('tag not found');
  return commit;
}

if (require.main === module) {
  const directory = '.github/workflows';
  const files = fs.readdirSync(directory).filter(file => /\.ya?ml$/.test(file)).map(file => path.join(directory, file));
  const cache = new Map();
  const resolveCached = (repo, version) => {
    const key = `${repo}@${version}`;
    if (!cache.has(key)) cache.set(key, resolveTag(repo, version));
    return cache.get(key);
  };
  const errors = files.reduce((total, file) => total + checkFile(file, resolveCached), 0);
  if (errors) process.exitCode = 1;
  else console.log('GitHub Actions pins match their version tags.');
}

module.exports = { checkFile };
