import { matchRequest, withMatcher } from '../src/match.mjs';

const args = process.argv.slice(2);
if (args.length === 1 && args[0] === '--help') {
  console.log([
    'Find a comparable example in the bundled pack. Use synthetic fields only.',
    '  node scripts/match.mjs --pair examples/split.json --query "Same byte stream, different cut between the two files." [--save new.json]',
    '  node scripts/match.mjs --pair examples/split.json --receipt new.json',
    'The query is retained in a saved receipt. No request is sent to an upload service.',
    'Exit 0 selects a single structural analogy. Exit 2 means abstain. Exit 1 means the check failed.',
  ].join('\n'));
} else {
  let stage = 'input';
  try {
    const request = matchRequest(args);
    stage = 'lookup';
    const response = await withMatcher((match) => match(request));
    console.log(JSON.stringify(response, null, 2));
    process.exitCode = response.selected ? 0 : 2;
  } catch (error) {
    const message = error.code === 'EEXIST'
      ? 'Output exists. Choose a fresh JSON path.'
      : stage === 'input'
        ? 'Check the example pair and flags. Run with --help.'
        : 'Unable to read the verified candidates. Check the install, pack and paths.';
    console.log(JSON.stringify({ selected: false, receiptVerified: null, stage, message }));
    process.exitCode = 1;
  }
}
