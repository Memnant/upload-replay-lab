// Render only from the exported results. Crosses mark disagreements with the declared cases.
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const file = (name) => new URL('../' + name, import.meta.url);
const { scores, rows } = JSON.parse(readFileSync(file('results/observations.json')));
const matrix = JSON.parse(readFileSync(file('pack/matrix.json')));
const ink = '#16292e',
  rust = '#923616';
function label(x, y, text, size = 16, weight = 500, align = 'start', color = ink) {
  return (
    '<text x="' +
    x +
    '" y="' +
    y +
    '" font-size="' +
    size +
    '" font-weight="' +
    weight +
    '" text-anchor="' +
    align +
    '" fill="' +
    color +
    '">' +
    text +
    '</text>'
  );
}
function rect(x, y, w, h, color, r = 4) {
  return (
    '<rect x="' +
    x +
    '" y="' +
    y +
    '" width="' +
    w +
    '" height="' +
    h +
    '" rx="' +
    r +
    '" fill="' +
    color +
    '"/>'
  );
}
let s =
  '<svg xmlns="http://www.w3.org/2000/svg" width="980" height="632" viewBox="0 0 980 632" role="img" aria-labelledby="ttl desc" font-family="system-ui, sans-serif">\n';
s +=
  '<title id="ttl">Which upload comparison breaks where?</title><desc id="desc">A cross marks each wrong decision in the fixture. All twelve scoped manifest decisions matched. The complete observations are available in the data table linked below.</desc>';
s += rect(0, 0, 980, 632, '#f6f4eb', 16);
s += label(34, 44, 'Upload Replay Lab', 26, 760);
s += label(942, 42, '12 PAIRS   /   11 METHODS', 14, 700, 'end', '#366166');
s += label(
  34,
  75,
  'Each cross marks a decision that disagrees with the album contract. Dots mark agreement.',
  17,
  500,
);
const cx = (i) => 257 + i * 54;
rows.forEach((r, i) => {
  s += label(cx(i), 119, r.id, 15, 680, 'middle', i === 6 ? rust : ink);
});
s += label(34, 119, 'Input comparison', 15, 740);
s += label(925, 119, 'Misses', 15, 720, 'middle');
scores.forEach(({ method, failed }, n) => {
  const y = 145 + n * 35;
  if (n === scores.length - 1) s += rect(23, y - 15, 932, 32, '#c6e9d8');
  else if (n % 2 === 0) s += rect(23, y - 15, 932, 32, '#fffdf7');
  s += label(34, y + 6, method, 16, n === 10 ? 750 : 530);
  rows.forEach((item, i) => {
    const x = cx(i);
    if (failed.includes(item.id)) {
      s += rect(x - 14, y - 12, 28, 25, '#f9cfad', 5);
      s +=
        '<path d="M' +
        (x - 5) +
        ' ' +
        (y - 5) +
        'l10 10m0-10l-10 10" stroke="' +
        rust +
        '" stroke-width="2.8" stroke-linecap="round"/>';
    } else s += '<circle cx="' + x + '" cy="' + y + '" r="3.4" fill="#33705e"/>';
  });
  s += label(925, y + 6, String(failed.length), 16, 700, 'middle');
});
s += rect(24, 534, 932, 75, '#173d43', 9);
s += label(43, 565, 'R07     A + BC     vs     AB + C', 19, 700, 'start', '#ffdfad');
s += label(43, 589, 'Same joined bytes. Different files.', 15, 490, 'start', '#f0fbf5');
s += label(
  472,
  565,
  matrix.accepted + ' correct citations    /    ' + matrix.rejected + ' swaps caught',
  18,
  730,
  'start',
  '#fff7d7',
);
s += label(
  472,
  589,
  matrix.sameActionRejected + ' wrong cards still recommended the right action.',
  15,
  500,
  'start',
  '#f0fbf5',
);
s += '</svg>\n';
if (process.argv.includes('--write')) writeFileSync(file('results/cases.svg'), s);
else
  assert.equal(readFileSync(file('results/cases.svg'), 'utf8').replaceAll('\r\n', '\n'), s);
