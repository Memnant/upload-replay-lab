import { request, withReviewer } from '../src/review.mjs';

const args = process.argv.slice(2);
const help = [
  'Review a proposed action against one case in the bundled upload contract.',
  '  node scripts/review.mjs --case R06 --action conflict --receipt pack/receipts/R05.json',
  '  node scripts/review.mjs --case multiplicity --action conflict --query "third copy added to album" [--save new.json]',
  'A saved query bundle includes your search text, even with caller redaction.',
  'Exit 0 means all checks passed. Exit 2 means a checked mismatch or missing hit.',
  'Exit 1 means no review was completed. No command performs an upload.',
].join('\n');

if (args.length === 1 && args[0] === '--help') {
  console.log(help);
} else {
  let stage = 'arguments';
  try {
    request(args);
    stage = 'review';
    const result = await withReviewer((review) => review(args));
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = result.accepted ? 0 : 2;
  } catch (error) {
    // Do not spill command stderr, local file paths, query contents or receipt data.
    const message =
      stage === 'arguments'
        ? 'Check the case, action and input flags. Run with --help for examples.'
        : error.code === 'EEXIST'
          ? 'The output already exists. Choose a new path.'
          : 'Could not complete the review. Check the pinned install, pack, receipt and file paths.';
    console.log(JSON.stringify({ accepted: false, receiptVerified: null, stage, message }));
    process.exitCode = 1;
  }
}
