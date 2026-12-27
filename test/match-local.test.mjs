import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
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
    const report = tmp.local('brief.html');
    const result = call('match', 0, ...example('delimiter'), '--receipt', path, '--report', report);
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
    const html = readFileSync(report, 'utf8');
    assert.ok(html.includes(`Recorded excerpt [0, 64) of ${raw.length} bytes · partial span`));
    assert.ok(html.includes('Lesson read separately'));
    assert.ok(!html.includes(ask));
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

test('a saved lookup yields the same report when every literal in the pair changes', () => {
  const tmp = sandbox();
  try {
    const file = tmp.local('other-pair.json');
    const before = {
      owner: 'other-owner', key: 'another-key', caption: 'Late snow <on the ridge>',
      boundary: 'first-marker', files: [['x.new', 'white'], ['y.new', 'bark']],
    };
    writeJSON(file, { before, after: { ...before, boundary: 'second-marker' } });
    const receipt = join(root, 'results/delimiter.receipt.json');
    const out = tmp.local('local-view.html');
    const args = ['--pair', file, '--receipt', receipt, '--report', out];
    const answer = call('match', 0, ...args);
    assert.deepEqual(answer, readJSON(join(root, 'results/delimiter.selection.json')));
    const html = readFileSync(out, 'utf8');
    assert.equal(html, readFileSync(join(root, 'results/delimiter.html'), 'utf8'));
    assert.ok(html.includes(answer.citation.bundleSha256));
    assert.ok(html.includes(answer.objectId));
    assert.equal(html.match(/<details class="row\b/g).length, 8);
    assert.equal(html.match(/<details class="row chosen"/g).length, 1);
    assert.match(html, /R08 changes the <strong>caption<\/strong>.*<strong>boundary<\/strong>/);
    assert.doesNotMatch(html, /<script|<iframe|<link\b|https?:|other-owner|another-key|Late snow|first-marker|second-marker|x\.new|y\.new/i);
    assert.ok(!html.includes(file) && !html.includes(readJSON(receipt).receipt.query));
    assert.equal(call('match', 1, ...args).stage, 'report');
    assert.equal(readFileSync(out, 'utf8'), html);
  } finally {
    tmp.clean();
  }
});

test('reports distinguish an empty search from a rejected set and require verified output', () => {
  const tmp = sandbox();
  try {
    const empty = tmp.local('empty.json');
    const report = tmp.local('no-hits.html');
    const args = example('new-photo');
    const none = call('match', 2, ...args, '--query', 'emptycase94128', '--save', empty);
    assert.equal(none.reason, 'no-hit');
    call('match', 2, ...args, '--receipt', empty, '--report', report);
    const html = readFileSync(report, 'utf8');
    assert.match(html, /No cards returned/);
    assert.doesNotMatch(html, /emptycase94128|<details class="row/);
    const different = tmp.local('different.html');
    const fixed = join(root, 'results/delimiter.receipt.json');
    const miss = call('match', 2, ...args, '--receipt', fixed, '--report', different);
    assert.equal(miss.reason, 'no-supported-pattern');
    const rejected = readFileSync(different, 'utf8');
    assert.match(rejected, /No matching card/);
    assert.doesNotMatch(rejected, /row chosen/);
    assert.equal(rejected.match(/<details class="row"/g).length, 8);
    const untouched = tmp.local('never.html');
    writeFileSync(empty, '{');
    assert.equal(call('match', 1, ...args, '--receipt', empty, '--report', untouched).stage, 'lookup');
    assert.equal(call('match', 1, ...args, '--query', 'test', '--report', untouched).stage, 'input');
    assert.equal(existsSync(untouched), false);
  } finally {
    tmp.clean();
  }
});
