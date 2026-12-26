import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { assemble } from '../src/assemble.mjs';
import { sandbox, mount, root, writeJSON, readJSON } from '../src/local.mjs';
import { lookup, checkOutput, matrix, validateRecord } from '../src/proof.mjs';
import { cases } from '../src/cases.mjs';
const w = sandbox();
const release = path.join(root, 'pack');
const write = process.argv.includes('--write');
try {
  const pin = await assemble(w);
  console.log('Rebuilt', pin);
  if (!write) {
    assert.deepEqual(readJSON(path.join(release, 'pin.json')), pin);
    for (const file of ['files.v5', 'policy.json'])
      assert.deepEqual(readFileSync(path.join(release, file)), readFileSync(w.local(file)));
    console.log('Exact match with the distributed image and policy.');
  } else {
    if (existsSync(release))
      throw new Error('Choose a clean output location before issuing fresh receipts.');
    const config = mount(w, pin);
    const objects = {},
      records = {},
      report = [];
    await w.server(config, async (tool) => {
      for (const fact of cases) {
        const hit = await lookup(tool, fact, pin);
        const bundle = w.local(fact.id + '.json');
        w.call(
          'cli',
          'receipt',
          'export',
          hit.receiptId,
          '--config',
          config,
          '--redact',
          '--out',
          bundle,
        );
        const { verify, cite } = checkOutput(w, pin, bundle);
        assert.equal(verify.receiptId, hit.receiptId);
        assert.ok(!readFileSync(bundle, 'utf8').includes(w.dir));
        records[fact.id] = validateRecord(bundle, hit);
        objects[fact.id] = hit.objectId;
        report.push({ ...hit, verify, cite });
        console.log(fact.id, hit.match, verify.integrity);
      }
    });
    const grid = matrix(records, objects);
    mkdirSync(path.join(release, 'receipts'), { recursive: true });
    for (const file of ['files.v5', 'policy.json'])
      copyFileSync(w.local(file), path.join(release, file));
    for (const row of report)
      copyFileSync(
        w.local(row.id + '.json'),
        path.join(release, 'receipts', row.id + '.json'),
      );
    writeJSON(path.join(release, 'pin.json'), pin);
    writeJSON(path.join(release, 'retrieval.json'), report);
    writeJSON(path.join(release, 'matrix.json'), grid);
    const demo = report.find((row) => row.id === 'R07');
    for (const command of ['verify', 'cite']) {
      const text = w.call(
        'cli',
        'receipt',
        command,
        w.local('R07.json'),
        '--pack',
        w.local('files.v5'),
      );
      assert.deepEqual(JSON.parse(text), demo[command]);
      writeFileSync(path.join(release, 'R07.' + command + '.json'), text + '\n');
    }
    console.log(
      'Accepted',
      grid.accepted,
      'rejected',
      grid.rejected,
      'including',
      grid.sameActionRejected,
      'same-action swaps.',
    );
  }
} finally {
  w.clean();
}
