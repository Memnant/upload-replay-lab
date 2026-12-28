import { isDeepStrictEqual } from 'node:util';
import { bytePatterns } from './pair.mjs';
import { cases } from './cases.mjs';

// Supply patterns from catalog() and the ordered hits returned by withEvidence().
// The catalog tells us which pattern exists. Only a returned, checked object
// can be cited. Titles, sample names, user questions and actions are not inputs.
export function relate(pair, patterns, hits) {
  const observed = bytePatterns(pair);
  const absent = (reason) => ({ kind: 'abstain', reason, evidence: [] });
  // Filtering the catalog down to the hits would make an omitted whole
  // example invisible and permit a weaker two-card answer.
  if (!cases.every((c) => patterns.get(c.id))) return absent('incomplete-catalog');
  function find(pattern, role) {
    const matches = [...patterns].filter(([, p]) => isDeepStrictEqual(pattern, p));
    if (matches.length === 0) return { reason: 'no-pattern' };
    if (matches.length !== 1) return { reason: 'ambiguous' };
    const [id] = matches[0];
    const ranks = hits.flatMap((hit, i) => hit.case === id ? [i] : []);
    if (ranks.length === 0) return { reason: 'not-retrieved' };
    if (ranks.length !== 1) return { reason: 'ambiguous' };
    const [i] = ranks;
    const { objectId, receiptSpan } = hits[i];
    if (typeof objectId !== 'string' || !objectId.trim() ||
        !Number.isSafeInteger(receiptSpan?.start) || !Number.isSafeInteger(receiptSpan?.end) ||
        receiptSpan.start < 0 || receiptSpan.end <= receiptSpan.start) {
      return { reason: 'incomplete-reference' };
    }
    return { role, rank: i + 1, case: id, objectId, receiptSpan };
  }

  // A whole-pair example takes precedence even if search missed it. Never
  // manufacture a substitute from two weaker examples (e.g. R02 and R04).
  const whole = find(observed.whole, 'whole');
  if (!whole.reason) return { kind: 'exact', evidence: [whole] };
  if (whole.reason !== 'no-pattern' || !observed.boundary) return absent(whole.reason);

  const boundary = find(observed.boundary, 'boundary');
  const fields = find(observed.fields, 'fields');
  if (boundary.reason || fields.reason) return absent(boundary.reason ?? fields.reason);
  if (boundary.objectId === fields.objectId) return absent('ambiguous');
  return { kind: 'two-analogies', evidence: [boundary, fields] };
}
