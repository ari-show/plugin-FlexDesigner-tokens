'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { checkFile } = require('../../scripts/check-action-pins');

test('checks SHA pins and exact version comments against the tag resolver', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'action-pins-'));
  const file = path.join(dir, 'workflow.yml');
  const sha = 'a'.repeat(40);
  const oldError = console.error;
  console.error = () => {};
  try {
    const check = (line, resolver = () => sha) => {
      fs.writeFileSync(file, `${line}\n`);
      return checkFile(file, resolver);
    };
    assert.equal(check(`- uses: owner/action@${sha} # v1.2.3`), 0);
    assert.equal(check(`  uses: owner/action/subdir@${sha} # v1.2.3`), 0);
    assert.equal(check(`- uses: owner/action@${sha} # v1.2.4`, () => 'b'.repeat(40)), 1);
    assert.equal(check(`- uses: owner/action@${sha}`), 1);
    assert.equal(check('- uses: owner/action@v1.2.3 # v1.2.3'), 1);
    assert.equal(check(`- uses: owner/action@${sha} # v1.2.3 extra`), 1);
    assert.equal(check(`- uses: owner/action@${sha} # v1.2.3`, () => { throw new Error('offline'); }), 1);
    assert.equal(check('- uses: ./local-action'), 0);
  } finally {
    console.error = oldError;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
