// Source for Node and for an isolated browser test. Only fixed synthetic fields
// enter the encoder. No fetch, persistence, credentials or real photographs.
export async function nativePairs() {
  const photos = [
    ['a.bin', [0x00, 0xff]],
    ['b.bin', [0x80, 0x0d, 0x0a, 0xfe]],
  ];
  const caption = 'Dawn';
  async function read(files, title = caption) {
    const data = new FormData();
    data.append('caption', title);
    for (const [name, bytes] of files) {
      data.append('photos', new Blob([Uint8Array.from(bytes)]), name);
    }
    const req = new Request('https://fixture.invalid/albums', { method: 'POST', body: data });
    const type = req.headers.get('content-type');
    const boundary = /^multipart\/form-data;\s*boundary=([a-z0-9._-]+)$/i.exec(type)?.[1];
    if (!boundary) throw new Error('Expected the generated multipart boundary');

    // Consume the encoded body so this also exercises the runtime's multipart parser.
    const form = await req.formData();
    const parts = [];
    for (const file of form.getAll('photos')) {
      parts.push([file.name, new Uint8Array(await file.arrayBuffer())]);
    }
    return { owner: 'client', key: 'new-1', boundary, caption: form.get('caption'), files: parts };
  }
  const before = await read(photos);
  const variations = [
    ['resend', photos],
    ['move-cut', [['a.bin', [0x00, 0xff, 0x80]], ['b.bin', [0x0d, 0x0a, 0xfe]]]],
    ['replace-byte', [photos[0], ['b.bin', [0x80, 0x0d, 0x0a, 0xff]]]],
    ['duplicate', [...photos, photos[1]]],
    ['retitle', photos, 'Twilight'],
    ['reverse', photos.toReversed()],
    ['two-edits', [...photos, photos[1]], 'Twilight'],
  ];
  const trials = [];
  for (const [name, files, text] of variations) {
    const after = await read(files, text);
    if (after.boundary === before.boundary) {
      throw new Error('This runtime reused the boundary. The demonstration needs a fresh one.');
    }
    trials.push({ name, before, after });
  }
  return trials;
}
