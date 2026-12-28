import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { test } from 'node:test';
import { root, readJSON } from '../src/local.mjs';
import { nativePairs } from '../examples/native.mjs';
import { catalog } from '../src/pair.mjs';
import { relate } from '../src/relate.mjs';
import { withEvidence } from '../src/review.mjs';

test('a verified eight-hit lookup supports the cited ranks and byte ranges', () => {
  const bundle = readJSON(join(root, 'results', 'delimiter.receipt.json'));
  function run() {
    return execFileSync(process.execPath, [join(root, 'scripts', 'native.mjs'), '--json'],
      { cwd: root, windowsHide: true, timeout: 30000, encoding: 'utf8' });
  }
  const raw = run();
  assert.equal(raw, run(), 'No run-specific boundary in the output');
  const result = JSON.parse(raw);
  assert.equal(result.receiptId, bundle.receipt.receiptId);
  assert.deepEqual(result.pack, bundle.pack);
  assert.equal(result.integrity, 'record-and-replay');
  assert.doesNotMatch(raw, /undici|WebKitFormBoundary|Dawn|Twilight|a\.bin|b\.bin/i);
  assert.deepEqual(result.rows.map((r) =>
    [r.name, r.kind, r.reason ?? r.evidence.map((h) => h.case + '@' + h.rank)]), [
    ['resend', 'exact', ['R02@6']],
    ['move-cut', 'two-analogies', ['R02@6', 'R07@2']],
    ['replace-byte', 'exact', ['R12@3']],
    ['duplicate', 'two-analogies', ['R02@6', 'R06@7']],
    ['retitle', 'two-analogies', ['R02@6', 'R08@1']],
    ['reverse', 'abstain', 'not-retrieved'],
    ['two-edits', 'abstain', 'no-pattern'],
  ]);
  for (const row of result.rows) {
    const roles = { exact: ['whole'], abstain: [], 'two-analogies': ['boundary', 'fields'] };
    assert.deepEqual(row.evidence.map((h) => h.role), roles[row.kind]);
    for (const hit of row.evidence) {
      assert.equal(result.ranking[hit.rank - 1], hit.case);
      assert.deepEqual({ objectId: hit.objectId, ...hit.receiptSpan },
        bundle.receipt.returned[hit.rank - 1]);
    }
  }
});

test('a genuine receipt for only the boundary cannot explain a changed split', async () => {
  const pairs = await nativePairs();
  await withEvidence(async (lookup, data) => {
    const { hits } = await lookup({ receipt: join(root, 'pack', 'receipts', 'R02.json') }, 8);
    assert.deepEqual(hits.map((h) => h.case), ['R02']);
    const db = catalog(data);
    assert.equal(relate(pairs.find((t) => t.name === 'resend'), db, hits).kind, 'exact');
    const split = pairs.find((t) => t.name === 'move-cut');
    assert.deepEqual(relate(split, db, hits),
      { kind: 'abstain', reason: 'not-retrieved', evidence: [] });
  });
});
