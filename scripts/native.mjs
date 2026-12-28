import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { nativePairs } from '../examples/native.mjs';
import { root } from '../src/local.mjs';
import { catalog } from '../src/pair.mjs';
import { relate } from '../src/relate.mjs';
import { withEvidence } from '../src/review.mjs';

const { values } = parseArgs({ options: { json: { type: 'boolean' } } });
const trials = await nativePairs();
const report = await withEvidence(async (lookup, data) => {
  // Hold search constant. Each trial gets the same eight objects, in order.
  const receipt = join(root, 'results', 'delimiter.receipt.json');
  const { hits, receiptId, citation, integrity } = await lookup({ receipt }, 8);
  const patterns = catalog(data);
  return {
    receiptId, integrity, pack: citation.pack, bundle: citation.bundleSha256,
    ranking: hits.map((h) => h.case),
    rows: trials.map((trial) => ({ name: trial.name, ...relate(trial, patterns, hits) })),
  };
});

if (values.json) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log('One verified lookup ·', report.receiptId, '·', report.integrity);
  console.log('Rank order ·', report.ranking.join(' '));
  console.log('Seven local multipart retries with new boundaries\n');
  for (const row of report.rows) {
    const refs = row.evidence.map((x) => x.role + ' ' + x.case + ' @' + x.rank);
    console.log(row.name.padEnd(14), row.kind.padEnd(14), row.reason ?? refs.join(' + '));
  }
  console.log('\n@ = rank in the saved receipt. Two analogies do not prove the combined case.');
  console.log('No retry is authorized. Use --json for object IDs and receipt byte ranges.');
}
