import assert from 'node:assert/strict';
import { test } from 'node:test';
import { join } from 'node:path';
import { readJSON, root } from '../src/local.mjs';
import { run } from '../src/compare.mjs';
import { catalog, select, describePair, scoreSelections } from '../src/pair.mjs';
import { matchRequest, parsePairBytes } from '../src/match.mjs';
import { reportHTML } from '../src/report.mjs';

const fx = readJSON(join(root, 'test/changed-values.json'));
const before = fx.base;
const describe = (change) => describePair({ before, after: { ...before, ...change } });
const all = [...catalog(await run())].map(([objectId, pattern], i) => ({
  objectId, pattern, rank: i + 1,
}));

test('pair bytes preserve string content, reject duplicate keys and allow a file BOM', () => {
  const caption = '\ufeff"owner": "a:b", \\\\"{}:中文';
  const after = { ...before, caption };
  const text = JSON.stringify({ before, after });
  const expected = describe({ caption });
  assert.deepEqual(parsePairBytes(Buffer.from(text)), expected);
  assert.deepEqual(parsePairBytes(Buffer.from('\ufeff' + text)), expected);
  const equal = JSON.stringify({ before: { ...before, caption: caption.slice(1) }, after });
  assert.deepEqual(parsePairBytes(Buffer.from(equal)), expected);
  for (const json of [
    text.replace('"after":', '"after":null,"after":'),
    text.replace('"owner":', '"ow\\u006eer":"ignored","owner":'),
    text.replace('"files":', '"files":[],"files":'),
  ]) assert.throws(() => parsePairBytes(Buffer.from(json)), /Duplicate key/);
  assert.throws(() => parsePairBytes(Buffer.from(text + ' '.repeat(128 * 1024))));
});

test('score cards and expected abstentions separately, including misses in both groups', () => {
  const summary = scoreSelections([
    { expected: 'R02', first: 'R08', found: 'R02', hits: 8 },
    { expected: 'R05', first: 'R05', found: 'R05', hits: 1 },
    { expected: 'R12', first: null, found: null, hits: 0 },
    { expected: null, first: 'R04', found: null, hits: 4 },
    { expected: null, first: null, found: null, hits: 0 },
    { expected: null, first: 'R03', found: 'R03', hits: 1 },
  ]);
  assert.deepEqual(summary, {
    questions: 6,
    expectCard: { count: 3, firstCorrect: 1, selectedCorrect: 2 },
    expectAbstention: { count: 3, noHits: 1, abstained: 2 },
  });
});

test('twelve distinct patterns still work when the values, names, owner and key change', () => {
  assert.equal(all.length, 12);
  for (const { change, label } of fx.rows.slice(0, 12)) {
    const expected = all.find((c) => c.objectId === label);
    const pattern = describe(change);
    const hit = select(pattern, [...all].reverse());
    assert.equal(hit.objectId, label);
    assert.equal(hit.rank, expected.rank);
    assert.equal(select(pattern, all.filter((c) => c !== expected)).reason, 'no-supported-pattern');
    assert.equal(select(pattern, [...all, { ...expected, objectId: 'other' }]).reason, 'ambiguous');
    assert.equal(select(pattern, []).reason, 'no-hit');
  }
});

test('unsupported changes stay unresolved, even if the full catalog is present', () => {
  for (const { change } of fx.rows.slice(12, 16)) {
    assert.equal(select(describe(change), all).selected, false);
  }
  for (const text of ['ZKN', 'PQR', 'JPN', 'LKM', 'LONGER']) {
    const pattern = describe({ files: [['p.dat', 'XY'], ['q.dat', text]] });
    assert.equal(select(pattern, all).selected, false);
  }
});

test('a swap remains a swap even when both bodies have equal length or share a prefix', () => {
  for (const [a, b] of [['a', 'b'], ['long', 'x'], ['ab', 'ac'], ['墨', '雪']]) {
    const files = [['left', a], ['right', b]];
    const pattern = describePair({ before: { ...before, files }, after: { ...before, files: [...files].reverse() } });
    assert.equal(select(pattern, all).objectId, 'R05');
  }
});

test('a coincident stream alone cannot explain a renamed file and a changed split', () => {
  const split = { files: [['p.dat', 'XYJ'], ['q.dat', 'KN']] };
  assert.equal(select(describe(split), all).objectId, 'R07');
  split.files[1][0] = 'unrelated.dat';
  assert.equal(select(describe(split), all).selected, false);
});

test('exact caption bytes and file bytes matter independently of query normalization', () => {
  assert.equal(select(describe({ caption: before.caption + ' ' }), all).objectId, 'R08');
  const f = { ...before, caption: 'e\u0301' };
  assert.equal(select(describePair({ before: f, after: { ...f, caption: 'é' } }), all).objectId, 'R08');
  const first = JSON.stringify(describe({}));
  for (const text of ['ridge', 'post-7', 'p.dat', 'Dusk', 'JKN', 'XY']) assert.ok(!first.includes(text));
});

test('reject unsupported identifiers, ambiguous shapes and oversized examples before lookup', () => {
  for (const change of [
    { case: 'R01' }, { action: 'conflict' }, { owner: [] }, { key: '' }, { caption: null },
    { boundary: 'x\r\ny' }, { files: [] }, { files: [['a']] }, { files: Array(9).fill(['x', 'y']) },
    { files: [['\ufeffp.dat', 'XY'], ['q.dat', 'JKN']] },
    { files: [['../p.dat', 'XY']] }, { files: [['q.dat', 'é'.repeat(2049)]] },
    { files: [['q.dat', '\ud800']] },
  ]) assert.throws(() => describe(change));
  assert.throws(() => describePair({ before, after: before, label: 'R01' }));
  const flags = ['--pair', join(root, 'examples/split.json'), '--query', 'test'];
  assert.throws(() => matchRequest([...flags, '--case', 'R07']));
  assert.throws(() => matchRequest([...flags, '--action', 'conflict']));
  assert.throws(() => matchRequest([...flags, '--pair', 'second.json']));
  const saved = ['--pair', join(root, 'examples/split.json'), '--receipt', 'lookup.json'];
  assert.throws(() => matchRequest([...saved, '--report', 'overwrite.json']));
  assert.throws(() => matchRequest([...saved, '--report', 'x.html', '--report', 'y.html']));
});

test('the report cannot claim a winner if two candidates share the input pattern', () => {
  // Renderer fixture only. All 12 actual pack patterns are distinct.
  const answer = readJSON(join(root, 'results/delimiter.selection.json'));
  const card = answer.evidence;
  const hits = [card, { ...card, objectId: 'second-test-object' }];
  const candidates = hits.map(({ objectId }, i) => ({ objectId, rank: i + 1, pattern: answer.pattern }));
  const tied = {
    ...answer, ranking: hits.map((h) => h.case), selected: false,
    evidence: null, reason: 'ambiguous',
  };
  const html = reportHTML(tied, candidates, hits);
  assert.match(html, /Multiple matches/);
  assert.doesNotMatch(html, /row chosen/);
  assert.throws(() => reportHTML({ ...tied, selected: true }, candidates, hits));
  assert.throws(() => reportHTML({ ...tied, receiptVerified: false }, candidates, hits));
});
