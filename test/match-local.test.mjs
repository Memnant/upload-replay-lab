import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { mount, readJSON, root, sandbox, writeJSON } from '../src/local.mjs';
const ask = 'After re-encoding, the delimiter changed but each file is identical.';
const example = (name) => ['--pair', join(root, 'examples', name + '.json')];
function call(script, code, ...args) {
  const child = spawnSync(process.execPath, [join(root, 'scripts', script + '.mjs'), ...args], {
    cwd: root, windowsHide: true, timeout: 30000, encoding: 'utf8',
  });
  assert.equal(child.error, undefined);
  assert.equal(child.status, code, child.stdout + child.stderr);
  assert.equal(child.stderr, '');
  return JSON.parse(child.stdout);
}

test('the checked-in eight-hit receipt reproduces the full selection and citation', () => {
  const response = call('match', 0, ...example('delimiter'), '--receipt',
    join(root, 'results/delimiter.receipt.json'));
  const saved = JSON.parse(readFileSync(join(root, 'results/delimiter.selection.json')));
  assert.deepEqual(response, saved);
  assert.equal(response.ranking.length, 8);
  assert.equal(response.rank, 6);
  assert.equal(response.evidence.receiptCoversObject, true);
  assert.equal(response.evidence.textSource, 'pinned-knolo-get');
  assert.deepEqual(response.evidence.receiptSpan, { start: 0, end: response.evidence.objectBytes });
});

test('a BOM is allowed but broken UTF-8 cannot collapse two distinct values into an exact retry', () => {
  const tmp = sandbox();
  try {
    const path = tmp.local('sample.json');
    const args = ['--pair', path, '--receipt', join(root, 'pack/receipts/R01.json')];
    const { before } = readJSON(join(root, 'examples/delimiter.json'));
    writeFileSync(path, '\ufeff' + JSON.stringify({ before, after: before }));
    assert.equal(call('match', 0, ...args).evidence.case, 'R01');
    for (const field of ['caption', 'file']) {
      const example = structuredClone(before);
      if (field === 'caption') example.caption = '!';
      else example.files[1][1] = '!';
      const bad = Buffer.from(JSON.stringify({ before: example, after: example }));
      bad[bad.indexOf(33)] = 0xfe;
      bad[bad.lastIndexOf(33)] = 0xff;
      writeFileSync(path, bad);
      const failed = call('match', 1, ...args);
      assert.equal(failed.stage, 'input');
      assert.equal(failed.receiptVerified, null);
      assert.equal(failed.selected, false);
    }
  } finally {
    tmp.clean();
  }
});

test('a genuine short search receipt identifies a card without claiming it returned the full text', async () => {
  const tmp = sandbox();
  try {
    for (const file of ['files.v5', 'policy.json'])
      copyFileSync(join(root, 'pack', file), tmp.local(file));
    const cfg = mount(tmp, readJSON(join(root, 'pack/pin.json')));
    writeJSON(cfg, { ...readJSON(cfg), maxExcerptBytes: 64 });
    const path = tmp.local('short.json');
    const sixth = await tmp.server(cfg, async (tool) => {
      const search = await tool('knolo_search', { query: ask, limit: 8 });
      tmp.call('cli', 'receipt', 'export', search.receipts[0].receiptId,
        '--config', cfg, '--redact', '--out', path);
      return search.hits[5];
    });
    const result = call('match', 0, ...example('delimiter'), '--receipt', path);
    const card = result.evidence;
    const raw = Buffer.from('source: ' + card.source + '\nlocator: ' + card.locator + '\n\n' + card.text);
    assert.equal(result.receiptVerified, true);
    assert.equal(result.rank, 6);
    assert.equal(card.case, 'R02');
    assert.equal(card.objectId, sixth.objectId);
    assert.equal(card.textSource, 'pinned-knolo-get');
    assert.deepEqual(card.receiptSpan, { start: 0, end: 64 });
    assert.equal(card.receiptCoversObject, false);
    assert.equal(card.objectBytes, raw.length);
    assert.ok(raw.length > 64);
    assert.deepEqual(Buffer.from(sixth.excerpt), raw.subarray(0, 64));
  } finally {
    tmp.clean();
  }
});

test('select the sixth returned card, persist the verified lookup and replay it locally', () => {
  const tmp = sandbox();
  try {
    const path = tmp.local('candidates.json');
    const args = [...example('delimiter'), '--query', ask, '--save', path];
    const hit = call('match', 0, ...args);
    assert.equal(hit.evidence.case, 'R02');
    assert.equal(hit.rank, 6);
    assert.notEqual(hit.ranking[0], 'R02');
    const raw = readFileSync(path);
    const bundle = JSON.parse(raw);
    assert.equal(bundle.receipt.query, ask);
    assert.equal(bundle.redacted.caller, true);
    assert.equal(bundle.receipt.receiptId, hit.receiptId);
    assert.equal(bundle.receipt.queryResult.hits[hit.rank - 1].objectId, hit.objectId);
    assert.equal(hit.objectId, hit.evidence.objectId);
    assert.deepEqual(call('match', 0, ...example('delimiter'), '--receipt', path), hit);
    const strict = call('review', 1, '--case', 'R02', '--action', 'replay', '--receipt', path);
    assert.equal(strict.receiptVerified, null);
    assert.equal(call('match', 1, ...args).selected, false);
    assert.deepEqual(readFileSync(path), raw);
  } finally {
    tmp.clean();
  }
});

test('same wording with a new third file cannot borrow evidence for a repeated photo', () => {
  const q = ['--query', 'The upload ends with two copies of the second file.'];
  const hit = call('match', 0, ...example('extra-copy'), ...q);
  assert.equal(hit.evidence.case, 'R06');
  const miss = call('match', 2, ...example('new-photo'), ...q);
  assert.equal(miss.receiptVerified, true);
  assert.equal(miss.evidence, null);
  assert.equal(miss.reason, 'no-supported-pattern');
  assert.deepEqual(miss.ranking, hit.ranking);
});

test('no hit, unrelated single hit and input failure have distinct outcomes', () => {
  const empty = call('match', 2, ...example('delimiter'), '--query', 'saturnviolet98353');
  assert.equal(empty.reason, 'no-hit');
  const wrong = call('match', 2, ...example('delimiter'), '--receipt', join(root,'pack/receipts/R06.json'));
  assert.equal(wrong.reason, 'no-supported-pattern');
  assert.equal(wrong.receiptVerified, true);
  const failed = call('match', 1, '--pair', 'private-name-that-does-not-exist', '--query', 'must-not-appear');
  assert.equal(failed.receiptVerified, null);
  assert.doesNotMatch(JSON.stringify(failed), /private-name|must-not-appear/);
});
