import assert from 'node:assert/strict';
import { copyFileSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { sandbox, root, readJSON, mount } from '../src/local.mjs';
import { lookup, checkOutput, matrix, validateRecord } from '../src/proof.mjs';
import { cases } from '../src/cases.mjs';
import { digest } from '../src/compare.mjs';
import './experiment.mjs';
import './figure.mjs';

const w = sandbox();
const here = (x) => join(root, 'pack', x);
try {
  for (const file of ['files.v5', 'policy.json']) copyFileSync(here(file), w.local(file));
  const pin = readJSON(here('pin.json'));
  assert.equal(pin.sha256, digest(readFileSync(w.local('files.v5'))));
  w.call('cli', 'verify', w.local('files.v5'));
  const config = mount(w, pin);
  const submitted = readJSON(here('retrieval.json'));
  assert.equal(submitted.length, cases.length);
  assert.deepEqual(
    readdirSync(here('receipts')).sort(),
    cases.map((f) => f.id + '.json'),
  );
  const objects = {},
    records = {};
  await w.server(config, async (tool) => {
    for (const fact of cases) {
      const saved = submitted.find((row) => row.id === fact.id);
      const bundle = w.local(fact.id + '.json');
      copyFileSync(here('receipts/' + fact.id + '.json'), bundle);
      const out = checkOutput(w, pin, bundle);
      for (const cmd of ['verify', 'cite']) {
        assert.deepEqual(out[cmd], saved[cmd]);
        if (fact.id === 'R07')
          assert.deepEqual(out[cmd], readJSON(here('R07.' + cmd + '.json')));
      }
      const hit = await lookup(tool, fact, pin);
      assert.equal(saved.objectId, hit.objectId);
      assert.equal(saved.query, hit.query);
      assert.equal(saved.match, hit.match);
      assert.equal(saved.receiptId, out.verify.receiptId);
      objects[hit.id] = hit.objectId;
      records[hit.id] = validateRecord(bundle, hit);
      console.log(hit.id, hit.match, 'verified + cited + retrieved');
    }
  });
  const result = matrix(records, objects);
  assert.deepEqual(result, readJSON(here('matrix.json')));
  console.log('All', result.accepted, 'intended pairs matched.');
  console.log(
    'Rejected',
    result.rejected,
    'off-diagonal pairs, including',
    result.sameActionRejected,
    'with the same action.',
  );
} finally {
  w.clean();
}
