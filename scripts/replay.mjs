// Print one real pair and a chosen decision side by side. No dependency installation required.
import { run } from '../src/compare.mjs';
const data = await run();
const id = (process.argv[2] ?? 'R07').toUpperCase();
const fact = data.rows.find((r) => r.id === id);
if (!fact) throw new Error('Choose one of ' + data.rows.map((r) => r.id).join(', '));
console.log(fact.id, fact.title, '\n');
for (const [label, side] of [
  ['Saved', data.before],
  ['Next', fact.after],
]) {
  console.log(label, '/', side.owner, '/', side.key, '/', side.wire.size, 'bytes');
  console.log(side.wire.body);
}
console.table(
  Object.entries(fact.results).map(([method, action]) => ({
    method,
    action,
    correct: action === fact.expected,
  })),
);
console.log(fact.expected.toUpperCase(), fact.lesson);
