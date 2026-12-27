import { writeFileSync } from 'node:fs';
import { matchRequest, withMatcher } from '../src/match.mjs';
import { reportHTML } from '../src/report.mjs';

const args = process.argv.slice(2);
if (args.length === 1 && args[0] === '--help') {
  console.log([
    'Find a comparable example in the bundled pack. Use synthetic fields only.',
    '  node scripts/match.mjs --pair examples/split.json --query "Same byte stream, different cut between the two files." [--save new.json]',
    '  node scripts/match.mjs --pair examples/split.json --receipt new.json [--report review.html]',
    'A report needs a saved receipt and a fresh .html path. It includes the change pattern.',
    'The query is retained in a saved receipt. No request is sent to an upload service.',
    'Exit 0 selects a single structural analogy. Exit 2 means abstain. Exit 1 means the check failed.',
  ].join('\n'));
} else {
  let stage = 'input';
  try {
    const request = matchRequest(args);
    stage = 'lookup';
    let html;
    const inspect = request.report
      ? (...args) => { html = reportHTML(...args); }
      : undefined;
    const response = await withMatcher((match) => match(request, inspect));
    if (request.report) {
      stage = 'report';
      writeFileSync(request.report, html, { flag: 'wx' });
    }
    console.log(JSON.stringify(response, null, 2));
    process.exitCode = response.selected ? 0 : 2;
  } catch (error) {
    const messages = {
      input: 'Check the example pair and flags. Run with --help.',
      lookup: error.code === 'EEXIST'
        ? 'Output exists. Choose a fresh JSON path.'
        : 'Unable to read the verified candidates. Check the install, pack and paths.',
      report: 'Cannot write report. Choose a fresh .html path in a writable folder.',
    };
    const message = messages[stage];
    console.log(JSON.stringify({ selected: false, receiptVerified: null, stage, message }));
    process.exitCode = 1;
  }
}
