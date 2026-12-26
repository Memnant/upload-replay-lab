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

export function queryText(raw) {
  assert.ok(raw?.isWellFormed() && Buffer.byteLength(raw) <= 512);
  assert.doesNotMatch(raw, /[\x00-\x1f\x7f]/);
  // Match normalizeQuery in the pinned @knolo/tools before comparing the receipt.
  const query = raw.normalize('NFKC').trim().replace(/\s+/gu, ' ');
  assert.ok(query && Buffer.byteLength(query) <= 512);
  return query;
}

export function lookupArgs(args, fields) {
  const options = Object.fromEntries(
    [...fields, 'receipt', 'query', 'save'].map((name) => [name, { type: 'string' }]),
  );
  const { tokens, values } = parseArgs({ args, options, tokens: true, strict: true });
  assert.equal(tokens.length, Object.keys(values).length, 'Supply each flag once');
  assert.equal(Number('query' in values) + Number('receipt' in values), 1);
  if ('query' in values) {
    values.query = queryText(values.query);
  } else {
    assert.ok(values.receipt.trim());
  }
  if ('save' in values) {
    assert.ok('query' in values && values.save.endsWith('.json'));
  }
  return values;
}

export function request(args) {
  const values = lookupArgs(args, ['case', 'action']);
  const fact = cases.find(
    (f) => f.id === values.case?.toUpperCase() || f.slug === values.case,
  );
  assert.ok(fact, 'Choose an existing case ID or slug');
  assert.ok(actions.includes(values.action), 'Choose create, replay or conflict');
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

// Receipt offsets are UTF-8 byte offsets in the original Knolo object,
// including the source and locator. The portable receipt stores no excerpt text.
export function checkExcerpt(obj, span, hit) {
  assert.equal(obj.objectId, span.objectId);
  assert.ok(obj.content.isWellFormed());
  const bytes = Buffer.from(obj.content);
  assert.equal(obj.start, 0);
  assert.equal(obj.end, bytes.length);
  const { start, end } = span;
  assert.ok(Number.isSafeInteger(start) && Number.isSafeInteger(end));
  assert.ok(start >= 0 && start < end && end <= bytes.length);
  const excerpt = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
    .decode(bytes.subarray(start, end));
  if (hit) {
    assert.equal(hit.objectId, obj.objectId);
    assert.equal(hit.start, start);
    assert.equal(hit.end, end);
    assert.equal(hit.excerpt, excerpt);
  }
  return {
    receiptSpan: { start, end },
    objectBytes: bytes.length,
    receiptCoversObject: start === 0 && end === bytes.length,
    textSource: 'pinned-knolo-get',
  };
}

async function loadCard(tool, pin, span, generated, hit) {
  const { objectId } = span;
  const obj = await tool('knolo_get', { imageId: 'uploads', objectId, stateRoot: pin.stateRoot });
  assert.equal(obj.stateRoot, pin.stateRoot);
  assert.equal(obj.imageId, 'uploads');
  const provenance = checkExcerpt(obj, span, hit);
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
    ...provenance,
    text,
  };
}

// One disposable, pinned mount. No host configuration, network service or
// dependency on receipt paths in the checked-in retrieval report.
export async function withEvidence(use) {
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
      return use(async (req, limit) => {
        assert.ok(limit === 1 || limit === 8);
        const file = w.local('review-' + ++seq + '.json');
        let live, liveHits;
        if (req.query !== undefined) {
          const search = await tool('knolo_search', { query: req.query, limit });
          liveHits = search.hits;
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
        const ids = receipt.queryResult.hits.map((h) => h.objectId);
        assert.equal(receipt.hitCount, ids.length);
        assert.ok(ids.length <= limit, 'Too many cards for this mode');
        assert.equal(new Set(ids).size, ids.length);
        assert.deepEqual(receipt.returned.map((h) => h.objectId), ids);
        if (liveHits) assert.deepEqual(ids, liveHits.map((h) => h.objectId));
        const hits = [];
        for (const [index, id] of ids.entries()) {
          if (limit === 1) assert.ok(binds(receipt, id));
          assert.ok(receipt.authorization.allowedHits.some((h) => h.objectId === id));
          const hit = liveHits?.[index];
          if (hit) {
            assert.equal(hit.imageId, receipt.imageId);
            assert.equal(hit.stateRoot, pin.stateRoot);
            assert.equal(hit.receiptId, verify.receiptId);
          }
          hits.push(await loadCard(tool, pin, receipt.returned[index], generated, hit));
        }
        if (req.save !== undefined) copyFileSync(file, req.save, constants.COPYFILE_EXCL);
        return {
          receiptVerified: true,
          match: receipt.match,
          receiptId: verify.receiptId,
          integrity: verify.integrity,
          citation: cite,
          hits,
        };
      }, data);
    });
  } finally {
    w.clean();
  }
}

// A proposal still requires a single-result receipt, even for an action
// shared by several cards. The separate pair matcher never relaxes this check.
export async function withReviewer(use) {
  return withEvidence((lookup, data) => use(async (args) => {
    const req = request(args);
    const row = data.rows.find((r) => r.id === req.case);
    assert.equal(row.results['Scoped manifest'], row.expected);
    const { hits, ...proof } = await lookup(req, 1);
    return {
      schema: 'upload-replay-review/v1',
      case: row.id,
      proposed: req.action,
      expected: row.expected,
      ...decide(row, req.action, hits[0]?.case ?? null),
      ...proof,
      evidence: hits[0] ?? null,
    };
  }));
}
