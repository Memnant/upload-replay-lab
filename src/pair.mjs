import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { baseline, cases } from './cases.mjs';

// The pair format describes parsed fields, not a wire request. Never insert
// its contents into multipart headers, file paths or a search string.
function fields(item, keys) {
  assert.ok(item && typeof item === 'object' && !Array.isArray(item));
  assert.deepEqual(Object.keys(item).sort(), keys.toSorted());
}
function string(value) {
  assert.ok(typeof value === 'string' && value.isWellFormed());
  assert.ok(Buffer.byteLength(value) <= 4096);
  return value;
}
function identifier(value) {
  assert.match(string(value), /^[A-Za-z0-9._-]{1,64}$/);
  return value;
}
function parts(input, bytesOf = (text) => Buffer.from(string(text))) {
  fields(input, ['owner', 'key', 'boundary', 'caption', 'files']);
  assert.ok(Array.isArray(input.files) && input.files.length > 0 && input.files.length <= 8);
  return {
    owner: identifier(input.owner),
    key: identifier(input.key),
    boundary: identifier(input.boundary),
    caption: string(input.caption),
    files: input.files.map((file) => {
      assert.ok(Array.isArray(file) && file.length === 2);
      const bytes = bytesOf(file[1]);
      return { name: identifier(file[0]), size: bytes.length, hex: bytes.toString('hex') };
    }),
  };
}

// Give each distinct value a local number in first-seen order. A repeated
// second body produces [0, 1] and [0, 1, 1] regardless of literal content.
function roles(a, b, field) {
  const ids = new Map();
  const id = (file) => {
    if (!ids.has(file[field])) ids.set(file[field], ids.size);
    return ids.get(file[field]);
  };
  return [a.map(id), b.map(id)];
}

function edit(original, changed, index) {
  if (!original[index]) return 'added';
  const previous = original[index];
  if (previous.hex === changed.hex) return 'same';
  if (original.some((old) => old.hex === changed.hex)) return 'moved';
  if (previous.size !== changed.size) return 'resized';
  return previous.hex.slice(0, -2) === changed.hex.slice(0, -2) ? 'last-byte' : 'other';
}

function describe(before, after) {
  const a = before.files;
  const b = after.files;
  const concat = (files) => files.map((file) => file.hex).join('');
  return {
    changed: ['owner', 'key', 'boundary', 'caption'].filter((k) => before[k] !== after[k]),
    names: roles(a, b, 'name'),
    bodies: roles(a, b, 'hex'),
    slots: b.map((file, i) => edit(a, file, i)),
    joinedEqual: concat(a) === concat(b),
  };
}

export function describePair(pair) {
  fields(pair, ['before', 'after']);
  return describe(parts(pair.before), parts(pair.after));
}

// Native form parts may contain any bytes. Keep them out of the text-only
// JSON input format. Decode the structure once, then hold one variable fixed.
export function bytePatterns({ before, after }) {
  const bytes = (value) => {
    assert.ok(value instanceof Uint8Array && value.byteLength <= 4096);
    return Buffer.from(value);
  };
  const a = parts(before, bytes);
  const b = parts(after, bytes);
  const whole = describe(a, b);
  if (a.boundary === b.boundary) return { whole };
  return {
    whole,
    boundary: describe(a, { ...a, boundary: b.boundary }),
    fields: describe(a, { ...b, boundary: a.boundary }),
  };
}

// Derive the reference patterns from the project's actual Request.formData()
// experiment. A change to the fixture cannot leave a stale hand-coded table.
export function catalog(data) {
  const patterns = new Map();
  const before = { ...data.before, boundary: baseline.boundary };
  for (const row of data.rows) {
    const { change } = cases.find((fact) => fact.id === row.id);
    const after = { ...row.after, boundary: change.boundary ?? baseline.boundary };
    patterns.set(row.id, describe(before, after));
  }
  return patterns;
}

// Only compare cards the verified receipt returned. No expected case,
// proposed action, question text or original filename enters this function.
export function select(pattern, candidates) {
  const matching = candidates.filter((item) => isDeepStrictEqual(pattern, item.pattern));
  if (!candidates.length) return { selected: false, reason: 'no-hit' };
  if (!matching.length) return { selected: false, reason: 'no-supported-pattern' };
  if (matching.length > 1) return { selected: false, reason: 'ambiguous' };
  const { rank, objectId } = matching[0];
  return { selected: true, rank, objectId };
}

// A zero-hit search and a deliberate abstention after inspecting candidates
// are different outcomes. Do not count a missing label as a card match.
export function scoreSelections(rows) {
  const cards = rows.filter((r) => r.expected !== null);
  const negatives = rows.filter((r) => r.expected === null);
  return {
    questions: rows.length,
    expectCard: {
      count: cards.length,
      firstCorrect: cards.filter((r) => r.first === r.expected).length,
      selectedCorrect: cards.filter((r) => r.found === r.expected).length,
    },
    expectAbstention: {
      count: negatives.length,
      noHits: negatives.filter((r) => r.hits === 0).length,
      abstained: negatives.filter((r) => r.found === null).length,
    },
  };
}
