# Find evidence for an unlabeled pair

A client resends two photos. The multipart delimiter changes from `delta-53` to `indigo`. The caption, owner, key and files stay the same. The first result for the question is about a **caption edit**. The useful result is **sixth**.

## Reproduce in one command

Use Node.js 22.14+ and run `pnpm install --frozen-lockfile --ignore-scripts` once in the repository root. The following check runs locally.

```sh
node scripts/match.mjs --pair examples/delimiter.json --receipt results/delimiter.receipt.json
```

Compare the [input pair](examples/delimiter.json), [portable receipt](results/delimiter.receipt.json) and [selection](results/delimiter.selection.json). There is no expected case or proposed action in the input.

| Read this field | What to look for |
| --- | --- |
| `ranking` | R08, R07, R12, R03, R04, **R02**, R06, R01 |
| `pattern.changed` | Only `boundary` |
| `pattern.slots` | Both file contents are unchanged |
| `evidence.case` and `rank` | R02 at position 6, counting from 1 |
| `evidence.objectId` | The sixth object in the verified receipt |
| `evidence.text` | The [boundary card](cards/r02-boundary.md), read from the pinned image |

To run the same query over MCP yourself, choose a fresh output path. The new receipt ID and timestamp can differ. An existing file is never overwritten.

```sh
node scripts/match.mjs --pair examples/delimiter.json --query "After re-encoding, the delimiter changed but each file is identical." --save try.json
node scripts/match.mjs --pair examples/delimiter.json --receipt try.json
```

## Hold the question fixed and change the data

```sh
node scripts/match.mjs --pair examples/extra-copy.json --query "The upload ends with two copies of the second file."
node scripts/match.mjs --pair examples/new-photo.json --query "The upload ends with two copies of the second file."
```

Both questions retrieve the same list. The [extra copy](examples/extra-copy.json) has body roles `[0,1]` then `[0,1,1]`. It selects R06. In the [new photo](examples/new-photo.json) the third body is new, so its role is 2. There is no corresponding card among the hits. The second command exits 2 with `reason: "no-supported-pattern"` and `evidence: null`. A verified receipt can accompany either result.

## Read the evidence

1. Only the question is sent to local `knolo_search`, with a limit of eight. A saved receipt contains the normalized question even though the caller is redacted. Use synthetic data. Reading a saved receipt skips the new search.
2. The [shared reader](src/review.mjs) verifies the pinned image, portable receipt, allowed and returned object IDs, order and uniqueness. It reads each object with `knolo_get` at that pin and compares the complete card text to the regenerated fixture. A failed read stops the check.
3. `receiptSpan` is a half-open UTF-8 byte range in the complete object, including its source and locator headers. The CLI's citation covers the lookup. The receipt records the range. The [64-byte test](test/match-local.test.mjs) demonstrates how a search excerpt can identify a card without covering all 858 bytes. For a live search, the reader checks the actual excerpt against that range. Replaying a receipt checks the range against the pinned object. The displayed card body comes from a separate pinned read, marked `textSource: "pinned-knolo-get"`.
4. The [selector](src/pair.mjs) computes a pattern from the two records. It compares changed scalar fields, cross-record equality classes for file names and byte strings, how corresponding slots differ, and whether concatenated bytes match. Reference patterns come from the parsed multipart experiment. Only objects in the receipt are eligible. Matching requires equality of the entire pattern, with exactly one eligible object.

| Exit | Meaning |
| ---: | --- |
| 0 | One card has that pattern. Inspect it before applying the analogy. |
| 2 | Abstention. See `no-hit`, `no-supported-pattern` or `ambiguous`. |
| 1 | Incomplete check. Examine the input, installation and paths. No selection is available. |

This is a lookup aid for synthetic examples. It never submits files or authorizes retries. Use the separate [single-result reviewer](REVIEW.md) to check a proposed action for a known case.

## Share an offline report

Add `--report` to a saved-receipt lookup. Use a fresh file path. Try both commands with the **same receipt**. The second one intentionally exits 2.

```sh
node scripts/match.mjs --pair examples/delimiter.json --receipt results/delimiter.receipt.json --report retry.html
node scripts/match.mjs --pair examples/new-photo.json --receipt results/delimiter.receipt.json --report new-photo.html
```

Open `retry.html` in a browser. Rank 1 changes the caption. Rank 6 agrees on all five checks. In `new-photo.html` the third file is new. Even the card about an extra copy fails the name and body checks. Both reports show the original search order. Each row opens with Enter or a click and shows the two patterns, the card lesson, the recorded byte span and the pinned object ID.

![Eight candidates. Only R02 at rank 6 agrees on fields, names, bodies, slots and joined bytes.](results/delimiter.png)

The [sample HTML](results/delimiter.html) works offline without JavaScript. The CLI renders it from the same verified lookup that produces the JSON. It includes the structural pattern, fixture lessons and evidence identifiers. It omits input values, query text and local paths. Patterns can still reveal relationships such as two identical files. Use synthetic examples only.

The snapshot records a check at generation time. It can be edited. To check it independently, use the original pair, receipt and pinned image, run the first command again with another output name, and compare bytes. A report path that already exists causes exit 1 and stays untouched.

## Input and limits

The pair is UTF-8 JSON up to 128 KiB, optionally with a single leading BOM. Each of `before` and `after` must contain exactly `owner`, `key`, `boundary`, `caption` and `files`. Identifiers and file names use 1–64 ASCII letters, digits, periods, underscores or hyphens. Use 1–8 ordered `[filename, text]` pairs. Each UTF-8 file body and caption may contain up to 4,096 bytes. Invalid UTF-8, malformed surrogate pairs, extra fields and duplicate keys fail before lookup. Characters inside fields are preserved. See the [split example](examples/split.json) for the input shape.

The matcher covers just the 12 reference patterns. It distinguishes a rename in the first slot from a rename in the second. It may abstain on the second even when this lab's contract would ignore both. A question can be misleading. The selector has no general language understanding and does not infer intent from the question. It cannot recover a card omitted from the results.

## Repeat the comparison

```sh
pnpm test
pnpm test:local
node scripts/pair-evaluation.mjs --print
```

| Synthetic checks | First card correct | Selected card correct | Abstained |
| --- | ---: | ---: | ---: |
| 12 original phrasings with changed fixture values | 7 | 12 | 0 |
| 12 alternate phrasings on the same pairs | 7 | 12 | 0 |
| 6 controls where evidence should be withheld | — | — | 6 |

The [row-by-row results](results/pair-evaluation.json) record each first hit, selection, rank and reason. One control had no hits. Five had hits but no eligible pattern. Both sets were written with the cards visible, using the same twelve [synthetic changes](test/changed-values.json). The older questions can refer to different literal names. Labels are used for scoring and choosing which prompt to try. They are never passed to the selector. These counts describe a small, curated example, with no estimate of performance on real uploads.
