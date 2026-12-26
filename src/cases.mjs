// Expected outcomes are part of the fixture. No algorithm votes on the answer.
export const baseline = {
  owner: 'north',
  key: 'create-17',
  boundary: 'Paper-01',
  caption: 'Showcase',
  files: [
    ['front.txt', 'A'],
    ['side.txt', 'BC'],
  ],
};
export const cases = [
  {
    id: 'R01',
    slug: 'identical',
    expected: 'replay',
    change: {},
    title: 'Exact duplicate after an acknowledgement timeout',
    query: 'lost response exact duplicate',
    lesson:
      'A lost response does not establish whether the first write committed. In this fixture it did. Return the saved album ID when the owner, key, caption and every ordered file agree. This is the positive control.',
  },
  {
    id: 'R02',
    slug: 'boundary',
    expected: 'replay',
    change: { boundary: 'Paper-02' },
    title: 'A fresh multipart boundary on a retry',
    query: 'multipart boundary retry',
    lesson:
      'Re-encoding the same fields can change the delimiter throughout the wire body. The individual parts still have identical bytes. Parse the form before comparing business input. A raw request digest needlessly rejects this retry.',
  },
  {
    id: 'R03',
    slug: 'filename',
    expected: 'replay',
    change: {
      files: [
        ['local-copy.txt', 'A'],
        ['side.txt', 'BC'],
      ],
    },
    title: 'Renamed file with unchanged content',
    query: 'renamed filename unchanged',
    lesson:
      'The client renamed a file. This product never displays or stores the supplied filename, so the client name is irrelevant. For a document archive that shows original names, include that field in the contract and reverse this expectation.',
  },
  {
    id: 'R04',
    slug: 'replacement',
    expected: 'conflict',
    change: {
      files: [
        ['front.txt', 'A'],
        ['side.txt', 'BD'],
      ],
    },
    title: 'Silent replacement under the same name and size',
    query: 'same size replacement second attachment',
    lesson:
      'Only the final byte of the second attachment changed. A filename and length check misses it. So does inspecting only the first photo. Compare the bytes of every file, or compute a server-side digest per part while staging its contents.',
  },
  {
    id: 'R05',
    slug: 'cover',
    expected: 'conflict',
    change: {
      files: [
        ['side.txt', 'BC'],
        ['front.txt', 'A'],
      ],
    },
    title: 'Reordered photos change the album cover',
    query: 'reordered album cover',
    lesson:
      'The first photo is the cover. Sorting the file records hides an observable edit. Read all values for the repeated field in arrival order and test that the first slot remains first. Unordered attachments would need a different rule.',
  },
  {
    id: 'R06',
    slug: 'multiplicity',
    expected: 'conflict',
    change: {
      files: [
        ['front.txt', 'A'],
        ['side.txt', 'BC'],
        ['side.txt', 'BC'],
      ],
    },
    title: 'An extra copy of the same repeated field',
    query: 'multiplicity duplicate repeated field',
    lesson:
      'The second file is deliberately used twice. A set would collapse the extra occurrence and falsely replay the old album. Preserve the count even if another product allows files in any order. A multiset is different from a set.',
  },
  {
    id: 'R07',
    slug: 'split',
    expected: 'conflict',
    change: {
      files: [
        ['front.txt', 'AB'],
        ['side.txt', 'C'],
      ],
    },
    title: 'File boundaries disappear in concatenation',
    query: 'concatenation split ABC',
    lesson:
      'Both lists concatenate to ABC. The original split was A then BC. The new split is AB then C. The same flat byte string describes two different albums. Keep each file as a separate record, with its own length and digest.',
  },
  {
    id: 'R08',
    slug: 'caption',
    expected: 'conflict',
    change: { caption: 'Workshop' },
    title: 'Caption changed while the photos stayed fixed',
    query: 'modified caption text',
    lesson:
      'The visible caption changed. Comparing only file contents discards that edit. Define how text fields compare and include them with the file list. Here a caption is exact UTF-8 text, including spaces.',
  },
  {
    id: 'R09',
    slug: 'intent',
    expected: 'create',
    change: { key: 'create-18' },
    title: 'A new submission with exactly the same photos',
    query: 'second intention new submission',
    lesson:
      'A second intention gets a new submission key even when the two wire bodies are identical. This product allows identical albums. A content-only index would incorrectly return the earlier album. A separate business uniqueness rule could still limit creation.',
  },
  {
    id: 'R10',
    slug: 'owner',
    expected: 'create',
    change: { owner: 'south' },
    title: 'A different account reuses a submission key',
    query: 'account owner isolation',
    lesson:
      'The authenticated owner changed. Scope the lookup to the caller before comparing input or returning any previous resource. Use a trusted server-side identity. The owner in this fixture is test context outside the multipart body.',
  },
  {
    id: 'R11',
    slug: 'missing',
    expected: 'conflict',
    change: { files: [['front.txt', 'A']] },
    title: 'A missing trailing photo',
    query: 'missing trailing photo',
    lesson:
      'Reading just the first repeated value makes the retry look complete. Count all parts before comparing the lists. An album with a single photo is valid here, but it differs from the two photos already saved.',
  },
  {
    id: 'R12',
    slug: 'mixed',
    expected: 'conflict',
    change: {
      boundary: 'Paper-03',
      files: [
        ['front.txt', 'A'],
        ['side.txt', 'BE'],
      ],
    },
    title: 'A new delimiter and a real edit arrive together',
    query: 'delimiter real edit together',
    lesson:
      'Treat a new delimiter as an encoding detail, then continue checking the content. This mixed case catches a misguided fix that permits every re-encoded request without examining the last part.',
  },
];
