import { createHash } from 'node:crypto';
import { baseline, cases } from './cases.mjs';

export const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const json = (value) => JSON.stringify(value);
export const START_ID = 'album-42';
const headers = (field, filename) => [
  'Content-Disposition: form-data; name="' +
    field +
    '"' +
    (filename == null ? '' : '; filename="' + filename + '"'),
  ...(filename == null ? [] : ['Content-Type: application/octet-stream']),
];

// Only fixed, trusted examples use this deliberately small wire encoder.
// Do not use it to interpolate external input into headers.
export function encode(input) {
  const chunks = [];
  function append(field, name, data) {
    chunks.push(
      Buffer.from(['--' + input.boundary, ...headers(field, name), '', ''].join('\r\n')),
    );
    chunks.push(Buffer.from(data), Buffer.from('\r\n'));
  }
  append('caption', null, input.caption);
  for (const [name, data] of input.files) append('photos', name, data);
  chunks.push(Buffer.from('--' + input.boundary + '--\r\n'));
  return Buffer.concat(chunks);
}

export async function decode(input) {
  const bytes = encode(input);
  // This Request is never sent. The built-in parser consumes its body locally.
  const request = new Request('https://fixture.invalid/albums', {
    method: 'POST',
    body: bytes,
    headers: { 'Content-Type': 'multipart/form-data; boundary=' + input.boundary },
  });
  const form = await request.formData();
  const files = [];
  for (const file of form.getAll('photos')) {
    const data = Buffer.from(await file.arrayBuffer());
    files.push({
      name: file.name,
      size: data.length,
      sha256: digest(data),
      hex: data.toString('hex'),
    });
  }
  return {
    owner: input.owner,
    key: input.key,
    caption: form.get('caption'),
    files,
    wire: { sha256: digest(bytes), size: bytes.length, body: bytes.toString('utf8') },
  };
}

const slots = (x) => x.files.map((f) => [f.size, f.sha256]);
export const manifest = (x) => [x.caption, slots(x)];
const scoped =
  (project, global = false) =>
  (a, b) => {
    if ((!global && a.owner !== b.owner) || a.key !== b.key) return 'create';
    return json(project(a)) === json(project(b)) ? 'replay' : 'conflict';
  };
export const methods = {
  'Wire bytes': scoped((x) => x.wire.sha256),
  'Name and size': scoped((x) => [x.caption, x.files.map((f) => [f.name, f.size])]),
  'First photo': scoped((x) => [x.caption, slots(x)[0]]),
  'Joined bytes': scoped((x) => [x.caption, x.files.map((f) => f.hex).join('')]),
  'Sorted list': scoped((x) => [x.caption, slots(x).map(json).sort()]),
  'Distinct set': scoped((x) => [x.caption, [...new Set(slots(x).map(json))].sort()]),
  'Photos only': scoped(slots),
  'Key alone': scoped(() => true),
  'Ignore key': (a, b) =>
    a.owner === b.owner && json(manifest(a)) === json(manifest(b)) ? 'replay' : 'create',
  'Ignore owner': scoped(manifest, true),
  'Scoped manifest': scoped(manifest),
};
export async function run() {
  const before = await decode(baseline);
  const rows = [];
  for (const fact of cases) {
    const after = await decode({ ...baseline, ...fact.change });
    const results = Object.fromEntries(
      Object.entries(methods).map(([name, fn]) => [name, fn(before, after)]),
    );
    const misses = Object.keys(results).filter((name) => results[name] !== fact.expected);
    const { change, ...description } = fact;
    rows.push({ ...description, after, results, misses });
  }
  const scores = Object.keys(methods).map((method) => ({
    method,
    failed: rows.filter((r) => r.misses.includes(method)).map((r) => r.id),
  }));
  return { schema: 1, saved: START_ID, before, rows, scores };
}
