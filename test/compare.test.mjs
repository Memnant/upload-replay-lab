import { test } from 'node:test';
import assert from 'node:assert/strict';
import { baseline, cases } from '../src/cases.mjs';
import { decode, encode, run, manifest } from '../src/compare.mjs';
import { grid, cards } from '../src/experiment.mjs';

const data = await run();
const original = data.before;
const row = (id) => data.rows.find((r) => r.id === id);
for (const fact of cases) {
  test(fact.id + ' ' + fact.title, () => {
    const observed = row(fact.id);
    const input = { ...baseline, ...fact.change };
    assert.equal(observed.results['Scoped manifest'], fact.expected);
    assert.deepEqual(
      observed.after.files.map((f) => [f.name, Buffer.from(f.hex, 'hex').toString()]),
      input.files,
    );
    assert.equal(observed.after.caption, input.caption);
    assert.equal(observed.after.wire.body, encode(input).toString());
  });
}
test('Only the delimiter differs in R02', () => {
  assert.notEqual(row('R02').after.wire.sha256, original.wire.sha256);
  assert.equal(
    row('R02').after.wire.body.replaceAll('Paper-02', 'Paper-01'),
    original.wire.body,
  );
  assert.deepEqual(manifest(original), manifest(row('R02').after));
});
test('R04 changes one byte and keeps both file sizes', () => {
  const a = Buffer.from(original.wire.body),
    b = Buffer.from(row('R04').after.wire.body);
  assert.equal(a.length, b.length);
  assert.equal(a.filter((v, i) => b[i] !== v).length, 1);
  assert.equal(row('R04').results['Name and size'], 'replay');
});
test('R05 and R06 separate order from multiplicity', () => {
  assert.equal(row('R05').results['Sorted list'], 'replay');
  assert.equal(row('R06').results['Sorted list'], 'conflict');
  assert.equal(row('R06').results['Distinct set'], 'replay');
});
test('R07 loses a file boundary if bytes are joined first', () => {
  const flat = (x) => x.files.map((f) => f.hex).join('');
  assert.equal(flat(original), flat(row('R07').after));
  assert.notDeepEqual(manifest(original), manifest(row('R07').after));
});
test('R09 and R10 have identical bodies, different business scopes', () => {
  for (const id of ['R09', 'R10']) assert.deepEqual(row(id).after.wire, original.wire);
  assert.equal(row('R09').results['Ignore key'], 'replay');
  assert.equal(row('R10').results['Ignore owner'], 'replay');
});
test('The parser preserves binary data, spaces, empty parts and UTF-8 captions', async () => {
  const files = [
    ['a.bin', Buffer.from([0, 1, 255, 13, 10, 0])],
    ['empty.bin', Buffer.alloc(0)],
  ];
  const caption = '  相册 #1  ';
  const x = await decode({ ...baseline, caption, files });
  assert.equal(x.caption, caption);
  assert.deepEqual(
    x.files.map((f) => f.hex),
    ['0001ff0d0a00', ''],
  );
});
test('The positive control passes and every shortcut has a counterexample', () => {
  assert.deepEqual(row('R01').misses, []);
  assert.equal(data.scores.length, 11);
  assert.deepEqual(
    data.scores.filter((x) => !x.failed.length).map((x) => x.method),
    ['Scoped manifest'],
  );
  assert.equal(new Set(Object.keys(cards(data))).size, 12);
});
test('Exhaustive bounded input grid vs an independent string oracle', async () => {
  const result = await grid();
  assert.equal(result.checked, 2688);
  assert.deepEqual(result.totals, { create: 2016, conflict: 668, replay: 4 });
  assert.deepEqual(result.errors, []);
});
