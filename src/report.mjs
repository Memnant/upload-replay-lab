import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { cases } from './cases.mjs';

// This is a view of a completed match. It never loads a selection file,
// input pair, arbitrary Markdown, original query or user-supplied path.
function text(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function groups([before, after]) {
  const tokens = (seq) => seq.map((n) => String.fromCharCode(65 + n)).join(' ');
  return tokens(before) + ' → ' + tokens(after);
}

const checks = [
  ['changed', 'Fields', (changes) => changes.join(', ') || 'none'],
  ['names', 'Names', groups],
  ['bodies', 'Bodies', groups],
  ['slots', 'Slots', (edits) => edits.join(', ')],
  ['joinedEqual', 'Joined', (equal) => equal ? 'same' : 'different'],
];

function firstDifference(pattern, other, card) {
  const check = checks.find(([key]) => !isDeepStrictEqual(pattern[key], other[key]));
  if (!check) return '';
  const [key, label, format] = check;
  if (key === 'changed' && pattern.changed.length === 1 && other.changed.length === 1) {
    return `<p class="contrast"><b>Why rank 1 differs</b><br>${text(card)} changes the ` +
      `<strong>${text(other.changed[0])}</strong>. This pair changes the <strong>${text(pattern.changed[0])}</strong>.</p>`;
  }
  return `<p class="contrast">First difference from rank 1 · <b>${label}</b><br>` +
    `This pair <strong>${text(format(pattern[key]))}</strong> · ${text(card)} <strong>${text(format(other[key]))}</strong></p>`;
}

function comparison(input, candidate, hit, chosen) {
  const { rank, objectId, pattern } = candidate;
  const fact = cases.find((item) => item.id === hit.case);
  assert.equal(hit.objectId, objectId);
  assert.ok(hit.text.includes(fact.title) && hit.text.includes(fact.lesson));
  assert.equal(hit.textSource, 'pinned-knolo-get');
  const flags = checks.map(([key]) => isDeepStrictEqual(input[key], pattern[key]));
  // A missing column must never make the display disagree with the selector.
  const equal = flags.every(Boolean);
  assert.equal(equal, isDeepStrictEqual(input, pattern));
  const cells = flags.map((match, i) =>
    `<span class="${match ? 'same' : 'diff'}"><span class="sr">${checks[i][1]} ${match ? 'match' : 'differ'}</span><b aria-hidden="true">${match ? '=' : '×'}</b></span>`,
  ).join('');
  const lines = checks.map(([key, label, format], i) =>
    `<tr class="${flags[i] ? '' : 'disagree'}"><th scope="row">${label}</th>` +
    `<td>${text(format(input[key]))}</td><td>${text(format(pattern[key]))}</td></tr>`,
  ).join('');
  const { start, end } = hit.receiptSpan;
  const verdict = chosen ? 'Selected' : equal ? 'Tied' : 'Different';
  return `<details class="row${chosen ? ' chosen' : ''}">
<summary><span class="rank"><span class="sr">Rank </span>${rank}</span>
<span class="card"><strong>${text(fact.id)}</strong>${text(fact.title)}</span>
<span class="tests">${cells}</span><span class="sr">${verdict}</span></summary>
<div class="inside">
<table><caption>Rank ${rank} · ${verdict}</caption><thead><tr><th>Check</th><th>This pair</th><th>${text(fact.id)}</th></tr></thead>
<tbody>${lines}</tbody></table>
<div><h3>From the pinned card</h3><p>${text(fact.lesson)}</p>
<p class="meta">${text(hit.source)} · ${text(hit.locator)}<br>
Recorded excerpt [${text(start)}, ${text(end)}) of ${text(hit.objectBytes)} bytes · ${hit.receiptCoversObject ? 'whole object' : 'partial span'}<br>
Lesson read separately with <code>knolo_get</code>.</p>
<code>${text(objectId)}</code></div></div></details>`;
}

const reasons = {
  'no-hit': ['No cards returned', 'This receipt has zero results. Try another search.'],
  'no-supported-pattern': ['No matching card', 'All returned cards differ on at least one check. Leave the answer open.'],
  ambiguous: ['Multiple matches', 'Several returned cards fit the pattern. Leave the answer open.'],
};

export function reportHTML(answer, candidates, hits) {
  assert.equal(answer.receiptVerified, true);
  assert.equal(answer.integrity, 'record-and-replay');
  assert.deepEqual(answer.ranking, hits.map((hit) => hit.case));
  assert.equal(candidates.length, hits.length);
  const { pattern, citation } = answer;
  assert.deepEqual(Object.keys(pattern).sort(), checks.map(([key]) => key).sort());
  const fits = candidates.filter((c) => isDeepStrictEqual(c.pattern, pattern));
  assert.equal(answer.selected, fits.length === 1);
  let heading, explanation;
  if (answer.selected) {
    assert.equal(fits[0].rank, answer.rank);
    assert.equal(fits[0].objectId, answer.evidence.objectId);
    assert.equal(hits[answer.rank - 1].case, answer.evidence.case);
    const fact = cases.find((item) => item.id === answer.evidence.case);
    heading = `${fact.id} matches at rank ${answer.rank}`;
    explanation = fact.lesson;
  } else {
    const reason = !hits.length ? 'no-hit' : fits.length ? 'ambiguous' : 'no-supported-pattern';
    assert.equal(answer.reason, reason);
    [heading, explanation] = reasons[reason];
  }
  const rows = candidates.map((card, i) => {
    assert.equal(card.rank, i + 1);
    return comparison(pattern, card, hits[i], answer.selected && card.rank === answer.rank);
  }).join('\n');
  const first = hits.length ? firstDifference(pattern, candidates[0].pattern, hits[0].case) : '';
  const summary = checks.map(([key, label, format]) =>
    `<div><dt>${label}</dt><dd>${text(format(pattern[key]))}</dd></div>`,
  ).join('');
  const legend = checks.map(([, label]) => `<span>${label}</span>`).join('');
  const styles = readFileSync(new URL('./report.css', import.meta.url), 'utf8');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${text(heading)} · Upload Replay Lab</title>
<style>${styles}</style></head>
<body><main>
<header><strong><i aria-hidden="true"></i>Upload Replay Lab</strong><span>Knolo · Receipt review</span></header>
<section class="lead">
<div><div class="eyebrow">${answer.selected ? 'One structural match' : 'Abstained'}</div>
<h1>${text(heading)}</h1><p>${text(explanation)}</p>${first}</div>
<aside><h2>Input pattern</h2><dl>${summary}</dl></aside>
</section>
<section class="results">
<h2>Search order <span>${hits.length} ${hits.length === 1 ? 'card' : 'cards'}</span></h2>
${rows ? `<p class="hint"><span class="screen">Open a row to compare it with the pair. </span><span><b>=</b> agrees</span> <span><b>×</b> differs</span></p>
<div class="labels" aria-hidden="true"><span>Rank</span><span>Evidence</span><span class="tests">${legend}</span></div>
${rows}` : ''}
</section>
<details class="note"><summary>How to read the five checks</summary>
<p><b>Fields</b> lists changes to owner, key, boundary and caption. <b>Names</b> and <b>Bodies</b> assign letters by first appearance, independently in each check and pair. A repeated letter means the same value. The arrow separates before from after.</p>
<p><b>Slots</b> describes each position in the second list. A shorter list is visible in Names and Bodies. <b>Joined</b> compares all the file bytes before and after, ignoring where one file ends and another starts.</p>
<p>Every mark compares the input pattern with a card pattern. A pair with different joined bytes can agree with a card that also has different joined bytes.</p></details>
<details class="note"><summary>Receipt and image identifiers</summary>
<p>The CLI verified the saved receipt and read each object at the pinned state before rendering. This snapshot cannot verify itself. Repeat the check with the original synthetic pair and receipt.</p>
<dl class="ids"><dt>Receipt bundle</dt><dd><code>${text(citation.bundleSha256)}</code></dd>
<dt>Image bytes</dt><dd><code>${text(citation.pack.byteSha256)}</code></dd>
<dt>State root</dt><dd><code>${text(citation.pack.stateRoot)}</code></dd></dl>
<code>node scripts/match.mjs --pair PAIR.json --receipt RECEIPT.json --report NEW.html</code></details>
<footer><span class="print">Receipt bundle · <code>${text(citation.bundleSha256)}</code><br></span>Local snapshot · Verified at generation time. A structural analogy cannot authorize an upload.</footer>
</main></body></html>
`;
}
