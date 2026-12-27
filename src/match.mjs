import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { lookupArgs, withEvidence } from './review.mjs';
import { catalog, describePair, select } from './pair.mjs';

export function parsePairBytes(bytes) {
  assert.ok(bytes.length <= 128 * 1024);
  // Reject broken UTF-8 before two distinct inputs can both turn into U+FFFD.
  // TextDecoder consumes a single file BOM, not a BOM within a field.
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const pair = JSON.parse(text);
  const pattern = describePair(pair);
  // The validated schema has precisely three objects and no other maps.
  // JSON.parse keeps only the last duplicate, including escaped key aliases.
  // In valid JSON every colon outside a string represents one original key.
  const keys = [pair, pair.before, pair.after].reduce((n, obj) => n + Object.keys(obj).length, 0);
  const separators = text.replace(/"(?:[^"\\]|\\.)*"/gu, '').match(/:/g);
  assert.equal(separators?.length, keys, 'Duplicate key in pair');
  return pattern;
}

export function matchRequest(args) {
  const { pair, report, ...options } = lookupArgs(args, ['pair', 'report']);
  assert.ok(pair?.trim());
  // A colleague must be able to repeat the lookup from a saved receipt.
  if (report !== undefined) assert.ok(options.receipt && /\.html$/i.test(report));
  const info = statSync(pair);
  assert.ok(info.isFile() && info.size <= 128 * 1024);
  const pattern = parsePairBytes(readFileSync(pair));
  return { pattern, options, report };
}

export async function withMatcher(use) {
  return withEvidence((lookup, data) => {
    const patterns = catalog(data);
    return use(async ({ pattern, options }, inspect) => {
      const { hits, ...proof } = await lookup(options, 8);
      const candidates = hits.map((card, i) => ({
        rank: i + 1,
        objectId: card.objectId,
        pattern: patterns.get(card.case),
      }));
      const selection = select(pattern, candidates);
      const selected = selection.selected ? hits[selection.rank - 1] : null;
      if (selected) assert.equal(selected.objectId, selection.objectId);
      const answer = {
        schema: 'upload-replay-analogy/v1',
        ...selection,
        pattern,
        ranking: hits.map((h) => h.case),
        ...proof,
        evidence: selected,
      };
      // The report observes the same checked objects, in receipt order.
      // Keep unselected card text out of the normal CLI response.
      if (inspect) inspect(answer, candidates, hits);
      return answer;
    });
  });
}
