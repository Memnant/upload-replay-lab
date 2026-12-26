// Query the actual MCP mount. The expected case is never included in the search text.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { cases } from '../src/cases.mjs';
import { readJSON, root } from '../src/local.mjs';
import { withReviewer } from '../src/review.mjs';

const prompts = readJSON(join(root, 'test/questions.json'));
assert.deepEqual(Object.keys(prompts), cases.map((f) => f.id));
const results = [];
await withReviewer(async (review) => {
  for (const fact of cases) {
    const question = prompts[fact.id];
    assert.doesNotMatch(question, /\bR\d\d\b/i);
    assert.notEqual(question, fact.query);
    const answer = await review([
      '--case', fact.id, '--action', fact.expected, '--query', question,
    ]);
    assert.equal(answer.receiptVerified, true);
    assert.equal(answer.matchesAction, true);
    assert.equal(answer.accepted, answer.matchesCase);
    const retrieved = cases.find((c) => c.id === answer.evidence?.case);
    results.push({
      expected: fact.id,
      observed: answer.evidence?.case ?? null,
      cardSuggestsSameAction: retrieved ? retrieved.expected === fact.expected : null,
      match: answer.match,
      supported: answer.accepted,
      question,
    });
  }
});
const report = {
  schema: 'upload-replay-questions/v1',
  queries: results.length,
  verified: results.length,
  supported: results.filter((r) => r.supported).length,
  sameActionWrongCard: results.filter((r) => !r.supported && r.cardSuggestsSameAction).length,
  results,
};
if (process.argv.includes('--print')) {
  console.log(JSON.stringify(report, null, 2));
} else {
  assert.deepEqual(report, readJSON(join(root, 'results/questions.json')));
  console.log('Verified %d fresh receipts, %d returned the specified card.', report.verified, report.supported);
  for (const row of results.filter((r) => !r.supported))
    console.log(row.expected, '->', row.observed ?? 'no hit', row.question);
}
