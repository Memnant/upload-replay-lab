import { records } from '../src/experiment.mjs';
import { mkdirSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const home = fileURLToPath(new URL('../', import.meta.url));
const write = process.argv.includes('--write');
const { data, extra, notes } = await records();
const json = (x) => JSON.stringify(x, null, 2) + '\n';
function output(name, body) {
  const target = join(home, name);
  if (write) writeFileSync(target, body);
  else
    assert.equal(
      readFileSync(target, 'utf8').replaceAll('\r\n', '\n'),
      body,
      'Drift in ' + name,
    );
}
if (write)
  for (const dir of ['results', 'cards']) mkdirSync(join(home, dir), { recursive: true });
output('results/observations.json', json(data));
output('results/grid.json', json(extra));
for (const [name, source] of Object.entries(notes)) output('cards/' + name, source);
assert.deepEqual(readdirSync(join(home, 'cards')).sort(), Object.keys(notes).sort());
console.log(
  (write ? 'Wrote' : 'Matched') +
    ' ' +
    data.rows.length +
    ' pairs, ' +
    data.scores.length +
    ' methods, ' +
    extra.checked +
    ' generated follow-ups.',
);
console.log(extra.totals);
