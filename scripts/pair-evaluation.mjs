// Evaluate structural selection on synthetic requests. Both question sets
// were designed while the twelve fixed example cards were visible.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { readJSON, root } from '../src/local.mjs';
import { describePair, scoreSelections } from '../src/pair.mjs';
import { withMatcher } from '../src/match.mjs';
import { queryText } from '../src/review.mjs';

const questions = readJSON(join(root, 'test/questions.json'));
const fixtures = readJSON(join(root, 'test/changed-values.json'));
const output = {};
await withMatcher(async (match) => {
  for (const name of ['originalQuestions', 'newQuestions', 'counterexamples']) {
    const inputs = name === 'counterexamples' ? fixtures.rows.slice(12) : fixtures.rows.slice(0, 12);
    const results = [];
    for (const { change, ask, label } of inputs) {
      const text = name === 'originalQuestions' ? questions[label] : ask;
      const pair = { before: fixtures.base, after: { ...fixtures.base, ...change } };
      const result = await match({ pattern: describePair(pair), options: { query: queryText(text) } });
      const { evidence, ranking, rank, reason } = result;
      assert.equal(result.receiptVerified, true);
      const found = evidence?.case ?? null;
      assert.equal(found, label, name + ' row ' + (results.length + 1));
      assert.equal(result.selected, found !== null);
      if (evidence) {
        assert.equal(ranking[rank - 1], found);
        assert.equal(evidence.objectId, result.objectId);
      } else {
        assert.equal(reason, ranking.length ? 'no-supported-pattern' : 'no-hit');
      }
      results.push({
        query: text, expected: label, first: ranking[0] ?? null,
        found, rank: rank ?? null, hits: ranking.length, reason: reason ?? null,
      });
    }
    output[name] = { ...scoreSelections(results), results };
  }
});
if (process.argv.includes('--print')) {
  console.log(JSON.stringify(output, null, 2));
} else {
  assert.deepEqual(output, readJSON(join(root, 'results/pair-evaluation.json')));
  for (const [name, { expectCard: cards, expectAbstention: negatives }] of Object.entries(output)) {
    if (cards.count) console.log(name, 'cards', cards.count, 'first correct', cards.firstCorrect,
      'selected correctly', cards.selectedCorrect);
    if (negatives.count) console.log(name, 'expected abstentions', negatives.count,
      'no hits', negatives.noHits, 'abstained', negatives.abstained);
  }
}
