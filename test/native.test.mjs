import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nativePairs } from '../examples/native.mjs';
import { run } from '../src/compare.mjs';
import { bytePatterns, catalog, describePair } from '../src/pair.mjs';
import { relate } from '../src/relate.mjs';

const trials = await nativePairs();
const patterns = catalog(await run());
const byName = Object.fromEntries(trials.map((t) => [t.name, t]));
// Stand-ins for testing the selection rule. The integration test checks the
// actual objects, ranks and byte ranges against a local verified receipt.
const ids = ['R08', 'R07', 'R12', 'R03', 'R04', 'R02', 'R06', 'R01'];
const hits = ids.map((id) => ({
  case: id, objectId: 'fixture-' + id, receiptSpan: { start: 0, end: 64 },
}));
const bytes = (record) => record.files.map(([, body]) => [...body]);

test('native parser preserves the part split, NUL, CRLF and non-text bytes', () => {
  const { before, after } = byName['move-cut'];
  assert.deepEqual(bytes(before), [[0, 255], [128, 13, 10, 254]]);
  assert.deepEqual(bytes(after), [[0, 255, 128], [13, 10, 254]]);
  assert.deepEqual(bytes(before).flat(), bytes(after).flat());
  assert.notEqual(before.boundary, after.boundary);
  assert.deepEqual(bytePatterns({ before, after }).whole.slots, ['resized', 'resized']);
});

test('two different bytes would compare equal if decoded as text', () => {
  const trial = byName['replace-byte'];
  const a = trial.before.files[1][1];
  const b = trial.after.files[1][1];
  assert.notDeepEqual(a, b);
  assert.equal(new TextDecoder().decode(a), new TextDecoder().decode(b));
  assert.deepEqual(bytePatterns(trial).whole, patterns.get('R12'));
  assert.throws(() => describePair({ before: trial.before, after: trial.after }));
});

test('the byte interface rejects text, arrays of numbers and overlong parts', () => {
  for (const bad of ['x', [1, 2], new Uint8Array(4097)]) {
    const trial = structuredClone(byName.resend);
    trial.after.files[0][1] = bad;
    assert.throws(() => bytePatterns(trial));
  }
});

test('a constant boundary requires only the edit card', () => {
  const trial = structuredClone(byName['move-cut']);
  trial.after.boundary = trial.before.boundary;
  const result = relate(trial, patterns, hits);
  assert.equal(result.kind, 'exact');
  assert.deepEqual(result.evidence.map((x) => x.case), ['R07']);
});

test('an ambiguous catalog, repeated hit or reused object cannot form a pair', () => {
  const more = new Map(patterns).set('another', patterns.get('R07'));
  const alias = hits.map((h) => h.case === 'R07' ? { ...h, objectId: hits[5].objectId } : h);
  for (const [catalogue, candidates] of [[more, hits], [patterns, [...hits, hits[1]]], [patterns, alias]]) {
    assert.deepEqual(relate(byName['move-cut'], catalogue, candidates),
      { kind: 'abstain', reason: 'ambiguous', evidence: [] });
  }
});

test('an unusable reference withholds both analogies', () => {
  for (const change of [{ objectId: '' }, { receiptSpan: undefined },
    { receiptSpan: { start: -1, end: 45 } }, { receiptSpan: { start: 9, end: 9 } }]) {
    const broken = hits.map((h) => h.case === 'R02' ? { ...h, ...change } : h);
    assert.deepEqual(relate(byName.retitle, patterns, broken),
      { kind: 'abstain', reason: 'incomplete-reference', evidence: [] });
  }
});

test('a missing whole-pair hit is not permission to split it into two', () => {
  const trial = byName['replace-byte'];
  const fewer = hits.filter((h) => h.case !== 'R12');
  assert.deepEqual(relate(trial, patterns, fewer),
    { kind: 'abstain', reason: 'not-retrieved', evidence: [] });
  const partial = new Map(patterns);
  partial.delete('R12');
  assert.deepEqual(relate(trial, partial, fewer),
    { kind: 'abstain', reason: 'incomplete-catalog', evidence: [] });
});

test('all 256 subsets in reverse order preserve exact precedence and abstentions', () => {
  // R02 and R04 together must never replace a missing whole-pair R12.
  // A reverse needs R05, which is absent even in the full lookup.
  const needed = {
    resend: ['R02'], 'move-cut': ['R02', 'R07'], 'replace-byte': ['R12'],
    duplicate: ['R02', 'R06'], retitle: ['R02', 'R08'],
    reverse: ['R02', 'R05'], 'two-edits': null,
  };
  assert.equal(trials.length, Object.keys(needed).length);
  for (let mask = 0; mask < 1 << hits.length; mask++) {
    const subset = hits.filter((_, i) => mask & (1 << i)).reverse();
    const returned = subset.map((h) => h.case);
    for (const trial of trials) {
      const required = needed[trial.name];
      const ok = required && required.every((id) => returned.includes(id));
      const { kind, evidence } = relate(trial, patterns, subset);
      assert.equal(kind, !ok ? 'abstain' : required.length === 1 ? 'exact' : 'two-analogies');
      assert.deepEqual(evidence.map((x) => x.case), ok ? required : []);
      for (const x of evidence) assert.equal(subset[x.rank - 1].objectId, x.objectId);
    }
  }
});
