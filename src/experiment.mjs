import assert from 'node:assert/strict';
import { baseline, cases } from './cases.mjs';
import { decode, methods, run } from './compare.mjs';

const payloads = ['A', 'BC', 'AB', 'C'];
function* sequences(length) {
  if (!length) {
    yield [];
    return;
  }
  for (const head of payloads) {
    for (const rest of sequences(length - 1)) yield [head, ...rest];
  }
}
// The reference rule reads unencoded fixture strings, without hashes or form parsing.
function oracle(input) {
  if (input.owner !== baseline.owner || input.key !== baseline.key) return 'create';
  if (input.caption !== baseline.caption || input.files.length !== 2) return 'conflict';
  return input.files[0][1] === 'A' && input.files[1][1] === 'BC' ? 'replay' : 'conflict';
}

export async function grid() {
  const before = await decode(baseline);
  const totals = { create: 0, replay: 0, conflict: 0 };
  const changes = {
    owner: ['north', 'south'],
    key: ['create-17', 'create-18'],
    caption: ['Showcase', 'Workshop'],
    boundary: ['Paper-01', 'Paper-02'],
    rename: [false, true],
  };
  const errors = [];
  for (let n = 1; n <= 3; n++)
    for (const sequence of sequences(n))
      for (const owner of changes.owner)
        for (const key of changes.key)
          for (const caption of changes.caption)
            for (const boundary of changes.boundary)
              for (const rename of changes.rename) {
                const files = sequence.map((text, i) => [
                  rename ? 'copy.txt' : ['front.txt', 'side.txt', 'more.txt'][i],
                  text,
                ]);
                const input = { owner, key, caption, boundary, files };
                const expected = oracle(input);
                totals[expected]++;
                const result = methods['Scoped manifest'](before, await decode(input));
                if (result !== expected) errors.push({ input, expected, result });
              }
  return {
    payloads,
    lengths: [1, 2, 3],
    changes,
    totals,
    checked: Object.values(totals).reduce((a, b) => a + b),
    errors,
  };
}
function describe(x) {
  return (
    x.owner +
    ' / ' +
    x.key +
    ' / ' +
    JSON.stringify(x.caption) +
    ' / ' +
    x.files
      .map((f) => f.name + '=' + JSON.stringify(Buffer.from(f.hex, 'hex').toString()))
      .join(', ')
  );
}

export function cards(data) {
  return Object.fromEntries(
    data.rows.map((row) => {
      const lines = [
        '# ' + row.id + ' | ' + row.title,
        '',
        'Expected action: ' + row.expected.toUpperCase() + '. ' + row.lesson,
        '',
        'Test contract: album creation after a successful first write. Each submission key belongs to one authenticated owner. Filenames are cosmetic. Captions and ordered photo bytes, including repeated values, are meaningful.',
        '',
        'Saved: ' + describe(data.before),
        'Next: ' + describe(row.after),
        'Wire body changed: ' +
          (data.before.wire.sha256 === row.after.wire.sha256 ? 'no' : 'yes') +
          '.',
        'Failed shortcuts: ' + (row.misses.join(', ') || 'none') + '.',
        'Reproduce: node scripts/experiment.mjs --check, then inspect results/observations.json for ' +
          row.id +
          '.',
        '',
      ];
      return [row.id.toLowerCase() + '-' + row.slug + '.md', lines.join('\n')];
    }),
  );
}
export async function records() {
  const data = await run();
  assert.equal(data.rows.length, cases.length);
  assert.ok(data.rows.every((row) => row.results['Scoped manifest'] === row.expected));
  const extra = await grid();
  assert.deepEqual(extra.errors, []);
  return { data, extra, notes: cards(data) };
}
