import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { digest } from './compare.mjs';
import { readJSON, root } from './local.mjs';
import { cases } from './cases.mjs';

export async function lookup(tool, fact, pin) {
  const result = await tool('knolo_search', { query: fact.query, limit: 1 });
  assert.equal(result.hits.length, 1, 'Missing evidence for ' + fact.id);
  const { objectId, imageId, stateRoot, receiptId, match } = result.hits[0];
  assert.equal(stateRoot, pin.stateRoot);
  const obj = await tool('knolo_get', { imageId, objectId, stateRoot });
  const file = fact.id.toLowerCase() + '-' + fact.slug + '.md';
  const note = readFileSync(join(root, 'cards', file), 'utf8')
    .replaceAll('\r\n', '\n')
    .trim();
  const split = obj.content.indexOf('\n\n');
  assert.ok(obj.content.startsWith('source: cards/' + file + '\n'));
  assert.equal(obj.content.slice(split + 2), note);
  assert.equal(obj.objectId, objectId);
  return { id: fact.id, query: fact.query, objectId, receiptId, match };
}

export function checkOutput(w, pin, bundle) {
  const verify = JSON.parse(
    w.call('cli', 'receipt', 'verify', bundle, '--pack', w.local('files.v5')),
  );
  const cite = JSON.parse(
    w.call('cli', 'receipt', 'cite', bundle, '--pack', w.local('files.v5')),
  );
  assert.equal(verify.ok, true);
  assert.equal(verify.integrity, 'record-and-replay');
  assert.equal(verify.redactedCaller, true);
  assert.equal(verify.decision, 'allow');
  assert.equal(verify.byteSha256, pin.sha256);
  assert.equal(verify.stateRoot, pin.stateRoot);
  assert.equal(cite.pack.byteSha256, pin.sha256);
  assert.equal(cite.pack.stateRoot, pin.stateRoot);
  assert.equal(cite.bundleSha256, 'sha256-' + digest(readFileSync(bundle)));
  return { verify, cite };
}

// Bind a verified lookup to one expected case. The expected ID is supplied
// by the test, never inferred from the receipt being checked.
export function binds(record, objectId) {
  const hits = record.queryResult.hits;
  return (
    hits.length === 1 &&
    hits[0].objectId === objectId &&
    record.returned.length === 1 &&
    record.returned[0].objectId === objectId &&
    record.authorization.allowedHits.some((hit) => hit.objectId === objectId)
  );
}

export function matrix(records, objects) {
  const expected = cases.map((row) => row.id);
  const result = {
    order: expected,
    rows: {},
    accepted: 0,
    rejected: 0,
    sameActionRejected: 0,
  };
  for (const row of cases) {
    const bits = [];
    for (const column of cases) {
      const match = binds(records[column.id], objects[row.id]);
      assert.equal(match, row.id === column.id);
      if (match) result.accepted++;
      else {
        result.rejected++;
        if (row.expected === column.expected) result.sameActionRejected++;
      }
      bits.push(match ? 1 : 0);
    }
    result.rows[row.id] = bits;
  }
  return result;
}

export function validateRecord(bundle, hit) {
  const { receipt: r } = readJSON(bundle);
  assert.equal(r.query, hit.query);
  assert.equal(r.hitCount, 1);
  assert.equal(r.authorization.decision, 'allow');
  assert.equal(r.match, hit.match);
  assert.equal(r.imageId, 'uploads');
  assert.ok(binds(r, hit.objectId));
  assert.ok(!Object.hasOwn(r, 'caller'));
  return r;
}
