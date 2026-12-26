// Integration tests use only the pinned local packages. Run after pnpm install.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cases } from '../src/cases.mjs';
import { root, sandbox } from '../src/local.mjs';
import { withReviewer } from '../src/review.mjs';

const saved = (id) => join(root, 'pack/receipts/' + id + '.json');
const expected = ['--case', 'R06', '--action', 'conflict'];
function cli(code, ...args) {
  const child = spawnSync(process.execPath, [join(root, 'scripts/review.mjs'), ...args], {
    cwd: root,
    windowsHide: true,
    timeout: 30000,
    encoding: 'utf8',
  });
  assert.equal(child.error, undefined);
  assert.equal(child.status, code, child.stdout + child.stderr);
  assert.equal(child.stderr, '');
  return JSON.parse(child.stdout);
}

test('all twelve checked-in bundles resolve to the exact generated evidence', async () => {
  await withReviewer(async (review) => {
    for (const row of cases) {
      const result = await review([
        '--case', row.id, '--receipt', saved(row.id), '--action', row.expected,
      ]);
      assert.equal(result.receiptVerified, true);
      assert.equal(result.accepted, true);
      assert.equal(result.evidence.case, row.id);
      assert.equal(result.evidence.textSource, 'pinned-knolo-get');
      assert.equal(result.evidence.receiptCoversObject, true);
      assert.deepEqual(result.evidence.receiptSpan, { start: 0, end: result.evidence.objectBytes });
      assert.equal(result.evidence.source, 'cards/' + row.id.toLowerCase() + '-' + row.slug + '.md');
      assert.equal(
        result.evidence.text,
        readFileSync(join(root, result.evidence.source), 'utf8').replaceAll('\r\n', '\n').trim(),
      );
    }
  });
});

test('a correct action with a misplaced citation fails independently of a wrong action', () => {
  const different = cli(2, ...expected, '--receipt', saved('R05'));
  assert.deepEqual(different.reasons, ['different-card']);
  assert.equal(different.matchesAction, true);
  assert.equal(different.evidence.case, 'R05');
  assert.equal(different.receiptVerified, true);
  const action = cli(2, '--case', 'multiplicity', '--action', 'replay', '--receipt', saved('R06'));
  assert.deepEqual(action.reasons, ['different-action']);
  assert.equal(action.matchesCase, true);
  assert.equal(action.expected, 'conflict');
  assert.equal(action.receiptVerified, true);
  const both = cli(2, '--case', 'R06', '--action', 'create', '--receipt', saved('R05'));
  assert.deepEqual(both.reasons, ['different-card', 'different-action']);
});

test('one fresh redacted lookup can be reviewed again without overwriting the file', () => {
  const w = sandbox();
  try {
    const path = w.local('receipt with spaces.json');
    const args = [...expected, '--query', 'third copy added to album', '--save', path];
    const result = cli(0, ...args);
    const first = readFileSync(path);
    assert.equal(result.accepted, true);
    assert.equal(result.evidence.case, 'R06');
    assert.equal(JSON.parse(first).redacted.caller, true);
    assert.equal(first.includes(Buffer.from(w.dir)), false);
    assert.deepEqual(cli(0, ...expected, '--receipt', path), result);
    assert.equal(cli(1, ...args).accepted, false);
    assert.deepEqual(readFileSync(path), first);
  } finally {
    w.clean();
  }
});

test('noncanonical search text reviews the same card and saves the tool’s query', () => {
  const w = sandbox();
  try {
    const path = w.local('normalized.json');
    const result = cli(0, ...expected, '--query', '  third  copy\u3000added\u00a0to album ', '--save', path);
    assert.equal(result.evidence.case, 'R06');
    assert.equal(JSON.parse(readFileSync(path)).receipt.query, 'third copy added to album');
    assert.deepEqual(cli(0, ...expected, '--receipt', path), result);
  } finally {
    w.clean();
  }
});

test('a verified empty result cannot support the action', () => {
  const result = cli(2, ...expected, '--query', 'saturnviolet98353');
  assert.equal(result.receiptVerified, true);
  assert.equal(result.evidence, null);
  assert.equal(result.matchesAction, true);
  assert.deepEqual(result.reasons, ['no-hit']);
});

test('an incomplete review returns an error without echoing paths or file contents', () => {
  const w = sandbox();
  try {
    const file = w.local('not-a-bundle.json');
    writeFileSync(file, '{"description":"only a draft"}');
    const result = cli(1, ...expected, '--receipt', file);
    assert.equal(result.receiptVerified, null);
    assert.equal(result.accepted, false);
    assert.equal(result.stage, 'review');
    assert.equal(JSON.stringify(result).includes('only a draft'), false);
    assert.equal(JSON.stringify(result).includes(file), false);
    assert.equal(cli(1, ...expected).stage, 'arguments');
  } finally {
    w.clean();
  }
});
