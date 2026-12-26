import assert from 'node:assert/strict';
import { constants, copyFileSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { cases } from './cases.mjs';
import { digest, run } from './compare.mjs';
import { cards } from './experiment.mjs';
import { mount, readJSON, root, sandbox } from './local.mjs';
import { binds, checkOutput } from './proof.mjs';

const actions = ['create', 'replay', 'conflict'];
const pack = (name) => join(root, 'pack', name);

export function request(args) {
  const options = Object.fromEntries(
    ['case', 'action', 'receipt', 'query', 'save'].map((name) => [name, { type: 'string' }]),
  );
  const { tokens, values } = parseArgs({ args, options, tokens: true, strict: true });
  assert.equal(tokens.length, Object.keys(values).length, 'Supply each flag once');
  const fact = cases.find(
    (f) => f.id === values.case?.toUpperCase() || f.slug === values.case,
  );
  assert.ok(fact, 'Choose an existing case ID or slug');
  assert.ok(actions.includes(values.action), 'Choose create, replay or conflict');
  assert.equal(Number('query' in values) + Number('receipt' in values), 1);
  if ('query' in values) {
    assert.ok(values.query.trim() && Buffer.byteLength(values.query) <= 512);
    assert.doesNotMatch(values.query, /[\x00-\x1f\x7f]/);
  } else {
    assert.ok(values.receipt.trim());
  }
  if ('save' in values) {
    assert.ok('query' in values && values.save.endsWith('.json'));
  }
  return { ...values, case: fact.id };
}

// Accept only the particular pairing the caller asked us to check. Relevance
// here means "the specified fixture", never an assessment of free-form prose.
export function decide(fact, proposed, observed) {
  assert.ok(actions.includes(proposed));
  const matchesCase = observed === fact.id;
  const matchesAction = proposed === fact.expected;
  const reasons = [];
  if (!matchesCase) reasons.push(observed === null ? 'no-hit' : 'different-card');
  if (!matchesAction) reasons.push('different-action');
  return { accepted: matchesCase && matchesAction, matchesCase, matchesAction, reasons };
}

async function loadCard(tool, pin, receipt, generated) {
  const hits = receipt.queryResult.hits;
  assert.equal(receipt.hitCount, hits.length);
  if (!hits.length) {
    assert.equal(receipt.returned.length, 0);
    return null;
  }
  assert.equal(hits.length, 1, 'Use a single-result receipt');
  const { objectId } = hits[0];
  assert.ok(binds(receipt, objectId));
  const obj = await tool('knolo_get', { imageId: 'uploads', objectId, stateRoot: pin.stateRoot });
  assert.equal(obj.stateRoot, pin.stateRoot);
  assert.equal(obj.objectId, objectId);
  assert.equal(obj.imageId, 'uploads');
  const [source, locator, separator, ...lines] = obj.content.split('\n');
  assert.equal(separator, '');
  assert.match(locator, /^locator: lines \d+-\d+$/);
  // Resolve the observed card by the returned object, never by a filename
  // supplied by the caller or by the case or action they hope to see.
  const fact = cases.find(
    (f) => source === 'source: cards/' + f.id.toLowerCase() + '-' + f.slug + '.md',
  );
  assert.ok(fact, 'Expected a card from this lab');
  const filename = fact.id.toLowerCase() + '-' + fact.slug + '.md';
  const text = lines.join('\n');
  assert.equal(text, generated[filename].trim());
  return {
    case: fact.id,
    source: 'cards/' + filename,
    locator: locator.slice('locator: '.length),
    objectId,
    text,
  };
}

// One disposable, pinned mount. No host configuration, network service or
// dependency on receipt paths in the checked-in retrieval report.
export async function withReviewer(use) {
  const w = sandbox();
  try {
    const pin = readJSON(pack('pin.json'));
    for (const file of ['files.v5', 'policy.json']) copyFileSync(pack(file), w.local(file));
    assert.equal(pin.sha256, digest(readFileSync(w.local('files.v5'))));
    w.call('cli', 'verify', w.local('files.v5'));
    const config = mount(w, pin);
    const data = await run();
    const generated = cards(data);
    let seq = 0;
    return await w.server(config, async (tool) => {
      return use(async (args) => {
        const req = request(args);
        const row = data.rows.find((r) => r.id === req.case);
        assert.equal(row.results['Scoped manifest'], row.expected);
        const file = w.local('review-' + ++seq + '.json');
        let live;
        if (req.query !== undefined) {
          const search = await tool('knolo_search', { query: req.query, limit: 1 });
          assert.equal(search.receipts.length, 1);
          assert.equal(search.receipts[0].imageId, 'uploads');
          live = search.receipts[0].receiptId;
          w.call('cli', 'receipt', 'export', live, '--config', config, '--redact', '--out', file);
        } else {
          const info = statSync(req.receipt);
          assert.ok(info.isFile() && info.size <= 1024 * 1024);
          copyFileSync(req.receipt, file, constants.COPYFILE_EXCL);
        }
        const { verify, cite } = checkOutput(w, pin, file);
        const { receipt } = readJSON(file);
        assert.equal(receipt.receiptId, verify.receiptId);
        assert.equal(receipt.imageId, 'uploads');
        assert.equal(receipt.authorization.decision, 'allow');
        assert.equal(Object.hasOwn(receipt, 'caller'), false);
        if (live) {
          assert.equal(verify.receiptId, live);
          assert.equal(receipt.query, req.query);
        }
        const card = await loadCard(tool, pin, receipt, generated);
        if (req.save !== undefined) copyFileSync(file, req.save, constants.COPYFILE_EXCL);
        return {
          schema: 'upload-replay-review/v1',
          case: row.id,
          proposed: req.action,
          expected: row.expected,
          receiptVerified: true,
          ...decide(row, req.action, card?.case ?? null),
          match: receipt.match,
          receiptId: verify.receiptId,
          integrity: verify.integrity,
          citation: cite,
          evidence: card,
        };
      });
    });
  } finally {
    w.clean();
  }
}
